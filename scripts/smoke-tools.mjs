// Browser smoke test of the tool tabs in the C64 pane (T-079), run by smoke-browser.mjs on the same
// server. At 1440 and 1280 px with the default pane widths, running and paused: every tab is inside
// the pane and opens its view with one click; whichever is open, the C64 screen, the transport
// buttons and the registers stay on screen; the Memory tab's address field sits in the strip and
// only while Memory is open. Then the chosen tab survives a reload.

const LAYOUTS = [1440, 1280];
const TABS = ['Memory', 'Watch', 'Stack', 'Trace'];

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function toolsSmoke({ browser, url, check, screenshotDir }) {
  for (const width of LAYOUTS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const s = globalThis.localStorage;
      if (globalThis.sessionStorage.getItem('smoke-tools')) return;
      globalThis.sessionStorage.setItem('smoke-tools', '1');
      for (const k of Object.keys(s)) s.removeItem(k);
      const lesson = {
        step: 'make',
        done: [],
        code: {},
        predictions: {},
        exercises: {},
        notes: '',
        updated: 1,
      };
      s.setItem(
        'c64-workshop.progress',
        JSON.stringify({ version: 1, current: '2.4', lessons: { 2.4: lesson } }),
      );
    });
    await page.goto(url + '#/lesson/2.4');
    await page.getByRole('heading', { name: 'Counting down' }).waitFor();
    await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
    const where = `${width} px`;

    await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
    await tabsWork(page, check, `${where}, running`);
    await shot(page, screenshotDir, `${width}-running`);

    await page.getByRole('button', { name: 'Assemble & step' }).click();
    await page.getByTestId('paused-picture').waitFor();
    await tabsWork(page, check, `${where}, paused`);
    await shot(page, screenshotDir, `${width}-paused`);

    // The chosen tab is remembered across a reload.
    await tab(page, 'Stack').click();
    await page.reload();
    await tab(page, 'Stack').waitFor();
    check(
      (await tab(page, 'Stack').getAttribute('aria-selected')) === 'true',
      `${where}: the Stack tab is still open after a reload`,
    );
    await tab(page, 'Memory').click();
    check(
      errors.length === 0,
      `${where}: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
    );
    await page.close();
  }
}

const tab = (page, name) =>
  page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });

async function shot(page, dir, slug) {
  if (!dir) return;
  await tab(page, 'Memory').click();
  await page.getByLabel('Memory address or label').waitFor();
  await page.screenshot({ path: `${dir}/T-079-${slug}.png` });
}

const inside = (b, box) =>
  b &&
  box &&
  b.x >= box.x - 0.5 &&
  b.y >= box.y - 0.5 &&
  b.x + b.width <= box.x + box.width + 0.5 &&
  b.y + b.height <= box.y + box.height + 0.5;

async function tabsWork(page, check, what) {
  const pane = await page.getByRole('region', { name: 'C64' }).boundingBox();
  const view = { x: 0, y: 0, ...page.viewportSize() };
  const names = await page
    .getByRole('tablist', { name: 'Machine views' })
    .getByRole('tab')
    .allTextContents();
  check(
    JSON.stringify(names) === JSON.stringify(TABS),
    `${what}: the tool tabs are ${TABS.join(', ')} (${names.join(', ')})`,
  );
  const c64 = page.getByRole('region', { name: 'C64' });
  const fixed = {
    'the C64 screen': c64.getByRole('img', { name: /^C64 screen/ }),
    'the Run button': c64.getByRole('button', { name: 'Run', exact: true }),
    'the Reset button': c64.getByRole('button', { name: '↺ Reset', exact: true }),
    'the registers': c64.getByLabel('Registers', { exact: true }),
  };
  for (const name of TABS) {
    const t = tab(page, name);
    check(inside(await t.boundingBox(), pane), `${what}: the ${name} tab is inside the C64 pane`);
    await t.click();
    const panel = page.getByRole('tabpanel', { name });
    await panel.waitFor();
    const p = await panel.boundingBox();
    check(
      !!p && p.height >= 100 && inside(p, view),
      `${what}: one click on ${name} shows its view (${p ? Math.round(p.height) : 0} px high)`,
    );
    const hidden = [];
    for (const [label, loc] of Object.entries(fixed)) {
      if ((await loc.count()) !== 1 || !inside(await loc.boundingBox(), view)) hidden.push(label);
    }
    check(
      hidden.length === 0,
      `${what}: with ${name} open the screen, transport and registers are on screen` +
        (hidden.length ? ` (not: ${hidden.join(', ')})` : ''),
    );
    const addr = await page.getByLabel('Memory address or label').count();
    check(
      addr === (name === 'Memory' ? 1 : 0),
      `${what}: the memory address field is there only with Memory open (${name}: ${addr})`,
    );
  }
  await tab(page, 'Memory').click();
  const field = await page.getByLabel('Memory address or label').boundingBox();
  check(inside(field, pane), `${what}: the memory address field is inside the C64 pane`);
}
