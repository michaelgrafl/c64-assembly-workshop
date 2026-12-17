// T-089: does the C64 stay at 100 % speed whichever tool tab is open? Runs the finished Breakout
// (10.1's last reference solution) in the built app with the sound on and the ball flying, opens
// each tab for a few seconds and compares the emulated cycles with the clock. Also prints how fast
// the machine goes when asked for 400 %, which is the room left, and how often the page painted.
// Run after `npm run build`: node scripts/measure-speed.mjs [seconds per tab]
// It exits with 1 when a tab brings the C64 below 99 % of a PAL C64's speed.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview } = await import('vite');
const seconds = Number(process.argv[2] ?? 5);
const CPU_HZ = 985248; // PAL, src/emulator/machine.ts

const dir = `${root}content/module-10/10.1-breakout/levels/`;
const files = Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(dir + f, 'utf8')]));

const { 'main.asm': main, ...others } = files;

const server = await preview({ root, preview: { port: 0, strictPort: false } });
const browser = await chromium.launch();
let slow = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(
    ([main, others]) => {
      const lesson = {
        step: 'make',
        done: [],
        code: { make: main },
        files: { make: others },
        predictions: {},
        exercises: {},
        notes: '',
        updated: 1,
      };
      globalThis.localStorage.setItem(
        'c64-workshop.progress',
        JSON.stringify({ version: 1, current: '10.1', lessons: { 10.1: lesson } }),
      );
    },
    [main, others],
  );
  await page.goto(`${server.resolvedUrls.local[0]}#/lesson/10.1`);
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  await page.getByRole('button', { name: 'Sound: off' }).click();
  await page.getByRole('checkbox', { name: 'Sound on' }).check();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.waitForTimeout(1500);
  const title = await page.evaluate(() => globalThis.__c64.read(0x05c8, 1));
  if (title[0] !== 2) throw new Error('Breakout did not start');

  /** Emulated cycles and paints over `ms` of the page's clock. */
  const measure = (ms) =>
    page.evaluate(async (span) => {
      const now = () => globalThis.performance.now();
      const at = async () => ({ c: (await globalThis.__c64.call({ op: 'cpu' })).cycles, t: now() });
      let paints = 0;
      let counting = true;
      const paint = () => {
        paints++;
        if (counting) globalThis.requestAnimationFrame(paint);
      };
      globalThis.requestAnimationFrame(paint);
      const a = await at();
      await new Promise((r) => setTimeout(r, span));
      const b = await at();
      counting = false;
      return { hz: ((b.c - a.c) * 1000) / (b.t - a.t), fps: (paints * 1000) / (b.t - a.t) };
    }, ms);

  const tabs = page.getByRole('tablist', { name: 'Machine views' }).getByRole('tab');
  for (const name of await tabs.allTextContents()) {
    await tabs.filter({ hasText: name }).click();
    // Serve: state $C030 is 0 while the ball waits, 2 after the game.
    await page.evaluate(() =>
      globalThis.__c64.call({ op: 'write', addr: 0xc032, bytes: new Uint8Array([3]) }),
    );
    await page.locator('canvas.scr').focus();
    await page.keyboard.press('Space', { delay: 80 });
    await page.waitForTimeout(500);
    const real = await measure(seconds * 1000);
    await page.evaluate(() => globalThis.__c64.call({ op: 'setSpeed', speed: 4 }));
    await page.waitForTimeout(300);
    const fast = await measure(2000);
    await page.evaluate(() => globalThis.__c64.call({ op: 'setSpeed', speed: 1 }));
    const percent = (100 * real.hz) / CPU_HZ;
    if (percent < 99) slow++;
    console.log(
      `${percent < 99 ? 'SLOW' : 'ok  '} ${name.padEnd(11)} ${percent.toFixed(1)} % speed, ` +
        `${real.fps.toFixed(0)} paints a second; asked for 400 %: ` +
        `${((100 * fast.hz) / CPU_HZ).toFixed(0)} %`,
    );
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
process.exit(slow ? 1 : 0);
