/*
    c64wasm.c: the WebAssembly face of the floooh/chips C64 emulator.

    One wasm instance holds one C64. The TypeScript side (src/emulator/machine.ts)
    calls the exported c64w_* functions and reads wasm memory directly.

    Everything here is deterministic: no clock, no randomness, no host calls.
    The same .wasm therefore produces the same machine state under Node and in
    a browser worker.

    See docs/decisions/0008-emulator-core-floooh-chips.md.
*/
#define CHIPS_IMPL
#define CHIPS_ASSERT(c) ((void)0)
#include <assert.h>   // m6502.h uses assert() directly
#include "chips/chips_common.h"
#include "chips/m6502.h"
#include "chips/m6526.h"
#include "chips/m6569.h"
#include "chips/m6581.h"
#include "chips/kbd.h"
#include "chips/mem.h"
#include "chips/clk.h"
#include "systems/c1530.h"
#include "chips/m6522.h"
#include "systems/c1541.h"
#include "systems/c64.h"

#define EXPORT(name) __attribute__((export_name(#name)))

// stop reasons, mirrored in machine.ts
#define STOP_LIMIT      (0)   // cycle or frame budget used up
#define STOP_BREAKPOINT (1)   // an instruction at a breakpoint address is about to execute
#define STOP_JAM        (2)   // the CPU executed a JAM (KIL) opcode and is halted
#define STOP_STEP       (3)   // step() completed one instruction
// tick() results that are not stops (negative: run loops continue)
#define TICK_FETCH      (-2)  // the first cycle of an opcode fetch: an instruction boundary
#define TICK_STALLED    (-3)  // an opcode fetch repeated while RDY holds the CPU: not a new boundary

// keyboard queue timing, in PAL frames
#define KEY_DOWN_FRAMES (2)
#define KEY_UP_FRAMES   (2)
#define KEY_QUEUE_SIZE  (256)
// held keys (c64w_key_event): a key stays down at least HOLD_MIN_DOWN frames and up at least
// HOLD_MIN_UP frames, so a short tap still reaches the KERNAL's keyboard scan (about 60 per second)
#define HOLD_MIN_DOWN   (2)
#define HOLD_MIN_UP     (2)
#define HOLD_KEYS       (65)    // 64 matrix positions (line*8 + column) and RESTORE (64)
#define HOLD_RESTORE    (64)
#define HOLD_QUEUE_SIZE (128)
// one PAL frame (312 lines x 63 cycles) in microseconds, for kbd_update()
#define FRAME_US        (19950)

#define AUDIO_RING_SIZE (16384)

// wrapper state that belongs to the machine and is part of a snapshot
typedef struct {
    uint32_t magic;
    uint32_t version;
    double cycles;              // CPU clock ticks since cold start
    double frames;              // frames started since cold start (raster line 0 reached)
    uint32_t last_sync;         // 1: the last tick was an opcode fetch (instruction boundary)
    uint32_t key_head, key_tail;
    uint32_t key_phase;         // 0: idle, 1: key held down, 2: gap after release
    uint32_t key_frames;        // frames left in the current phase
    int32_t key_current;
    uint8_t key_queue[KEY_QUEUE_SIZE];
    // held keys: the matrix the CIA sees, the state after all queued events, and the queue
    uint8_t held[HOLD_KEYS];        // 1: down now
    uint8_t want[HOLD_KEYS];        // 1: down once the queue has drained
    double held_since[HOLD_KEYS];   // ws.frames when held[] last changed
    uint32_t hold_head, hold_tail;
    uint8_t hold_queue[HOLD_QUEUE_SIZE];   // bit 7: down, bits 0-6: key index
} wrapper_state_t;

#define SNAPSHOT_MAGIC   (0x34364343)  // "CC64"
#define SNAPSHOT_VERSION (2)

static c64_t sys;
static c64_t snap;          // scratch for c64_save_snapshot / c64_load_snapshot
static wrapper_state_t ws;
static uint8_t breakpoints[1<<16];
/* Write tracking: written[addr] = 1 after the CPU stored to addr (CPU address space, any bank;
   dummy writes of read-modify-write instructions included) since the last c64w_clear_written().
   Debugger state like breakpoints: not part of a snapshot, cleared by cold start and restore. */
static uint8_t written[1<<16];
static uint32_t num_breakpoints;

static uint8_t rom_staging[0x1000 + 0x2000 + 0x2000];   // chargen, basic, kernal
static uint32_t rgba[392 * 272];
static uint8_t io_buf[1<<16];

static float audio_ring[AUDIO_RING_SIZE];
static uint32_t audio_write;    // total samples written (wraps)
static uint32_t audio_read;     // total samples read (wraps)
static int audio_sample_rate = 44100;

// opcodes that halt the 6510 (JAM / KIL)
static const uint8_t jam_opcodes[12] = {
    0x02, 0x12, 0x22, 0x32, 0x42, 0x52, 0x62, 0x72, 0x92, 0xB2, 0xD2, 0xF2
};
static uint8_t is_jam[256];

/* Frame recording for the raster view and frame budget (T-076). Off by default; while off it
   costs one test per tick. While on, every cycle of the frame gets a tag saying what the CPU
   did in it (rec_tags[line * 63 + cycle]), writes to VIC-II registers and interrupt entries and
   exits are logged as events, and at each frame start (raster line 0) the finished frame is
   copied to the rec_last_* buffers the TypeScript side reads. Like breakpoints, nothing here is
   part of a snapshot; cold start and restore forget where the CPU is (the context stack).

   rec_map[addr] says what the program has at addr (filled by the TypeScript side):
   bits 0-5: the part (label) 1-56 of an instruction of the program, 0 for not the program;
   bit 6: count executions of the instruction here (a label); bit 7: an idle-wait loop.

   Tag of a cycle: bits 0-5 the class (REC_*, or REC_PART + part - 1 for the program's own code),
   bit 6 set while an interrupt is being served (any interrupt context on the stack). */
