// The Sound control in the C64 pane's header (T-077): a button that opens a small panel with the
// on/off switch and the volume. Off until the learner switches it on; audio.ts remembers both.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AudioOut } from './audio';
import './SoundControl.css';

export function SoundControl({ audio }: { audio: AudioOut }) {
  const s = useSyncExternalStore(audio.subscribe, () => audio.snapshot);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const label = !s.on ? 'off' : s.playing ? `${Math.round(s.volume * 100)}%` : 'on';
  const note = s.error
    ? s.error
    : s.on && !s.playing
      ? 'Sound starts with your next click or key press.'
      : 'Sound plays while the C64 runs at 100% speed. Paused, stepping or at another speed it is silent.';
  return (
    <span className="sound" ref={box}>
      <button
        type="button"
        className={'btn' + (s.on ? ' on' : '')}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Sound: ${label}`}
        title="Sound on or off, and the volume"
        onClick={() => setOpen(!open)}
      >
        <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
          <path d="M1 4h3l4-3v10L4 8H1z" fill="currentColor" />
          {s.on ? (
            <path d="M10 3.5q2 2.5 0 5M11.5 1.5q3.5 4.5 0 9" fill="none" stroke="currentColor" />
          ) : (
            <path d="M10 4l3.5 4M13.5 4L10 8" stroke="currentColor" />
          )}
        </svg>{' '}
        {label}
      </button>
      {open && (
        <span className="soundpanel" role="dialog" aria-label="Sound">
          <label>
            <input type="checkbox" checked={s.on} onChange={(e) => audio.setOn(e.target.checked)} />{' '}
            Sound on
          </label>
          <label>
            Volume{' '}
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(s.volume * 100)}
              disabled={!s.on}
              aria-label="Volume"
              onChange={(e) => audio.setVolume(Number(e.target.value) / 100)}
            />
          </label>
          <span className="soundnote">{note}</span>
        </span>
      )}
    </span>
  );
}
