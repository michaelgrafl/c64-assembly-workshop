// Lesson text and hints are Markdown, written by us and bundled with the app (ADR-0014).
import { marked } from 'marked';
import { useMemo, type MouseEvent } from 'react';
import { refFor } from '../../reference';

/**
 * T-078: mark inline code that names an instruction (`lda #$05`) or a memory landmark (`$D020`)
 * with `data-ref`, so a click can open its Reference entry. Code blocks are left alone.
 */
function markRefs(html: string): string {
  return html.replace(
    /(<pre>)?<code>([^<]*)<\/code>/g,
    (all, pre: string | undefined, text: string) => {
      if (pre) return all;
      const ref = refFor(text.replace(/&amp;/g, '&'));
      return ref
        ? `<code data-ref="${ref}" title="Open ${ref} in the Reference tab">${text}</code>`
        : all;
    },
  );
}

export function Markdown({
  text,
  inline = false,
  onRef,
}: {
  text: string;
  inline?: boolean;
  /** T-078: called with the mnemonic or address of a marked code span the learner clicked. */
  onRef?: (ref: string) => void;
}) {
  const html = useMemo(() => {
    const out = inline
      ? marked.parseInline(text, { async: false })
      : marked.parse(text, { async: false });
    return onRef ? markRefs(out) : out;
  }, [text, inline, onRef]);
  const onClick = onRef
    ? (e: MouseEvent) => {
        const el = (e.target as Element).closest?.('code[data-ref]');
        // Selecting text to copy it is not a click on the name.
        if (!el || globalThis.getSelection?.()?.isCollapsed === false) return;
        onRef(el.getAttribute('data-ref')!);
      }
    : undefined;
  return inline ? (
    <span className="md" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className="md" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