#define REC_CYCLES      (63 * 312)
#define REC_EVENTS      (256)
#define REC_COUNTS      (256)
#define REC_OTHER       (0)     // not the program, nor called by it (BASIC, the KERNAL's own loop)
#define REC_STOLEN      (1)     // the VIC-II held the CPU for a bad line
#define REC_IRQ         (2)     // serving an interrupt outside the program's code (KERNAL handler)
#define REC_CALL        (3)     // a subroutine outside the program that the program called (jsr)
#define REC_WAIT        (4)     // the program's own idle-wait loop
#define REC_SPRITE      (5)     // the VIC-II held the CPU to fetch sprite data (T-124)
#define REC_PART        (8)     // first tag of the program's own code: part 1
#define REC_IN_IRQ      (0x40)
#define REC_EV_WRITE    (1)     // a: register ($00-$3F), b: raster IRQ line after it, value
#define REC_EV_IRQ      (2)     // a: address of the handler's first instruction, value: $D019 latch
#define REC_EV_RTI      (3)     // a: where it returned to
#define REC_CTX_MAX     (16)
#define REC_CTX_IRQ     (1)
#define REC_CTX_CALL    (2)

typedef struct {
    uint16_t line;
    uint8_t cycle;
    uint8_t kind;
    uint16_t a;
    uint16_t b;
    uint16_t pc;        // the instruction that caused it (writes), or the interrupted one (irq)
    uint8_t value;
    uint8_t pad;
} rec_event_t;

typedef struct {
    uint32_t serial;        // frames finished since recording started
    uint32_t complete;      // 1: recorded from its first cycle
    uint32_t num_events;
    uint32_t lost_events;
    uint32_t irq_line;      // the raster IRQ line at the frame's start ($D011 bit 7, $D012)
    uint32_t irq_mask;      // $D01A at the frame's start
    uint32_t num_counts;
    double frame;           // ws.frames when it finished
} rec_header_t;

static uint8_t rec_on;
static uint8_t rec_map[1<<16];
static uint8_t rec_tags[REC_CYCLES];
static rec_event_t rec_events[REC_EVENTS];
static rec_header_t rec_hdr;
static uint16_t rec_count_addr[REC_COUNTS];
static uint32_t rec_count[REC_COUNTS];
static uint32_t rec_num_counts;
static uint16_t rec_count_index[1<<16]; // index + 1 into rec_count for counted addresses
// the finished frame
static uint8_t rec_last_tags[REC_CYCLES];
static rec_event_t rec_last_events[REC_EVENTS];
static rec_header_t rec_last_hdr;
static uint32_t rec_last_count[REC_COUNTS];
// where the CPU is: the instruction now executing and the interrupt/call contexts around it
static struct { uint8_t kind, sp; } rec_ctx[REC_CTX_MAX];
static int rec_nctx;
static int rec_valid;           // rec_pc etc. describe the instruction now executing
static uint16_t rec_pc;
static uint8_t rec_sp, rec_op;
static uint32_t rec_start;      // its first cycle (index into rec_tags)
static uint8_t rec_tag;         // the tag of its cycles

static void rec_forget(void) { rec_nctx = 0; rec_valid = 0; rec_tag = REC_OTHER; }

static void rec_event(int kind, uint32_t idx, uint16_t a, uint16_t b, uint16_t pc, uint8_t value) {
    if (rec_hdr.num_events >= REC_EVENTS) { rec_hdr.lost_events++; return; }
    rec_event_t* e = &rec_events[rec_hdr.num_events++];
    e->line = (uint16_t)(idx / 63);
    e->cycle = (uint8_t)(idx % 63);
    e->kind = (uint8_t)kind;
    e->a = a; e->b = b; e->pc = pc; e->value = value; e->pad = 0;
}

static void rec_frame_start(void) {
    rec_hdr.irq_line = sys.vic.rs.v_irqline;
    rec_hdr.irq_mask = sys.vic.reg.int_mask;
    rec_hdr.num_events = 0;
    rec_hdr.lost_events = 0;
    rec_hdr.complete = 1;
    rec_hdr.num_counts = rec_num_counts;
    for (uint32_t i = 0; i < rec_num_counts; i++) { rec_count[i] = 0; }
}

// the beam reached line 0: the frame that just ended becomes the last frame
static void rec_frame_end(void) {
    rec_hdr.serial++;
    rec_hdr.frame = ws.frames;
    rec_hdr.num_counts = rec_num_counts;
    memcpy(rec_last_tags, rec_tags, sizeof(rec_tags));
    memcpy(rec_last_events, rec_events, rec_hdr.num_events * sizeof(rec_event_t));
    memcpy(rec_last_count, rec_count, rec_num_counts * sizeof(uint32_t));
    rec_last_hdr = rec_hdr;
    rec_frame_start();
}

static inline uint8_t rec_stack(uint8_t sp) { return sys.ram[0x100 + sp]; }

