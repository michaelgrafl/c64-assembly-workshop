// Browser smoke test of the raster view and frame budget (T-076), run by smoke-browser.mjs on the
// same server. Both programs are typed into lesson 2.4's Make exercise (seeded progress), so they
// run behind the lesson's BASIC stub, as a learner's would.
//
// - A frame loop that waits for line 250 and then runs 504 cycles of work: the budget says so
//   (the wait is idle), the map and the budget update while it runs, and the recording stops
//   when the tab closes.
// - A raster interrupt at line 100 that sets the background red, and one at 200 that sets it blue
//   again: the view lists both writes to $D021 at their lines.
// - The cost: 200 frames run flat out in the worker with the tab closed and open.

/** Waits for line 250, then a delay loop of 504 cycles and a character that counts frames. */
const FRAME_LOOP = `; T-076 smoke: a frame loop that waits for the raster
        * = $0810

frame:  lda $d012       ; wait for line 250
        cmp #$fa
        bne frame
work:   ldx #100
loop:   dex
        bne loop
        inc $0400       ; counts frames
        jmp frame
`;
/** Cycles of `work` per frame: ldx 2 + dex 200 + bne 99 x 3 + 2 + inc 6 + jmp 3. */
const WORK = 2 + 200 + 297 + 2 + 6 + 3;

/** A split screen: red background from line 100, blue again from line 200. */
const SPLIT = `; T-076 smoke: a raster interrupt changes the background colour
        * = $0810

start:  sei
        lda #$7f
        sta $dc0d       ; CIA timer interrupt off
        lda $dc0d
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #100
        sta $d012
        lda $d011
        and #$7f        ; bit 8 of the line
        sta $d011
        lda #$01
        sta $d01a       ; raster interrupt on
        cli
        rts

irq:    lda $d012
        cmp #200
        bcs bottom
        lda #2          ; red from line 100
        sta $d021
        lda #200
        sta $d012
        jmp done
bottom: lda #6          ; blue from line 200
        sta $d021
        lda #100
        sta $d012
done:   lda #$01
        sta $d019       ; acknowledge
        jmp $ea81
`;

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function rasterSmoke({ browser, url, check, screenshotDir = null }) {
  await frameLoop({ browser, url, check, screenshotDir });
  await split({ browser, url, check, screenshotDir });
}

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
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  const tab = (name) =>
    page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
  const budget = page.getByTestId('frame-budget');
  return { page, errors, tab, budget };
}

/** The frame the view shows (its data-frame attribute). */
const shownFrame = (page) =>
  page.locator('.raster').evaluate((e) => Number(e.getAttribute('data-frame') || 0));

/** ms for 200 frames run flat out in the worker. */
const flatOut = (page) =>
  page.evaluate(async () => {
    const c = globalThis.__c64;
    const times = [];
    for (let i = 0; i < 3; i++) times.push((await c.call({ op: 'runFrames', n: 200 })).ms);
    await c.call({ op: 'run' });
    return Math.min(...times);
  });

