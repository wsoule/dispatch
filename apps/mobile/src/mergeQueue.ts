import type { MergeQueueEntry } from '@dispatch/client';

import type { Tone } from './theme';

// How the Review tab reads a merge-queue entry: its chip, its line of text,
// and which of the queue's controls apply to it. No React here, so tests can
// pin it down; app/(tabs)/review.tsx only draws it.

type QueueState = MergeQueueEntry['state'];

/** Where a queued merge stands, as a chip: amber when it is stuck on
 *  something, blue while it moves, green or red once it lands. */
const QUEUE_TONE: Record<QueueState, Tone> = {
  queued: 'blue',
  'waiting-blockers': 'amber',
  'blocked-environment': 'amber',
  'waiting-github': 'blue',
  rebasing: 'blue',
  verifying: 'blue',
  merging: 'blue',
  merged: 'green',
  failed: 'red',
};

const QUEUE_TEXT: Record<QueueState, string> = {
  queued: 'Queued to merge',
  'waiting-blockers': 'Waiting for the work it builds on',
  'blocked-environment': 'Held: your checkout cannot take a merge right now',
  'waiting-github': 'Waiting on GitHub',
  rebasing: 'Rebasing',
  verifying: 'Running checks',
  merging: 'Merging',
  merged: 'Merged',
  failed: 'Merge failed',
};

/** States the queue is not working on this moment. The daemon refuses to
 *  drop the entry it is processing, so only these offer Remove. */
const WAITING: ReadonlySet<QueueState> = new Set([
  'queued',
  'waiting-blockers',
  'blocked-environment',
  'waiting-github',
]);

export const queueTone = (entry: MergeQueueEntry): Tone =>
  QUEUE_TONE[entry.state];

/**
 * One line for an entry: the state in words, the checks' progress while
 * verifying ("Running checks: 2 of 4 passed"), and why it is held or failed.
 */
export function queueText(entry: MergeQueueEntry): string {
  let text = QUEUE_TEXT[entry.state];
  const steps = entry.steps ?? [];
  if (entry.state === 'verifying' && steps.length > 0) {
    const passed = steps.filter((s) => s.status === 'passed').length;
    text = `${text}: ${passed} of ${steps.length} passed`;
  }
  if (entry.reason !== undefined && entry.reason !== '')
    text = `${text}: ${entry.reason}`;
  if (entry.conflicts !== undefined && entry.conflicts.length > 0)
    text = `${text}\nConflicts in ${entry.conflicts.join(', ')}`;
  return text;
}

/** True when Remove from queue can work: the entry is waiting, not in hand. */
export const canRemove = (entry: MergeQueueEntry): boolean =>
  WAITING.has(entry.state);

/** True when "Try again" helps: held on the checkout, which nothing tells
 *  the daemon was cleaned up. */
export const canRecheck = (entry: MergeQueueEntry): boolean =>
  entry.state === 'blocked-environment';
