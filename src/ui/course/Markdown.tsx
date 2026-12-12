// Lesson text and hints are Markdown, written by us and bundled with the app (ADR-0014).
import { marked } from 'marked';
import { useMemo } from 'react';

export function Markdown({ text, inline = false }: { text: string; inline?: boolean }) {
  const html = useMemo(
    () =>
      inline ? marked.parseInline(text, { async: false }) : marked.parse(text, { async: false }),
    [text, inline],
  );
  return inline ? (
    <span className="md" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
  );
}
