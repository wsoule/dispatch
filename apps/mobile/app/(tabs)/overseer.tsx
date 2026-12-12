import { buildOverseerThread } from '@dispatch/client';
import * as Haptics from 'expo-haptics';
import { useNavigation } from 'expo-router';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Markdown } from '../../src/markdownView';
import {
  foldTools,
  type OverseerCardRef,
  type OverseerRow,
  toolName,
  toolsSummary,
} from '../../src/overseer';
import { font, radius, size, toneColours, useColours } from '../../src/theme';
import {
  Body,
  Button,
  Card,
  ConnectionNotice,
  Empty,
  Meta,
  Row,
  TitleRow,
} from '../../src/ui';
import { useOverseer } from '../../src/useOverseer';

// The Overseer on the phone: the daemon's current conversation, the same rows
// the desktop chat shows (buildOverseerThread), and a box to type in. Its
// proposed actions and the tool calls it parks on are native cards answered
// here; replies stream in as the model writes them, and the tools it ran fold
// behind one line. Dictation is the keyboard's own microphone.

const OUTCOME_TONE = {
  applied: 'green',
  allowed: 'green',
  answered: 'green',
  denied: 'gray',
  failed: 'red',
} as const;

/** The tool calls between two things the Overseer said: one line, and the
 *  calls themselves once tapped. */
function Tools({
  row,
  open,
  onToggle,
}: {
  row: Extract<OverseerRow, { kind: 'tools' }>;
  open: boolean;
  onToggle: () => void;
}) {
  const c = useColours();
  // A receipt with no calls beside it has nothing to open.
  const openable = row.calls.length > 0;
  return (
    <View style={s.tools}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        disabled={!openable}
        onPress={onToggle}
        hitSlop={8}
        style={[s.toolsHead, { backgroundColor: c.surface2 }]}
      >
        <Text numberOfLines={1} style={[s.toolsText, { color: c.text3 }]}>
          {toolsSummary(row)}
        </Text>
        {openable ? (
          <Text style={[s.toolsText, { color: c.text3 }]}>
            {open ? '▾' : '▸'}
          </Text>
        ) : null}
      </Pressable>
      {open
        ? row.calls.map((call) => (
            <Text
              key={call.key}
              numberOfLines={4}
              style={[
                s.tool,
                { color: call.state === 'failed' ? c.red : c.text3 },
              ]}
            >
              › {toolName(call.tool)}
              {call.text === '' ? '' : ` ${call.text}`}
            </Text>
          ))
        : null}
    </View>
  );
}

