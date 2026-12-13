#!/usr/bin/env node
// Content review tool (T-021; not part of the test suite): walk every lesson in a real browser and
// complete it like a learner who knows the answers. Answers every quiz question, locks in the
// predictions, passes every exercise with its reference solution, screenshots every step, and
// reports rendering problems in the course pane: content wider than the pane, and Markdown that
// was left unrendered. Exercises with scripted runs (module 5 on) are also played: for each run
// that holds a joystick direction or a key for a while, the walk holds the matching key on the C64
// screen and checks that the program reacts as the run's first `change` or `memory` check says.
//
// Usage: npm run build && node scripts/walk-lessons.mjs [--fixtures] [<out-dir>]
//   Screenshots go to <out-dir>, by default walk/ in the repo root (gitignored).
//   Project lessons (T-073) are walked milestone by milestone (walk-project.mjs, T-114).
//   --fixtures walks the fixture projects in src/course/fixtures/ (app opened with ?fixtures)
//   instead of content/.
//   WALK_ONLY=5. walks only the lessons whose id starts with that text (while writing a module).
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= root + '.toolchain/ms-playwright';
const { chromium } = await import('playwright');
const { preview } = await import('vite');
const { walkProject } = await import('./walk-project.mjs');
const fixtures = process.argv.includes('--fixtures'); // T-114
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? `${root}walk`;
// Tall enough that the course pane shows a whole step without scrolling; screenshots are of the
// course pane only.
const height = Number(process.env.WALK_HEIGHT ?? 900);
mkdirSync(out, { recursive: true });
console.log(`screenshots go to ${out}`);

