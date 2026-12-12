// Browser smoke test of the debugger with programs that do not simply run and return (T-060), run
// by smoke-browser.mjs on the same server. Both are typed into lesson 2.4's Make exercise (seeded
// progress), so they are assembled behind the lesson's BASIC stub and started with RUN.
//
// - A raster interrupt that returns to BASIC: after the return, paused in the ROM, the bar says
//   the IRQ vector still points to the handler and offers "Run to my code", which stops in the
//   handler; Step works there; a breakpoint in the handler stops Run; To rts is not offered.
// - A frame loop that never returns: Assemble & step, a breakpoint in the loop, Pause and Step.

/** The raster interrupt (line $80), with the CIA's timer interrupt off. Line numbers matter. */
const RASTER = `; T-060 smoke: a raster interrupt that returns
        * = $0810

start:  sei
        lda #$7f
        sta $dc0d
        lda $dc0d
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #$80
        sta $d012
        lda $d011
        and #$7f
        sta $d011
        lda #$01
        sta $d01a
        cli
        rts

irq:    lda #$01
        sta $d019
        inc $d020
        jmp $ea81
`;
const INC_LINE = 24; // inc $d020

/** Waits for the bottom of the screen, then counts frames in X and the border colour. */
const FRAME_LOOP = `; T-060 smoke: a frame loop that never returns
        * = $0810

start:  ldx #$00
frame:  lda $d012
        cmp #$fa
        bne frame
wait:   lda $d012
        cmp #$fa
        beq wait
        inc $d020
        inx
        jmp frame
`;
const INC_FRAME_LINE = 11; // inc $d020

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void }} o
 */
export async function interruptSmoke({ browser, url, check }) {
  await rasterReturns({ browser, url, check });
  await frameLoop({ browser, url, check });
}

/** A page on lesson 2.4's Make step with `code` in the editor, C64 booted. */
async function open(browser, url, code, tag) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(
    ([code, tag]) => {
      const s = globalThis.localStorage;
      if (globalThis.sessionStorage.getItem(tag)) return;
      globalThis.sessionStorage.setItem(tag, '1');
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
    },
    [code, tag],
  );
  await page.goto(url + '#/lesson/2.4');
  await page.getByRole('heading', { name: 'Counting down' }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
  await summary.filter({ hasText: 'running' }).waitFor();
  const c64 = page.getByRole('region', { name: 'C64' });
  const cycles = () => page.evaluate(() => globalThis.__c64.lastStatus.cpu.cycles);
  /** Click a button and wait until the machine has stopped somewhere new. */
  const press = async (locator) => {
    const before = await cycles();
    await locator.click();
    await page.waitForFunction((c) => {
      const s = globalThis.__c64.lastStatus;
      return !s.running && s.cpu.cycles !== c;
    }, before);
  };
  const pausedLine = async () =>
    (await page.locator('.cm-paused-line').count())
      ? (await page.locator('.cm-paused-line').textContent()).trim()
      : null;
  const lineNumber = (n) =>
    page.locator('.cm-lineNumbers .cm-gutterElement', { hasText: new RegExp(`^${n}$`) });
  return { page, errors, summary, c64, press, pausedLine, lineNumber };
}

