// Browser smoke test of the sprite editor (T-074), run by smoke-browser.mjs on the same server.
// At 1440 and 1280 x 900: the Sprites tab's views fit the open tool without scrolling. At 1440:
// draw a hires sprite, insert its bytes at the editor's cursor into a program that shows it,
// Assemble & run, and check that the live view ("In the C64") shows what the machine has: sprite
// 0 on, at X 300 (9th bit set) and Y 120, pointer $80 → $2000, its colour, and the drawn picture.
// Multicolour: the pens name $D025, $D026 and the sprite's colour, and the live view shows the bit
// pairs in those colours. Drawings survive a reload (they are saved with progress).
// The character ROM (T-121): a program stores $FF bytes at $1000 and points sprite 0 there (bank
// 0); the live view marks it "ROM" and shows the ROM's bytes, the same picture as the frame.
//
// `screenshotDir` saves docs/progress/T-074-{draw,multicolour,live,live-multicolour}.png.

import { readFileSync } from 'node:fs';

const LAYOUTS = [1440, 1280];

/** The program around the inserted sprite: sprite 0 at X 300, Y 120, colour 7, data at $2000. */
const PROGRAM = (mc) => `        * = $0810
        lda #$80        ; pointer: $2000 / 64
        sta $07f8
        lda #44         ; X = 256 + 44 = 300
        sta $d000
        lda #1
        sta $d010       ; the 9th X bit of sprite 0
        lda #120
        sta $d001
        lda #7          ; yellow
        sta $d027
        lda #2          ; red
        sta $d025
        lda #13         ; light green
        sta $d026
        lda #${mc ? 1 : 0}
        sta $d01c
        lda #1
        sta $d015       ; sprite 0 on
        rts

        * = $2000
`;

/**
 * @param {{ browser: import('playwright').Browser, url: string,
 *           check: (ok: boolean, what: string) => void, screenshotDir?: string | null }} o
 */
export async function spritesSmoke({ browser, url, check, screenshotDir }) {
  for (const width of LAYOUTS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      if (globalThis.sessionStorage.getItem('smoke-sprites')) return;
      globalThis.sessionStorage.setItem('smoke-sprites', '1');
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
    await tab(page, 'Sprites').click();
    const panel = page.getByRole('tabpanel', { name: 'Sprites' });
    await panel.waitFor();
    await fits(page, check, `${where}, Draw`, [
      page.getByTestId('sprite-grid'),
      page.getByRole('button', { name: 'Undo' }),
      page.getByRole('button', { name: 'Insert at cursor' }),
      page.getByRole('combobox', { name: /Preview colour of \$D021/ }),
    ]);
    await view(page, 'Bytes').click();
    await fits(page, check, `${where}, Bytes`, [
      page.getByRole('textbox', { name: /bytes as 64tass source/ }),
      page.getByRole('button', { name: 'Insert at cursor' }),
    ]);
    await view(page, 'In the C64').click();
    await page.getByTestId('live-sprite-7').waitFor();
    await fits(page, check, `${where}, In the C64`, [page.getByTestId('live-sprite-7')]);
    await view(page, 'Draw').click();

    if (width === LAYOUTS[0]) {
      await hires(page, check, where, screenshotDir);
      await multicolour(page, check, where, screenshotDir);
      await charRom(page, check, where);
    }
    check(
      errors.length === 0,
      `${where}: sprite editor, no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`,
    );
    await page.close();
  }
}

const tab = (page, name) =>
  page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
const view = (page, name) =>
  page.getByRole('group', { name: 'Sprite editor view' }).getByRole('button', { name });
const cell = (page, x, y) =>
  page.locator(`[data-testid="sprite-grid"] [data-x="${x}"][data-y="${y}"]`);

const inside = (b, box) =>
  b &&
  box &&
  b.x >= box.x - 0.5 &&
  b.y >= box.y - 0.5 &&
  b.x + b.width <= box.x + box.width + 0.5 &&
  b.y + b.height <= box.y + box.height + 0.5;

/** The height T-095 guarantees the open tool (measured 330 paused, 341 running). */
const MIN_TOOL_HEIGHT = 280;

/**
 * Each control is inside the open tool, with nothing to scroll, as the tool is now and with the
 * tool squeezed to the height T-095 guarantees.
 */
