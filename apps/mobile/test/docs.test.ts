import { describe, expect, test } from 'bun:test';

import { docBlocks, docChip } from '../src/docs';

describe('a doc read on the phone', () => {
  test('keeps headings, list items and code apart, and joins paragraph lines', () => {
    const md = [
      '# Plan',
      '',
      'First line',
      'second line.',
      '',
      '- one',
      '  - nested',
      '1. numbered',
      '',
      '```ts',
      'const a = 1;',
      '',
      'const b = 2;',
      '```',
      '## Next ##',
    ].join('\r\n');
    expect(docBlocks(md)).toEqual([
      { kind: 'heading', level: 1, text: 'Plan' },
      { kind: 'paragraph', text: 'First line second line.' },
      { kind: 'bullet', text: 'one', depth: 0 },
      { kind: 'bullet', text: 'nested', depth: 1 },
      { kind: 'bullet', text: 'numbered', depth: 0 },
      { kind: 'code', text: 'const a = 1;\n\nconst b = 2;' },
      { kind: 'heading', level: 2, text: 'Next' },
    ]);
  });

  test('keeps an unclosed code fence as code to the end', () => {
    expect(docBlocks('```\nleft open')).toEqual([
      { kind: 'code', text: 'left open' },
    ]);
  });

  test('reads an empty doc as nothing', () => {
    expect(docBlocks('')).toEqual([]);
    expect(docBlocks('\n\n')).toEqual([]);
  });
});

describe('a doc as a chip', () => {
  test('puts a conflict, then unreviewed changes, before its status', () => {
    const doc = {
      conflicted: false,
      unreviewed: false,
      status: 'accepted' as const,
    };
    expect(docChip(doc)).toEqual({ label: 'Accepted', tone: 'green' });
    expect(docChip({ ...doc, unreviewed: true }).label).toBe('Unreviewed');
    expect(docChip({ ...doc, unreviewed: true, conflicted: true }).label).toBe(
      'Conflict'
    );
  });
});
