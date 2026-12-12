// @vitest-environment jsdom
// The Sound control (T-077): off by default, switched on and the volume set in its panel, both
// remembered. jsdom has no AudioContext, so nothing plays: the state is what is tested here; the
// browser smoke (scripts/smoke-sid.mjs) checks that sound really starts.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AudioOut } from './audio';
import { SoundControl } from './SoundControl';

afterEach(cleanup);
beforeEach(() => localStorage.clear());

describe('SoundControl', () => {
  it('is off until switched on; the choice and the volume are remembered', () => {
    const audio = new AudioOut();
    const wants: boolean[] = [];
    audio.onWant = (w) => wants.push(w);
    render(<SoundControl audio={audio} />);
    const button = screen.getByRole('button', { name: 'Sound: off' });
    expect(audio.snapshot.on).toBe(false);
    fireEvent.click(button);
    const on = screen.getByRole('checkbox', { name: 'Sound on' });
    expect((screen.getByLabelText('Volume') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(on);
    expect(audio.snapshot.on).toBe(true);
    // no AudioContext in jsdom: switched on but not playing, so no samples are asked for yet
    expect(audio.wanted).toBe(false);
    expect(wants).toEqual([]);
    expect(screen.getByText('Sound starts with your next click or key press.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '40' } });
    expect(audio.snapshot.volume).toBeCloseTo(0.4);
    expect(JSON.parse(localStorage.getItem('workbench.sound')!)).toEqual({ on: true, volume: 0.4 });
    const again = new AudioOut();
    expect(again.snapshot).toMatchObject({ on: true, volume: 0.4, playing: false });
  });

  it('closes its panel with Escape', () => {
    render(<SoundControl audio={new AudioOut()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sound: off' }));
    expect(screen.getByRole('dialog', { name: 'Sound' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