// an instruction boundary: the CPU is about to execute the instruction at pc
static void rec_boundary(uint16_t pc, uint32_t idx) {
    const uint8_t sp = sys.cpu.S;
    if (rec_valid) {
        // contexts end when SP is back to where it was before them (rts, rti, or a reset stack)
        while (rec_nctx && sp >= rec_ctx[rec_nctx - 1].sp) {
            if (rec_ctx[rec_nctx - 1].kind == REC_CTX_IRQ) {
                rec_event(REC_EV_RTI, idx, pc, 0, rec_pc, 0);
            }
            rec_nctx--;
        }
        const uint8_t entry_sp = (uint8_t)(rec_sp - 3);
        const uint16_t pushed = (uint16_t)(rec_stack((uint8_t)(sp + 2)) | (rec_stack((uint8_t)(sp + 3)) << 8));
        if ((sp == entry_sp) && (pushed == rec_pc)) {
            // the CPU took an interrupt instead of the instruction at rec_pc (the same test as the
            // debugger's isInterruptEntry): its 7 cycles were the interrupt's
            if (rec_start <= idx) {
                for (uint32_t i = rec_start; i < idx; i++) {
                    const uint8_t c = rec_tags[i] & 0x3F;
                    rec_tags[i] = ((c == REC_STOLEN) || (c == REC_SPRITE))
                        ? (uint8_t)(c | REC_IN_IRQ) : (REC_IRQ | REC_IN_IRQ);
                }
            }
            if (rec_nctx < REC_CTX_MAX) {
                rec_ctx[rec_nctx].kind = REC_CTX_IRQ;
                rec_ctx[rec_nctx].sp = rec_sp;
                rec_nctx++;
            }
            rec_event(REC_EV_IRQ, rec_start, pc, 0, rec_pc, sys.vic.reg.int_latch);
        } else if ((rec_op == 0x20) && (rec_map[rec_pc] & 0x3F) && !(rec_map[pc] & 0x3F)) {
            // the program called a subroutine outside itself
            if (rec_nctx < REC_CTX_MAX) {
                rec_ctx[rec_nctx].kind = REC_CTX_CALL;
                rec_ctx[rec_nctx].sp = rec_sp;
                rec_nctx++;
            }
        }
    }
    const uint8_t m = rec_map[pc];
    uint8_t tag;
    if (m & 0x80) { tag = REC_WAIT; }
    else if (m & 0x3F) { tag = (uint8_t)(REC_PART - 1 + (m & 0x3F)); }
    else if (rec_nctx && rec_ctx[rec_nctx - 1].kind == REC_CTX_CALL) { tag = REC_CALL; }
    else if (rec_nctx) { tag = REC_IRQ; }
    else { tag = REC_OTHER; }
    for (int i = 0; i < rec_nctx; i++) {
        if (rec_ctx[i].kind == REC_CTX_IRQ) { tag |= REC_IN_IRQ; break; }
    }
    if (m & 0x40) {
        const uint16_t k = rec_count_index[pc];
        if (k) { rec_count[k - 1]++; }
    }
    rec_tag = tag;
    rec_pc = pc;
    rec_sp = sp;
    rec_op = mem_rd(&sys.mem_cpu, pc);
    rec_start = idx;
    rec_valid = 1;
}

/* One recorded cycle: tick() calls this after _c64_tick() with the beam position the cycle had
   (line, cycle) and whether the VIC-II held the CPU in it. */
static void rec_cycle(uint64_t pins, int stalled, uint32_t idx) {
    if (idx >= REC_CYCLES) { return; }
    if ((pins & M6502_SYNC) && !stalled) {
        rec_boundary(M6502_GET_ADDR(pins), idx);
    }
    if (stalled) {
        /* T-124: which unit held the CPU. A bad line takes cycles 12 to 54 of its line, sprite
           fetches the cycles 55 to 62 and 0 to 10 (measured in frame-budget.test.ts; Bauer 3.6.3:
           the sprite accesses are at the end of a line and the start of the next). */
        const uint32_t c = idx % 63;
        const uint8_t unit = ((c >= 12) && (c <= 54)) ? REC_STOLEN : REC_SPRITE;
        rec_tags[idx] = (uint8_t)(unit | (rec_tag & REC_IN_IRQ));
    } else {
        rec_tags[idx] = rec_tag;
    }
    if (!(pins & M6502_RW)) {
        const uint16_t addr = M6502_GET_ADDR(pins);
        if (sys.io_mapped && ((addr & 0xFC00) == 0xD000) && !M6510_CHECK_IO(pins)) {
            rec_event(REC_EV_WRITE, idx, addr & 0x3F, sys.vic.rs.v_irqline, rec_pc, M6502_GET_DATA(pins));
        }
    }
}

/* Recording on (1) or off (0). On: rec_map must be filled first (c64w_rec_map) and
   c64w_rec_counted() called; the first frame is marked incomplete. */
EXPORT(c64w_rec_enable) void c64w_rec_enable(int on) {
    rec_on = on ? 1 : 0;
    rec_forget();
    memset(&rec_hdr, 0, sizeof(rec_hdr));
    memset(&rec_last_hdr, 0, sizeof(rec_last_hdr));
    rec_frame_start();
    rec_hdr.complete = 0;
}
EXPORT(c64w_rec_map) uint8_t* c64w_rec_map(void) { return rec_map; }
// after filling rec_map: collect the addresses whose executions are counted (bit 6)
EXPORT(c64w_rec_counted) int c64w_rec_counted(void) {
    memset(rec_count_index, 0, sizeof(rec_count_index));
    rec_num_counts = 0;
    for (uint32_t a = 0; a < 0x10000 && rec_num_counts < REC_COUNTS; a++) {
        if (rec_map[a] & 0x40) {
            rec_count_addr[rec_num_counts] = (uint16_t)a;
            rec_num_counts++;
            rec_count_index[a] = (uint16_t)rec_num_counts;
        }
    }
    return (int)rec_num_counts;
}
EXPORT(c64w_rec_last_tags) uint8_t* c64w_rec_last_tags(void) { return rec_last_tags; }
EXPORT(c64w_rec_last_events) rec_event_t* c64w_rec_last_events(void) { return rec_last_events; }
EXPORT(c64w_rec_last_header) rec_header_t* c64w_rec_last_header(void) { return &rec_last_hdr; }
EXPORT(c64w_rec_last_counts) uint32_t* c64w_rec_last_counts(void) { return rec_last_count; }
EXPORT(c64w_rec_count_addrs) uint16_t* c64w_rec_count_addrs(void) { return rec_count_addr; }
/* T-124: the frame being recorded. Its tags are this frame's up to the beam and still the frame
   before's from there on (rec_tags is never cleared); events and counts are this frame's so far. */
