// T-114: the lesson walk (walk-lessons.mjs) for project lessons (T-073, ADR-0021). A project has
// no step loop: the walk completes it milestone by milestone, like a learner who knows the answers.
// For each milestone in order it puts the milestone's reference solution (the directory `<id>/` in
// the lesson directory) into the editor's files, adding the files the editor does not have yet,
// presses Assemble & run, and waits until the milestone's tests, the next milestone's (which the
// harness says fail) and the earlier milestones' have run. Then it expects milestones 1 to n
// passed and the next one current; at the end "✓ Project complete". It notes rendering problems
// in the Brief and Hints tabs as the walk does for lesson steps, and screenshots the course pane
// after each milestone.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { playBreakout } from './play-breakout.mjs';
import { playPong } from './play-pong.mjs';

/** Projects the walk also plays after the last milestone: lesson id to player (T-084). */
const PLAYS = { 6.5: playPong, 10.1: playBreakout };

/** The files of a milestone's solution directory, by the learner's names (subdirectories too). */
function solutionFiles(dir, prefix = '') {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) out.push(...solutionFiles(path, `${prefix}${name}/`));
    else out.push([prefix + name, readFileSync(path, 'utf8')]);
  }
  return out;
}

/** Things in the course pane wider than the pane, and Markdown left unrendered. */
async function renderingProblems(page) {
  return page.evaluate(() => {
    const body = globalThis.document.querySelector('.body.course');
    const wide = [];
    for (const el of body.querySelectorAll('*')) {
      if (el.closest('table, pre') && !['TABLE', 'PRE'].includes(el.tagName)) continue;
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
}

/**
 * Walk project lesson `l` ({ id, dir, front } as walk-lessons.mjs reads it) on `page`. `open` is the
 * URL of the lesson; `note(id, where, text)` records a problem.
 */
export async function walkProject({ page, l, open, out, note, shots = out, fixtures = false }) {
  const milestones = l.front.project.milestones;
  const course = page.getByRole('region', { name: 'Course' });
  const editor = page.getByRole('region', { name: 'Editor' });
  await page.goto(open);
  await page.getByRole('heading', { name: l.front.title }).waitFor();
  await page.waitForFunction(() => globalThis.__c64, null, { timeout: 20000 });
  await page.getByTestId('machine-summary').filter({ hasText: 'running' }).waitFor();

  const look = async (where) => {
    if (await page.getByRole('alert').count()) note(l.id, where, 'an alert is shown');
    const r = await renderingProblems(page);
    if (r.bodyOverflow) note(l.id, where, 'the course pane scrolls sideways');
    for (const w of r.wide) note(l.id, where, `wide: ${w}`);
    for (const x of r.raw) note(l.id, where, `raw markdown? …${x}…`);
  };
  const states = () =>
    course
      .locator('[data-milestone]')
      .evaluateAll((els) => els.map((e) => `${e.dataset.milestone}:${e.dataset.state}`).join(' '));
  const attempts = (id) =>
    page.evaluate((lessonId) => {
      const lp = JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))?.lessons?.[
        lessonId
      ];
      return Object.values(lp?.milestones ?? {}).reduce((sum, m) => sum + m.attempts, 0);
    }, id);
  const tab = (name) =>
    editor.getByRole('tab', {
      name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    });

  // The brief and the current milestone are open at first.
  await course.getByRole('tab', { name: 'Brief' }).click();
  await look('brief');

  for (const [i, m] of milestones.entries()) {
    const where = `milestone ${m.id}`;
    // The reference solution into the editor's files.
    for (const [name, text] of solutionFiles(`${l.dir}/${m.id}`)) {
      if (!(await tab(name).count())) {
        await editor.getByRole('button', { name: 'Add a file' }).click();
        await editor.getByRole('textbox', { name: 'New file name' }).fill(name);
        await editor.getByRole('textbox', { name: 'New file name' }).press('Enter');
        await tab(name)
          .waitFor({ timeout: 3000 })
          .catch(() => note(l.id, where, `could not add the file ${name}`));
      }
      await tab(name).click();
      await editor.locator('.cm-content').click();
      await page.keyboard.press('Control+A');
      await page.keyboard.insertText(text);
    }
    // This milestone's tests, the next one's if it passed (the harness requires them to fail on
    // this solution) and the earlier ones' (regressions): i + 1 more test runs, + 1 for the next.
    const before = await attempts(l.id);
    const hasNext = i + 1 < milestones.length;
    await page.getByRole('button', { name: /Assemble & run/ }).click();
    await page
      .waitForFunction(
        ([id, mid, want]) => {
          const lp = JSON.parse(globalThis.localStorage.getItem('c64-workshop.progress'))
            ?.lessons?.[id];
          const n = Object.values(lp?.milestones ?? {}).reduce((sum, x) => sum + x.attempts, 0);
          const next = lp?.milestones?.[mid]?.passed ? want.next : 0;
          return (
            n >= want.n + next &&
            !globalThis.document.querySelector('[data-testid=milestone-testing]')
          );
        },
        [l.id, m.id, { n: before + i + 1, next: hasNext ? 1 : 0 }],
        { timeout: 90000 },
      )
      .catch(() => note(l.id, where, 'the milestone tests did not finish within 90 s'));
    const expected = milestones
      .map((x, j) => `${x.id}:${j <= i ? 'passed' : j === i + 1 ? 'current' : 'later'}`)
      .join(' ');
    const got = await states();
    if (got !== expected) {
      note(l.id, where, `the reference solution gave "${got}", expected "${expected}"`);
    }
    await page.waitForTimeout(400);
    await course.screenshot({ path: `${out}/${l.id}-${m.id}.png` });
  }

  await look('brief, complete');
  if (!(await course.getByText('✓ Project complete').count())) note(l.id, '-', 'not complete');
  await course.getByRole('tab', { name: 'Hints' }).click();
  await look('hints');
  await course.screenshot({ path: `${out}/${l.id}-hints.png` });
  await course.getByRole('tab', { name: 'Brief' }).click();

  // T-084: play the finished game for a whole match.
  const play = PLAYS[l.id];
  if (play && !fixtures) {
    const r = await play({ page, id: l.id, shots, out, note });
    console.log(`  ${l.id}: played a whole match: ${JSON.stringify(r)}`);
  }
}
