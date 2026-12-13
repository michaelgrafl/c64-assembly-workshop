// T-085: tries the Run steps of module 7's lessons in Chromium, as the lesson text tells the
// learner to (breakpoints in an interrupt handler, the Stack and Raster tabs, Step and Out, Reset),
// and prints what the app shows. Run after `npm run build`: node scripts/try-module-7.mjs
// It exits with 1 when something the text promises does not happen.
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview } = await import('vite');

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

const server = await preview({ root, preview: { port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();

/** A page on lesson `id` at its Run step, C64 booted. */
async function open(id, title) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript((lessonId) => {
    const s = globalThis.localStorage;
    if (globalThis.sessionStorage.getItem('try7')) return;
    globalThis.sessionStorage.setItem('try7', '1');
    for (const k of Object.keys(s)) s.removeItem(k);
    const lesson = {
      step: 'run',
      done: [],
      code: {},
      predictions: {},
      exercises: {},
      notes: '',
      updated: 1,
    };
    s.setItem(
      'c64-workshop.progress',
      JSON.stringify({ version: 1, current: lessonId, lessons: { [lessonId]: lesson } }),
    );
  }, id);
  await page.goto(`${url}#/lesson/${id}`);
  await page.getByRole('heading', { name: title }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
  await summary.filter({ hasText: 'running' }).waitFor();
  const c64 = page.getByRole('region', { name: 'C64' });
  const status = () => page.evaluate(() => globalThis.__c64.lastStatus);
  const stopped = async (action) => {
    const before = (await status()).cpu.cycles;
    await action();
    await page.waitForFunction(
      (c) => {
        const s = globalThis.__c64.lastStatus;
        return !s.running && s.cpu.cycles !== c;
      },
      before,
      { timeout: 15000 },
    );
    return status();
  };
  const read = async (a, n = 1) => [
    ...(await page.evaluate(([x, l]) => globalThis.__c64.read(x, l), [a, n])),
  ];
  const lineNumber = (n) =>
    page.locator('.cm-lineNumbers .cm-gutterElement', { hasText: new RegExp(`^${n}$`) });
  const pausedLine = async () =>
    (await page.locator('.cm-paused-line').count())
      ? (await page.locator('.cm-paused-line').textContent()).trim()
      : null;
  const tab = (name) =>
    page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
  const run = () => page.getByRole('button', { name: /Assemble & run/ });
  return { page, c64, status, stopped, read, lineNumber, pausedLine, tab, run, summary };
}

try {
  // 7.1 Run
  {
    const t = await open('7.1', 'Interrupts');
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(600);
    const a = (await t.read(0xd020))[0] & 15;
    await t.page.waitForTimeout(300);
    const ticks1 = (await t.read(0xc000))[0];
    await t.page.waitForTimeout(500);
    const ticks2 = (await t.read(0xc000))[0];
    check(
      ticks1 !== ticks2,
      `7.1: after the return the handler keeps counting (${ticks1} → ${ticks2}, border ${a})`,
    );
    const screen = (await t.read(0x0400, 1000)).join();
    check(screen.includes([18, 5, 1, 4, 25, 46].join()), '7.1: READY. is on the screen');
    // Type on the C64 while the border flickers.
    await t.page.locator('canvas.scr').focus();
    await t.page.keyboard.type('PRINT 1+1\n', { delay: 80 });
    await t.page.waitForTimeout(600);
    const after = await t.read(0x0400, 1000);
    check(after.includes(0x32), '7.1: PRINT 1+1 typed on the C64 prints 2 while the handler runs');

    await t.lineNumber(17).click();
    let s = await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('inc ticks'),
      `7.1: a breakpoint on line 17 stops on inc ticks (${await t.pausedLine()})`,
    );
    check(
      (s.cpu.flags & 0x04) !== 0,
      `7.1: the I flag is set in the handler (P = $${s.cpu.flags.toString(16)})`,
    );
    const flags = await t.c64
      .locator('.flags, [data-testid=flags]')
      .first()
      .innerText()
      .catch(() => '?');
    console.log(`     flag boxes: ${flags.replace(/\s+/g, ' ')}`);
    await t.tab('Stack').click();
    const stack = await t.page
      .getByRole('tabpanel')
      .last()
      .innerText()
      .catch(() => '?');
    console.log(`     Stack tab: ${stack.replace(/\s+/g, ' ').slice(0, 400)}`);
    const sp = s.cpu.sp;
    const top = await t.read(0x0100 + sp + 1, 6);
    console.log(
      `     stack bytes above SP: ${top.map((b) => b.toString(16)).join(' ')} (Y X A P PCL PCH), cpu a=${s.cpu.a} x=${s.cpu.x} y=${s.cpu.y}`,
    );
    const t0 = (await t.read(0xc000))[0];
    await t.stopped(() => t.c64.getByRole('button', { name: 'Run', exact: true }).click());
    const t1 = (await t.read(0xc000))[0];
    await t.stopped(() => t.c64.getByRole('button', { name: 'Run', exact: true }).click());
    const t2 = (await t.read(0xc000))[0];
    check(
      t1 === ((t0 + 1) & 255) && t2 === ((t1 + 1) & 255),
      `7.1: each ▶ runs to the next interrupt: ticks ${t0}, ${t1}, ${t2}`,
    );
    await t.c64.getByRole('button', { name: /Reset/ }).click();
    await t.summary.filter({ hasText: 'running' }).waitFor();
    await t.page.waitForTimeout(3000);
    const vec = await t.read(0x0314, 2);
    check(
      vec[0] === 0x31 && vec[1] === 0xea,
      `7.1: after Reset the vector holds $EA31 (${vec.map((b) => b.toString(16))})`,
    );
    await t.page.close();
  }

  // 7.2 Run
  {
    const t = await open('7.2', 'The raster interrupt');
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(800);
    await t.tab('Raster').click();
    await t.page.waitForTimeout(800);
    const events = await t.page.getByTestId('raster-events').innerText();
    console.log(`     7.2 Raster list: ${events.replace(/\s+/g, ' ').slice(0, 600)}`);
    check(/100/.test(events) && /180/.test(events), '7.2: the Raster list names lines 100 and 180');
    check(
      /\$D020/i.test(events) && /\$D021/i.test(events),
      '7.2: and the stores to $D020 and $D021',
    );
    await t.tab('Memory').click();
    await t.lineNumber(26).click();
    await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('lda $d012'),
      `7.2: a breakpoint on line 26 stops on lda $d012 (${await t.pausedLine()})`,
    );
    let s = await t.stopped(() => t.c64.getByRole('button', { name: 'Step', exact: true }).click());
    const first = s.cpu.a;
    await t.stopped(() => t.c64.getByRole('button', { name: 'Run', exact: true }).click());
    s = await t.stopped(() => t.c64.getByRole('button', { name: 'Step', exact: true }).click());
    const second = s.cpu.a;
    check(
      [100, 101, 180, 181].includes(first) &&
        [100, 101, 180, 181].includes(second) &&
        Math.abs(first - second) > 50,
      `7.2: after Step, A holds the line: ${first}, then at the next stop ${second}`,
    );
    await t.page.close();
  }

  // 7.3 Run
  {
    const t = await open('7.3', 'A panel and a playfield');
    await t.run().click();
    await t.page.waitForTimeout(1500);
    await t.tab('Raster').click();
    await t.page.waitForTimeout(800);
    const events = await t.page.getByTestId('raster-events').innerText();
    const budget = await t.page.getByTestId('frame-budget').innerText();
    console.log(`     7.3 Raster list: ${events.replace(/\s+/g, ' ').slice(0, 600)}`);
    console.log(`     7.3 budget: ${budget.replace(/\s+/g, ' ').slice(0, 300)}`);
    check(
      /74/.test(events) && /251/.test(events) && /\$D021/i.test(events),
      '7.3: the Raster list names lines 74 and 251 and the stores to $D021',
    );
    check(/19.656/.test(budget), '7.3: the frame budget speaks of 19 656 cycles');
    await t.tab('Memory').click();
    await t.page.locator('.cm-scroller').evaluate((el) => (el.scrollTop = 1200));
    await t.page.waitForTimeout(300);
    await t.lineNumber(77).click();
    await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('jsr tick'),
      `7.3: a breakpoint on line 77 stops on jsr tick (${await t.pausedLine()})`,
    );
    const x0 = (await t.read(0xc010))[0];
    await t.stopped(() => t.c64.getByRole('button', { name: 'Step', exact: true }).click());
    const inTick = await t.pausedLine();
    await t.stopped(() => t.c64.getByRole('button', { name: 'Out', exact: true }).click());
    const x1 = (await t.read(0xc010))[0];
    check(
      inTick?.includes('showball') && ((x1 - x0) & 255) === 4,
      `7.3: Step goes into tick (${inTick}), Out finishes it: ballx ${x0} → ${x1} (${await t.pausedLine()})`,
    );
    const s0 = await t.status();
    await t.stopped(() => t.c64.getByRole('button', { name: 'Run', exact: true }).click());
    const s1 = await t.status();
    console.log(
      `     7.3: ▶ to the next stop took ${s1.cpu.cycles - s0.cpu.cycles} cycles (a frame is 19656)`,
    );
    await t.page.close();
  }
} finally {
  await browser.close();
  await server.httpServer.close();
}
if (failures.length) {
  console.log(`${failures.length} failed`);
  process.exit(1);
}
console.log('all of module 7’s Run steps behave as the text says');
