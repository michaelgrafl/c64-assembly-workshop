// Browser smoke test of the debugger (T-006), run by smoke-browser.mjs on the same server.
//
// Acceptance: with a breakpoint on `bne colour`, stepping the lesson 2.4 program stops on bne with
// X = 0 and Z set, and Back restores the previous state exactly. Done on lesson 2.4 as a lesson
// (the Make step, whose starter is that program, run with RUN behind its BASIC stub), together with
// the course pane on the same page: the checks, a hint and "Copy for AI chat" with the trace.
//
// T-041: from the fresh lesson, one press of Assemble & step starts the program paused on its first
// line; To rts runs it to its last rts; after the program has returned, "Run to my code" is not
// offered, and the bar's Assemble & step starts it paused again.
//
// T-040 (lastPassSmoke): in lesson 2.3's Run step, with a breakpoint on `sta $0400,x`, three actions
// (click the "Stop at breakpoints only when" field, type `x = $27`, press Assemble & run) stop the
// C64 on the loop's last pass.

const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshot: string | null,
 *           pictureScreenshot?: string | null }} o
 */
export async function debuggerSmoke({ browser, url, check, screenshot, pictureScreenshot }) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('page error:', e.stack);
  });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Start at lesson 2.4's Make step with its starter (colour.asm) and nothing else stored. (Opening
  // 2.4 directly also keeps clear of lesson 0.1, which `#/` would open on empty progress.)
  await page.addInitScript(() => {
    const s = globalThis.localStorage;
    if (globalThis.sessionStorage.getItem('smoke-debugger')) return;
    globalThis.sessionStorage.setItem('smoke-debugger', '1');
    for (const k of Object.keys(s)) s.removeItem(k);
    const lesson = (step) => ({
      step,
      done: [],
      code: {},
      predictions: {},
      exercises: {},
      notes: '',
      updated: 1,
    });
    s.setItem(
      'c64-workshop.progress',
      JSON.stringify({ version: 1, current: '2.4', lessons: { 2.4: lesson('make') } }),
    );
  });
  await page.goto(url + '#/lesson/2.4');
  await page.getByRole('heading', { name: 'Counting down' }).waitFor();
  const step = await page.locator('nav.steps [aria-current=step]').textContent();
  check(step === 'Make', `lesson 2.4 opens at its Make step (${step})`);
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
  // The machine's buttons (the course pane has a step called Run too).
  const c64 = page.getByRole('region', { name: 'C64' });
  await summary.filter({ hasText: 'running' }).waitFor();

  const reg = async (r) => (await page.locator(`[data-reg="${r}"] b`).textContent()).trim();
  const flagSet = async (f) =>
    (await page.locator(`[data-reg="P"] [aria-label^="${f} "]`).getAttribute('aria-label')) ===
    `${f} 1`;
  const machineCpu = () => page.evaluate(() => globalThis.__c64.call({ op: 'cpu' }));
  /** The registers on screen equal the machine's. */
  const regsAgree = async (what) => {
    const cpu = await machineCpu();
    const shown = [];
    for (const r of ['A', 'X', 'Y', 'SP', 'PC']) shown.push(await reg(r));
    const real = [cpu.a, cpu.x, cpu.y, cpu.sp].map((v) => '$' + hex(v, 2));
    real.push('$' + hex(cpu.pc, 4));
    check(shown.join() === real.join(), `${what}: registers on screen ${shown} = machine`);
    return cpu;
  };
  const cycles = () => page.evaluate(() => globalThis.__c64.lastStatus.cpu.cycles);
  /** Click a button and wait until the machine has stopped somewhere new. */
  const press = async (name, summaryStart) => {
    const before = await cycles();
    await c64.getByRole('button', { name }).click();
    await page.waitForFunction(
      ([c, u]) => {
        const s = globalThis.__c64.lastStatus;
        if (s.running || s.cpu.cycles === c) return false;
        const text = globalThis.document.querySelector('[data-testid=machine-summary]').textContent;
        return !u || text.startsWith(u);
      },
      [before, summaryStart],
    );
  };

  // T-041 acceptance: a fresh lesson, one button press, paused on the program's first line.
  await page.getByRole('button', { name: 'Assemble & step' }).click();
  await summary.filter({ hasText: 'paused at $0810' }).waitFor();
  const startLine = await page.locator('.cm-paused-line').textContent();
  check(
    startLine.includes('start:  ldx #$00'),
    `Assemble & step pauses on the first line: "${startLine.trim()}"`,
  );
  const startNote = await page.getByTestId('paused-note').textContent();
  check(startNote.startsWith('Your program starts here.'), `its note: "${startNote}"`);
  const startStop = await page.evaluate(() => globalThis.__c64.lastStatus.stop);
  check(startStop === 'entry', `the worker stopped it at the entry (stop "${startStop}")`);
  const startOut = await page.getByRole('status', { name: 'Assembler output' }).textContent();
  check(
    /started with RUN, paused at its first instruction/.test(startOut),
    `the output says so: "${startOut.trim()}"`,
  );
  await press(/^To rts$/);
  const toRts = await regsAgree('To rts');
  const rtsNow = await page.locator('.cm-paused-line').textContent();
  check(
    rtsNow.includes('rts') && toRts.pc === 0x0826 && toRts.x === 0,
    `To rts stops on the last rts ($${hex(toRts.pc, 4)}) with X = $${hex(toRts.x, 2)}`,
  );
  await c64.getByRole('button', { name: 'Run', exact: true }).click();
  await summary.filter({ hasText: 'running' }).waitFor();

  // A breakpoint on line 15 (bne colour), set by clicking its line number.
  await page.locator('.cm-lineNumbers .cm-gutterElement', { hasText: /^15$/ }).click();
  const bps = page.locator('.cm-bp-gutter .cm-gutterElement').filter({ visible: true });
  check(
    (await bps.locator('.cm-bp:not(.dead)').count()) === 1,
    'clicking line number 15 sets a breakpoint',
  );
  // Line 15's entry in the cycles column: the gutter element level with its line number.
  const cyc = await page.evaluate(() => {
    const num = [...globalThis.document.querySelectorAll('.cm-lineNumbers .cm-gutterElement')];
    const y = num.find((e) => e.textContent === '15').getBoundingClientRect().top;
    const cells = [...globalThis.document.querySelectorAll('.cm-cycles-gutter .cm-gutterElement')];
    return cells.find((e) => Math.abs(e.getBoundingClientRect().top - y) < 2)?.textContent;
  });
  check(cyc === '3/2', `bne colour shows "${cyc}" cycles (3 if taken, 2 if not)`);

  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await summary.filter({ hasText: 'breakpoint at $0824' }).waitFor();
  const out = await page.getByRole('status', { name: 'Assembler output' }).textContent();
  check(/running with RUN/.test(out), `the lesson program starts with RUN: "${out.trim()}"`);
  // The check machine judges the same program meanwhile; the visible C64 stays at the breakpoint.
  await page.locator('[data-check="white"][data-status="fail"]').waitFor();
  const checks = await page.$$eval('[data-check]', (els) =>
    Object.fromEntries(els.map((e) => [e.dataset.check, e.dataset.status])),
  );
  check(
    checks['top-row'] === 'pass' && checks.white === 'fail' && checks.rest === 'fail',
    `checks run on the check machine while the C64 is at the breakpoint: ${JSON.stringify(checks)}`,
  );
  check(
    (await summary.textContent()).includes('breakpoint at $0824'),
    'the visible C64 is still paused at the breakpoint after the checks',
  );
  check((await reg('X')) === '$27', `first stop on bne colour, X = ${await reg('X')}`);
  const paused = await page.locator('.cm-paused-line').textContent();
  check(paused.includes('bne colour'), `the paused line is highlighted: "${paused.trim()}"`);

  // T-022: paused mid-frame, the screen shows memory as it is now: the top row the first loop
  // filled with 40 balls, although the VIC-II's beam may not have redrawn it yet. A caption says
  // where the beam is, and "Show the beam" shows what the C64 has really drawn, with a marker.
  await pausedPicture(page, check, pictureScreenshot);

  // Run on to the breakpoint until X = 1 (38 more times round the loop).
  for (let i = 0; i < 45 && (await reg('X')) !== '$01'; i++) await press(/^Run$/, 'breakpoint');
  check((await reg('X')) === '$01', 'Run stops at the breakpoint every time round, down to X = 1');

  // Over on bne (taken) and lda #$01 (T-061: Over on anything but a jsr is one instruction, even
  // with the breakpoint on bne still set), then Step: sta $d800,x, dex. Now the CPU waits on bne
  // with X = 0.
  await press(/^Over$/);
  check((await machineCpu()).pc === 0x081e, 'Over on bne colour (taken) stops at lda #$01, $081E');
  await press(/^Over$/);
  check((await machineCpu()).pc === 0x0820, 'Over on lda #$01 stops at sta $d800,x, $0820');
  for (let i = 0; i < 2; i++) await press(/^Step$/);
  const onBne = await regsAgree('stepped to bne');
  check(
    onBne.pc === 0x0824 && onBne.x === 0 && (await flagSet('Z')),
    `stepping stops on bne colour ($${hex(onBne.pc, 4)}) with X = ${await reg('X')} and Z set`,
  );
  const note = await page.getByTestId('paused-note').textContent();
  check(/Z = 1 → the branch is not taken/.test(note), `paused note: "${note}"`);
  const pill = await page.getByTestId('paused-pill').textContent();
  check(pill.includes('paused at $0824'), `the editor says "${pill.trim()}"`);
  // Show colour RAM, as in the mockup.
  const goTo = page.getByLabel('Memory address or label');
  await goTo.fill('$D800');
  await goTo.press('Enter');
  await page.locator('.hex [role=rowheader]', { hasText: 'D800' }).waitFor();
  const colourBefore = await page.evaluate(async () => [
    ...(await globalThis.__c64.read(0xd800, 40)),
  ]);
  // A hint, on the same page, while paused.
  await page.getByRole('button', { name: /^Show a hint/ }).click();
  const hint = await page.locator('[data-hint]').last().textContent();
  check(/Your loop body runs 40 times/.test(hint), `a hint while paused: "${hint.trim()}"`);
  if (screenshot) {
    await page.waitForTimeout(150); // let the last frame reach the canvas
    await page.screenshot({ path: screenshot });
    console.log(`debugger screenshot saved to ${screenshot}`);
  }

  // Copy for AI chat while paused inside the program: the visible C64's state and the trace (T-019).
  await page.getByRole('tab', { name: 'Hints' }).click();
  const withTrace = page.getByLabel('Include the recent trace');
  check(await withTrace.isVisible(), 'Copy for AI chat offers the debugger trace');
  await withTrace.check();
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Copy for AI chat' }).click();
  await page.getByText(/Copied\. Paste it into your AI chat/).waitFor();
  const exported = await page.evaluate(() => navigator.clipboard.readText());
  check(
    exported.includes('I paused it at $0824, colour.asm line 15') &&
      /## The last \d+ instructions executed/.test(exported) &&
      /\$0823 {2}dex +A=\$01 X=\$00 .*; colour\.asm line 14/.test(exported),
    'the export has the paused state at bne colour and the trace with source lines',
  );
  if (!/\$0823 {2}dex/.test(exported)) console.log(exported);
  await page.getByRole('tab', { name: 'Lesson' }).click();

  // Step once more (the branch falls through to rts), then Back.
  await press(/^Step$/);
  check((await machineCpu()).pc === 0x0826, 'Step on bne with Z set goes on to rts at $0826');
  const rtsLine = await page.locator('.cm-paused-line').textContent();
  check(rtsLine.includes('rts'), 'and rts is highlighted');

  // The trace lists the stepped instructions with the registers after each.
  await page.getByRole('tab', { name: 'Trace' }).click();
  const dexRow = page.locator('.trace .tr', { hasText: 'dex' }).last();
  await dexRow.waitFor();
  const cells = await dexRow.locator(':scope > *').allTextContents();
  const dexText = cells.map((c) => c.trim()).join(' | ');
  // After dex: A = $01, X = $00, Y = $00, SP as on bne, Z set (C is still set from cpx #40), 2 cycles.
  const wantRegs = `01 00 00 ${hex(onBne.sp, 2)}`;
  check(
    dexText.startsWith('0823 | dex') &&
      dexText.replace(/ \| /g, ' ').includes(wantRegs) &&
      /ZC/.test(dexText) &&
      dexText.endsWith('2'),
    `trace row for dex: "${dexText}"`,
  );
  await page.getByRole('tab', { name: 'Memory' }).click();
  await press(/Back/);
  const back = await regsAgree('after Back');
  check(
    JSON.stringify(back) === JSON.stringify(onBne),
    'Back restores the CPU exactly (registers, flags, PC and cycle count)',
  );
  const colourAfter = await page.evaluate(async () => [
    ...(await globalThis.__c64.read(0xd800, 40)),
  ]);
  check(colourAfter.join() === colourBefore.join(), 'and colour RAM $D800-$D827 as it was');
  check(await flagSet('Z'), 'Z shows set again');

  // Back four more: before dex, sta, lda and the taken bne. Then nothing is left: the Run
  // before them started a new history.
  for (let i = 0; i < 4; i++) await press(/Back/);
  const first = await regsAgree('after 5 x Back');
  check(first.pc === 0x0824 && first.x === 1, 'five Backs return to the breakpoint stop, X = 1');
  check(
    await c64.getByRole('button', { name: /Back/ }).isDisabled(),
    'then Back is disabled: it cannot undo the Run before',
  );

  // Out of the program: Step past rts lands in ROM. The program has returned to BASIC, so "Run to
  // my code" is not offered (nothing would reach it again, T-041); Assemble & step is.
  for (let i = 0; i < 6; i++) await press(/^Step$/);
  const off = await page.getByTestId('off-source').textContent();
  // SYS returns into $E147: BASIC's SYS code sits in the KERNAL ROM chip (verified here).
  check(/Paused in the KERNAL ROM at \$E147/.test(off), `after rts: "${off.trim()}"`);
  check(/Your program has finished/.test(off), 'the bar says the program has finished');
  check((await page.locator('.cm-paused-line').count()) === 0, 'and no line is highlighted');
  check(
    (await page.getByRole('button', { name: /Run to my code/ }).count()) === 0,
    'Run to my code is not offered after the program returned',
  );
  check(await c64.getByRole('button', { name: 'To rts' }).isDisabled(), 'nor is To rts');
  // Back over the rts: in that state the program has not returned, so To rts is offered again.
  await press(/Back/);
  check(
    (await page.getByTestId('off-source').count()) === 0 &&
      !(await c64.getByRole('button', { name: 'To rts' }).isDisabled()),
    'Back over the rts: on the rts line again, To rts enabled',
  );
  await press(/^Step$/);
  await page
    .getByTestId('off-source')
    .getByRole('button', { name: /Assemble & step/ })
    .click();
  await summary.filter({ hasText: 'paused at $0810' }).waitFor();
  check(
    (await page.locator('.cm-paused-line').textContent()).includes('start:'),
    "the bar's Assemble & step starts the program paused on its first line again",
  );

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}

