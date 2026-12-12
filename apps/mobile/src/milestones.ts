import type { MilestoneProgress } from '@dispatch/client';

import type { Tone } from './theme';

// How the phone reads a milestone's fan-out: the session's state as a chip,
// how much of it has landed, what it has spent, and each child's phase. No
// React here; app/milestones.tsx and app/milestone/[id].tsx draw it.

type Phase = MilestoneProgress['children'][number]['phase'];
type Session = NonNullable<MilestoneProgress['session']>;

/** The session as a chip. Never started reads as Not started, in gray. */
export function sessionChip(progress: MilestoneProgress): {
  label: string;
  tone: Tone;
} {
  switch (progress.session?.state) {
    case undefined:
      return { label: 'Not started', tone: 'gray' };
    case 'active':
      return { label: 'Working', tone: 'blue' };
    case 'paused':
      return { label: 'Paused', tone: 'amber' };
    case 'stopped':
      return { label: 'Stopped', tone: 'gray' };
    case 'complete':
      return { label: 'Complete', tone: 'green' };
  }
}

/** Why a session paused, in words; null when it is not paused. */
export function pauseText(session: Session | null): string | null {
  if (session?.state !== 'paused') return null;
  switch (session.pausedReason) {
    case 'budget':
      return 'Paused: it reached its spending limit.';
    case 'runs':
      return 'Paused: it started as many runs as it may.';
    case 'fill-failed':
      return `Paused: it could not start the next task${session.pausedDetail === undefined ? '.' : `: ${session.pausedDetail}`}`;
    default:
      return 'Paused.';
  }
}

const money = (usd: number) => `$${usd.toFixed(2)}`;

/**
 * One line for the fan-out: "3 of 8 landed · 2 live · $4.10 of $20.00".
 * Dropped children count as settled, not as work still to land.
 */
export function progressLine(progress: MilestoneProgress): string {
  const children = progress.children;
  const dropped = children.filter((ch) => ch.phase === 'dropped').length;
  const landed = children.filter((ch) => ch.phase === 'landed').length;
  const parts = [`${landed} of ${children.length - dropped} landed`];
  if (progress.spend.liveCount > 0)
    parts.push(`${progress.spend.liveCount} live`);
  const spent = progress.spend.settledUsd;
  if (spent > 0 || progress.spend.maxSpendUsd !== null)
    parts.push(
      progress.spend.maxSpendUsd === null
        ? money(spent)
        : `${money(spent)} of ${money(progress.spend.maxSpendUsd)}`
    );
  return parts.join(' · ');
}

const PHASE: Record<Phase, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'gray' },
  waiting: { label: 'Waiting', tone: 'gray' },
  queued: { label: 'Queued', tone: 'gray' },
  held: { label: 'Held', tone: 'amber' },
  working: { label: 'Working', tone: 'blue' },
  reviewing: { label: 'Reviewing', tone: 'blue' },
  fixing: { label: 'Fixing', tone: 'blue' },
  'needs-review': { label: 'Review', tone: 'green' },
  capped: { label: 'Capped', tone: 'amber' },
  failed: { label: 'Failed', tone: 'red' },
  blocked: { label: 'Blocked', tone: 'amber' },
  landing: { label: 'Landing', tone: 'blue' },
  landed: { label: 'Landed', tone: 'gray' },
  dropped: { label: 'Dropped', tone: 'gray' },
};

/** A child's phase as a chip, in the desktop's status colours. */
export const phaseChip = (phase: Phase): { label: string; tone: Tone } =>
  PHASE[phase];

/** Milestones with a live session first, then by how much is left. */
export function byActivity(a: MilestoneProgress, b: MilestoneProgress): number {
  const live = Number(b.active) - Number(a.active);
  return live !== 0 ? live : b.children.length - a.children.length;
}