async function fits(page, check, what, locators) {
  const panelLoc = page.getByRole('tabpanel', { name: 'Sprites' });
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
      .locator('.sprites')
      .evaluate(
        (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
      );
    check(
      out.length === 0 && !scrolls,
      `${what}: the sprite editor fits the open tool (${Math.round(panel?.width ?? 0)} x ` +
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

/** The live picture's path for a colour, as SpritePicture draws it, from the grid's pixels. */
async function gridPaths(page, colourOf) {
  return page.getByTestId('sprite-grid').evaluate((grid, colours) => {
    const mc = grid.classList.contains('mc');
    const w = mc ? 2 : 1;
    const paths = {};
    for (const el of grid.querySelectorAll('[data-x]')) {
      const v = Number(el.dataset.v);
      if (!v) continue;
      const c = colours[v];
      paths[c] = (paths[c] ?? '') + `M${Number(el.dataset.x) * w} ${el.dataset.y}h${w}v1h-${w}z`;
    }
    return paths;
  }, colourOf);
}

/** Sprite 0's picture in the live view, once it equals `expected` or after 10 s. */
async function livePaths(page, expected) {
  const read = () =>
    page.getByTestId('live-sprite-0').evaluate((el) => {
      const paths = {};
      for (const p of el.querySelectorAll('path')) paths[p.dataset.colour] = p.getAttribute('d');
      return paths;
    });
  let paths = await read();
  // the data is read with the status after the one that brought the pointer
  for (let i = 0; i < 50 && JSON.stringify(paths) !== JSON.stringify(expected); i++) {
    await page.waitForTimeout(200);
    paths = await read();
  }
  return paths;
}

async function runWithSprite(page, mc) {
  // The program, then the sprite's bytes inserted at the cursor (the end of the program).
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(PROGRAM(mc));
  await page.getByRole('button', { name: 'Insert at cursor' }).click();
  await page.locator('.spritemsg').filter({ hasText: 'Inserted' }).waitFor();
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await view(page, 'In the C64').click();
  // on, then (one status later, with the pointers read) where its data is
  const s0 = page.getByTestId('live-sprite-0');
  await s0.filter({ hasText: '#0 on' }).waitFor({ timeout: 20000 });
  await s0
    .filter({ hasText: '$80 → $2000' })
    .waitFor({ timeout: 5000 })
    .catch(() => {});
}

async function hires(page, check, where, screenshotDir) {
  // A ball with a notch, so left and right, top and bottom differ.
  const rows = [
    '........#######.........',
    '......###########.......',
    '.....#############......',
    '....###############.....',
    '....###############.....',
    '...#################....',
    '...#################....',
    '...##########.......#...',
    '...#################....',
    '...#################....',
    '....###############.....',
    '....###############.....',
    '.....#############......',
    '......###########.......',
    '........#######.........',
    '........................',
    '#.......................',
    '##......................',
    '###.....................',
    '####....................',
    '#######################.',
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 24; x++) if (rows[y][x] === '#') await cell(page, x, y).click();
  }
  const name = page.getByRole('textbox', { name: /Name of the drawing/ });
  await name.fill('ball');
  const drawn = await page.locator('[data-testid="sprite-grid"] [data-v="1"]').count();
  const want = rows.join('').split('#').length - 1;
  check(drawn === want, `${where}: clicks drew the ball (${drawn} of ${want} pixels)`);
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-074-draw.png` });
  const expected = await gridPaths(page, { 1: 7 });

  await runWithSprite(page, false);
  const s0 = page.getByTestId('live-sprite-0');
  const text = await s0.textContent();
  check(text.includes('#0 on'), `${where}: the live view shows sprite 0 on (${text})`);
  check(text.includes('X 300 · Y 120'), `${where}: live X 300 (9th bit) and Y 120 (${text})`);
  check(text.includes('$80 → $2000'), `${where}: live pointer $80 → $2000 (${text})`);
  check(text.includes('hires'), `${where}: live mode hires (${text})`);
  const colour = await s0.locator('.liveinfo .swatch').getAttribute('title');
  check(colour?.startsWith('$D027: 7'), `${where}: live colour $D027 = 7 (${colour})`);
  const others = await page.locator('.livesprite.off').count();
  check(others === 7, `${where}: the other 7 sprites are off (${others})`);
  const live = await livePaths(page, expected);
  check(
    JSON.stringify(live) === JSON.stringify(expected),
    `${where}: the live picture of sprite 0 is the drawn one`,
  );
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-074-live.png` });

  // Saved with progress: still there after a reload.
  await page.reload();
  await tab(page, 'Sprites').waitFor();
  await view(page, 'Draw').click();
  const kept = await page.locator('[data-testid="sprite-grid"] [data-v="1"]').count();
  const keptName = await page.getByRole('textbox', { name: /Name of the drawing/ }).inputValue();
  check(
    kept === want && keptName === 'ball',
    `${where}: the drawing survives a reload (${keptName}, ${kept} pixels)`,
  );
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
}

