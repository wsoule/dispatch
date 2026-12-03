import { describe, expect, test } from 'bun:test';

import { utf8Encode } from '../src/bytes.js';
import { responseBody } from '../src/response.js';

// React Native's Response (whatwg-fetch) reads a body given as bytes one byte
// per character, which garbles anything outside ASCII; a string it keeps.
function readAsReactNative(body: string | Uint8Array | null): string {
  if (body === null || typeof body === 'string') return body ?? '';
  return Array.from(body, (byte) => String.fromCharCode(byte)).join('');
}

describe('a relayed response body', () => {
  const text = '{"name":"M0–M5 · “café” 🚀"}';

  test('keeps non-ASCII text whole on React Native', () => {
    for (const type of [
      'application/json',
      'application/json; charset=utf-8',
      'text/plain;charset=utf-8',
      'application/problem+json',
      undefined,
    ]) {
      const headers: Record<string, string> =
        type === undefined ? {} : { 'content-type': type };
      const body = responseBody(200, headers, utf8Encode(text));
      expect(readAsReactNative(body)).toBe(text);
    }
  });

  test('reads the content type whatever its header case', () => {
    const body = responseBody(
      200,
      { 'Content-Type': 'Application/JSON' },
      utf8Encode(text)
    );
    expect(body).toBe(text);
  });

  test('leaves binary as bytes, in a buffer of its own', () => {
    const whole = Uint8Array.from([0, 0x89, 0x50, 0xff, 0]);
    const body = responseBody(
      200,
      { 'content-type': 'image/png' },
      whole.subarray(1, 4)
    );
    expect(body).toEqual(Uint8Array.from([0x89, 0x50, 0xff]));
    expect((body as Uint8Array).buffer.byteLength).toBe(3);
  });

  test('gives no body to a status that cannot carry one', () => {
    expect(responseBody(204, {}, new Uint8Array(0))).toBeNull();
    expect(responseBody(304, {}, new Uint8Array(0))).toBeNull();
  });
});
