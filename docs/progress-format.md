# Progress format

The learner's progress, code and notes, as stored in the browser and in export files (ADR-0002,
ADR-0013). Code: `src/course/progress.ts` (shape, changes, validation, export/import) and
`src/course/store.ts` (saving through a storage adapter).

## Where

- **Browser:** localStorage key `c64-workshop.progress`, one JSON document, saved after every
  change. Unreadable data found at start-up (corrupt, or from a newer app) is moved to
  `c64-workshop.progress.damaged` and the app starts empty; nothing is overwritten silently.
- **Export file:** the same document with two extra keys, `format:
  "c64-assembly-workshop/progress"` and `exported` (ISO time), named
  `c64-workshop-progress-YYYY-MM-DD.json`. Export and import are on the course map page.

## Shape (version 1)

```ts
interface Progress {
  version: 1;
  current: string | null;            // lesson opened last ("2.3"): where "continue" goes
  lessons: Record<string, LessonProgress>;   // by lesson id
  review?: ReviewState;              // the review queue (T-009); missing until the first answer
}
interface LessonProgress {
  step: Step;                        // recall | learn | predict | run | modify | make: where the learner is
  done: Step[];                      // steps finished, in lesson order
  code: { run?: string; modify?: string; make?: string };   // the learner's code; missing = starter
  predictions: Record<string, { guess: string; locked: boolean }>;  // by prediction id
  exercises: { run?: ExerciseProgress; modify?: ExerciseProgress; make?: ExerciseProgress };
  notes: string;
  updated: number;                   // ms since 1970
}
interface ReviewState {
  cards: Record<string, CardState>;  // by "<lesson id>/<question id>", e.g. "2.2/bcc"
}
interface CardState {
  box: number;                       // Leitner box 1-5
  due: string;                       // local calendar day the question is due again, "2026-12-14"
  right: number;                     // answers given, right and wrong
  wrong: number;
  last?: string;                     // day last answered
}
interface ExerciseProgress {
  attempts: number;                  // check runs ("Assemble & run")
  passed: boolean;                   // all checks passed at least once
  hints: number[];                   // indexes into the exercise's hints, in the order revealed
  solutionSeen: boolean;             // the learner opened the reference solution
  results?: CheckResult[];           // latest check run (shown again after a reload)
  diagnostics?: string[];            // assembler diagnostic codes of that run
}
```

## Rules the app applies

- A reading step (Recall, Learn) is done when the learner presses Continue; Predict when every
  prediction is locked in with a number (`40`, `$28`, `%101`); Run, Modify and Make when all their
  checks pass. A lesson is complete when every exercise has passed.
- The machine's value for a prediction is shown only for a locked guess, after the Run program ran.
- Hints are offered one at a time in `hintsFor` order (keyed to a failing check or a reported
  diagnostic first, then general ones); a revealed hint stays revealed.
- Review (ADR-0015, `src/course/review.ts`): a lesson's review questions are due once the lesson
  is complete; a question never answered has no card. A right answer moves the card up one box
  and makes it due in 2, 4, 8 or 16 days (boxes 2-5); a wrong one puts it in box 1, due the next
  day. A session asks at most 6 due questions, lowest box first. Cards of questions that no longer
  exist are kept but ignored.
- The reference solution of Modify and Make unlocks after `SOLUTION_AFTER_ATTEMPTS` (3) check runs,
  or once the exercise passed.

## Changing the format

- Adding an **optional** field: keep the version; `parseProgress` must accept data without it.
- Anything old data cannot satisfy: bump `PROGRESS_VERSION` and add a step to `migrate` that turns
  the previous version into the new one. Keep a test with a document of every older version.
- `parseProgress` drops unknown keys and malformed entries field by field, so one damaged lesson
  does not lose the others. Data from a newer version is refused with a message.
- Hint indexes refer to the lesson file's order: when a lesson's hints are reordered, revealed hints
  may change. Acceptable for one learner; say so in the lesson's commit.