EXPORT(c64w_rec_cur_tags) uint8_t* c64w_rec_cur_tags(void) { return rec_tags; }
EXPORT(c64w_rec_cur_events) rec_event_t* c64w_rec_cur_events(void) { return rec_events; }
EXPORT(c64w_rec_cur_header) rec_header_t* c64w_rec_cur_header(void) { return &rec_hdr; }
EXPORT(c64w_rec_cur_counts) uint32_t* c64w_rec_cur_counts(void) { return rec_count; }
/* The beam: the index (line * 63 + cycle) of the next cycle to be recorded. */
EXPORT(c64w_rec_beam) uint32_t c64w_rec_beam(void) {
    const uint32_t v = sys.vic.rs.v_count, h = sys.vic.rs.h_count;
    if (h) { return v * 63u + h; }
    // the tick with h_count 0 starts the next line (see tick()); after line 311 the frame is whole
    return (v >= 311) ? REC_CYCLES : (v + 1) * 63u;
}

/* SID write log for the SID view (T-077). Off by default; while off it costs one test per CPU
   write cycle. While on, every CPU store to the SID ($D400-$D7FF while I/O is mapped in; the SID
   repeats every 32 bytes) is logged with when it happened and the instruction that did it, in a
   ring of SID_LOG_SIZE events; sid_log_total counts all logged events. Not part of a snapshot:
   restore (c64w_load) drops the events later than the restored state, cold start drops all. */
#define SID_LOG_SIZE (2048)   // 48 KB: what fits in the fixed 4 MB of wasm memory
typedef struct {
    double cycles;      // ws.cycles at the store (CPU cycles since cold start)
    double frame;       // ws.frames at the store
    uint16_t line;      // raster line 0-311
    uint8_t cycle;      // cycle in the line 0-62
    uint8_t reg;        // register 0-31 (address & $1F)
    uint16_t pc;        // the instruction that stored
    uint8_t value;
    uint8_t pad;
} sid_event_t;
static uint8_t sid_log_on;
static sid_event_t sid_log[SID_LOG_SIZE];
static uint32_t sid_log_total;
static uint32_t sid_log_valid;  // events at the end of the ring that are still true (<= SID_LOG_SIZE)
static uint16_t sid_pc;         // the instruction now executing (kept only while the log is on)

static void sid_log_cycle(uint64_t pins, int stalled, uint16_t line, uint8_t cycle) {
    if ((pins & M6502_SYNC) && !stalled) { sid_pc = M6502_GET_ADDR(pins); return; }
    if (pins & M6502_RW) { return; }
    const uint16_t addr = M6502_GET_ADDR(pins);
    if (!sys.io_mapped || ((addr & 0xFC00) != 0xD400) || M6510_CHECK_IO(pins)) { return; }
    sid_event_t* e = &sid_log[sid_log_total % SID_LOG_SIZE];
    e->cycles = ws.cycles;
    e->frame = ws.frames;
    e->line = line;
    e->cycle = cycle;
    e->reg = (uint8_t)(addr & 0x1F);
    e->pc = sid_pc;
    e->value = M6502_GET_DATA(pins);
    e->pad = 0;
    sid_log_total++;
    if (sid_log_valid < SID_LOG_SIZE) { sid_log_valid++; }
}

/* drop logged events later than the machine's current cycle count (after a restore). Events
   the ring has already overwritten cannot be told apart, so the log may end up empty; then the
   count starts again from 0. */
static void sid_log_truncate(void) {
    while (sid_log_valid && sid_log[(sid_log_total - 1) % SID_LOG_SIZE].cycles > ws.cycles) {
        sid_log_total--;
        sid_log_valid--;
    }
    if (sid_log_valid == 0) { sid_log_total = 0; }
}

EXPORT(c64w_sid_log_enable) void c64w_sid_log_enable(int on) {
    sid_log_on = on ? 1 : 0;
    sid_log_total = sid_log_valid = 0;
    sid_pc = (uint16_t)(ws.last_sync ? M6502_GET_ADDR(sys.pins) : sys.cpu.PC);
}
EXPORT(c64w_sid_log) sid_event_t* c64w_sid_log(void) { return sid_log; }
EXPORT(c64w_sid_log_total) double c64w_sid_log_total(void) { return (double)sid_log_total; }
EXPORT(c64w_sid_log_valid) int c64w_sid_log_valid(void) { return (int)sid_log_valid; }
EXPORT(c64w_sid_log_size) int c64w_sid_log_size(void) { return SID_LOG_SIZE; }
EXPORT(c64w_sid_event_size) int c64w_sid_event_size(void) { return (int)sizeof(sid_event_t); }

/* The SID's registers as the chip holds them (they are write-only for the CPU, T-077), rebuilt
   from chips' m6581 state, which keeps every written value: 0-24 the registers $D400-$D418
   (unused bits read 0: bits 4-7 of the pulse width high bytes and bit 3 of $D417, which chips
   does not keep, and bits 3-7 of $D415), 25-27 each voice's envelope level, 28-30 each voice's
   envelope state (0 off, 1 attack, 2 decay or sustain, 3 release), 31 voice 3's oscillator
   ($D41B). */
static uint8_t sid_out[32];
EXPORT(c64w_sid_state) uint8_t* c64w_sid_state(void) {
    for (int i = 0; i < 3; i++) {
        const m6581_voice_t* v = &sys.sid.voice[i];
        uint8_t* r = sid_out + i * 7;
        r[0] = (uint8_t)(v->freq & 0xFF);
        r[1] = (uint8_t)(v->freq >> 8);
        r[2] = (uint8_t)(v->pulse_width & 0xFF);
        r[3] = (uint8_t)((v->pulse_width >> 8) & 0x0F);
        r[4] = v->ctrl;
        r[5] = (uint8_t)(((v->env_attack_add & 0x0F) << 4) | (v->env_decay_sub & 0x0F));
        r[6] = (uint8_t)((((v->env_sustain_level / 0x11) & 0x0F) << 4) | (v->env_release_sub & 0x0F));
        sid_out[25 + i] = (uint8_t)(v->env_cur_level & 0xFF);
        sid_out[28 + i] = (uint8_t)v->env_state;
    }
    const m6581_filter_t* f = &sys.sid.filter;
    sid_out[21] = (uint8_t)(f->cutoff & 7);
    sid_out[22] = (uint8_t)((f->cutoff >> 3) & 0xFF);
    sid_out[23] = (uint8_t)(((f->resonance & 0x0F) << 4) | (f->voices & 0x07));
    sid_out[24] = (uint8_t)(((f->mode & 0x0F) << 4) | (f->volume & 0x0F));
    sid_out[31] = (uint8_t)(sys.sid.voice[2].wav_output >> 4);
    return sid_out;
}

