const REGS = ['A', 'X', 'Y', 'SP', 'PC'];
const FLAGS = ['N', 'V', '–', 'B', 'D', 'I', 'Z', 'C'];

/** Placeholder for the C64 pane. The emulator view is T-005, the debugger T-006. */
export function MachinePane() {
  return (
    <section className="pane" aria-label="C64">
      <div className="tabs">
        <span className="on">C64</span>
        <span>Raster</span>
        <span>Sprites</span>
        <span>SID</span>
        <span className="sp" />
        <span className="pill">PAL · 50 Hz</span>
      </div>
      <div className="c64">
        <div className="scr" role="img" aria-label="C64 screen (emulator not connected)" />
      </div>
      <div className="trans">
        <button type="button" className="btn" disabled>
          ▶ Run
        </button>
        <button type="button" className="btn" disabled aria-label="Pause">
          ❚❚
        </button>
        <button type="button" className="btn" disabled>
          Step
        </button>
        <button type="button" className="btn" disabled>
          Step frame
        </button>
        <button type="button" className="btn" disabled>
          ↺ Reset
        </button>
        <span className="sp" />
        Speed{' '}
        <button type="button" className="btn" disabled>
          100%
        </button>
      </div>
      <div className="regs">
        {REGS.map((r) => (
          <div key={r} className="reg">
            <small>{r}</small>
            <b>--</b>
          </div>
        ))}
        <div className="reg flagreg">
          <small>N V – B D I Z C</small>
          <div className="flags">
            {FLAGS.map((f, i) => (
              <span key={i}>{f}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="tabs subtabs">
        <span className="on">Memory</span>
        <span>Watch</span>
        <span>Stack</span>
        <span>I/O map</span>
        <span className="sp" />
        <span className="pill">$0400 screen</span>
      </div>
      <div className="hex">
        <span className="ad">emulator not connected</span>
      </div>
    </section>
  );
}
