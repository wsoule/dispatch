import type { RemoteStatus } from '@dispatch/remote';

import type { Tone } from './theme';

// How the app describes its link to the Mac, as a person reads it. Pure, so
// the wording and the "don't flicker" rule are tested without a socket.
//
// The connection retries on a backoff, and every retry passes through
// `connecting` for a moment before it settles again. Shown as is, a Mac that
// is simply closed makes the banner flip between a spinner and "offline"
// every few seconds. So while a retry is in flight, the app keeps describing
// the last state it settled in, with a small spinner, and only the very first
// connection (nothing settled yet, or the link was fine until now) reads as
// "Connecting".

/** A status the connection rested in: anything but `connecting`. */
export type SettledStatus = Exclude<RemoteStatus, { kind: 'connecting' }>;

export interface ConnectionView {
  /** Which situation this is, for screens that branch on it. */
  kind: 'connecting' | 'offline' | 'unreachable' | 'refused' | 'stopped';
  tone: Tone;
  title: string;
  detail: string;
  /** A retry is in flight: show a spinner beside the text. */
  busy: boolean;
  /** Whether a Retry button can help. A refusal needs a new pairing. */
  canRetry: boolean;
}

/** What to show for the link, or null when it is ready. `settled` is the last
 *  status that was not `connecting`. */
export function connectionView(
  status: RemoteStatus,
  settled: SettledStatus | null,
  macName: string
): ConnectionView | null {
  if (status.kind === 'ready') return null;
  if (status.kind === 'connecting') {
    if (
      settled === null ||
      settled.kind === 'ready' ||
      settled.kind === 'stopped'
    )
      return {
        kind: 'connecting',
        tone: 'blue',
        title: `Connecting to ${macName}…`,
        detail: 'Through the relay, encrypted end to end.',
        busy: true,
        canRetry: false,
      };
    const view = settledView(settled, macName);
    return view === null ? null : { ...view, busy: true };
  }
  return settledView(status, macName);
}

function settledView(
  status: SettledStatus,
  macName: string
): ConnectionView | null {
  switch (status.kind) {
    case 'ready':
      return null;
    case 'offline':
      return {
        kind: 'offline',
        tone: 'amber',
        title: `${macName} isn't running Dispatch`,
        detail:
          'Open Dispatch on your Mac, or wake it from sleep. This reconnects on its own when it is back.',
        busy: false,
        canRetry: true,
      };
    case 'error':
      return {
        kind: 'unreachable',
        tone: 'amber',
        title: `Can't reach ${macName}`,
        detail:
          'Check that this phone is online. Dispatch keeps trying in the background.',
        busy: false,
        canRetry: true,
      };
    case 'refused':
      return {
        kind: 'refused',
        tone: 'red',
        title: `${macName} turned this phone away`,
        detail: refusalText(status.reason),
        busy: false,
        canRetry: false,
      };
    case 'stopped':
      return {
        kind: 'stopped',
        tone: 'gray',
        title: 'Not connected',
        detail: 'Pair with a Mac in Settings to get started.',
        busy: false,
        canRetry: false,
      };
  }
}

/** Why the daemon refused this phone, and what to do about it. */
export function refusalText(reason: string): string {
  switch (reason) {
    case 'pairing-expired':
      return 'That code has expired or was already used. Show a new one in Settings › Devices on your Mac.';
    case 'unknown-device':
      return 'Your Mac no longer knows this phone. Pair it again from Settings.';
    case 'wrong-daemon':
      return 'That code is for a different Mac.';
    default:
      return 'Your Mac refused the connection. Pair it again from Settings.';
  }
}

/** One short line for the link, for chips and meta text. */
export function statusText(status: RemoteStatus): string {
  switch (status.kind) {
    case 'ready':
      return `Connected to ${status.name}`;
    case 'connecting':
      return 'Connecting…';
    case 'offline':
      return 'Dispatch is not running on your Mac';
    case 'refused':
      return refusalText(status.reason);
    case 'error':
      return 'Can’t reach your Mac right now';
    case 'stopped':
      return 'Not connected';
  }
}
