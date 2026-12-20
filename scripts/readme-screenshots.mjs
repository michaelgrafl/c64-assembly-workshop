// T-151: takes the README's pictures from the built app, into docs/readme/.
// Run after `npm run build`: node scripts/readme-screenshots.mjs
// (The Breakout picture is docs/progress/T-088-play.png, taken by the lesson walk, and the course
// map is docs/progress/T-009-map.png: node scripts/smoke-browser.mjs --map-only --map-screenshots.)
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview } = await import('vite');
const out = `${root}docs/readme`;
mkdirSync(out, { recursive: true });

const server = await preview({ root, preview: { port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();

/** A page on lesson `id` at `step`, with `code` (entry text) and `files` (the others) if given. */
async function open(id, step, code, files) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(
    ([lessonId, at, main, others]) => {
      const lesson = {
        step: at,
        done: [],
        code: main ? { [at]: main } : {},
        ...(others ? { files: { [at]: others } } : {}),
        predictions: {},
        exercises: {},
        notes: '',
        updated: 1,
      };
      globalThis.localStorage.setItem(
        'c64-workshop.progress',
        JSON.stringify({ version: 1, current: lessonId, lessons: { [lessonId]: lesson } }),
      );
    },
    [id, step, code ?? null, files ?? null],
  );
  await page.goto(`${url}#/lesson/${id}`);
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  return page;
}
const tab = (page, name) =>
  page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab', { name, exact: true });
const dir = (path) =>
  Object.fromEntries(
    readdirSync(root + path)
      .filter((f) => f.endsWith('.asm'))
      .map((f) => [f, readFileSync(`${root}${path}/${f}`, 'utf8')]),
  );

try {
  // A lesson: 7.2, the raster interrupt, running, with the Raster tab open.
  {
    const page = await open('7.2', 'run');
    await tab(page, 'Raster').click();
    await page.getByRole('button', { name: /Assemble & run/ }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/lesson-raster.png` });
    await page.close();
  }
  // The debugger: 6.4, the bouncing ball, started with Assemble & step, a few steps in.
  {
    const page = await open('6.4', 'run');
    await page.getByRole('button', { name: 'Assemble & step' }).click();
    await page.getByTestId('paused-picture').waitFor();
    const c64 = page.getByRole('region', { name: 'C64' });
    for (let i = 0; i < 12; i++) {
      await c64.getByRole('button', { name: 'Step', exact: true }).click();
      await page.waitForTimeout(150);
    }
    await tab(page, 'Memory').click();
    await page.getByLabel('Memory address or label').fill('$C010');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/debugger.png` });
    await page.close();
  }
  // Pong, the finished project, with the sprite editor's view of the machine.
  {
    const { 'main.asm': main, ...others } = dir('content/module-6/6.5-pong/win');
    const page = await open('6.5', 'make', main, others);
    await page.getByRole('button', { name: /Assemble & run/ }).click();
    await page.waitForTimeout(2500);
    await tab(page, 'Sprites').click();
    await page.getByRole('button', { name: 'In the C64' }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/pong-sprites.png` });
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
console.log(`pictures in ${out}`);
