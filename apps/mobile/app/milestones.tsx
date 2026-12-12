import type { ApiClient, MilestoneProgress } from '@dispatch/client';
import { router } from 'expo-router';
import { FlatList, Pressable, RefreshControl } from 'react-native';

import { useLive } from '../src/live';
import {
  byActivity,
  pauseText,
  progressLine,
  sessionChip,
} from '../src/milestones';
import {
  Body,
  Card,
  Chip,
  ConnectionNotice,
  Empty,
  Meta,
  TitleRow,
} from '../src/ui';

// Every milestone and how far its fan-out got: working, paused (and why),
// how much has landed and what it has spent. A row opens the milestone, where
// it can be paused, resumed or stopped and its tasks followed.

interface Row {
  title: string;
  progress: MilestoneProgress;
}

const load = async (client: ApiClient): Promise<Row[]> => {
  const [all, tasks] = await Promise.all([
    client.fetchAllMilestoneProgress(),
    client.fetchTaskList(),
  ]);
  const titles = new Map(tasks.map((t) => [t.meta.id, t.meta.title]));
  return all
    .slice()
    .sort(byActivity)
    .map((progress) => ({
      title: titles.get(progress.milestoneId) ?? progress.milestoneId,
      progress,
    }));
};

export default function Milestones() {
  const live = useLive(load, [
    'milestone.changed',
    'milestone.paused',
    'task.changed',
    'run.changed',
  ]);
  return (
    <FlatList
      data={live.data ?? []}
      keyExtractor={(row) => row.progress.milestoneId}
      ListHeaderComponent={<ConnectionNotice />}
      renderItem={({ item }) => {
        const pause = pauseText(item.progress.session);
        return (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/milestone/[id]',
                params: { id: item.progress.milestoneId },
              })
            }
          >
            <Card>
              <TitleRow
                title={item.title}
                right={<Chip {...sessionChip(item.progress)} />}
              />
              {pause === null ? null : <Body muted>{pause}</Body>}
              <Meta>{progressLine(item.progress)}</Meta>
            </Card>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        live.data === undefined ? undefined : (
          <Empty>{live.error ?? 'No milestones.'}</Empty>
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