static void audio_cb(const float* samples, int num_samples, void* user_data) {
    (void)user_data;
    for (int i = 0; i < num_samples; i++) {
        audio_ring[audio_write % AUDIO_RING_SIZE] = samples[i];
        audio_write++;
    }
    // drop the oldest samples if the reader fell behind
    if ((uint32_t)(audio_write - audio_read) > AUDIO_RING_SIZE) {
        audio_read = audio_write - AUDIO_RING_SIZE;
    }
}

EXPORT(c64w_rom_buffer) uint8_t* c64w_rom_buffer(void) { return rom_staging; }
EXPORT(c64w_io_buffer) uint8_t* c64w_io_buffer(void) { return io_buf; }
EXPORT(c64w_ram) uint8_t* c64w_ram(void) { return sys.ram; }
EXPORT(c64w_color_ram) uint8_t* c64w_color_ram(void) { return sys.color_ram; }
EXPORT(c64w_breakpoints) uint8_t* c64w_breakpoints(void) { return breakpoints; }
EXPORT(c64w_written) uint8_t* c64w_written(void) { return written; }
EXPORT(c64w_clear_written) void c64w_clear_written(void) { memset(written, 0, sizeof(written)); }
EXPORT(c64w_palette) const uint32_t* c64w_palette(void) { return (const uint32_t*)m6569_palette().ptr; }

EXPORT(c64w_set_sample_rate) void c64w_set_sample_rate(int hz) { audio_sample_rate = hz; }

// cold start: power-on state, RAM pattern, ROMs from the staging buffer
EXPORT(c64w_cold_start) void c64w_cold_start(void) {
    for (int i = 0; i < 12; i++) { is_jam[jam_opcodes[i]] = 1; }
    c64_init(&sys, &(c64_desc_t){
        .joystick_type = C64_JOYSTICKTYPE_NONE,
        .audio = {
            .callback = { .func = audio_cb },
            .sample_rate = audio_sample_rate,
        },
        .roms = {
            .chars  = { .ptr = rom_staging,          .size = 0x1000 },
            .basic  = { .ptr = rom_staging + 0x1000, .size = 0x2000 },
            .kernal = { .ptr = rom_staging + 0x3000, .size = 0x2000 },
        },
    });
    memset(&ws, 0, sizeof(ws));
    ws.magic = SNAPSHOT_MAGIC;
    ws.version = SNAPSHOT_VERSION;
    ws.key_current = -1;
    audio_read = audio_write = 0;
    c64w_clear_written();
    rec_forget();
    sid_log_total = sid_log_valid = 0;
}

/* Held keys are a plain 8x8 matrix (plus RESTORE) kept next to chips' kbd_t, which only has
   four key slots and models keys as characters with a SHIFT flag. After chips recomputes its
   scanout masks (kbd_key_down/kbd_key_up/kbd_update), OR the held keys in. In chips' terms a
   "line" is a CIA-1 port A bit ($DC00, driven) and a "column" a port B bit ($DC01, read);
   _c64_tick reads the masks through kbd_scan_columns() and checks scanout_column_masks[8] bit 0
   for RESTORE (NMI). No ghosting is modelled, as in chips. */
static void apply_held(void) {
    _kbd_update_scanout_masks(&sys.kbd);
    for (int k = 0; k < 64; k++) {
        if (ws.held[k]) {
            const int line = k >> 3, column = k & 7;
            sys.kbd.scanout_column_masks[line] |= (uint16_t)(1 << column);
            sys.kbd.scanout_line_masks[column] |= (uint16_t)(1 << line);
        }
    }
    if (ws.held[HOLD_RESTORE]) {
        sys.kbd.scanout_column_masks[8] |= 1;
        sys.kbd.scanout_line_masks[0] |= (1 << 8);
    }
}

// apply queued key events whose minimum hold time has passed, in order; force = ignore timing
static int hold_drain(int force) {
    int changed = 0;
    while (ws.hold_head != ws.hold_tail) {
        const uint8_t ev = ws.hold_queue[ws.hold_tail % HOLD_QUEUE_SIZE];
        const int key = ev & 0x7F, down = (ev & 0x80) ? 1 : 0;
        if (ws.held[key] != down) {
            const double min = ws.held[key] ? HOLD_MIN_DOWN : HOLD_MIN_UP;
            if (!force && (ws.frames - ws.held_since[key] < min)) { break; }
            ws.held[key] = (uint8_t)down;
            ws.held_since[key] = ws.frames;
            changed = 1;
        }
        ws.hold_tail++;
        force = 0;
    }
    return changed;
}

/* Press (down=1) or release (down=0) a key by matrix index (line*8 + column, 64 = RESTORE).
   Takes effect now if timing allows, else at a later frame start, always in call order.
   Returns 0 for a bad index. */
EXPORT(c64w_key_event) int c64w_key_event(int key, int down) {
    if ((key < 0) || (key >= HOLD_KEYS)) { return 0; }
    down = down ? 1 : 0;
    if (ws.want[key] == down) { return 1; }
    ws.want[key] = (uint8_t)down;
    if ((uint32_t)(ws.hold_head - ws.hold_tail) >= HOLD_QUEUE_SIZE) {
        hold_drain(1);   // queue full: apply the oldest event now
    }
    ws.hold_queue[ws.hold_head % HOLD_QUEUE_SIZE] = (uint8_t)(key | (down << 7));
    ws.hold_head++;
    if (hold_drain(0)) { apply_held(); }
    return 1;
}

