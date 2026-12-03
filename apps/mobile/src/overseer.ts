import {
  approvalReply,
  findOverseerActionGate,
  findOverseerApprovalGate,
  type Message,
  type OverseerRecord,
  type OverseerThreadItem,
  type ReplyInput,
} from '@dispatch/client';

// The Overseer on the phone, without React: which open gate answers a card in
// the conversation, and what the answer says. The desktop's session hook
// (useOverseerSession) does the same through react-query, which the phone
// does not use; the reply shapes here must match it.

/** The answer to a queued Overseer action: confirm runs it, cancel drops it.
 *  The phone grants nothing beyond the one action. */
export function actionReply(confirm: boolean): ReplyInput {
  return { body: '', choice: confirm ? 'confirm' : 'cancel' };
}

/** The answer to a built-in tool call the running turn is parked on. Allow
 *  is once only on the phone: no "for this conversation" grant. */
export function toolCallReply(allow: boolean): ReplyInput {
  return approvalReply(allow);
}

export type OverseerCardRef =
  | { kind: 'action'; actionId: string }
  | { kind: 'approval'; requestId: string };

/** The open gate message a card's answer replies to, or null once it is
 *  gone (decided elsewhere, or the turn ended). */
export function gateForCard(
  gates: readonly Message[],
  conversationId: string,
  card: OverseerCardRef
): Message | null {
  return card.kind === 'action'
    ? findOverseerActionGate(gates, conversationId, card.actionId)
    : findOverseerApprovalGate(gates, conversationId, card.requestId);
}

/** The stream ids of the record's rows: live segments it already holds. */
export function committedSegments(
  record: OverseerRecord | undefined
): Set<string> {
  return new Set(
    record?.messages.flatMap((m) =>
      m.streamId === undefined ? [] : [m.streamId]
    ) ?? []
  );
}

type ToolRow = Extract<OverseerThreadItem, { kind: 'tool' }>;

/** A thread row on the phone: tool calls fold away behind one line. */
export type OverseerRow =
  | Exclude<OverseerThreadItem, ToolRow>
  | { kind: 'tools'; key: string; calls: ToolRow[]; allowed: number };

/** The SDK's own tool-loading step, which the desktop hides too. */
const HIDDEN_TOOLS = new Set(['ToolSearch']);

/**
 * Folds each run of tool calls into one row. The receipt of a call the human
 * allowed sits among the calls and repeats the command, so it only counts
 * towards the row. Everything someone should see stays out: what the Overseer
 * says, cards waiting on an answer, and denied, failed or applied actions.
 */
export function foldTools(items: readonly OverseerThreadItem[]): OverseerRow[] {
  const out: OverseerRow[] = [];
  for (const item of items) {
    const last = out.at(-1);
    if (item.kind === 'tool') {
      if (HIDDEN_TOOLS.has(item.tool)) continue;
      if (last?.kind === 'tools') last.calls.push(item);
      else
        out.push({ kind: 'tools', key: item.key, calls: [item], allowed: 0 });
    } else if (item.kind === 'outcome' && item.outcome === 'allowed') {
      if (last?.kind === 'tools') last.allowed++;
      else out.push({ kind: 'tools', key: item.key, calls: [], allowed: 1 });
    } else {
      out.push(item);
    }
  }
  return out;
}

/** `mcp__claude_ai_Linear__list_issues` as `Linear: list issues`. */
export function toolName(tool: string): string {
  const [prefix, server, ...rest] = tool.split('__');
  if (prefix !== 'mcp' || server === undefined || rest.length === 0)
    return tool;
  const from = server.replace(/^claude_ai_/, '').replaceAll('_', ' ');
  return `${from}: ${rest.join(' ').replaceAll('_', ' ')}`;
}

/** The folded row's one line: what is running, else how many ran. */
export function toolsSummary(
  row: Extract<OverseerRow, { kind: 'tools' }>
): string {
  const running = row.calls.findLast((call) => call.state === 'running');
  if (running !== undefined) return `Running ${toolName(running.tool)}…`;
  const { length } = row.calls;
  const failed = row.calls.filter((call) => call.state === 'failed').length;
  return [
    length === 0 ? null : length === 1 ? '1 tool call' : `${length} tool calls`,
    row.allowed === 0 ? null : `${row.allowed} allowed by you`,
    failed === 0 ? null : `${failed} failed`,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}
