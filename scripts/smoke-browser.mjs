#!/usr/bin/env node
// Browser smoke test of the workbench: build output served by `vite preview`, driven by Playwright's
// headless Chromium. Assembles and runs the lesson 2.3 starter, pauses, and checks that the
// registers and memory on screen agree with the machine in the worker.
//
// Usage: npm run test:browser            (builds first)
//        node scripts/smoke-browser.mjs [--screenshot <png>] [--debug-screenshot <png>] [--dev]
// The debugger part is in smoke-debugger.mjs.
// Needs the ROMs (npm run fetch-roms) and Playwright's Chromium, installed project-locally with
//   PLAYWRIGHT_BROWSERS_PATH=.toolchain/ms-playwright npx playwright install chromium-headless-shell
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview, createServer } = await import('vite');
const { debuggerSmoke } = await import('./smoke-debugger.mjs');

const args = process.argv.slice(2);
const shotIndex = args.indexOf('--screenshot');
const screenshot = shotIndex >= 0 ? args[shotIndex + 1] : null;
const dev = args.includes('--dev');
const debugShotIndex = args.indexOf('--debug-screenshot');
const debugScreenshot = debugShotIndex >= 0 ? args[debugShotIndex + 1] : null;

const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

const server = dev
  ? await (await createServer({ root, server: { port: 0, strictPort: false } })).listen()
  : await preview({ root, preview: { port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
console.log(`serving ${dev ? 'dev' : 'build'} at ${url}`);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => globalThis.localStorage.clear());
  await page.goto(url);

  // The worker boots the C64 to READY. and starts running.
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
  check(true, 'the C64 boots in a web worker and runs');

  await page.getByRole('button', { name: /Assemble & run/ }).click();
  await page.getByText('✓ assembled').waitFor();
  const out = await page.getByRole('status', { name: 'Assembler output' }).textContent();
  check(/13 bytes · \$0810–\$081C/.test(out), `assembler output: ${out.trim()}`);
  check(/SYS 2064/.test(out), 'started with SYS 2064');
  const gutter = await page.locator('.cm-listing-gutter').textContent();
  check(gutter.includes('0814  9D 00 04'), 'the gutter shows address and bytes');

  // Let it run, then pause.
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByTestId('machine-summary').filter({ hasText: 'paused at' }).waitFor();

  const machine = await page.evaluate(async () => {
    const c = globalThis.__c64;
    const cpu = await c.call({ op: 'cpu' });
    const mem = [...(await c.read(0x0400, 256))];
    return { cpu, mem };
  });
  check(
    machine.mem.slice(0, 40).every((b) => b === 0x51),
    'the top row $0400-$0427 holds $51 (filled with balls)',
  );
  const regs = {};
  for (const r of ['A', 'X', 'Y', 'SP', 'PC']) {
    regs[r] = (await page.locator(`[data-reg="${r}"] b`).textContent()).trim();
  }
  const expected = {
    A: '$' + hex(machine.cpu.a, 2),
    X: '$' + hex(machine.cpu.x, 2),
    Y: '$' + hex(machine.cpu.y, 2),
    SP: '$' + hex(machine.cpu.sp, 2),
    PC: '$' + hex(machine.cpu.pc, 4),
  };
  check(
    JSON.stringify(regs) === JSON.stringify(expected),
    `registers on screen ${JSON.stringify(regs)} = machine ${JSON.stringify(expected)}`,
  );
  const summary = await page.getByTestId('machine-summary').textContent();
  check(summary === `paused at ${expected.PC}`, `summary "${summary}"`);
  const cells = await page.locator('.hex [role=cell]').allTextContents();
  const shown = cells.map((c) => parseInt(c.trim(), 16));
  check(
    shown.length === 256 && shown.every((b, i) => b === machine.mem[i]),
    `memory view ($0400, ${shown.length} bytes) = machine memory`,
  );
  const highlighted = await page.locator('.hex [role=cell].w').count();
  check(highlighted >= 40, `${highlighted} changed bytes highlighted`);
  if (screenshot) {
    await page.waitForTimeout(100); // let the last frame reach the canvas
    await page.screenshot({ path: screenshot });
    console.log(`screenshot saved to ${screenshot}`);
  }

  // Step one instruction: the PC moves and the view follows.
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await page.waitForFunction(
    (pc) => globalThis.document.querySelector('[data-reg="PC"] b')?.textContent !== pc,
    expected.PC,
  );
  const afterStep = await page.evaluate(
    async () => (await globalThis.__c64.call({ op: 'cpu' })).pc,
  );
  const pcShown = (await page.locator('[data-reg="PC"] b').textContent()).trim();
  check(pcShown === '$' + hex(afterStep, 4), `after Step the PC shows ${pcShown}`);

  // Pixels: the top row of characters is drawn (not all background) on the canvas.
  const drawn = await page.evaluate(() => {
    const c = globalThis.document.querySelector('canvas.scr');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const colours = new Set();
    for (let i = 0; i < d.length; i += 4) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return colours.size;
  });
  check(drawn >= 2, `the canvas shows ${drawn} colours`);

  // Real-time pacing, audio and keyboard: run BASIC and type a line on the C64 keyboard.
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const audioSamples = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0;
        const off = globalThis.__c64.onAudio((s) => (n += s.length));
        setTimeout(() => (off(), resolve(n)), 1000);
      }),
  );
  check(audioSamples > 30000, `audio: ${audioSamples} samples in 1 s (44.1 kHz expected)`);
  const summaryFps = page.getByTestId('machine-summary').filter({ hasText: 'fps' });
  await summaryFps.waitFor();
  await page.waitForTimeout(1500); // a full measuring window after the first one
  const fpsText = await summaryFps.textContent();
  const fps = Number(/([\d.]+) fps/.exec(fpsText)?.[1]);
  check(fps > 45 && fps < 55, `"${fpsText}": paced at ${fps} frames per second (PAL: 50.12)`);
  await page.locator('canvas.scr').focus();
  await page.keyboard.type('print 6*7');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const screenText = await page.evaluate(async () => {
    const b = await globalThis.__c64.read(0x0400, 1000);
    return [...b]
      .map((c) =>
        c >= 1 && c <= 26
          ? String.fromCharCode(64 + c)
          : c >= 32 && c < 64
            ? String.fromCharCode(c)
            : ' ',
      )
      .join('');
  });
  check(
    screenText.includes('PRINT 6*7') && screenText.includes(' 42 '),
    'typing PRINT 6*7 on the C64 keyboard prints 42',
  );
  await page.getByLabel('Keys').selectOption('joystick');
  await page.locator('canvas.scr').focus();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(100);
  const up = await page.evaluate(async () => (await globalThis.__c64.read(0xdc00, 1))[0]);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(100);
  const released = await page.evaluate(async () => (await globalThis.__c64.read(0xdc00, 1))[0]);
  check(
    (up & 1) === 0 && (released & 1) === 1,
    `joystick 2 up: $DC00 bit 0 is ${up & 1} held, ${released & 1} released`,
  );

  // Emulator speed in this browser: 500 frames flat out.
  const { ms } = await page.evaluate(() => globalThis.__c64.call({ op: 'runFrames', n: 500 }));
  const realtime = (500 / 50.12) * 1000;
  console.log(
    `speed: 500 frames in ${ms.toFixed(0)} ms = ${(realtime / ms).toFixed(1)}x real time`,
  );

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);

  // The debugger (T-006), on a fresh page with the lesson 2.4 program.
  await debuggerSmoke({ browser, url, check, screenshot: debugScreenshot });
} finally {
  await browser.close();
  await (dev ? server.close() : new Promise((r) => server.httpServer.close(r)));
}
if (failures.length) {
  console.error(`${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('browser smoke test passed');
