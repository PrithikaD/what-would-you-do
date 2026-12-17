// Turns the essay someone typed in the editor into blocks the page can draw.
// Blank line: new paragraph. "quote" -Name, or lines starting "> ": quotation.
// ==words==: highlighted. [words](https://…): link.
function inline(source) {
  const out = [];
  let last = 0;
  for (const m of source.matchAll(/==(.+?)==|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    out.push({ text: source.slice(last, m.index) });
    out.push(m[1] ? { kind: 'mark', text: m[1] } : { kind: 'link', text: m[2], href: m[3] });
    last = m.index + m[0].length;
  }
  return [...out, { text: source.slice(last) }].filter((s) => s.text);
}

export function readEssay(source) {
  return source.split(/\n\s*\n/).filter((b) => b.trim()).map((block) => {
    const quoted = block.trim().match(/^["“]([\s\S]+)["”]\s*[—–-]\s*([^\n"“”]+)$/);
    if (quoted) return { quote: true, who: quoted[2].trim(), parts: inline(quoted[1].trim().split('\n').join(' ')) };
    const lines = block.trim().split('\n');
    if (!lines.every((l) => l.startsWith('>'))) return { parts: inline(lines.join(' ')) };
    const said = lines.map((l) => l.replace(/^>\s?/, ''));
    const who = /^[—–-]\s+/.test(said.at(-1)) ? said.pop().replace(/^[—–-]\s+/, '') : null;
    return { quote: true, who, parts: inline(said.join(' ')) };
  });
}

// Cuts a block's parts wherever a reader's highlight starts or ends.
// Notes are stored as {block, start, end, text, note}, counting letters from the start of the block.
export function withNotes(parts, notes) {
  let at = 0;
  return parts.map((part) => {
    const from = at;
    const to = at += part.text.length;
    const cuts = new Set([from, to]);
    for (const n of notes) for (const x of [n.start, n.end]) if (x > from && x < to) cuts.add(x);
    const edges = [...cuts].sort((a, b) => a - b);
    const pieces = edges.slice(0, -1).map((start, i) => ({
      text: part.text.slice(start - from, edges[i + 1] - from),
      note: notes.find((n) => n.start <= start && n.end >= edges[i + 1]),
    })).filter((p) => p.text);
    return { ...part, pieces };
  });
}
