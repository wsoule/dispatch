import type { Message, RunMeta } from '@dispatch/client';

import { decisionCard } from './decisions';
import type { NotifyPrefs } from './prefs';

// What turns "something changed on the Mac" into a notification on this
// phone. Pure, so the rules are tested without a device.
//
// The app compares what the Mac has now (open decisions and runs) with what
// it had the last time it looked, a small baseline kept on the phone. New
// since then, and worth a buzz:
//
//   - a decision waiting on you (a tool approval, a question, a scope gate);
//   - a run that failed or was interrupted;
//   - a run that finished and is ready for review.
//
// It mirrors the daemon's notifier (packages/server/src/mobile/notifier.ts),
// which will drive real push once the app can receive it. The first look at a
// Mac only seeds the baseline, so pairing or reinstalling never announces
// everything that was already waiting.

export type NotifyEvent =
  | { kind: 'decision'; id: string; title: string; runId: string | null }
  | { kind: 'run-failed'; id: string; title: string }
  | { kind: 'run-review'; id: string; title: string };

/**
 * What the phone remembers between looks, per Mac. Kept small on purpose (it
 * lives in the keychain, which wants items of a couple of KB at most): the
 * open decisions' ids, the runs that were still going, and when it looked.
 * A run that started and ended between two looks is caught by its createdAt.
 */
export interface Baseline {
  decisions: string[];
  live: string[];
  at: string;
}

/** Runs still going: their ending is news. */
const LIVE_STATES = new Set(['provisioning', 'running', 'awaiting-approval']);
/** Runs that ended without being asked to. */
const FAILED_STATES = new Set(['failed', 'interrupted-dirty']);

/** The baseline for what the Mac has now. */
export function baselineOf(
  decisions: readonly Message[],
  runs: readonly RunMeta[],
  now: Date
): Baseline {
  return {
    decisions: decisions.map((m) => m.id),
    live: runs.filter((r) => LIVE_STATES.has(r.state)).map((r) => r.id),
    at: now.toISOString(),
  };
}

/** Everything new since `before`; nothing when there is no baseline yet. */
export function diffSince(
  before: Baseline | null,
  decisions: readonly Message[],
  runs: readonly RunMeta[]
): NotifyEvent[] {
  if (before === null) return [];
  const known = new Set(before.decisions);
  const wasLive = new Set(before.live);
  const events: NotifyEvent[] = [];
  for (const m of decisions) {
    if (known.has(m.id)) continue;
    const card = decisionCard(m);
    events.push({
      kind: 'decision',
      id: m.id,
      title: card.title,
      runId: card.runId,
    });
  }
  for (const run of runs) {
    // Only a run that was going at the last look, or that started since,
    // counts. One that was already over is history, not news.
    const recent = wasLive.has(run.id) || run.createdAt > before.at;
    if (!recent) continue;
    if (FAILED_STATES.has(run.state))
      events.push({ kind: 'run-failed', id: run.id, title: run.taskTitle });
    else if (run.state === 'finished' && run.reviewedAt === undefined)
      events.push({ kind: 'run-review', id: run.id, title: run.taskTitle });
  }
  return events;
}

/** Drops the kinds the person turned off. */
export function wanted(
  events: readonly NotifyEvent[],
  prefs: NotifyPrefs
): NotifyEvent[] {
  return events.filter((e) =>
    e.kind === 'decision'
      ? prefs.decisions
      : e.kind === 'run-failed'
        ? prefs.failed
        : prefs.review
  );
}

/** One notification as the phone shows it, and where a tap opens. */
export interface PhoneNotification {
  title: string;
  body: string;
  /** An in-app route, such as "/" or "/run/abc". */
  url: string;
}

/**
 * The notification a batch of events becomes: the event itself when there
 * is one, a count when there are several, so three questions in a row buzz
 * the phone once. Titles come from the card's own wording (never a tool's
 * input), since a notification shows on the lock screen.
 */
export function notificationFor(
  events: readonly NotifyEvent[],
  macName: string
): PhoneNotification | null {
  const [e] = events;
  if (e === undefined) return null;
  if (events.length === 1) {
    switch (e.kind) {
      case 'decision':
        return {
          title: e.title,
          body: `Waiting on you · ${macName}`,
          url: '/',
        };
      case 'run-failed':
        return {
          title: e.title,
          body: `Run failed · ${macName}`,
          url: `/run/${e.id}`,
        };
      case 'run-review':
        return {
          title: e.title,
          body: `Ready for review · ${macName}`,
          url: `/run/${e.id}`,
        };
    }
  }
  const waiting = events.filter((e) => e.kind === 'decision').length;
  const failed = events.filter((e) => e.kind === 'run-failed').length;
  const review = events.length - waiting - failed;
  const parts = [
    waiting > 0 ? `${waiting} waiting on you` : null,
    failed > 0 ? `${failed} failed` : null,
    review > 0 ? `${review} ready for review` : null,
  ].filter((p): p is string => p !== null);
  return {
    title: `${events.length} updates on ${macName}`,
    body: parts.join(' · '),
    url: waiting > 0 ? '/' : '/review',
  };
}

/** Reads a stored baseline; anything unreadable is no baseline. */
export function parseBaseline(text: string | null): Baseline | null {
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as Partial<Baseline>;
    if (
      Array.isArray(v.decisions) &&
      Array.isArray(v.live) &&
      typeof v.at === 'string' &&
      v.decisions.every((d) => typeof d === 'string') &&
      v.live.every((d) => typeof d === 'string')
    )
      return { decisions: v.decisions, live: v.live, at: v.at };
  } catch {
    // Fall through: a corrupt baseline just reseeds.
  }
  return null;
}
