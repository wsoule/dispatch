import type { MergeQueueEntry } from '@dispatch/client';
import { describe, expect, test } from 'bun:test';

import { canRecheck, canRemove, queueText, queueTone } from '../src/mergeQueue';

function entry(over: Partial<MergeQueueEntry>): MergeQueueEntry {
  return {
    runId: 'r-1',
    taskId: 't-1',
    taskTitle: 'Fix the login bug',
    state: 'queued',
    enqueuedAt: '2026-11-06T10:00:00.000Z',
    ...over,
  };
}

describe('the merge queue on the phone', () => {
  test('says how far the checks got while verifying', () => {
    const verifying = entry({
      state: 'verifying',
      steps: [
        { name: 'lint', status: 'passed' },
        { name: 'test', status: 'running' },
        { name: 'build', status: 'pending' },
      ],
    });
    expect(queueText(verifying)).toBe('Running checks: 1 of 3 passed');
    expect(queueTone(verifying)).toBe('blue');
  });

  test('gives the reason and the conflicting files of a failure', () => {
    const failed = entry({
      state: 'failed',
      reason: 'rebase conflicted',
      conflicts: ['src/a.ts', 'src/b.ts'],
    });
    expect(queueText(failed)).toBe(
      'Merge failed: rebase conflicted\nConflicts in src/a.ts, src/b.ts'
    );
    expect(queueTone(failed)).toBe('red');
  });

  test('offers Remove only for entries the queue is not working on', () => {
    expect(canRemove(entry({}))).toBe(true);
    expect(canRemove(entry({ state: 'waiting-github' }))).toBe(true);
    expect(canRemove(entry({ state: 'merging' }))).toBe(false);
    expect(canRemove(entry({ state: 'verifying' }))).toBe(false);
  });

  test('offers Try again only for an entry held on the checkout', () => {
    expect(canRecheck(entry({ state: 'blocked-environment' }))).toBe(true);
    expect(canRecheck(entry({ state: 'waiting-github' }))).toBe(false);
  });
});
