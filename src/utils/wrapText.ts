/**
 * Wraps text to a maximum width. Words wrap at spaces; a single word wider than
 * the line (a long URL, a key) is broken by character. Blank lines are kept.
 */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const out: string[] = [];

  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (paragraph.trim() === '') {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(/(?<= )/)) {
      if (measure((line + word).trimEnd()) <= maxWidth) {
        line += word;
        continue;
      }
      if (line) {
        out.push(line.trimEnd());
        line = '';
      }
      let rest = word;
      while (measure(rest.trimEnd()) > maxWidth) {
        let cut = 1;
        while (cut < rest.length && measure(rest.slice(0, cut + 1)) <= maxWidth) cut++;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    out.push(line.trimEnd());
  }
  return out;
}