// release every held key now and drop queued events
EXPORT(c64w_release_keys) void c64w_release_keys(void) {
    for (int k = 0; k < HOLD_KEYS; k++) {
        if (ws.held[k]) { ws.held_since[k] = ws.frames; }
        ws.held[k] = ws.want[k] = 0;
    }
    ws.hold_head = ws.hold_tail = 0;
    apply_held();
}

// 1 if the key (matrix index) is down in the matrix now
EXPORT(c64w_key_held) int c64w_key_held(int key) {
    return ((key >= 0) && (key < HOLD_KEYS)) ? ws.held[key] : 0;
}

static void key_frame_tick(void) {
    // advance the typing state machine by one frame
    if (ws.key_phase == 1) {
        if (--ws.key_frames == 0) {
            kbd_key_up(&sys.kbd, ws.key_current);
            ws.key_phase = 2;
            ws.key_frames = KEY_UP_FRAMES;
        }
    } else if (ws.key_phase == 2) {
        if (--ws.key_frames == 0) {
            ws.key_phase = 0;
            ws.key_current = -1;
        }
    }
    if ((ws.key_phase == 0) && (ws.key_head != ws.key_tail)) {
        ws.key_current = ws.key_queue[ws.key_tail % KEY_QUEUE_SIZE];
        ws.key_tail++;
        kbd_key_down(&sys.kbd, ws.key_current);
        ws.key_phase = 1;
        ws.key_frames = KEY_DOWN_FRAMES;
    }
    kbd_update(&sys.kbd, FRAME_US);
    hold_drain(0);
    apply_held();
}

/* One clock tick; returns a STOP_* reason or -1 to continue.

   Instruction boundaries: chips' m6502 sets SYNC on the pins it returns for an opcode fetch.
   When the VIC-II holds RDY low (bad lines, sprite DMA) and the CPU's next cycle is a read,
   m6502_tick() returns the same pins again without doing anything, so a stalled opcode fetch
   shows SYNC with the same address on every stolen cycle. Only the first of these is a new
   instruction boundary: a breakpoint fires and a step ends there, and the stolen cycles count
   towards the instruction that follows. Whether a tick was such a repeat is decided from the
   pins going in (RW and RDY both set), which are part of c64_t and so of every snapshot. */
/* T-012: what the CPU reads from colour RAM. The chip stores 4 bits per cell; the upper 4 data
   lines are not connected to it, so their value on a read is not the cell's ("Mapping the
   Commodore 64", 55296-56319: the upper bits are random, mask them with AND 15). A real machine
   shows whatever was left on the bus. This core returns them as 1s, like the unused bits of the
   VIC-II's colour registers: deterministic, and never equal to the plain colour number, so code
   that compares without masking fails here as it would, sooner or later, on hardware. */
static inline uint8_t color_ram_read(uint16_t addr) {
    return (uint8_t)((sys.color_ram[addr & 0x3FF] & 0x0F) | 0xF0);
}

static inline int tick(void) {
    const uint16_t prev_v = sys.vic.rs.v_count;
    const uint8_t prev_h = sys.vic.rs.h_count;
    const bool stalled = (sys.pins & (M6502_RW|M6502_RDY)) == (M6502_RW|M6502_RDY);
    const uint64_t pins_in = sys.pins;
    uint64_t pins = _c64_tick(&sys, sys.pins);
    /* T-012: colour RAM is 4 bits wide. chips stores and returns whole bytes; here a write keeps
       only the low nibble and a CPU read gets the upper nibble as 1s (see color_ram_read). The
       condition is the one _c64_tick uses to decide that this cycle accessed colour RAM: the
       address and RW the CPU put out in this tick, and RDY as it came in. */
    if (!((pins_in & M6502_RDY) && (pins & M6502_RW)) && !M6510_CHECK_IO(pins) && sys.io_mapped) {
        const uint16_t a = M6502_GET_ADDR(pins);
        if ((a >= 0xD800) && (a < 0xDC00)) {
            sys.color_ram[a & 0x3FF] &= 0x0F;
            if (pins & M6502_RW) { M6502_SET_DATA(pins, color_ram_read(a)); }
        }
    }
    sys.pins = pins;
    ws.cycles += 1.0;
    if ((sys.vic.rs.v_count == 0) && (prev_v != 0)) {
        ws.frames += 1.0;
        key_frame_tick();
        if (rec_on) { rec_frame_end(); }
    }
    if (sid_log_on) {
        if (prev_h) { sid_log_cycle(pins, stalled, prev_v, (uint8_t)prev_h); }
        else { sid_log_cycle(pins, stalled, sys.vic.rs.v_count, 0); }
    }
    if (rec_on) {
        // the VIC-II starts a new line in the tick where h_count was 0 (_m6569_tick)
        const uint32_t idx = prev_h ? (uint32_t)prev_v * 63u + prev_h : (uint32_t)sys.vic.rs.v_count * 63u;
        rec_cycle(pins, stalled, idx);
    }
    if (!(pins & M6502_RW)) {
        written[M6502_GET_ADDR(pins)] = 1;
    }
    ws.last_sync = (pins & M6502_SYNC) ? 1 : 0;
    if (ws.last_sync) {
        if (stalled) {
            return TICK_STALLED;
        }
        if (num_breakpoints && breakpoints[M6502_GET_ADDR(pins)]) {
            return STOP_BREAKPOINT;
        }
        return TICK_FETCH;
    } else if (is_jam[sys.cpu.IR >> 3]) {
        return STOP_JAM;
    }
    return -1;
}

EXPORT(c64w_run_cycles) int c64w_run_cycles(double max_cycles) {
    for (double i = 0; i < max_cycles; i += 1.0) {
        int r = tick();
        if (r >= 0) { return r; }
    }
    return STOP_LIMIT;
}

