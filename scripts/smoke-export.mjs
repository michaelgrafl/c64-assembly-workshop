// Browser smoke test of "Export .prg" in the top bar (T-072), run by smoke-browser.mjs on the same
// server. On lesson 2.3 at 1440 and 1280 px: the control is in the top bar, fully visible, and does
// not overlap its neighbours; a click downloads `indexing-with-x.prg` whose bytes start with the
// load address $0801 and the BASIC line `10 SYS 2064`. With a source that does not assemble the
// control is disabled and says why, and a click downloads nothing.

const LAYOUTS = [1440, 1280];
/** $0801, then the stub `10 SYS 2064`: next line $080B (a 10-byte line from $0801), line 10, SYS token, "2064", 0, then 0 0. */
const STUB = [0x01, 0x08, 0x0b, 0x08, 0x0a, 0x00, 0x9e, 0x32, 0x30, 0x36, 0x34, 0x00, 0x00, 0x00];

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void }} o
 */
export async function exportSmoke({ browser, url, check }) {
  for (const width of LAYOUTS) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      if (globalThis.sessionStorage.getItem('smoke-export')) return;
      globalThis.sessionStorage.setItem('smoke-export', '1');
      globalThis.localStorage.clear();
    });
    await page.goto(url + '#/lesson/2.3');
    const where = `${width} px`;
    const button = page.locator('header.top').getByRole('button', { name: /^Export / });
    await button.waitFor();
    check(
      (await button.textContent()) === 'Export indexing-with-x.prg',
      `${where}: the top bar offers "Export indexing-with-x.prg"`,
    );
    check(
      await fitsTopBar(page, button),
      `${where}: the Export control is whole and overlaps nothing`,
    );

    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    const bytes = [...(await streamBytes(await download.createReadStream()))];
    check(
      download.suggestedFilename() === 'indexing-with-x.prg',
      `${where}: the file name is indexing-with-x.prg`,
    );
    check(
      JSON.stringify(bytes.slice(0, STUB.length)) === JSON.stringify(STUB),
      `${where}: the file starts with load address $0801 and 10 SYS 2064 (${hex(bytes.slice(0, STUB.length))})`,
    );
    // lesson 2.3's Run starter, `ldx #$00` at $0810 (file offset 2 + $0F).
    check(
      bytes[0x11] === 0xa2 && bytes[0x12] === 0x00,
      `${where}: the program follows at $0810 (${hex(bytes.slice(0x11, 0x13))})`,
    );

    // Break the source: the control turns disabled and says why.
    await page.locator('.cm-content').focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n        lda #\n');
    await page.waitForFunction(
      () =>
        globalThis.document.querySelector('.top .export-prg')?.getAttribute('aria-disabled') ===
        'true',
      null,
      { timeout: 5000 },
    );
    const reason = await button.getAttribute('title');
    check(
      reason === 'The program does not assemble (an error). Fix it to export.',
      `${where}: disabled with a reason while the source does not assemble (${reason})`,
    );
    let downloaded = false;
    page.on('download', () => (downloaded = true));
    await button.click({ force: true }); // Playwright waits for aria-disabled controls otherwise
    await page.waitForTimeout(300);
    check(!downloaded, `${where}: a click while disabled downloads nothing`);
    check(
      errors.length === 0,
      `${where}: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
    );
    await page.close();
  }
}

const hex = (b) => b.map((x) => x.toString(16).padStart(2, '0')).join(' ');

async function streamBytes(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks);
}

/** The control is inside the viewport and the top bar, and no other top-bar item overlaps it. */
async function fitsTopBar(page, button) {
  return page.evaluate(
    (el) => {
      const r = el.getBoundingClientRect();
      const bar = el.closest('header').getBoundingClientRect();
      if (r.left < bar.left || r.right > bar.right || r.top < bar.top || r.bottom > bar.bottom)
        return false;
      if (r.right > globalThis.innerWidth || r.width < 40) return false;
      for (const other of el.closest('header').children) {
        if (other.contains(el) || other.id === 'top-actions') continue;
        const o = other.getBoundingClientRect();
        if (o.width === 0) continue;
        if (o.left < r.right && r.left < o.right && o.top < r.bottom && r.top < o.bottom)
          return false;
      }
      return el.scrollWidth <= el.clientWidth + 1;
    },
    await button.elementHandle(),
  );
}
