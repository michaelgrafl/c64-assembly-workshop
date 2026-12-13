// The planned course: every module with its project, and the memory landmarks the course map
// shows. One place for this data (T-009); lessons say which module they belong to by their id, and
// which instructions and landmarks they introduce in their front matter (`introduces`).
// The module list follows docs/design.md, "Curriculum".

export interface CourseModule {
  /** "0" … "10", or "pong" for the milestone. */
  id: string;
  /** The module number lessons use (`2` for lessons 2.x); null for the milestone (see `lessons`). */
  number: number | null;
  title: string;
  /** One sentence: what the module covers. */
  summary: string;
  /** What the learner builds at the end. */
  project: string;
  milestone?: true;
  /**
   * The milestone's lessons, by id (T-084). A lesson's id carries a module number, and the Pong
   * milestone has none: its project is lesson 6.5 on disk and belongs here, not to module 6.
   */
  lessons?: readonly string[];
}

export const MODULES: readonly CourseModule[] = [
  {
    id: '0',
    number: 0,
    title: 'Meet the machine',
    summary: 'Hex and binary, the memory map, registers. Your first store.',
    project: 'Change the border colour',
  },
  {
    id: '1',
    number: 1,
    title: 'Registers and memory',
    summary: 'Load, store, copy. Addressing modes, screen RAM and colour RAM.',
    project: 'Your name on the screen',
  },
  {
    id: '2',
    number: 2,
    title: 'Loops and branches',
    summary: 'Flags, compare, branches. Indexed addressing.',
    project: 'Colour bars',
  },
  {
    id: '3',
    number: 3,
    title: 'Arithmetic',
    summary: 'Carry, 16-bit maths, BCD, shifts and masks.',
    project: 'A score counter',
  },
  {
    id: '4',
    number: 4,
    title: 'Structure',
    summary: 'Subroutines, the stack, tables, (zp),Y.',
    project: 'plot(x, y, char) and a playfield',
  },
  {
    id: '5',
    number: 5,
    title: 'Time and input',
    summary: 'The frame loop, waiting for the raster, joystick and keyboard.',
    project: 'A paddle moving at 50 Hz',
  },
  {
    id: '6',
    number: 6,
    title: 'Sprites',
    summary: 'Sprites, the 9th X bit, velocity.',
    project: 'A bouncing ball',
  },
  {
    id: 'pong',
    number: null,
    title: 'Milestone: Pong',
    summary: 'Two paddles, a ball, a score.',
    project: 'Your first complete game',
    milestone: true,
    lessons: ['6.5'],
  },
  {
    id: '7',
    number: 7,
    title: 'Interrupts',
    summary: 'IRQs and raster interrupts.',
    project: 'Score panel plus playfield',
  },
  {
    id: '8',
    number: 8,
    title: 'Collisions and state',
    summary: 'Collisions, brick maps, custom characters, state machines.',
    project: 'Ball breaks bricks',
  },
  {
    id: '9',
    number: 9,
    title: 'Sound',
    summary: 'SID voices, ADSR, a small effects driver.',
    project: 'Bounce and break sounds',
  },
  {
    id: '10',
    number: 10,
    title: 'Capstone: Breakout',
    summary: 'Title screen, levels, lives, tuning.',
    project: 'breakout.prg that runs on a real C64',
  },
];

export interface Landmark {
  address: number;
  /** What lives there, short. */
  name: string;
}

/**
 * Memory landmarks shown on the course map, in course order. Lessons mark the ones they introduce
 * (`introduces.addresses`); the content tests require every such address to be listed here. The
 * planned ones (not introduced by a lesson yet) are checked against the emulator source the app
 * runs (tools/emulator/vendor/chips): VIC-II registers from the `m6569_registers_t` layout in
 * chips/m6569.h with the VIC-II at $D000 and the SID at $D400 (systems/c64.h, I/O decoding), SID
 * register 24 = mode/volume (M6581_MODE_VOL), CIA 1 port A ($DC00) reading joystick 2
 * (systems/c64.h, "tick CIA-1"), sprite pointers at video matrix + $3F8 (m6569.h), and the IRQ
 * vector $0314 by `modules.test.ts` against the KERNAL ROM.
 */
export const LANDMARKS: readonly Landmark[] = [
  { address: 0x0810, name: 'your program' },
  { address: 0xd020, name: 'border colour' },
  { address: 0xd021, name: 'background colour' },
  { address: 0xc000, name: 'free RAM' },
  { address: 0x00fb, name: 'free zero page' },
  { address: 0x0400, name: 'screen RAM' },
  { address: 0xd800, name: 'colour RAM' },
  { address: 0x0100, name: 'the stack' },
  { address: 0xd012, name: 'raster line' },
  { address: 0xdc00, name: 'joystick 2' },
  { address: 0xdc01, name: 'keyboard' },
  { address: 0xd000, name: 'sprite 0 X' },
  { address: 0xd015, name: 'sprites on' },
  { address: 0xd027, name: 'sprite 0 colour' },
  { address: 0x07f8, name: 'sprite pointers' },
  { address: 0xd010, name: 'sprite X bit 8' },
  { address: 0x0314, name: 'IRQ vector' },
  { address: 0xd019, name: 'VIC-II interrupts' },
  { address: 0xd01f, name: 'sprite collisions' },
  { address: 0xd018, name: 'character set' },
  { address: 0xd400, name: 'SID voice 1' },
  { address: 0xd404, name: 'voice 1 waveform and gate' },
  { address: 0xd405, name: 'voice 1 envelope' },
  { address: 0xd418, name: 'SID volume' },
];
