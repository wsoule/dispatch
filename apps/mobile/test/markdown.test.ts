import { describe, expect, test } from 'bun:test';

import { parseInline, parseMarkdown, plain } from '../src/markdown';

describe('a reply in Markdown', () => {
  test('reads a table, with bold and dashes in it', () => {
    const [title, table] = parseMarkdown(
      [
        "**What's in Linear**",
        '',
        '| Project | Issues | Milestones |',
        '|---|---:|:---|',
        '| Mobile app | 14 | 6 (M0–M5) |',
        '| **No project** | 156 |',
      ].join('\n')
    );
    expect(title).toEqual({
      kind: 'paragraph',
      spans: [{ text: "What's in Linear", bold: true }],
    });
    if (table?.kind !== 'table') throw new Error('no table');
    expect(table.head.map(plain)).toEqual(['Project', 'Issues', 'Milestones']);
    expect(table.rows.map((row) => row.map(plain))).toEqual([
      ['Mobile app', '14', '6 (M0–M5)'],
      ['No project', '156', ''],
    ]);
  });

  test('reads lists straight after a line, nested and numbered', () => {
    const blocks = parseMarkdown(
      '**Next**\n- **Timeline:** none\n  wrapped\n  - inner\n1. first\n2) second\n- [x] done'
    );
    expect(blocks.map((b) => b.kind)).toEqual([
      'paragraph',
      'item',
      'item',
      'item',
      'item',
      'item',
    ]);
    expect(
      blocks.flatMap((b) =>
        b.kind === 'item' ? [[b.depth, b.marker, plain(b.spans)]] : []
      )
    ).toEqual([
      [0, '•', 'Timeline: none wrapped'],
      [1, '•', 'inner'],
      [0, '1.', 'first'],
      [0, '2.', 'second'],
      [0, '☑', 'done'],
    ]);
  });

  test('keeps code as written, even before its fence closes', () => {
    expect(parseMarkdown('```ts\nconst a = **b**;\n\n  - x')).toEqual([
      { kind: 'code', text: 'const a = **b**;\n\n  - x' },
    ]);
    expect(parseMarkdown('```\na\n```\nafter').map((b) => b.kind)).toEqual([
      'code',
      'paragraph',
    ]);
  });

  test('reads headings, quotes and rules', () => {
    expect(
      parseMarkdown('## Title ##\n> one\n> two\n\n---').map((b) =>
        'spans' in b ? `${b.kind}:${plain(b.spans)}` : b.kind
      )
    ).toEqual(['heading:Title', 'quote:one two', 'rule']);
  });

  test('joins soft breaks and keeps forced ones', () => {
    const [block] = parseMarkdown('one\ntwo  \nthree');
    expect(block?.kind === 'paragraph' ? plain(block.spans) : '').toBe(
      'one two\nthree'
    );
  });
});

describe('inline Markdown', () => {
  test('nests marks and opens only web links', () => {
    expect(
      parseInline('a **b `c*d` _e_** [f](https://x.dev/a_(b)) [g](src/a.ts)')
    ).toEqual([
      { text: 'a ' },
      { text: 'b ', bold: true },
      { text: 'c*d', bold: true, code: true },
      { text: ' ', bold: true },
      { text: 'e', bold: true, italic: true },
      { text: ' ' },
      { text: 'f', href: 'https://x.dev/a_(b)' },
      { text: ' ' },
      { text: 'g' },
    ]);
  });

  test('leaves ordinary symbols alone', () => {
    for (const text of [
      '2 * 3 * 4',
      'snake_case_name and __init__x',
      'half **written',
      'an `open code',
      'a [link](not closed',
      '',
    ]) {
      expect(plain(parseInline(text))).toBe(text);
      expect(parseInline(text).every((s) => Object.keys(s).length === 1)).toBe(
        true
      );
    }
    expect(plain(parseInline('\\*not\\*'))).toBe('*not*');
  });

  test('stays quick on a long hostile line', () => {
    const start = performance.now();
    parseInline('*a _b **c `'.repeat(400));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
