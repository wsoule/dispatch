import type { ApiClient } from '@dispatch/client';

import type { Tone } from './theme';

type CreateInput = Parameters<ApiClient['createTask']>[0];

// Starting work from the phone: what a typed note becomes as a task, and what
// a `dispatch-remote://task/new` link may put in the New task form.

/** Longest title the phone writes; the rest of a long first line goes to the
 *  description, so nothing typed is lost. */
const TITLE_MAX = 120;

/** Most text a link may put in the form. A link is a URL someone else can
 *  craft, so it fills in a draft to read, never a whole document. */
const LINK_TEXT_MAX = 4000;

type TaskFromText =
  | { ok: true; input: CreateInput }
  | { ok: false; error: string };

/**
 * A task out of what was typed on the New task screen. The first line is the
 * title and everything after it the description, the way a note or a commit
 * message reads. A first line longer than a title is cut at a word and kept
 * whole at the top of the description.
 */
export function taskFromText(text: string): TaskFromText {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const first = lines.findIndex((line) => line.trim() !== '');
  if (first === -1)
    return { ok: false, error: 'Write what the task is first.' };
  // A note app's heading or bullet is not part of the title.
  const head = lines[first]!.trim().replace(/^(#+|[-*•])\s+/, '');
  const rest = lines
    .slice(first + 1)
    .join('\n')
    .trim();
  const title = shorten(head);
  const description = [title === head ? '' : head, rest]
    .filter((part) => part !== '')
    .join('\n\n');
  return {
    ok: true,
    input: description === '' ? { title } : { title, description },
  };
}

function shorten(line: string): string {
  if (line.length <= TITLE_MAX) return line;
  const cut = line.slice(0, TITLE_MAX - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * The New task form's starting text from a link's params, as expo-router
 * hands them over (already decoded). An iOS Shortcut on the share sheet sends
 * `title` and `url` for a Safari page, or `text` for anything else. The page
 * title becomes the first line and its address the description.
 */
export function draftFromParams(
  params: Partial<Record<string, string | string[]>>
): string {
  const one = (name: string) => {
    const value = params[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const parts = [one('title'), one('text'), one('url')].filter(
    (part, i, all) => part !== '' && all.indexOf(part) === i
  );
  return parts.join('\n\n').slice(0, LINK_TEXT_MAX);
}

// Browsing the board from the phone: which tasks a view shows, in what
// order, and how a status reads as a chip.

type TaskItem = Awaited<ReturnType<ApiClient['fetchTaskList']>>[number];

/** The phone's three views of the board: what is still moving, what is
 *  done (landed or dropped), and everything. */
export type TaskView = 'open' | 'done' | 'all';

/** The pipeline's order, so a list reads like the board left to right. */
const STATUS_ORDER = [
  'review',
  'working',
  'landing',
  'ready',
  'draft',
  'landed',
  'dropped',
];

const DONE: ReadonlySet<string> = new Set(['landed', 'dropped']);

/**
 * The tasks a view shows, matching every word of `query` against the title,
 * id and labels, ordered by where each stands (waiting on review first, then
 * live work, then the queue) and the newest first within a status. Projects
 * and milestones are containers, not work, so they never show.
 */
export function visibleTasks(
  items: readonly TaskItem[],
  view: TaskView,
  query: string
): TaskItem[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w !== '');
  const rank = (status: string) => {
    const i = STATUS_ORDER.indexOf(status);
    return i === -1 ? STATUS_ORDER.length : i;
  };
  return items
    .filter(({ meta }) => {
      if (meta.kind !== 'task') return false;
      const done = DONE.has(meta.status);
      if (view === 'open' && done) return false;
      if (view === 'done' && !done) return false;
      const hay =
        `${meta.title} ${meta.id} ${meta.labels.join(' ')}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => {
      const byStatus = rank(a.meta.status) - rank(b.meta.status);
      return byStatus !== 0
        ? byStatus
        : b.meta.updated.localeCompare(a.meta.updated);
    });
}

/** A task status as a chip, in the desktop board's colours. A status the
 *  project made up itself reads as written, in gray. */
export function taskStatus(status: string): { label: string; tone: Tone } {
  switch (status) {
    case 'draft':
      return { label: 'Draft', tone: 'gray' };
    case 'ready':
      return { label: 'Ready', tone: 'accent' };
    case 'working':
      return { label: 'Working', tone: 'blue' };
    case 'review':
      return { label: 'Review', tone: 'green' };
    case 'landing':
      return { label: 'Landing', tone: 'blue' };
    case 'landed':
      return { label: 'Landed', tone: 'gray' };
    case 'dropped':
      return { label: 'Dropped', tone: 'gray' };
    default:
      return {
        label: status.charAt(0).toUpperCase() + status.slice(1),
        tone: 'gray',
      };
  }
}

/** Who wrote a comment, from its serialized actor: a person's handle, or
 *  "Agent <name>" so an agent never reads as a person. */
export function authorName(author: string): string {
  if (author.startsWith('human:')) return author.slice('human:'.length);
  if (author.startsWith('agent:')) return `Agent ${author.slice(6)}`;
  if (author === 'human') return 'You';
  if (author === 'agent') return 'An agent';
  return author;
}
