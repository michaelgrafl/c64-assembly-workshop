// Browser smoke test of the debugger (T-006), run by smoke-browser.mjs on the same server.
//
// Acceptance: with a breakpoint on `bne colour`, stepping the lesson 2.4 program stops on bne with
// X = 0 and Z set, and Back restores the previous state exactly.

/** Lesson 2.4 from design/mockups/2-debug-tutor.html (the off-by-one in the colour loop). */
export const COLOUR_PROGRAM = `; 2.4  Now colour the row white, counting DOWN
        * = $0810

start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop

        ldx #40           ; start at the far end
colour: lda #$01          ; white
        sta $d800,x       ; colour RAM
        dex               ; Z set at 0
        bne colour

        rts
`;

const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshot: string | null }} o
 */
export async function debuggerSmoke({ browser, url, check, screenshot }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('page error:', e.stack);
  });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Start with the 2.4 program in the editor and nothing else stored.
  await page.addInitScript((src) => {
    const s = globalThis.localStorage;
    for (const k of Object.keys(s)) s.removeItem(k);
    s.setItem(
      'workbench.project',
      JSON.stringify({ files: { 'row.asm': src }, active: 'row.asm' }),
    );
  }, COLOUR_PROGRAM);
  await page.goto(url);
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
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
    await page.getByRole('button', { name }).click();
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
  check((await reg('X')) === '$27', `first stop on bne colour, X = ${await reg('X')}`);
  const paused = await page.locator('.cm-paused-line').textContent();
  check(paused.includes('bne colour'), `the paused line is highlighted: "${paused.trim()}"`);

  // Run on to the breakpoint until X = 1 (38 more times round the loop).
  for (let i = 0; i < 45 && (await reg('X')) !== '$01'; i++) await press(/^Run$/, 'breakpoint');
  check((await reg('X')) === '$01', 'Run stops at the breakpoint every time round, down to X = 1');

  // Step: bne (taken), lda #$01, sta $d800,x, dex. Now the CPU waits on bne with X = 0.
  for (let i = 0; i < 4; i++) await press(/^Step$/);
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
  if (screenshot) {
    await page.waitForTimeout(150); // let the last frame reach the canvas
    await page.screenshot({ path: screenshot });
    console.log(`debugger screenshot saved to ${screenshot}`);
  }

  // Step once more (the branch falls through to rts), then Back.
  await press(/^Step$/);
  check((await machineCpu()).pc === 0x0826, 'Step on bne with Z set goes on to rts at $0826');
  const rtsLine = await page.locator('.cm-paused-line').textContent();
  check(rtsLine.includes('rts'), 'and rts is highlighted');

  // The trace lists the stepped instructions with the registers after each.
  await page.getByRole('tab', { name: 'Trace' }).click();
  const dexRow = page.locator('.trace .tr', { hasText: 'dex' }).last();
  await dexRow.waitFor();
  const dexText = (await dexRow.textContent()).replace(/\s+/g, ' ');
  check(
    /0823 dex 01 00 00 F7 ·· - ··· ?· ?· ?Z ?· ?2/.test(dexText) || dexText.includes('01 00 00 F7'),
    `trace row: "${dexText}"`,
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
    await page.getByRole('button', { name: /Back/ }).isDisabled(),
    'then Back is disabled: it cannot undo the Run before',
  );

  // Out of the program: Step past rts lands in ROM, and "Run to my code" is offered.
  for (let i = 0; i < 6; i++) await press(/^Step$/);
  const off = await page.getByTestId('off-source').textContent();
  // SYS returns into $E147: BASIC's SYS code sits in the KERNAL ROM chip (verified here).
  check(/Paused in the KERNAL ROM at \$E147/.test(off), `after rts: "${off.trim()}"`);
  check((await page.locator('.cm-paused-line').count()) === 0, 'and no line is highlighted');
  await page.getByRole('button', { name: /Run to my code/ }).click();
  await summary.filter({ hasText: 'running until the CPU reaches your code' }).waitFor();
  check(true, 'Run to my code runs on (BASIC waits for input, so the program never comes back)');
  await page.getByRole('button', { name: 'Pause' }).click();
  await summary.filter({ hasText: 'paused at' }).waitFor();
  check(true, 'and Pause stops it');

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.close();
}
