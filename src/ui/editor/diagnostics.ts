// Assembler diagnostics → CodeMirror lint diagnostics (squiggles and hover messages).
import type { Diagnostic as LintDiagnostic } from '@codemirror/lint';
import type { Text } from '@codemirror/state';
import type { Diagnostic } from '../../assembler';

export function toLintDiagnostics(
  diagnostics: readonly Diagnostic[],
  file: string,
  doc: Text,
): LintDiagnostic[] {
  const out: LintDiagnostic[] = [];
  for (const d of diagnostics) {
    if (d.file !== file || d.line < 1 || d.line > doc.lines) continue;
    const line = doc.line(d.line);
    const from = Math.min(line.from + Math.max(0, d.column - 1), line.to);
    const to = Math.max(from, Math.min(line.from + Math.max(0, d.endColumn - 1), line.to));
    out.push({
      from,
      to,
      severity: d.severity,
      source: d.code,
      message: d.hint ? `${d.message}\n${d.hint}` : d.message,
    });
  }
  return out;
}
