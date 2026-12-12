// Mockup helper: renders an assembly listing with light syntax highlighting.
const MN = 'adc|and|asl|bcc|bcs|beq|bit|bmi|bne|bpl|brk|bvc|bvs|clc|cld|cli|clv|cmp|cpx|cpy|dec|dex|dey|eor|inc|inx|iny|jmp|jsr|lda|ldx|ldy|lsr|nop|ora|pha|php|pla|plp|rol|ror|rti|rts|sbc|sec|sed|sei|sta|stx|sty|tax|tay|tsx|txa|txs|tya';
const RE = new RegExp(`(^\\w+:)|\\b(${MN})\\b|(#?\\$[0-9a-fA-F]+|#?%[01]+|#\\d+|\\b\\d+\\b)|(\\.\\w+|^\\s*\\*)`, 'g');
function hl(s) {
  const i = s.indexOf(';');
  const code = (i < 0 ? s : s.slice(0, i)).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const com = i < 0 ? '' : `<span class="com">${s.slice(i).replace(/</g, '&lt;')}</span>`;
  return code.replace(RE, (m, a, b, c, d) =>
    a ? `<span class="lab">${m}</span>` : b ? `<span class="k">${m}</span>` :
    c ? `<span class="num">${m}</span>` : `<span class="dir">${m}</span>`) + com;
}
// lines: [addrAndBytes, source, cssClass, cycles] or {note: html}
function listing(id, lines, showAddr = true) {
  let n = 0;
  document.getElementById(id).innerHTML = lines.map(l => {
    if (l.note) return `<div class="note">${l.note}</div>`;
    n++;
    const [a, src, cls = '', cy = ''] = l;
    return `<div class="ln ${cls}"><span class="n">${n}</span>` +
      (showAddr ? `<span class="a">${a}</span>` : '') +
      `<span>${hl(src)}</span>${cy ? `<span class="cy">${cy}</span>` : ''}</div>`;
  }).join('');
}
