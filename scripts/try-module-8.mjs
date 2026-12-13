// T-086: tries the Run steps of module 8's lessons in Chromium, as the lesson text tells the
// learner to (breakpoints, the memory view, the Characters tab), and prints what the app shows.
// Run after `npm run build`: node scripts/try-module-8.mjs
// It exits with 1 when something the text promises does not happen.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview } = await import('vite');
const shots = process.argv[2] ?? null;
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
      if (globalThis.sessionStorage.getItem('try8')) return;
      globalThis.sessionStorage.setItem('try8', '1');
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
  await page.getByRole('heading', { name: title }).first().waitFor();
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
  /** The gutter cell of line `n`, scrolled into view first (the editor draws only what shows). */
  const lineNumber = (n) => {
    const cell = page.locator('.cm-lineNumbers .cm-gutterElement', {
      hasText: new RegExp(`^${n}$`),
    });
    return {
      click: async () => {
        await page.evaluate((line) => {
          const scroller = globalThis.document.querySelector('.cm-scroller');
          const height = globalThis.document
            .querySelector('.cm-line')
            .getBoundingClientRect().height;
          scroller.scrollTop = Math.max(0, (line - 8) * height);
        }, n);
        await cell.click();
      },
    };
  };
  const pausedLine = async () =>
    (await page.locator('.cm-paused-line').count())
      ? (await page.locator('.cm-paused-line').textContent()).trim()
      : null;
  const tab = (name) =>
    page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
  const run = () => page.getByRole('button', { name: /Assemble & run/ });
  const button = (name) => c64.getByRole('button', { name, exact: true });
  const shot = async (name) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
  };
  return { page, c64, status, stopped, read, lineNumber, pausedLine, tab, run, button, shot };
}

const hex = (b) => b.map((x) => x.toString(16).padStart(2, '0')).join(' ');

