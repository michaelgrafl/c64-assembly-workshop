#!/usr/bin/env node
// Browser smoke test of the workbench: build output served by `vite preview`, driven by Playwright's
// headless Chromium. Assembles and runs the lesson 2.3 starter, pauses, and checks that the
// registers and memory on screen agree with the machine in the worker. Then plays both sample
// lessons through the course pane (T-007): predictions, checks on the check machine, a failing
// attempt with its hint, a reload that keeps progress, and every exercise passed.
//
// Usage: npm run test:browser            (builds first)
//        node scripts/smoke-browser.mjs [--screenshot <png>] [--dev]
// Needs the ROMs (npm run fetch-roms) and Playwright's Chromium, installed project-locally with
//   PLAYWRIGHT_BROWSERS_PATH=.toolchain/ms-playwright npx playwright install chromium-headless-shell
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview, createServer } = await import('vite');

const args = process.argv.slice(2);
const shotIndex = args.indexOf('--screenshot');
const screenshot = shotIndex >= 0 ? args[shotIndex + 1] : null;
const dev = args.includes('--dev');
const lessonShot = args.includes('--course-screenshots'); // docs/progress/T-007-*.png
const exportIndex = args.indexOf('--ai-export'); // write the copied 2.4 Make export to this file
const exportFile = exportIndex >= 0 ? args[exportIndex + 1] : null;

const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

