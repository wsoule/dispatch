import type { ApiClient } from '@dispatch/client';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { type DocBlock, docBlocks, docChip } from '../../src/docs';
import { buzz } from '../../src/haptics';
import { useLive } from '../../src/live';
import { useRemote } from '../../src/remote';
import { font, size, useColours } from '../../src/theme';
import {
  ago,
  Body,
  Button,
  Card,
  Chip,
  ConnectionNotice,
  Meta,
  Row,
  TitleRow,
} from '../../src/ui';

// One doc to read: its text as headings, lists, code and paragraphs, a page
// at a time as the daemon serves it, and Mark reviewed when it has changes
// nobody has looked at.

type DocRead = Awaited<ReturnType<ApiClient['getDoc']>>;

function Block({ block }: { block: DocBlock }) {
  const c = useColours();
  switch (block.kind) {
    case 'heading':
      return (
        <Text
          style={[
            s.heading,
            {
              color: c.text,
              fontSize: block.level <= 1 ? size.title : size.heading,
            },
          ]}
        >
          {block.text}
        </Text>
      );
    case 'bullet':
      return (
        <View style={[s.bullet, { marginLeft: block.depth * 16 }]}>
          <Text style={[s.text, { color: c.text3 }]}>•</Text>
          <Text style={[s.text, { color: c.text, flex: 1 }]}>{block.text}</Text>
        </View>
      );
    case 'code':
      return <Body mono>{block.text}</Body>;
    case 'paragraph':
      return <Text style={[s.text, { color: c.text }]}>{block.text}</Text>;
  }
}

export default function DocScreen() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const { client } = useRemote();
  const [more, setMore] = useState<DocRead[]>([]);
  const [busy, setBusy] = useState(false);

  // Paged from the start: pages end on a line, so they join back up as is.
  const live = useLive(
    (cl) => cl.getDoc(ref, { page: true }),
    ['doc.changed'],
    ref
  );
  const first = live.data;
  // The pages read so far, starting over when the first page reloads.
  const pages =
    first === undefined
      ? []
      : [first, ...more.filter((p) => p.rev.id === first.rev.id)];
  const last = pages.at(-1);
  const text = pages.map((p) => p.text).join('');
  const doc = first?.doc;

  const loadMore = async () => {
    if (client === null || last?.nextOffset == null || busy) return;
    setBusy(true);
    try {
      const page = await client.getDoc(ref, {
        offset: last.nextOffset,
        page: true,
      });
      setMore((prev) => [...prev, page]);
    } catch (err) {
      Alert.alert(
        'Could not load more',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const markReviewed = async () => {
    if (client === null || busy) return;
    setBusy(true);
    try {
      await client.markDocReviewed(ref);
      buzz('success');
      await live.refresh();
    } catch (err) {
      Alert.alert(
        'Could not mark it reviewed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      refreshControl={
        <RefreshControl
          refreshing={live.loading}
          onRefresh={() => {
            setMore([]);
            void live.refresh();
          }}
        />
      }
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <Stack.Screen options={{ title: doc?.title ?? 'Doc' }} />
      <ConnectionNotice />
      {doc === undefined ? (
        live.error === null ? null : (
          <Card>
            <Body>{live.error}</Body>
          </Card>
        )
      ) : (
        <>
          <Card>
            <TitleRow title={doc.title} right={<Chip {...docChip(doc)} />} />
            <Meta>
              {`${doc.handle} · rev ${doc.head.n} · updated ${ago(doc.updatedAt)}`}
            </Meta>
            {doc.problem === undefined ? null : (
              <Body muted>{doc.problem}</Body>
            )}
            {doc.unreviewed ? (
              <Row>
                <Button
                  label="Mark reviewed"
                  tone="primary"
                  disabled={busy}
                  onPress={() => void markReviewed()}
                />
              </Row>
            ) : null}
          </Card>
          <Card>
            {text.trim() === '' ? (
              <Body muted>This doc is empty.</Body>
            ) : (
              docBlocks(text).map((block, i) => (
                // Blocks have no identity beyond their place in the doc.
                // oxlint-disable-next-line react/no-array-index-key
                <Block key={i} block={block} />
              ))
            )}
            {last?.nextOffset == null ? null : (
              <Row>
                <Button
                  label={busy ? 'Loading…' : 'Read more'}
                  disabled={busy}
                  onPress={() => void loadMore()}
                />
              </Row>
            )}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  heading: { fontFamily: font.semibold, marginTop: 6 },
  text: { fontFamily: font.regular, fontSize: size.body, lineHeight: 21 },
  bullet: { flexDirection: 'row', gap: 8 },
});