// run until n more frames have started (raster line 0), or a stop
EXPORT(c64w_run_frames) int c64w_run_frames(int n) {
    const double target = ws.frames + n;
    while (ws.frames < target) {
        int r = tick();
        if (r >= 0) { return r; }
    }
    return STOP_LIMIT;
}

// run until the next instruction boundary
EXPORT(c64w_step) int c64w_step(void) {
    // an instruction takes at most 8 cycles plus up to ~43 stolen by the VIC-II
    for (int i = 0; i < 1000; i++) {
        int r = tick();
        if (r == STOP_JAM) { return r; }
        if ((r == TICK_FETCH) || (r == STOP_BREAKPOINT)) { return STOP_STEP; }
    }
    return STOP_JAM;
}

EXPORT(c64w_set_breakpoint_count) void c64w_set_breakpoint_count(uint32_t n) { num_breakpoints = n; }

EXPORT(c64w_a) int c64w_a(void) { return sys.cpu.A; }
EXPORT(c64w_x) int c64w_x(void) { return sys.cpu.X; }
EXPORT(c64w_y) int c64w_y(void) { return sys.cpu.Y; }
EXPORT(c64w_s) int c64w_s(void) { return sys.cpu.S; }
EXPORT(c64w_p) int c64w_p(void) { return sys.cpu.P; }
EXPORT(c64w_pc) int c64w_pc(void) {
    // at an instruction boundary the address bus holds the opcode address
    return ws.last_sync ? M6502_GET_ADDR(sys.pins) : sys.cpu.PC;
}
EXPORT(c64w_at_boundary) int c64w_at_boundary(void) { return (int)ws.last_sync; }
EXPORT(c64w_cycles) double c64w_cycles(void) { return ws.cycles; }
EXPORT(c64w_frames) double c64w_frames(void) { return ws.frames; }
EXPORT(c64w_raster_line) int c64w_raster_line(void) { return _m6569_rs_raster(&sys.vic.rs); }
EXPORT(c64w_raster_cycle) int c64w_raster_cycle(void) { return sys.vic.rs.h_count; }

/* Read one byte as the CPU would see it now, without side effects.
   I/O chip reads run on a copy of the chip, so read-to-clear registers
   ($D01E, $D01F, $DC0D, $DD0D) are not cleared. */
static uint8_t peek(uint16_t addr) {
    if (addr < 2) {
        if (addr == 0) { return sys.cpu.io_ddr; }
        m6502_t c = sys.cpu;
        uint8_t inp = c.in_cb ? c.in_cb(c.user_data) : 0;
        return ((inp | (c.io_floating & c.io_drive)) & ~c.io_ddr) | (c.io_out & c.io_ddr);
    }
    if (sys.io_mapped && ((addr & 0xF000) == 0xD000)) {
        if (addr < 0xD400) {
            static m6569_t v;
            v = sys.vic;
            uint64_t p = _m6569_read(&v, M6569_CS | M6569_RW | (addr & M6569_REG_MASK));
            return M6569_GET_DATA(p);
        } else if (addr < 0xD800) {
            static m6581_t s;
            s = sys.sid;
            uint64_t p = _m6581_read(&s, M6581_CS | M6581_RW | (addr & M6581_ADDR_MASK));
            return M6581_GET_DATA(p);
        } else if (addr < 0xDC00) {
            return color_ram_read(addr);
        } else if (addr < 0xDD00) {
            static m6526_t c;
            c = sys.cia_1;
            return _m6526_read(&c, addr & M6526_RS);
        } else if (addr < 0xDE00) {
            static m6526_t c;
            c = sys.cia_2;
            return _m6526_read(&c, addr & M6526_RS);
        }
        return 0xFF;   // I/O 1 / I/O 2 are open: no cartridge
    }
    return mem_rd(&sys.mem_cpu, addr);
}

// fill io_buf[0..len) with CPU-view bytes starting at addr (wraps at $FFFF)
EXPORT(c64w_peek_range) void c64w_peek_range(int addr, int len) {
    for (int i = 0; i < len; i++) {
        io_buf[i] = peek((uint16_t)(addr + i));
    }
}

/* Write one byte as a CPU store would, including I/O side effects
   (writing $D020 changes the border, writing $DC0D changes the CIA mask). */
static void poke(uint16_t addr, uint8_t data) {
    if (addr < 2) {
        uint64_t p = M6502_MAKE_PINS(0, addr, data);
        m6510_iorq(&sys.cpu, p);
        return;
    }
    if (sys.io_mapped && ((addr & 0xF000) == 0xD000)) {
        if (addr < 0xD400) {
            uint64_t p = M6569_CS | (addr & M6569_REG_MASK);
            M6569_SET_DATA(p, data);
            _m6569_write(&sys.vic, p);
        } else if (addr < 0xD800) {
            uint64_t p = M6581_CS | (addr & M6581_ADDR_MASK);
            M6581_SET_DATA(p, data);
            _m6581_write(&sys.sid, p);
        } else if (addr < 0xDC00) {
            sys.color_ram[addr & 0x3FF] = data & 0x0F;
        } else if (addr < 0xDD00) {
            _m6526_write(&sys.cia_1, addr & M6526_RS, data);
        } else if (addr < 0xDE00) {
            _m6526_write(&sys.cia_2, addr & M6526_RS, data);
        }
        return;
    }
    mem_wr(&sys.mem_cpu, addr, data);
}

// write io_buf[0..len) to addr.. as CPU stores
EXPORT(c64w_poke_range) void c64w_poke_range(int addr, int len) {
    for (int i = 0; i < len; i++) {
        poke((uint16_t)(addr + i), io_buf[i]);
    }
}

// queue a key (chips key code); returns 0 if the key code is not on the C64 keyboard
EXPORT(c64w_queue_key) int c64w_queue_key(int code) {
    if ((code < 0) || (code >= KBD_MAX_KEYS) || (sys.kbd.key_masks[code] == 0)) { return 0; }
    if ((uint32_t)(ws.key_head - ws.key_tail) >= KEY_QUEUE_SIZE) { return 0; }
    ws.key_queue[ws.key_head % KEY_QUEUE_SIZE] = (uint8_t)code;
    ws.key_head++;
    return 1;
}
EXPORT(c64w_key_queue_length) int c64w_key_queue_length(void) {
    return (int)(ws.key_head - ws.key_tail) + (ws.key_phase != 0 ? 1 : 0);
}

