import type { ApiClient } from '@dispatch/client';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import { buzz } from '../../src/haptics';
import { useLive } from '../../src/live';
import {
  pauseText,
  phaseChip,
  progressLine,
  sessionChip,
} from '../../src/milestones';
import { useRemote } from '../../src/remote';
import {
  Body,
  Button,
  Card,
  Chip,
  ConnectionNotice,
  Meta,
  Row,
  SectionLabel,
  TitleRow,
} from '../../src/ui';

// One milestone's fan-out: its session with Pause, Resume and Stop (or Start
// when it never ran), and its tasks wave by wave, each opening the task.

const load = (id: string) => async (client: ApiClient) => {
  const [progress, task] = await Promise.all([
    client.fetchMilestoneProgress(id),
    client.fetchTask(id).catch(() => null),
  ]);
  return { progress, title: task?.meta.title ?? id };
};

export default function MilestoneScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useRemote();
  const [busy, setBusy] = useState(false);
  const live = useLive(
    load(id),
    ['milestone.changed', 'milestone.paused', 'task.changed', 'run.changed'],
    id
  );

  const act = async (what: (cl: ApiClient) => Promise<unknown>) => {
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

  const ask = (
    title: string,
    message: string,
    verb: string,
    what: (cl: ApiClient) => Promise<unknown>
  ) =>
    Alert.alert(title, message, [
      { text: 'Not now', style: 'cancel' },
      { text: verb, onPress: () => void act(what) },
    ]);

  const progress = live.data?.progress;
  const state = progress?.session?.state;
  const pause = progress === undefined ? null : pauseText(progress.session);
  const waves = new Map<number, NonNullable<typeof progress>['children']>();
  for (const ch of progress?.children ?? []) {
    waves.set(ch.wave, [...(waves.get(ch.wave) ?? []), ch]);
  }

  return (
    <ScrollView
      refreshControl={
        <RefreshControl
          refreshing={live.loading}
          onRefresh={() => void live.refresh()}
        />
      }
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <Stack.Screen options={{ title: live.data?.title ?? 'Milestone' }} />
      <ConnectionNotice />
      {progress === undefined ? (
        live.error === null ? null : (
          <Card>
            <Body>{live.error}</Body>
          </Card>
        )
      ) : (
        <>
          <Card>
            <TitleRow
              title={progressLine(progress)}
              right={<Chip {...sessionChip(progress)} />}
            />
            {pause === null ? null : <Body muted>{pause}</Body>}
            <Row>
              {state === undefined ||
              state === 'stopped' ||
              state === 'complete' ? (
                <Button
                  label="Start"
                  tone="primary"
                  disabled={busy}
                  onPress={() =>
                    ask(
                      'Start working this milestone?',
                      'Its ready tasks start in waves, a few at a time.',
                      'Start',
                      (cl) => cl.startMilestone(id)
                    )
                  }
                />
              ) : null}
              {state === 'active' ? (
                <Button
                  label="Pause"
                  disabled={busy}
                  onPress={() => void act((cl) => cl.pauseMilestone(id))}
                />
              ) : null}
              {state === 'paused' ? (
                <Button
                  label="Resume"
                  tone="primary"
                  disabled={busy}
                  onPress={() => void act((cl) => cl.resumeMilestone(id))}
                />
              ) : null}
              {state === 'active' || state === 'paused' ? (
                <Button
                  label="Stop"
                  tone="danger"
                  disabled={busy}
                  onPress={() =>
                    ask(
                      'Stop this milestone?',
                      'Nothing new starts. Runs already going carry on.',
                      'Stop',
                      (cl) => cl.stopMilestone(id)
                    )
                  }
                />
              ) : null}
            </Row>
          </Card>
          {[...waves.entries()]
            .sort(([a], [b]) => a - b)
            .map(([wave, children]) => (
              <View key={wave}>
                <SectionLabel>{`Wave ${wave}`}</SectionLabel>
                {children.map((ch) => (
                  <Pressable
                    key={ch.id}
                    onPress={() =>
                      router.push({
                        pathname: '/task/[id]',
                        params: { id: ch.id },
                      })
                    }
                  >
                    <Card>
                      <TitleRow
                        title={ch.title}
                        right={<Chip {...phaseChip(ch.phase)} />}
                      />
                      {ch.reason === undefined ? null : (
                        <Body muted lines={3}>
                          {ch.reason}
                        </Body>
                      )}
                      <Meta>
                        {[
                          ch.id,
                          ch.costUsd === undefined
                            ? null
                            : `$${ch.costUsd.toFixed(2)}`,
                          ch.openFindings === 0
                            ? null
                            : `${ch.openFindings} open ${ch.openFindings === 1 ? 'finding' : 'findings'}`,
                        ]
                          .filter((part) => part !== null)
                          .join(' · ')}
                      </Meta>
                    </Card>
                  </Pressable>
                ))}
              </View>
            ))}
        </>
      )}
    </ScrollView>
  );
}
