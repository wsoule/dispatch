import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { backgroundAvailable } from '../../src/background';
import { statusText } from '../../src/connection';
import { resetNews } from '../../src/news';
import {
  askPermission,
  sendTestNotification,
  usePermission,
} from '../../src/notifications';
import type { Appearance, Prefs } from '../../src/prefs';
import { useRemote } from '../../src/remote';
import { useSettings } from '../../src/settings';
import { font, size, useColours } from '../../src/theme';
import {
  Body,
  Button,
  Card,
  Chip,
  Meta,
  Row,
  SectionLabel,
  Title,
  TitleRow,
  useConnectionView,
} from '../../src/ui';

// Settings on this phone: the Macs it is paired with, what to be notified
// about, how the app feels, and what build it is.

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

function AppSection() {
  const { prefs, update } = useSettings();
  return (
    <>
      <SectionLabel>App</SectionLabel>
      <Card>
        <Title>Appearance</Title>
        <Row>
          {APPEARANCES.map((a) => (
            <Button
              key={a.value}
              label={a.label}
              tone={prefs.appearance === a.value ? 'primary' : 'plain'}
              onPress={() => update((p) => ({ ...p, appearance: a.value }))}
            />
          ))}
        </Row>
        <Toggle
          label="Haptics"
          detail="A tap of feedback when an answer is sent or something fails."
          value={prefs.haptics}
          onChange={(value) => update((p) => ({ ...p, haptics: value }))}
        />
      </Card>
    </>
  );
}

function AboutSection() {
  const { paired } = useRemote();
  const version = Constants.expoConfig?.version ?? '—';
  const relay = paired === null ? null : paired.relay.replace(/^wss?:\/\//, '');
  return (
    <>
      <SectionLabel>About</SectionLabel>
      <Card>
        <TitleRow title="Dispatch for iPhone" right={<Meta>{version}</Meta>} />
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
      <MacSection />
      <NotificationsSection />
      <AppSection />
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
});
