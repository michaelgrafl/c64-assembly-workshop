// Browser smoke test of the Keys menu set by the exercise (T-066): the fixture lesson 5.90
// (`keys: joystick`, shown only with ?fixtures) opens with joystick 2, a line under the screen says
// so, and the arrow keys move the running program's ball while the C64 screen has focus, not while
// the editor has it. The learner's switch back to the keyboard survives a reload; two joysticks put
// W on joystick 1 ($DC01). Called from smoke-browser.mjs.

export async function joystickSmoke({ browser, url, check }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    if (globalThis.sessionStorage.getItem('smoke-joystick')) return;
    globalThis.sessionStorage.setItem('smoke-joystick', '1');
    globalThis.localStorage.clear();
  });
  const open = async () => {
    await page.goto(url + '?fixtures#/lesson/5.90');
    await page
      .getByRole('heading', { name: 'A ball moved with the joystick (test fixture)' })
      .waitFor();
    await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
    await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  };
  await open();

  const menu = page.locator('.machset select'); // (the screen's label names the keys too)
  const note = page.getByTestId('key-note');
  check(
    (await menu.inputValue()) === 'joystick' &&
      (await note.isVisible()) &&
      /^Joystick 2: arrows, space for fire\. .*Keys menu: C64 keyboard/.test(
        await note.textContent(),
      ),
    `5.90 (keys: joystick) opens with the Keys menu at "${await menu.inputValue()}" and the note shown`,
  );

  // The fixture's program: a ball on row 12, its column in $FB, moved by joystick 2 left/right.
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await page.waitForTimeout(500);
  const column = async () => (await page.evaluate(() => globalThis.__c64.read(0xfb, 1)))[0];
  const hold = async (key, ms = 400) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
    await page.waitForTimeout(150);
  };

  // In the editor the arrows move the cursor, not the ball.
  await page.locator('.cm-content').click();
  const start = await column();
  await hold('ArrowLeft');
  const inEditor = await column();
  check(
    start === 20 && inEditor === start,
    `arrows in the editor do not move the joystick (ball column ${start} → ${inEditor})`,
  );

  await page.locator('canvas.scr').focus();
  await hold('ArrowLeft');
  const left = await column();
  await hold('ArrowRight', 200);
  const right = await column();
  check(
    left < start && right > left,
    `arrows on the C64 screen move joystick 2: ball column ${start} → ${left} (left) → ${right} (right)`,
  );

  // The learner's choice is remembered for this exercise.
  await menu.selectOption('keyboard');
  check(
    (await note.count()) === 0,
    'with the C64 keyboard chosen the note under the screen is gone',
  );
  await open();
  check(
    (await menu.inputValue()) === 'keyboard',
    `the choice survives a reload (Keys menu at "${await menu.inputValue()}")`,
  );

  // Two joysticks: W is joystick 1 up, bit 0 of $DC01 (0 while held).
  await menu.selectOption('two-joysticks');
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.waitForTimeout(500);
  await page.locator('canvas.scr').focus();
  await page.keyboard.down('w');
  await page.waitForTimeout(150);
  const held = (await page.evaluate(() => globalThis.__c64.read(0xdc01, 1)))[0];
  await page.keyboard.up('w');
  await page.waitForTimeout(150);
  const free = (await page.evaluate(() => globalThis.__c64.read(0xdc01, 1)))[0];
  check(
    (held & 1) === 0 &&
      (free & 1) === 1 &&
      /reads joystick 1 as keys/.test(await note.textContent()),
    `two joysticks: W is joystick 1 up ($DC01 bit 0 is ${held & 1} held, ${free & 1} released)`,
  );

  check(
    errors.length === 0,
    `5.90 keys: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await page.close();
}