/**
 * T-040 acceptance: lesson 2.3's Run step, breakpoint on line 6 (`sta $0400,x`), then at most
 * three actions to stop there with X = $27. The actions are counted in `actions`.
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void }} o
 */
export async function lastPassSmoke({ browser, url, check }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    const s = globalThis.localStorage;
    if (globalThis.sessionStorage.getItem('smoke-last-pass')) return;
    globalThis.sessionStorage.setItem('smoke-last-pass', '1');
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
      JSON.stringify({ version: 1, current: '2.3', lessons: { 2.3: lesson } }),
    );
  });
  await page.goto(url + '#/lesson/2.3');
  await page.getByRole('heading', { name: 'Indexing with X' }).waitFor();
  const step = await page.locator('nav.steps [aria-current=step]').textContent();
  check(step === 'Run', `lesson 2.3 opens at its Run step (${step})`);
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
  await summary.filter({ hasText: 'running' }).waitFor();
  const reg = async (r) => (await page.locator(`[data-reg="${r}"] b`).textContent()).trim();

  // The breakpoint on line 6, sta $0400,x.
  await page.locator('.cm-lineNumbers .cm-gutterElement', { hasText: /^6$/ }).click();
  const field = page.getByLabel('Stop at breakpoints only when');
  // A typo says what is wrong and changes nothing.
  await field.fill('x = 27h');
  const err = await page.locator('#bp-when-error').textContent();
  check(/27h is not a number/.test(err), `a wrong condition is explained: "${err}"`);
  await field.fill('');

  let actions = 0;
  await field.click();
  actions++;
  await page.keyboard.type('x = $27');
  actions++;
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  actions++;
  await summary.filter({ hasText: 'breakpoint at' }).waitFor();
  const cpu = await page.evaluate(() => globalThis.__c64.call({ op: 'cpu' }));
  const line = await page.locator('.cm-paused-line').textContent();
  check(
    actions <= 3 && line.includes('sta $0400,x') && cpu.x === 0x27 && (await reg('X')) === '$27',
    `${actions} actions after the breakpoint stop on "${line.trim()}" with X = ${await reg('X')}`,
  );
  const note = await page.getByTestId('paused-note').textContent();
  check(note.startsWith('Breakpoint, X = $27.') && note.includes('$0427'), `the note: "${note}"`);
  const row = await page.evaluate(async () => [...(await globalThis.__c64.read(0x0400, 40))]);
  check(
    row.slice(0, 39).every((b) => b === 0x51) && row[39] === 0x20,
    'the first 39 cells hold balls; the 40th is what this sta writes',
  );
  // Run on: the condition does not hold again, so the program finishes.
  await page
    .getByRole('region', { name: 'C64' })
    .getByRole('button', { name: 'Run', exact: true })
    .click();
  await summary.filter({ hasText: 'running' }).waitFor();
  await page.waitForFunction(() => globalThis.__c64.lastStatus.program?.returned === true);
  check(true, 'Run from there lets the program finish');
  // Emptying the field: the breakpoint stops on the first pass again.
  await field.fill('');
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await summary.filter({ hasText: 'breakpoint at' }).waitFor();
  check(
    (await reg('X')) === '$00',
    `with the field empty it stops on the first pass (X = ${await reg('X')})`,
  );

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}

