// Browser smoke test of the Reference tab (T-078), run by smoke-browser.mjs on the same server.
// Lesson 2.3 on screen, 0.2 worked in: search for adc and see its modes; adc is dimmed and names
// lesson 3.1, lda is not; an address search finds $D020; every instruction opened at once fits the
// 1440 px pane without horizontal scrolling; `sta` clicked in the lesson text opens its entry.
// With screenshotDir, writes T-078-reference.png (1440 x 900).

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function referenceSmoke({ browser, url, check, screenshotDir = null }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    const s = globalThis.localStorage;
    if (globalThis.sessionStorage.getItem('smoke-reference')) return;
    globalThis.sessionStorage.setItem('smoke-reference', '1');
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
      JSON.stringify({
        version: 1,
        current: '2.3',
        lessons: { 0.2: lesson('recall'), 2.3: lesson('learn') },
      }),
    );
  });
  await page.goto(url + '#/lesson/2.3');
  await page.getByRole('heading', { name: 'Indexing with X' }).waitFor();
  const course = page.getByRole('region', { name: 'Course' });
  const body = course.locator('.body');
  const tab = course.getByRole('tab', { name: 'Reference' });
  await tab.click();
  const box = course.getByRole('searchbox', { name: 'Search the reference' });
  await box.fill('adc');
  const adc = course.locator('li[data-ref="adc"]');
  await adc.locator('table').waitFor();
  const syntax = await adc.locator('td.mono:nth-child(2)').allTextContents();
  check(
    syntax.join('|') ===
      'adc #$0f|adc $fb|adc $fb,x|adc $c000|adc $0400,x|adc $0400,y|adc ($fb,x)|adc ($fb),y',
    `Reference: searching adc shows its 8 modes (${syntax.join(', ')})`,
  );
  const adcText = await adc.textContent();
  check(
    /Flags: N V Z C from the result/.test(adcText) &&
      /\+1 cycle when adding the index/.test(adcText),
    'Reference: adc shows its flags and the page-crossing cycle',
  );
  check(
    (await adc.getAttribute('class')).includes('notyet') &&
      (await adc.getByRole('link', { name: 'Comes in lesson 3.1, Adding with carry' }).count()) > 0,
    'Reference: adc is dimmed and names lesson 3.1',
  );
  const opacity = await adc
    .locator('.refname')
    .evaluate((e) => globalThis.getComputedStyle(e).opacity);
  check(opacity === '0.5', `Reference: a dimmed name is drawn at half opacity (${opacity})`);

  await box.fill('$d020');
  const first = course.locator('li.refitem').first();
  check(
    (await first.getAttribute('data-ref')) === '$d020',
    'Reference: searching $d020 finds the border colour first',
  );

  // Every instruction open at once: still no horizontal scrolling in the course pane.
  await box.fill('');
  const rows = course.locator('ul[aria-label=Instructions] button.refhead');
  const n = await rows.count();
  for (let i = 0; i < n; i++) await rows.nth(i).click();
  const open = await course.locator('.refdetail').count();
  const sizes = await body.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
  const paneWidth = await course.evaluate((e) => Math.round(e.getBoundingClientRect().width));
  check(
    n === 56 && open === 56 && sizes.scroll <= sizes.client,
    `Reference: all ${open} of ${n} instructions open fit the ${paneWidth} px pane ` +
      `(scrollWidth ${sizes.scroll}, clientWidth ${sizes.client})`,
  );
  const wide = await course
    .locator('.refmodes')
    .evaluateAll(
      (ts) =>
        ts.filter(
          (t) =>
            t.scrollWidth > t.clientWidth + 1 ||
            t.getBoundingClientRect().right > t.closest('.body').getBoundingClientRect().right,
        ).length,
    );
  check(wide === 0, `Reference: no modes table overflows (${wide} do)`);
  for (let i = 0; i < n; i++) await rows.nth(i).click(); // close them again

  // An instruction name in the lesson text opens its entry.
  await course.getByRole('tab', { name: 'Lesson' }).click();
  const sta = course.locator('.md code[data-ref="sta"]').first();
  await sta.click();
  const staItem = course.locator('li[data-ref="sta"]');
  check(
    (await tab.getAttribute('aria-selected')) === 'true' &&
      (await staItem.locator('button.refhead').getAttribute('aria-expanded')) === 'true' &&
      (await box.inputValue()) === 'sta',
    'Reference: clicking `sta $0400,x` in the lesson text opens its entry',
  );

  if (screenshotDir) {
    await box.fill('adc');
    await adc.locator('table').waitFor();
    await page.screenshot({ path: `${screenshotDir}/T-078-reference.png` });
  }
  check(
    errors.length === 0,
    `Reference: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
  );
  await page.close();
}
