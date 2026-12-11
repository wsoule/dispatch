import type { ApiClient } from '@dispatch/client';

import type { Tone } from './theme';

// Reading Docs on the phone: a doc's markdown broken into the few kinds of
// block a phone screen draws differently, and a doc's state as a chip. No
// React here; app/docs.tsx and app/doc/[ref].tsx draw it.

type DocSummary = Awaited<ReturnType<ApiClient['listDocs']>>['docs'][number];

/** One block of a doc as the phone draws it. */
export type DocBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullet'; text: string; depth: number }
  | { kind: 'code'; text: string };

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/;

/**
 * Markdown as blocks. Headings, list items and fenced code keep their shape;
 * consecutive plain lines join into one paragraph, as markdown renders them.
 * Inline marks (`**`, backticks, links) are left as typed: legible as is,
 * and a phone reader is not the place for a full markdown engine.
 */
export function docBlocks(markdown: string): DocBlock[] {
  const blocks: DocBlock[] = [];
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0)
      blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (FENCE.test(line)) {
      flush();
      const code: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i]!)) code.push(lines[i++]!);
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading !== null) {
      flush();
      blocks.push({
        kind: 'heading',
        level: heading[1]!.length,
        text: heading[2]!,
      });
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet !== null) {
      flush();
      blocks.push({
        kind: 'bullet',
        text: bullet[2]!,
        depth: Math.floor(bullet[1]!.replace(/\t/g, '  ').length / 2),
      });
      continue;
    }
    if (line.trim() === '') flush();
    else paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** A doc's state as a chip: unreviewed changes wait on you in amber, a
 *  conflict is red, otherwise its status. */
export function docChip(
  doc: Pick<DocSummary, 'conflicted' | 'unreviewed' | 'status'>
): { label: string; tone: Tone } {
  if (doc.conflicted) return { label: 'Conflict', tone: 'red' };
  if (doc.unreviewed) return { label: 'Unreviewed', tone: 'amber' };
  switch (doc.status) {
    case 'accepted':
      return { label: 'Accepted', tone: 'green' };
    case 'archived':
      return { label: 'Archived', tone: 'gray' };
    case 'draft':
      return { label: 'Draft', tone: 'gray' };
  }
}
