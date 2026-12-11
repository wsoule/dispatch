import type { ApiClient } from '@dispatch/client';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  TextInput,
  View,
} from 'react-native';

import { docChip } from '../src/docs';
import { useLive } from '../src/live';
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

// Docs to read on the phone: the team's, your own, or the ones with changes
// nobody has reviewed yet. A search goes to the daemon, which matches more
// than titles. A row opens the doc.

type DocView = 'team' | 'personal' | 'unreviewed';

const VIEWS = [
  { value: 'team', label: 'Team' },
  { value: 'personal', label: 'Mine' },
  { value: 'unreviewed', label: 'Unreviewed' },
] as const;

/** Docs listed at once; the search finds the rest. */
const LIMIT = 50;

export default function Docs() {
  const c = useColours();
  const [view, setView] = useState<DocView>('team');
  const [query, setQuery] = useState('');
  // The search waits for typing to settle before asking the Mac.
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const load = (client: ApiClient) =>
    client.listDocs({
      limit: LIMIT,
      ...(view === 'unreviewed' ? { unreviewed: true } : { scope: view }),
      ...(settled === '' ? {} : { q: settled }),
    });
  const live = useLive(load, ['doc.changed'], `${view}|${settled}`);
  const docs = live.data?.docs ?? [];

  return (
    <FlatList
      data={docs}
      keyExtractor={(doc) => doc.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View>
          <ConnectionNotice />
          <View style={{ marginHorizontal: 16, marginTop: 12, gap: 10 }}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search docs"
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
            router.push({ pathname: '/doc/[ref]', params: { ref: item.id } })
          }
        >
          <Card>
            <TitleRow title={item.title} right={<Chip {...docChip(item)} />} />
            <Meta>{`${item.handle} · updated ${ago(item.updatedAt)}`}</Meta>
          </Card>
        </Pressable>
      )}
      ListEmptyComponent={
        live.data === undefined ? undefined : (
          <Empty>
            {live.error ??
              (settled === ''
                ? view === 'unreviewed'
                  ? 'Every doc is reviewed.'
                  : 'No docs here.'
                : 'No doc matches that search.')}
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
