import type { Message, RunMeta } from '@dispatch/client';
import { describe, expect, test } from 'bun:test';

import {
  baselineOf,
  diffSince,
  notificationFor,
  parseBaseline,
  wanted,
} from '../src/notify';

const MAC = "Ada's Mac";
const ALL = { decisions: true, failed: true, review: true };

function question(id: string): Message {
  return {
    id,
    thread: `th-${id}`,
    replyTo: null,
    from: 'run:r-7',
    to: ['human:ada'],
    kind: 'question',
    body: 'Which library should we use?',
    refs: [],
    urgent: false,
    blocking: true,
    wake: 'none',
    createdAt: '2026-12-03T10:00:00.000Z',
  } as Message;
}

function run(id: string, over: Partial<RunMeta> = {}): RunMeta {
  return {
    id,
    taskId: `t-${id}`,
    taskTitle: `Task ${id}`,
    state: 'running',
    createdAt: '2026-12-03T09:00:00.000Z',
    updatedAt: '2026-12-03T09:30:00.000Z',
    ...over,
  } as RunMeta;
}

const THEN = new Date('2026-12-03T10:00:00.000Z');

describe('what is news', () => {
  test('nothing on the first look: it only seeds the baseline', () => {
    expect(
      diffSince(null, [question('m-1')], [run('r-1', { state: 'failed' })])
    ).toEqual([]);
  });

  test('a decision not seen before', () => {
    const before = baselineOf([question('m-1')], [], THEN);
    const events = diffSince(before, [question('m-1'), question('m-2')], []);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'decision', id: 'm-2' });
  });

  test('a run that was going and failed, or finished unreviewed', () => {
    const before = baselineOf([], [run('r-1'), run('r-2'), run('r-3')], THEN);
    const events = diffSince(
      before,
      [],
      [
        run('r-1', { state: 'failed' }),
        run('r-2', { state: 'finished' }),
        run('r-3', { state: 'cancelled' }),
      ]
    );
    expect(events.map((e) => `${e.kind}:${e.id}`)).toEqual([
      'run-failed:r-1',
      'run-review:r-2',
    ]);
  });

  test('a run that started and ended between two looks', () => {
    const before = baselineOf([], [], THEN);
    const events = diffSince(
      before,
      [],
      [run('r-9', { state: 'finished', createdAt: '2026-12-03T10:05:00.000Z' })]
    );
    expect(events).toMatchObject([{ kind: 'run-review', id: 'r-9' }]);
  });

  test('not a run that was already over at the last look', () => {
    const before = baselineOf([], [run('r-1', { state: 'failed' })], THEN);
    expect(diffSince(before, [], [run('r-1', { state: 'failed' })])).toEqual(
      []
    );
  });

  test('not a run someone already reviewed', () => {
    const before = baselineOf([], [run('r-1')], THEN);
    const reviewed = run('r-1', {
      state: 'finished',
      reviewedAt: '2026-12-03T10:01:00.000Z',
    });
    expect(diffSince(before, [], [reviewed])).toEqual([]);
  });
});

describe('the notification', () => {
  test('drops the kinds turned off in Settings', () => {
    const before = baselineOf([], [run('r-1')], THEN);
    const events = diffSince(
      before,
      [question('m-1')],
      [run('r-1', { state: 'failed' })]
    );
    expect(wanted(events, { ...ALL, failed: false })).toMatchObject([
      { kind: 'decision' },
    ]);
  });

  test('is the event itself when there is one, opening the run', () => {
    expect(
      notificationFor([{ kind: 'run-failed', id: 'r-1', title: 'Fix it' }], MAC)
    ).toEqual({
      title: 'Fix it',
      body: `Run failed · ${MAC}`,
      url: '/run/r-1',
    });
  });

  test('a decision opens Needs you and never shows the question body', () => {
    const before = baselineOf([], [], THEN);
    const [event] = diffSince(before, [question('m-1')], []);
    const note = notificationFor(event === undefined ? [] : [event], MAC);
    expect(note?.url).toBe('/');
    expect(note?.title).not.toContain('library');
    expect(note?.body).toBe(`Waiting on you · ${MAC}`);
  });

  test('is one summary for a burst', () => {
    const note = notificationFor(
      [
        { kind: 'decision', id: 'm-1', title: 'a', runId: null },
        { kind: 'decision', id: 'm-2', title: 'b', runId: null },
        { kind: 'run-review', id: 'r-1', title: 'c' },
      ],
      MAC
    );
    expect(note).toEqual({
      title: `3 updates on ${MAC}`,
      body: '2 waiting on you · 1 ready for review',
      url: '/',
    });
  });

  test('is nothing when nothing happened', () => {
    expect(notificationFor([], MAC)).toBeNull();
  });
});

describe('the stored baseline', () => {
  test('reads back what was written', () => {
    const b = baselineOf([question('m-1')], [run('r-1')], THEN);
    expect(parseBaseline(JSON.stringify(b))).toEqual(b);
  });

  test('anything unreadable is no baseline', () => {
    expect(parseBaseline(null)).toBeNull();
    expect(parseBaseline('{')).toBeNull();
    expect(parseBaseline('{"decisions":[1],"live":[],"at":"x"}')).toBeNull();
  });
});
