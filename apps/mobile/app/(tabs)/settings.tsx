import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  type ImageSourcePropType,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { diagnosticsText, ISSUES_URL, relayHost } from '../../src/about';
import { backgroundAvailable } from '../../src/background';
import { statusText } from '../../src/connection';
import { ROW_ICONS } from '../../src/icons';
import { resetNews } from '../../src/news';
import {
  askPermission,
  sendTestNotification,
  usePermission,
} from '../../src/notifications';
import {
  type Appearance,
  DEFAULT_PREFS,
  type Prefs,
  type StartTab,
} from '../../src/prefs';
import { useRemote } from '../../src/remote';
import { useSettings } from '../../src/settings';
import {
  font,
  radius,
  size,
  type Tone,
  toneColours,
  useColours,
} from '../../src/theme';
import {
  Body,
  Button,
  Card,
  Chip,
  Meta,
  Row,
  SectionLabel,
  Segments,
  Title,
  TitleRow,
  useConnectionView,
} from '../../src/ui';

// The Settings tab: the rest of the board to browse (every task, the board,
// milestones, docs), then settings on this phone: the Macs it is paired with,
// what to be notified about, how the app feels, help, and what build it is.

/** The screens a tap away from here, in the order the desktop's sidebar
 *  lists them. */
const BROWSE = [
  {
    href: '/tasks',
    title: 'Tasks',
    about: 'Every task, searchable',
    icon: ROW_ICONS.tasks,
  },
  {
    href: '/board',
    title: 'Board',
    about: 'Every task by status',
    icon: ROW_ICONS.board,
  },
  {
    href: '/milestones',
    title: 'Milestones',
    about: 'Fan-outs, what landed, what they spent',
    icon: ROW_ICONS.milestones,
  },
  {
    href: '/docs',
    title: 'Docs',
    about: 'Specs and plans, to read and review',
    icon: ROW_ICONS.docs,
  },
] as const;

type NotifyPrefs = Prefs['notifications'];

/** A labelled switch, with an optional line under the label. */
function Toggle({
  label,
  detail,
  value,
  disabled,
  onChange,
}: {
  label: string;
  detail?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const c = useColours();
  return (
    <View style={[s.toggle, disabled === true ? { opacity: 0.45 } : null]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[s.label, { color: c.text }]}>{label}</Text>
        {detail === undefined ? null : (
          <Text style={[s.detail, { color: c.text3 }]}>{detail}</Text>
        )}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: c.accent, false: c.surface3 }}
      />
    </View>
  );
}

/** An icon in a small tinted square, as iOS Settings marks its rows. */
function IconTile({
  source,
  tone,
}: {
  source: ImageSourcePropType;
  tone: Tone;
}) {
  const t = toneColours(useColours(), tone);
  return (
    <View style={[s.tile, { backgroundColor: t.soft, borderColor: t.line }]}>
      <Image source={source} style={[s.tileGlyph, { tintColor: t.ink }]} />
    </View>
  );
}

/** A tappable row: an icon tile, a title with an optional line under it,
 *  and a chevron when it opens another screen. */
function LinkRow({
  icon,
  tone = 'accent',
  title,
  detail,
  chevron = true,
  danger = false,
  onPress,
}: {
  icon: ImageSourcePropType;
  tone?: Tone;
  title: string;
  detail?: string;
  chevron?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  const c = useColours();
  return (
    <Pressable
      accessibilityRole={chevron ? 'link' : 'button'}
      onPress={onPress}
      style={({ pressed }) => [s.linkRow, pressed ? { opacity: 0.6 } : null]}
    >
      <IconTile source={icon} tone={tone} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[s.label, { color: danger ? c.red : c.text }]}>
          {title}
        </Text>
        {detail === undefined ? null : (
          <Text style={[s.detail, { color: c.text3 }]}>{detail}</Text>
        )}
      </View>
      {chevron ? <Text style={[s.chevron, { color: c.text3 }]}>›</Text> : null}
    </Pressable>
  );
}

function BrowseSection() {
  return (
    <>
      <SectionLabel>Browse</SectionLabel>
      <Card>
        {BROWSE.map((item) => (
          <LinkRow
            key={item.href}
            icon={item.icon}
            title={item.title}
            detail={item.about}
            onPress={() => router.push(item.href)}
          />
        ))}
      </Card>
    </>
  );
}

