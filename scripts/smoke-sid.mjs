// Browser smoke test of sound and the SID view (T-077), run by smoke-browser.mjs on the same
// server. The program is typed into lesson 2.4's Make exercise (seeded progress) and runs behind
// the lesson's BASIC stub, as a learner's would: it plays A4 on voice 1 (triangle, sustain 15,
// release 2 = 48 ms), holds it for 150 frames (3 s), releases the gate and returns.
//
// Checked: sound is off by default and nothing is created before the learner switches it on;
// switching it on in the Sound panel starts an AudioContext that runs and loads the worklet; the
// worklet receives samples and plays non-silent output while the note sounds, and silence after
// the gate is released and the release time has passed; the SID tab shows voice 1's settings and
// the writes; closing the tab stops the write log; the choice is remembered after a reload.
//
// Standalone (for the screenshot): node scripts/smoke-sid.mjs --screenshot-dir docs/progress
//   (needs `npm run build` first; serves dist/ with vite preview)

const NOTE = `; T-077 smoke: A4 on voice 1 for 3 seconds
        * = $0810

start:  lda #$0f
        sta $d418       ; volume 15
        lda #$00
        sta $d405       ; attack 0, decay 0
        lda #$f2
        sta $d406       ; sustain 15, release 2
        lda #$45
        sta $d400       ; $1d45: 440 Hz
        lda #$1d
        sta $d401
        lda #$11
        sta $d404       ; triangle, gate on
        ldx #150        ; hold for 150 frames
frame:  lda $d012
        cmp #$ff        ; wait for line 255
        bne frame
next:   lda $d012
        cmp #$ff
        beq next
        dex
        bne frame
        lda #$10
        sta $d404       ; gate off: release
        rts
`;

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function sidSmoke({ browser, url, check, screenshotDir = null }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript((code) => {
    const s = globalThis.localStorage;
    if (globalThis.sessionStorage.getItem('smoke-sid')) return;
    globalThis.sessionStorage.setItem('smoke-sid', '1');
    for (const k of Object.keys(s)) s.removeItem(k);
    const lesson = {
      step: 'make',
      done: [],
      code: { make: code },
      predictions: {},
      exercises: {},
      notes: '',
      updated: 1,
    };
    s.setItem(
      'c64-workshop.progress',
      JSON.stringify({ version: 1, current: '2.4', lessons: { 2.4: lesson } }),
    );
  }, NOTE);
  await page.goto(url + '#/lesson/2.4');
  await page.getByRole('heading', { name: 'Counting down' }).waitFor();
  await page.waitForFunction(() => globalThis.__c64 && globalThis.__c64audio, null, {
    timeout: 20000,
  });
  const audio = () => page.evaluate(() => globalThis.__c64audio.debug());
  const tab = (name) =>
    page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
  const soundButton = page.getByRole('button', { name: /^Sound: / });

  // Off by default: a click elsewhere (a user gesture) creates nothing.
  check((await soundButton.textContent()).trim() === 'off', 'sound is off by default');
  await tab('SID').click();
  check((await audio()).context === null, 'no AudioContext while sound is off, even after a click');

  // Switch it on in the panel.
  await soundButton.click();
  await page.getByRole('checkbox', { name: 'Sound on' }).check();
  await page.keyboard.press('Escape');
  await page
    .waitForFunction(() => globalThis.__c64audio.debug().context === 'running', null, {
      timeout: 10000,
    })
    .catch(() => {});
  let a = await audio();
  check(a.context === 'running', `switched on: the AudioContext runs (${a.context})`);
  await page
    .waitForFunction(() => globalThis.__c64audio.debug().worklet, null, { timeout: 10000 })
    .catch(() => {});
  check((await audio()).worklet, 'the audio worklet is loaded');
  check(/^\d+%$/.test((await soundButton.textContent()).trim()), 'the button shows the volume');

  // Play the note.
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  const v1 = page.getByRole('region', { name: 'Voice 1' });
  await v1.filter({ hasText: 'gate on' }).waitFor({ timeout: 10000 });
  const t1 = (await v1.textContent()).replace(/\s+/g, ' ');
  check(
    t1.includes('$1D45') && t1.includes('440.0 Hz') && t1.includes('A4'),
    `the SID view shows voice 1's frequency: "${t1.slice(0, 60)}"`,
  );
  check(
    (await v1.getByTitle('triangle').getAttribute('class')) === 'on' && t1.includes('sustain'),
    'triangle selected, the envelope at sustain',
  );
  check(/A0.*D0.*S15.*R2/.test(t1), `ADSR 0, 0, 15, 2: "${t1}"`);
  const log = page.getByLabel('Recent writes to the SID');
  /** The log's rows, cells joined with spaces. */
  const rows = () =>
    log.evaluate((el) =>
      [...el.querySelectorAll('tr')]
        .map((tr) => [...tr.cells].map((td) => td.textContent).join(' '))
        .join(' | '),
    );
  const logText = await rows();
  check(
    /\$D404 V1 control ← \$11 gate on, triangle/.test(logText) &&
      /\$D418 mode\/volume ← \$0F volume 15/.test(logText),
    `the writes are listed: "${logText.slice(0, 160)}"`,
  );
  check((await page.getByTestId('volume').textContent()) === '15', 'volume 15 shown');
  // It fits the open tool: only the list of writes scrolls.
  const fit = await page.locator('.sid').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const v = el.querySelector('.svoices').getBoundingClientRect();
    const f = el.querySelector('.sfilter').getBoundingClientRect();
    return {
      w: Math.round(r.width),
      h: Math.round(r.height),
      scrolls: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
      inside: v.top >= r.top && f.bottom <= r.bottom,
    };
  });
  check(
    !fit.scrolls && fit.inside && fit.h >= 280,
    `the SID view fits the open tool, nothing but the list scrolls (${fit.w} x ${fit.h} px)`,
  );

  // While the gate is on: samples arrive and the output is not silent.
  let loud = 0;
  let received0 = null;
  let received1 = 0;
  let underruns0 = null;
  let underruns = 0;
  for (let i = 0; i < 30; i++) {
    a = await audio();
    if (a.stats) {
      received0 ??= a.stats.received;
      received1 = a.stats.received;
      loud = Math.max(loud, a.stats.peak);
      underruns0 ??= a.stats.underruns;
      underruns = a.stats.underruns - underruns0;
    }
    const gate = await v1.textContent();
    if (!gate.includes('gate on')) break;
    await page.waitForTimeout(50);
  }
  check(received1 > (received0 ?? 0), `the worklet receives samples (${received0} → ${received1})`);
  check(loud > 0.01, `while the note plays the output is not silent (peak ${loud.toFixed(3)})`);
  console.log(`     worklet underruns while the note played: ${underruns}`);
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-077-sid-view.png` });

  // The gate is released: release 2 (48 ms) later the output is silent.
  await v1.filter({ hasText: 'gate off' }).waitFor({ timeout: 30000 });
  await v1.filter({ hasText: 'silent' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  let quiet = 0;
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(110);
    quiet = Math.max(quiet, (await audio()).stats?.peak ?? 1);
  }
  check(quiet < 1e-3, `after the release the output is silent (peak ${quiet})`);
  const logAfter = await rows();
  check(/\$D404 V1 control ← \$10 gate off/.test(logAfter), 'the gate-off write is listed');

  // Closing the tab stops the log; the choice is remembered.
  await tab('Memory').click();
  await page.waitForTimeout(300);
  const serial = await page.evaluate(() => globalThis.__c64.lastStatus.sidSerial);
  check(serial === null, `closing the SID tab stops the write log (sidSerial ${serial})`);
  await page.reload();
  await page.waitForFunction(() => globalThis.__c64audio, null, { timeout: 20000 });
  const remembered = await page.evaluate(() => globalThis.__c64audio.snapshot);
  check(remembered.on === true, 'sound on is remembered after a reload');
  check(
    errors.length === 0,
    `sid: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await context.close();
}

// Standalone: serve dist/ and run only this check.
if (import.meta.url === `file://${process.argv[1]}`) {
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
  const { chromium } = await import('playwright');
  const { preview } = await import('vite');
  const i = process.argv.indexOf('--screenshot-dir');
  const screenshotDir = i >= 0 ? process.argv[i + 1] : null;
  const server = await preview({ root, preview: { port: 0, strictPort: false } });
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch();
  const failures = [];
  const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
    if (!ok) failures.push(what);
  };
  try {
    await sidSmoke({ browser, url, check, screenshotDir });
  } finally {
    await browser.close();
    server.httpServer.close();
  }
  console.log(failures.length ? `${failures.length} FAILED` : 'all ok');
  process.exit(failures.length ? 1 : 0);
}