try {
  // 8.1 Run
  {
    const t = await open('8.1', 'Which cell?');
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(500);
    check((await t.read(0x0513))[0] === 0xa0, '8.1: a block is on row 6, column 35');
    await t.shot('8.1-run');
    await t.lineNumber(28).click();
    await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('lda #2'),
      `8.1: a breakpoint on line 28 stops on lda #2 (${await t.pausedLine()})`,
    );
    const cell = await t.read(0xc016, 2);
    check(cell[0] === 0x23 && cell[1] === 6, `8.1: col and row are $23 and $06 (${hex(cell)})`);
    await t.page.close();
  }

  // 8.2 Run
  {
    const t = await open('8.2', 'Hitting a brick');
    await t.run().click();
    await t.page.waitForTimeout(1500);
    await t.shot('8.2-run');
    await t.lineNumber(55).click();
    await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('lda $d01f'),
      `8.2: a breakpoint on line 55 stops on lda $d01f (${await t.pausedLine()})`,
    );
    const cell = await t.read(0xc016, 2);
    check(cell[0] === 0x16 && cell[1] === 0x10, `8.2: col and row are $16 and $10 (${hex(cell)})`);
    await t.stopped(() => t.button('Step').click());
    await t.stopped(() => t.button('Step').click());
    check((await t.read(0xc018))[0] === 1, '8.2: after two Steps, touch is $01');
    await t.page.close();
  }

  // 8.3 Run
  {
    const t = await open('8.3', 'A wall of bricks');
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(500);
    await t.shot('8.3-run');
    await t.lineNumber(26).click();
    let s = await t.stopped(() => t.run().click());
    check(
      (await t.pausedLine())?.includes('jsr brick') && s.cpu.x === 0 && s.cpu.a === 2,
      `8.3: a breakpoint on line 26 stops on jsr brick with X 0, A 2 (${await t.pausedLine()}, x ${s.cpu.x}, a ${s.cpu.a})`,
    );
    s = await t.stopped(() => t.button('Run').click());
    check(s.cpu.x === 1, `8.3: ▶ stops at the next brick, X 1 (${s.cpu.x})`);
    await t.page.getByLabel(/Stop at breakpoints only when/).fill('x = $0d');
    s = await t.stopped(() => t.run().click());
    check(s.cpu.x === 13, `8.3: with x = $0d the C64 stops at brick 13 (${s.cpu.x})`);
    await t.page.close();
  }

  // 8.4 Run, and the Make exercise's way through the Characters tab
  {
    const t = await open('8.4', 'Your own characters');
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(800);
    await t.shot('8.4-run');
    await t.tab('Characters').click();
    await t.c64.getByRole('button', { name: 'In the C64', exact: true }).click();
    await t.page.waitForTimeout(500);
    const where = await t.page.getByTestId('charset-where').innerText();
    check(/Characters at \$3000/.test(where), `8.4: In the C64 says "${where}"`);
    await t.page
      .getByTestId('charset-live-table')
      .getByRole('button', { name: /^Screen code \$40/ })
      .click();
    const picked = await t.page.getByTestId('charset-selected').innerText();
    check(
      /\$40/.test(picked),
      `8.4: the character $40 can be picked (${picked.replace(/\s+/g, ' ')})`,
    );
    await t.shot('8.4-in-the-c64');
    await t.page.locator('canvas.scr').focus();
    await t.page.keyboard.type('hello', { delay: 80 }); // unshifted keys: the C64's capitals
    await t.page.waitForTimeout(500);
    const typed = await t.read(0x0400, 1000);
    const screen = typed.join();
    check(screen.includes([8, 5, 12, 12, 15].join()), '8.4: letters typed on the C64 appear');
    await t.shot('8.4-typed');
    await t.page.close();
  }
  {
    const t = await open('8.4', 'Your own characters', 'make');
    await t.tab('Characters').click();
    await t.c64.getByRole('button', { name: 'Draw', exact: true }).click();
    await t.page.waitForTimeout(500);
    await t.shot('8.4-make-draw-empty');
    const panel = await t.c64.innerText();
    console.log(`     8.4 Draw, first time: ${panel.replace(/\s+/g, ' ').slice(-400)}`);
    const add = t.page.getByTestId('char-add');
    await add.getByRole('button', { name: /^Screen code \$43/ }).click();
    await t.page.waitForTimeout(300);
    await t.shot('8.4-make-43');
    const names = await t.c64.getByRole('button').allInnerTexts();
    console.log(`     8.4 buttons: ${names.filter(Boolean).join(' | ').slice(0, 500)}`);
    await t.c64.getByRole('button', { name: 'Insert at cursor', exact: true }).click();
    await t.page.waitForTimeout(300);
    const text = await t.page.locator('.cm-content').first().innerText();
    const at = text.indexOf('character set');
    console.log(
      `     8.4 inserted: ${text.slice(Math.max(0, at - 40), at + 420).replace(/\n/g, ' / ')}`,
    );
    await t.page.close();
  }

  // 8.5 Run
  {
    const t = await open('8.5', 'Game states');
    await t.run().click();
    await t.page.waitForTimeout(1200);
    const words = await t.read(0x05ef, 10);
    check(
      words.join() === [16, 18, 5, 19, 19, 32, 6, 9, 18, 5].join(),
      '8.5: the title says PRESS FIRE',
    );
    await t.shot('8.5-title');
    await t.page.locator('canvas.scr').focus();
    await t.page.keyboard.down('Space');
    await t.page.waitForTimeout(200);
    await t.page.keyboard.up('Space');
    await t.page.waitForTimeout(600);
    check((await t.read(0xc030))[0] === 1, '8.5: SPACE, the fire button, starts the game');
    await t.page.keyboard.down('ArrowRight');
    await t.page.waitForTimeout(300);
    await t.page.keyboard.up('ArrowRight');
    const paddle = (await t.read(0xc000))[0];
    check(paddle > 17, `8.5: the right arrow moves the paddle (column ${paddle})`);
    await t.shot('8.5-play');
    await t.page.waitForTimeout(3000);
    check((await t.read(0xc030))[0] === 1, '8.5: a missed ball does not end the Run game');
    await t.run().click();
    await t.page.waitForTimeout(1000);
    const s = await t.stopped(() => t.lineNumber(38).click());
    check(
      (await t.pausedLine())?.includes('jmp (jump)'),
      `8.5: a breakpoint set on line 38 while the title shows stops there (${await t.pausedLine()})`,
    );
    const jump = await t.read(0xc040, 2);
    const s2 = await t.stopped(() => t.button('Step').click());
    check(
      s2.cpu.pc === jump[0] + 256 * jump[1],
      `8.5: Step goes to the address in jump: $${(jump[0] + 256 * jump[1]).toString(16)} (pc $${s2.cpu.pc.toString(16)}, was $${s.cpu.pc.toString(16)}), line: ${await t.pausedLine()}`,
    );
    await t.page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log('\nall as the lessons say');
