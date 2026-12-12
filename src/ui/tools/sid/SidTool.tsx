// The SID view (T-077): what the program wrote to the sound chip. The CPU cannot read the SID's
// registers back, so the worker reads them from the emulated chip (Machine.sid) and, while this
// tab is open, logs every store to the SID (recordSid) for the list of recent writes. The
// meanings and the formulas are in src/emulator/sid.ts with their references.
import { useEffect, useRef, useState } from 'react';
import { CYCLES_PER_FRAME, type SidState, type SidWrite } from '../../../emulator';
import type { SidReport } from '../../../runtime/protocol';
import { hex2, hex4 } from '../../machine/format';
import type { ToolProps } from '../kit';
import {
  ATTACK_MS,
  DECAY_MS,
  describeWrite,
  envelopePoints,
  filter,
  formatMs,
  palMs,
  registerName,
  voice,
  type Voice,
} from '../../../emulator/sid';
import './SidTool.css';

/** How many recent writes the tab fetches and lists. */
export const LOG_ROWS = 64;

/** Where the envelope is, in words: attack, decay, sustain, release, or silent. */
export function phaseText(state: SidState, v: Voice): string {
  const i = v.n - 1;
  const phase = state.phase[i];
  const level = state.envelope[i] ?? 0;
  if (phase === 'attack') return 'attack';
  if (phase === 'decay') return level === v.sustain * 17 ? 'sustain' : 'decay';
  if (phase === 'release') return 'release';
  return 'silent';
}

/** "12 frames ago", "now", "4.2 s ago", from cycles. */
export function agoText(nowCycles: number, cycles: number): string {
  const frames = Math.floor((nowCycles - cycles) / CYCLES_PER_FRAME);
  if (frames <= 0) return 'this frame';
  if (frames < 250) return `${frames} frame${frames === 1 ? '' : 's'} ago`;
  return `${((nowCycles - cycles) / 985248).toFixed(1)} s ago`;
}

/** The last write to a voice's control register in the log, if any. */
function lastControl(writes: SidWrite[], n: number): SidWrite | null {
  for (let i = writes.length - 1; i >= 0; i--)
    if (writes[i]!.reg === (n - 1) * 7 + 4) return writes[i]!;
  return null;
}

const W = 140;
const H = 34;

