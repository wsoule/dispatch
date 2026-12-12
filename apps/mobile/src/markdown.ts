// The Overseer's replies, read as Markdown without React: the parts a chat
// reply uses (headings, lists, tables, code, quotes, bold, links), and never a
// throw, because a reply is parsed over and over while it is half-written.

export interface Span {
  text: string;
  bold?: true;
  italic?: true;
  strike?: true;
  code?: true;
  /** An http(s) address to open. */
  href?: string;
}

export type Block =
  | { kind: 'paragraph'; spans: Span[] }
  | { kind: 'heading'; level: number; spans: Span[] }
  | { kind: 'item'; depth: number; marker: string; spans: Span[] }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; spans: Span[] }
  | { kind: 'table'; head: Span[][]; rows: Span[][][] }
  | { kind: 'rule' };

const FENCE = /^\s*(```+|~~~+)/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Deepest list level drawn; a phone has no width for more. */
const MAX_DEPTH = 3;

const isDivider = (line: string | undefined): boolean =>
  line !== undefined && line.includes('|') && DIVIDER.test(line);

/** A table row's cells. `\|` and a pipe inside code are part of a cell. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let inCode = false;
  const row = line.trim().replace(/^\|/, '');
  for (let i = 0; i < row.length; i++) {
    const ch = row.charAt(i);
    if (ch === '\\' && row.charAt(i + 1) === '|') {
      cell += '|';
      i++;
    } else if (ch === '|' && !inCode) {
      out.push(cell.trim());
      cell = '';
    } else {
      if (ch === '`') inCode = !inCode;
      cell += ch;
    }
  }
  if (cell.trim() !== '') out.push(cell.trim());
  return out;
}

export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  // The lines of the paragraph or list item being read.
  let open: { lines: string[]; close: (spans: Span[]) => Block } | null = null;
  const flush = () => {
    if (open !== null) blocks.push(open.close(parseInline(joined(open.lines))));
    open = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const fence = FENCE.exec(line)?.[1];
    if (fence !== undefined) {
      flush();
      const body: string[] = [];
      // A fence with no end yet runs to the end of what has been written.
      for (i++; i < lines.length; i++) {
        const next = lines[i] ?? '';
        if (next.trim().startsWith(fence)) break;
        body.push(next);
      }
      blocks.push({ kind: 'code', text: body.join('\n') });
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading !== null) {
      flush();
      blocks.push({
        kind: 'heading',
        level: heading[1]?.length ?? 1,
        spans: parseInline(heading[2] ?? ''),
      });
      continue;
    }
    if (RULE.test(line)) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }
    if (line.includes('|') && isDivider(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: Span[][][] = [];
      for (i += 2; i < lines.length; i++) {
        const next = lines[i] ?? '';
        if (next.trim() === '' || !next.includes('|')) break;
        const row = cells(next);
        // Every row as wide as the head: short ones padded, long ones cut.
        rows.push(head.map((_, at) => parseInline(row[at] ?? '')));
      }
      i--;
      blocks.push({
        kind: 'table',
        head: head.map((cell) => parseInline(cell)),
        rows,
      });
      continue;
    }
    const quote = QUOTE.exec(line);
    if (quote !== null) {
      flush();
      const body = [quote[1] ?? ''];
      for (; i + 1 < lines.length; i++) {
        const next = QUOTE.exec(lines[i + 1] ?? '');
        if (next === null) break;
        body.push(next[1] ?? '');
      }
      blocks.push({ kind: 'quote', spans: parseInline(joined(body)) });
      continue;
    }
    const item = ITEM.exec(line);
    if (item !== null) {
      flush();
      const depth = Math.min(
        MAX_DEPTH,
        Math.floor((item[1] ?? '').replace(/\t/g, '  ').length / 2)
      );
      const raw = item[2] ?? '-';
      const task = /^\[([ xX])\]\s+(.*)$/.exec(item[3] ?? '');
      const bullet = /\d/.test(raw) ? raw.replace(')', '.') : '•';
      const marker = task === null ? bullet : task[1] === ' ' ? '☐' : '☑';
      open = {
        lines: [task === null ? (item[3] ?? '') : (task[2] ?? '')],
        close: (spans) => ({ kind: 'item', depth, marker, spans }),
      };
      continue;
    }
    open ??= { lines: [], close: (spans) => ({ kind: 'paragraph', spans }) };
    open.lines.push(line);
  }
  flush();
  return blocks;
}

/** Lines as one run of text: a break only where the writer forced one. */
function joined(lines: string[]): string {
  return lines
    .map((line, i) =>
      i === lines.length - 1
        ? line.trim()
        : /( {2,}|\\)$/.test(line)
          ? `${line.replace(/( {2,}|\\)$/, '').trim()}\n`
          : `${line.trim()} `
    )
    .join('');
}

type Marks = Omit<Span, 'text'>;

// Each inline mark, tried at every position. Emphasis must hug its text, so
// `2 * 3 * 4` stays as typed, and `_` must stand outside a word, so
// snake_case_names do too.
const INLINE =
  /\\([\\`*_{}[\]()#+\-.!|~>])|(`+)([\s\S]*?[^`])\2(?!`)|\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)|(?<!\w)__(?=\S)([\s\S]*?\S)__(?!\w)|~~(?=\S)([\s\S]*?\S)~~|\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)|(?<!\w)_(?=[^\s_])([^_]*?[^\s_])_(?!\w)|!?\[([^\]]*)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)(?:\s+"[^"]*")?\)/g;

export function parseInline(text: string, marks: Marks = {}): Span[] {
  const out: Span[] = [];
  const push = (part: string) => {
    if (part === '') return;
    const last = out.at(-1);
    // Text either side of an escape reads as one run.
    if (last !== undefined && sameMarks(last, marks)) last.text += part;
    else out.push({ text: part, ...marks });
  };
  let from = 0;
  for (const m of text.matchAll(INLINE)) {
    push(text.slice(from, m.index));
    from = m.index + m[0].length;
    const bold = m[4] ?? m[5];
    const italic = m[7] ?? m[8];
    if (m[1] !== undefined) push(m[1]);
    else if (m[3] !== undefined)
      out.push({ text: m[3].trim(), ...marks, code: true });
    else if (bold !== undefined)
      out.push(...parseInline(bold, { ...marks, bold: true }));
    else if (m[6] !== undefined)
      out.push(...parseInline(m[6], { ...marks, strike: true }));
    else if (italic !== undefined)
      out.push(...parseInline(italic, { ...marks, italic: true }));
    else if (m[9] !== undefined) {
      // Only a web address opens; a file path reads as its words.
      const href = /^https?:\/\//i.test(m[10] ?? '') ? m[10] : undefined;
      out.push(
        ...parseInline(m[9], href === undefined ? marks : { ...marks, href })
      );
    }
  }
  push(text.slice(from));
  return out;
}

function sameMarks(span: Span, marks: Marks): boolean {
  return (
    span.bold === marks.bold &&
    span.italic === marks.italic &&
    span.strike === marks.strike &&
    span.code === marks.code &&
    span.href === marks.href
  );
}

/** What a run of spans says, for measuring a table column. */
export const plain = (spans: Span[]): string =>
  spans.map((span) => span.text).join('');
