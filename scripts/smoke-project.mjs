// Browser smoke test of project lessons (T-073, ADR-0021), on the fixture project 5.91
// (src/course/fixtures/, shown only with ?fixtures): the brief and three milestones in the course
// pane, one set of files in the editor; the first milestone's solution passes milestone 1 and moves
// the current milestone on, with milestone 2's tests shown failing; that survives a reload; the
// last milestone's solution passes all three and completes the project. Called from
// smoke-browser.mjs. With a `screenshotDir`, writes T-073-project.png there (after the first run).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(
  new URL('../src/course/fixtures/module-5/5.91-project-fixture/', import.meta.url),
);
const read = (f) => readFileSync(dir + f, 'utf8');

export async function projectSmoke({ browser, url, check, screenshotDir = null }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    if (globalThis.sessionStorage.getItem('smoke-project')) return;
    globalThis.sessionStorage.setItem('smoke-project', '1');
    globalThis.localStorage.clear();
  });
  const title = 'A paddle project (test fixture)';
  await page.goto(url + '?fixtures#/lesson/5.91');
  await page.getByRole('heading', { name: title }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });

  const course = page.getByRole('region', { name: 'Course' });
  const editor = page.getByRole('region', { name: 'Editor' });
  const states = () =>
    course
      .locator('[data-milestone]')
      .evaluateAll((els) => els.map((e) => `${e.dataset.milestone}:${e.dataset.state}`).join(' '));
  const courseTabs = await course.getByRole('tab').allTextContents();
  check(
    courseTabs.join(' | ') === 'Brief | Hints | Reference | Notes',
    `5.91: a project's course pane has Brief, Hints, Reference and Notes (${courseTabs.join(' | ')})`,
  );
  check(
    (await states()) === 'frame-loop:current draw:later move:later',
    `5.91: three milestones, the first current (${await states()})`,
  );
  check(
    (await course.locator('.brief').getAttribute('open')) !== null &&
      (await course.locator('.brief').innerText()).includes('Build a paddle'),
    '5.91: the brief is shown, open',
  );
  const editorTabs = (await editor.getByRole('tab').allTextContents()).join(' | ');
  check(
    editorTabs === 'main.asm | paddle.asm | names.asm read-only',
    `5.91: the editor shows the project's files (${editorTabs})`,
  );
  const exportName = await page
    .locator('header.top')
    .getByRole('button', { name: /^Export / })
    .textContent();
  check(exportName === 'Export paddle.prg', `5.91: the export is named paddle.prg (${exportName})`);
  // T-116: the project's `keys: joystick` sets the C64 pane's Keys menu.
  const keyMode = await page.locator('.machset select').inputValue();
  check(
    keyMode === 'joystick' && (await page.getByTestId('key-note').isVisible()),
    `5.91 (keys: joystick on project:) opens with the Keys menu at "${keyMode}" and the note shown`,
  );

  const tab = (name) =>
    editor.getByRole('tab', { name: new RegExp(`^${name.replace('.', '\\.')}`) });
  const setFile = async (name, text) => {
    await tab(name).click();
    await editor.locator('.cm-content').click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(text);
  };
  const stored = () =>
    page.evaluate(
      () =>
        JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.['5.91'] ??
        null,
    );
  /** Assemble & run, then wait until `n` more milestone test runs are stored and none runs. */
  const runAndWait = async (n) => {
    const before = await stored();
    const count = (lp) =>
      Object.values(lp?.milestones ?? {}).reduce((sum, m) => sum + m.attempts, 0);
    const want = count(before) + n;
    await page.getByRole('button', { name: /Assemble & run/ }).click();
    await page.waitForFunction(
      (w) => {
        const lp = JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.[
          '5.91'
        ];
        const c = Object.values(lp?.milestones ?? {}).reduce((sum, m) => sum + m.attempts, 0);
        return c >= w && !globalThis.document.querySelector('[data-testid=milestone-testing]');
      },
      want,
      { timeout: 60000 },
    );
  };

  // Milestone 1's reference solution: milestone 1 passes, so milestone 2 is tested too and fails.
  await setFile('main.asm', read('frame-loop/main.asm'));
  await runAndWait(2);
  check(
    (await states()) === 'frame-loop:passed draw:current move:later',
    `5.91: milestone 1 passes and milestone 2 becomes current (${await states()})`,
  );
  const drawChecks = await course
    .locator('[data-milestone=draw] [data-check]')
    .evaluateAll((els) => els.map((e) => `${e.dataset.check}:${e.dataset.status}`).join(' '));
  check(
    drawChecks === 'assembles:pass pos:fail drawn:fail',
    `5.91: milestone 2's tests ran and show what fails (${drawChecks})`,
  );
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-073-project.png` });
  const crumb = await page.getByRole('navigation', { name: 'Location' }).innerText();
  check(crumb.includes('milestone 2 of 3'), `5.91: the top bar says milestone 2 of 3 (${crumb})`);

  // A reload keeps the files and the milestones.
  await page.reload();
  await page.getByRole('heading', { name: title }).waitFor();
  check(
    (await states()) === 'frame-loop:passed draw:current move:later',
    `5.91: after a reload milestone 2 is still current (${await states()})`,
  );
  await course.getByRole('tab', { name: 'Hints' }).click();
  const hintsTitle = await course.getByRole('heading', { level: 1 }).innerText();
  check(
    hintsTitle === 'Hints · milestone 2: Draw the paddle',
    `5.91: the Hints tab is about the current milestone (${hintsTitle})`,
  );
  // T-115: milestone 1 passed, so its reference solution can be opened while milestone 2 is current.
  await course.getByRole('combobox', { name: 'Milestone' }).selectOption('frame-loop');
  await course.getByRole('button', { name: 'Show the reference solution' }).click();
  const firstLine = read('frame-loop/main.asm')
    .split('\n')
    .find((x) => x.trim() !== '');
  check(
    (await course.getByRole('heading', { level: 1 }).innerText()) ===
      'Hints · milestone 1: A frame loop' && (await course.innerText()).includes(firstLine),
    "5.91: milestone 1's reference solution opens in the Hints tab while milestone 2 is current",
  );
  await course.getByRole('tab', { name: 'Brief' }).click();

  // The last milestone's reference solution: milestones 2 and 3 pass, then 1 is tested again.
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await setFile('main.asm', read('move/main.asm'));
  await setFile('paddle.asm', read('move/paddle.asm'));
  await runAndWait(3);
  check(
    (await states()) === 'frame-loop:passed draw:passed move:passed',
    `5.91: the last milestone's solution passes all three (${await states()})`,
  );
  const lp = await stored();
  check(
    lp?.exercises?.make?.passed === true && lp?.done?.includes('make'),
    '5.91: the project is complete in progress',
  );
  check(
    (await course.innerText()).includes('✓ Project complete'),
    '5.91: the course pane says the project is complete',
  );

  check(errors.length === 0, `5.91: no page errors${errors.length ? ': ' + errors : ''}`);
  await page.close();
}
