import { describe, expect, it } from 'bun:test';

import { connectEvents, reconnectDelay } from '../src/api';
import type { EventStreamStatus, SocketLike } from '../src/api';

// Plain setTimeout-based sleep rather than `Bun.sleep` — this package's
// tsconfig deliberately excludes the ambient `Bun` global (it targets the
// browser, same as @dispatch/web), so tests stick to portable APIs.
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Minimal stand-in for a DOM WebSocket: tracks its registered listeners and
// lets tests fire them directly, so connectEvents's reconnect/backoff logic
// can be exercised without a real WS server. `close()` just flips a flag —
// there's nothing else to simulate closing.
class FakeSocket implements SocketLike {
  closed = false;
  private readonly messageListeners: ((event: { data: unknown }) => void)[] =
    [];
  private readonly closeListeners: (() => void)[] = [];
  private readonly errorListeners: (() => void)[] = [];

  addEventListener(
    type: 'message' | 'close' | 'error',
    listener: ((event: { data: unknown }) => void) | (() => void)
  ): void {
    if (type === 'message') {
      this.messageListeners.push(
        listener as (event: { data: unknown }) => void
      );
    } else if (type === 'close') {
      this.closeListeners.push(listener as () => void);
    } else {
      this.errorListeners.push(listener as () => void);
    }
  }

  close(): void {
    this.closed = true;
  }

  emitMessage(data: unknown): void {
    for (const listener of this.messageListeners) listener({ data });
  }

  emitClose(): void {
    for (const listener of this.closeListeners) listener();
  }

  emitError(): void {
    for (const listener of this.errorListeners) listener();
  }
}

// A non-empty baseUrl throughout — connectEvents falls back to
// `window.location.origin` for an empty one, and there's no `window` global
// under bun:test.
const BASE_URL = 'http://127.0.0.1:4771';

describe('connectEvents', () => {
  it('opens exactly one socket up front', () => {
    const created: FakeSocket[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
    });

    expect(created.length).toBe(1);
    dispose();
  });

  it('calls onChange only for task.changed, ignoring hello and malformed frames', () => {
    const created: FakeSocket[] = [];
    let changeCount = 0;
    const dispose = connectEvents(
      BASE_URL,
      () => {
        changeCount++;
      },
      {
        createSocket: () => {
          const socket = new FakeSocket();
          created.push(socket);
          return socket;
        },
      }
    );

    created[0].emitMessage('not json');
    created[0].emitMessage(JSON.stringify({ type: 'hello', version: '0.0.1' }));
    created[0].emitMessage(JSON.stringify({ type: 'task.changed' }));

    expect(changeCount).toBe(1);
    dispose();
  });

  it('calls onEvent for every parsed frame, including run.* events onChange ignores', () => {
    const created: FakeSocket[] = [];
    const seen: string[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      onEvent: (event) => seen.push(event.type),
    });

    created[0].emitMessage('not json');
    created[0].emitMessage(JSON.stringify({ type: 'hello', version: '0.0.1' }));
    created[0].emitMessage(JSON.stringify({ type: 'task.changed' }));
    created[0].emitMessage(JSON.stringify({ type: 'run.changed' }));
    created[0].emitMessage(
      JSON.stringify({
        runId: 'r-abc123',
        entry: { ts: '2026-01-01T00:00:00.000Z', kind: 'assistant' },
        type: 'run.log',
      })
    );
    created[0].emitMessage(
      JSON.stringify({
        message: { id: 'm-1', from: 'run:r-abc123', to: ['human:test'] },
        type: 'message.new',
      })
    );

    // The malformed frame never reaches onEvent, matching onChange's own
    // silent-drop behavior for bad JSON.
    expect(seen).toEqual([
      'hello',
      'task.changed',
      'run.changed',
      'run.log',
      'message.new',
    ]);
    dispose();
  });

  it('reconnects with a fresh socket after the current one closes', async () => {
    const created: FakeSocket[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      reconnectDelayMs: 5,
    });

    expect(created.length).toBe(1);
    created[0].emitClose();

    // Reconnect is scheduled via setTimeout(reconnectDelayMs); wait past it.
    await sleep(30);
    expect(created.length).toBe(2);

    dispose();
  });

  it('reconnects on a socket error the same way it does on close', async () => {
    const created: FakeSocket[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      reconnectDelayMs: 5,
    });

    created[0].emitError();
    await sleep(30);
    expect(created.length).toBe(2);

    dispose();
  });

  it('schedules only one reconnect when a socket fires error then close (reconnect storm regression)', async () => {
    // A failed browser WebSocket fires 'error' then 'close' for the same
    // socket. Both listeners used to call scheduleReconnect independently,
    // so a single failed connection queued two reconnect timers — each of
    // which opens its own socket that can fail the same way, doubling again
    // on every generation (measured: 16,383 sockets in 100ms with a 5ms
    // backoff). Exactly one new socket must appear after the backoff.
    const created: FakeSocket[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      reconnectDelayMs: 5,
    });

    created[0].emitError();
    created[0].emitClose();

    await sleep(30);
    expect(created.length).toBe(2);

    dispose();
  });

  it('delivers a hello from every socket generation, not just the first', async () => {
    // The desktop's daemon-restart reconciliation hangs off `hello`: a
    // restarted dispatchd drops every in-memory overseer record, and the only
    // signal that reaches the client is this frame, which the server sends
    // from its websocket `open` handler. That is worth nothing unless
    // `onEvent` is still wired to the *replacement* socket after a reconnect —
    // the generation where the restart actually happened. Without this,
    // nothing in the repo catches the listener failing to be re-registered.
    const created: FakeSocket[] = [];
    const versions: string[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      reconnectDelayMs: 5,
      onEvent: (event) => {
        if (event.type === 'hello') versions.push(event.version);
      },
    });

    created[0].emitMessage(JSON.stringify({ type: 'hello', version: '0.0.1' }));
    created[0].emitClose();
    await sleep(30);
    expect(created.length).toBe(2);

    // The daemon that answers the reconnect is a fresh process, so its
    // greeting can carry a different version than the one that went away.
    created[1].emitMessage(JSON.stringify({ type: 'hello', version: '0.0.2' }));

    expect(versions).toEqual(['0.0.1', '0.0.2']);
    dispose();
  });

  it('dispose closes the current socket and stops further reconnects', async () => {
    const created: FakeSocket[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      reconnectDelayMs: 5,
    });

    dispose();
    expect(created[0].closed).toBe(true);

    // A close event arriving after dispose() (e.g. the underlying socket
    // finishing its teardown asynchronously) must not schedule a reconnect.
    created[0].emitClose();
    await sleep(30);
    expect(created.length).toBe(1);
  });
});

