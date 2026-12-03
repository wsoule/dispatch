import type { ApiClient, RunMeta } from '@dispatch/client';
import { describe, expect, test } from 'bun:test';

import { boardColumns, type BoardConfig, firstColumn } from '../src/board';

type Task = Awaited<ReturnType<ApiClient['fetchTaskList']>>[number];

const config: BoardConfig = {
  statuses: [
    'draft',
    'ready',
    'working',
    'review',
    'landing',
    'landed',
    'dropped',
  ],
};

function task(id: string, meta: Partial<Task['meta']> = {}): Task {
  return {
    meta: {
      id,
      title: `Task ${id}`,
      status: 'ready',
      kind: 'task',
      parent: null,
      milestone: null,
      blockedBy: [],
      priority: 'none',
      updated: '2026-11-30T00:00:00Z',
      ...meta,
    } as Task['meta'],
  };
}

const run = (id: string, taskId: string, updatedAt: string): RunMeta =>
  ({ id, taskId, updatedAt }) as RunMeta;

describe('the board', () => {
  test('follows the project order and leaves empty columns out', () => {
    const columns = boardColumns(
      [
        task('c', { status: 'landed' }),
        task('a'),
        task('b', { status: 'odd' }),
      ],
      [],
      config
    );
    expect(columns.map((c) => c.label)).toEqual(['Ready', 'Landed', 'Odd']);
  });

  test('shows no containers and no archived tasks', () => {
    const columns = boardColumns(
      [
        task('m', { kind: 'milestone', title: 'Mobile M4' }),
        task('old', { archivedAt: '2026-11-01T00:00:00Z' }),
        task('a', { parent: 'm', priority: 'high' }),
      ],
      [],
      config
    );
    expect(columns.flatMap((c) => c.cards.map((k) => k.detail))).toEqual([
      'a · High · Mobile M4',
    ]);
  });

  test('orders open work by priority and finished work newest first', () => {
    const columns = boardColumns(
      [
        task('low', { priority: 'low' }),
        task('urgent', { priority: 'urgent' }),
        task('older', { status: 'landed', priority: 'urgent' }),
        task('newer', { status: 'landed', updated: '2026-12-01T00:00:00Z' }),
      ],
      [],
      config
    );
    expect(columns.map((c) => c.cards.map((k) => k.id))).toEqual([
      ['urgent', 'low'],
      ['newer', 'older'],
    ]);
  });

  test('counts only unfinished blockers', () => {
    const columns = boardColumns(
      [
        task('a', { blockedBy: ['done', 'open', 'missing'] }),
        task('done', { status: 'landed' }),
        task('open', { status: 'working' }),
      ],
      [],
      config
    );
    expect(columns[0]?.cards[0]?.blockers).toBe(1);
  });

  test('opens a card on its newest run', () => {
    const columns = boardColumns(
      [task('a'), task('b')],
      [
        run('r1', 'a', '2026-11-29T00:00:00Z'),
        run('r2', 'a', '2026-11-30T00:00:00Z'),
      ],
      config
    );
    expect(columns[0]?.cards.map((k) => k.runId)).toEqual(['r2', null]);
  });

  test('opens on work under way, and types a custom status by its config', () => {
    const custom: BoardConfig = {
      statuses: ['Todo', 'Doing', 'Done'],
      statusDefinitions: [
        { name: 'Todo', type: 'unstarted', color: null },
        { name: 'Doing', type: 'started', color: null },
        { name: 'Done', type: 'completed', color: null },
      ],
    };
    const columns = boardColumns(
      [
        task('a', { status: 'Todo', blockedBy: ['c'] }),
        task('b', { status: 'Doing' }),
        task('c', { status: 'Done' }),
      ],
      [],
      custom
    );
    expect(firstColumn(columns)?.status).toBe('Doing');
    expect(columns[0]?.cards[0]?.blockers).toBe(0);
    expect(firstColumn([])).toBeUndefined();
  });
});
