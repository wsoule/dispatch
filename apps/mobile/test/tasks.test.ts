import { describe, expect, test } from 'bun:test';

import {
  authorName,
  draftFromParams,
  taskFromText,
  taskStatus,
  visibleTasks,
} from '../src/tasks';

describe('a task from typed text', () => {
  test('takes the first line as the title and the rest as the description', () => {
    expect(
      taskFromText('Fix the flaky merge-queue test\n\nIt fails one run in ten.')
    ).toEqual({
      ok: true,
      input: {
        title: 'Fix the flaky merge-queue test',
        description: 'It fails one run in ten.',
      },
    });
  });

  test('sends no description for a one-line task', () => {
    expect(taskFromText('  Rename the Mac tab  \n\n')).toEqual({
      ok: true,
      input: { title: 'Rename the Mac tab' },
    });
  });

  test('skips leading blank lines and a note heading or bullet', () => {
    const result = taskFromText('\n\n# Upgrade Expo\n- check the camera');
    expect(result).toEqual({
      ok: true,
      input: { title: 'Upgrade Expo', description: '- check the camera' },
    });
    expect(taskFromText('• Tidy the run log')).toEqual({
      ok: true,
      input: { title: 'Tidy the run log' },
    });
  });

  test('cuts a long first line at a word and keeps it whole below', () => {
    const line = `Make the ${'very '.repeat(40)}long title fit`;
    const result = taskFromText(`${line}\nmore`);
    if (!result.ok) throw new Error(result.error);
    expect(result.input.title.length).toBeLessThanOrEqual(120);
    expect(result.input.title.endsWith('very…')).toBe(true);
    expect(result.input.description).toBe(`${line}\n\nmore`);
  });

  test('refuses nothing but whitespace', () => {
    expect(taskFromText(' \n\t\n')).toEqual({
      ok: false,
      error: 'Write what the task is first.',
    });
  });

  test('reads Windows and old Mac line endings', () => {
    expect(taskFromText('Title\r\nBody\rMore')).toEqual({
      ok: true,
      input: { title: 'Title', description: 'Body\nMore' },
    });
  });
});

describe('the New task form from a link', () => {
  test('puts a shared page title first and its address below', () => {
    expect(
      draftFromParams({
        title: 'Checkout crashes on Safari',
        url: 'https://example.com/bug/12',
      })
    ).toBe('Checkout crashes on Safari\n\nhttps://example.com/bug/12');
  });

  test('takes plain shared text, and drops a repeated part', () => {
    expect(draftFromParams({ text: 'Look at this' })).toBe('Look at this');
    expect(
      draftFromParams({ text: 'https://a.example', url: 'https://a.example' })
    ).toBe('https://a.example');
  });

  test('ignores repeated params and anything it does not know', () => {
    expect(draftFromParams({ text: ['a', 'b'], dispatch: 'now' })).toBe('');
  });

  test('keeps what a link may fill in to a readable draft', () => {
    expect(draftFromParams({ text: 'x'.repeat(10_000) }).length).toBe(4000);
  });
});

type Item = Parameters<typeof visibleTasks>[0][number];

function item(over: Partial<Item['meta']>): Item {
  return {
    meta: {
      id: 't-1',
      title: 'A task',
      status: 'ready',
      kind: 'task',
      parent: null,
      milestone: null,
      blockedBy: [],
      labels: [],
      priority: 'none',
      assignee: 'none',
      created: '2026-11-01T00:00:00.000Z',
      updated: '2026-11-01T00:00:00.000Z',
      external: null,
      selfReview: false,
      writes: [],
      ...over,
    } as Item['meta'],
  };
}

describe('browsing tasks', () => {
  const tasks = [
    item({ id: 't-1', title: 'Draft idea', status: 'draft' }),
    item({ id: 't-2', title: 'Fix login', status: 'review', labels: ['auth'] }),
    item({ id: 't-3', title: 'Old work', status: 'landed' }),
    item({
      id: 't-4',
      title: 'Newer ready',
      status: 'ready',
      updated: '2026-11-05T00:00:00.000Z',
    }),
    item({ id: 't-5', title: 'Older ready', status: 'ready' }),
    item({ id: 'm-1', title: 'Milestone', status: 'ready', kind: 'milestone' }),
  ];
  const ids = (list: Item[]) => list.map((t) => t.meta.id);

  test('shows open work in board order, newest first, without containers', () => {
    expect(ids(visibleTasks(tasks, 'open', ''))).toEqual([
      't-2',
      't-4',
      't-5',
      't-1',
    ]);
  });

  test('keeps landed and dropped work under Done', () => {
    expect(ids(visibleTasks(tasks, 'done', ''))).toEqual(['t-3']);
    expect(visibleTasks(tasks, 'all', '')).toHaveLength(5);
  });

  test('matches every word of a search against title, id and labels', () => {
    expect(ids(visibleTasks(tasks, 'all', 'AUTH fix'))).toEqual(['t-2']);
    expect(ids(visibleTasks(tasks, 'all', 't-3'))).toEqual(['t-3']);
    expect(visibleTasks(tasks, 'all', 'nothing like it')).toEqual([]);
  });

  test('reads a status as a chip, and a made-up one as written', () => {
    expect(taskStatus('review')).toEqual({ label: 'Review', tone: 'green' });
    expect(taskStatus('blocked-on-legal')).toEqual({
      label: 'Blocked-on-legal',
      tone: 'gray',
    });
  });

  test('names a comment author without passing an agent off as a person', () => {
    expect(authorName('human:wyat')).toBe('wyat');
    expect(authorName('agent:wyat/claude')).toBe('Agent wyat/claude');
  });
});
