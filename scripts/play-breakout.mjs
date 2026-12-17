// T-088: the lesson walk plays Breakout's reference solution in the browser, after walk-project.mjs
// has passed the last milestone (so the final program is in the editor). It looks at the title,
// serves with SPACE, steers the paddle under the ball with the arrow keys until several bricks are
// gone, then keeps away from the ball until GAME OVER, starts a new game, and downloads the
// program with Export. Screenshots: T-088-title.png, T-088-play.png, T-088-over.png in `shots`.

const read = async (page, addr, n = 1) => [
  ...(await page.evaluate(([a, l]) => globalThis.__c64.read(a, l), [addr, n])),
];
/** Screen codes as text: letters, digits and spaces. */
const words = (codes) =>
  codes
    .map((c) => (c >= 1 && c <= 26 ? String.fromCharCode(64 + c) : String.fromCharCode(c)))
    .join('');

/**
 * @param {{ page: import('playwright').Page, id: string, shots: string, out: string,
 *           note: (id: string, where: string, text: string) => void }} o
 */
export async function playBreakout({ page, id, shots, out, note }) {
  const where = 'a whole game';
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await page.waitForTimeout(600);
  const canvas = page.locator('canvas.scr');
  await canvas.focus();

  const expectWords = async (addr, text) => {
    const got = words(await read(page, addr, text.length));
    if (got !== text) note(id, where, `the screen says "${got}", expected "${text}"`);
  };
  await expectWords(0x05c8, 'BREAKOUT');
  await expectWords(0x0617, 'PRESS FIRE');
  await expectWords(0x07c1, 'SCORE 000000');
  await page.screenshot({ path: `${shots}/T-088-title.png` });

  let held = null;
  const hold = async (key) => {
    if (held === key) return;
    if (held) await page.keyboard.up(held);
    if (key) await page.keyboard.down(key);
    held = key;
  };
  const fire = async () => {
    await hold(null);
    await page.keyboard.down('Space');
    await page.waitForTimeout(80);
    await page.keyboard.up('Space');
    await page.waitForTimeout(80);
  };
  /** One look at the game: where the ball's column is relative to the paddle's middle. */
  const look = async () => {
    const m = await read(page, 0xc000, 0x37);
    const x = m[0x10] + 256 * m[0x11];
    return {
      state: m[0x30],
      left: m[0x23],
      lives: m[0x32],
      off: Math.floor((x - 20) / 8) - (m[0] + 2),
    };
  };

  // Keep the ball up until 8 bricks are gone.
  let s = await look();
  for (let i = 0; i < 4000 && s.left > 32 && s.state !== 2; i++) {
    if (s.state === 0) await fire();
    await hold(s.off > 1 ? 'ArrowRight' : s.off < -1 ? 'ArrowLeft' : null);
    await page.waitForTimeout(10);
    s = await look();
  }
  await hold(null);
  if (s.left > 32) note(id, where, `only ${40 - s.left} bricks broken by the steered paddle`);
  await page.screenshot({ path: `${shots}/T-088-play.png` });
  const bricks = 40 - s.left;

  // Then keep away from the ball until the game is over.
  for (let i = 0; i < 6000 && s.state !== 2; i++) {
    if (s.state === 0) await fire();
    await hold(s.off >= 0 ? 'ArrowLeft' : 'ArrowRight');
    await page.waitForTimeout(10);
    s = await look();
  }
  await hold(null);
  if (s.state !== 2) note(id, where, 'the game did not end');
  await page.waitForTimeout(300);
  await expectWords(0x05ef, 'GAME OVER');
  await expectWords(0x07d1, 'BALLS 0');
  const score = words(await read(page, 0x07c7, 6));
  await page.screenshot({ path: `${shots}/T-088-over.png` });
  await fire();
  await page.waitForTimeout(200);
  await expectWords(0x07c1, 'SCORE 000000');
  await expectWords(0x05c8, 'BREAKOUT');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export breakout.prg' }).click(),
  ]);
  await download.saveAs(`${out}/breakout.prg`);
  return { bricks, over: s.state === 2, score, exported: download.suggestedFilename() };
}
