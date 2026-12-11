import type { ApiClient, RunMeta } from '@dispatch/client';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';

import { buzz } from '../../src/haptics';
import { useLive } from '../../src/live';
import { useRemote } from '../../src/remote';
import { byRecency, isLive, runStatus, stateText } from '../../src/runs';
import { authorName, taskStatus } from '../../src/tasks';
import { useColours } from '../../src/theme';
import {
  ago,
  Body,
  Button,
  Card,
  Chip,
  ConnectionNotice,
  Meta,
  Row,
  SectionLabel,
  styles,
  TitleRow,
} from '../../src/ui';

// One task: what it asks for, its runs, and its comment thread. A draft can
// be marked ready and a ready task started, the same two moves the board
// makes; a comment goes on the task's thread as you.

/** The description shown before "the rest is on your Mac". */
const BODY_CHARS = 6000;

type TaskDoc = Awaited<ReturnType<ApiClient['fetchTask']>>;
type Comment = Awaited<ReturnType<ApiClient['fetchTaskComments']>>[number];

interface TaskData {
  task: TaskDoc;
  runs: RunMeta[];
  comments: Comment[];
}

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useRemote();
  const c = useColours();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');

  const load = async (cl: ApiClient): Promise<TaskData> => {
    const [task, runs, comments] = await Promise.all([
      cl.fetchTask(id),
      cl.fetchRuns(),
      cl.fetchTaskComments(id),
    ]);
    return {
      task,
      runs: runs.filter((r) => r.taskId === id).sort(byRecency),
      comments,
    };
  };
  const live = useLive(
    load,
    ['task.changed', 'run.changed', 'comment.changed'],
    id
  );

  const act = async (what: (cl: ApiClient) => Promise<unknown>) => {
    if (client === null || busy) return false;
    setBusy(true);
    try {
      await what(client);
      buzz('success');
      return true;
    } catch (err) {
      buzz('warning');
      Alert.alert(
        'That did not work',
        err instanceof Error ? err.message : String(err)
      );
      return false;
    } finally {
      setBusy(false);
      void live.refresh();
    }
  };

  const start = () =>
    void act(async (cl) => {
      const run = await cl.createRun(id);
      router.push({ pathname: '/run/[id]', params: { id: run.id } });
    });

  const comment = async () => {
    const body = draft.trim();
    if (body === '') return;
    if (await act((cl) => cl.addTaskComment(id, { body }))) setDraft('');
  };

  const task = live.data?.task;
  const meta = task?.meta;
  const runs = live.data?.runs ?? [];
  const comments = live.data?.comments ?? [];
  const running = runs.some(isLive);
  const body = task?.body.trim() ?? '';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={live.loading}
            onRefresh={() => void live.refresh()}
          />
        }
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <Stack.Screen options={{ title: meta?.id ?? 'Task' }} />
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
                title={meta.title}
                right={<Chip {...taskStatus(meta.status)} />}
              />
              <Meta>
                {[
                  meta.priority === 'none' ? null : `${meta.priority} priority`,
                  meta.milestone,
                  ...meta.labels,
                  `updated ${ago(meta.updated)}`,
                ]
                  .filter((part) => part !== null)
                  .join(' · ')}
              </Meta>
              {meta.blockedBy.length === 0 ? null : (
                <Body muted>{`Waits on ${meta.blockedBy.join(', ')}`}</Body>
              )}
              {running ? null : meta.status === 'ready' ? (
                <Row>
                  <Button
                    label={busy ? 'Starting…' : 'Start'}
                    tone="primary"
                    disabled={busy}
                    onPress={start}
                  />
                </Row>
              ) : meta.status === 'draft' ? (
                <Row>
                  <Button
                    label="Mark ready"
                    tone="primary"
                    disabled={busy}
                    onPress={() =>
                      void act((cl) => cl.updateTask(id, { status: 'ready' }))
                    }
                  />
                </Row>
              ) : null}
            </Card>
            {body === '' ? null : (
              <Card>
                <Body>
                  {body.length > BODY_CHARS
                    ? `${body.slice(0, BODY_CHARS)}\n\n… the rest is on your Mac`
                    : body}
                </Body>
              </Card>
            )}
            {runs.length === 0 ? null : (
              <>
                <SectionLabel>Runs</SectionLabel>
                {runs.map((run) => (
                  <Pressable
                    key={run.id}
                    onPress={() =>
                      router.push({
                        pathname: '/run/[id]',
                        params: { id: run.id },
                      })
                    }
                  >
                    <Card>
                      <TitleRow
                        title={stateText(run)}
                        right={<Chip {...runStatus(run)} />}
                      />
                      <Meta>{`${run.id} · ${ago(run.updatedAt)}`}</Meta>
                    </Card>
                  </Pressable>
                ))}
              </>
            )}
            <SectionLabel>Comments</SectionLabel>
            {comments.map((note) => (
              <Card key={note.id}>
                <TitleRow
                  title={authorName(note.author)}
                  right={<Meta>{ago(note.created)}</Meta>}
                />
                <Body>{note.body}</Body>
              </Card>
            ))}
            <View style={{ marginHorizontal: 16, marginTop: 12, gap: 8 }}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Add a comment"
                placeholderTextColor={c.text4}
                multiline
                style={[
                  styles.input,
                  {
                    minHeight: 64,
                    color: c.text,
                    backgroundColor: c.surface,
                    borderColor: c.border,
                  },
                ]}
              />
              <Row>
                <Button
                  label="Comment"
                  disabled={busy || draft.trim() === ''}
                  onPress={() => void comment()}
                />
              </Row>
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
