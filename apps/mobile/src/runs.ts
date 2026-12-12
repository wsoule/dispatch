import type { RunMeta, RunState } from '@dispatch/client';

import type { Tone } from './theme';

const LIVE: ReadonlySet<RunState> = new Set([
  'provisioning',
  'running',
  'awaiting-approval',
]);

export const isLive = (run: RunMeta): boolean => LIVE.has(run.state);

/** Finished and not yet merged, discarded or sent as a PR: the review queue,
 *  by the same rule the desktop app uses for a finished run. */
export const awaitsReview = (run: RunMeta): boolean =>
  run.state === 'finished' && run.reviewedAt === undefined;

export function stateText(run: RunMeta): string {
  switch (run.state) {
    case 'provisioning':
      return 'Starting';
    case 'running':
      if (run.stopRequestedAt !== undefined) return 'Stopping…';
      return run.lastStep?.text ?? 'Working';
    case 'awaiting-approval':
      return 'Waiting for you';
    case 'finished':
      return run.reviewedAt === undefined
        ? 'Ready to review'
        : run.reviewAction === 'discard'
          ? 'Discarded'
          : run.reviewAction === 'pr'
            ? 'Sent as a PR'
            : 'Merged';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'interrupted-dirty':
      return 'Interrupted';
  }
}

/** Live runs first, then the newest. */
export function byRecency(a: RunMeta, b: RunMeta): number {
  const live = Number(isLive(b)) - Number(isLive(a));
  return live !== 0 ? live : b.updatedAt.localeCompare(a.updatedAt);
}

export interface RunStatus {
  label: string;
  tone: Tone;
}

/** A run's state as a one-word chip, in the desktop's status colours: amber
 *  waits on you, blue is live, green is ready to review, red failed, gray
 *  is over. */
export function runStatus(run: RunMeta): RunStatus {
  switch (run.state) {
    case 'provisioning':
      return { label: 'Starting', tone: 'blue' };
    case 'running':
      return {
        label: run.stopRequestedAt === undefined ? 'Live' : 'Stopping',
        tone: 'blue',
      };
    case 'awaiting-approval':
      return { label: 'Needs you', tone: 'amber' };
    case 'finished':
      if (run.reviewedAt === undefined)
        return { label: 'Review', tone: 'green' };
      return {
        label:
          run.reviewAction === 'discard'
            ? 'Discarded'
            : run.reviewAction === 'pr'
              ? 'PR'
              : 'Merged',
        tone: 'gray',
      };
    case 'failed':
      return { label: 'Failed', tone: 'red' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'gray' };
    case 'interrupted-dirty':
      return { label: 'Interrupted', tone: 'amber' };
  }
}

/** Something a person can do to a run from its screen. */
type RunActionId =
  | 'stop'
  | 'cancel'
  | 'merge'
  | 'pr'
  | 'send-back'
  | 'discard'
  | 'archive'
  | 'unarchive';

export interface RunAction {
  id: RunActionId;
  label: string;
  tone: 'primary' | 'plain' | 'danger';
  /** Asked before it happens, with this title; null for an undoable act. */
  confirm: string | null;
}

/**
 * The run screen's buttons for where a run stands, in the order shown. A
 * live run can be stopped (the agent wraps up and commits, so the work stays
 * reviewable) or cancelled outright; once a stop was asked for, only Cancel
 * is left. A finished run waiting on review can be merged, sent as a PR,
 * sent back with a note, or discarded. Any run that is over can be archived
 * out of the Runs list, and brought back.
 */
export function runActions(run: RunMeta): RunAction[] {
  if (isLive(run)) {
    return [
      ...(run.stopRequestedAt === undefined
        ? [
            {
              id: 'stop' as const,
              label: 'Stop',
              tone: 'plain' as const,
              confirm:
                'Stop this run? The agent finishes its step and commits.',
            },
          ]
        : []),
      {
        id: 'cancel',
        label: 'Cancel run',
        tone: 'danger',
        confirm: 'Cancel this run? Its work so far is thrown away.',
      },
    ];
  }
  const actions: RunAction[] = [];
  if (awaitsReview(run)) {
    actions.push(
      {
        id: 'merge',
        label: 'Merge',
        tone: 'primary',
        confirm: 'Queue this run to merge?',
      },
      {
        id: 'pr',
        label: 'Open PR',
        tone: 'plain',
        confirm: 'Push the branch and open a pull request?',
      },
      { id: 'send-back', label: 'Send back', tone: 'plain', confirm: null },
      {
        id: 'discard',
        label: 'Discard',
        tone: 'danger',
        confirm: 'Discard this run’s work?',
      }
    );
  }
  actions.push(
    run.archivedAt === undefined
      ? { id: 'archive', label: 'Archive', tone: 'plain', confirm: null }
      : { id: 'unarchive', label: 'Unarchive', tone: 'plain', confirm: null }
  );
  return actions;
}
