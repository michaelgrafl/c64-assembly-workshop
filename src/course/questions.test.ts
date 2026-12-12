import { describe, expect, it } from 'vitest';
import { LessonError, parseLesson } from './parse';
import { answerText, checkAnswer, readNumber } from './questions';

const DIR = 'content/module-0/0.9-quiz-lesson';

function parse(front: string, body: string) {
  return parseLesson(DIR, { 'lesson.md': `---\n${front}\n---\n${body}` });
}

function problems(front: string, body: string): string[] {
  try {
    parse(front, body);
  } catch (e) {
    if (e instanceof LessonError) return e.issues;
    throw e;
  }
  return [];
}

const QUIZ = `title: Numbers
quiz:
  learn:
    - id: ff
      question: What is $FF in decimal?
      answer: 255
      notation: decimal
    - id: forty
      question: 40 in hex?
      answer: $28
      notation: hex
    - id: bits
      question: Which is a byte?
      choices: [4 bits, 8 bits, 16 bits]
      answer: 8 bits
      explain: Eight.
review:
  - id: store
    question: Which instruction stores A?
    answer: sta
  - id: border
    question: Write the instruction that stores A in the border colour register.
    answer: [sta $d020, sta 53280]
  - id: addr
    question: Where does screen memory start?
    answer: $0400`;

const BODY = '## Learn\n\nText.\n';

describe('questions', () => {
  it('parses a lesson with a quiz and no exercises', () => {
    const l = parse(QUIZ, BODY);
    expect(l.exercises).toEqual({});
    expect(l.quiz.learn!.map((q) => q.id)).toEqual(['ff', 'forty', 'bits']);
    expect(l.quiz.learn![0]!.answer).toEqual({
      kind: 'number',
      value: 255,
      notation: 'decimal',
      format: 'decimal',
    });
    expect(l.quiz.learn![2]!.answer).toEqual({
      kind: 'choice',
      choices: ['4 bits', '8 bits', '16 bits'],
      correct: 1,
    });
    expect(l.review.map((q) => q.answer.kind)).toEqual(['text', 'text', 'number']);
    expect(l.review[2]!.answer).toMatchObject({ value: 0x400, format: 'hex' });
  });

  it('checks answers', () => {
    const l = parse(QUIZ, BODY);
    const [ff, forty, bits] = l.quiz.learn!;
    const [store, border, addr] = l.review;
    expect(checkAnswer(ff!, '255')).toBe(true);
    expect(checkAnswer(ff!, '$ff')).toBe(false); // must be written in decimal
    expect(checkAnswer(forty!, '28')).toBe(true); // hex without $
    expect(checkAnswer(forty!, '$28')).toBe(true);
    expect(checkAnswer(forty!, '40')).toBe(false);
    expect(checkAnswer(bits!, '8 bits')).toBe(true);
    expect(checkAnswer(store!, ' STA ')).toBe(true);
    expect(checkAnswer(border!, 'STA  $D020')).toBe(true);
    expect(checkAnswer(border!, 'sta 53280')).toBe(true);
    expect(checkAnswer(addr!, '1024')).toBe(true); // no notation: any notation
    expect(checkAnswer(addr!, '$0400')).toBe(true);
    expect(answerText(forty!)).toBe('$28');
    expect(answerText(addr!)).toBe('$0400');
    expect(answerText(border!)).toBe('sta $d020');
  });

  it('reads numbers in a notation', () => {
    expect(readNumber('1010 0101', 'binary')).toBe(0xa5);
    expect(readNumber('%10100101', 'binary')).toBe(0xa5);
    expect(readNumber('$A5', 'binary')).toBeNull();
    expect(readNumber('a5', 'hex')).toBe(0xa5);
    expect(readNumber('a5')).toBeNull();
  });

  it('validates questions strictly', () => {
    expect(
      problems(
        `title: T
quiz:
  learn:
    - { id: a, question: Q, choices: [x, y], answer: z }
    - { id: a, question: Q, answer: 1, notation: octal }
  run:
    - { id: b, question: Q, answer: 1, explian: x }
review:
  - { id: c, question: Q, answer: lda, notation: hex }`,
        BODY,
      ),
    ).toEqual([
      'quiz.learn[0].answer: "z" is not one of the choices',
      'quiz.learn[1].notation: expected one of hex, decimal, binary, got string "octal"',
      'quiz.run: there is no "## Run" section to ask it in',
      'quiz.run[0].explian: unknown key (did you mean "explain"?); allowed: id, question, answer, choices, notation, explain',
      'review[0].notation: only for number answers',
    ]);
  });

  it('keeps ids unique across quiz and review', () => {
    expect(
      problems(
        `title: T\nquiz:\n  learn:\n    - { id: a, question: Q, answer: 1 }\nreview:\n  - { id: a, question: Q, answer: 2 }`,
        BODY,
      ),
    ).toEqual(['review[0].id: "a" is used by another question']);
  });

  it('needs exercises or a quiz', () => {
    expect(problems('title: T', BODY)).toEqual([
      'exercises: missing (only a lesson with a quiz can do without exercises)',
    ]);
  });
});
