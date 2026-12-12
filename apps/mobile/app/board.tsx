import type { ApiClient } from '@dispatch/client';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';

import {
  type BoardCard,
  type BoardColumn,
  boardColumns,
  firstColumn,
} from '../src/board';
import { useLive } from '../src/live';
import { font, size, toneColours, useColours } from '../src/theme';
import { Card, Chip, ConnectionNotice, Empty, Meta, TitleRow } from '../src/ui';

// The task board, read-only: a chip per status and the tasks in the one
// picked. A card opens its newest run; moving tasks stays on the Mac.

const load = async (client: ApiClient): Promise<BoardColumn[]> => {
  const [tasks, runs, config] = await Promise.all([
    client.fetchTaskList(),
    client.fetchRuns(),
    client.fetchConfig(),
  ]);
  return boardColumns(tasks, runs, config);
};

function StatusTab({
  column,
  selected,
  onPress,
}: {
  column: BoardColumn;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColours();
  const dot = toneColours(c, column.tone).ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${column.label}, ${column.cards.length}`}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        borderRadius: 999,
        borderWidth: 1,
        paddingHorizontal: 13,
        paddingVertical: 8,
        backgroundColor: selected ? c.accentSoft : c.surface,
        borderColor: selected ? c.accentLine : c.border,
      }}
    >
      <View
        style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }}
      />
      <Text
        style={{
          color: selected ? c.accentInk : c.text,
          fontFamily: font.medium,
          fontSize: size.small,
        }}
      >
        {column.label}
      </Text>
      <Text
        style={{
          color: selected ? c.accentInk : c.text3,
          fontFamily: font.regular,
          fontSize: size.small,
        }}
      >
        {column.cards.length}
      </Text>
    </Pressable>
  );
}

function TaskCard({ card, column }: { card: BoardCard; column: BoardColumn }) {
  const { runId } = card;
  const body = (
    <Card>
      <TitleRow
        title={card.title}
        right={
          card.blockers > 0 ? (
            <Chip label={`Blocked by ${card.blockers}`} tone="amber" />
          ) : (
            <Chip label={column.label} tone={column.tone} />
          )
        }
      />
      <Meta>{card.detail}</Meta>
    </Card>
  );
  if (runId === null) return body;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: '/run/[id]', params: { id: runId } })
      }
    >
      {body}
    </Pressable>
  );
}

export default function Board() {
  const board = useLive(load, [
    'task.changed',
    'run.changed',
    'config.changed',
  ]);
  const [picked, setPicked] = useState<string | null>(null);
  const columns = board.data ?? [];
  // A picked column empties when its last task moves on.
  const column =
    columns.find((col) => col.status === picked) ?? firstColumn(columns);

  return (
    <FlatList
      data={column?.cards ?? []}
      keyExtractor={(card) => card.id}
      ListHeaderComponent={
        <View>
          <ConnectionNotice />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              gap: 8,
              paddingHorizontal: 16,
              paddingTop: 12,
            }}
          >
            {columns.map((col) => (
              <StatusTab
                key={col.status}
                column={col}
                selected={col.status === column?.status}
                onPress={() => setPicked(col.status)}
              />
            ))}
          </ScrollView>
        </View>
      }
      renderItem={({ item }) =>
        column === undefined ? null : <TaskCard card={item} column={column} />
      }
      ListEmptyComponent={
        board.error !== null ? (
          <Empty>{board.error}</Empty>
        ) : board.data === undefined ? undefined : (
          <Empty>No tasks yet. Write one with New on the Runs tab.</Empty>
        )
      }
      refreshControl={
        <RefreshControl
          refreshing={board.loading}
          onRefresh={() => void board.refresh()}
        />
      }
      contentContainerStyle={{ paddingBottom: 24 }}
    />
  );
}