async function rasterReturns({ browser, url, check }) {
  const { page, errors, summary, c64, press, pausedLine, lineNumber } = await open(
    browser,
    url,
    RASTER,
    'smoke-irq',
  );
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
  const irq = await page.evaluate(() => globalThis.__c64.lastStatus.program.hook);
  check(
    irq?.vector === 0x0314 && irq.address === 0x0837,
    `after the return the worker reports the IRQ vector hook: ${JSON.stringify(irq)}`,
  );
  await c64.getByRole('button', { name: 'Pause' }).click();
  await summary.filter({ hasText: 'paused at' }).waitFor();
  // Paused in the ROM most of the time; if Pause caught the handler, Step out of it.
  for (let i = 0; i < 10 && (await page.getByTestId('off-source').count()) === 0; i++) {
    await press(c64.getByRole('button', { name: 'Step', exact: true }));
  }
  const bar = page.getByTestId('off-source');
  const text = (await bar.textContent()).trim();
  check(
    /returned to BASIC, but the IRQ vector \(\$0314\) still points to your code at \$0837 \(irq\)/.test(
      text,
    ),
    `the bar says the handler can still run: "${text}"`,
  );
  check(
    await c64.getByRole('button', { name: 'To rts' }).isDisabled(),
    'To rts is not offered: the last rts has run',
  );
  await press(bar.getByRole('button', { name: /Run to my code/ }));
  const inIrq = await pausedLine();
  const raster = await page.evaluate(() => globalThis.__c64.lastStatus.raster.line);
  check(
    inIrq?.startsWith('irq:') && raster === 0x80,
    `Run to my code stops in the handler: "${inIrq}" at raster line ${raster}`,
  );
  await press(c64.getByRole('button', { name: 'Step', exact: true }));
  check(
    (await pausedLine())?.startsWith('sta $d019'),
    `Step in the handler: "${await pausedLine()}"`,
  );
  // A breakpoint on inc $d020, then Run: it stops there, at the next interrupt too.
  await lineNumber(INC_LINE).click();
  for (let round = 0; round < 2; round++) {
    await press(c64.getByRole('button', { name: 'Run', exact: true }));
    await summary.filter({ hasText: 'breakpoint at $083C' }).waitFor();
  }
  check(
    (await pausedLine())?.startsWith('inc $d020'),
    `a breakpoint in the handler stops Run, twice: "${await pausedLine()}"`,
  );
  await lineNumber(INC_LINE).click(); // remove it again
  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}

async function frameLoop({ browser, url, check }) {
  const { page, errors, summary, c64, press, pausedLine, lineNumber } = await open(
    browser,
    url,
    FRAME_LOOP,
    'smoke-frame-loop',
  );
  await page.getByRole('button', { name: 'Assemble & step' }).click();
  await summary.filter({ hasText: 'paused at $0810' }).waitFor();
  check(
    (await pausedLine())?.startsWith('start:'),
    `frame loop: Assemble & step pauses on "${await pausedLine()}"`,
  );
  await press(c64.getByRole('button', { name: 'Step', exact: true }));
  check((await pausedLine())?.startsWith('frame:'), `Step goes on to "${await pausedLine()}"`);
  await lineNumber(INC_FRAME_LINE).click();
  const xs = [];
  for (let round = 0; round < 3; round++) {
    await press(c64.getByRole('button', { name: 'Run', exact: true }));
    await summary.filter({ hasText: 'breakpoint at' }).waitFor();
    xs.push(await page.evaluate(() => globalThis.__c64.lastStatus.cpu.x));
  }
  check(
    (await pausedLine())?.startsWith('inc $d020') && xs.join() === '0,1,2',
    `a breakpoint in the loop stops Run once a frame: X = ${xs.join(', ')}`,
  );
  await lineNumber(INC_FRAME_LINE).click();
  await c64.getByRole('button', { name: 'Run', exact: true }).click();
  await summary.filter({ hasText: 'running' }).waitFor();
  await page.waitForTimeout(300);
  await c64.getByRole('button', { name: 'Pause' }).click();
  await summary.filter({ hasText: 'paused at' }).waitFor();
  // Pause lands in the loop, or in the KERNAL's interrupt handler (then Run to my code is offered
  // and goes back to the loop, since the program has not returned).
  const bar = page.getByTestId('off-source');
  if (await bar.count()) {
    check(
      (await bar.getByRole('button', { name: /Run to my code/ }).count()) === 1,
      'paused in the ROM: Run to my code is offered',
    );
    await press(bar.getByRole('button', { name: /Run to my code/ }));
  }
  const at = await pausedLine();
  check(at !== null, `paused in the loop: "${at}"`);
  const moves = await page.evaluate(() => globalThis.__c64.lastStatus.debug.back);
  for (let i = 0; i < 3; i++) await press(c64.getByRole('button', { name: 'Step', exact: true }));
  const after = await pausedLine();
  const back = await c64.getByRole('button', { name: /Back/ }).textContent();
  check(
    after !== null && back.includes(`Back (${moves + 3})`),
    `three Steps from there: "${after}", ${back.trim()}`,
  );
  check(
    !(await c64.getByRole('button', { name: 'To rts' }).isDisabled()),
    'To rts stays offered (the program has not returned)',
  );
  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}
