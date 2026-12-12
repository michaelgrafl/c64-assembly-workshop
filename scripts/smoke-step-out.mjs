// Browser smoke test of the debugger's Out move (T-109), run by smoke-browser.mjs on the same
// server. Lesson 4.5's Run program: Assemble & step, Step x3 to the first `jsr plot`, Over, Step to
// the second, Step into plot and once more, then Out stops on `ldy #24` (line 10) with SP = $F6,
// and Back undoes it. Also: the transport row keeps all its buttons on one row at 1440 and 1280 px.

const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void }} o
 */
export async function stepOutSmoke({ browser, url, check }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    const s = globalThis.localStorage;
    if (globalThis.sessionStorage.getItem('smoke-step-out')) return;
    globalThis.sessionStorage.setItem('smoke-step-out', '1');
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
      JSON.stringify({ version: 1, current: '4.5', lessons: { 4.5: lesson } }),
    );
  });
  await page.goto(url + '#/lesson/4.5');
  await page.getByRole('heading', { name: 'plot and a playfield' }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  const summary = page.getByTestId('machine-summary');
  await summary.filter({ hasText: 'running' }).waitFor();
  const c64 = page.getByRole('region', { name: 'C64' });
  const cycles = () => page.evaluate(() => globalThis.__c64.lastStatus.cpu.cycles);
  const press = async (name) => {
    const before = await cycles();
    await c64.getByRole('button', { name, exact: true }).click();
    await page.waitForFunction((c) => {
      const s = globalThis.__c64.lastStatus;
      return !s.running && s.cpu.cycles !== c;
    }, before);
  };
  const pausedLine = async () => (await page.locator('.cm-paused-line').textContent()).trim();
  const reg = async (r) => (await page.locator(`[data-reg="${r}"] b`).textContent()).trim();

  /** The transport's buttons all sit on one row, inside the pane. */
  const oneRow = async (what) => {
    const boxes = await c64
      .locator('[aria-label=Transport] button')
      .evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON()));
    const pane = await c64.evaluate((e) => e.getBoundingClientRect().toJSON());
    const tops = new Set(boxes.map((b) => Math.round(b.top)));
    const inside = boxes.every((b) => b.right <= pane.right + 0.5);
    check(
      tops.size === 1 && inside && boxes.length >= 8,
      `${what}: the ${boxes.length} transport buttons are on one row inside the pane`,
    );
  };

  await page.getByRole('button', { name: 'Assemble & step' }).click();
  await summary.filter({ hasText: 'paused at $0810' }).waitFor();
  await oneRow('1440 px, paused');
  for (let i = 0; i < 3; i++) await press('Step');
  await press('Over');
  await press('Step');
  const second = await pausedLine();
  check(second.startsWith('jsr plot') && second.includes('top right'), `on line 9: "${second}"`);
  await press('Step');
  await press('Step');
  const inside = await pausedLine();
  await press('Out');
  const out = await pausedLine();
  const sp = await reg('SP');
  check(
    out.startsWith('ldy #24') && sp === '$F6',
    `Out stops after the jsr on "${out}" with SP = ${sp}`,
  );
  check(/last out: /.test(await c64.textContent()), 'the status line says "last out: …"');
  await press(/^◀ Back/);
  const back = await pausedLine();
  check(back === inside, `Back undoes Out: "${back}"`);
  const cpu = await page.evaluate(() => globalThis.__c64.call({ op: 'cpu' }));
  check(cpu.sp === 0xf3, `inside plot again, SP = $${hex(cpu.sp, 2)}`);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(200);
  await oneRow('1280 px, paused');
  check(
    errors.length === 0,
    `Out: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await page.close();
}