function Envelope({ v, level, phase }: { v: Voice; level: number; phase: string }) {
  // a hold as long as attack + decay (at least 20% of the drawing), so all four parts show
  const ad = palMs(ATTACK_MS[v.attack]!) + palMs(DECAY_MS[v.decay]!) * (1 - v.sustain / 15);
  const e = envelopePoints(v, Math.max(ad, 1));
  const total = e.points.at(-1)![0] || 1;
  const pts = e.points.map(
    ([t, l]) => `${((t / total) * W).toFixed(1)},${(H - 2 - l * (H - 4)).toFixed(1)}`,
  );
  const y = H - 2 - (level / 255) * (H - 4);
  return (
    <svg
      className="senv"
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Envelope of voice ${v.n}: ${phase}, level ${level} of 255`}
    >
      <polyline points={pts.join(' ')} className={v.gate ? 'on' : undefined} />
      <line x1="0" x2={W} y1={y} y2={y} className="level" />
    </svg>
  );
}

function VoiceView({
  v,
  state,
  writes,
  now,
}: {
  v: Voice;
  state: SidState;
  writes: SidWrite[];
  now: number;
}) {
  const level = state.envelope[v.n - 1] ?? 0;
  const phase = phaseText(state, v);
  const ctrl = lastControl(writes, v.n);
  const flags: [boolean, string, string][] = [
    [v.sync, 'sync', `Sync: voice ${v.n}'s oscillator restarts with voice ${v.partner}'s`],
    [v.ring, 'ring', `Ring modulation by voice ${v.partner} (with the triangle wave)`],
    [v.test, 'test', 'Test bit: the oscillator is held at 0'],
  ];
  const waveNames: [string, string][] = [
    ['triangle', 'tri'],
    ['sawtooth', 'saw'],
    ['pulse', 'pulse'],
    ['noise', 'noise'],
  ];
  const t = (ms: number) => formatMs(palMs(ms));
  return (
    <section className="svoice" aria-label={`Voice ${v.n}`} data-voice={v.n}>
      <header>
        <b>Voice {v.n}</b>
        <span
          className={'sgate' + (v.gate ? ' on' : '')}
          title="The gate bit (control register bit 0)"
        >
          gate {v.gate ? 'on' : 'off'}
        </span>
        <span className={'sphase ' + phase}>{phase}</span>
      </header>
      <div
        className="srow"
        title="Frequency: register value, Hz on the PAL clock, the nearest note"
      >
        <span className="smono">${hex4(v.freq)}</span>
        <span data-testid={`hz-${v.n}`}>{v.freq ? `${v.hz.toFixed(1)} Hz` : '0 Hz'}</span>
        {v.note && (
          <span className="snote">
            {v.note.name}
            {v.note.cents ? ` ${v.note.cents > 0 ? '+' : ''}${v.note.cents}¢` : ''}
          </span>
        )}
      </div>
      <div className="srow swaves" aria-label="Waveform">
        {waveNames.map(([w, short]) => (
          <span key={w} className={v.waves.includes(w) ? 'on' : undefined} title={w}>
            {short}
          </span>
        ))}
        {flags.map(([on, name, title]) =>
          on ? (
            <span key={name} className="on flag" title={title}>
              {name}
            </span>
          ) : null,
        )}
      </div>
      <div className="srow" title="Pulse width (12 bits) and the pulse's duty cycle: PW / 40.95 %">
        pulse <span className="smono">${hex4(v.pulseWidth).slice(1)}</span>
        <span>{v.duty.toFixed(1)}%</span>
      </div>
      <div className="sadsr" aria-label="Attack, decay, sustain, release">
        <span title={`Attack ${v.attack}: ${t(ATTACK_MS[v.attack]!)} to full level`}>
          A{v.attack}
          <i>{t(ATTACK_MS[v.attack]!)}</i>
        </span>
        <span title={`Decay ${v.decay}: ${t(DECAY_MS[v.decay]!)} for the whole range`}>
          D{v.decay}
          <i>{t(DECAY_MS[v.decay]!)}</i>
        </span>
        <span
          title={`Sustain ${v.sustain}: held at ${v.sustain}/15 of full level while the gate is on`}
        >
          S{v.sustain}
          <i>{Math.round((v.sustain / 15) * 100)}%</i>
        </span>
        <span title={`Release ${v.release}: ${t(DECAY_MS[v.release]!)} for the whole range`}>
          R{v.release}
          <i>{t(DECAY_MS[v.release]!)}</i>
        </span>
      </div>
      <Envelope v={v} level={level} phase={phase} />
      <div
        className="sctrl"
        title="The last store to this voice's control register while the tab was open"
      >
        {ctrl
          ? `gate ${ctrl.value & 1 ? 'on' : 'off'} ${agoText(now, ctrl.cycles)}, $${hex4(ctrl.pc)}`
          : 'no control write seen'}
      </div>
    </section>
  );
}

export function SidTool({ client, status }: ToolProps) {
  const [report, setReport] = useState<SidReport | null>(null);

  // The write log on while the tab is open, off when it closes.
  useEffect(() => {
    if (!client) return;
    void client.call({ op: 'recordSid', on: true }).catch(() => {});
    return () => {
      void client.call({ op: 'recordSid', on: false }).catch(() => {});
    };
  }, [client]);

  // Each status: fetch the registers and the newest writes, one request at a time.
  const mounted = useRef(true);
  const busy = useRef(false);
  const again = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!client) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    const pull = () => {
      again.current = false;
      client
        .call({ op: 'sid', last: LOG_ROWS })
        .then((r) => {
          if (mounted.current) setReport(r);
        })
        .catch(() => {})
        .finally(() => {
          if (mounted.current && again.current) pull();
          else busy.current = false;
        });
    };
    pull();
  }, [client, status]);

  if (!report) return <div className="sid sempty">Reading the SID…</div>;
  const { state, writes, cycles } = report;
  const voices = [1, 2, 3].map((n) => voice(state.regs, n));
  const f = filter(state.regs);
  const recent = writes.slice().reverse();
  return (
    <div className="sid" aria-label="SID view">
      <div className="svoices">
        {voices.map((v) => (
          <VoiceView key={v.n} v={v} state={state} writes={writes} now={cycles} />
        ))}
      </div>
      <div className="sfilter" aria-label="Filter and volume">
        <span title="Volume, $D418 bits 0-3">
          volume <b data-testid="volume">{f.volume}</b>
          <i className="sbar">
            <i style={{ width: `${(f.volume / 15) * 100}%` }} />
          </i>
        </span>
        <span title="Filter cutoff, 11 bits: $D416 and $D415 bits 0-2 (a real 6581 spans about 30 Hz to 12 kHz, not linearly)">
          cutoff <span className="smono">${hex4(f.cutoff).slice(1)}</span>
        </span>
        <span title="Resonance, $D417 bits 4-7">res {f.resonance}</span>
        <span title="Voices through the filter, $D417 bits 0-2">
          filter {f.voices.length ? f.voices.map((n) => `V${n}`).join(' ') : 'none'}
        </span>
        <span title="Filter mode, $D418 bits 4-6">
          {f.modes.length ? f.modes.join(' + ') : 'no mode'}
        </span>
        {f.voice3Off && <span title="$D418 bit 7: voice 3 is not heard">V3 off</span>}
      </div>
      <div className="slog" aria-label="Recent writes to the SID">
        <div className="slogh">
          <span>Writes to the SID (newest first)</span>
          <span className="sdim">
            {status?.sidSerial ?? 0} since the tab opened or the program started
          </span>
        </div>
        {recent.length === 0 ? (
          <p className="sdim">
            No writes yet. Stores to $D400-$D418 show here as the program makes them.
          </p>
        ) : (
          <table>
            <tbody>
              {recent.map((w) => (
                <tr key={w.serial}>
                  <td className="sdim">{agoText(cycles, w.cycles)}</td>
                  <td className="sdim" title="Raster line and cycle">
                    line {w.line}
                  </td>
                  <td className="smono" title="The instruction that stored">
                    ${hex4(w.pc)}
                  </td>
                  <td className="smono">${hex4(0xd400 + w.reg)}</td>
                  <td>{registerName(w.reg)}</td>
                  <td className="smono">← ${hex2(w.value)}</td>
                  <td className="sdim">{describeWrite(w.reg, w.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
