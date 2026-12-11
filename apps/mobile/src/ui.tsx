import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { type ConnectionView, connectionView } from './connection';
import { useRemote } from './remote';
import {
  font,
  radius,
  size,
  type Tone,
  toneColours,
  useColours,
} from './theme';

// The app's building blocks, drawn with the desktop's tokens (src/theme.ts):
// warm neutral surfaces, soft hairlines, the purple accent for actions only,
// and status tones for what a thing is waiting on.

/** A card. A tone tints it, the way desktop marks something waiting on you
 *  in amber; untoned cards sit on the plain surface. */
export function Card({ children, tone }: { children: ReactNode; tone?: Tone }) {
  const c = useColours();
  const t = tone === undefined ? null : toneColours(c, tone);
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.surface,
          borderColor: t?.line ?? c.border,
        },
      ]}
    >
      {t === null ? null : (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: t.soft }]}
        />
      )}
      {children}
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  const c = useColours();
  return <Text style={[styles.title, { color: c.text }]}>{children}</Text>;
}

export function Body({
  children,
  muted = false,
  mono = false,
  lines,
}: {
  children: ReactNode;
  muted?: boolean;
  mono?: boolean;
  lines?: number;
}) {
  const c = useColours();
  return (
    <Text
      {...(lines === undefined ? {} : { numberOfLines: lines })}
      style={[
        mono ? styles.mono : styles.body,
        { color: muted ? c.text3 : mono ? c.text2 : c.text },
        mono ? { backgroundColor: c.surface2 } : null,
      ]}
    >
      {children}
    </Text>
  );
}

/** Small grey text under a title: when, where from, which run. */
export function Meta({ children }: { children: ReactNode }) {
  const c = useColours();
  return <Text style={[styles.meta, { color: c.text3 }]}>{children}</Text>;
}

/** A status pill: a dot and a word, tinted by tone. */
export function Chip({ label, tone }: { label: string; tone: Tone }) {
  const c = useColours();
  const t = toneColours(c, tone);
  return (
    <View style={[styles.chip, { backgroundColor: t.soft }]}>
      <View style={[styles.dot, { backgroundColor: t.ink }]} />
      <Text style={[styles.chipText, { color: t.ink }]}>{label}</Text>
    </View>
  );
}

type ButtonTone = 'primary' | 'plain' | 'danger';

export function Button({
  label,
  onPress,
  tone = 'plain',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  disabled?: boolean;
}) {
  const c = useColours();
  const fill = tone === 'primary' ? c.accent : c.surface;
  const color =
    tone === 'primary' ? c.onAccent : tone === 'danger' ? c.red : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: fill,
          borderColor: tone === 'primary' ? c.accent : c.borderStrong,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** A title with something on its right: a chip, a time. */
export function TitleRow({
  title,
  right,
}: {
  title: ReactNode;
  right: ReactNode;
}) {
  return (
    <View style={styles.titleRow}>
      <View style={{ flex: 1 }}>
        <Title>{title}</Title>
      </View>
      {right}
    </View>
  );
}

/** A small heading over a group of cards, like desktop's section eyebrows. */
export function SectionLabel({ children }: { children: ReactNode }) {
  const c = useColours();
  return <Text style={[styles.section, { color: c.text3 }]}>{children}</Text>;
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

/** A row of choices, one picked, like iOS's segmented control: the views of
 *  a list (Open, Done, All). */
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  const c = useColours();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.segments, { backgroundColor: c.surface2 }]}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              on ? { backgroundColor: c.surface, borderColor: c.border } : null,
            ]}
          >
            <Text style={[styles.buttonText, { color: on ? c.text : c.text3 }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** How long a first connection may take before the banner says so. Most
 *  connect in well under this, and a banner that flashes for half a second on
 *  every launch reads as something going wrong. */
const CONNECTING_GRACE_MS = 1500;

/** The link as src/connection.ts describes it for the Mac in use, or null
 *  while it is ready. */
export function useConnectionView(): ConnectionView | null {
  const { status, settled, paired } = useRemote();
  return connectionView(status, settled, paired?.daemonName ?? 'Your Mac');
}

/** What to show while the link is not ready, or null once it is: a card that
 *  says what is going on in words, and keeps saying it through retries. */
export function ConnectionNotice() {
  const { retry } = useRemote();
  const view = useConnectionView();
  const c = useColours();
  const firstConnect = view?.kind === 'connecting';
  const [graceOver, setGraceOver] = useState(false);
  useEffect(() => {
    if (!firstConnect) return;
    setGraceOver(false);
    const timer = setTimeout(() => setGraceOver(true), CONNECTING_GRACE_MS);
    return () => clearTimeout(timer);
  }, [firstConnect]);
  if (view === null || (firstConnect && !graceOver)) return null;
  const t = toneColours(c, view.tone);
  return (
    <View
      accessibilityRole="summary"
      style={[styles.notice, { backgroundColor: t.soft, borderColor: t.line }]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.noticeTitle}>
          {view.busy ? <ActivityIndicator size="small" color={t.ink} /> : null}
          <Text style={[styles.title, { color: t.ink, flexShrink: 1 }]}>
            {view.title}
          </Text>
        </View>
        <Text style={[styles.meta, { color: c.text2 }]}>{view.detail}</Text>
      </View>
      {view.canRetry && !view.busy ? (
        <Button label="Retry" onPress={retry} />
      ) : null}
    </View>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const c = useColours();
  return (
    <Text style={[styles.body, styles.empty, { color: c.text3 }]}>
      {children}
    </Text>
  );
}

/** "3m ago", "2h ago": how long something has waited. */
export function ago(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginHorizontal: 16,
    marginTop: 12,
    gap: 8,
    overflow: 'hidden',
  },
  title: {
    fontFamily: font.semibold,
    fontSize: size.heading - 1,
    letterSpacing: -0.1,
  },
  body: { fontFamily: font.regular, fontSize: size.body, lineHeight: 21 },
  meta: { fontFamily: font.regular, fontSize: size.small },
  mono: {
    fontFamily: font.mono,
    fontSize: size.mono,
    lineHeight: 18,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    overflow: 'hidden',
  },
  section: {
    fontFamily: font.medium,
    fontSize: size.caption,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginHorizontal: 18,
    marginTop: 20,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  button: {
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  buttonText: { fontFamily: font.medium, fontSize: size.body },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontFamily: font.medium, fontSize: size.caption },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    margin: 16,
    marginBottom: 0,
    padding: 12,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noticeTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { textAlign: 'center', marginTop: 48, marginHorizontal: 32 },
  segments: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    padding: 2,
    gap: 2,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.lg - 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingVertical: 6,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: font.regular,
    fontSize: size.body,
  },
});