const lessons = [];
const base = fixtures ? `${root}src/course/fixtures` : `${root}content`;
for (const m of readdirSync(base)
  .filter((d) => d.startsWith('module-'))
  .sort()) {
  for (const d of readdirSync(`${base}/${m}`).sort()) {
    const text = readFileSync(`${base}/${m}/${d}/lesson.md`, 'utf8');
    const front = parseYaml(/^---\n([\s\S]*?)\n---/.exec(text)[1]);
    if (fixtures && !front.project) continue; // the other fixtures are not lessons to complete
    const id = d.split('-')[0];
    const steps = [...text.matchAll(/^## (\w+)$/gm)].map((x) => x[1]);
    lessons.push({ id, dir: `${base}/${m}/${d}`, front, steps });
  }
}
lessons.sort((a, b) => {
  const [am, an] = a.id.split('.').map(Number);
  const [bm, bn] = b.id.split('.').map(Number);
  return am - bm || an - bn;
});
if (process.env.WALK_ONLY) {
  lessons.splice(
    0,
    lessons.length,
    ...lessons.filter((l) => l.id.startsWith(process.env.WALK_ONLY)),
  );
}

// Scripted-run input -> the key the learner presses on the C64 screen (docs/lesson-format.md,
// "What the keys do": arrows are joystick 2, SPACE is fire in `keys: joystick`).
const JOY_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  fire: ' ',
};
const keyFor = (hold) => {
  if (hold.joy2) return JOY_KEYS[String(hold.joy2).split(/[\s,+]+/)[0]];
  if (hold.keys) {
    const k = String(Array.isArray(hold.keys) ? hold.keys[0] : hold.keys).toLowerCase();
    return k === 'space' ? ' ' : k.length === 1 ? k : null;
  }
  return null;
};
const num = (v) => (typeof v === 'number' ? v : parseInt(String(v).replace('$', ''), 16));

/** Play the runs of an exercise on the running program; returns problems found. */
async function play(page, ex) {
  const found = [];
  const read = async (a) => (await page.evaluate((x) => globalThis.__c64.read(x, 1), a))[0];
  for (const run of ex.runs ?? []) {
    const hold = run.input?.[0];
    if (!hold || /-$/.test(String(hold.frames))) continue; // held "all the time": a wall run
    const key = keyFor(hold);
    const c =
      run.checks.find((x) => x.kind === 'change' && x.amount) ??
      run.checks.find((x) => x.kind === 'memory' && x.every);
    if (!key || !c) continue;
    const addr = num(c.address ?? String(c.range).split('-')[0]);
    const mask = addr >= 0xd800 && addr <= 0xdbff ? 0x0f : 0xff;
    await page.locator('canvas.scr').focus();
    await page.waitForTimeout(200);
    const before = (await read(addr)) & mask;
    await page.keyboard.down(key);
    await page.waitForTimeout(250);
    const during = (await read(addr)) & mask;
    await page.keyboard.up(key);
    await page.waitForTimeout(200);
    const ok =
      c.kind === 'change'
        ? Math.sign(during - before) === Math.sign(c.amount)
        : during === (num(c.equals) & mask);
    const what = `${run.id}: holding ${JSON.stringify(key)}, $${addr.toString(16)} went ${before} -> ${during}`;
    console.log(`  played ${what}`);
    if (!ok) found.push(`${what} (${c.title})`);
  }
  return found;
}

const server = await preview({ root, preview: { port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const problems = [];
const note = (id, step, text) => {
  problems.push(`${id} ${step}: ${text}`);
  console.log(`  ! ${text}`);
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height } });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  await page.goto(url);
  await page.evaluate(() => globalThis.localStorage.clear());

  for (const l of lessons) {
    console.log(`lesson ${l.id} ${l.front.title}`);
    if (l.front.project) {
      const open = `${url}${fixtures ? '?fixtures' : ''}#/lesson/${l.id}`;
      // T-084: --progress-screenshots puts the played match's pictures into docs/progress.
      const shots = process.argv.includes('--progress-screenshots') ? `${root}docs/progress` : out;
      await walkProject({ page, l, open, out, note, shots, fixtures }); // T-114
      continue;
    }
    await page.goto(`${url}#/lesson/${l.id}`);
    await page.getByRole('heading', { name: l.front.title }).waitFor();
    await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
    await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();
    for (const step of l.steps) {
      await page
        .getByRole('region', { name: 'Course' })
        .getByRole('button', { name: step, exact: true })
        .click();
      await page.locator('.steptitle', { hasText: step }).waitFor();
      if (await page.getByRole('alert').count()) note(l.id, step, 'an alert is shown');

      // Rendering: things wider than the pane, unrendered Markdown.
      const r = await page.evaluate(() => {
        const body = globalThis.document.querySelector('.body.course');
        const wide = [];
        for (const el of body.querySelectorAll('*')) {
          if (el.closest('table, pre')) {
            if (!['TABLE', 'PRE'].includes(el.tagName)) continue;
          }
          if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
            wide.push(
              `${el.tagName.toLowerCase()} ${el.scrollWidth}>${el.clientWidth}: ${el.textContent.slice(0, 60)}`,
            );
          }
        }
        const text = body.innerText;
        const raw = [...text.matchAll(/(\*\*|__|`|\|\s*---|\]\(|^#+ |<\/?\w+>)/gm)].map((m) =>
          text.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\n/g, ' '),
        );
        return { wide, raw, bodyOverflow: body.scrollWidth > body.clientWidth };
      });
      if (r.bodyOverflow) note(l.id, step, 'the course pane scrolls sideways');
      for (const w of r.wide) note(l.id, step, `wide: ${w}`);
      for (const x of r.raw) note(l.id, step, `raw markdown? …${x}…`);

      // Complete the step.
      const qs = l.front.quiz?.[step.toLowerCase()] ?? [];
      for (const q of qs) {
        const item = page.locator(`[data-question="${q.id}"]`);
        const a = Array.isArray(q.answer) ? q.answer[0] : q.answer;
        if (q.choices) await item.getByRole('button', { name: String(a), exact: true }).click();
        else {
          await item.locator('input').fill(String(a));
          await item.locator('input').press('Enter');
        }
        await page
          .locator(`[data-question="${q.id}"][data-verdict="ok"]`)
          .waitFor({ timeout: 3000 })
          .catch(() => note(l.id, step, `question ${q.id}: answer "${a}" not judged right`));
      }
      if (step === 'Predict') {
        for (const p of l.front.predictions ?? []) {
          await page.locator(`[data-prediction="${p.id}"] input`).fill(String(p.answer));
        }
        await page.getByRole('button', { name: 'Lock in my answers' }).click();
      }
      const ex = l.front.exercises?.[step.toLowerCase()];
      if (ex) {
        if (ex.solution) {
          await page.locator('.cm-content').click();
          await page.keyboard.press('Control+A');
          await page.keyboard.insertText(readFileSync(`${l.dir}/${ex.solution}`, 'utf8'));
        }
        await page.getByRole('button', { name: /Assemble & run/ }).click();
        await page
          .waitForFunction(
            ([id, s]) =>
              JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.[id]
                ?.exercises?.[s]?.passed === true,
            [l.id, step.toLowerCase()],
            { timeout: 5000 },
          )
          .catch(() => note(l.id, step, 'the reference solution did not pass in the browser'));
        await page.waitForTimeout(400);
        if (ex.runs) for (const p of await play(page, ex)) note(l.id, step, `played ${p}`);
      }
      await page
        .getByRole('region', { name: 'Course' })
        .screenshot({ path: `${out}/${l.id}-${step}.png` });
      const cont = page.getByRole('button', { name: /^Continue →/ });
      if (await cont.count()) {
        if (await cont.isDisabled()) note(l.id, step, 'Continue still disabled after completing');
        else await cont.click();
      }
    }
    if (!(await page.getByText('✓ Lesson complete').count())) note(l.id, '-', 'not complete');
  }
  await page.goto(`${url}#/map`);
  const rows = await page.locator('.lessons li').allTextContents();
  console.log(rows.join('\n'));
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
console.log(`\n${problems.length} notes`);
for (const p of problems) console.log(p);
