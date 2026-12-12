// Browser smoke test of multi-file exercises (T-071): the fixture lesson 2.90 (src/course/fixtures/,
// shown only with ?fixtures) has main.asm, colours.asm and a read-only names.asm. A breakpoint in
// colours.asm stops the program there with that file shown, though main.asm was on screen; the
// read-only file cannot be typed into; a file is added (four tabs: the header still fits at 1440 px
// and at the narrowest editor), renamed and deleted; a changed file survives a reload. Called from
// smoke-browser.mjs.
import { headerFits } from './smoke-header.mjs';

export async function filesSmoke({ browser, url, check }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => void d.accept());
  await page.addInitScript(() => {
    if (globalThis.sessionStorage.getItem('smoke-files')) return;
    globalThis.sessionStorage.setItem('smoke-files', '1');
    globalThis.localStorage.clear();
  });
  await page.goto(url + '?fixtures#/lesson/2.90');
  await page.getByRole('heading', { name: 'A program in several files (test fixture)' }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
  await summary.filter({ hasText: 'running' }).waitFor();

  const editor = page.getByRole('region', { name: 'Editor' });
  const tabs = () => editor.getByRole('tab').allTextContents();
  const shownFile = () => editor.locator('.ed').getAttribute('data-file');
  const text = () => editor.locator('.cm-content').innerText();
  const tab = (name) =>
    editor.getByRole('tab', { name: new RegExp(`^${name.replace('.', '\\.')}`) });

  check(
    (await tabs()).join(' | ') === 'main.asm | colours.asm | names.asm read-only',
    `2.90: the editor shows the exercise's three files, the library marked (${(await tabs()).join(' | ')})`,
  );

  // A breakpoint on `sta BORDER`, line 3 of colours.asm; then main.asm goes back on screen.
  await tab('colours.asm').click();
  await editor.locator('.cm-lineNumbers .cm-gutterElement', { hasText: /^3$/ }).click();
  await tab('main.asm').click();
  check((await shownFile()) === 'main.asm', '2.90: main.asm is on screen before the run');
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  // main.asm: jsr paint ($0810), rts ($0813); colours.asm: lda #2 ($0814), sta BORDER ($0816).
  await summary.filter({ hasText: 'breakpoint at $0816' }).waitFor({ timeout: 20000 });
  await page.locator('.cm-paused-line').waitFor();
  const pausedLine = await page.locator('.cm-paused-line').textContent();
  check(
    (await shownFile()) === 'colours.asm' && pausedLine.includes('sta BORDER'),
    `2.90: the program stops at the breakpoint in colours.asm, with that file shown (${await shownFile()}: ${pausedLine.trim()})`,
  );
  const checks = page.locator('[data-check]');
  await page.waitForFunction(
    () =>
      (JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.['2.90']
        ?.exercises?.run?.attempts ?? 0) > 0,
    null,
    { timeout: 60000 },
  );
  const statuses = await checks.evaluateAll((els) => els.map((e) => e.dataset.status));
  check(
    statuses.length > 0 && statuses.every((s) => s === 'pass'),
    `2.90: the two-file program passes its checks (${statuses.join(', ')})`,
  );

  // The library is read-only.
  await tab('names.asm').click();
  const before = await text();
  await editor.locator('.cm-content').click();
  await page.keyboard.type('xyz');
  check(
    (await text()) === before &&
      (await editor.locator('.cm-content').getAttribute('aria-readonly')) === 'true',
    '2.90: names.asm cannot be typed into',
  );

  // Add a fourth file: it opens, and the header still fits.
  await editor.getByRole('button', { name: 'Add a file' }).click();
  await editor.getByRole('textbox', { name: 'New file name' }).fill('extra.asm');
  await page.keyboard.press('Enter');
  await tab('extra.asm').waitFor();
  check(
    (await tabs()).length === 4 && (await shownFile()) === 'extra.asm',
    `2.90: an added file gets a tab and is shown (${(await tabs()).join(' | ')})`,
  );
  await headerFits(page, check, '2.90 with four tabs, 1440 px');
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.waitForTimeout(200);
  const width = Math.round((await editor.boundingBox()).width);
  await headerFits(page, check, `2.90 with four tabs, narrowest editor (${width} px)`);
  await page.setViewportSize({ width: 1440, height: 900 });

  // Rename it, then delete it.
  await editor.getByRole('button', { name: 'Rename extra.asm' }).click();
  await editor.getByRole('textbox', { name: 'New name for extra.asm' }).fill('more.asm');
  await page.keyboard.press('Enter');
  await tab('more.asm').waitFor();
  check(
    (await tabs()).join(' | ') === 'main.asm | colours.asm | more.asm | names.asm read-only',
    `2.90: the file is renamed in its place (${(await tabs()).join(' | ')})`,
  );
  await editor.getByRole('button', { name: 'Delete more.asm' }).click();
  await page.waitForFunction(
    () =>
      ![...globalThis.document.querySelectorAll('[role=tab]')].some(
        (t) => t.textContent === 'more.asm',
      ),
  );
  check((await tabs()).length === 3, '2.90: the file is deleted');

  // A change to the second file survives a reload.
  await tab('colours.asm').click();
  await editor.locator('.cm-content').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(
    '; colours.asm, changed\npaint:  lda #5\n        sta BORDER\n        rts\n',
  );
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByRole('heading', { name: 'A program in several files (test fixture)' }).waitFor();
  await tab('colours.asm').click();
  check(
    (await text()).startsWith('; colours.asm, changed'),
    '2.90: the changed colours.asm is still there after a reload',
  );

  check(errors.length === 0, `2.90: no page errors${errors.length ? ': ' + errors : ''}`);
  await page.close();
}
