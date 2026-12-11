import { type ApiClient, createApiClient } from '@dispatch/client';
import {
  fromBase64Url,
  publicKeyOf,
  type RelaySocket,
  RemoteConnection,
} from '@dispatch/remote';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { type MacList, type Paired, parseMacList } from './macs';

// The pieces of the link to a Mac that do not need React: the keychain, and
// making a RemoteConnection and an API client over it. The app's provider
// (src/remote.tsx) and the background check (src/background.ts) both use
// them, so a check while the app is closed talks to the Mac exactly as the
// open app does.

// Every paired Mac's keys and which one is in use (src/macs.ts). Builds
// that knew one Mac wrote it under v1; parseMacList still reads that.
const STORE_KEY = 'dispatch.pairing.v1';
/** Requests name the daemon by path only; the tunnel ignores the origin. */
export const DAEMON = 'dispatch-remote://daemon';

/**
 * How everything the app keeps in the keychain is stored: on this device
 * only, never in a backup, and readable once the phone has been unlocked
 * after a restart. Earlier builds used "only while unlocked"; that left a
 * background check, which iOS mostly runs with the screen locked, unable to
 * read the keys it needs.
 */
const KEYCHAIN: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export function readKey(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key, KEYCHAIN);
}

export function writeKey(key: string, value: string): Promise<void> {
  return SecureStore.setItemAsync(key, value, KEYCHAIN);
}

export function deleteKey(key: string): Promise<void> {
  return SecureStore.deleteItemAsync(key, KEYCHAIN);
}

export async function readMacs(): Promise<MacList> {
  return parseMacList(await readKey(STORE_KEY));
}

export function writeMacs(list: MacList): Promise<void> {
  if (list.macs.length === 0) return deleteKey(STORE_KEY);
  return writeKey(STORE_KEY, JSON.stringify(list));
}

const random = (length: number) => getRandomBytes(length);
const socket = (url: string) => new WebSocket(url) as unknown as RelaySocket;

export function connectionFor(
  paired: Paired,
  options: {
    pairing?: { offerId: string; code: Uint8Array; name: string };
    requestTimeoutMs?: number;
  } = {}
): RemoteConnection {
  const secretKey = fromBase64Url(paired.phoneSecret);
  return new RemoteConnection({
    relay: paired.relay,
    daemonId: paired.daemonId,
    daemonKey: fromBase64Url(paired.daemonKey),
    phone: { secretKey, publicKey: publicKeyOf(secretKey) },
    ...(options.pairing === undefined ? {} : { pairing: options.pairing }),
    ...(options.requestTimeoutMs === undefined
      ? {}
      : { requestTimeoutMs: options.requestTimeoutMs }),
    createWebSocket: socket,
    random,
  });
}

export function clientFor(connection: RemoteConnection): ApiClient {
  return createApiClient(DAEMON, undefined, {
    fetch: connection.fetch as typeof fetch,
  });
}

/** A fresh phone secret for a new pairing. */
export function newPhoneSecret(): Uint8Array {
  return random(32);
}