function MacSection() {
  const { paired, macs, status, switchTo, forget, retry } = useRemote();
  const view = useConnectionView();
  const connected = status.kind === 'ready';
  return (
    <>
      <SectionLabel>Mac</SectionLabel>
      <Card>
        <TitleRow
          title={paired?.daemonName ?? 'No Mac paired'}
          right={
            paired === null ? null : (
              <Chip
                label={
                  connected
                    ? 'Connected'
                    : view?.kind === 'connecting'
                      ? 'Connecting'
                      : 'Offline'
                }
                tone={connected ? 'green' : (view?.tone ?? 'amber')}
              />
            )
          }
        />
        <Meta>{view === null ? statusText(status) : view.title}</Meta>
        {view === null || view.kind === 'connecting' ? null : (
          <Body muted>{view.detail}</Body>
        )}
        <Row>
          {connected ? null : <Button label="Reconnect" onPress={retry} />}
          <Button
            label="Pair another Mac"
            onPress={() => router.push('/pair')}
          />
        </Row>
      </Card>

      {macs.length < 2 ? null : (
        <Card>
          <Title>Your Macs</Title>
          <Meta>Tap one to switch. Each keeps its own keys.</Meta>
          {macs.map((mac) => {
            const current = mac.daemonId === paired?.daemonId;
            return (
              <Pressable
                key={mac.daemonId}
                accessibilityRole="button"
                accessibilityState={{ selected: current }}
                disabled={current}
                onPress={() => void switchTo(mac.daemonId)}
              >
                <View style={{ paddingVertical: 8 }}>
                  <TitleRow
                    title={mac.daemonName}
                    right={
                      current ? <Chip label="In use" tone="accent" /> : null
                    }
                  />
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}

      {paired === null ? null : (
        <Card>
          <Title>Forget {paired.daemonName}</Title>
          <Body muted>
            Removes its keys from this phone
            {macs.length > 1 ? ' and switches to your next Mac' : ''}. Unpair
            the phone on the Mac too (Settings › Devices), so it stops trusting
            this phone.
          </Body>
          <Row>
            <Button
              label="Forget"
              tone="danger"
              onPress={() =>
                Alert.alert(`Forget ${paired.daemonName}?`, undefined, [
                  { text: 'Not now', style: 'cancel' },
                  {
                    text: 'Forget',
                    style: 'destructive',
                    onPress: () => void forget(paired.daemonId),
                  },
                ])
              }
            />
          </Row>
        </Card>
      )}
    </>
  );
}

function NotificationsSection() {
  const { paired } = useRemote();
  const { prefs, update } = useSettings();
  const [permission, refreshPermission] = usePermission();
  const [background, setBackground] = useState<boolean | null>(null);
  const n = prefs.notifications;
  const set = (change: Partial<NotifyPrefs>) =>
    update((p) => ({ ...p, notifications: { ...p.notifications, ...change } }));

  useEffect(() => {
    void backgroundAvailable()
      .then(setBackground)
      .catch(() => setBackground(false));
  }, []);

  const denied = permission === 'denied';
  const on = n.enabled && permission === 'granted';

  const turnOn = async () => {
    const answer = permission === 'granted' ? 'granted' : await askPermission();
    await refreshPermission();
    if (answer !== 'granted') return;
    // Start from what the Mac has now, rather than announcing everything
    // that happened while notifications were off.
    if (paired !== null) await resetNews(paired.daemonId).catch(() => {});
    set({ enabled: true });
  };

  return (
    <>
      <SectionLabel>Notifications</SectionLabel>
      <Card>
        <Toggle
          label="Notify me"
          detail="When an agent needs you or a run ends, even with the app closed."
          value={on}
          disabled={denied}
          onChange={(value) => {
            if (value) void turnOn();
            else set({ enabled: false });
          }}
        />
        {denied ? (
          <>
            <Body muted>
              Notifications are off for Dispatch in iOS Settings. Turn them on
              there, then come back.
            </Body>
            <Row>
              <Button
                label="Open iOS Settings"
                onPress={() => void Linking.openSettings()}
              />
            </Row>
          </>
        ) : null}
      </Card>

      <Card>
        <Title>Tell me when</Title>
        <Toggle
          label="An agent needs me"
          detail="Tool approvals, questions, and edits outside a run's scope."
          value={n.decisions}
          disabled={!on}
          onChange={(value) => set({ decisions: value })}
        />
        <Toggle
          label="A run fails"
          detail="Failed or interrupted before it finished."
          value={n.failed}
          disabled={!on}
          onChange={(value) => set({ failed: value })}
        />
        <Toggle
          label="A run is ready for review"
          value={n.review}
          disabled={!on}
          onChange={(value) => set({ review: value })}
        />
      </Card>

      <Card>
        <Title>Delivery</Title>
        <Toggle
          label="While the app is open"
          detail="Show a banner even when you are looking at Dispatch."
          value={n.whileOpen}
          disabled={!on}
          onChange={(value) => set({ whileOpen: value })}
        />
        <Toggle
          label="Check in the background"
          detail={
            background === false
              ? 'Background App Refresh is off for Dispatch, or Low Power Mode is on.'
              : 'iOS wakes Dispatch now and then, at least 15 minutes apart, to look for news.'
          }
          value={n.background}
          disabled={!on}
          onChange={(value) => set({ background: value })}
        />
        <Meta>
          Instant alerts with the app closed need push, which is coming. Until
          then, closed-app alerts arrive when iOS lets Dispatch check.
        </Meta>
        <Row>
          <Button
            label="Send a test"
            disabled={!on}
            onPress={() =>
              void sendTestNotification(paired?.daemonName ?? 'your Mac')
            }
          />
        </Row>
      </Card>
    </>
  );
}

const APPEARANCES: { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const START_TAB_OPTIONS: { value: StartTab; label: string }[] = [
  { value: 'index', label: 'Needs you' },
  { value: 'runs', label: 'Runs' },
  { value: 'overseer', label: 'Overseer' },
  { value: 'review', label: 'Review' },
];

function AppSection() {
  const { prefs, update } = useSettings();
  return (
    <>
      <SectionLabel>App</SectionLabel>
      <Card>
        <Title>Appearance</Title>
        <Segments
          options={APPEARANCES}
          value={prefs.appearance}
          onChange={(value) => update((p) => ({ ...p, appearance: value }))}
        />
        <Title>Open to</Title>
        <Meta>
          The tab Dispatch shows at launch. A notification still opens what it
          was about.
        </Meta>
        <Segments
          options={START_TAB_OPTIONS}
          value={prefs.startTab}
          onChange={(value) => update((p) => ({ ...p, startTab: value }))}
        />
        <Toggle
          label="Haptics"
          detail="A tap of feedback when an answer is sent or something fails."
          value={prefs.haptics}
          onChange={(value) => update((p) => ({ ...p, haptics: value }))}
        />
        <Toggle
          label="Show archived runs"
          detail="List archived runs on the Runs tab instead of hiding them."
          value={prefs.showArchived}
          onChange={(value) => update((p) => ({ ...p, showArchived: value }))}
        />
      </Card>
    </>
  );
}

function HelpSection() {
  const { paired, macs, status } = useRemote();
  const { update } = useSettings();
  const share = () =>
    void Share.share({
      message: diagnosticsText({
        version: Constants.expoConfig?.version ?? '—',
        build: Constants.expoConfig?.ios?.buildNumber ?? null,
        ios: String(Platform.Version),
        mac: paired?.daemonName ?? null,
        link: statusText(status),
        relay: paired === null ? null : relayHost(paired.relay),
        pairedMacs: macs.length,
      }),
    });
  const reset = () =>
    Alert.alert(
      'Reset settings?',
      'Notifications turn off, and appearance, haptics and the rest go back to how they started. Your paired Macs stay.',
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => update(() => DEFAULT_PREFS),
        },
      ]
    );
  return (
    <>
      <SectionLabel>Help</SectionLabel>
      <Card>
        <LinkRow
          icon={ROW_ICONS.help}
          title="Report a problem"
          detail="Opens a new issue on GitHub"
          onPress={() => void Linking.openURL(ISSUES_URL)}
        />
        <LinkRow
          icon={ROW_ICONS.share}
          title="Share diagnostics"
          detail="Versions and link state, to paste into a report. No keys."
          chevron={false}
          onPress={share}
        />
        <LinkRow
          icon={ROW_ICONS.reset}
          tone="red"
          title="Reset settings"
          chevron={false}
          danger
          onPress={reset}
        />
      </Card>
    </>
  );
}

function AboutSection() {
  const { paired } = useRemote();
  const version = Constants.expoConfig?.version ?? '—';
  const build = Constants.expoConfig?.ios?.buildNumber;
  const relay = paired === null ? null : relayHost(paired.relay);
  return (
    <>
      <SectionLabel>About</SectionLabel>
      <Card>
        <TitleRow
          title="Dispatch for iPhone"
          right={
            <Meta>
              {version}
              {build === undefined ? '' : ` (${build})`}
            </Meta>
          }
        />
        <Meta>iOS {String(Platform.Version)}</Meta>
        {relay === null ? null : <Meta>Relay: {relay}</Meta>}
        <Body muted>
          Requests go through the relay encrypted end to end. The relay sees
          only that your phone and Mac are talking, never what they say.
        </Body>
      </Card>
    </>
  );
}

export default function Settings() {
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
      <BrowseSection />
      <MacSection />
      <NotificationsSection />
      <AppSection />
      <HelpSection />
      <AboutSection />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  label: { fontFamily: font.medium, fontSize: size.body },
  detail: { fontFamily: font.regular, fontSize: size.small, lineHeight: 18 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  tile: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileGlyph: { width: 18, height: 18 },
  chevron: { fontFamily: font.regular, fontSize: size.heading },
});
