import { utf8Decode } from './bytes.js';

/** Statuses that a fresh body can never be given to `new Response`. */
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

/** Text by its content type. One with no type is the daemon's JSON or an
 *  empty body, so it counts as text too. */
function isText(headers: Record<string, string>): boolean {
  const type = Object.entries(headers)
    .find(([name]) => name.toLowerCase() === 'content-type')?.[1]
    .split(';')[0]
    ?.trim()
    .toLowerCase();
  return (
    type === undefined ||
    type === '' ||
    type.startsWith('text/') ||
    type === 'application/json' ||
    type.endsWith('+json')
  );
}

/**
 * What to hand `new Response` for a relayed response. Text goes in decoded:
 * React Native's Response reads bytes one per character, so UTF-8 given as
 * bytes comes back garbled from `json()` and `text()`. Anything else stays
 * bytes, copied to their exact length because a subarray's `.buffer` is the
 * whole parent buffer.
 */
export function responseBody(
  status: number,
  headers: Record<string, string>,
  body: Uint8Array
): string | Uint8Array | null {
  if (NULL_BODY_STATUSES.has(status)) return null;
  return isText(headers) ? utf8Decode(body) : Uint8Array.from(body);
}
