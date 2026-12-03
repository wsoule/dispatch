import { describe, expect, test } from 'bun:test';

import { connectionView, statusText } from '../src/connection';

const MAC = "Ada's Mac";

describe('the connection banner', () => {
  test('is hidden while the link is ready', () => {
    const ready = { kind: 'ready', name: MAC, device: 'd' } as const;
    expect(connectionView(ready, ready, MAC)).toBeNull();
  });

  test('says "Connecting" on the first try', () => {
    const view = connectionView({ kind: 'connecting' }, null, MAC);
    expect(view?.kind).toBe('connecting');
    expect(view?.title).toBe(`Connecting to ${MAC}…`);
    expect(view?.busy).toBe(true);
  });

  test('says "Connecting" when a working link drops and retries', () => {
    const view = connectionView(
      { kind: 'connecting' },
      { kind: 'ready', name: MAC, device: 'd' },
      MAC
    );
    expect(view?.kind).toBe('connecting');
  });

  test('names the Mac and how to fix it when Dispatch is not running', () => {
    const view = connectionView({ kind: 'offline' }, { kind: 'offline' }, MAC);
    expect(view?.kind).toBe('offline');
    expect(view?.title).toBe(`${MAC} isn't running Dispatch`);
    expect(view?.detail).toContain('Open Dispatch on your Mac');
    expect(view?.canRetry).toBe(true);
  });

  test('keeps the offline wording through a retry, with a spinner', () => {
    const view = connectionView(
      { kind: 'connecting' },
      { kind: 'offline' },
      MAC
    );
    expect(view?.kind).toBe('offline');
    expect(view?.busy).toBe(true);
  });

  test('never shows the socket error text', () => {
    const view = connectionView(
      { kind: 'error', message: 'disconnected' },
      { kind: 'error', message: 'disconnected' },
      MAC
    );
    expect(view?.kind).toBe('unreachable');
    expect(view?.title).not.toContain('disconnected');
    expect(view?.detail).not.toContain('disconnected');
    expect(
      statusText({ kind: 'error', message: 'disconnected' })
    ).not.toContain('disconnected');
  });

  test('offers no retry when the Mac refused this phone', () => {
    const refused = { kind: 'refused', reason: 'unknown-device' } as const;
    const view = connectionView(refused, refused, MAC);
    expect(view?.tone).toBe('red');
    expect(view?.canRetry).toBe(false);
    expect(view?.detail).toContain('Pair it again');
  });
});
