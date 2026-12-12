import type { ApiClient, MergeQueueEntry, RunMeta } from '@dispatch/client';
import { router, useNavigation } from 'expo-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text } from 'react-native';

import { buzz } from '../../src/haptics';
import { useLive } from '../../src/live';
import {
  canRecheck,
  canRemove,
  queueText,
  queueTone,
} from '../../src/mergeQueue';
import { useRemote } from '../../src/remote';
import { awaitsReview } from '../../src/runs';
import { font, useColours } from '../../src/theme';
import {
  ago,
  Body,
  Button,
  Card,
  Chip,
  ConnectionNotice,
  Empty,
  Meta,
  Row,
  SectionLabel,
  TitleRow,
} from '../../src/ui';

// The finished runs waiting on a review, what the merge queue is doing, and
// what it did lately. Opening a run shows its diff with Merge and Discard;
// queue entries can be taken out, or retried once the checkout is clean.
// Merge all queues every finished run at once, as the desktop's does.

/** Finished queue entries shown under Recently; the rest are on the Mac. */
const HISTORY_SHOWN = 5;

interface ReviewData {
  waiting: RunMeta[];
  queue: MergeQueueEntry[];
  history: MergeQueueEntry[];
}

const load = async (client: ApiClient): Promise<ReviewData> => {
  const [runs, queue] = await Promise.all([
    client.fetchRuns(),
    client.fetchMergeQueue(),
  ]);
  const queued = new Set(queue.entries.map((e) => e.runId));
  return {
    waiting: runs
      .filter((r) => awaitsReview(r) && !queued.has(r.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    queue: queue.entries,
    history: queue.history.slice(0, HISTORY_SHOWN),
  };
};

type Item =
  | { kind: 'label'; text: string }
  | { kind: 'run'; run: RunMeta }
  | { kind: 'queued'; entry: MergeQueueEntry }
  | { kind: 'done'; entry: MergeQueueEntry };

const openRun = (id: string) =>
  router.push({ pathname: '/run/[id]', params: { id } });

export default function Review() {
  const c = useColours();
  const navigation = useNavigation();
  const { client } = useRemote();
  const live = useLive(load, ['run.changed', 'merge-queue.changed']);
  const [busy, setBusy] = useState(false);

  const act = async (what: (client: ApiClient) => Promise<unknown>) => {
    if (client === null || busy) return;
    setBusy(true);
    try {
      await what(client);
      buzz('success');
    } catch (err) {
      buzz('warning');
      Alert.alert(
        'That did not work',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
      void live.refresh();
    }
  };

  // The header button reads the latest `act` without re-running the effect.
  const actRef = useRef(act);
  actRef.current = act;

  const waitingCount = live.data?.waiting.length ?? 0;
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        waitingCount < 2 ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Merge all finished runs"
            onPress={() =>
              Alert.alert(
                `Queue all ${waitingCount} finished runs to merge?`,
                'Each is rebased and checked before it lands.',
                [
                  { text: 'Not now', style: 'cancel' },
                  {
                    text: 'Merge all',
                    onPress: () =>
                      void actRef.current((cl) => cl.enqueueMergeReady()),
                  },
                ]
              )
            }
            style={{ paddingHorizontal: 16 }}
          >
            <Text style={{ color: c.accentInk, fontFamily: font.medium }}>
              Merge all
            </Text>
          </Pressable>
        ),
    });
  }, [navigation, c.accentInk, waitingCount]);

  const queue = live.data?.queue ?? [];
  const waiting = live.data?.waiting ?? [];
  const history = live.data?.history ?? [];
  const items: Item[] = [
    ...(queue.length === 0
      ? []
      : [
          { kind: 'label' as const, text: 'Merge queue' },
          ...queue.map((entry) => ({ kind: 'queued' as const, entry })),
        ]),
    ...(waiting.length === 0
      ? []
      : [
          { kind: 'label' as const, text: 'To review' },
          ...waiting.map((run) => ({ kind: 'run' as const, run })),
        ]),
    ...(history.length === 0
      ? []
      : [
          { kind: 'label' as const, text: 'Recently' },
          ...history.map((entry) => ({ kind: 'done' as const, entry })),
        ]),
  ];
  const nothing = queue.length === 0 && waiting.length === 0;

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case 'label':
        return <SectionLabel>{item.text}</SectionLabel>;
      case 'run':
        return (
          <Pressable onPress={() => openRun(item.run.id)}>
            <Card>
              <TitleRow
                title={item.run.taskTitle}
                right={<Chip label="Review" tone="green" />}
              />
              <Meta>Finished {ago(item.run.updatedAt)}</Meta>
            </Card>
          </Pressable>
        );
      case 'queued': {
        const { entry } = item;
        return (
          <Pressable onPress={() => openRun(entry.runId)}>
            <Card>
              <TitleRow
                title={entry.taskTitle}
                right={<Chip label="Queue" tone={queueTone(entry)} />}
              />
              <Body muted lines={4}>
                {queueText(entry)}
              </Body>
              {canRemove(entry) || canRecheck(entry) ? (
                <Row>
                  {canRecheck(entry) ? (
                    <Button
                      label="Try again"
                      tone="primary"
                      disabled={busy}
                      onPress={() => void act((cl) => cl.recheckMergeQueue())}
                    />
                  ) : null}
                  {canRemove(entry) ? (
                    <Button
                      label="Remove"
                      disabled={busy}
                      onPress={() =>
                        Alert.alert(
                          'Take this run out of the merge queue?',
                          'It goes back to waiting for review.',
                          [
                            { text: 'Not now', style: 'cancel' },
                            {
                              text: 'Remove',
                              style: 'destructive',
                              onPress: () =>
                                void act((cl) =>
                                  cl.removeFromMergeQueue(entry.runId)
                                ),
                            },
                          ]
                        )
                      }
                    />
                  ) : null}
                </Row>
              ) : null}
            </Card>
          </Pressable>
        );
      }
      case 'done': {
        const { entry } = item;
        return (
          <Pressable onPress={() => openRun(entry.runId)}>
            <Card>
              <TitleRow
                title={entry.taskTitle}
                right={
                  <Chip
                    label={entry.state === 'merged' ? 'Merged' : 'Failed'}
                    tone={queueTone(entry)}
                  />
                }
              />
              {entry.state === 'failed' ? (
                <Body muted lines={3}>
                  {queueText(entry)}
                </Body>
              ) : null}
              {entry.finishedAt === undefined ? null : (
                <Meta>{ago(entry.finishedAt)}</Meta>
              )}
            </Card>
          </Pressable>
        );
      }
    }
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(item) =>
        item.kind === 'label'
          ? `l-${item.text}`
          : item.kind === 'run'
            ? item.run.id
            : `${item.kind}-${item.entry.runId}-${item.entry.enqueuedAt}`
      }
      ListHeaderComponent={
        <>
          <ConnectionNotice />
          {live.data !== undefined && nothing ? (
            <Empty>{live.error ?? 'Nothing to review.'}</Empty>
          ) : null}
        </>
      }
      renderItem={renderItem}
      refreshControl={
        <RefreshControl
          refreshing={live.loading}
          onRefresh={() => void live.refresh()}
        />
      }
      contentContainerStyle={{ paddingBottom: 24 }}
    />
  );
}
