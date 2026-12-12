// Browser smoke test of the tool tabs in the C64 pane (T-079), run by smoke-browser.mjs on the same
// server. At 1440 and 1280 px with the default pane widths, running and paused: every tab is inside
// the pane and opens its view with one click; whichever is open, the C64 screen, the transport
// buttons and the registers stay on screen; the Memory tab's address field sits in the strip and
// only while Memory is open. Then the chosen tab survives a reload.
//
// T-095: the open tool is at least MIN_TOOL_HEIGHT px high, running and paused; the screen is
// 392 x 272 CSS px by default (one CSS pixel per C64 pixel); the splitter above the tools makes it
// larger, keeps its aspect ratio, stops at the pane's width, and its size survives a reload;
// double-click restores the default; the paused note shows all of itself on one click.

const LAYOUTS = [1440, 1280];
const TABS = ['Memory', 'Watch', 'Stack', 'Trace', 'Raster', 'Sprites', 'Characters', 'SID'];
/** The height T-095 guarantees the open tool at 1440 x 900 and 1280 x 900 (measured: 330). */
const MIN_TOOL_HEIGHT = 280;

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
    await pausedNote(page, check, `${where}, paused`);
    await shot(page, screenshotDir, `${width}-paused`);
    if (width === LAYOUTS[0]) await screenSplitter(page, check, `${where}, paused`);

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
  await page.screenshot({ path: `${dir}/T-095-${slug}.png` });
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
      !!p && p.height >= MIN_TOOL_HEIGHT && inside(p, view),
      `${what}: one click on ${name} shows its view, at least ${MIN_TOOL_HEIGHT} px high ` +
        `(${p ? Math.round(p.height) : 0} px)`,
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
  const scr = await fixed['the C64 screen'].boundingBox();
  check(
    !!scr && Math.round(scr.width) === 392 && Math.round(scr.height) === 272,
    `${what}: the screen is 392 x 272 by default, one CSS pixel per C64 pixel ` +
      `(${scr ? `${Math.round(scr.width)} x ${Math.round(scr.height)}` : 'none'})`,
  );
  const set = page.getByRole('region', { name: 'C64' });
  const speed = await set.getByRole('button', { name: /^\d+%$/ }).boundingBox();
  const keys = await set.getByLabel('Keys').boundingBox();
  check(
    inside(speed, pane) && inside(keys, pane) && inside(keys, view),
    `${what}: Speed and Keys are in the C64 pane, on screen`,
  );
}

/** The paused note is one line; one click shows all of it, another folds it again. */
async function pausedNote(page, check, what) {
  const note = page.getByTestId('paused-picture').locator('.notetext');
  const before = await note.boundingBox();
  await note.click();
  const open = await note.boundingBox();
  check(
    (await note.getAttribute('aria-expanded')) === 'true' && open.height > before.height + 10,
    `${what}: one click on the paused note shows all of it (${Math.round(before.height)} -> ` +
      `${Math.round(open.height)} px)`,
  );
  await note.click();
  check(
    Math.round((await note.boundingBox()).height) === Math.round(before.height),
    `${what}: another click folds it to one line`,
  );
}

/** The splitter between the screen and the tools (T-095). */
async function screenSplitter(page, check, what) {
  const c64 = page.getByRole('region', { name: 'C64' });
  const screen = c64.getByRole('img', { name: /^C64 screen/ });
  const split = page.getByRole('separator', { name: 'Resize C64 screen' });
  const panel = () => page.getByRole('tabpanel').boundingBox();
  const size = async () => {
    const b = await screen.boundingBox();
    return { w: Math.round(b.width), h: Math.round(b.height), ratio: b.width / b.height };
  };
  // The splitter is a line of no height with a grab area around it: use the mouse.
  const dblclick = async () => {
    const b = await split.boundingBox();
    await page.mouse.dblclick(b.x + b.width / 2, b.y);
  };
  const drag = async (dy) => {
    const b = await split.boundingBox();
    const x = b.x + b.width / 2;
    await page.mouse.move(x, b.y);
    await page.mouse.down();
    await page.mouse.move(x, b.y + dy / 2);
    await page.mouse.move(x, b.y + dy);
    await page.mouse.up();
  };
  const tool0 = (await panel()).height;
  await drag(30);
  const big = await size();
  const tool1 = (await panel()).height;
  check(
    big.w > 392 && Math.abs(big.ratio - 392 / 272) < 0.01 && tool1 < tool0,
    `${what}: dragging the splitter down makes the screen larger, same aspect ratio ` +
      `(${big.w} x ${big.h}; tool ${Math.round(tool0)} -> ${Math.round(tool1)} px)`,
  );
  await drag(300);
  const pane = await c64.boundingBox();
  const most = await size();
  check(
    most.w <= Math.round(pane.width) - 36 && Math.abs(most.ratio - 392 / 272) < 0.01,
    `${what}: the screen stops at the pane's width (${most.w} x ${most.h})`,
  );
  await page.reload();
  await screen.waitFor();
  const after = await size();
  check(after.w === most.w, `${what}: the screen size survives a reload (${after.w} px wide)`);
  await dblclick();
  const reset = await size();
  check(
    reset.w === 392 && reset.h === 272,
    `${what}: double-click on the splitter restores 392 x 272`,
  );
  await split.focus();
  await page.keyboard.press('ArrowUp');
  check(
    (await size()).w === 392,
    `${what}: the screen gets no smaller than one CSS pixel per C64 pixel`,
  );
  await page.keyboard.press('ArrowDown');
  const key = await size();
  check(key.w > 392, `${what}: ArrowDown on the splitter makes the screen larger (${key.w})`);
  await dblclick();
}
