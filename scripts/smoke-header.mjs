// Browser smoke test of the editor pane's header (T-024): no header control is clipped by the pane,
// paused or not, at 1440 px with the default pane widths, at 1280 px, and at the narrowest editor
// the splitters allow. Run by smoke-browser.mjs on the same server.
//
// "Clipped" means a control's bounding box reaches outside the editor pane's, or outside the header
// itself (the header hides its overflow), or is covered by another control. The states: running,
// paused (Assemble & step), paused with the longest pill the machine shows ("CPU jammed at $xxxx
// (reset to recover)"), and an assembly error while paused. The header is as high paused as running,
// so the code does not jump when the pill comes and goes while stepping.

/** Viewports and stored pane widths; a huge course pane is clamped to the narrowest editor. */
const LAYOUTS = [
  { name: '1440 px, default widths', width: 1440, widths: null },
  { name: '1280 px, default widths', width: 1280, widths: null },
  { name: '1440 px, narrowest editor', width: 1440, widths: { course: 5000, machine: 496 } },
];

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function headerSmoke({ browser, url, check, screenshotDir }) {
  for (const layout of LAYOUTS) {
    const page = await browser.newPage({ viewport: { width: layout.width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((widths) => {
      const s = globalThis.localStorage;
      if (globalThis.sessionStorage.getItem('smoke-header')) return;
      globalThis.sessionStorage.setItem('smoke-header', '1');
      for (const k of Object.keys(s)) s.removeItem(k);
      if (widths) s.setItem('workbench.paneWidths', JSON.stringify(widths));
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
    }, layout.widths);
    await page.goto(url + '#/lesson/2.4');
    await page.getByRole('heading', { name: 'Counting down' }).waitFor();
    await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
    const editor = page.getByRole('region', { name: 'Editor' });
    const width = Math.round((await editor.boundingBox()).width);
    const where = `${layout.name} (editor ${width} px)`;
    const shot = async (state) => {
      if (!screenshotDir) return;
      const slug = `${layout.width}-${layout.widths ? 'narrow' : 'default'}-${state}`;
      await page.screenshot({ path: `${screenshotDir}/T-024-${slug}.png` });
    };

    const head = page.locator('.edhead');
    const headHeight = async () => Math.round((await head.boundingBox()).height);
    await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
    await headerFits(page, check, `${where}, running`);
    const running = await headHeight();
    // A narrow pane hides part of the label from sight, not from the button's name.
    const reset = await page
      .getByRole('button', { name: '⟲ Reset to starter', exact: true })
      .count();
    check(reset === 1, `${where}: the Reset to starter button keeps its name`);
    await shot('running');

    await page.getByRole('button', { name: 'Assemble & step' }).click();
    await page.getByTestId('paused-pill').waitFor();
    await headerFits(page, check, `${where}, paused`);
    // The pill comes and goes while stepping: the code under the header must not jump.
    const paused = await headHeight();
    check(
      paused === running,
      `${where}: the header is as high paused as running (${paused}, ${running} px)`,
    );
    await notesFit(page, check, `${where}, paused`);
    await shot('paused');

    // An assembly error while paused: the debugger bar under the header says the code changed.
    await page.locator('.cm-content').focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n  lda #$1000\n');
    await page.locator('.diag.err').first().waitFor();
    await headerFits(page, check, `${where}, assembly error`);

    // The longest pill: the machine's summary while jammed. Faked in the pill's text, as a real jam
    // needs a program of its own; the layout only sees the text.
    await page
      .getByTestId('paused-pill')
      .evaluate((el) => (el.textContent = '❚❚ CPU jammed at $0824 (reset to recover)'));
    await headerFits(page, check, `${where}, paused with the longest pill`);
    await shot('paused-long');

    check(errors.length === 0, `${where}: no page errors${errors.length ? ': ' + errors : ''}`);
    await page.close();
  }
}

/** Every control in the editor header lies inside the pane and the header, overlapping none. */
export async function headerFits(page, check, what) {
  const r = await page.evaluate(() => {
    const pane = globalThis.document.querySelector('section.pane[aria-label="Editor"]');
    const head = pane.querySelector('.edhead');
    const box = (el) => el.getBoundingClientRect();
    const p = box(pane);
    const h = box(head);
    const controls = [...head.querySelectorAll('button, .pill, input')].map((el) => ({
      name: (el.getAttribute('aria-label') || el.textContent).trim(),
      b: box(el),
    }));
    const inside = (b, o) =>
      b.left >= o.left - 0.5 &&
      b.right <= o.right + 0.5 &&
      b.top >= o.top - 0.5 &&
      b.bottom <= o.bottom + 0.5;
    const overlap = (a, b) =>
      a.left < b.right - 0.5 &&
      b.left < a.right - 0.5 &&
      a.top < b.bottom - 0.5 &&
      b.top < a.bottom - 0.5;
    const bad = [];
    for (const c of controls) {
      if (c.b.width === 0) bad.push(`${c.name} has no width`);
      else if (!inside(c.b, p) || !inside(c.b, h)) bad.push(`${c.name} is clipped`);
    }
    // Overlaps between the header's own controls (a tab and its close button are nested siblings).
    for (let i = 0; i < controls.length; i++)
      for (let j = i + 1; j < controls.length; j++)
        if (overlap(controls[i].b, controls[j].b))
          bad.push(`${controls[i].name} overlaps ${controls[j].name}`);
    // Clickable: the centre of each button hits the button.
    for (const el of head.querySelectorAll('button')) {
      const b = box(el);
      const hit = globalThis.document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!el.contains(hit)) bad.push(`${el.textContent.trim()} is covered`);
    }
    return { bad, names: controls.map((c) => c.name) };
  });
  check(
    r.bad.length === 0,
    `${what}: header controls fit (${r.names.join(' | ')})${r.bad.length ? ': ' + r.bad.join('; ') : ''}`,
  );
}

/** The paused note under the current line fits the editor's visible width. */
async function notesFit(page, check, what) {
  const r = await page.evaluate(() => {
    const scroller = globalThis.document.querySelector(
      'section.pane[aria-label="Editor"] .cm-scroller',
    );
    const note = scroller?.querySelector('[data-testid="paused-note"]');
    if (!note) return { found: false };
    const s = scroller.getBoundingClientRect();
    const n = note.getBoundingClientRect();
    return {
      found: true,
      ok: n.left >= s.left - 0.5 && n.right <= s.right + 0.5,
      w: n.width,
      sw: s.width,
    };
  });
  check(
    r.found && r.ok,
    `${what}: the paused note fits the editor's width${r.found ? ` (${Math.round(r.w)} of ${Math.round(r.sw)} px)` : ' (no note found)'}`,
  );
}
