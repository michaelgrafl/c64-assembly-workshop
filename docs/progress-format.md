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
  sprites?: SpriteDrawing[];         // the sprite editor's drawings (T-074); missing until the first
  charsets?: CharsetDrawing[];       // the character-set editor's sets (T-075); missing until the first
}
interface SpriteDrawing {
  name: string;                      // the learner's name; the label of the generated source
  multicolour: boolean;
  bytes: string;                     // the 63 bytes as 126 hex digits
  colours: [number, number, number, number]; // preview colours: background, $D025, $D027+n, $D026
}
interface CharsetDrawing {           // at most 16
  name: string;                      // the learner's name; each character's label is <name>_<code in hex>
  colours: [number, number, number, number]; // preview colours: $D021, $D022, $D023, colour RAM
  chars: { code: number; multicolour: boolean; bytes: string }[]; // by screen code (unique, 0-255); 16 hex digits
}
interface LessonProgress {
  step: Step;                        // recall | learn | predict | run | modify | make: where the learner is
  done: Step[];                      // steps finished, in lesson order
  code: { run?: string; modify?: string; make?: string };   // the entry file's text; missing = starter
  files?: { run?: Files; modify?: Files; make?: Files };   // T-071: the learner's other files, see below
  predictions: Record<string, { guess: string; locked: boolean }>;  // by prediction id
  exercises: { run?: ExerciseProgress; modify?: ExerciseProgress; make?: ExerciseProgress };
  milestones?: Record<string, ExerciseProgress>;   // T-073: a project's milestones, by id
  quiz?: Record<string, QuizAnswer>; // by question id (lesson.quiz); optional, added by T-021
  scratch?: string;                  // the scratchpad of a lesson with nothing to run; missing = starter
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
interface QuizAnswer {
  answer: string;                    // what the learner typed or chose last
  tries: number;                     // answers judged, the right one included (1 + right = first time)
  right: boolean;                    // the last judged answer was right
  revealed: boolean;                 // the learner had the answer shown after a wrong try
}
```

`review` (T-009), `quiz` and `scratch` (T-021), `files` (T-071), `milestones` (T-073), `sprites`
(T-074) and `charsets` (T-075) are optional fields added to version 1 (ADR-0013): data without them is valid, and an app
that predates them drops them on load.

**Files of an exercise (T-071, ADR-0019).** `type Files = Record<string, string>`: file name → text
of every editable file of the exercise **except the entry file** (the starter, whose text is
`code[step]`), in tab order. Missing means the exercise's other starter files (`files` in the lesson),
unchanged; `{}` means the learner deleted them all. It is removed again when the learner's files
equal the starters (same names, order and text). Read-only library files and the open tab are never
stored. A one-file exercise never has it, so every document written before T-071 means the same
(test: "loads a version 1 document as the app before T-071 wrote it" in `progress.test.ts`).

**Projects (T-073, ADR-0021).** A project lesson keeps its one set of files where a Make
exercise's are: the entry file's text in `code.make`, the others in `files.make`, with the same
rules. `milestones[id]` holds each milestone's test runs like an exercise's: `attempts` counts the
runs of its tests, `passed` stays true once they all passed, `results` are the latest. Hint indexes
refer to the milestone's `hints`. `exercises.make` counts "Assemble & run" attempts and is `passed`
once every milestone has passed; `done` is then `["make"]`.

## Rules the app applies

- A reading step (Recall, Learn) is done when the learner presses Continue; Predict when every
  prediction is locked in with a number (`40`, `$28`, `%101`); Run, Modify and Make when all their
  checks pass. A step with quiz questions also needs each of them **settled**: answered right, or
  its answer shown. A reading step is marked done as soon as its last question is settled.
- A lesson is complete when every exercise has passed and every quiz question is settled; a lesson
  without exercises (0.1) when its quiz is; a project when every milestone has passed.
- Quiz questions are shown one at a time and judged with `checkAnswer` when the learner presses
  Check (or Enter, or picks a choice). An answer not written in the notation the question asks for
  (`$05` for "in decimal") is not judged and does not count as a try. A wrong answer can be tried
  again; after one wrong try the answer can be shown. Settled answers cannot change. The text
  being typed is saved too, so nothing is lost on reload.
- In a lesson without exercises the editor is a scratchpad (`scratch.asm`): it assembles and runs
  like an exercise (behind the BASIC stub, from `$0810`), and nothing checks it. In other lessons,
  Recall, Learn and Predict show the next exercise's program (normally Run's).
- The machine's value for a prediction is shown only for a locked guess, after the Run program ran.
- Hints are offered one at a time in `hintsFor` order (keyed to a failing check or a reported
  diagnostic first, then general ones); a revealed hint stays revealed.
- Review (ADR-0015, `src/course/review.ts`): a lesson's review questions are due once the lesson
  is complete (so, since T-021, only after its quiz is settled too); a question never answered has no card. A right answer moves the card up one box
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
