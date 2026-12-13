// T-084: the lesson walk plays Pong's reference solution for a whole match in the browser, after
// walk-project.mjs has passed the last milestone (so the final program is in the editor).
// The match: the walk steers the paddle to the ball's Y with the arrow keys (joystick 2) for the
// first rally, so the ball comes back at least once, then keeps the paddle away from the ball;
// the computer wins, GAME OVER
// shows, and SPACE (fire) starts a new match. It notes what does not happen and writes
// T-084-pong-play.png (mid-match) and T-084-pong.png (GAME OVER) into `shots`.

const read = async (page, addr, n = 1) => [
  ...(await page.evaluate(([a, l]) => globalThis.__c64.read(a, l), [addr, n])),
];

/**
 * @param {{ page: import('playwright').Page, id: string, shots: string,
 *           note: (id: string, where: string, text: string) => void }} o
 */
export async function playPong({ page, id, shots, note }) {
  const where = 'a whole match';
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await page.locator('canvas.scr').focus();

  // First rally: hold the paddle's middle at the ball until the ball flies right (dxh = 0).
  let returned = false;
  let held = null;
  const hold = async (key) => {
    if (held === key) return;
    if (held) await page.keyboard.up(held);
    if (key) await page.keyboard.down(key);
    held = key;
  };
  for (let i = 0; i < 400 && !returned; i++) {
    const [pady1] = await read(page, 0xc000);
    const [, , bally, , dxh] = await read(page, 0xc010, 5);
    const [serve] = await read(page, 0xc022);
    returned = serve === 0 && dxh === 0;
    const level = pady1 + 6; // the ball's Y when its middle is level with the paddle's
    const key = returned
      ? null
      : bally > level + 6
        ? 'ArrowDown'
        : bally < level - 6
          ? 'ArrowUp'
          : null;
    await hold(key);
    await page.waitForTimeout(10);
  }
  await hold(null);
  if (!returned) note(id, where, 'the paddle steered by the arrow keys did not return the serve');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/T-084-pong-play.png` });

  // Then keep the paddle away from the ball, so the computer wins. (A paddle left standing can
  // meet a gentle ball again and again: the rally then never ends.)
  let over = false;
  for (let i = 0; i < 6000 && !over; i++) {
    over = (await read(page, 0xc023))[0] === 1;
    if (over) break;
    const [pady1] = await read(page, 0xc000);
    const [bally] = await read(page, 0xc012);
    await hold(bally > pady1 + 6 ? 'ArrowUp' : 'ArrowDown');
    await page.waitForTimeout(20);
  }
  await hold(null);
  if (!over) note(id, where, 'the match did not end within 120 s');
  await page.waitForTimeout(300);
  const score = await read(page, 0x0411, 6);
  const text = await read(page, 0x05ef, 9);
  if (score[0] !== 0x33 && score[5] !== 0x33) {
    note(id, where, `neither digit is 3 at the end: ${score[0]}, ${score[5]}`);
  }
  if (text.join() !== [7, 1, 13, 5, 0x20, 15, 22, 5, 18].join()) {
    note(id, where, `row 12 does not say GAME OVER: ${text}`);
  }
  if (((await read(page, 0xd015))[0] & 7) !== 6) note(id, where, 'the ball is not off at the end');
  await page.screenshot({ path: `${shots}/T-084-pong.png` });

  // Fire (SPACE in joystick mode) starts a new match.
  await page.locator('canvas.scr').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(300);
  await page.keyboard.up('Space');
  await page.waitForTimeout(300);
  const again = await read(page, 0x0411, 6);
  const [flag] = await read(page, 0xc023);
  if (flag !== 0 || again[0] !== 0x30 || again[5] !== 0x30) {
    note(
      id,
      where,
      `fire did not start a new match (over ${flag}, digits ${again[0]}, ${again[5]})`,
    );
  }
  return { returned, over, score: `${score[0] - 0x30} : ${score[5] - 0x30}` };
}
