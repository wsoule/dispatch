import type {
  ApiClient,
  DiffResult,
  NormalizedEntry,
  RunDetailView,
} from '@dispatch/client';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, RefreshControl, ScrollView } from 'react-native';

import { buzz } from '../../src/haptics';
import { useLive } from '../../src/live';
import { useRemote } from '../../src/remote';
import {
  type RunAction,
  runActions,
  runStatus,
  stateText,
} from '../../src/runs';
import {
  Body,
  Button,
  Card,
  Chip,
  ConnectionNotice,
  Row,
  Title,
  TitleRow,
} from '../../src/ui';

// One run: where it stands, its log as it happens, and the actions a phone
// can take on it (src/runs.ts runActions): stop or cancel while live; merge,
// open a PR, send back with a note or discard once finished; archive after.

const LOG_LINES = 80;
const DIFF_CHARS = 20_000;

interface RunData {
  detail: RunDetailView;
  diff: DiffResult | null;
}

/** One log line, as the run's activity reads at a glance. */
function line(entry: NormalizedEntry): string | null {
  const text = entry.text?.trim() ?? '';
  switch (entry.kind) {
    case 'assistant':
      return text === '' ? null : text;
    case 'tool':
      if (entry.toolName === undefined)
        return entry.status === 'error'
          ? `  failed: ${text.slice(0, 200)}`
          : null;
      return `› ${entry.toolName}${text === '' ? '' : ` ${text.slice(0, 160)}`}`;
    case 'system':
    case 'message':
      return text === '' ? null : `· ${text}`;
    default:
      return null;
  }
}

export default function RunScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useRemote();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (c: ApiClient): Promise<RunData> => {
    const detail = await c.fetchRun(id);
    const diff =
      detail.meta.state === 'finished'
        ? await c.fetchRunDiff(id).catch(() => null)
        : null;
    return { detail, diff };
  };
  const live = useLive(
    load,
    ['run.changed', 'run.log', 'merge-queue.changed'],
    id
  );

  const act = async (what: (c: ApiClient) => Promise<unknown>) => {
    if (client === null) return;
    setBusy(true);
    setError(null);
    try {
      await what(client);
      buzz('success');
      await live.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  /** What each action sends to the daemon. */
  const perform = (action: RunAction, runId: string, note = '') => {
    switch (action.id) {
      case 'stop':
        return act((c) => c.stopRun(runId));
      case 'cancel':
        return act((c) => c.cancelRun(runId));
      case 'merge':
        return act((c) => c.enqueueMergeQueue(runId));
      case 'pr':
        return act((c) => c.reviewRun(runId, 'pr'));
      case 'send-back':
        // The agent resumes in a follow-up run; show that one from here on.
        return act(async (c) => {
          const next = await c.sendBackRun(runId, note);
          if (next.id !== runId)
            router.replace({ pathname: '/run/[id]', params: { id: next.id } });
        });
      case 'discard':
        return act((c) => c.reviewRun(runId, 'discard'));
      case 'archive':
        return act((c) => c.setRunArchived(runId, true));
      case 'unarchive':
        return act((c) => c.setRunArchived(runId, false));
    }
  };

  // Sending back asks for the note the agent resumes with; the rest either
  // happen at once (undoable) or after a yes.
  const press = (action: RunAction, runId: string) => {
    if (action.id === 'send-back') {
      Alert.prompt(
        'Send back to the agent',
        'It picks up on the same branch with your note.',
        [
          { text: 'Not now', style: 'cancel' },
          {
            text: 'Send back',
            onPress: (note?: string) => {
              const text = note?.trim() ?? '';
              if (text !== '') void perform(action, runId, text);
            },
          },
        ],
        'plain-text'
      );
      return;
    }
    if (action.confirm === null) {
      void perform(action, runId);
      return;
    }
    Alert.alert(action.confirm, undefined, [
      { text: 'Not now', style: 'cancel' },
      {
        text: action.label,
        style: action.tone === 'danger' ? 'destructive' : 'default',
        onPress: () => void perform(action, runId),
      },
    ]);
  };

  const meta = live.data?.detail.meta;
  const log = (live.data?.detail.entries ?? [])
    .map(line)
    .filter((l): l is string => l !== null)
    .slice(-LOG_LINES);
  const diff = live.data?.diff ?? null;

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
      <Stack.Screen options={{ title: meta?.taskTitle ?? 'Run' }} />
      <ConnectionNotice />
      {meta === undefined ? (
        live.error === null ? null : (
          <Card>
            <Body>{live.error}</Body>
          </Card>
        )
      ) : (
        <>
          <Card>
            <TitleRow
              title={stateText(meta)}
              right={<Chip {...runStatus(meta)} />}
            />
            {meta.error === undefined ? null : <Body>{meta.error}</Body>}
            {meta.prUrl === undefined ? null : <Body muted>{meta.prUrl}</Body>}
            {error === null ? null : <Body>{error}</Body>}
            {meta.reviewFailure === undefined ? null : (
              <Body>{`Last ${meta.reviewFailure.action} failed: ${meta.reviewFailure.reason}`}</Body>
            )}
            <Row>
              {runActions(meta).map((action) => (
                <Button
                  key={action.id}
                  label={action.label}
                  tone={action.tone}
                  disabled={busy}
                  onPress={() => press(action, meta.id)}
                />
              ))}
            </Row>
          </Card>
          {diff === null ? null : (
            <Card>
              <Title>
                {diff.files.length} {diff.files.length === 1 ? 'file' : 'files'}{' '}
                changed
              </Title>
              <Body mono>
                {diff.files.map((f) => `${f.status} ${f.path}`).join('\n')}
              </Body>
              <Body mono>
                {diff.patch.length > DIFF_CHARS
                  ? `${diff.patch.slice(0, DIFF_CHARS)}\n… the rest is on your Mac`
                  : diff.patch}
              </Body>
            </Card>
          )}
          <Card>
            <Title>Log</Title>
            <Body mono>
              {log.length === 0 ? 'Nothing logged yet.' : log.join('\n')}
            </Body>
          </Card>
        </>
      )}
    </ScrollView>
  );
}
