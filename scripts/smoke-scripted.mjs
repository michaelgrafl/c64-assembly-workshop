// Browser smoke test of scripted runs (T-070): the fixture lesson 5.90 (src/course/fixtures/),
// shown only with ?fixtures, is checked on the check machine with joystick input. Its program
// passes every scripted run; a variant that moves the ball 2 columns per frame fails, and the
// course pane names the run and the frame. Called from smoke-browser.mjs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE = `${root}src/course/fixtures/module-5/5.90-joystick-fixture`;

export async function scriptedSmoke({ browser, url, check }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    if (globalThis.sessionStorage.getItem('smoke-scripted')) return;
    globalThis.sessionStorage.setItem('smoke-scripted', '1');
    globalThis.localStorage.clear();
  });
  await page.goto(url + '?fixtures#/lesson/5.90');
  await page
    .getByRole('heading', { name: 'A ball moved with the joystick (test fixture)' })
    .waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();

  const attempts = () =>
    page.evaluate(
      () =>
        JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.['5.90']
          ?.exercises?.run?.attempts ?? 0,
    );
  const assembleAndRun = async () => {
    const n = await attempts();
    await page.getByRole('button', { name: /Assemble & run/ }).click();
    await page.waitForFunction(
      (n) =>
        (JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.['5.90']
          ?.exercises?.run?.attempts ?? 0) > n,
      n,
      { timeout: 60000 },
    );
    const ms = Number(/(\d+) ms/.exec(await page.getByTestId('check-time').textContent())[1]);
    const status = await page.$$eval('[data-check]', (els) =>
      Object.fromEntries(els.map((e) => [e.dataset.check, e.dataset.status])),
    );
    return { ms, status };
  };

  const runs = await page.$$eval('[data-run] h3', (els) => els.map((e) => e.textContent));
  check(
    runs.join(' | ') ===
      'With the joystick held left for 10 frames | With the joystick held right for 10 frames | With the joystick held left for 30 frames | With nothing pressed',
    `5.90: the scripted runs are listed under their titles (${runs.length})`,
  );

  let r = await assembleAndRun();
  const values = Object.values(r.status);
  check(
    values.length === 8 && values.every((s) => s === 'pass'),
    `5.90: the fixture program passes all 8 checks, 4 scripted runs (checked in ${r.ms} ms)`,
  );

  // Moving 2 columns per frame: the left run fails at frame 6.
  const broken = readFileSync(`${FIXTURE}/mover.asm`, 'utf8').replace(
    '        dex\n',
    '        dex\n        dex\n',
  );
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(broken);
  r = await assembleAndRun();
  const left = page.locator('[data-run="left"]');
  const heading = await left.locator('h3').textContent();
  const detail = await left.locator('[data-check="left-steps"] small').textContent();
  check(
    r.status['left-steps'] === 'fail' &&
      r.status['right-steps'] === 'pass' &&
      heading === 'With the joystick held left for 10 frames' &&
      (await left.locator('h3.bad').count()) === 1 &&
      detail === 'at the end of frame 6: $00FB went from $12 to $10, expected $11',
    `5.90: a ball moving 2 columns per frame fails under "${heading}": ${detail}`,
  );
  check(
    errors.length === 0,
    `5.90: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await page.close();
}
