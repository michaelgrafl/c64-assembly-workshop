// T-089: tries the Run steps of lessons 6.1 to 6.4 in Chromium, as the lesson text tells the
// learner to (breakpoints, Step and Out, the Sprites and Raster tabs, lines turned into comments),
// and the drawing steps of 6.1's Modify, and prints what the app shows.
// Run after `npm run build`: node scripts/try-module-6.mjs [<screenshot-dir>]
// It exits with 1 when something the text promises does not happen.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview } = await import('vite');
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

const server = await preview({ root, preview: { port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();

/** A page on lesson `id` at `step`, C64 booted. */
async function open(id, title, step = 'run') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(
    ([lessonId, at]) => {
      const s = globalThis.localStorage;
      if (globalThis.sessionStorage.getItem('try6')) return;
      globalThis.sessionStorage.setItem('try6', '1');
      for (const k of Object.keys(s)) s.removeItem(k);
      const lesson = {
        step: at,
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
    },
    [id, step],
  );
  await page.goto(`${url}#/lesson/${id}`);
  await page.getByRole('heading', { name: title }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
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
  /** Wait until the bytes at `a` are `want` (null: any value). False after 15 seconds. */
  const reaches = async (a, want) => {
    for (let i = 0; i < 300; i++) {
      const got = await read(a, want.length);
      if (want.every((w, j) => w === null || w === got[j])) return true;
      await page.waitForTimeout(50);
    }
    return false;
  };
  /** Scroll the editor so that line `n` is drawn (it draws only what shows). */
  const show = async (n) => {
    await page.evaluate((line) => {
      const doc = globalThis.document;
      const height = doc.querySelector('.cm-line').getBoundingClientRect().height;
      doc.querySelector('.cm-scroller').scrollTop = Math.max(0, (line - 8) * height);
    }, n);
    // CodeMirror lays the lines out again after a scroll; a click before that hits a neighbour.
    await page.waitForTimeout(250);
  };
  const lineNumber = (n) => ({
    click: async () => {
      await show(n);
      await page
        .locator('.cm-lineNumbers .cm-gutterElement', { hasText: new RegExp(`^${n}$`) })
        .click();
    },
  });
  /** The editor line (near line `n`) that contains `text`. */
  const line = async (n, text) => {
    await show(n);
    return page.locator('.cm-content .cm-line', { hasText: text }).first();
  };
  const pausedLine = async () =>
    (await page.locator('.cm-paused-line').count())
      ? (await page.locator('.cm-paused-line').textContent()).trim()
      : null;
  const tab = (name) =>
    page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
  const view = (name) => page.getByRole('button', { name, exact: true });
  const run = () => page.getByRole('button', { name: /Assemble & run/ });
  const button = (name) => c64.getByRole('button', { name, exact: true });
  /** The card of sprite `n` in the Sprites tab, In the C64. */
  const card = async (n) =>
    (await page.getByTestId(`live-sprite-${n}`).innerText()).replace(/\s+/g, ' ');
  const shot = async (name) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
  };
  return {
    ...{ page, c64, status, stopped, read, reaches, show, lineNumber, line, pausedLine },
    ...{ tab, view, run, button, card, shot },
  };
}

const hex = (b) => b.map((x) => x.toString(16).padStart(2, '0')).join(' ');
const READY = [18, 5, 1, 4, 25, 46].join();

try {
  // 6.1 Run
  {
    const t = await open('6.1', 'A sprite');
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(600);
    const screen = (await t.read(0x0400, 1000)).join();
    check(screen.includes(READY), '6.1: READY. is on the screen');
    await t.tab('Sprites').click();
    await t.view('In the C64').click();
    await t.page.waitForTimeout(600);
    const zero = await t.card(0);
    check(
      /on/.test(zero) && /X 176 · Y 138/.test(zero) && /\$80 → \$2000/.test(zero),
      `6.1: sprite 0's card says on, X 176 · Y 138, $80 → $2000 (${zero})`,
    );
    const others = await t.page.locator('.livesprite.off').count();
    check(others === 7, `6.1: the cards of the other seven say off (${others})`);
    await t.shot('6.1-run');
    await t.lineNumber(14).click();
    await t.stopped(() => t.run().click());
    await t.page.waitForTimeout(400);
    const before = await t.card(0);
    check(
      (await t.pausedLine())?.includes('sta $d015') &&
        /off/.test(before) &&
        /X 176 · Y 138/.test(before) &&
        /\$80/.test(before),
      `6.1: at the breakpoint the card shows the place, and off (${before})`,
    );
    await t.stopped(() => t.button('Step').click());
    await t.page.waitForTimeout(400);
    check(/#0 on/.test(await t.card(0)), `6.1: after Step it is on (${await t.card(0)})`);
    await t.page.close();
  }

  // 6.1 Modify: draw the ball, delete the square, Insert at cursor, Assemble & run.
  {
    const t = await open('6.1', 'A sprite', 'modify');
    await t.tab('Sprites').click();
    await t.view('Draw').click();
    const ball = ['..XXXX..', '.XXXXXX.', ...Array(4).fill('XXXXXXXX'), '.XXXXXX.', '..XXXX..'];
    for (const [y, row] of ball.entries())
      for (const [x, p] of [...row].entries())
        if (p === 'X')
          await t.page
            .locator(`[data-testid="sprite-grid"] [data-x="${x}"][data-y="${y}"]`)
            .click();
    // Select from the start of `; sprite "square"` to the end of the padding line, and delete.
    await (await t.line(18, '; sprite "square"')).click();
    await t.page.keyboard.press('Home');
    await t.page.keyboard.press('Control+Shift+End');
    await t.page.keyboard.press('Delete');
    await t.page.getByRole('button', { name: 'Insert at cursor' }).click();
    await t.page.waitForTimeout(300);
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    const rows = await t.read(0x2000, 24);
    check(
      hex(rows.filter((_, i) => i % 3 === 0)) === '3c 7e ff ff ff ff 7e 3c',
      `6.1 Modify: the drawn ball is at $2000 (${hex(rows.filter((_, i) => i % 3 === 0))})`,
    );
    const course = t.page.getByRole('region', { name: 'Course' });
    const marks = course.locator('[data-check]');
    const passing = course.locator('[data-check][data-status="pass"]');
    await passing
      .nth(7)
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const [all, pass] = [await marks.count(), await passing.count()];
    check(all === 7 && pass === 7, `6.1 Modify: all 7 checks pass (${pass} of ${all})`);
    await t.shot('6.1-modify');
    await t.page.close();
  }

  // 6.2 Run
  {
    const t = await open('6.2', 'The 9th bit of X');
    await t.run().click();
    await t.tab('Sprites').click();
    await t.view('In the C64').click();
    check(await t.reaches(0xc010, [80, 1]), '6.2: the ball gets to X 336');
    await t.page.waitForTimeout(500);
    check(/X 336/.test(await t.card(0)), `6.2: the card says 336 (${await t.card(0)})`);
    await t.lineNumber(34).click();
    await t.stopped(() => t.run().click());
    await t.page.waitForTimeout(400);
    check(
      (await t.pausedLine())?.includes('inc ballxh') && /X 255/.test(await t.card(0)),
      `6.2: a breakpoint on line 34 stops on inc ballxh (${await t.pausedLine()}); the card says X 255 (${await t.card(0)})`,
    );
    const x = await t.read(0xc010, 2);
    check(x[0] === 0 && x[1] === 0, `6.2: ballx and ballxh are $00 and $00 (${hex(x)})`);
    await t.stopped(() => t.button('Step').click());
    check((await t.read(0xc011))[0] === 1, '6.2: after Step ballxh is $01');
    await t.lineNumber(34).click();
    await t.button('Run').click();
    check(await t.reaches(0xc010, [80, 1]), '6.2: with the breakpoint gone it goes on to 336');
    // `;sta $d010`
    await (await t.line(26, 'sta $d010')).click();
    await t.page.keyboard.press('Home');
    await t.page.keyboard.type(';');
    check(
      await t.page
        .locator('.cm-line', { hasText: ';sta $d010' })
        .count()
        .then((n) => n === 1),
      '6.2: line 26 is ;sta $d010',
    );
    await t.run().click();
    await t.page.waitForTimeout(500);
    check(await t.reaches(0xc010, [80, 1]), '6.2: without sta $d010 the program counts to 336');
    await t.page.waitForTimeout(500);
    check(/X 80/.test(await t.card(0)), `6.2: but the ball stops at X 80 (${await t.card(0)})`);
    await t.shot('6.2-no-d010');
    await t.page.close();
  }

  // 6.3 Run
  {
    const t = await open('6.3', 'Velocity');
    await t.run().click();
    await t.tab('Sprites').click();
    await t.view('In the C64').click();
    check(await t.reaches(0xc011, [1]), '6.3: the ball flies past X 255');
    // Behind the right border (X 344 on), then back at the bottom left (bit 8 of X is 0 again).
    let hidden = false;
    let back = null;
    const start = Date.now();
    while (!back && Date.now() - start < 30000) {
      const [lo, , y] = [(await t.read(0xd000))[0], 0, (await t.read(0xd001))[0]];
      const on = (await t.read(0xd010))[0] & 1;
      const px = lo + 256 * on;
      if (px >= 344) hidden = true;
      else if (hidden && px >= 24 && y <= 249 && y >= 200) back = [px, y];
      await t.page.waitForTimeout(10);
    }
    check(
      hidden && back && back[0] < 120,
      `6.3: it goes behind the right border and comes back at the bottom left (X, Y ${back})`,
    );
    await t.shot('6.3-back');
    await t.tab('Memory').click();
    await t.lineNumber(49).click();
    let s = await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('sta bally'),
      `6.3: a breakpoint on line 49 stops on sta bally (${await t.pausedLine()})`,
    );
    const a = await t.read(0xc010, 6);
    check(
      s.cpu.a === a[2] - 1 && a[3] === 2 && a[4] === 0 && a[5] === 0xff,
      `6.3: A is the new Y, ${s.cpu.a}; $C010 to $C015 are ${hex(a)}`,
    );
    for (let i = 1; i <= 3; i++) {
      s = await t.stopped(() => t.button('Run').click());
      const b = await t.read(0xc010, 6);
      check(
        b[2] === a[2] - i && b[0] === a[0] + 2 * i,
        `6.3: ▶ ${i}: ballx ${a[0]} → ${b[0]}, bally ${a[2]} → ${b[2]}`,
      );
    }
    await t.page.close();
  }

  // 6.4 Run
  {
    const t = await open('6.4', 'A bouncing ball');
    await t.lineNumber(79).click();
    await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('turnx:'),
      `6.4: a breakpoint on line 79 stops on turnx (${await t.pausedLine()})`,
    );
    let b = await t.read(0xc010, 6);
    check(
      hex([b[0], b[1], b[3], b[4]]) === '48 01 02 00',
      `6.4: at the right wall, ballx ballxh dx dxh are 48 01 02 00 (${hex(b)})`,
    );
    await t.stopped(() => t.button('Out').click());
    b = await t.read(0xc010, 6);
    check(
      hex([b[3], b[4]]) === 'fe ff',
      `6.4: after Out dx and dxh are fe ff (${hex(b)}), at ${await t.pausedLine()}`,
    );
    await t.stopped(() => t.button('Run').click());
    b = await t.read(0xc010, 2);
    check(hex(b) === '20 00', `6.4: the next stop is at the left wall (${hex(b)})`);
    await t.lineNumber(79).click();
    await t.button('Run').click();
    await t.tab('Raster').click();
    await t.page.waitForTimeout(1200);
    const events = (await t.page.getByTestId('raster-events').innerText()).replace(/\s+/g, ' ');
    console.log(`     6.4 Raster list: ${events.slice(0, 400)}`);
    check(
      /your code ran on lines 250–252/.test(events),
      '6.4: the list says "your code ran on lines 250–252"',
    );
    for (const reg of ['$D000', '$D010', '$D001'])
      check(
        new RegExp(`line 250 \\${reg} `).test(events),
        `6.4: and shows the write to ${reg} on line 250`,
      );
    await t.shot('6.4-raster');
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
console.log('all of module 6’s Run steps behave as the text says');
