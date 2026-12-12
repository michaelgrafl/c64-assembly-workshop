// Public API of the assembler module. See docs/assembler.md for the accepted syntax.
export { assemble } from './assembler.js';
export { basicStub, basicStubEnd, BASIC_START } from './basicStub.js';
export { OPCODES, MNEMONICS, MODE_SIZE, type Mnemonic, type Mode } from './opcodes.js';
export { DIAGNOSTIC_CODES } from './types.js';
export type {
  AssembleResult,
  Diagnostic,
  DiagnosticCode,
  ListingLine,
  Segment,
  Severity,
  SourceLocation,
} from './types.js';