EXPORT(c64w_joystick) void c64w_joystick(int port, int mask) {
    if (port == 1) { c64_joystick(&sys, (uint8_t)mask, sys.joy_joy2_mask); }
    else           { c64_joystick(&sys, sys.joy_joy1_mask, (uint8_t)mask); }
}

// convert the visible area of the indexed framebuffer to RGBA8
EXPORT(c64w_framebuffer) uint32_t* c64w_framebuffer(void) {
    const uint32_t* pal = (const uint32_t*)m6569_palette().ptr;
    for (int y = 0; y < 272; y++) {
        const uint8_t* src = sys.fb + y * M6569_FRAMEBUFFER_WIDTH;
        uint32_t* dst = rgba + y * 392;
        for (int x = 0; x < 392; x++) {
            dst[x] = pal[src[x] & 0x0F];
        }
    }
    return rgba;
}
/* The picture as the VIC-II would draw it from memory and registers as they are now (T-022).
   Paused mid-frame, sys.fb holds this frame's lines above the raster beam and the previous
   frame's below it, so a store the beam has not reached yet is not visible. This runs the whole
   machine for one more frame with the CPU held off the bus (RDY low: the 6510 stops at its next
   read cycle, which at an instruction boundary is the opcode fetch, so it executes nothing),
   copies the visible area to RGBA in held_rgba, and then puts every byte of sys back. Nothing
   in ws, written[] or the audio ring changes (the SID's callback is off meanwhile), so cycle count, frame count, write tracking and
   step-back snapshots are exactly as before the call. The backup uses `snap`, the scratch of
   c64w_save/c64w_load, which keep nothing in it between calls. */
static uint32_t held_rgba[392 * 272];
EXPORT(c64w_held_framebuffer) uint32_t* c64w_held_framebuffer(void) {
    memcpy(&snap, &sys, offsetof(c64_t, c1530));
    sys.audio.callback.func = 0;   // no samples from this frame reach the audio ring
    for (int i = 0; i < M6569_HTOTAL * M6569_VTOTAL; i++) {
        sys.pins = _c64_tick(&sys, sys.pins | M6502_RDY);
    }
    const uint32_t* pal = (const uint32_t*)m6569_palette().ptr;
    for (int y = 0; y < 272; y++) {
        const uint8_t* src = sys.fb + y * M6569_FRAMEBUFFER_WIDTH;
        uint32_t* dst = held_rgba + y * 392;
        for (int x = 0; x < 392; x++) {
            dst[x] = pal[src[x] & 0x0F];
        }
    }
    memcpy(&sys, &snap, offsetof(c64_t, c1530));
    return held_rgba;
}

EXPORT(c64w_fb_width) int c64w_fb_width(void) { return 392; }
EXPORT(c64w_fb_height) int c64w_fb_height(void) { return 272; }
EXPORT(c64w_fb_indexed) uint8_t* c64w_fb_indexed(void) { return sys.fb; }
EXPORT(c64w_fb_stride) int c64w_fb_stride(void) { return M6569_FRAMEBUFFER_WIDTH; }

// copy pending audio samples into the ring's linear view; returns the count
EXPORT(c64w_audio_available) int c64w_audio_available(void) { return (int)(audio_write - audio_read); }
EXPORT(c64w_audio_ring) float* c64w_audio_ring(void) { return audio_ring; }
EXPORT(c64w_audio_read_pos) int c64w_audio_read_pos(void) { return (int)(audio_read % AUDIO_RING_SIZE); }
EXPORT(c64w_audio_consume) void c64w_audio_consume(int n) { audio_read += (uint32_t)n; }
EXPORT(c64w_audio_ring_size) int c64w_audio_ring_size(void) { return AUDIO_RING_SIZE; }
EXPORT(c64w_sample_rate) int c64w_sample_rate(void) { return audio_sample_rate; }

/* Snapshots: wrapper_state_t followed by the c64_t up to (not including)
   the unused datasette and floppy, which are large and always disabled. */
#define SNAP_C64_BYTES (offsetof(c64_t, c1530))

EXPORT(c64w_snapshot_size) int c64w_snapshot_size(void) {
    return (int)(sizeof(wrapper_state_t) + SNAP_C64_BYTES);
}

static uint8_t snapshot_out[sizeof(wrapper_state_t) + offsetof(c64_t, c1530)];
EXPORT(c64w_snapshot_out) uint8_t* c64w_snapshot_out(void) { return snapshot_out; }

// write a snapshot to snapshot_out
EXPORT(c64w_save) void c64w_save(void) {
    c64_save_snapshot(&sys, &snap);
    memcpy(snapshot_out, &ws, sizeof(ws));
    memcpy(snapshot_out + sizeof(ws), &snap, SNAP_C64_BYTES);
}

// load a snapshot from snapshot_out; returns 0 if it is not a valid snapshot
EXPORT(c64w_load) int c64w_load(void) {
    wrapper_state_t w;
    memcpy(&w, snapshot_out, sizeof(w));
    if ((w.magic != SNAPSHOT_MAGIC) || (w.version != SNAPSHOT_VERSION)) { return 0; }
    // fill the tail (datasette, floppy) in snapshot form from the current machine
    c64_save_snapshot(&sys, &snap);
    memcpy(&snap, snapshot_out + sizeof(ws), SNAP_C64_BYTES);
    if (!c64_load_snapshot(&sys, C64_SNAPSHOT_VERSION, &snap)) { return 0; }
    ws = w;
    audio_read = audio_write;
    c64w_clear_written();
    rec_forget();
    sid_log_truncate();
    return 1;
}