const server = dev
  ? await (await createServer({ root, server: { port: 0, strictPort: false } })).listen()
  : await preview({ root, preview: { port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
console.log(`serving ${dev ? 'dev' : 'build'} at ${url}`);

const browser = await chromium.launch();
try {
  // Clipboard permissions for "Copy for AI chat" (T-008).
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Start from empty storage once; reloads later in the test must keep the learner's progress.
  await page.addInitScript(() => {
    if (!globalThis.sessionStorage.getItem('smoke')) {
      globalThis.localStorage.clear();
      globalThis.sessionStorage.setItem('smoke', '1');
    }
  });
  await page.goto(url);

  // The worker boots the C64 to READY. and starts running.
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  check(true, 'the C64 boots in a web worker and runs');

  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByText('✓ assembled').waitFor();
  const out = await page.getByRole('status', { name: 'Assembler output' }).textContent();
  // Lesson programs run behind their `10 SYS 2064` BASIC stub (ADR-0011): 12 + 13 bytes.
  check(/25 bytes · \$0801–\$081C/.test(out), `assembler output: ${out.trim()}`);
  check(/running with RUN/.test(out), 'started with RUN');
  const gutter = await page.locator('.cm-listing-gutter').textContent();
  check(gutter.includes('0814  9D 00 04'), 'the gutter shows address and bytes');

  // Let it run, then pause.
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'paused at' }).waitFor();

  const machine = await page.evaluate(async () => {
    const c = globalThis.__c64;
    const cpu = await c.call({ op: 'cpu' });
    const mem = [...(await c.read(0x0400, 256))];
    return { cpu, mem };
  });
  check(
    machine.mem.slice(0, 40).every((b) => b === 0x51),
    'the top row $0400-$0427 holds $51 (filled with balls)',
  );
  const regs = {};
  for (const r of ['A', 'X', 'Y', 'SP', 'PC']) {
    regs[r] = (await page.locator(`[data-reg="${r}"] b`).textContent()).trim();
  }
  const expected = {
    A: '$' + hex(machine.cpu.a, 2),
    X: '$' + hex(machine.cpu.x, 2),
    Y: '$' + hex(machine.cpu.y, 2),
    SP: '$' + hex(machine.cpu.sp, 2),
    PC: '$' + hex(machine.cpu.pc, 4),
  };
  check(
    JSON.stringify(regs) === JSON.stringify(expected),
    `registers on screen ${JSON.stringify(regs)} = machine ${JSON.stringify(expected)}`,
  );
  const summary = await page.getByTestId('machine-summary').textContent();
  check(summary === `paused at ${expected.PC}`, `summary "${summary}"`);
  const cells = await page.locator('.hex [role=cell]').allTextContents();
  const shown = cells.map((c) => parseInt(c.trim(), 16));
  check(
    shown.length === 256 && shown.every((b, i) => b === machine.mem[i]),
    `memory view ($0400, ${shown.length} bytes) = machine memory`,
  );
  const highlighted = await page.locator('.hex [role=cell].w').count();
  check(highlighted >= 40, `${highlighted} changed bytes highlighted`);
  if (screenshot) {
    await page.waitForTimeout(100); // let the last frame reach the canvas
    await page.screenshot({ path: screenshot });
    console.log(`screenshot saved to ${screenshot}`);
  }

  // Step one instruction: the PC moves and the view follows.
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await page.waitForFunction(
    (pc) => globalThis.document.querySelector('[data-reg="PC"] b')?.textContent !== pc,
    expected.PC,
  );
  const afterStep = await page.evaluate(
    async () => (await globalThis.__c64.call({ op: 'cpu' })).pc,
  );
  const pcShown = (await page.locator('[data-reg="PC"] b').textContent()).trim();
  check(pcShown === '$' + hex(afterStep, 4), `after Step the PC shows ${pcShown}`);

  // Pixels: the top row of characters is drawn (not all background) on the canvas.
  const drawn = await page.evaluate(() => {
    const c = globalThis.document.querySelector('canvas.scr');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const colours = new Set();
    for (let i = 0; i < d.length; i += 4) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return colours.size;
  });
  check(drawn >= 2, `the canvas shows ${drawn} colours`);

  // Real-time pacing, audio and keyboard: run BASIC and type a line on the C64 keyboard.
  await page.getByRole('button', { name: '▶ Run' }).click();
  const audioSamples = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0;
        const off = globalThis.__c64.onAudio((s) => (n += s.length));
        setTimeout(() => (off(), resolve(n)), 1000);
      }),
  );
  check(audioSamples > 30000, `audio: ${audioSamples} samples in 1 s (44.1 kHz expected)`);
  const summaryFps = page.getByTestId('machine-summary').filter({ hasText: 'fps' });
  await summaryFps.waitFor();
  await page.waitForTimeout(1500); // a full measuring window after the first one
  const fpsText = await summaryFps.textContent();
  const fps = Number(/([\d.]+) fps/.exec(fpsText)?.[1]);
  check(fps > 45 && fps < 55, `"${fpsText}": paced at ${fps} frames per second (PAL: 50.12)`);
  await page.locator('canvas.scr').focus();
  await page.keyboard.type('print 6*7');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const screenText = await page.evaluate(async () => {
    const b = await globalThis.__c64.read(0x0400, 1000);
    return [...b]
      .map((c) =>
        c >= 1 && c <= 26
          ? String.fromCharCode(64 + c)
          : c >= 32 && c < 64
            ? String.fromCharCode(c)
            : ' ',
      )
      .join('');
  });
  check(
    screenText.includes('PRINT 6*7') && screenText.includes(' 42 '),
    'typing PRINT 6*7 on the C64 keyboard prints 42',
  );
  // Held keys (T-014): Backspace is DEL, the arrow keys move the cursor.
  // $D3 = cursor column, $D6 = cursor row ("Mapping the Commodore 64", locations 211 and 214).
  const cursor = () =>
    page.evaluate(async () => {
      const c = globalThis.__c64;
      const [row] = await c.read(0xd6, 1);
      const [col] = await c.read(0xd3, 1);
      const line = [...(await c.read(0x0400 + row * 40, 40))]
        .map((b) =>
          (b & 0x7f) >= 1 && (b & 0x7f) <= 26 ? String.fromCharCode(64 + (b & 0x7f)) : ' ',
        )
        .join('')
        .trimEnd();
      return { row, col, line };
    });
  await page.keyboard.type('ab');
  await page.waitForTimeout(300);
  const typed = await cursor();
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(300);
  const deleted = await cursor();
  check(
    typed.line === 'AB' && deleted.line === 'A' && deleted.col === 1,
    `DEL deletes a typed character: "${typed.line}" → "${deleted.line}", column ${deleted.col}`,
  );
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const moved = await cursor();
  check(
    moved.row === deleted.row - 2 && moved.col === 3,
    `cursor keys move the cursor: row ${deleted.row} → ${moved.row}, column 1 → ${moved.col}`,
  );
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  const home = await cursor();
  check(
    home.row === 0 && home.col === 0,
    `HOME homes the cursor (row ${home.row}, column ${home.col})`,
  );
  await page.getByLabel('Keys').selectOption('joystick');
  await page.locator('canvas.scr').focus();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(100);
  const up = await page.evaluate(async () => (await globalThis.__c64.read(0xdc00, 1))[0]);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(100);
  const released = await page.evaluate(async () => (await globalThis.__c64.read(0xdc00, 1))[0]);
  check(
    (up & 1) === 0 && (released & 1) === 1,
    `joystick 2 up: $DC00 bit 0 is ${up & 1} held, ${released & 1} released`,
  );

  // Write highlighting (T-015): a store of the value a cell already holds is highlighted.
  // $C000: LDA #$20; STA $04FF; RTS. $04FF (row 6, column 15) is blank: SYS 49152 is echoed on row 6.
  const before = await page.evaluate(async () => [...(await globalThis.__c64.read(0x04fe, 2))]);
  await page.evaluate(() =>
    globalThis.__c64.call({
      op: 'launch',
      prg: new Uint8Array([0x00, 0xc0, 0xa9, 0x20, 0x8d, 0xff, 0x04, 0x60]),
      plan: { command: 'SYS 49152', entry: 0xc000 },
    }),
  );
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'paused at' }).waitFor();
  await page.waitForTimeout(100);
  const storeCells = await page
    .locator('.hex [role=cell]')
    .evaluateAll((cells) =>
      cells.slice(254, 256).map((c) => ({ text: c.textContent.trim(), cls: c.className })),
    );
  check(
    before[1] === 0x20 &&
      storeCells[1].text === '20' &&
      storeCells[1].cls === 'w' &&
      storeCells[0].text === '20' &&
      storeCells[0].cls === '',
    `a store of $20 into $04FF (already $20) is highlighted, its unwritten neighbour is not: ${JSON.stringify(storeCells)}`,
  );
  await page.getByRole('button', { name: '▶ Run' }).click();

  // Emulator speed in this browser: 500 frames flat out.
  const { ms } = await page.evaluate(() => globalThis.__c64.call({ op: 'runFrames', n: 500 }));
  const realtime = (500 / 50.12) * 1000;
  console.log(
    `speed: 500 frames in ${ms.toFixed(0)} ms = ${(realtime / ms).toFixed(1)}x real time`,
  );

  await course(page, url);

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} finally {
  await browser.close();
  await (dev ? server.close() : new Promise((r) => server.httpServer.close(r)));
}
if (failures.length) {
  console.error(`${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('browser smoke test passed');

/** Both sample lessons, start to finish, through the course pane. */
async function course(page, url) {
  const lessonFile = (dir, f) => readFileSync(`${root}content/module-2/${dir}/${f}`, 'utf8');
  const L23 = '2.3-indexing-with-x';
  const L24 = '2.4-counting-down';
  const stored = () =>
    page.evaluate(() => JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress')));
  const attempts = async (id, step) =>
    (await stored())?.lessons?.[id]?.exercises?.[step]?.attempts ?? 0;
  const checkTimes = [];

  /** Assemble & run, and wait until the check machine has judged it. Returns status per check. */
  const assembleAndRun = async (id, step) => {
    const n = await attempts(id, step);
    await page.getByRole('button', { name: /Assemble & run/ }).click();
    await page.waitForFunction(
      ([id, step, n]) =>
        (JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.[id]
          ?.exercises?.[step]?.attempts ?? 0) > n,
      [id, step, n],
    );
    const t = await page.getByTestId('check-time').textContent();
    checkTimes.push(Number(/(\d+) ms/.exec(t)[1]));
    return page.$$eval('[data-check]', (els) =>
      Object.fromEntries(els.map((e) => [e.dataset.check, e.dataset.status])),
    );
  };
  const allPass = (s) => Object.values(s).every((v) => v === 'pass');
  const setCode = async (text) => {
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(text);
  };
  const go = (name) =>
    page.getByRole('button', { name: new RegExp(`^Continue → ${name}`) }).click();
  const currentStep = () => page.locator('nav.steps [aria-current=step]').textContent();
  const predict = async (answers) => {
    for (const [id, guess] of Object.entries(answers)) {
      await page.locator(`[data-prediction="${id}"] input`).fill(guess);
    }
    await page.getByRole('button', { name: 'Lock in my answers' }).click();
    const locked = await page.$$eval('[data-prediction] input', (els) =>
      els.every((e) => e.disabled),
    );
    check(locked, `predictions locked in before running (${Object.values(answers).join(', ')})`);
  };
  const verdicts = () =>
    page.$$eval('[data-prediction]', (els) =>
      Object.fromEntries(
        els.map((e) => [
          e.dataset.prediction,
          e.querySelector('.verdict')?.textContent.trim() ?? null,
        ]),
      ),
    );

  // ---- 2.3: Recall → Learn → Predict → Run --------------------------------------------------
  await page.goto(url + '#/lesson/2.3');
  await page.getByRole('heading', { name: 'Indexing with X' }).waitFor();
  check((await currentStep()) === 'Recall', 'lesson 2.3 opens at Recall');
  await go('Learn');
  await go('Predict');
  await predict({ 'loop-count': '40', 'x-at-end': '$27' });
  await go('Run');
  let s = await assembleAndRun('2.3', 'run');
  check(allPass(s), `2.3 Run: all checks pass ${JSON.stringify(s)}`);
  await page.locator('[data-prediction="x-at-end"] .verdict').waitFor();
  const v = await verdicts();
  check(
    v['loop-count'] === '✓' && v['x-at-end'] === '→ actual $28',
    `predictions vs. the machine: ${JSON.stringify(v)}`,
  );
  if (lessonShot) {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${root}docs/progress/T-007-lesson.png` });
  }

  // ---- 2.3 Modify: a failing attempt, a hint, a reload, then the fix -------------------------
  await go('Modify');
  s = await assembleAndRun('2.3', 'modify');
  check(
    s['second-row'] === 'fail' && s.rest === 'fail' && s.returns === 'pass',
    `2.3 Modify with the unchanged program fails the right checks ${JSON.stringify(s)}`,
  );
  const detail = await page.locator('[data-check="second-row"] small').textContent();
  check(
    /^0 of 40 cells correct; \$0428–\$042B \(row 1, columns 0–3\) are all \$20, expected \$51/.test(
      detail,
    ),
    `check message: ${detail}`,
  );
  await page.getByRole('button', { name: /^Show a hint/ }).click();
  const hint = await page.locator('[data-hint]').last().textContent();
  check(
    /about “Second row is filled with ●”.*the second row starts 40 bytes after \$0400/.test(hint),
    `first hint is the one about the failing check: ${hint}`,
  );
  await page.reload();
  await page.getByRole('heading', { name: 'Indexing with X' }).waitFor();
  await page.locator('[data-hint]').waitFor();
  const after = await stored();
  check(
    (await currentStep()) === 'Modify' &&
      (await page.locator('[data-check="second-row"]').getAttribute('data-status')) === 'fail' &&
      (await page.locator('[data-hint]').count()) === 1 &&
      after.lessons['2.3'].exercises.modify.attempts === 1 &&
      after.lessons['2.3'].done.join() === 'recall,learn,predict,run',
    'after a reload: still at Modify, with the failed checks, the hint and the steps done',
  );
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await setCode(lessonFile(L23, 'row2.asm'));
  s = await assembleAndRun('2.3', 'modify');
  check(allPass(s), `2.3 Modify fixed: all checks pass`);
  const msg = await page.locator('[data-hint]').textContent();
  check(/no longer applies/.test(msg), 'the hint about the now-passing check is marked stale');

  // ---- 2.3 Make --------------------------------------------------------------------------
  await go('Make');
  s = await assembleAndRun('2.3', 'make');
  check(s['bottom-row'] === 'fail', '2.3 Make starter fails');
  await setCode(lessonFile(L23, 'hearts-solution.asm'));
  s = await assembleAndRun('2.3', 'make');
  check(allPass(s), '2.3 Make: all checks pass');
  await page.getByText('✓ Lesson complete').waitFor();
  check(true, 'lesson 2.3 is complete');

  // ---- 2.4: the Make exercise first, failing, with its hint ----------------------------------
  await page.getByRole('link', { name: /Next lesson: 2.4/ }).click();
  await page.getByRole('heading', { name: 'Counting down' }).waitFor();
  await page.getByRole('button', { name: 'Make', exact: true }).click();
  s = await assembleAndRun('2.4', 'make');
  check(
    s['top-row'] === 'pass' && s.white === 'fail' && s.rest === 'fail',
    `2.4 Make starter: white and rest fail ${JSON.stringify(s)}`,
  );
  const white = await page.locator('[data-check="white"] small').textContent();
  check(/\$D800 .*is \$0E, expected \$01/.test(white), `check message: ${white}`);
  await page.getByRole('button', { name: /^Show a hint/ }).click();
  const hint24 = await page.locator('[data-hint]').last().textContent();
  check(/about “Top row is white”.*Your loop body runs 40 times/.test(hint24), `hint: ${hint24}`);
  if (lessonShot) {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${root}docs/progress/T-007-failing.png` });
  }

  // ---- Copy for AI chat (T-008) on the failing 2.4 Make attempt ----------------------------
  await page.getByRole('tab', { name: 'Hints' }).click();
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Copy for AI chat' }).click();
  await page.getByText(/Copied\. Paste it into your AI chat/).waitFor();
  const exported = await page.evaluate(() => navigator.clipboard.readText());
  if (exportFile) writeFileSync(exportFile, exported);
  check(
    exported.startsWith("I'm learning Commodore 64 6502 assembly") &&
      exported.includes('## Lesson 2.4: Counting down (Make step)') &&
      exported.includes('        sta $d800,x     ; colour RAM') &&
      /- FAIL: Top row is white .*\$D800 \(row 0, column 0\) is \$0E, expected \$01/.test(
        exported,
      ) &&
      exported.includes('$D800: 0E 01 01') &&
      exported.includes('Your loop body runs 40 times') && // the hint revealed above
      !exported.includes('Which cell is $D800 + 40') && // a hint not revealed
      !exported.includes('$d7ff'), // the reference solution
    `Copy for AI chat puts the 2.4 Make export on the clipboard (${exported.length} chars)`,
  );
  // A browser that refuses the clipboard: the text is shown for copying by hand.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied in this test'));
  });
  await page.getByLabel('Just tell me').check();
  await page.getByRole('button', { name: 'Copy for AI chat' }).click();
  const manual = await page.getByLabel('Text for AI chat').inputValue();
  check(
    /show me the corrected code/.test(manual) && manual.includes('## My question'),
    'clipboard refused: the export is shown for manual copying',
  );
  await page.reload();
  await page.getByRole('heading', { name: 'Counting down' }).waitFor();

  // ---- 2.4 from the start --------------------------------------------------------------------
  await page.getByRole('button', { name: 'Recall', exact: true }).click();
  await go('Learn');
  await go('Predict');
  await predict({ 'dex-count': '40', 'x-at-end': '$00', 'z-at-end': '1' });
  await go('Run');
  s = await assembleAndRun('2.4', 'run');
  check(allPass(s), '2.4 Run: all checks pass');
  await page.locator('[data-prediction="z-at-end"] .verdict').waitFor();
  const v24 = await verdicts();
  check(
    Object.values(v24).every((x) => x === '✓'),
    `2.4 predictions all right: ${JSON.stringify(v24)}`,
  );
  await go('Modify');
  await setCode(lessonFile(L24, 'half.asm'));
  s = await assembleAndRun('2.4', 'modify');
  check(allPass(s), '2.4 Modify: all checks pass');
  await go('Make');
  await setCode(lessonFile(L24, 'colour-fixed.asm'));
  s = await assembleAndRun('2.4', 'make');
  check(allPass(s), '2.4 Make: all checks pass');
  await page.getByText('✓ Lesson complete').waitFor();
  check(true, 'lesson 2.4 is complete');

  // ---- the lesson list and the top bar agree ----------------------------------------------------
  await page.goto(url + '#/map');
  const rows = await page.locator('.lessons li').allTextContents();
  check(
    rows.length === 2 && rows.every((r) => r.includes('✓ complete')),
    `lesson list: ${rows.join(' | ')}`,
  );
  const count = await page.locator('header .crumb').last().textContent();
  check(count === 'Back to lesson', 'map shows the way back');
  await page.goto(url + '#/');
  await page.getByRole('heading', { name: 'Counting down' }).waitFor();
  check(true, '#/ continues with the lesson opened last (2.4)');
  const top = await page.locator('header a.crumb').last().textContent();
  check(top === '2 / 2 lessons', `top bar: ${top}`);
  checkTimes.sort((a, b) => a - b);
  console.log(
    `check runs in the browser: ${checkTimes.length} runs, median ${checkTimes[checkTimes.length >> 1]} ms, max ${checkTimes.at(-1)} ms`,
  );
}