function Line({
  item,
  deciding,
  decide,
  open,
  onToggle,
}: {
  item: OverseerRow;
  deciding: string | null;
  decide: (card: OverseerCardRef, yes: boolean) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const c = useColours();
  switch (item.kind) {
    case 'message':
      return item.role === 'user' ? (
        <View style={[s.bubble, { backgroundColor: c.surface3 }]}>
          <Text style={[s.text, { color: c.text }]}>{item.text}</Text>
        </View>
      ) : (
        <Markdown text={item.text} color={c.text} />
      );
    case 'live':
      return <Markdown text={item.text} color={c.text} />;
    case 'narration':
      return <Markdown text={item.text} color={c.text2} />;
    case 'tools':
      return <Tools row={item} open={open} onToggle={onToggle} />;
    case 'outcome': {
      const t = toneColours(c, OUTCOME_TONE[item.outcome]);
      return (
        <Text numberOfLines={3} style={[s.meta, { color: t.ink }]}>
          {item.text}
        </Text>
      );
    }
    case 'confirm': {
      const busy = deciding === item.action.id;
      const card: OverseerCardRef = {
        kind: 'action',
        actionId: item.action.id,
      };
      return (
        <Card tone="amber">
          <TitleRow
            title="The Overseer wants to"
            right={<Meta>{item.action.tool}</Meta>}
          />
          <Body>{item.action.summary}</Body>
          <Row>
            <Button
              label="Confirm"
              tone="primary"
              disabled={deciding !== null}
              onPress={() => decide(card, true)}
            />
            <Button
              label="Cancel"
              tone="danger"
              disabled={deciding !== null}
              onPress={() => decide(card, false)}
            />
            {busy ? <ActivityIndicator /> : null}
          </Row>
        </Card>
      );
    }
    case 'approve': {
      const busy = deciding === item.approval.requestId;
      const card: OverseerCardRef = {
        kind: 'approval',
        requestId: item.approval.requestId,
      };
      return (
        <Card tone="amber">
          <TitleRow title={`Allow ${item.approval.toolName}?`} right={null} />
          <Body mono lines={6}>
            {item.approval.summary}
          </Body>
          <Row>
            <Button
              label="Allow"
              tone="primary"
              disabled={deciding !== null}
              onPress={() => decide(card, true)}
            />
            <Button
              label="Deny"
              tone="danger"
              disabled={deciding !== null}
              onPress={() => decide(card, false)}
            />
            {busy ? <ActivityIndicator /> : null}
          </Row>
        </Card>
      );
    }
    case 'pending':
      return (
        <View style={s.working}>
          <ActivityIndicator size="small" color={c.blue} />
          <Text style={[s.meta, { color: c.text3 }]}>Working…</Text>
        </View>
      );
    case 'failed':
      return <Text style={[s.meta, { color: c.red }]}>{item.error}</Text>;
    case 'notice':
      return (
        <View style={s.notice}>
          <View style={[s.rule, { backgroundColor: c.border }]} />
          <Text style={[s.meta, { color: c.text3 }]}>{item.text}</Text>
          <View style={[s.rule, { backgroundColor: c.border }]} />
        </View>
      );
    case 'door':
      return (
        <Text style={[s.meta, { color: c.text3 }]}>
          Opened {item.door.url ?? 'Tasks'} on the Mac
        </Text>
      );
  }
}

export default function Overseer() {
  const view = useOverseer();
  const c = useColours();
  const navigation = useNavigation();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<OverseerRow>>(null);
  // Follow the newest line only while the reader is at it: not once they
  // scroll back, nor when opening tool calls grows the list under them.
  const following = useRef(true);
  // Whether the scroll under way is the reader's. The list's own scroll to the
  // end can finish short of it, while long replies are still being laid out.
  const dragged = useRef(false);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());

  const rows = useMemo(
    () => foldTools(buildOverseerThread(view.record, view.live)),
    [view.record, view.live]
  );
  const running = view.record?.state === 'running';

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        view.record === undefined ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={view.startOver}
            style={{ paddingHorizontal: 16 }}
          >
            <Text style={{ color: c.accentInk, fontFamily: font.medium }}>
              New
            </Text>
          </Pressable>
        ),
    });
  }, [navigation, view.record, view.startOver, c.accentInk]);

  const toggle = (key: string) => {
    following.current = false;
    setOpened((was) => {
      const next = new Set(was);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  const onScrolled = ({
    nativeEvent: { contentOffset, contentSize, layoutMeasurement },
  }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!dragged.current) return;
    following.current =
      contentOffset.y + layoutMeasurement.height > contentSize.height - 60;
  };

  const fail = (err: unknown) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setError(err instanceof Error ? err.message : String(err));
  };

  const send = async () => {
    const line = text.trim();
    if (line === '') return;
    setSending(true);
    dragged.current = false;
    following.current = true;
    setError(null);
    try {
      await view.send(line);
      setText('');
    } catch (err) {
      fail(err);
    } finally {
      setSending(false);
    }
  };

  const decide = (card: OverseerCardRef, yes: boolean) => {
    setError(null);
    view
      .decide(card, yes)
      .then(
        () =>
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success
          ),
        fail
      );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
      keyboardVerticalOffset={100}
    >
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(item) => item.key}
        ListHeaderComponent={<ConnectionNotice />}
        renderItem={({ item }) => (
          <View style={s.row}>
            <Line
              item={item}
              deciding={view.deciding}
              decide={decide}
              open={opened.has(item.key)}
              onToggle={() => toggle(item.key)}
            />
          </View>
        )}
        ListEmptyComponent={
          view.loaded ? (
            <Empty>
              {view.error ??
                'Ask the Overseer anything: what is stuck, what landed, what to start next.'}
            </Empty>
          ) : (
            <ActivityIndicator style={{ marginTop: 48 }} />
          )
        }
        extraData={opened}
        onScrollBeginDrag={() => {
          dragged.current = true;
          following.current = false;
        }}
        onScrollEndDrag={onScrolled}
        onMomentumScrollEnd={(event) => {
          onScrolled(event);
          dragged.current = false;
        }}
        onContentSizeChange={() => {
          if (following.current) list.current?.scrollToEnd({ animated: true });
        }}
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingBottom: 12 }}
      />
      {error === null ? null : (
        <Text style={[s.meta, s.error, { color: c.red }]}>{error}</Text>
      )}
      <View
        style={[
          s.composer,
          { backgroundColor: c.surface, borderColor: c.borderStrong },
        ]}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={
            view.record === undefined
              ? 'Ask the Overseer…'
              : 'Reply to the Overseer…'
          }
          placeholderTextColor={c.text4}
          multiline
          style={[s.input, { color: c.text }]}
        />
        {running && text.trim() === '' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop"
            onPress={() => void view.stop().catch(fail)}
            style={[s.send, { backgroundColor: c.surface3 }]}
          >
            <View style={[s.stopGlyph, { backgroundColor: c.text }]} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={sending || text.trim() === ''}
            onPress={() => void send()}
            style={[
              s.send,
              {
                backgroundColor: c.accent,
                opacity: sending || text.trim() === '' ? 0.4 : 1,
              },
            ]}
          >
            <Text style={[s.sendGlyph, { color: c.onAccent }]}>↑</Text>
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  row: { marginTop: 10 },
  text: { fontFamily: font.regular, fontSize: size.body, lineHeight: 22 },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    marginHorizontal: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderBottomRightRadius: 4,
  },
  tool: {
    fontFamily: font.mono,
    fontSize: size.mono,
    lineHeight: 17,
    marginLeft: 10,
  },
  tools: { marginHorizontal: 16, gap: 8 },
  toolsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderRadius: radius.lg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  toolsText: {
    fontFamily: font.medium,
    fontSize: size.small,
    flexShrink: 1,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: size.small,
    marginHorizontal: 16,
  },
  working: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
  },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  error: { marginBottom: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: radius.xl * 2,
  },
  input: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: size.body,
    maxHeight: 120,
    paddingTop: 8,
    paddingBottom: 8,
  },
  send: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendGlyph: { fontFamily: font.semibold, fontSize: 18 },
  stopGlyph: { width: 12, height: 12, borderRadius: 2 },
});
