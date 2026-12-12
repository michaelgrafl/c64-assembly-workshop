// The editor gutter that shows, for each source line, the address and the bytes it assembled to.
import { RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state';
import { EditorView, gutter, GutterMarker } from '@codemirror/view';
import type { ListingLine } from '../../assembler';

/** Bytes shown per line before the rest is elided with "…". */
export const MAX_GUTTER_BYTES = 3;

const hex = (n: number, digits: number) => n.toString(16).toUpperCase().padStart(digits, '0');

/**
 * Gutter text per 1-based line of `file`: "0814  9D 00 04" for lines that emit bytes, the
 * address alone for a label on its own line, nothing otherwise.
 */
export function listingLabels(listing: readonly ListingLine[], file: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const l of listing) {
    if (l.file !== file || l.address === null || l.value !== undefined) continue;
    if (l.bytes.length > 0) {
      const shown = [...l.bytes.subarray(0, MAX_GUTTER_BYTES)].map((b) => hex(b, 2)).join(' ');
      out.set(
        l.line,
        `${hex(l.address, 4)}  ${shown}${l.bytes.length > MAX_GUTTER_BYTES ? ' …' : ''}`,
      );
    } else if (l.mnemonic === undefined && !out.has(l.line)) {
      out.set(l.line, hex(l.address, 4));
    }
  }
  return out;
}

class TextMarker extends GutterMarker {
  constructor(readonly text: string) {
    super();
  }
  eq(other: GutterMarker): boolean {
    return other instanceof TextMarker && other.text === this.text;
  }
  toDOM() {
    return document.createTextNode(this.text);
  }
}

/** Replace the gutter contents: line number → text (from listingLabels). */
export const setListing = StateEffect.define<Map<number, string>>();

const listingField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(markers, tr) {
    let next = markers.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setListing)) continue;
      const doc = tr.state.doc;
      const ranges = [...e.value]
        .filter(([line]) => line >= 1 && line <= doc.lines)
        .sort((a, b) => a[0] - b[0])
        .map(([line, text]) => new TextMarker(text).range(doc.line(line).from));
      next = RangeSet.of(ranges);
    }
    return next;
  },
});

export function listingGutter(): Extension {
  return [
    listingField,
    gutter({
      class: 'cm-listing-gutter',
      markers: (view: EditorView) => view.state.field(listingField),
      initialSpacer: () => new TextMarker('0000  00 00 00'),
    }),
  ];
}