async function multicolour(page, check, where, screenshotDir) {
  await page.getByRole('button', { name: 'New drawing' }).click();
  await page.getByRole('button', { name: 'Multicolour', exact: true }).click();
  const pens = await page
    .getByRole('group', { name: /Pixel colour/ })
    .locator('label')
    .allTextContents();
  check(
    JSON.stringify(pens) ===
      JSON.stringify([
        '01 $D025 multicolour 0',
        '10 sprite colour $D027+n',
        '11 $D026 multicolour 1',
        '00 transparent',
      ]),
    `${where}: the multicolour pens are named as the VIC-II has them (${pens.join(' | ')})`,
  );
  // Three bands, one per colour source.
  const bands = [
    [/\$D025/, 1],
    [/sprite colour/, 2],
    [/\$D026/, 3],
  ];
  for (const [i, [pen]] of bands.entries()) {
    await page.getByRole('radio', { name: pen }).check();
    for (let y = i * 6; y < i * 6 + 5; y++) {
      for (let x = i; x < 12 - i; x++) await cell(page, x, y).click();
    }
  }
  // the preview in the colours the program sets
  const colours = page.getByRole('combobox', { name: /Preview colour of/ });
  await page.getByRole('combobox', { name: /Preview colour of \$D025/ }).selectOption('2');
  await page.getByRole('combobox', { name: /Preview colour of \$D027/ }).selectOption('7');
  await page.getByRole('combobox', { name: /Preview colour of \$D026/ }).selectOption('13');
  check((await colours.count()) === 4, `${where}: a preview colour for each of the 4 sources`);
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-074-multicolour.png` });
  const expected = await gridPaths(page, { 1: 2, 2: 7, 3: 13 });

  await view(page, 'Draw').click();
  await runWithSprite(page, true);
  const text = await page.getByTestId('live-sprite-0').textContent();
  check(text.includes('multi'), `${where}: live mode multicolour (${text})`);
  const live = await livePaths(page, expected);
  check(
    JSON.stringify(live) === JSON.stringify(expected),
    `${where}: the live multicolour picture shows 01 in $D025, 10 in $D027, 11 in $D026`,
  );
  if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/T-074-live-multicolour.png` });
}

/** Sprite 0 at X 100, Y 150, yellow, hires, pointer $40 → $1000; the CPU stores $FF there. */
const ROM_PROGRAM = `        * = $0810
        lda #$ff
        ldx #62
fill    sta $1000,x     ; the RAM at $1000: the VIC-II reads the character ROM there
        dex
        bpl fill
        lda #$40        ; pointer: $1000 / 64
        sta $07f8
        lda #100
        sta $d000
        lda #0
        sta $d010
        sta $d01c
        sta $d021       ; black background
        lda #150
        sta $d001
        lda #7          ; yellow
        sta $d027
        lda #1
        sta $d015       ; sprite 0 on
        rts
`;

/** Pixels as "x,y", moved so the top-left lit row and column are 0. */
function normalised(points) {
  const x0 = Math.min(...points.map((p) => p[0]));
  const y0 = Math.min(...points.map((p) => p[1]));
  return points.map(([x, y]) => `${x - x0},${y - y0}`).sort();
}

async function charRom(page, check, where) {
  await view(page, 'Draw').click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(ROM_PROGRAM);
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await view(page, 'In the C64').click();
  const s0 = page.getByTestId('live-sprite-0');
  await s0.filter({ hasText: '$40 → $1000' }).waitFor({ timeout: 20000 });
  const rom = await page
    .getByTestId('live-sprite-0-rom')
    .isVisible()
    .catch(() => false);
  const title = await s0.locator('.livetext[title*="character ROM"]').count();
  check(rom && title === 1, `${where}: data at $1000 in bank 0 is marked ROM, with why`);
  const clipped = await s0
    .locator('.livetext[title*="character ROM"]')
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  check(clipped <= 0, `${where}: "$40 → $1000 ROM" fits its card (${clipped} px over)`);

  // The ROM's first 63 bytes, hires: the picture the live view should show.
  const chargen = readFileSync(new URL('../roms/chargen-901225-01.bin', import.meta.url));
  const want = [];
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 24; x++)
      if ((chargen[y * 3 + (x >> 3)] >> (7 - (x & 7))) & 1) want.push([x, y]);
  const livePixels = () =>
    s0.evaluate((el) => {
      const pts = [];
      for (const p of el.querySelectorAll('path[data-colour="7"]'))
        for (const m of p.getAttribute('d').matchAll(/M(\d+) (\d+)/g)) pts.push([+m[1], +m[2]]);
      return pts;
    });
  let live = await livePixels();
  for (let i = 0; i < 50 && JSON.stringify(live) !== JSON.stringify(want); i++) {
    await page.waitForTimeout(200);
    live = await livePixels();
  }
  check(
    JSON.stringify(live) === JSON.stringify(want),
    `${where}: the live picture is the character ROM's bytes, not the $FF in RAM`,
  );

  // The frame: its yellow pixels form the same picture.
  const fill = await s0.locator('path[data-colour="7"]').getAttribute('fill');
  const frame = await page.evaluate(
    (hex) =>
      new Promise((resolve) => {
        const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        const off = globalThis.__c64.onFrame((f) => {
          off();
          const pts = [];
          for (let i = 0; i < f.width * f.height; i++) {
            const o = i * 4;
            if (f.rgba[o] === rgb[0] && f.rgba[o + 1] === rgb[1] && f.rgba[o + 2] === rgb[2])
              pts.push([i % f.width, Math.floor(i / f.width)]);
          }
          resolve(pts);
        });
      }),
    fill,
  );
  check(
    frame.length === want.length &&
      JSON.stringify(normalised(frame)) === JSON.stringify(normalised(live)),
    `${where}: the frame shows the same picture as the live view (${frame.length} yellow pixels, ${live.length} in the picture)`,
  );
}
