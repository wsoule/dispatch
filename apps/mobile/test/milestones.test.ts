import type { MilestoneProgress } from '@dispatch/client';
import { describe, expect, test } from 'bun:test';

import {
  byActivity,
  pauseText,
  phaseChip,
  progressLine,
  sessionChip,
} from '../src/milestones';

type Child = MilestoneProgress['children'][number];
type Session = NonNullable<MilestoneProgress['session']>;

const child = (id: string, phase: Child['phase']): Child => ({
  id,
  title: id,
  status: 'ready',
  phase,
  wave: 1,
  openFindings: 0,
});

function progress(over: Partial<MilestoneProgress>): MilestoneProgress {
  return {
    milestoneId: 'm-1',
    active: false,
    session: null,
    spend: {
      settledUsd: 0,
      liveCount: 0,
      estimatedLiveUsd: 0,
      runsStarted: 0,
      maxSpendUsd: null,
      maxRuns: null,
    },
    children: [],
    waves: [],
    liveRuns: [],
    ...over,
  };
}

const session = (over: Partial<Session>): Session => ({
  milestoneId: 'm-1',
  concurrency: 2,
  executor: 'claude',
  state: 'active',
  maxSpendUsd: null,
  maxRuns: null,
  startedAt: '2026-11-06T10:00:00.000Z',
  startedBy: null,
  scope: 'plan',
  updatedAt: '2026-11-06T10:00:00.000Z',
  active: true,
  ...over,
});

describe('milestones on the phone', () => {
  test('counts what landed, leaving dropped work out', () => {
    const p = progress({
      children: [
        child('a', 'landed'),
        child('b', 'working'),
        child('c', 'dropped'),
        child('d', 'queued'),
      ],
      spend: {
        settledUsd: 4.1,
        liveCount: 1,
        estimatedLiveUsd: 1,
        runsStarted: 2,
        maxSpendUsd: 20,
        maxRuns: null,
      },
    });
    expect(progressLine(p)).toBe('1 of 3 landed · 1 live · $4.10 of $20.00');
    expect(progressLine(progress({}))).toBe('0 of 0 landed');
  });

  test('reads the session as a chip, and never started as Not started', () => {
    expect(sessionChip(progress({}))).toEqual({
      label: 'Not started',
      tone: 'gray',
    });
    expect(
      sessionChip(progress({ session: session({ state: 'paused' }) })).tone
    ).toBe('amber');
  });

  test('says why a session paused', () => {
    expect(
      pauseText(session({ state: 'paused', pausedReason: 'budget' }))
    ).toBe('Paused: it reached its spending limit.');
    expect(
      pauseText(
        session({
          state: 'paused',
          pausedReason: 'fill-failed',
          pausedDetail: 'no executor',
        })
      )
    ).toBe('Paused: it could not start the next task: no executor');
    expect(pauseText(session({}))).toBeNull();
    expect(pauseText(null)).toBeNull();
  });

  test('colours a child by its phase and lists live milestones first', () => {
    expect(phaseChip('needs-review')).toEqual({
      label: 'Review',
      tone: 'green',
    });
    expect(phaseChip('failed').tone).toBe('red');
    const idle = progress({
      milestoneId: 'idle',
      children: [child('a', 'queued')],
    });
    const live = progress({ milestoneId: 'live', active: true });
    expect([idle, live].sort(byActivity).map((p) => p.milestoneId)).toEqual([
      'live',
      'idle',
    ]);
  });
});
