// T-087: tries the Run steps of module 9's lessons in Chromium, as the lesson text tells the
// learner to (the SID tab, the memory view), and prints what the app shows.
// Run after `npm run build`: node scripts/try-module-9.mjs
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
      if (globalThis.sessionStorage.getItem('try9')) return;
      globalThis.sessionStorage.setItem('try9', '1');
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
  // 9.1 Run
  {
    const t = await open('9.1', 'One voice');
    await t.page.getByRole('button', { name: 'Sound: off' }).click();
    await t.page.getByRole('checkbox', { name: 'Sound on' }).check();
    await t.page.keyboard.press('Escape');
    check(
      (await t.page.getByRole('button', { name: /^Sound: / }).getAttribute('aria-label')) !==
        'Sound: off',
      '9.1: the loudspeaker button says off, and ticking Sound on switches the sound on',
    );
    await t.tab('SID').click();
    const sid = t.page.getByRole('region', { name: 'Voice 1' });
    await t.run().click();
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === false);
    await t.page.waitForTimeout(400);
    const during = await sid.innerText();
    await t.shot('9.1-note');
    check(/\$1D45/.test(during), `9.1: voice 1 shows $1D45 while the note plays`);
    check(
      /440\.0 Hz/.test(during),
      `9.1: and 440.0 Hz (${during.replace(/\s+/g, ' ').slice(0, 80)})`,
    );
    check(/gate on/.test(during), '9.1: the gate is on');
    check(
      (await sid.locator('.swaves span.on').allInnerTexts()).join() === 'saw',
      '9.1: saw is lit',
    );
    await t.page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
    await t.page.waitForTimeout(400);
    check(/gate off/.test(await sid.innerText()), '9.1: then the gate goes off');
    check((await t.page.getByTestId('volume').innerText()) === '15', '9.1: the volume shows 15');
    const rows = await t.page.getByLabel('Recent writes to the SID').locator('tr').allInnerTexts();
    check(rows.length === 6, `9.1: the list has six stores (${rows.length})`);
    check(
      /\$D404/.test(rows[0] ?? '') && /\$20/.test(rows[0] ?? ''),
      `9.1: the newest is $20 to $D404 (${(rows[0] ?? '').replace(/\s+/g, ' ')})`,
    );
    await t.tab('Memory').click();
    const field = t.page.getByLabel('Memory address or label');
    await field.fill('$D400');
    await field.press('Enter');
    await t.page.waitForTimeout(300);
    await t.shot('9.1-memory');
    const bytes = await t.read(0xd400, 25);
    check(
      bytes.every((b) => b === 0),
      `9.1: $D400-$D418 read as zeros (${hex(bytes)})`,
    );
    const view = await t.page.getByRole('tabpanel').first().innerText();
    check(/D400/i.test(view), '9.1: the memory view shows $D400');
    await t.page.close();
  }

  // 9.2 Run
  {
    const t = await open('9.2', 'The envelope');
    await t.tab('SID').click();
    const sid = t.page.getByRole('region', { name: 'Voice 1' });
    await t.run().click();
    const seen = new Set();
    const levels = [];
    for (let i = 0; i < 100; i++) {
      const phase = await sid.locator('.sphase').innerText();
      seen.add(phase);
      levels.push(phase);
      if (phase === 'silent' && seen.has('release')) break;
      await t.page.waitForTimeout(50);
    }
    await t.shot('9.2-envelope');
    for (const phase of ['sustain', 'release'])
      check(seen.has(phase), `9.2: the SID tab shows "${phase}" (${[...seen].join(', ')})`);
    check(levels.at(-1) === 'silent', `9.2: in the end it is silent (${levels.at(-1)})`);
    check(
      seen.has('attack') || seen.has('decay'),
      `9.2: and attack or decay on the way up (${[...seen].join(', ')})`,
    );
    const adsr = await sid.getByLabel('Attack, decay, sustain, release').innerText();
    check(
      /A8[\s\S]*D8[\s\S]*S8[\s\S]*R10/.test(adsr),
      `9.2: A8 D8 S8 R10 (${adsr.replace(/\s+/g, ' ')})`,
    );
    await t.page.close();
  }

  // 9.3 Run
  {
    const t = await open('9.3', 'Sound effects');
    await t.tab('SID').click();
    await t.run().click();
    await t.page.waitForTimeout(2600);
    const rows = await t.page.getByLabel('Recent writes to the SID').locator('tr').allInnerTexts();
    await t.shot('9.3-effects');
    const text = rows.map((r) => r.replace(/\s+/g, ' ')).join(' | ');
    check(/\$D404[^|]*\$11/.test(text), `9.3: the list has $11 to $D404 (${text.slice(0, 200)})`);
    check(/\$D404[^|]*\$00/.test(text), '9.3: and $00 to $D404');
    const count = (await t.status()).sidSerial;
    // 3 from sfxinit, then per beep 4 from sfx and 1 from sfxtick four frames later.
    check(
      count >= 13 && [0, 4].includes((count - 3) % 5),
      `9.3: the stores grow by five per beep (${count})`,
    );
    await t.page.close();
  }

  // 9.3 Make: the solution in the app
  {
    const t = await open('9.3', 'Sound effects', 'make');
    await t.shot('9.3-make');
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