describe('reconnectDelay', () => {
  it('doubles from the base up to the cap, jittered over the upper half', () => {
    const low = () => 0;
    const high = () => 0.999_999;
    expect(reconnectDelay(1, 500, 15_000, low)).toBe(250);
    expect(reconnectDelay(1, 500, 15_000, high)).toBe(500);
    expect(reconnectDelay(3, 500, 15_000, high)).toBe(2000);
    expect(reconnectDelay(20, 500, 15_000, high)).toBe(15_000);
    expect(reconnectDelay(20, 500, 15_000, low)).toBe(7500);
  });
});

describe('connectEvents status', () => {
  function harness() {
    const created: FakeSocket[] = [];
    const statuses: EventStreamStatus[] = [];
    const dispose = connectEvents(BASE_URL, () => {}, {
      createSocket: () => {
        const socket = new FakeSocket();
        created.push(socket);
        return socket;
      },
      reconnectDelayMs: 5,
      maxReconnectDelayMs: 40,
      random: () => 0.999_999,
      onStatus: (status) => statuses.push(status),
    });
    return { created, statuses, dispose };
  }

  it('reports connecting, open on the first frame, then reconnecting', () => {
    const { created, statuses, dispose } = harness();
    expect(statuses.map((s) => s.state)).toEqual(['connecting']);
    created[0].emitMessage(JSON.stringify({ type: 'hello', version: '1' }));
    created[0].emitMessage(JSON.stringify({ type: 'task.changed' }));
    expect(statuses.map((s) => s.state)).toEqual(['connecting', 'open']);
    created[0].emitClose();
    expect(statuses.at(-1)).toMatchObject({
      state: 'reconnecting',
      failures: 1,
    });
    expect(statuses.at(-1)?.retryAt).toBeGreaterThan(Date.now() - 1);
    dispose();
  });

  it('backs off further on every failure in a row, and resets once open', async () => {
    const { created, statuses, dispose } = harness();
    created[0].emitClose();
    await sleep(15);
    created[1].emitClose();
    await sleep(25);
    expect(created.length).toBe(3);
    const failures = statuses
      .filter((s) => s.state === 'reconnecting')
      .map((s) => s.failures);
    expect(failures).toEqual([1, 2]);
    created[2].emitMessage(JSON.stringify({ type: 'hello', version: '1' }));
    created[2].emitClose();
    expect(statuses.at(-1)).toMatchObject({
      state: 'reconnecting',
      failures: 1,
    });
    dispose();
  });

  // React Native defines `window` as its global object, with no
  // `addEventListener` on it.
  it('opens and closes where window cannot add listeners', () => {
    const globals = globalThis as { window?: unknown };
    const had = Object.getOwnPropertyDescriptor(globals, 'window');
    Object.defineProperty(globals, 'window', {
      value: {},
      configurable: true,
      writable: true,
    });
    try {
      const { created, dispose } = harness();
      expect(created.length).toBe(1);
      dispose();
      expect(created[0].closed).toBe(true);
    } finally {
      if (had === undefined) delete globals.window;
      else Object.defineProperty(globals, 'window', had);
    }
  });

  it('ignores a replaced socket closing late', async () => {
    const { created, dispose } = harness();
    created[0].emitClose();
    await sleep(15);
    expect(created.length).toBe(2);
    created[0].emitClose();
    await sleep(15);
    expect(created.length).toBe(2);
    dispose();
  });
});
