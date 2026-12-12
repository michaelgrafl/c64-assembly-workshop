# The assembler

`src/assembler/` turns 6502 assembly source into bytes, a listing for the editor gutter, a map
from addresses to source lines for the debugger, and diagnostics written for beginners. It is pure
TypeScript (no DOM, no Node APIs) and runs in the browser and in Node tests. API:
`docs/architecture.md`.

## Compatibility with 64tass

The accepted syntax is a subset of 64tass (ADR-0006): a program this assembler accepts should
produce the same bytes as

```sh
64tass -a main.asm -o main.prg
```

`-a` (`--ascii`) matters: it is the mode the 64tass manual recommends for ASCII/UTF-8 sources, and
it decides how text and character constants are encoded (see [Text](#text-and-encodings)). The
reference is the 64tass v1.60 manual, <https://tass64.sourceforge.net/>. Where 64tass behaviour is
surprising for a beginner, this assembler rejects the construct with an explanation instead of
copying it.

`src/assembler/tass64.test.ts` assembles a sample program that uses every feature and, if
`64tass` is on the PATH, compares the result byte for byte. Without 64tass the comparison is
skipped with a message.

## Lines

```
label:  mnemonic operand   ; comment
```

Every part is optional. Comments start with `;`. Indentation does not matter for instructions and
directives: `lda #1` may start in the first column.

## Labels and constants

| Form | Meaning |
|---|---|
| `loop` (first column) or `loop:` (anywhere) | A label: the current address. |
| `loop: lda #0` / `loop lda #0` | A label in front of an instruction or directive. |
| `WIDTH = 40` | A constant. Constants cannot be changed later. |
| `_skip` | A local label (see below). |

- Names start with a letter or `_` and contain letters, digits and `_`. Instruction names
  (`lda`, `inx`, ...), the register names `a`, `x`, `y`, and names starting with `__` are not
  allowed.
- Labels and constants can be used before they are defined (forward references).
- **Case.** A name must be written with the same capitals everywhere, and two names may not differ
  only in case (`loop` and `Loop`). 64tass ignores case by default and treats it as significant
  with `-C`; this rule makes both behave the same.
- **Local labels** start with `_`. They belong to the nearest plain code label above them, so the
  same local name can be reused under each routine:

  ```
  clear:  ldx #0
  _loop:  sta $0400,x     ; this is clear._loop
          inx
          bne _loop
  fill:   ldx #0
  _loop:  ...             ; this is fill._loop
  ```

  As in 64tass, only a label that stands alone or in front of an instruction starts a new scope.
  A label in front of a directive (`table: .byte 1, 2`) or a constant does not. In the `labels`
  output, locals appear as `clear._loop`.

## Setting the address

`* = $0810` sets the address where the following code and data go. A program must set it before
its first label, instruction or data. It may be set several times; the parts may not overlap.

## Values and expressions

| Form | Example | Notes |
|---|---|---|
| Decimal | `53280` | Leading zeros are allowed and still decimal. |
| Hex | `$d020` | Upper or lower case digits. |
| Binary | `%00010000` | |
| Character | `'a'`, `"a"` | One character, encoded like `.text` would encode it. |
| Current address | `*` | The address at the start of the line, e.g. `bne *`. |
| Label or constant | `loop`, `WIDTH` | |

Operators, from tightest to loosest:

1. `-x` (negate), `( )` (grouping)
2. `*`, `/` (division rounds down: `7/2` is 3)
3. `+`, `-`
4. `<x` (low byte), `>x` (high byte)

`<` and `>` apply to everything to their right: `<label+1` is the low byte of `label+1`, as in
64tass. They are only allowed at the start of a value or right after `(`; elsewhere
(`1 + <label`) the assembler asks for parentheses.

Values used as bytes must be 0-255, words 0-65535, addresses $0000-$ffff. Negative values are
rejected even where 64tass would accept them (`lda #-1`); write the byte (`lda #$ff`).

## Instructions

All 56 official NMOS 6502 instructions, every official addressing mode, no illegal opcodes.
Mnemonics and the registers `a`, `x`, `y` may be upper or lower case.

| Mode | Syntax | Example |
|---|---|---|
| Implied | `mnemonic` | `inx` |
| Accumulator | `mnemonic` or `mnemonic a` | `asl`, `asl a` |
| Immediate | `#value` | `lda #$01` |
| Zero page / absolute | `address` | `sta $d020` |
| Indexed | `address,x`, `address,y` | `sta $0400,x` |
| Indirect (jmp only) | `(address)` | `jmp ($0314)` |
| Indexed indirect | `(zp,x)` | `lda ($fb,x)` |
| Indirect indexed | `(zp),y` | `lda ($fb),y` |
| Relative (branches) | `label` | `bne loop` |

- **Zero page** is chosen automatically from the value: if the address is $00-$ff and the
  instruction has a zero-page form, the shorter form is used, however the number was written
  (`lda $0012` is zero page, as in 64tass). This also works when the label is defined later.
- **No spaces around the index comma**: write `$0400,x`. 64tass only recognises the index register
  when it directly follows the comma, so `$0400, x` is an error.
- An operand that starts with `(` is indirect. To calculate an address, don't start with a bracket:
  `2*(a+b)`, not `(a+b)*2`.
- Branches reach 128 bytes back or 127 forward, counted from the next instruction. 64tass only
  turns long branches into `jmp` with `--long-branch`; here a branch that is too far is an error
  that says how far it is and how to rewrite it.

## Directives

| Directive | Example | Emits |
|---|---|---|
| `.byte` | `.byte 1, $ff, 'a', <addr` | One byte per value (0-255). |
| `.word` | `.word start, $d020` | Two bytes per value, low byte first (0-65535). |
| `.text` | `.text "hello", 'world'` | The encoded characters of each string. Numbers are not allowed here; use `.byte`. |
| `.fill` | `.fill 40, $20` | `count` copies of the byte. |
| `.fill` | `.fill 2` | Reserves `count` bytes without emitting anything (zero in the `.prg` if more output follows). |
| `.enc` | `.enc "screen"` | Switches the text encoding for what follows: `"none"` or `"screen"`. |
| `.include` | `.include "lib/screen.asm"` | The lines of another file, here. |

Directive names are case-insensitive. Quotes inside a string are written twice:
`.text 'it''s'`.

**`.include`** paths are relative to the including file (`..` and `.` work). Each file may be
included once; including a file from itself (directly or not) is an error.

### Text and encodings

Text and character constants are encoded as `64tass -a` does, from the tables "Built-in Unicode
to PETSCII translation table" and "... screen code translation table" in the 64tass manual:

| Characters | `"none"` (default, PETSCII) | `"screen"` (screen codes) |
|---|---|---|
| space ! " # ... 0-9 ... ? | $20-$3f | $20-$3f |
| @ | $40 | $00 |
| a-z | $41-$5a | $01-$1a |
| A-Z | $c1-$da | $41-$5a |
| [ ] | $5b $5d | $1b $1d |
| £ π ← ↑ | $5c $ff $5f $5e | $1c $5e $1f $1e |

So **lower-case** text gives the normal capital letters of the C64's default (upper case and
graphics) character set: in screen code, `"hello"` becomes $08 $05 $0c $0c $0f, which that set
shows as HELLO, and `A` becomes $41, which it shows as a graphics symbol (screen code table:
<https://sta.c64.org/cbm64scr.html>; in the 64tass tables ♠ maps to the same code as `A`). The
assembler warns about capital letters in text. Other characters, including 64tass's `{name}`
escape sequences, are errors: store such codes with `.byte`.

The encoding starts as `"none"` and carries over into and out of included files.

## Output

See `AssembleResult` in `src/assembler/types.ts`.

- `prg`: 2-byte load address, then everything from the lowest to the highest emitted address, gaps
  filled with zero, the same as 64tass's default CBM output. Reserved space (`.fill n`) at the very
  start or end is not included. Null when there are errors or no output.
- `segments`: the output as contiguous runs.
- `listing`: one entry per source line of every file, in assembly order (an included file's lines
  appear where it is included): the address, the bytes, and for instructions the mnemonic; for
  constants the value. Filled in as far as possible even when there are errors.
- `labels`: every label and constant.
- `addressToLine`: every emitted byte's address mapped to the file and line that emitted it.

## BASIC stub

`basicStub(sysAddress, lineNumber = 10)` returns source for the BASIC line `10 SYS <sysAddress>`
at $0801, written with `* =`, `.word`, `.byte` and `.text`, so a loaded program starts with `RUN`:

```ts
const source = basicStub(0x0810) + lessonSource; // lessonSource starts with `* = $0810`
```

The stub ends at `basicStubEnd(sysAddress)` ($080d for a 4-digit address). Layout from C64-Wiki,
"BASIC token" (<https://www.c64-wiki.com/wiki/BASIC_token>): next-line pointer, line number, the
SYS token $9e, the address in PETSCII digits, a zero byte, and a zero pointer that ends the
program.

## Diagnostics

Each diagnostic has a `severity`, a stable `code`, a `message` saying what is wrong, usually a
`hint` saying what to try, and a 1-based `line`, `column` and exclusive `endColumn`.

| Code | When |
|---|---|
| `file-not-found` | Entry or included file missing (suggests a close file name). |
| `include-cycle`, `include-repeated` | A file includes itself, or is included twice. |
| `unexpected-character`, `unterminated-string`, `syntax` | The line can't be read. |
| `unknown-instruction` | Not a mnemonic; suggests the nearest one (`lad` → `lda`). |
| `unknown-directive` | Not a directive; suggests the nearest supported one. |
| `unsupported-directive` | A real 64tass directive this assembler leaves out, with an alternative. |
| `unsupported-syntax` | 64tass syntax left out on purpose: anonymous labels, `:=`, `@w`, `<` mid-expression, `#+`. |
| `space-in-index` | `$0400, x`. |
| `undefined-symbol` | Suggests a close name; explains local-label scope when relevant. |
| `symbol-case` | `loop` used, `Loop` defined. |
| `duplicate-symbol` | Defined twice, or two names differing only in case. |
| `reserved-name` | Instruction or register name used as a label. |
| `division-by-zero`, `negative-value`, `value-out-of-range`, `number-too-large` | Bad values. |
| `bad-string`, `unencodable-character` | Empty or multi-character constants, characters the encoding lacks. |
| `bad-addressing-mode` | The instruction has no such mode; lists the forms it does have. |
| `needs-zero-page` | `(ptr),y` / `(ptr,x)` / `stx addr,y` with an address above $ff. |
| `branch-out-of-range` | Says how far the target is and suggests an inverted branch over a `jmp`. |
| `no-origin` | Code or a label before the first `* =`. |
| `address-overflow`, `overlap` | Output past $ffff, or two parts writing the same address. |
| `unstable` | Label values never settle (e.g. a `.fill` sized by a label after it). |
| `missing-hash` (warning) | `lda 40`: a decimal number, character or decimal constant used as an address by an instruction that has an immediate mode. Writing the address in hex silences it. |
| `uppercase-text` (warning) | Capital letters in text or a character constant. |
| `jmp-indirect-bug` (warning) | `jmp ($xxff)`: the NMOS 6502 reads the high byte from $xx00. |

## How it works

1. **Parse** every line once, following `.include`s in order. Each line becomes an optional label
   plus a statement. The text encoding and the local-label scope are fixed per line here.
2. **Lay out** in passes. Each pass walks all lines, assigns addresses and evaluates expressions,
   using values from the previous pass for symbols not yet seen. Unknown values assume the long
   (absolute) form. Passes repeat until no symbol changes; after 8 passes instructions may grow but
   no longer shrink, which guarantees an end. The stable pass provides bytes and diagnostics.
3. **Collect** the listing, address map, segments and `.prg`.

The opcode table (`opcodes.ts`) was generated from <https://www.masswerk.at/6502/6502_instruction_set.html>
and checked against the 64tass manual's opcode table; `opcodes.test.ts` checks all 151 opcodes.

## Not supported

Macros, conditionals, scopes (`.proc`, `.block`), anonymous `+`/`-` labels, variables (`:=`,
`.var`), `.binary`, `.null`/`.ptext`/`.shift`, 24/32-bit data, custom encodings and escape
sequences, `%` (modulo) and the other 64tass operators (`& | ^ << >> ** ~ ..` and comparisons),
illegal opcodes, long branches. Each gives a clear error rather than a guess.