/** The paused picture and the beam (T-022), at the first breakpoint stop in lesson 2.4. */
async function pausedPicture(page, check, pictureScreenshot) {
  const note = page.getByTestId('paused-picture');
  const raster = await page.evaluate(() => globalThis.__c64.lastStatus.raster.line);
  const text = await note.textContent();
  check(
    text.includes(`Paused with the beam at line ${raster}`) && text.includes('memory as it is now'),
    `the caption says where the beam is: "${text}"`,
  );
  /** Ink masks of the 40 cells of text row 0 on the canvas (ink: not the most common colour). */
  const topRowCells = () =>
    page.evaluate(() => {
      const c = globalThis.document.querySelector('canvas.scr');
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      // The text area starts 32 pixels from the left and at raster line 51, row 36 (measured).
      const px = (x, y) => data.slice((y * c.width + x) * 4, (y * c.width + x) * 4 + 3).join();
      const counts = new Map();
      for (let y = 36; y < 236; y++)
        for (let x = 32; x < 352; x++) counts.set(px(x, y), (counts.get(px(x, y)) ?? 0) + 1);
      const bg = [...counts].sort((a, b) => b[1] - a[1])[0][0];
      const cells = [];
      for (let col = 0; col < 40; col++) {
        let mask = '';
        for (let y = 36; y < 44; y++)
          for (let x = 32 + col * 8; x < 40 + col * 8; x++) mask += px(x, y) === bg ? '.' : '#';
        cells.push(mask);
      }
      return cells;
    });
  await page.waitForTimeout(150); // let the frame reach the canvas
  const now = await topRowCells();
  check(
    new Set(now).size === 1 && now[0].includes('#'),
    'the paused picture shows the 40 balls the program stored in the top row',
  );
  if (pictureScreenshot) {
    await page.screenshot({ path: pictureScreenshot });
    console.log(`paused picture screenshot saved to ${pictureScreenshot}`);
  }
  await page.getByRole('button', { name: 'Show the beam' }).click();
  await page.getByTestId('beam-line').waitFor();
  await page.waitForTimeout(150);
  const beamCells = await topRowCells();
  // Measured: the first loop stores the balls after the beam has drawn row 0 in this frame, so
  // the C64 itself does not show them yet (the runs are deterministic).
  check(
    !beamCells.includes(now[0]),
    'the beam picture does not show them yet: row 0 was drawn before the stores',
  );
  const beamText = await note.textContent();
  check(
    beamText.includes('What the C64 has drawn so far') || beamText.includes('the last picture'),
    `"Show the beam" shows the beam and says what it means: "${beamText}"`,
  );
  const top = await page.getByTestId('beam-line').evaluate((e) => e.style.top);
  const want = `${(((raster - 15 + 0.5) / 272) * 100).toFixed(2)}`;
  check(top.startsWith(want.slice(0, 4)), `the beam marker is at raster line ${raster} (${top})`);
  await page.getByRole('button', { name: 'Show memory now' }).click();
  await page.getByTestId('beam-line').waitFor({ state: 'detached' });
}
