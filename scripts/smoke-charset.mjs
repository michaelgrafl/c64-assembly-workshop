// Browser smoke test of the character-set editor (T-075), run by smoke-browser.mjs on the same
// server. At 1440 and 1280 x 900: each view of the Characters tab (picking a screen code, Draw in
// hires and multicolour, Bytes, In the C64) fits the open tool without scrolling. At 1440: the live
// view shows the character ROM's set at $1000 while BASIC runs; pick screen code $40, draw a brick,
// insert its bytes at the editor's cursor into a program that switches the VIC-II to a set at
// $3000 ($D018 = $1C) and shows the character, Assemble & run, and check that the live view
// follows: characters at $3000, and screen code $40 is the drawn brick. The set survives a reload
// (it is saved with progress).
//
// `screenshotDir` saves docs/progress/T-075-{add,draw,multicolour,live-rom,live}.png.

const LAYOUTS = [1440, 1280];

/** The program around the inserted characters: the set at $3000, screen code $40 in row 10. */
const PROGRAM = `        * = $0810
        lda #%00011100  ; screen $0400, characters $3000
        sta $d018
        ldx #0
show:   lda #$40        ; screen code $40, the brick
        sta $0400 + 10 * 40,x
        lda #8          ; orange
        sta $d800 + 10 * 40,x
        inx
        cpx #12
        bne show
        rts

        * = $3000 + $40 * 8
`;

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function charsetSmoke({ browser, url, check, screenshotDir }) {
  for (const width of LAYOUTS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      if (globalThis.sessionStorage.getItem('smoke-charset')) return;
      globalThis.sessionStorage.setItem('smoke-charset', '1');
      globalThis.localStorage.clear();
      const lesson = {
        step: 'make',
        done: [],
        code: {},
        predictions: {},
        exercises: {},
        notes: '',
        updated: 1,
      };
      globalThis.localStorage.setItem(
        'c64-workshop.progress',
        JSON.stringify({ version: 1, current: '2.4', lessons: { 2.4: lesson } }),
      );
    });
    await page.goto(url + '#/lesson/2.4');
    await page.getByRole('heading', { name: 'Counting down' }).waitFor();
    await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
    const where = `${width} px`;
    await tab(page, 'Characters').click();
    await page.getByRole('tabpanel', { name: 'Characters' }).waitFor();
    const first = width === LAYOUTS[0];

    if (first) {
      // Before any program: BASIC's screen uses the ROM's upper case set at $1000.
      await view(page, 'In the C64').click();
      const where0 = page.getByTestId('charset-where');
      await where0.waitFor({ timeout: 20000 });
      const text = await where0.textContent();
      check(
        text === 'Characters at $1000 (character ROM)',
        `${where}: the live view shows the character ROM at $1000 after start-up (${text})`,
      );
      await page.getByTestId('charset-live-table').waitFor();
      if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-075-live-rom.png` });
      await view(page, 'Draw').click();
    }

    // An empty set starts by picking a screen code, shown with its ROM shapes.
    const add = page.getByTestId('char-add');
    await add.waitFor({ timeout: 20000 });
    await fits(page, check, `${where}, picking a screen code`, [
      add,
      page.getByRole('button', { name: 'ROM set 2' }),
      page.getByRole('button', { name: '$80–$FF' }),
    ]);
    if (first && screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-075-add.png` });
    await add.getByRole('button', { name: 'Screen code $40', exact: true }).click();
    await page.getByTestId('char-grid').waitFor();
    await fits(page, check, `${where}, Draw`, [
      page.getByTestId('char-grid'),
      page.getByRole('button', { name: 'Shift down' }),
      page.getByRole('button', { name: 'Add a character' }),
      page.getByRole('button', { name: 'Undo' }),
      page.getByRole('button', { name: 'Insert at cursor' }),
      page.getByRole('combobox', { name: 'Preview colour of $D021' }),
    ]);
    await page.getByRole('button', { name: 'Multicolour', exact: true }).click();
    await fits(page, check, `${where}, Draw in multicolour`, [
      page.getByTestId('char-grid'),
      page.getByRole('button', { name: 'Insert at cursor' }),
      page.getByRole('combobox', { name: 'Preview colour of colour RAM' }),
    ]);
    if (first) {
      const pens = await page
        .getByRole('group', { name: /Pixel colour/ })
        .locator('label')
        .allTextContents();
      check(
        JSON.stringify(pens) ===
          JSON.stringify([
            '01 $D022 background 1',
            '10 $D023 background 2',
            '11 colour RAM (bits 0-2)',
            '00 $D021 background',
          ]),
        `${where}: the multicolour pens are named as the VIC-II has them (${pens.join(' | ')})`,
      );
      if (screenshotDir) {
        await page.getByRole('button', { name: 'Clear' }).click();
        for (const [pen, rows] of [
          [/\$D022/, [0, 1, 2]],
          [/\$D023/, [3, 4]],
          [/colour RAM/, [5, 6, 7]],
        ]) {
          await page.getByRole('radio', { name: pen }).check();
          for (const y of rows)
            for (let x = 0; x < 4; x++) if ((x + y) % 4) await cell(page, x, y).click();
        }
        await page.screenshot({ path: `${screenshotDir}/T-075-multicolour.png` });
      }
    }
    await page.getByRole('button', { name: 'Hires', exact: true }).click();
    await view(page, 'Bytes').click();
    await fits(page, check, `${where}, Bytes`, [
      page.getByRole('textbox', { name: /bytes as 64tass source/ }),
      page.getByRole('button', { name: 'Insert at cursor' }),
    ]);
    await view(page, 'In the C64').click();
    await page.getByTestId('charset-live-table').waitFor({ timeout: 20000 });
    await fits(page, check, `${where}, In the C64`, [
      page.getByTestId('charset-live-table'),
      page.getByRole('button', { name: 'Edit a copy' }),
    ]);
    await view(page, 'Draw').click();

    if (first) await brick(page, check, where, screenshotDir);
    check(
      errors.length === 0,
      `${where}: character-set editor, no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
    );
    await page.close();
  }
}

const tab = (page, name) =>
  page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
const view = (page, name) =>
  page.getByRole('group', { name: 'Character set editor view' }).getByRole('button', { name });
const cell = (page, x, y) =>
  page.locator(`[data-testid="char-grid"] [data-x="${x}"][data-y="${y}"]`);

const inside = (b, box) =>
  b &&
  box &&
  b.x >= box.x - 0.5 &&
  b.y >= box.y - 0.5 &&
  b.x + b.width <= box.x + box.width + 0.5 &&
  b.y + b.height <= box.y + box.height + 0.5;

/** The height T-095 guarantees the open tool. */
const MIN_TOOL_HEIGHT = 280;

/**
 * Each control is inside the open tool, with nothing to scroll, as the tool is now and with the
 * tool squeezed to the height T-095 guarantees.
 */
async function fits(page, check, what, locators) {
  const panelLoc = page.getByRole('tabpanel', { name: 'Characters' });
  for (const squeeze of [false, true]) {
    if (squeeze) {
      await panelLoc.evaluate((el, h) => {
        el.style.flex = 'none';
        el.style.height = `${h}px`;
      }, MIN_TOOL_HEIGHT);
    }
    const panel = await panelLoc.boundingBox();
    const out = [];
    for (const l of locators) if (!inside(await l.boundingBox(), panel)) out.push(String(l));
    const scrolls = await page
      .locator('.charset')
      .evaluate(
        (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
      );
    check(
      out.length === 0 && !scrolls,
      `${what}: the character-set editor fits the open tool (${Math.round(panel?.width ?? 0)} x ` +
        `${Math.round(panel?.height ?? 0)} px)` +
        (out.length ? `; outside: ${out.join(', ')}` : '') +
        (scrolls ? '; it scrolls' : ''),
    );
  }
  await panelLoc.evaluate((el) => {
    el.style.flex = '';
    el.style.height = '';
  });
}

/** A brick with a notch, so left and right, top and bottom differ. */
const BRICK = [
  '########',
  '#......#',
  '#.####.#',
  '#.#..#.#',
  '#.####..',
  '#......#',
  '########',
  '.......#',
];

/** The picture of the character as CharPicture draws it: path per colour, from the rows. */
function brickPath(rows) {
  let d = '';
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) if (rows[y][x] === '#') d += `M${x} ${y}h1v1h-1z`;
  return d;
}

async function brick(page, check, where, screenshotDir) {
  await page.getByRole('button', { name: 'Clear' }).click();
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) if (BRICK[y][x] === '#') await cell(page, x, y).click();
  await page.getByRole('textbox', { name: /Name of the character set/ }).fill('bricks');
  const drawn = await page.locator('[data-testid="char-grid"] [data-v="1"]').count();
  const want = BRICK.join('').split('#').length - 1;
  check(drawn === want, `${where}: clicks drew the brick (${drawn} of ${want} pixels)`);
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-075-draw.png` });

  // The program, then the set's bytes inserted at the cursor (the end of the program).
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(PROGRAM);
  await page.getByRole('button', { name: 'Insert at cursor' }).click();
  await page.locator('.charmsg').filter({ hasText: 'Inserted' }).waitFor();
  const source = await page.locator('.cm-content').textContent();
  check(source.includes('bricks_40:'), `${where}: the inserted source has the label bricks_40`);
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();

  await view(page, 'In the C64').click();
  const live = page.getByTestId('charset-where');
  await live.filter({ hasText: 'Characters at $3000' }).waitFor({ timeout: 20000 });
  const text = await live.textContent();
  check(text === 'Characters at $3000', `${where}: the live view follows $D018 to $3000 (${text})`);
  // screen code $40 in the live table is the drawn brick (the shape; its colour is the preview's)
  const table = page.getByTestId('charset-live-table');
  const tile = table.getByRole('button', { name: 'Screen code $40', exact: true });
  const wantPath = brickPath(BRICK);
  let got = '';
  for (let i = 0; i < 50 && got !== wantPath; i++) {
    got =
      (await tile
        .locator('path')
        .first()
        .getAttribute('d')
        .catch(() => '')) ?? '';
    if (got !== wantPath) await page.waitForTimeout(200);
  }
  check(got === wantPath, `${where}: screen code $40 in the live set is the drawn brick`);
  await tile.click();
  const sel = await page.getByTestId('charset-selected').textContent();
  check(sel.includes('at $3200'), `${where}: screen code $40 is at $3200 (${sel})`);
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-075-live.png` });

  // Saved with progress: still there after a reload.
  await page.reload();
  await tab(page, 'Characters').waitFor();
  await view(page, 'Draw').click();
  await page.getByTestId('char-grid').waitFor();
  const kept = await page.locator('[data-testid="char-grid"] [data-v="1"]').count();
  const name = await page.getByRole('textbox', { name: /Name of the character set/ }).inputValue();
  check(
    kept === want && name === 'bricks',
    `${where}: the set survives a reload (${name}, ${kept} pixels)`,
  );
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
}
