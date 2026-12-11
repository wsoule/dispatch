import type { ApiClient } from '@dispatch/client';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  TextInput,
  View,
} from 'react-native';

import { useLive } from '../src/live';
import { taskStatus, type TaskView, visibleTasks } from '../src/tasks';
import { useColours } from '../src/theme';
import {
  ago,
  Card,
  Chip,
  ConnectionNotice,
  Empty,
  Meta,
  Segments,
  styles,
  TitleRow,
} from '../src/ui';

// The board as a list: every task, searchable, in Open, Done or All. A row
// opens the task, where it can be started, commented on or followed into its
// runs. Sorting and filtering are in src/tasks.ts.

const VIEWS = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
] as const;

const load = (client: ApiClient) => client.fetchTaskList();

export default function Tasks() {
  const c = useColours();
  const live = useLive(load, ['task.changed']);
  const [view, setView] = useState<TaskView>('open');
  const [query, setQuery] = useState('');
  const tasks = useMemo(
    () => visibleTasks(live.data ?? [], view, query),
    [live.data, view, query]
  );

  return (
    <FlatList
      data={tasks}
      keyExtractor={(t) => t.meta.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View>
          <ConnectionNotice />
          <View style={{ marginHorizontal: 16, marginTop: 12, gap: 10 }}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search tasks"
              placeholderTextColor={c.text4}
              clearButtonMode="while-editing"
              autoCorrect={false}
              returnKeyType="search"
              style={[
                styles.input,
                {
                  color: c.text,
                  backgroundColor: c.surface,
                  borderColor: c.border,
                },
              ]}
            />
            <Segments options={VIEWS} value={view} onChange={setView} />
          </View>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/task/[id]',
              params: { id: item.meta.id },
            })
          }
        >
          <Card>
            <TitleRow
              title={item.meta.title}
              right={<Chip {...taskStatus(item.meta.status)} />}
            />
            <Meta>
              {[
                item.meta.id,
                item.meta.priority === 'none' ? null : item.meta.priority,
                ...item.meta.labels,
                ago(item.meta.updated),
              ]
                .filter((part) => part !== null)
                .join(' · ')}
            </Meta>
          </Card>
        </Pressable>
      )}
      ListEmptyComponent={
        live.data === undefined ? undefined : (
          <Empty>
            {live.error ??
              (query.trim() === ''
                ? 'No tasks here.'
                : 'No task matches that search.')}
          </Empty>
        )
      }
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
