import type { ApiClient, RunMeta } from '@dispatch/client';

import type { Tone } from './theme';

// The task board as a phone reads it: one status at a time. The rules are the
// desktop board's (listGrouping.ts, statusTone.ts): the same cards, colours
// and order, so the two screens agree side by side.

type Task = Awaited<ReturnType<ApiClient['fetchTaskList']>>[number];
type Config = Awaited<ReturnType<ApiClient['fetchConfig']>>;
/** The part of the project's config the board reads. */
export type BoardConfig = Pick<Config, 'statuses' | 'statusDefinitions'>;
type StatusType = NonNullable<BoardConfig['statusDefinitions']>[number]['type'];
type Priority = Task['meta']['priority'];

export interface BoardCard {
  id: string;
  title: string;
  /** High · Mobile M4: what is known about it, in one line. */
  detail: string;
  /** How many unfinished tasks it waits on. */
  blockers: number;
  /** Its newest run, which a tap opens, or null when it never ran. */
  runId: string | null;
}

export interface BoardColumn {
  status: string;
  label: string;
  tone: Tone;
  cards: BoardCard[];
}

const PRIORITY_ORDER: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

// The built-in pipeline's colours and types. Landed is the desktop's filled
// neutral mark, which is gray here.
const BUILT_IN: Record<string, { tone: Tone; type: StatusType }> = {
  draft: { tone: 'gray', type: 'backlog' },
  ready: { tone: 'gray', type: 'unstarted' },
  working: { tone: 'blue', type: 'started' },
  review: { tone: 'green', type: 'started' },
  landing: { tone: 'blue', type: 'started' },
  landed: { tone: 'gray', type: 'completed' },
  dropped: { tone: 'gray', type: 'canceled' },
};

function typeOf(status: string, config: BoardConfig): StatusType {
  return (
    config.statusDefinitions?.find((d) => d.name === status)?.type ??
    BUILT_IN[status]?.type ??
    'backlog'
  );
}

function toneOf(status: string, config: BoardConfig): Tone {
  return (
    BUILT_IN[status]?.tone ??
    (typeOf(status, config) === 'started' ? 'blue' : 'gray')
  );
}

/** `in-progress` as "In progress", the way the desktop writes a status. */
function labelOf(status: string): string {
  const words = status.split('-').filter(Boolean).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The board's columns in the project's own order, empty ones left out.
 * Milestones and other containers are not cards, and archived tasks are gone.
 * Open columns run most urgent first; finished ones newest first.
 */
export function boardColumns(
  tasks: Task[],
  runs: RunMeta[],
  config: BoardConfig
): BoardColumn[] {
  const byId = new Map(tasks.map((t) => [t.meta.id, t.meta]));
  const isDone = (status: string): boolean => {
    const type = typeOf(status, config);
    return type === 'completed' || type === 'canceled';
  };
  const newestRun = new Map<string, RunMeta>();
  for (const run of runs) {
    const seen = newestRun.get(run.taskId);
    if (seen === undefined || run.updatedAt > seen.updatedAt)
      newestRun.set(run.taskId, run);
  }
  const toCard = ({ meta }: Task): BoardCard => {
    const group =
      (meta.parent === null ? undefined : byId.get(meta.parent)?.title) ??
      meta.milestone;
    return {
      id: meta.id,
      title: meta.title,
      detail: [
        meta.id,
        meta.priority === 'none' ? null : labelOf(meta.priority),
        group,
      ]
        .filter((part) => part !== null && part !== undefined)
        .join(' · '),
      blockers: isDone(meta.status)
        ? 0
        : meta.blockedBy.filter((id) => {
            const blocker = byId.get(id);
            return blocker !== undefined && !isDone(blocker.status);
          }).length,
      runId: newestRun.get(meta.id)?.id ?? null,
    };
  };

  const byStatus = new Map<string, Task[]>();
  for (const task of tasks) {
    if (task.meta.kind !== 'task' || task.meta.archivedAt !== undefined)
      continue;
    const column = byStatus.get(task.meta.status);
    if (column === undefined) byStatus.set(task.meta.status, [task]);
    else column.push(task);
  }
  // A status config no longer lists still holds tasks: it goes last.
  const order = new Set([...config.statuses, ...byStatus.keys()]);
  return [...order].flatMap((status) => {
    const column = byStatus.get(status);
    if (column === undefined) return [];
    const sorted = column.sort((a, b) =>
      isDone(status)
        ? b.meta.updated.localeCompare(a.meta.updated)
        : PRIORITY_ORDER[a.meta.priority] - PRIORITY_ORDER[b.meta.priority]
    );
    return [
      {
        status,
        label: labelOf(status),
        tone: toneOf(status, config),
        cards: sorted.map(toCard),
      },
    ];
  });
}

/** The column to open on: work under way, else the first with anything. */
export function firstColumn(columns: BoardColumn[]): BoardColumn | undefined {
  return columns.find((c) => c.tone === 'blue') ?? columns[0];
}
