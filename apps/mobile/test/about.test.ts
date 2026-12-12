import { describe, expect, test } from 'bun:test';

import { diagnosticsText, relayHost } from '../src/about';

describe('diagnostics', () => {
  test('lists the build, iOS, the Mac, the link and the relay', () => {
    expect(
      diagnosticsText({
        version: '0.1.0',
        build: '7',
        ios: '26.1',
        mac: 'Studio',
        link: 'Connected',
        relay: 'relay.dispatch.foo',
        pairedMacs: 2,
      })
    ).toBe(
      [
        'Dispatch for iPhone 0.1.0 (7)',
        'iOS 26.1',
        'Mac: Studio (2 paired)',
        'Link: Connected',
        'Relay: relay.dispatch.foo',
      ].join('\n')
    );
  });

  test('says so when nothing is paired', () => {
    const text = diagnosticsText({
      version: '0.1.0',
      build: null,
      ios: '26.1',
      mac: null,
      link: 'Not paired',
      relay: null,
      pairedMacs: 0,
    });
    expect(text).toContain('Dispatch for iPhone 0.1.0\n');
    expect(text).toContain('Mac: none paired\n');
    expect(text).toContain('Relay: —');
  });

  test('shows the relay without its scheme', () => {
    expect(relayHost('wss://relay.dispatch.foo/v1')).toBe(
      'relay.dispatch.foo/v1'
    );
    expect(relayHost('ws://192.168.1.4:8787')).toBe('192.168.1.4:8787');
  });
});