async function frameLoop({ browser, url, check, screenshotDir }) {
  const { page, errors, tab, budget } = await open(browser, url, FRAME_LOOP, 'smoke-raster-1');
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.waitForTimeout(300);
  const closedMs = await flatOut(page);
  const off = await page.evaluate(() => globalThis.__c64.lastStatus.frameSerial);
  check(off === null, `the tab closed: no frame recording (frameSerial ${off})`);

  await tab('Raster').click();
  await budget.filter({ hasText: 'your code uses' }).waitFor();
  const text = (await budget.textContent()).trim();
  check(
    text.includes(`your code uses ${WORK} of 19\u202f656 cycles`),
    `frame loop with a raster wait: "${text}"`,
  );
  const legend = (await page.locator('.raster .rlegend').textContent()).trim();
  check(
    new RegExp(`work ${WORK}`).test(legend) &&
      /waiting \d/.test(legend) &&
      /bad lines \d/.test(legend),
    `the legend splits it: "${legend.replace(/\s+/g, ' ')}"`,
  );
  const list = (await page.getByTestId('raster-events').textContent()).replace(/\s+/g, ' ');
  check(/your code ran on lines 250–25\d/.test(list), `where: "${list.slice(0, 80)}"`);
  check(/work 1×/.test(list), `the loop ran once in the frame: "${list.slice(0, 160)}"`);
  // The map: drawn, and it changes with every frame while the C64 runs.
  const f1 = await shownFrame(page);
  await page.waitForTimeout(600);
  const f2 = await shownFrame(page);
  check(f2 > f1, `the view updates while the program runs (frame ${f1} → ${f2})`);
  const painted = await page.locator('.raster canvas').evaluate((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) lit++;
    return { w: c.width, h: c.height, lit };
  });
  check(painted.lit > 0 && painted.h >= 200, `the frame map is drawn: ${JSON.stringify(painted)}`);
  const openMs = await flatOut(page);
  console.log(`     200 frames flat out: ${closedMs} ms with the tab closed, ${openMs} ms open`);
  check(openMs < closedMs * 1.5, `recording costs little: ${closedMs} ms → ${openMs} ms`);
  if (screenshotDir) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${screenshotDir}/T-076-raster-frame-loop.png` });
  }
  // Without the wait the loop runs many times a frame and the budget is full.
  await page.evaluate(() => globalThis.__c64.call({ op: 'pause' }));
  await tab('Memory').click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => globalThis.__c64.lastStatus.frameSerial);
  check(after === null, `closing the tab stops the recording (frameSerial ${after})`);
  check(
    errors.length === 0,
    `raster: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await page.close();
}

async function split({ browser, url, check, screenshotDir }) {
  const { page, errors, tab, budget } = await open(browser, url, SPLIT, 'smoke-raster-2');
  await tab('Raster').click();
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await budget.filter({ hasText: 'your code uses' }).waitFor();
  await page.waitForTimeout(500);
  const list = (await page.getByTestId('raster-events').textContent()).replace(/\s+/g, ' ');
  check(
    /line 100 \$D021 ← \$02/.test(list) && /line 200 \$D021 ← \$06/.test(list),
    `the background changes at lines 100 and 200: "${list.slice(0, 200)}"`,
  );
  check(/raster interrupt → \$FF48/.test(list), 'the interrupts are listed');
  const marks = await page.locator('.raster .rmark.irq').count();
  check(marks === 2, `two interrupt marks on the map (${marks})`);
  const irqLines = await page.locator('.raster .irqline').count();
  check(irqLines === 2, `both interrupt lines are drawn (${irqLines})`);
  if (screenshotDir) {
    await page.screenshot({ path: `${screenshotDir}/T-076-raster-interrupt.png` });
  }
  // T-124: paused, the map is this frame up to the beam over the frame before, and follows Step.
  const upTo = () =>
    page.locator('.raster').evaluate((el) => Number(el.getAttribute('data-upto') || -1));
  check((await upTo()) === -1, 'running: the map is the last whole frame');
  await page.getByRole('region', { name: 'C64' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByTestId('raster-paused').waitFor();
  const first = await upTo();
  const beam = await page.evaluate(() => globalThis.__c64.lastStatus.raster);
  check(
    Math.floor(first / 63) === beam.line,
    `paused: the map ends at the beam (cycle ${first} of the frame, the beam on line ${beam.line})`,
  );
  const cpuBefore = await page.evaluate(() => globalThis.__c64.lastStatus.cpu.cycles);
  await page
    .getByRole('region', { name: 'C64' })
    .getByRole('button', { name: 'Step', exact: true })
    .click();
  await page.waitForFunction((c) => globalThis.__c64.lastStatus.cpu.cycles !== c, cpuBefore);
  const moved = await page.evaluate(() => globalThis.__c64.lastStatus.cpu.cycles - 0);
  await page.waitForFunction(
    (was) => Number(globalThis.document.querySelector('.raster').getAttribute('data-upto')) !== was,
    first,
  );
  const second = await upTo();
  const stepped = (second - first + 19656) % 19656;
  check(
    stepped === moved - cpuBefore,
    `after Step the map has grown by the instruction's cycles (${stepped}, the CPU ran ${moved - cpuBefore})`,
  );
  if (screenshotDir) {
    await page.screenshot({ path: `${screenshotDir}/T-124-raster-paused.png` });
  }
  check(
    errors.length === 0,
    `raster split: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await page.close();
}
