import type {
  CommandEvidence,
  ConfigPatch,
  CreateInput,
  DispatchConfig,
  DocConflict,
  DocHit,
  DocLink,
  DocLinking,
  DocOp,
  DocProposal,
  DocProposalView,
  DocRead,
  DocRecord,
  DocRevisionInfo,
  DocSaveResult,
  DocScope,
  DocsHealth,
  DocStatus,
  DocSummary,
  EffortLevel,
  Finding,
  FindingRecommendation,
  FindingSeverity,
  FindingVerdict,
  LabelDefinition,
  LedgerEntry,
  LinkRel,
  ModelConfig,
  MutationEvidence,
  Person,
  Priority,
  ProposalState,
  RunStep,
  SetupReport,
  TaskComment,
  TaskDoc,
  TaskKind,
  TaskListItem,
  TaskRisk,
  UpdatePatch,
} from '@dispatch-foo/core';
// Re-exported (not just imported) so a consumer of this package can name
// these types directly, the same way it already can with `ApiClient`.
export type {
  CommentPatch,
  LabelDefinition,
  Person,
  TaskComment,
  Finding,
  FindingRecommendation,
  FindingSeverity,
  FindingVerdict,
  LedgerEntry,
  LedgerKind,
} from '@dispatch-foo/core';

// Extracted from @dispatch/web (Phase 2R Slice R2) so the same dispatchd
// client can serve both @dispatch/web (baseUrl '' == same origin, since
// dispatchd serves its own static files) and the Tauri desktop app (an
// explicit http://127.0.0.1:<port> the Rust sidecar hands back from
// `ensure_dispatchd`). Every function below takes `baseUrl` as its first
// argument — "baseUrl-first" — rather than reading it from `import.meta.env`,
// which was web-only and not something this package can depend on.

export interface HealthPayload {
  ok: boolean;
  version: string;
  rootDir: string;
  // Phase 5 P1: whether this project can use the PR review action (gh on
  // PATH + a configured git remote) — gates whether the desktop UI shows
  // the "Open PR" action at all.
  pr: boolean;
  // origin's browser URL when it is on GitHub, for links to landed commits.
  // Absent with no remote, a non-GitHub remote, or an older daemon.
  originWebUrl?: string;
  // Which process is answering and what it will run — optional because a
  // daemon predating these fields still answers health without them.
  pid?: number;
  startedAt?: string;
  models?: ModelConfig;
  // Whether the answering process is still the one this project's daemon
  // file names: 'displaced' when another dispatchd has overwritten the file
  // (clients following it reach that one instead), 'unregistered' when the
  // file is gone (the next CLI call will spawn a second daemon). The same
  // fact is spelled out in `problems`; this is for branching without
  // matching the string.
  identity?: 'ok' | 'displaced' | 'unregistered';
  // The daemon's event-loop watchdog. 'failed' means it never came up — for
  // a compiled daemon, that its worker module was left out of the build.
  watchdog?: 'idle' | 'starting' | 'armed' | 'failed' | 'stopped';
  // How the daemon runs synchronous git. 'fallback' means its worker never
  // came up — for a compiled daemon, that the worker module was left out of
  // the build — and git is back on Bun.spawnSync.
  blockingGit?: 'idle' | 'worker' | 'fallback';
  // Which backend this daemon's task store uses. Absent on older daemons;
  // treat that as 'sqlite', the default.
  storageBackend?: 'files' | 'sqlite';
  // Records the daemon's last cache rebuild could not read, plus the
  // identity problem above when there is one — visibility only, `ok` stays
  // true.
  problems: string[];
}

export interface TaskFilter {
  status?: string;
  kind?: string;
  parent?: string;
  archived?: boolean;
}

// Mirrors packages/server/src/orchestrator/types.ts's RunState exactly —
// dispatchd is the source of truth for these strings, this is just the
// client-side copy of the same contract (the client package can't import
// server internals across the package boundary).
export type RunState =
  | 'provisioning'
  | 'running'
  | 'awaiting-approval'
  | 'finished'
  | 'failed'
  | 'cancelled'
  // A `failed` that left uncommitted work behind — see RunSurvey.
  | 'interrupted-dirty';

// Mirrors RunKind in packages/server/src/orchestrator/types.ts. An absent
// `kind` means 'execute'.
export type RunKind = 'execute' | 'review' | 'verify';

// Mirrors RunSurvey in packages/server/src/orchestrator/types.ts — what git
// found in a terminal run's worktree, used to recover or resume it.
export interface RunSurvey {
  runId: string;
  branch: string;
  staged: string[];
  unstaged: string[];
  untracked: string[];
  lastCommit: { sha: string; subject: string } | null;
  cleanTree: boolean;
  // Commits on the run's branch authored after the run first reached `failed`
  // — work an orphaned agent process landed after the daemon lost track of it.
  // Newest first. Optional: surveys recorded before this field existed.
  postFailCommits?: { sha: string; subject: string; date: string }[];
}

// Mirrors RunMeta in packages/server/src/orchestrator/types.ts.
// Mirrors SubagentStatus / SubagentEvent / SubagentSummary in
// packages/core/src/subagents.ts, the module that folds a run's `agent`
// entries into its sub-agent tree. Kept structurally identical so a
// NormalizedEntry from here satisfies core's SubagentSourceEntry directly.
export type SubagentStatus = 'running' | 'done' | 'failed' | 'stopped';

export interface SubagentEvent {
  /** The spawning tool_use id — the one handle every event about the same sub-agent shares. */
  id: string;
  phase: 'started' | 'progress' | 'finished';
  status: SubagentStatus;
  label?: string;
  type?: string;
  toolUses?: number;
  tokens?: number;
  durationMs?: number;
  lastTool?: string;
  summary?: string;
}

export interface SubagentSummary {
  total: number;
  running: number;
  done: number;
  failed: number;
  stopped: number;
}

/** GET /api/setup/accounts: each executor's accounts in failover order,
 *  `default` (its own login) first, and which are out of usage until when. */
export interface AccountsReport {
  executors: {
    executor: string;
    failover: boolean;
    accounts: { label: string; addedAt?: string; limitedUntil?: string }[];
  }[];
}

export interface RunMeta {
  id: string;
  taskId: string;
  taskTitle: string;
  executor: string;
  state: RunState;
  branch: string;
  baseBranch: string;
  worktreePath: string;
  createdAt: string;
  updatedAt: string;
  costUsd?: number;
  turns?: number;
  sessionId?: string;
  error?: string;
  /** The Claude model this run was dispatched with, if one was chosen. */
  model?: string;
  /** The reasoning effort this run started at; absent is the model default. */
  effort?: EffortLevel;
  /** The subscription account this run ran on ('default' is the executor's
   *  own login); absent when no extra accounts are stored. */
  account?: string;
  /** ActorRef of the human the run is for (who dispatched it, or started its
   *  fan-out) — see the server's RunMeta. */
  dispatchedBy?: string;
  /** ActorRef of the human the run acts for; null for no one, absent on runs
   *  from before the field (read dispatchedBy then) — see runOperator. */
  operator?: string | null;
  // How many sub-agents this run's agent has fanned out into and where they
  // stand, kept live by the daemon from the run's `agent` entries and rebuilt
  // from them on replay. Absent until the first sub-agent is spawned. Mirrors
  // RunMeta.subagents / SubagentSummary in @dispatch-foo/core.
  subagents?: SubagentSummary;
  // What a live run's agent is doing, in words ("Editing src/a.ts"), and when
  // it said so — the step a list shows before any `run.log` event arrives.
  // Absent before the first step and once the run is terminal. Mirrors
  // RunMeta.lastStep; label new entries with core's runStepFromEntry.
  lastStep?: RunStep;
  // Phase 5 P1: set once a run has been reviewed (merge/discard/pr) or its PR
  // has merged — mirrors RunMeta's own one-way markers in
  // packages/server/src/orchestrator/types.ts.
  reviewedAt?: string;
  reviewAction?: 'merge' | 'discard' | 'pr';
  // The squash-merge commit sha, set only when the 'merge' review action
  // actually produced one. Mirrors RunMeta.mergeCommit in
  // packages/server/src/orchestrator/types.ts.
  mergeCommit?: string;
  // Why the most recent merge/discard attempt threw and left the run
  // unreviewed (a squash conflict names its files here). Cleared once a later
  // review completes. Mirrors RunMeta.reviewFailure.
  reviewFailure?: { action: 'merge' | 'discard'; reason: string; at: string };
  // Set once the PR review action has pushed the branch and opened a GitHub
  // PR — stays set (and `reviewedAt` stays unset) until the PR poller sees it
  // merged.
  prUrl?: string;
  // Set on a follow-up run created by request-changes: the id of the
  // finished run whose session this one resumed — the earlier conversation
  // lives on that run's transcript.
  // Set when a run is archived: it stays on disk and stays reachable, but the
  // Runs list hides it by default. Archiving is the only marker here that is
  // meant to be undone, which is why the transcript line carrying it uses
  // `null` to clear rather than the `?? previous` fold every other field uses.
  archivedAt?: string;
  resumedFrom?: string;
  // Branches this run's worktree was stacked on at dispatch time (the
  // in-review blockers whose unmerged work it needed). Empty/absent for an
  // ordinary unblocked run based on the project's default branch. Mirrors
  // RunMeta.stackParents in packages/server/src/orchestrator/types.ts —
  // `stackBaseCommit` from that same type is internal bookkeeping and has no
  // client-side use, so it isn't mirrored here.
  stackParents?: string[];
  // Set when the base this run was stacked on can no longer be repaired
  // automatically, so a human has to look at it. The merge queue refuses a run
  // with this set until it's rebased onto a valid base.
  //
  // It covers three different situations (a blocker's run was discarded; a
  // restack was attempted and failed; the run sits on a multi-parent base no
  // single merge can repair), so the flag alone is not enough to render — only
  // one of the three is actually a discarded base. Always surface
  // `baseDiscardedReason`, which says which it was.
  baseDiscarded?: boolean;
  baseDiscardedReason?: string;
  // Present only on merged runs (see decorateRunsWithPushed server-side) —
  // whether the merge commit has actually reached origin's base branch.
  pushedToOrigin?: boolean;
  // Present on finished runs that are unreviewed or merged: 'origin' when
  // Land pushes to the remote's base (the project has a remote), 'local' when
  // it merges into the local base only (no remote, or a milestone branch).
  landsOn?: 'origin' | 'local';
  // Present on merged runs that reached origin, when the repo has `v*` tags:
  // the newest tag and whether it contains this run's merge commit.
  release?: { tag: string; included: boolean };
  // Present on ended runs another run resumed from: that successor's id (see
  // decorateRunsWithPushed server-side). The run's work moved on, so surfaces
  // show it as superseded rather than by its own failed/finished state.
  supersededBy?: string;
  // The git survey of this run's worktree, set on `failed`/`interrupted-dirty`.
  survey?: RunSurvey;
  // Absent on runs recorded before review runs existed; treat that as
  // 'execute'.
  kind?: RunKind;
  // Files this run is touching — seeded from its task's declared writes and
  // grown from its worktree's own git status as it edits things.
  claims?: string[];
  // Set when a human asked this run to stop gracefully (`stopRun`). A marker,
  // not a state: the run stays live while the agent finishes what it is doing,
  // then reaches its own terminal state normally. So a run with this set and a
  // non-terminal `state` is stopping; one with this set and a terminal `state`
  // was stopped, as opposed to having run to its own conclusion.
  stopRequestedAt?: string;
}

// Mirrors BranchEntryStatus in packages/server/src/orchestrator/types.ts.
// 'active' = a live run is writing here (read-only); 'reviewable' = a terminal
// run nobody reviewed, so nothing cleaned it up; 'leftover' = a reviewed run
// whose ref somehow survived (a silently-failed cleanup); 'orphan' = no run
// claims this ref at all; 'milestone' = a milestone's integration branch (`milestone/<id>`),
// owned by the milestone rather than any single run.
export type BranchEntryStatus =
  | 'active'
  | 'reviewable'
  | 'leftover'
  | 'orphan'
  | 'milestone';

// Mirrors BranchEntry in packages/server/src/orchestrator/types.ts — one row
// of the Branches surface, joining what git knows about a `dispatch/*` ref
// with what the run registry knows about it. The registry half is optional
// because an orphan ref has no run behind it.
export interface BranchEntry {
  branch: string;
  worktreePath?: string;
  worktreeExists: boolean;
  /**
   * Bytes the worktree occupies, when it is still on disk.
   *
   * Measured rather than estimated, but capped: a worktree is a full checkout,
   * and walking a huge one on every branch listing would make the page slower
   * than the thing it is reporting on. See `dirSizeBytes`.
   */
  diskBytes?: number;
  /**
   * Branches this one was stacked on at dispatch time.
   *
   * A stacked worktree is not independently reclaimable — its commits sit on
   * top of another branch's unmerged work — so the surface that offers to
   * delete things has to be able to see the relationship, not just the badge
   * a task card shows.
   */
  stackParents?: string[];

  dirty: boolean;
  lastCommitAt?: string;
  /** Commits this branch has that its base does not — what deletion destroys. */
  ahead: number;
  /** Commits the base gained since this branch diverged — how far the branch
   * has fallen behind. Absent on merged branches, where the count no longer
   * means anything. For 'milestone' entries it is the drift signal: dispatch never
   * updates an integration branch on its own, a human should. */
  behindBase?: number;
  mergedIntoBase: boolean;
  runId?: string;
  taskId?: string;
  taskTitle?: string;
  runState?: RunState;
  baseBranch?: string;
  reviewedAt?: string;
  prUrl?: string;
  // True only once the run's merge commit is reachable from origin's base.
  pushedToOrigin: boolean;
  status: BranchEntryStatus;
}

// Mirrors NormalizedEntry in packages/server/src/orchestrator/types.ts — the
// one log-entry shape every executor streams, real or fake. `kind: 'message'`
// is a message delivered to the run (`from` names a human or an agent) or one
// the run sent to a human (`toUser`).
export interface NormalizedEntry {
  ts: string;
  kind:
    | 'assistant'
    | 'tool'
    | 'thinking'
    | 'system'
    | 'usage'
    | 'message'
    | 'agent';
  // A `tool` entry with no `toolName` is a tool call's result: `status` says
  // how it ended and `text` is a capped preview of its output. Readers fold it
  // into the call with the same `toolUseId`.
  text?: string;
  toolName?: string;
  toolInput?: unknown;
  status?: 'running' | 'done' | 'error';
  // `tool`/`agent` entries: the SDK's id for the tool_use block recorded.
  toolUseId?: string;
  // Set on entries a sub-agent made rather than the run's own agent: the
  // tool_use id that spawned it. Absent on the run's own top-level activity.
  parentToolUseId?: string;
  // `kind: 'agent'` only: one lifecycle event of a sub-agent this run's agent
  // spawned. The started event also keeps the spawning call's
  // `toolName`/`toolInput`, so the transcript can show the prompt.
  agent?: SubagentEvent;
  from?: 'user' | 'agent';
  fromLabel?: string;
  // Set on a message this run sent to a human, so the app badges it "To you"
  // instead of rendering it as inbound.
  toUser?: boolean;
  // The messaging-core message id (`m-<ulid>`) this entry delivered or sent.
  messageId?: string;
  // Set on entries delivered via the orchestrator's `notifyRun` — a
  // non-interrupting channel digest rather than a message to respond to.
  digest?: boolean;
  // `assistant` entries whose text streamed: the segment its `run.delta`
  // frames carried, so a client drops that live text once the entry lands.
  streamId?: string;
  // `assistant` entries of a CLI agent: one read of its stdout, cut wherever
  // the read fell. Consecutive chunks are one text; join them before
  // rendering it.
  chunk?: true;
  // A `message` entry whose message this reader may not read: only `ts` and
  // `messageId` are left. It holds the entry's place in the transcript (and
  // run.log's `index`); readers show nothing for it.
  redacted?: true;
}

// A run's transcript and meta.
export interface RunDetail {
  meta: RunMeta;
  entries: NormalizedEntry[];
  evidence: CommandEvidence[];
  mutations: MutationEvidence[];
}

// Mirrors RunDetailView in packages/server/src/orchestrator/transcript.ts —
// the body of `GET /api/runs/:id`: the detail, plus the text a live run has
// streamed and not logged as an entry yet.
export type RunDetailView = RunDetail & { live?: LiveText };

export interface DiffFile {
  path: string;
  status: string;
}

// The body of `GET /api/runs/:id/diff`.
export interface DiffResult {
  patch: string;
  files: DiffFile[];
}

// Mirrors PrCheckRun in packages/server/src/orchestrator/pr.ts — one named
// check from GitHub's rollup, normalized to a single verdict string.
export interface PrCheckRun {
  name: string;
  conclusion: string;
  url: string;
}

// GitHub PR status + conversation for a run's PR — mirrors PrStatus /
// PrConversationItem / PrDetail in packages/server/src/orchestrator/pr.ts. The
// body of `GET /api/runs/:id/pr` (and what the review/comment POSTs return).
export interface PrCheckSummary {
  passed: number;
  failed: number;
  pending: number;
  total: number;
  runs: PrCheckRun[];
}

export interface PrStatus {
  number: number;
  url: string;
  title: string;
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  isDraft: boolean;
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN' | null;
  checks: PrCheckSummary;
  additions: number;
  deletions: number;
  changedFiles: number;
}

export interface PrConversationItem {
  kind: 'review' | 'comment' | 'line-comment';
  author: string;
  body: string;
  createdAt: string;
  state?: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED';
  path?: string;
  line?: number;
}

export interface PrDetail {
  status: PrStatus;
  conversation: PrConversationItem[];
}

export type PrReviewEvent = 'approve' | 'request-changes' | 'comment';

// Mirrors RepoPr in packages/server/src/orchestrator/pr.ts — the body of
// `GET /api/prs`: every open PR in the repo, not just the ones dispatch
// itself opened (see PullRequestsView's "Other open PRs" section).
export interface RepoPr {
  number: number;
  title: string;
  url: string;
  headRefName: string;
  /** The branch this PR targets — the merge-base anchor for its review. */
  baseRefName: string;
  author: string;
  isDraft: boolean;
  updatedAt: string;
  /** Head commit SHA — the `commit_id` GitHub wants when posting a review comment. */
  headRefOid: string;
  /**
   * Open on GitHub, or closed/merged. Only an OPEN PR accepts a review, so
   * the server refuses a staged batch — and says which — before the POST.
   */
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  /** True when the head branch lives in a fork; gates Phase 4's confirm. */
  isCrossRepository: boolean;
  /** Login owning the head repository, named in that confirm. */
  headRepositoryOwner: string;
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN' | null;
  checks: PrCheckSummary;
  additions: number;
  deletions: number;
  changedFiles: number;
}

// Mirrors PrWorktreeState in packages/server/src/orchestrator/prWorktree.ts —
// one PR review worktree's live state, as of the last create/list call.
export interface PrWorktreeState {
  prNumber: number;
  path: string;
  headOid: string;
  dirty: boolean;
  behind: boolean;
}

// The findings/ledger carry-forward surface — mirrors
// packages/server/src/api/findings.ts's request bodies.
export interface CreateFindingInput {
  taskId: string;
  runId?: string | null;
  severity: FindingSeverity;
  title: string;
  detail: string;
  file?: string | null;
  line?: number | null;
  round?: number;
  // The reviewer's blocks-or-park call. `ruling` on the Finding itself is the
  // controller's answer to it.
  recommendation?: FindingRecommendation;
}

// Mirrors PATCHABLE_VERDICTS in packages/server/src/api/findings.ts: `parked`
// and `blocked` are adjudications and only land through the adjudicate route.
export const PATCHABLE_FINDING_VERDICTS = [
  'open',
  'addressed',
] as const satisfies readonly FindingVerdict[];
export type PatchableFindingVerdict =
  (typeof PATCHABLE_FINDING_VERDICTS)[number];

export interface UpdateFindingPatch {
  verdict?: PatchableFindingVerdict;
  ruling?: string | null;
}

// Why a stopped fix loop is not `complete`. Mirrors FixLoopStop in
// packages/server/src/orchestrator/fixLoop.ts. `stopped` is the user's own
// Stop button — resumable through `startFixLoop`.
type FixLoopStop = 'rounds-exhausted' | 'standing-block' | 'error' | 'stopped';

// Mirrors FixLoopState in packages/server/src/orchestrator/fixLoop.ts: where a
// task's review -> fix -> re-review loop currently stands.
export interface FixLoopState {
  taskId: string;
  round: number;
  cap: number;
  state: 'idle' | 'implementing' | 'reviewing' | 'capped' | 'complete';
  baseSha: string;
  lastReviewedSha: string | null;
  // Set while `capped`: what the loop is waiting for. `round` alone does not
  // say — a loop can stop well short of its cap on a ruling or an error.
  stopReason?: FixLoopStop;
  /** Open findings handed to each round's review, oldest first — [9, 4, 1] is
   * converging, [9, 9] is thrashing. Present on API reads. */
  findingsTrace?: number[];
  stopDetail?: string;
  updatedAt: string;
}

// Mirrors POST /api/tasks/:id/fix-loop/advance's body. `baseSha` opens the loop
// on the first call and is ignored afterwards.
export interface AdvanceFixLoopInput {
  baseSha?: string;
  cap?: number;
}

// Mirrors POST /api/tasks/:id/findings/:fid/adjudicate. `ruling` is required
// and non-empty — the server rejects a blank one.
export interface AdjudicateFindingInput {
  verdict: 'parked' | 'blocked';
  ruling: string;
}

export interface AdjudicateFindingResult {
  finding: Finding;
  fixLoop: FixLoopState | null;
}

// Mirrors POST /api/tasks/:id/review's body. The open findings a `fix`
// re-review is scoped to are read server-side, never sent from here.
export interface StartReviewInput {
  base: string;
  head: string;
  scope?: 'full' | 'fix';
  round?: number;
  extraRisks?: string[];
  // The execute run whose evidence (record_evidence/record_mutation) the
  // review prompt should render — omit when no single run maps to the diff.
  runId?: string;
}

// Mirrors GET /api/people: everyone pickers offer, and the caller's own ref
// (what the legacy bare `human` assignee means).
export interface PeopleSnapshot {
  me: string;
  /** The daemon's own human, whom a fan-out takes a bare `human` assignee to
   *  mean (core's fanoutHolder). Absent from an older daemon. */
  local?: string;
  people: Person[];
}

// Mirrors GET /api/labels (and PUT's answer): the label registry, whose
// colors every label chip draws.
export interface LabelsSnapshot {
  labels: LabelDefinition[];
}

// Mirrors POST /api/tasks/:id/comments's body. The server credits the
// caller and stamps the time; `runId` lets an agent name its run.
export interface NewCommentInput {
  body: string;
  parentId?: string | null;
  runId?: string;
}

// Mirrors POST /api/tasks/:id/amend's body — a correction to a task's spec,
// what changes and why, recorded in the task's `## Amendments` section.
export interface AmendTaskInput {
  overrides: string;
  reason: string;
  source?: string;
}

// Mirrors VerificationCheck in packages/server/src/orchestrator/verify.ts —
// one check a verify run ran against the live app.
export interface VerificationCheck {
  check: string;
  expected: string;
  actual: string;
  pass: boolean;
}

// Mirrors VerificationResult in packages/server/src/orchestrator/verify.ts —
// the structured outcome `GET /api/tasks/:id/verification` serves.
export interface VerificationResult {
  runId: string;
  taskId: string;
  pass: boolean;
  checks: VerificationCheck[];
  artifacts: string[];
  createdAt: string;
}

// Mirrors POST /api/tasks/:id/verify's response: a dispatched run, or a skip
// (narrow on `'skipped' in result`) when the project has no `verify` config.
export type StartVerificationResult =
  | RunMeta
  | { skipped: true; reason: string };

// The ref types @dispatch-foo/protocol registers; mirrors its RefType.
export type RefType = 'task' | 'run' | 'file' | 'commit' | 'message' | 'doc';

// What a message points at; mirrors @dispatch-foo/protocol's Ref. A message
// received from a peer may carry any other identifier as its type.
export interface Ref {
  type: RefType | (string & {});
  id: string;
  /** A commit sha for `file` refs; a section anchor for `doc` refs. */
  at?: string;
}

// Structural mirror of @dispatch-foo/protocol's Message, so the client needs no
// runtime dependency on the protocol package.
export interface Message {
  id: string;
  thread: string;
  replyTo: string | null;
  from: string;
  session?: string;
  to: string[];
  kind: string;
  body: string;
  refs: Ref[];
  data?: unknown;
  urgent: boolean;
  blocking: boolean;
  choices?: string[];
  choice?: string;
  wake: 'none' | 'request';
  createdAt: string;
  /** Federation: the replica a teammate's message came from, its clock, and
   *  the handle that replica belongs to. */
  origin?: string;
  hlc?: string;
  remoteLabel?: string;
  /** Federation: a reply's standing at its question's settler. */
  settledAs?: 'pending' | 'accepted' | 'superseded' | 'candidate';
}

export type DeliveryState =
  | 'held'
  | 'sending'
  | 'pushed'
  | 'notified'
  | 'read'
  | 'answered';

export type DeliveryVia = 'direct' | 'channel';

// One recipient's copy of a message, carrying that recipient's read state;
// mirrors @dispatch-foo/protocol's Delivery.
export interface Delivery {
  id: string;
  messageId: string;
  recipient: string;
  runId: string | null;
  via: DeliveryVia;
  state: DeliveryState;
  updatedAt: string;
}

// Body of POST /api/messages — structural mirror of @dispatch-foo/protocol's
// SendInput.
export interface SendInput {
  to: string[];
  kind: string;
  body: string;
  refs?: Ref[];
  data?: unknown;
  urgent?: boolean;
  blocking?: boolean;
  choices?: string[];
  choice?: string;
  replyTo?: string | null;
  wake?: 'none' | 'request';
  session?: string;
}

// Body of POST /api/messages/:id/reply — the server fills in `to`/`kind`/
// `replyTo` from the target message, so only these survive from SendInput.
export interface ReplyInput {
  body: string;
  choice?: string;
  refs?: Ref[];
  data?: unknown;
  session?: string;
}

// Response of both a send and a reply — structural mirror of
// @dispatch-foo/protocol's SendResult.
export interface SendResult {
  message: Message;
  deliveries: Delivery[];
  /** True when `urgent` was dropped because the sender hit its quota. */
  downgraded: boolean;
}

// Gate payloads dispatchd puts in `Message.data` (mirrors the protocol's
// GateData). Unvalidated here: narrow on `type` before reading the rest.
export type GateData =
  | {
      type: 'tool-approval';
      requestId: string;
      runId?: string;
      conversation?: string;
      tool: string;
      input: unknown;
      truncated?: true; // set when `input` was cut to fit
      floor: boolean; // the irreversibility floor holds the call, judged on its full input
    }
  | { type: 'scope'; paths: string[]; reason: string }
  | { type: 'wake'; target: string; message: string }
  | {
      type: 'agent-registration';
      agent: string;
      client: string;
      // The human who asked; the agent registers under their handle.
      requestedBy?: string;
    }
  | {
      type: 'overseer-action';
      conversation: string;
      actionId: string;
      summary: string;
    }
  | {
      type: 'memory';
      proposalId: string; // the content stays in memory.db
      action: 'add' | 'supersede' | 'retire';
      scope: 'project' | 'team';
      kind: MemoryKind;
    }
  | {
      type: 'task-proposal';
      // The draft an A2A client handed off, and who proposed it (system-only gate).
      task: string;
      proposedBy: string;
      message: string;
    }
  | {
      type: 'doc';
      // A proposed edit to an accepted doc; the text stays in docs.db (system-only gate).
      doc: string; // doc-<ulid>
      proposal: string; // rev-<ulid>
      taskId?: string;
      runId?: string;
    };

// Structural mirrors of @dispatch/memory's views and the memory routes'
// bodies (packages/server/src/memory/routes.ts).
export type MemoryKind =
  | 'preference'
  | 'convention'
  | 'constraint'
  | 'hazard'
  | 'decision'
  | 'fact'
  | 'reference';
export type MemoryScope = 'personal' | 'project' | 'team';
export type MemoryTrust = 'human' | 'confirmed' | 'agent';
/** Retired when retired or expired; what agents and the UI see. */
export type MemoryState = 'active' | 'stale' | 'retired';

export interface MemoryEntryView {
  id: string;
  handle: string;
  scope: MemoryScope;
  kind: MemoryKind;
  title: string;
  body: string;
  refs: Ref[];
  milestone: string | null;
  appliesTo: string[];
  projectKey: string | null;
  author: string;
  trust: MemoryTrust;
  status: 'active' | 'retired';
  statusReason: 'forgotten' | 'superseded' | 'undone' | null;
  decay: 'fresh' | 'stale' | 'expired';
  pinned: boolean;
  supersedes: string | null;
  supersededBy: string | null;
  origin: string | null;
  proposal: string | null;
  decidedBy: string | null;
  decidedByPolicy: { rung: number; authorizedBy: 'rung' | 'override' } | null;
  rev: number;
  createdAt: string;
  updatedAt: string;
  lastRecalledAt: string | null;
  recallCount: number;
  state: MemoryState;
}

export interface MemorySearchHit {
  id: string;
  handle: string;
  title: string;
  kind: MemoryKind;
  scope: MemoryScope;
  trust: MemoryTrust;
  state: MemoryState;
  updatedAt: string;
  snippet: string;
}

export interface MemoryReadResult {
  entry: MemoryEntryView;
  revisions: {
    memoryId: string;
    rev: number;
    by: string;
    cause: string;
    at: string;
  }[];
  recallCount: number;
}

export interface MemoryIndexResult {
  text: string | null;
  /** Handles of the entries the index shows, in rank order. */
  included: string[];
  omitted: number;
  pinnedOverflow: boolean;
}

export interface LedgerImportReport {
  outcome: 'ok' | 'MISMATCH' | 'dry-run';
  read: number;
  byKind: Record<string, number>;
  memory: {
    total: number;
    imported: number;
    proposed: number;
    truncated: number;
    alreadyImported: number;
    alreadyDeleted: number;
    duplicates: number;
  };
  audit: Record<string, number>;
  damaged: number;
  memoryRows: { before: number; after: number };
  openProposals: { before: number; after: number };
  mismatches: string[];
  at: string;
}

/** Mirrors ClaudeImportReport in packages/server/src/memory/claudeImport.ts. */
export interface ClaudeImportReport {
  state: 'complete' | 'failed' | 'unconfirmed';
  /** The directory read, or null when nothing was. */
  source: string | null;
  imported: number;
  updated: number;
  unchanged: number;
  duplicates: number;
  tombstoned: number;
  problems: string[];
  /** Where the notes may be, when none were found. */
  candidates: string[];
}

export interface MemoryHealth {
  available: boolean;
  /** Why memory.db would not open, when it did not. */
  reason: string | null;
  search: 'fts5' | 'like' | null;
  entries: number;
  openProposals: number;
  ledgerImport: LedgerImportReport | null;
  /** The last import's parity block, as the CLI prints it. */
  ledgerImportText: string | null;
  configWarnings: { key: string; message: string }[];
  lastDecayAt: string | null;
  /** The caller's own personal store; null when the caller acts for no one. */
  personal: { available: boolean; reason: string | null } | null;
  /** The caller's pinned entries alone exceed the index budget. */
  pinnedOverflow: boolean;
  /** Why runs cannot use the Claude export (its preflight failed), or null. */
  exportBlocked: string | null;
  /** The last receipt-log restore this daemon applied, or null. */
  restore?: {
    restored: number;
    skipped: number;
    /** Files left staged past the per-boot limit, for the next boot. */
    deferred: number;
    problems: { file: string; detail: string }[];
    pending: string | null;
    at: string;
  } | null;
  /** The owner's Claude-notes import; null for anyone but the daemon's own human. */
  claudeImport: {
    state: 'complete' | 'failed' | 'unconfirmed' | 'running' | null;
    source: string | null;
    candidates: string[];
    /** Why the last import failed or skipped files. */
    problems: string[];
  } | null;
}

/** `proposed` waits on a decision; `active` or `retired` took effect. */
export type MemorySaveResult =
  | { status: 'active' | 'retired'; id: string; handle: string }
  | { status: 'proposed'; proposal: string; gate: string | null };

export type MemoryProposalState = 'open' | 'approved' | 'rejected' | 'expired';

export interface MemoryProposalView {
  id: string;
  action: 'add' | 'supersede' | 'retire';
  scope: 'project' | 'team';
  target: string | null;
  baseRev: number | null;
  content: {
    kind: MemoryKind;
    title: string;
    body: string;
    refs: Ref[];
    milestone: string | null;
    appliesTo: string[];
  } | null;
  reason: string | null;
  author: string;
  authorTrust: 'human' | 'agent';
  operator: string | null;
  runId: string | null;
  taskId: string | null;
  origin: string | null;
  contentHash: string | null;
  gate: string | null;
  state: MemoryProposalState;
  matchedPersonal: boolean;
  decidedBy: string | null;
  decidedByPolicy: { rung: number; authorizedBy: 'rung' | 'override' } | null;
  decisionReason: string | null;
  result: string | null;
  createdAt: string;
  decidedAt: string | null;
}

/** One line of the caller's personal activity, which the Inbox lists with an Undo. */
export interface MemoryActivityRow {
  id: string;
  at: string;
  kind:
    | 'saved'
    | 'edited'
    | 'retired'
    | 'ingested'
    | 'throttled'
    | 'ingest-problem';
  memoryId: string | null;
  runId: string | null;
  summary: string;
}

/** A Claude memory file a scan skipped, without its kept content. */
export interface MemoryIngestProblem {
  id: string;
  lineage: string;
  file: string;
  reason: string;
  size: number;
  at: string;
}

export type AgentStatus = 'pending' | 'approved' | 'revoked';

// An agent roster entry with its token hash stripped — structural mirror of
// the server's own AgentSummary (Omit<AgentRecord, 'tokenHash'>).
export interface AgentSummary {
  address: string;
  displayName: string;
  client: string;
  status: AgentStatus;
  muted: boolean;
  approvedBy: string | null;
  createdAt: string;
  /** With federation: the registering machine's handle for a teammate's agent. */
  remote?: string | null;
}

// One entry of GET /api/channels.
export interface ChannelSummary {
  name: string;
  auto: boolean;
  members: string[];
}

// One thread's most recent state, as GET /api/threads?limit=N lists them.
export interface ThreadSummary {
  thread: string;
  root: Message;
  last: Message;
  count: number;
}

/** A conversation row: with federation, the sending machine and settlement. */
export type ConversationMessage = Message & {
  remoteLabel?: string;
  settledAs?: 'pending' | 'accepted' | 'superseded' | 'candidate';
};

/** GET /api/conversations?with=|about= — one page, oldest to newest. */
export interface ConversationPage {
  messages: ConversationMessage[];
  /** The `before` cursor for the next older page; null at the start. */
  next: string | null;
}

/** Exactly one of `with` (an address) or `about` (task:, channel: or doc:). */
export type ConversationQuery = (
  | { with: string; about?: never }
  | { about: string; with?: never }
) & { before?: string; limit?: number };

// GET /api/threads/:id's body: every message in the thread and their
// deliveries, enough to render the conversation from one fetch.
export interface ThreadDetail {
  messages: Message[];
  /** With federation, remote recipients' rows ride along, marked `remote`. */
  deliveries: (Delivery | RemoteDeliveryRow)[];
  /** Each question's settlement, when federation is on. */
  settlements?: Record<string, Settlement>;
  /** "<handle>'s <device>" of an admitted observer, when a participant is remote. */
  observer?: string | null;
}

/** A recipient homed on a teammate's machine, as that machine reports it. */
export interface RemoteDeliveryRow {
  messageId: string;
  recipient: string;
  via: DeliveryVia;
  state:
    | 'forwarded'
    | 'held'
    | 'pushed'
    | 'notified'
    | 'read'
    | 'answered'
    | 'refused';
  remote: true;
}

/** Where a question stands across machines; `local` when none is involved. */
export type Settlement = 'local' | 'pending' | 'accepted' | 'superseded';

/** Where a task's live run is on the team, and whom it waits on. */
export interface TaskPresence {
  presence: { replica: string; handle: string; device: string } | null;
  waitingOn: string | null;
}

// One row of GET /api/mailbox: a delivery paired with the message it
// delivers, so a mailbox view never needs a second fetch per row.
export interface MailboxItem {
  delivery: Delivery;
  message: Message;
}

// Docs: @dispatch-foo/core defines the wire types packages/server/src/docs/routes.ts
// serves; these three are the client's own framing of its answers.
export type {
  DocConflict,
  DocHit,
  DocLink,
  DocLinking,
  DocOp,
  DocProposal,
  DocProposalView,
  DocRead,
  DocRecord,
  DocRevisionInfo,
  DocSaveResult,
  DocSummary,
  DocsHealth,
} from '@dispatch-foo/core';

/** POST /api/docs/:ref/publish: the publish task, and its run unless not dispatched. */
export interface DocPublishResult {
  task: string;
  doc: DocRecord;
  run: string | null;
  dispatchError: string | null;
}

/** A whole-body save: the new head, or the 409's merge conflict as a value. */
export type DocSaveOutcome =
  | { ok: true; result: DocSaveResult }
  | { ok: false; conflict: DocConflict };

/** GET /api/docs/:ref/diff; `spent` when the line diff ran out of budget. */
export interface DocDiff {
  from: DocRevisionInfo;
  to: DocRevisionInfo;
  chunks: { equal: boolean; a: string[]; b: string[] }[];
  spent: boolean;
}

/** GET /api/docs's filters; `q` matches within titles. */
export interface DocListParams {
  taskId?: string;
  scope?: DocScope;
  status?: DocStatus;
  unreviewed?: boolean;
  conflicted?: boolean;
  q?: string;
  includeArchived?: boolean;
  /** Team docs linked to no task or milestone. */
  unlinked?: boolean;
  limit?: number;
  offset?: number;
}

export type ServerEvent =
  // `ids`, when set, names every task the change touched; absent means
  // "anything may have changed" — refetch the list.
  | { type: 'task.changed'; ids?: string[] }
  // A task's comments changed; patch that thread, never the board.
  | { type: 'comment.changed'; taskId: string; commentIds: string[] }
  | { type: 'hello'; version: string }
  | { type: 'run.changed' }
  // `index` is the entry's place among the run's transcript entries (how many
  // came before it): a frame below the cached length is already held, one
  // above it means frames were missed. Absent from an older daemon, or when
  // the entry could not be written.
  | { type: 'run.log'; runId: string; entry: NormalizedEntry; index?: number }
  // A live run's text as the model writes it: `text` extends segment
  // `segmentId` of the run's turn `turnId`, until a run.log `assistant` entry
  // with that `streamId` replaces it. A gap in `seq` means a missed frame;
  // GET /api/runs/:id's `live` repairs it. Mirrors packages/server/src/events.ts.
  | {
      type: 'run.delta';
      runId: string;
      turnId: string;
      seq: number;
      segmentId: string;
      text: string;
      // Ends a segment no entry will finish (the model's stream broke off);
      // `text` is empty.
      abandoned?: true;
    }
  // Phase 5 P2: a plan's state (running -> ready|failed) changed, or it was
  // just confirmed. Same "go refetch" contract as the other *.changed events
  // — mirrors packages/server/src/events.ts exactly.
  | { type: 'plan.changed'; planId: string }
  | { type: 'note.changed' }
  // The merge queue's state changed (entry added/removed/advanced) — same
  // "go refetch" contract as run.changed. Mirrors
  // packages/server/src/events.ts exactly.
  | { type: 'merge-queue.changed' }
  // One chunk of a merge-queue entry's verify output, as it is produced. Its own
  // event rather than part of `merge-queue.changed` because that one carries a
  // full snapshot — per-chunk snapshots would be pathologically chatty. Same
  // contract as `run.log`: the payload is the increment.
  | { type: 'merge-queue.log'; runId: string; chunk: string }
  // A terminal session produced output, or ended. Both carry only the id: a
  // client holds a byte cursor and pulls the increment, so a dropped event
  // costs a round trip rather than leaving a gap.
  | { type: 'terminal.output'; terminalId: string }
  | { type: 'terminal.exited'; terminalId: string }
  // The queue just finished draining and attempted to push origin's base up
  // to date. Mirrors packages/server/src/events.ts exactly.
  | {
      type: 'queue.drained';
      merged: number;
      pushed: boolean;
      pushError?: string;
    }
  // A Linear sync pass finished, carrying its own summary. Mirrors
  // packages/server/src/events.ts exactly.
  | { type: 'linear.changed'; summary: LinearSyncSummary }
  // A long Linear pass (an import, export, archive or retry) moved on.
  // Mirrors the server's event.
  | { type: 'linear.progress'; progress: LinearProgress }
  // The brain-dump inbox changed — captured, retyped, dismissed or converted.
  | { type: 'inbox.changed' }
  // A overseer conversation's record changed (turn settled, action queued or
  // confirmed). Mirrors packages/server/src/events.ts exactly.
  | { type: 'overseer.changed'; conversationId: string }
  // The running Overseer turn's text as the model writes it: `text` extends
  // segment `segmentId` of turn `turnId`. `seq` counts the conversation's
  // frames, so a gap means a missed one; GET /api/overseer/:id's `live`
  // repairs it. Mirrors packages/server/src/events.ts.
  | {
      type: 'overseer.delta';
      conversationId: string;
      turnId: string;
      seq: number;
      segmentId: string;
      text: string;
      // Ends a segment no row will hold (the model's stream broke off);
      // `text` is empty.
      abandoned?: true;
    }
  | { type: 'review.changed'; runId: string }
  | { type: 'config.changed' }
  // A GET /api/health field settled after boot; refetch health.
  | { type: 'health.changed' }
  // A task draft changed state or was dismissed — no id, refetch the list.
  | { type: 'draft.changed' }
  // A finding's verdict/ruling changed, or a review run raised a new one.
  | { type: 'finding.changed' }
  // A decision, hazard or constraint was added to the ledger.
  | { type: 'ledger.changed' }
  // Memory changed: a bare refetch signal, with no id for a personal change.
  | {
      type: 'memory.changed';
      scope: 'personal' | 'project' | 'team';
      id?: string;
    }
  // A task's fix loop moved between states, or stopped. Mirrors
  // packages/server/src/events.ts exactly.
  | { type: 'fixloop.changed'; taskId: string }
  | {
      type: 'fixloop.capped';
      taskId: string;
      round: number;
      cap: number;
      reason: FixLoopStop;
      message?: string;
    }
  // A milestone's dispatch session changed: started, paused, resumed, stopped,
  // completed, or a fill dispatched a batch. Same "go refetch, no payload
  // beyond the id" contract as `plan.changed`. Mirrors
  // packages/server/src/events.ts.
  | { type: 'milestone.changed'; milestoneId: string }
  // A milestone's session paused on its own (a ceiling or a fill that kept
  // failing — never a human's pause). Carries the spend numbers like
  // `fixloop.capped` so a client can toast the reason without a fetch.
  | {
      type: 'milestone.paused';
      milestoneId: string;
      reason: MilestonePauseReason;
      settledUsd: number;
      estimatedLiveUsd: number;
      maxSpendUsd: number | null;
      runsStarted: number;
      maxRuns: number | null;
      detail?: string;
    }
  // A run was surveyed on reaching `failed`/`interrupted-dirty`. Mirrors
  // packages/server/src/events.ts.
  | { type: 'run.survey'; runId: string; survey: RunSurvey }
  // A verify run finished and recorded a structured result for the task.
  | { type: 'verification.changed'; taskId: string }
  // The board syncer attempted a sync (debounced off local task edits).
  // Carries its own result, unlike the *.changed events, so a live feed can
  // render the outcome without a follow-up fetch. Mirrors
  // packages/server/src/events.ts exactly.
  | { type: 'board.sync'; result: SyncResult }
  // The receipts exporter attempted an export of the git audit trail. The
  // database backend's counterpart to `board.sync`.
  | { type: 'receipts.export'; result: ReceiptsResult }
  // The decision feed's contents changed: something started or stopped
  // awaiting a human. Same "go refetch" contract as task.changed — the feed
  // is derived on every read, so there is no increment to carry. Mirrors
  // packages/server/src/events.ts exactly.
  | { type: 'decisions.changed' }
  // A blocking item waited long enough to ping a human again; once per item.
  | { type: 'decision.reminder'; itemId: string; messageId?: string }
  // The PR poll's cached repo-PR set changed (a delta in number, head sha,
  // state, mergeable, review decision, checks, draft-ness, or updatedAt) —
  // refetch GET /api/landing. No payload: the cache itself is the source of
  // truth, same "go refetch" contract as task.changed. Mirrors
  // packages/server/src/events.ts exactly.
  | { type: 'landing.changed' }
  // Someone arrived or left; refetch GET /api/presence.
  | { type: 'presence.changed' }
  // A message was stored. Carries it inline: every client renders it at once.
  // Mirrors packages/server/src/events.ts exactly.
  | { type: 'message.new'; message: Message }
  // A delivery changed state (pushed, read, answered…) — refetch the thread.
  // Mirrors packages/server/src/events.ts exactly.
  | { type: 'delivery.changed'; deliveryId: string; messageId: string }
  // A doc changed; a bare refetch signal, never an id for personal docs.
  // Mirrors packages/server/src/events.ts exactly.
  | { type: 'doc.changed'; scope: 'team' | 'personal'; id?: string }
  // The A2A bridge's clients, tasks or listener changed; go refetch.
  | { type: 'a2a.changed' };

// The A2A listener's machine-local settings, the body of PUT /api/a2a/listener.
// Mirrors ListenerSettings in packages/server/src/a2a/settings.ts.
export interface A2AListenerSettings {
  enabled: boolean;
  host: string;
  port: number | null;
  publicUrl: string | null;
  tls: { certPath: string; keyPath: string } | null;
  trustForwardedFor: boolean;
  standalone: boolean;
}

// GET /api/a2a/listener's body. Mirrors ListenerStatus in
// packages/server/src/a2a/bridge.ts.
export interface A2AListenerStatus {
  enabled: boolean;
  listening: boolean;
  url: string | null;
  error: string | null;
  // config.yml `a2a:` keys that fell back to their defaults.
  warnings: string[];
  // Approved a2a.* agents with no clients row, registered before the bridge.
  legacyClients: string[];
  // What the listener opens from: the file plus any one-boot flags.
  settings: A2AListenerSettings;
  // The daemon's own `--tls-cert`/`--tls-key`, which a network listener may reuse.
  teamTls: { certPath: string; keyPath: string } | null;
  // A free port for a listener whose settings name none; null once they do.
  suggestedPort: number | null;
}

// One row of GET /api/a2a/clients: the clients row plus its agent's status.
export interface A2AClientSummary {
  address: string;
  name: string;
  recipients: string[];
  createdBy: string;
  createdAt: string;
  // Its agent once named the signature extension (a Dispatch agent).
  sigPresented?: boolean;
  // How it authenticates, and the key it is pinned to once paired.
  auth?: 'bearer' | 'signature' | 'link';
  keyThumbprint?: string | null;
  keyJwk?: Record<string, string> | null;
  pairedId?: string | null;
  status: AgentStatus;
}

// One row of GET /api/a2a/tasks. Mirrors TaskRow in @dispatch-foo/a2a's store.
export interface A2ATaskSummary {
  id: string;
  client: string;
  contextId: string;
  skill: 'ask' | 'handoff';
  dispatchTask: string | null;
  gate: string | null;
  state: string;
  statusAt: string;
  canceledAt: string | null;
  declinedAt: string | null;
  createdAt: string;
}

// One row of GET /api/a2a/peers: an outbound peer, never its credential.
// Mirrors PeerSummary in packages/server/src/a2a/peers.ts.
export interface A2APeerSummary {
  alias: string;
  cardUrl: string;
  interfaceUrl: string;
  binding: 'HTTP+JSON' | 'JSONRPC';
  status: 'active' | 'disabled' | 'auth-failed';
  name: string;
  description: string;
  skills: { id: string; name: string; description: string }[];
  streaming: boolean;
  addedBy: string;
  addedTier: 'decide' | 'operator';
  fetchedAt: string;
  createdAt: string;
  // How it is reached: a bearer, signed requests (paired), or a link.
  auth: 'bearer' | 'signature' | 'link';
  // The fingerprint of the key it is pinned to, once paired.
  fingerprint: string | null;
}

// One row of GET /api/a2a/pairings; never its secret. Mirrors
// pairingSummaries in packages/server/src/a2a/pairing.ts.
export interface A2APairingSummary {
  id: string;
  role: 'offer' | 'accept' | 'upgrade';
  alias: string;
  state: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  completedAt: string | null;
  fingerprint: string | null;
  sas: string | null;
}

// GET /api/a2a/links (T55): each teammate link's health, and offers waiting
// for the other side's proof. Mirrors LinkHub.health and offers.
export interface A2ALinkHealth {
  alias: string;
  remote: string;
  branch: string;
  ready: boolean;
  // Accepted here, and the offerer's first op not read yet.
  pending: boolean;
  // Snapshots of the other side's tasks kept here.
  remoteTasks: number;
  // Fresh bytes the link read in the last pass.
  readThisPass: number;
  waiting: number;
  lastExchangeAt: string | null;
  lastError: string | null;
  unpublished: number;
  problems: {
    subject: string;
    message: string;
    at: string;
    dismissible: boolean;
  }[];
}

export interface A2ALinkOffer {
  pairedId: string;
  alias: string;
  remote: string;
  branch: string;
  createdAt: string;
  readThisPass: number;
  problems: string[];
}

export interface A2ALinksStatus {
  enabled: boolean;
  links: A2ALinkHealth[];
  offers: A2ALinkOffer[];
}

// GET /api/a2a/keys: this project's card key and a rotation in its overlap.
export interface A2AKeys {
  current: { fingerprint: string; thumbprint?: string };
  next: { fingerprint: string; since: string; until: string } | null;
}

// POST /api/a2a/keys/rotate's answer.
export interface A2ARotation {
  fingerprint: string;
  told: string[];
  untold: string[];
  mustRepair: string[];
  overlapUntil: string | null;
}

// The body of POST /api/a2a/peers.
export interface A2APeerInput {
  alias: string;
  cardUrl: string;
  token?: string;
  apiKeyHeader?: string;
  allowHttp?: boolean;
  allowOrigin?: boolean;
}

// Mirrors PlannedTask in packages/server/src/orchestrator/planner.ts.
// `blockedByIndices` refers to *other entries in this same proposal's
// `tasks` array* (0-based) — never a real task id, since ids are minted only
// at confirm time.
export interface PlannedTask {
  title: string;
  description: string;
  acceptanceCriteria: string[];
  blockedByIndices: number[];
  priority: Priority;
  writes?: string[];
  risk?: TaskRisk;
}

// Mirrors PlanProposal in packages/server/src/orchestrator/planner.ts.
export interface PlanProposal {
  milestone?: { title: string; description: string };
  tasks: PlannedTask[];
}

// Mirrors TaskDraft in packages/server/src/orchestrator/planner.ts — the body
// of `POST /api/tasks/draft`, the natural-language single-task creator's
// output. A `PlannedTask` minus `blockedByIndices`: one structured task the
// user reviews before saving through the normal createTask path.
export interface TaskDraft {
  title: string;
  description: string;
  acceptanceCriteria: string[];
  priority: Priority;
}

// Maps a reviewed `TaskDraft` onto core's `CreateInput` so it saves through the
// exact same createTask path the task composer's Quick add uses, criteria in their own section.
export function taskDraftToCreateInput(draft: TaskDraft): CreateInput {
  return {
    title: draft.title,
    kind: 'task',
    priority: draft.priority,
    description: draft.description.trim(),
    ...(draft.acceptanceCriteria.length > 0
      ? {
          acceptanceCriteria: draft.acceptanceCriteria
            .map((c) => `- ${c}`)
            .join('\n'),
        }
      : {}),
  };
}

export type PlanState = 'running' | 'ready' | 'failed';

// Mirrors PlanMessage in packages/server/src/orchestrator/plan.ts — one entry
// in a plan conversation's transcript.
export interface PlanMessage {
  role: 'user' | 'assistant';
  text: string;
  at: string;
}

// Mirrors PlannerQuestion in packages/server/src/orchestrator/planner.ts.
export interface PlannerQuestion {
  id: string;
  question: string;
  options: string[];
}

// Mirrors PlanRecord.role in packages/server/src/orchestrator/plan.ts: which
// `config.models` role the plan resolves its model from, not a message author.
export const PLAN_ROLES = ['plan', 'enrich'] as const;
export type PlanRole = (typeof PLAN_ROLES)[number];

// Mirrors PlanRecord in packages/server/src/orchestrator/plan.ts — the body
// of `GET /api/plan/:id`. A plan is a multi-turn conversation: `messages` is
// the running transcript, `proposal` the latest working proposal, and
// `sessionId` the planner's opaque resume handle (an internal detail clients
// never need to read).
export interface PlanRecord {
  id: string;
  prompt: string;
  plannerName: string;
  /** `enrich` for a thread expanding an existing task, inbox item or note;
   *  `plan` for the ordinary prompt-first flow. */
  role: PlanRole;
  /** The model this plan was opened on when the composer chose one; every
   *  follow-up reuses it. Absent: the configured `plan` role's model. */
  model?: string;
  state: PlanState;
  messages: PlanMessage[];
  proposal?: PlanProposal;
  /** Clarifying questions from the latest assistant turn, answerable via `sendPlanMessage`. */
  questions: PlannerQuestion[];
  sessionId?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  /** The milestone `confirmPlan` minted for this plan, when the proposal carried
   * one, so a row can link straight to its milestone. Absent on a flat plan. */
  milestoneId?: string;
  /** Set when the plan was started from a note via `enrichNote` — the note
   * whose one-liner the planner was asked to expand into a task. Confirming
   * such a plan links that note to the task it creates. */
  sourceNoteId?: string;
  /** What the plan is about, for list rows: the task/note/capture title an
   * enrich plan was started from. Absent on free-form plans. */
  subject?: string;
}

// The body of `POST /api/plan/:id/confirm`.
export interface ConfirmResult {
  milestoneId?: string;
  taskIds: string[];
}

// Mirrors PlanSummary in packages/server/src/orchestrator/plan.ts — one row
// of GET /api/plans, the record minus its heavy transcript.
export interface PlanSummary {
  id: string;
  prompt: string;
  subject?: string;
  state: PlanState;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  milestoneId?: string;
}

// Mirrors DraftRecord in packages/server/src/orchestrator/plan.ts — the body
// of `POST /api/tasks/draft` and `GET /api/tasks/drafts[/:id]`.
export interface DraftRecord {
  id: string;
  prompt: string;
  plannerName: string;
  state: PlanState;
  message: string;
  proposal: PlanProposal | null;
  /** Clarifying questions from the latest turn, answerable via `sendDraftMessage`. */
  questions: PlannerQuestion[];
  sessionId?: string;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  /** The container the draft was started in; the saved task's parent. */
  parent?: string;
}

// Mirrors OverseerState in packages/server/src/orchestrator/overseer.ts:
// `running` means a turn is in flight; `ready` means the last turn settled and
// the conversation is idle (possibly with actions awaiting confirmation);
// `failed` means the last turn errored.
export type OverseerState = 'running' | 'ready' | 'failed';

// Mirrors OverseerMessage in packages/server/src/orchestrator/overseer.ts — one
// transcript entry. `user`/`assistant` are the conversation proper (one
// `assistant` reply per turn); `narration` is prose the assistant wrote
// mid-turn, before a tool call, or the partial text of a stopped or failed
// turn; `tool` records a tool call the assistant made mid-turn (a registry
// status tool or a built-in one); `action` records a mutating registry call's
// life: queued at `pending`, then `applied`/`denied`/`failed` once a human
// decides; `approval` records a built-in tool call's life: parked at
// `pending`, then `allowed`/`denied`.
export interface OverseerMessage {
  role:
    | 'user'
    | 'assistant'
    | 'narration'
    | 'tool'
    | 'action'
    | 'approval'
    | 'question'
    | 'notice';
  text: string;
  at: string;
  /** `narration` and `assistant` entries whose text streamed: the segment id
   *  its `overseer.delta` frames carried, so that live text can be dropped. */
  streamId?: string;
  /** `tool`, `action` and `approval` entries: which tool the entry is about. */
  tool?: string;
  /** `tool` entries for a built-in call the backend named: its id for the
   *  call (Claude's tool_use id, Codex's item id). */
  toolUseId?: string;
  /**
   * `tool` entries: how the call went, never what it returned. A built-in
   * call with a `toolUseId` lands `running` and is settled in place when its
   * result comes; a registry call lands once it ran. A `running` row on a
   * record that is not `running` never got its result (a Stop, a failed
   * turn): treat it as ended. Absent on older rows and on a built-in call
   * reported without an id, where a `text` starting `error:` is a failure.
   */
  status?: 'running' | 'done' | 'error';
  /** `action` entries: the OverseerAction this entry reports on. */
  actionId?: string;
  /** `approval` entries: the OverseerApproval this entry reports on. */
  requestId?: string;
  /** Applied `action` entries: the tasks the action created or dispatched, in
   *  order. Absent on older entries and on actions that touch no task. */
  taskIds?: string[];
  /**
   * `action` and `approval` entries only. `failed` means the human approved
   * an action but the effect itself threw — the action stays pending so it
   * can be retried. `allowed` is an approval's yes; `applied` an action's;
   * `answered` a question's (`denied` there: its turn ended unanswered).
   */
  outcome?:
    | 'pending'
    | 'applied'
    | 'allowed'
    | 'denied'
    | 'failed'
    | 'answered';
  /** `user` and `assistant` entries posted to the bus: the message there. */
  messageId?: string;
  /** `assistant` entries: what the turn that produced it cost. */
  costUsd?: number;
  /** `notice` entries: a line across the stream, not a speaker's words. */
  notice?: 'stopped' | 'rollover' | 'restarted';
  /** `user` entries: the files the human attached to the line. */
  attachments?: OverseerAttachment[];
  /** `action` entries at `pending`: the action's validated input, so a decided
   *  action's card can still show what was proposed. */
  input?: unknown;
  /** `action` entries at `applied`: the task ids the effect created or changed. */
  entities?: string[];
  /** `action` entries for a call that ran with no card: a receipt. */
  auto?: boolean;
  /** `action` entries: the tool's risk tier. */
  tier?: OverseerActionTier;
  /** `action` entries: what an update changed, before → after. */
  changes?: OverseerFieldChange[];
}

/** How risky an overseer action is; `high` always asks. */
export type OverseerActionTier = 'low' | 'medium' | 'high';

/** One field an overseer action changes, before → after. */
export interface OverseerFieldChange {
  field: string;
  before: string;
  after: string;
}

// Mirrors OverseerAttachment in packages/server/src/orchestrator/overseer.ts —
// a file pasted or picked in the composer, uploaded with
// uploadOverseerAttachments before the message that carries it is sent.
export interface OverseerAttachment {
  name: string;
  /** Project-relative path of the blob on the daemon's machine. */
  path: string;
  size: number;
  mimeType: string;
}

// Mirrors RunAttachment in packages/server/src/api/attachments.ts — a file
// dropped, pasted or picked in a run's follow-up composer, uploaded with
// uploadRunAttachments. Run messages are plain text on the bus, so the
// follow-up names each `path` in its body (withRunAttachmentNote).
export interface RunAttachment {
  name: string;
  /** Absolute path of the blob on the daemon's machine. */
  path: string;
  size: number;
  mimeType: string;
}

/** A run follow-up's body with its attached files listed after the text, in
 *  the overseer's wording, so the agent knows where to read them. */
export function withRunAttachmentNote(
  text: string,
  attachments: readonly RunAttachment[]
): string {
  if (attachments.length === 0) return text;
  const lines = [
    'Attached files (saved on this machine; read them when they matter):',
    ...attachments.map((a) => `- ${a.name} (${a.mimeType}): ${a.path}`),
  ];
  return text === '' ? lines.join('\n') : [text, '', ...lines].join('\n');
}

/** One slash command an Overseer session accepts: `/name`, with what it does. */
export interface OverseerCommand {
  name: string;
  description: string;
  argumentHint: string;
}

/** What Settings shows about Jev, the TypeSafe judgment service. */
export interface JudgmentStatus {
  /** A key resolved when the daemon started. */
  configured: boolean;
  model: string | null;
  /** The latest failed judgment, from any feature. */
  lastFailure: { feature: string; message: string; at: string } | null;
  /** Present only when probed. */
  probe?: { ok: true; latencyMs: number } | { ok: false; error: string };
}

// Mirrors OverseerApproval in packages/server/src/orchestrator/overseer.ts —
// a built-in tool call (Bash, Edit, a project MCP tool) the overseer's running
// turn is blocked on until a human answers its `tool-approval` gate. Allowing
// runs the call at once.
export interface OverseerApproval {
  /** The backend's handle for the call; what its gate's `requestId` names. */
  requestId: string;
  toolName: string;
  /** The call's input, exactly as the tool will receive it if allowed. */
  input: unknown;
  /** One line, safe to render verbatim, saying what the call would do. */
  summary: string;
  requestedAt: string;
  /** Held by the floor or by a hold on Dispatch's own surfaces: allowed once only. */
  held?: boolean;
}

// Mirrors OverseerQuestion in packages/server/src/orchestrator/overseerBackend.ts —
// one question of an AskUserQuestion call the overseer asked its human.
export interface OverseerQuestion {
  question: string;
  /** A short chip label for the question. */
  header: string;
  options: { label: string; description: string }[];
  /** True when more than one option may be picked. */
  multiSelect: boolean;
}

// Mirrors OverseerPendingQuestion in packages/server/src/orchestrator/overseer.ts —
// an AskUserQuestion call the running turn waits on. Each question is also a
// blocking bus question (`messageIds`, by index, null until raised); an answer
// to that message settles the question.
export interface OverseerPendingQuestion {
  requestId: string;
  questions: OverseerQuestion[];
  messageIds: (string | null)[];
  /** The answers given so far, keyed by question text. */
  answers: Record<string, string>;
  askedAt: string;
}

// Mirrors OverseerAction in packages/server/src/orchestrator/overseerTools.ts —
// one queued mutating tool call awaiting (or past) its human decision.
export interface OverseerAction {
  id: string;
  /** The mutating tool this action would invoke. */
  tool: string;
  /** The validated input, exactly as the server's `apply` will receive it. */
  input: unknown;
  /** One sentence, safe to render verbatim in the chat UI. */
  summary: string;
  createdAt: string;
  status: 'pending' | 'applied' | 'denied' | 'failed';
  tier: OverseerActionTier;
  /** What the action would change, when its tool can say (update_task). */
  changes?: OverseerFieldChange[];
  /** Once applied: the tasks it created, dispatched or touched. */
  taskIds?: string[];
  /** Once applied: the task (and milestone) ids the effect created or changed, in card order. */
  entities?: string[];
  /** The turn that queued it: actions sharing one are answered on one card. */
  batch?: string;
  /** Its card may also allow the tool for the rest of the conversation. */
  grantable?: boolean;
}

// Mirrors OverseerRecord in packages/server/src/orchestrator/overseer.ts — the
// body of `POST /api/overseer` and `GET /api/overseer/:id`.
/** One live "Allow for this conversation" grant. */
export interface OverseerGrant {
  /** `Bash program "<program>"` or `Bash command "<text>"` for a command,
   *  `overseer action <tool>` for an overseer action, else the tool's name. */
  key: string;
  grantedAt: string;
  expiresAt: string;
}

export interface OverseerRecord {
  id: string;
  /** The human who opened it; only they and the operator read it or speak in it. */
  owner?: string;
  /** The opening prompt, kept alongside `messages[0]` for callers that only want the ask. */
  prompt: string;
  /** Which registered backend this conversation talks to; follow-ups re-resolve it. */
  backendName: string;
  /** The model this conversation was opened on when the composer chose one;
   *  every follow-up reuses it. Absent: the configured `overseer` role's model. */
  model?: string;
  /** Same rule as `model`, falling back to config `effort.overseer`. */
  effort?: EffortLevel;
  state: OverseerState;
  messages: OverseerMessage[];
  /**
   * Mutating tool calls this conversation has queued that nobody has decided
   * on yet — the confirmation queue the chat UI renders.
   */
  pendingActions: OverseerAction[];
  /**
   * Built-in tool calls the running turn is blocked on, oldest first. Only
   * non-empty while `state` is `running`.
   */
  pendingApprovals: OverseerApproval[];
  /**
   * AskUserQuestion calls the running turn waits on, oldest first. Absent from
   * daemons older than questions.
   */
  pendingQuestions?: OverseerPendingQuestion[];
  /**
   * Decisions the human has made since the last turn, not yet shown to the
   * model; drained into the next `sendOverseerMessage` turn server-side.
   */
  undeliveredDecisions: string[];
  /** The backend's resume handle from the most recent turn. */
  sessionId?: string;
  /** How full the session's context was at the end of the last turn, in tokens. */
  contextTokens?: number;
  /** What every turn of this conversation has cost so far. */
  spendUsd?: number;
  /** Messages typed while a turn ran; they go out together when it ends.
   *  `id` names one entry for editQueuedOverseerMessage / removeQueuedOverseerMessage. */
  queued?: {
    id: string;
    text: string;
    at: string;
    attachments?: OverseerAttachment[];
  }[];
  /** The slash commands the session offered on its last turn. */
  commands?: OverseerCommand[];
  /** The bus thread this conversation's lines are posted to, once one is. */
  thread?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

// Mirrors LiveSegment in packages/server/src/liveText.ts — one stretch of model
// text a running turn has not committed yet (a Claude text block, a Codex
// agentMessage item).
export interface LiveSegment {
  id: string;
  text: string;
}

// Mirrors LiveText in packages/server/src/liveText.ts — what a running turn has
// streamed and not committed, as GET /api/overseer/:id's (and GET
// /api/runs/:id's) `live` carries it.
export interface LiveText {
  /** Per conversation (or run), monotonic for the daemon's life: never resets between turns. */
  seq: number;
  /** New for every turn. */
  turnId: string;
  /** The running turn's uncommitted segments, in the order they started. */
  segments: LiveSegment[];
}

// Mirrors OverseerRecordView in packages/server/src/orchestrator/overseer.ts —
// what every /api/overseer route answers a record with: the record, plus what
// the daemon knows beside it, none of it stored.
export interface OverseerRecordView extends OverseerRecord {
  /** The running turn's text, while one runs. */
  live?: LiveText;
  /** The `contextTokens` at which the next turn starts over from a recap (the
   *  daemon's rollover threshold). Absent from a daemon older than this field. */
  contextLimit?: number;
  /** The daemon's Overseer is revoked: no conversation takes a turn until a
   *  human approves it again. Absent from a daemon older than this field. */
  revoked?: boolean;
}

// Mirrors AgentSessionKind in packages/server/src/orchestrator/agentSessions.ts:
// which kind of conversation agent a session row is — planner chat, enrich
// ("add detail") agent, single-task draft, or overseer chat. Task runs are not
// part of this union; they are listed by `fetchRuns` and merged client-side.
export type AgentSessionKind = 'plan' | 'enrich' | 'draft' | 'overseer';

// Mirrors AgentSessionMeta in packages/server/src/orchestrator/agentSessions.ts
// — the body of `GET /api/agents`: every in-memory conversation agent the
// daemon holds, normalized for a list row, newest activity first.
export interface AgentSessionMeta {
  id: string;
  kind: AgentSessionKind;
  /** What the agent is working on: an enrich plan's task/note/capture title,
   * or the opening prompt's first line for free-form conversations. */
  title: string;
  /** The shared conversation lifecycle: turn in flight, settled, or errored. */
  state: 'running' | 'ready' | 'failed';
  error?: string;
  createdAt: string;
  updatedAt: string;
}

// Mirrors packages/server/src/orchestrator/types.ts's ExecutorInfo.
export interface ExecutorInfo {
  name: string;
  /** Whether a finished run's `costUsd` is real; a `false` executor's runs show no cost. */
  reportsCost: boolean;
  reportsTurns: boolean;
  /** Whether the executor honours `orchestrator.maxTurns`/`maxBudgetUsd` itself. */
  enforcesCaps: boolean;
}

export interface ExecutorsResponse {
  executors: ExecutorInfo[];
  /** `orchestrator.executor`: what a dispatch that names no executor runs on. */
  default: string;
}

// Mirrors MilestoneSessionState / MilestonePauseReason in
// packages/server/src/orchestrator/milestone.ts.
export type MilestoneSessionState =
  | 'active'
  | 'paused'
  | 'stopped'
  | 'complete';
export type MilestonePauseReason = 'human' | 'budget' | 'runs' | 'fill-failed';

// Mirrors MilestoneSession in packages/server/src/orchestrator/milestone.ts — the body
// of `POST /api/milestones/:id/dispatch`, `/pause`, `/resume` and `/stop`.
export interface MilestoneSession {
  milestoneId: string;
  concurrency: number;
  executor: string;
  state: MilestoneSessionState;
  /** Set while paused, cleared on resume. */
  pausedReason?: MilestonePauseReason;
  /** The message behind a `fill-failed` pause. */
  pausedDetail?: string;
  /** `null` = no spend ceiling. */
  maxSpendUsd: number | null;
  /** `null` = no run ceiling. */
  maxRuns: number | null;
  startedAt: string;
  /** The `human:` ref that started it; its fan-out never starts a teammate's
   *  task. Null: the local human. Readers still default it for older daemons. */
  startedBy: string | null;
  /** What it covers: the container's whole Flight Plan, or only its direct
   *  children (a session from before plan-wide fan-outs). Readers still
   *  default an older daemon's missing one to `plan`. */
  scope: 'plan' | 'direct';
  updatedAt: string;
  completedAt?: string;
  /** The human its auto-fill runs act for; absent when the shared agentToken
   *  started it. */
  operator?: string;
  /** `state === 'active'` — kept for `formatMilestoneProgress` and `--watch`. */
  active: boolean;
}

// Mirrors MilestoneSpend in packages/server/src/orchestrator/milestonePhase.ts: what
// one session has spent and started, against its ceilings.
export interface MilestoneSpend {
  /** Σ `RunMeta.costUsd` over the session's runs (stamped at finish). */
  settledUsd: number;
  /** Non-terminal session runs, any kind. */
  liveCount: number;
  /** `liveCount × orchestrator.runCostEstimateUsd`. */
  estimatedLiveUsd: number;
  /** Session runs of every kind — what `maxRuns` bounds. */
  runsStarted: number;
  maxSpendUsd: number | null;
  maxRuns: number | null;
}

// Mirrors MilestoneChildPhase in packages/server/src/orchestrator/milestonePhase.ts:
// where a child stands inside its milestone's fan-out, derived server-side so the
// CLI and desktop agree.
export type MilestoneChildPhase =
  | 'draft'
  | 'waiting'
  | 'queued'
  | 'held'
  | 'working'
  | 'reviewing'
  | 'fixing'
  | 'needs-review'
  | 'capped'
  | 'failed'
  | 'blocked'
  | 'landing'
  | 'landed'
  | 'dropped';

// Mirrors MilestoneProgressChild in packages/server/src/orchestrator/milestonePhase.ts.
export interface MilestoneProgressChild {
  id: string;
  title: string;
  status: string;
  phase: MilestoneChildPhase;
  /** Depth along `blockedBy` edges inside the milestone, 1-based. */
  wave: number;
  reason?: string;
  /** The live run, else the latest one. */
  runId?: string;
  /** The latest run's cost. */
  costUsd?: number;
  openFindings: number;
}

// Mirrors MilestoneWave in packages/server/src/orchestrator/milestonePhase.ts.
export interface MilestoneWave {
  index: number;
  total: number;
  byPhase: Partial<Record<MilestoneChildPhase, number>>;
}

// Mirrors MilestoneProgress in packages/server/src/orchestrator/milestone.ts — the
// body of `GET /api/milestones/:id/progress` (and one row of `GET
// /api/milestones/progress`).
export interface MilestoneProgress {
  milestoneId: string;
  active: boolean;
  concurrency?: number;
  /** `null` until the milestone's first `startMilestone`. */
  session: MilestoneSession | null;
  /** For the session's runs, or for every child run when there is none. */
  spend: MilestoneSpend;
  children: MilestoneProgressChild[];
  waves: MilestoneWave[];
  liveRuns: RunMeta[];
}

/** The optional body `startMilestone` and `resumeMilestone` take. `null` lifts a
 * ceiling; the server ranges every value and 400s out of range. */
export interface MilestoneSessionOptions {
  concurrency?: number;
  executor?: string;
  maxSpendUsd?: number | null;
  maxRuns?: number | null;
}

/**
 * The body of `POST /api/milestones/:id/land`. `pr`: a landing PR was opened and
 * the server's poller will flip the milestone to done once GitHub reports it
 * merged. `merge`: the milestone landed locally right now — `mergeCommit` is the
 * merge commit's sha, absent only when the branch carried no commits and
 * landing just closed the milestone out. Not exported until a consumer needs it
 * by name (knip gates unused exports at zero); reach it via
 * `Awaited<ReturnType<ApiClient['landMilestone']>>` meanwhile.
 */
type MilestoneLandResult =
  | { mode: 'pr'; prUrl: string }
  | { mode: 'merge'; mergeCommit?: string };

// Mirrors InboxKind/InboxItem in packages/server/src/inbox.ts — the brain-dump inbox, which
// replaced the notes store. `createdByRunId` is how "an agent flagged this mid-run" survives.
export type InboxKind = 'bug' | 'idea' | 'task' | 'note';

// The allocation run log (GET/POST /api/planning/allocation-runs): what a
// preview or an apply of the planning's allocation would do or did, item by
// item. Mirrors packages/server/src/planning/allocationRuns.ts.
export type AllocationRunMode = 'dry_run' | 'applied';

export type AllocationItemOutcome = 'assigned' | 'would_assign' | 'failed';

export interface AllocationRunItem {
  issueId: string;
  identifier: string;
  title: string;
  projectId: string;
  projectName: string;
  milestoneId: string;
  milestoneName: string;
  assigneeId: string;
  assigneeName: string;
  fromStatus: string;
  /** null: the issue kept its status. */
  toStatus: string | null;
  outcome: AllocationItemOutcome;
  note: string | null;
}

export interface AllocationRunProject {
  projectId: string;
  projectName: string;
  outcome: string;
  reason: string | null;
  skipped: number;
}

export interface AllocationRunInput {
  mode: AllocationRunMode;
  items: AllocationRunItem[];
  projects: AllocationRunProject[];
}

export interface AllocationRunSummary {
  id: string;
  /** Someone in the app, or the daemon's daily job. */
  trigger: 'manual' | 'daily';
  at: string;
  by: string;
  mode: AllocationRunMode;
  counts: {
    assigned: number;
    wouldAssign: number;
    failed: number;
    blocked: number;
    skipped: number;
  };
}

export interface AllocationRun extends AllocationRunSummary {
  items: AllocationRunItem[];
  projects: AllocationRunProject[];
}

// GET /api/planning/digests: the daily digests of milestones at risk the
// daemon sent (or logged), newest first. The digest is @dispatch/planning's
// Digest, carried here with the fields a surface reads.
export interface PlanningDigestItem {
  notice: {
    kind: 'overdue' | 'at_risk' | 'invalid_due_soon' | 'allocation_blocked';
    subjectId: string;
    projectId: string;
    milestoneId: string | null;
  };
  projectName: string;
  milestoneName: string | null;
  openCount: number;
  unassignedCount: number;
  /** Why, in plain lines ("2 open issues unassigned"). */
  lines: string[];
}

export interface PlanningDigest {
  recipientId: string;
  recipientName: string;
  day: string;
  items: PlanningDigestItem[];
}

export interface PlanningDigestRecord {
  id: number;
  at: string;
  /** Posted to the notifications webhook, kept in the log only, or a failed post. */
  delivery: 'webhook' | 'logged' | 'failed';
  error: string | null;
  digest: PlanningDigest;
}

// GET /api/planning/audit: who changed which planning setting, when, and
// from what to what, newest first. Mirrors packages/server/src/planning/audit.ts.
export interface PlanningAuditEntry {
  id: number;
  at: string;
  by: string;
  /** What changed, in words ("Warn ahead", "Weight of Beta"). */
  what: string;
  /** The value before and after, in words; null for none. */
  before: string | null;
  after: string | null;
}

export interface InboxItem {
  id: string;
  kind: InboxKind;
  text: string;
  done: boolean;
  linkedTaskId: string | null;
  createdByRunId: string | null;
  created: string;
}

/** Per-item outcome of a convert. `taskId` on success, `error` when that one item failed —
 * a batch that half-succeeds has to be able to say which half. */
export interface InboxConvertResult {
  id: string;
  taskId?: string;
  /** An existing task the triage judged this capture a duplicate of; the
   * task was still created — this is a heads-up, not a refusal. */
  duplicateOf?: string;
  error?: string;
}

// Mirrors Snippet/ChatMessage in packages/server/src/conversations.ts.
export interface Snippet {
  file: string;
  startLine: number;
  endLine: number;
  /** The code as it read when attached, so the message survives the branch moving. */
  text: string;
}

export interface ChatMessage {
  id: string;
  role: 'human' | 'agent';
  body: string;
  snippets: Snippet[];
  /** Which target a human message was sent to; absent on an agent reply. */
  target?: string;
  created: string;
}

// Mirrors ReviewComment/ReviewReply in packages/server/src/reviewComments.ts. `anchorText` is
// what the line said when the comment was written — the only way to tell later whether it still
// points at the code it was about.
export interface ReviewReply {
  id: string;
  author: string;
  body: string;
  created: string;
  /** GitHub comment id, when this reply was posted to or pulled from GitHub. */
  githubId?: number;
}

/**
 * What a review is looking at: a local run's diff, or a GitHub pull request.
 * Mirrors packages/server/src/reviewTarget.ts; the desktop re-exports this
 * one rather than declaring a third copy.
 */
export type ReviewTarget =
  | { kind: 'run'; runId: string }
  | { kind: 'pr'; number: number };

/** How a submitted review lands: approve queues the merge, request-changes resumes the agent
 * with the review attached, comment publishes the notes and changes nothing. */
export type ReviewVerdict = 'approve' | 'request-changes' | 'comment';

export interface ReviewComment {
  id: string;
  file: string;
  line: number;
  /** First line of a range comment; `line` is the last. Absent for a single-line comment. */
  startLine?: number;
  /** True while the comment belongs to a review that has not been submitted. */
  pending: boolean;
  anchorText: string;
  author: string;
  body: string;
  /** Replacement text for `startLine..line`, when the reviewer wrote one. */
  suggestion?: string;
  resolved: boolean;
  created: string;
  replies: ReviewReply[];
  /**
   * GitHub's own comment id, set once the comment exists on the PR. This —
   * not `pending` — is what says whether GitHub can be talked to about this
   * comment: replying needs an id GitHub already knows.
   */
  githubId?: number;
  /** GitHub comment update timestamp, when synced from GitHub. */
  githubUpdatedAt?: string;
  /**
   * GraphQL node id of the comment's GitHub review thread. Resolution lives
   * on the thread, so resolving is only offered once this is known.
   */
  githubThreadId?: string;
  /** Which side of the mirror wrote this record first. */
  origin?: 'local' | 'github';
}

/** One filter clause the AI filter proposes — the desktop's own facet/op
 * vocabulary (apps/desktop/src/lib/taskFilters.ts), mirrors AiFilterClause in
 * packages/server/src/aiTaskFilter.ts. */
export interface AiTaskFilterClause {
  facet: string;
  op: string;
  values: string[];
}

/** What POST /api/tasks/filter/ai answers for a sentence. */
export interface AiTaskFilterResult {
  clauses: AiTaskFilterClause[];
  join: 'and' | 'or';
}

/** How completely a task spec says what done looks like — mirrors
 * ReadinessReading in packages/server/src/judgments/readiness.ts. */
export interface ReadinessReading {
  /** 0 = title only .. 3 = acceptance criteria and surface both named. */
  level: 0 | 1 | 2 | 3;
  label: string;
  confidence: number;
  /** Probability the task bundles two or more independently doable changes. */
  splitProbability: number;
}

/** One ready task as `GET /api/tasks/ready?fields=id` sends it: the id, plus
 * its readiness reading when the daemon has judged it. */
export interface ReadyTaskRef {
  id: string;
  readiness?: ReadinessReading;
}

/** What the triage judged one capture to be — mirrors InboxTriage in
 * packages/server/src/judgments/inboxTriage.ts. */
export interface InboxTriage {
  itemId: string;
  hash: string;
  /** The judged kind; `noise` means it is not about the project at all. */
  kind: InboxKind | 'noise';
  kindConfidence: number;
  /** The open milestone this belongs to, or null when none won with confidence. */
  milestoneId: string | null;
  /** That milestone's title at triage time, so a row can name it without a lookup. */
  milestoneTitle: string | null;
  milestoneConfidence: number;
  /** Tasks or other captures this looks like a duplicate of, strongest first. */
  duplicates: { id: string; probability: number }[];
}

export interface InboxConvertResponse {
  results: InboxConvertResult[];
  converted: number;
  failed: number;
}

// Mirrors MergeQueueEntryState in packages/server/src/orchestrator/mergeQueue.ts.
export type MergeQueueEntryState =
  | 'queued'
  | 'waiting-blockers'
  // Held because the main checkout isn't mergeable-into right now (dirty tree,
  // staged index, wrong branch). Retryable and user-resolvable — the entry
  // stays in the queue carrying `reason`; POST /api/merge-queue/recheck retries.
  | 'blocked-environment'
  // Held because the PR itself isn't green on GitHub (draft, conflicting,
  // failing/pending checks, or an outstanding review verdict). Same contract
  // as 'blocked-environment' — stays in the queue carrying `reason`, retried
  // automatically as PrManager's poll cache updates.
  | 'waiting-github'
  | 'rebasing'
  | 'verifying'
  | 'merging'
  | 'merged'
  | 'failed';

// Mirrors MergeQueueEntry in packages/server/src/orchestrator/mergeQueue.ts.
/** One named verify gate's outcome on a queue entry. */
export interface VerifyStepResult {
  name: string;
  status: 'pending' | 'running' | 'passed' | 'failed';
  /** Wall-clock duration, set once the step comes to rest. */
  ms?: number;
}

export interface MergeQueueEntry {
  runId: string;
  taskId: string;
  taskTitle: string;
  state: MergeQueueEntryState;
  /**
   * Per-step verify results, present once verification starts. Seeded as all-pending so the
   * whole pipeline is visible from the first render rather than appearing a step at a time.
   * A project with no `verifySteps` gets a single step named "verify".
   */
  steps?: VerifyStepResult[];
  /** Failure detail — set only once an entry lands in `failed`. */
  reason?: string;
  /** The files a failed rebase stopped on — set only when the rebase conflicted. */
  conflicts?: string[];
  /**
   * When this entry last changed state — distinct from `enqueuedAt`, which never
   * moves. Render elapsed time from this on in-flight entries ("Verifying · 4m"):
   * it is what distinguishes a slow step from a wedged one. Optional, since
   * entries persisted before the field existed hydrate without it.
   */
  stateSince?: string;
  /**
   * How many times this entry has been picked back up after a daemon died partway
   * through processing it. Surfaced so a repeatedly-interrupted entry is visible
   * before the queue abandons it.
   */
  attempts?: number;
  /**
   * The tail of this entry's verify output (bounded server-side). Render it while
   * an entry is `verifying` so a multi-minute gate shows progress rather than
   * looking wedged; `merge-queue.log` streams the increments live.
   */
  output?: string;
  enqueuedAt: string;
  /** Set only once an entry lands in `merged`/`failed`. */
  finishedAt?: string;
  /**
   * Where a `merged` entry's work went: 'origin' when it landed on the
   * remote's base branch as part of the merge (origin-first projects),
   * 'local' when it merged into the main checkout (no remote, or a remote
   * without the base branch), 'pr' when GitHub merged its PR. Absent on
   * entries recorded before the field existed.
   */
  landedOn?: 'origin' | 'local' | 'pr';
}

// The body of `GET /api/merge-queue` — mirrors MergeQueueSnapshot in
// packages/server/src/orchestrator/mergeQueue.ts.
export interface MergeQueueSnapshot {
  /** Pending + active entries, in queue order. */
  entries: MergeQueueEntry[];
  /** Terminal entries (merged/failed), most-recent-first, capped at 20. */
  history: MergeQueueEntry[];
}

// Mirrors GateStatus in packages/server/src/landing.ts — what a landing row
// is currently blocked on, if anything.
export type GateStatus =
  | 'ready'
  | 'waiting-checks'
  | 'waiting-review'
  | 'conflicts'
  | 'draft'
  | 'queue-position'
  | 'verifying'
  | 'merging'
  | 'blocked'
  | 'none';

// Mirrors LandingGate in packages/server/src/landing.ts.
export interface LandingGate {
  status: GateStatus;
  detail: string;
}

// Mirrors LandingWorktree in packages/server/src/landing.ts.
export interface LandingWorktree {
  path: string;
  syncState: 'synced' | 'behind' | 'dirty-hold';
  headOid: string;
}

// The body of `GET /api/landing` — mirrors LandingRow in
// packages/server/src/landing.ts.
export interface LandingRow {
  id: string;
  kind: 'pr' | 'run-pr' | 'queue-local';
  title: string;
  taskId?: string;
  runId?: string;
  pr?: RepoPr;
  queue?: { position: number; entry: MergeQueueEntry };
  gate: LandingGate;
  worktree?: LandingWorktree;
  /** How many of the task's requirements the run's diff was judged to
   * implement, when a checklist exists for it. `weak` lists the ones below
   * 0.5 — worth a human look. Annotation only; never gates a merge. */
  checklist?: { passed: number; total: number; weak: string[] };
}

/** What a credential may do, lowest first; each tier includes the ones
 *  before it. Mirrors packages/server/src/tiers.ts. */
export type AuthTier = 'request' | 'decide' | 'operator';

/** One person connected to this daemon — mirrors PresenceEntry in
 * packages/server/src/presence.ts. */
export interface PresenceEntry {
  handle: string;
  ref: string;
  /** How many of their clients are open; two means app plus a tab. */
  connections: number;
  since: string;
  /** Live runs they dispatched. */
  runs: string[];
  /** The task they have open, or null. */
  viewing: string | null;
}

/** Someone holding a credential for this daemon, never the credential —
 *  mirrors IssuedTokenSummary in packages/server/src/identity.ts. */
export interface TeamTokenHolder {
  handle: string;
  tier: AuthTier;
  /** The daemon's own pair, which belongs to whoever runs it. */
  builtIn: boolean;
  issuedAt: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  expired: boolean;
  /** A token for the operator's handle, issued before that was refused; it
   *  authenticates no one. Absent from older daemons. */
  unusable?: boolean;
}

/** A just-issued teammate credential: the only response that carries one. */
export interface IssuedTeamToken {
  handle: string;
  tier: AuthTier;
  token: string;
  expiresAt: string | null;
}

/** One of the operator's paired devices — mirrors PairedDevice in
 *  packages/server/src/devices.ts. Never carries the token. */
export interface PairedDevice {
  id: string;
  name: string;
  tier: AuthTier;
  pairedAt: string;
  lastUsedAt: string | null;
}

/** A one-time pairing code, from POST /api/pair/offer. `origins` are where
 *  this daemon is reachable beyond loopback; empty when it is loopback-only
 *  (reach it over an SSH forward). */
export interface PairingOffer {
  code: string;
  tier: AuthTier;
  expiresAt: string;
  shared: boolean;
  origins: string[];
}

/** GET /api/remote: the iPhone app's link through the hosted relay, and the
 *  phones paired over it. Mirrors RemoteAccessStatus in
 *  packages/server/src/remoteAccess/service.ts. */
export interface RemoteAccessStatus {
  /** False with DISPATCH_REMOTE=off: nothing dials out, pairing refuses. */
  enabled: boolean;
  relay: string;
  link:
    | { kind: 'stopped' }
    | { kind: 'connecting' }
    | { kind: 'connected'; daemonId: string; sessions: number }
    | { kind: 'error'; message: string };
  devices: RemotePhone[];
  /** When the live pairing code expires, or null when none is live. */
  offerExpiresAt: string | null;
}

/** A phone paired through the relay. */
export interface RemotePhone {
  id: string;
  name: string;
  pairedAt: string;
  lastSeenAt: string | null;
}

/** POST /api/remote/pair: the link a QR code carries for the iPhone app. */
export interface PhonePairingOffer {
  url: string;
  expiresAt: string;
}

/** A device's new credential, from POST /api/pair: the only response that
 *  carries one. */
export interface PairedCredential {
  token: string;
  device: PairedDevice;
  handle: string;
  tier: AuthTier;
}

/** Why board sync isn't running — mirrors BoardSyncOffReason in
 *  packages/server/src/api.ts: the board is kept as files, which it can't
 *  share; it is off; it is on in config.yml but didn't start; or it is on
 *  with no place chosen. */
export type BoardSyncOffReason = 'files' | 'off' | 'not-started' | 'no-place';

/** Board sync's state — mirrors SyncStatus in
 *  packages/server/src/team/boardSync/service.ts. `reason` is absent on
 *  daemons older than it. */
export type BoardSyncStatus =
  | { enabled: false; reason?: BoardSyncOffReason }
  | ({
      enabled: true;
      replica: string;
      remote: string;
      branch: string;
      lastSyncAt: string | null;
      lastError: string | null;
      pending: number;
      applied: number;
      problems: { task: string; message: string; at: string }[];
      /** People sharing the branch, and how many the license covers. */
      people: number;
      seats: number;
      /** Why this machine is paused though the remote is fine — it is past
       *  the license's seats — or null while it syncs. */
      paused: string | null;
    } & FederationSyncFields);

/** What a federated daemon adds to the board-sync status (FederationStatus
 *  in packages/server/src/team/federation/service.ts); absent on older ones,
 *  and health and problems only at the decide tier. */
interface FederationSyncFields {
  teamId?: string | null;
  founded?: boolean;
  legacyUntil?: string | null;
  transport?: 'git' | 'relay';
  transportHealth?: TransportHealth;
  federationProblems?: TeamProblem[];
  /** On POST /now: the pass outran the daemon's wait and carries on. */
  running?: boolean;
  /** config.yml names other sync settings than the running ones. */
  restartRequired?: string;
}

/** One federation problem: its subject names its source (halt:, clock:,
 *  team:race:, …) and the message what to do. */
interface TeamProblem {
  subject: string;
  message: string;
  at: string;
}

/** Mirrors TransportHealth in packages/server/src/team/federation/transport.ts. */
interface TransportHealth {
  kind: 'git' | 'relay';
  lastExchangeAt: string | null;
  lastError: string | null;
  unpublished: number;
  sizeBytes: number | null;
  readBytes: number;
  acks: Record<string, string>;
  /** The relay's URL while the team syncs over one. */
  url?: string;
}

/** Mirrors ContentE2eStatus in packages/server/src/team/federation/content.ts:
 *  what `GET /api/team/content-e2e` answers, at the decide tier. */
export interface ContentE2eStatus {
  on: boolean;
  /** The switch's op hash, or null while off. */
  since: string | null;
  /** When the switch was signed (ISO), or null while off. */
  sinceAt: string | null;
  /** The epoch new content goes under, or null while off. */
  current: string | null;
  /** Every epoch, oldest first, and whether this machine holds its key. */
  epochs: { epoch: string; held: boolean }[];
  /** Epochs whose key this machine lacks. */
  missing: string[];
  /** Members and invitees whose build does not speak content-e2e yet. */
  lacking: { replica: string; handle: string }[];
  legacyClosed: boolean;
}

/** Mirrors TeamKeys in packages/server/src/team/federation/teamKeys.ts. */
export interface TeamKeys {
  machine: {
    replica: string;
    handle: string;
    device: string;
    fingerprint: string;
  };
  team: {
    id: string;
    name: string;
    founder: { replica: string; handle: string; fingerprint: string };
  } | null;
  /** Two or more, awaiting trust. */
  foundings: { replica: string; fingerprint: string }[];
  roster: {
    replica: string;
    handle: string;
    device: string;
    build: string;
    role: 'member' | 'admin';
    rank: number | null;
    hosts: string[];
    observer: boolean;
    recovered: boolean;
    fingerprint: string;
    lastSeen: string | null;
    skewMs: number | null;
  }[];
  waiting: {
    replica: string;
    handle: string;
    device: string;
    fingerprint: string;
    invitedBy: string | null;
  }[];
  invites: { handle: string; expires: string; by: string }[];
  legacy: { until: string | null; closed: boolean; olderBuilds: string[] };
  transport: TransportHealth;
  license: {
    seats: number;
    org: string | null;
    sharedBy: string | null;
  } | null;
  pruningBlockers: {
    replica: string;
    handle: string;
    lastAck: string | null;
  }[];
  originWarning: string | null;
  relayDisclosure: string;
  warnings: string[];
  problems: TeamProblem[];
  /** The roster op a pause waits on, for a dismiss (FW-R8/R9); else null. */
  pause: { replica: string; seq: number; hash: string } | null;
}

/** Mirrors TeamStatus in packages/server/src/team/federation/onboarding.ts:
 *  the team in one line, and its problems in plain words with the command
 *  that fixes each. */
export interface TeamStatus {
  state: 'off' | 'none' | 'joining' | 'member';
  line: string;
  team: { id: string; name: string } | null;
  role: 'admin' | 'member' | 'observer' | null;
  seats: { used: number; total: number } | null;
  sync: {
    kind: 'git' | 'relay';
    where: string | null;
    lastSyncAt: string | null;
  } | null;
  teammates: {
    handle: string;
    device: string;
    role: 'admin' | 'member' | 'observer';
    you: boolean;
    /** The optional six-digit check this machine shares with theirs. */
    check: string | null;
  }[];
  /** While joining: the check to compare with whoever invited this machine. */
  check: string | null;
  problems: {
    message: string;
    fix: string | null;
  }[] /** True when the token's tier withheld teammates, checks and problems. */;
  reduced?: true;
}

/** What `team start` sends: the relay is the default, `git` keeps the team
 *  on its git branch, and a relay needs its disclosure `confirmed`. */
export interface StartTeamInput {
  name?: string;
  git?: boolean;
  /** Where the team's board is kept: one of this project's remotes, or a
   *  repository of its own. */
  remote?: string;
  repo?: string;
  relayUrl?: string;
  confirmed?: boolean;
  /** Sent only in the relay registration; never kept. */
  registrationToken?: string;
}

/** A started team: its recovery code (shown once), and where it syncs. A
 *  relay that could not register leaves it on git with a `notice`. */
export interface StartedTeam extends RosterAnswer {
  teamId: string;
  name: string;
  recoveryCode: string;
  fingerprint: string;
  transport: { kind: 'git' | 'relay'; url?: string };
  notice: string | null;
}

/** An invite: one link (and its URL form) that carries everything a joiner
 *  needs; `code` is the older `di1.` form of the same invite. */
export interface TeamInvite extends RosterAnswer {
  code: string;
  expires: string;
  handle: string;
  link?: string;
  url?: string;
}

/** What joining answers: the team, who invited, and the optional check. */
export interface JoinedTeam extends RosterAnswer {
  team: { id: string; name: string | null };
  by?: string;
  check?: string;
}

/** A roster change's answer: a warning when it could not pull first,
 *  `pending` while its sync still runs, `already` when the roster already
 *  showed it. */
interface RosterAnswer {
  ok?: boolean;
  warning?: string;
  pending?: boolean;
  already?: boolean;
}

/** What admitting a waiting machine sends. */
interface AdmitInput {
  fingerprint: string;
  handle?: string;
  role?: 'member' | 'admin';
  hosts?: string[];
}

/** The plan a project runs on: how many people may use it together, and
 *  how many do. Mirrors licenseView in packages/server/src/team/routes.ts. */
export interface LicenseStatus {
  kind: 'free' | 'licensed' | 'expired' | 'invalid';
  seats: number;
  used: number;
  org: string | null;
  expiresAt: string | null;
  /** Why an installed key was not accepted, for `invalid`. */
  reason: string | null;
}

/** Where teammates reach this daemon. `origins` is empty unless it is bound
 *  beyond loopback. */
export interface TeamAddress {
  shared: boolean;
  origins: string[];
}

/** One run's dev-server preview — mirrors PreviewState in
 * packages/server/src/preview.ts. */
export interface RunPreview {
  runId: string;
  status: 'starting' | 'ready' | 'failed' | 'stopped';
  port: number;
  /** Daemon-relative, e.g. `/preview/r-abc123/`. Resolve it against the
   *  daemon's base URL; the dev server's own port is never the address. */
  url: string;
  /** Team-local mode only: a signed, expiring link to this preview on an
   *  origin of its own, for a teammate's browser — see previewGateway.ts. */
  remoteUrl?: string;
  command: string;
  error?: string;
  startedAt: string;
  lastRequestedAt: string;
}

/** Why there is no preview, when there is none. `disabled` and `no-command`
 *  are ordinary states a surface renders as an empty state rather than an
 *  error — most repos that are not web apps answer `no-command`. */
export type RunPreviewReason = 'disabled' | 'no-command' | 'no-worktree';

export interface RunPreviewResult {
  preview: RunPreview | null;
  reason?: RunPreviewReason;
}

/** A finished run's diff judged against its task's requirements — mirrors
 * RunChecklist in packages/server/src/judgments/landingChecklist.ts. */
export interface RunChecklist {
  runId: string;
  taskId: string;
  items: { text: string; probability: number }[];
  passed: number;
  total: number;
  weak: string[];
  /** Probability the diff changes behaviour no requirement asks for. */
  scopeCreep: number;
  createdAt: string;
}

// Mirrors LandedRow in packages/server/src/landing.ts — one entry in the
// landing feed's "recently landed" history.
export interface LandedRow {
  id: string;
  title: string;
  via: 'pr' | 'local';
  prNumber?: number;
  mergeCommit?: string;
  finishedAt: string;
}

// Mirrors LandingGroup in packages/server/src/landing.ts — the four landing
// sections a row's gate buckets into.
export type LandingGroup = 'needs-you' | 'in-queue' | 'waiting-github' | 'open';

// The body of `GET /api/landing` — mirrors LandingSnapshot in
// packages/server/src/landing.ts.
export interface LandingSnapshot {
  rows: LandingRow[];
  landed: LandedRow[];
  generatedAt: string;
}

// Mirrors SyncState in packages/server/src/sync/boardSyncer.ts. No real
// SyncResult a `syncOnce()` produces ever carries `'disabled'` or `'off'` —
// GET /api/sync synthesizes `'disabled'` when no scheduler exists (database
// backend, or no trunk resolvable at boot) and `'off'` when "Commit task
// files to the main branch" (config `autoCommit`) is off.
export type SyncState = 'idle' | 'local-only' | 'blocked' | 'disabled' | 'off';

// Mirrors SyncResult in packages/server/src/sync/boardSyncer.ts — the
// `board.sync` WS event's payload.
export interface SyncResult {
  pushed: number;
  /** How many files materialize() wrote or removed in the working tree. */
  pulled: number;
  state: SyncState;
  detail: string | null;
}

// The body of `GET /api/sync` — mirrors packages/server/src/api.ts's
// SyncStatus. `pendingOutgoing`/`pendingIncoming` are read live on every
// request, not frozen at the last sync attempt.
export interface SyncStatus extends SyncResult {
  pendingOutgoing: number;
  pendingIncoming: number;
  /** When the last sync attempt finished, or `null` before the first one. */
  lastSyncedAt: string | null;
  /** Null when `dispatch merge-task` resolves on the daemon's PATH; otherwise why it doesn't. */
  mergeDriverWarning: string | null;
  /**
   * The receipt log's last export — the database backend's half of "is
   * dispatch keeping git up to date". A project has a board syncer or a
   * receipts exporter, never both, so a UI that only reads the board-sync
   * fields reports a database-backed project as permanently disabled.
   */
  receipts: ReceiptsStatus;
}

/**
 * Mirrors `ReceiptsStatus` in packages/server/src/api.ts.
 *
 * `disabled` means the file backend, where the board syncer commits task
 * files directly and there is no receipt log — not that anything is wrong.
 */
export interface ReceiptsStatus {
  state: 'committed' | 'clean' | 'failed' | 'idle' | 'disabled';
  detail: string | null;
  /** The commit the last export made, when it made one. */
  commit: string | null;
  changed: number;
  removed: number;
  /** Records the export could not read out of the database. */
  problems: number;
  lastExportedAt: string | null;
}

/** Mirrors `ReceiptsResult` in packages/server/src/receipts/exporter.ts. */
export interface ReceiptsResult {
  state: 'committed' | 'clean' | 'failed';
  dir: string;
  commit: string | null;
  changed: number;
  removed: number;
  problems: number;
  detail: string;
}

// Mirrors LinearSyncSummary in packages/server/src/linear/reconcile.ts:
// `created` counts new local tasks, `createdIssues` counts new Linear issues.
// The optional fields are absent from older daemons.
export interface LinearSyncSummary {
  at: string;
  pulled: number;
  pushed: number;
  created: number;
  createdIssues: number;
  conflicts: number;
  errors: string[];
  rateLimited: boolean;
  /** Linear refused a create over the plan's issue limit; later creates were skipped. */
  usageLimited?: boolean;
  /** Named creates still waiting to land after the pass. */
  queued?: number;
  /** Tasks whose create failed this pass. */
  failedTaskIds?: string[];
  /** Tasks whose status moved onto a regenerated workflow state. */
  migrated?: number;
  /** Closed issues archived in Linear. */
  archivedIssues?: number;
}

/** What a usage-limit failure says. Mirrors the server's constant in
 *  packages/server/src/linear/client.ts. */
export const LINEAR_USAGE_LIMIT_MESSAGE =
  'Workspace is at its issue limit — archive closed issues or upgrade';

/** Display data for a linked issue, keyed by issue UUID. `TaskMeta.external` holds the UUID. */
export interface LinearIssueLink {
  identifier: string;
  url: string;
}

/** Why the last sign-in attempt, or the sign-in itself, ended. */
export type LinearSignInProblemCode =
  | 'denied'
  | 'wrong-workspace'
  | 'expired'
  | 'ended'
  | 'failed';

// Mirrors PublicLinearAccount in packages/core/src/linearAccounts.ts: a
// person's Linear sign-in as the API shows it, never with a token.
export interface LinearSignedInAccount {
  userId: string;
  name: string;
  displayName: string;
  email: string;
  guest: boolean;
  admin: boolean;
  /** Linear granted `write`; without it changes still use the connection. */
  canWrite: boolean;
  workspace: { id: string; name: string; urlKey: string };
  signedInAt: string;
}

// Mirrors LinearAccountView in packages/server/src/linear/signIn.ts: the
// "Your Linear account" group's state for this caller. Never a token; only
// the daemon's owner on their app token sees who is signed in.
export interface LinearAccountView {
  /** True only for the owner's own credential, configured and connected. */
  canSignIn: boolean;
  unavailable:
    | 'teammate'
    | 'attached'
    | 'not-configured'
    | 'not-connected'
    | null;
  /** The exact callback URL to register in Linear; not a secret. */
  callbackUrl: string;
  clientIdSource: 'env' | 'config' | 'builtin' | null;
  /** A sign-in is waiting for Linear's redirect (owner only). */
  pending: boolean;
  /** The signed-in person for this project's workspace (owner only),
   *  shown whatever the setup says so a sign-in can always be ended. */
  account: LinearSignedInAccount | null;
  /** Every sign-in stored on this computer, when this project's workspace
   *  cannot be told now (no connection, or Linear could not say); empty
   *  otherwise. Owner only; each can be signed out of by its workspace. */
  stored: LinearSignedInAccount[];
  /** The project connection's Linear user and workspace (owner only). */
  connection: {
    /** The Linear user the project's API key acts as. */
    userId: string;
    userName: string;
    workspace: { id: string; name: string; urlKey: string };
  } | null;
  problem: { code: LinearSignInProblemCode; message: string } | null;
}

// Mirrors LinearStatus in packages/server/src/linear/sync.ts. Carries no API key
// — `keySource` says where the daemon found one, never what it is.
export interface LinearStatus {
  enabled: boolean;
  connected: boolean;
  keySource: 'project' | 'env' | 'global' | null;
  /** The primary linked team. */
  teamId: string | null;
  /** Every linked team, primary first. Absent from older daemons. */
  teamIds?: string[];
  direction: 'both' | 'pull' | 'push';
  intervalSec: number;
  statusMap: Record<string, string>;
  cursor: string | null;
  bootstrappedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  lastSummary: LinearSyncSummary | null;
  syncing: boolean;
  /** Asked for by request id: the summary that sync or import answered
   *  with, null until its pass ends. */
  answered?: LinearSyncSummary | null;
  /** Field conflicts resolved since the link. Absent from older daemons. */
  conflicts?: { total: number; recent: LinearConflict[] };
  /** Set while an import or other long pass is running. */
  progress?: LinearProgress | null;
  /** How changes arrive: a webhook, or polling. */
  webhook?: LinearWebhookStatus;
  /** The usage-limit pause and the counts last measured against the cap. */
  capacity?: LinearCapacityState | null;
  /** Which tasks have a Linear record; null while sync is off. */
  coverage?: LinearCoverageCounts | null;
  /** An export, archive or retry started and not yet finished. */
  running?: { action: LinearBulkAction; startedAt: string } | null;
  lastExport?: LinearBulkOutcome | null;
  lastArchive?: LinearBulkOutcome | null;
}

/** One field both sides changed, and whose edit was kept. */
export interface LinearConflict {
  taskId: string;
  field: string;
  kept: 'local' | 'remote';
  at: string;
}

/** Where a long pass has got to. `total` is null while unknown; an absent
 *  `action` is an import. */
export interface LinearProgress {
  phase: 'containers' | 'issues' | 'applying' | 'creating' | 'archiving';
  done: number;
  total: number | null;
  action?: 'import' | LinearBulkAction;
}

/** A long Linear action run in the background, reported through status. */
export type LinearBulkAction = 'export' | 'archive' | 'retry';

/** Which unlinked tasks an export sends. Mirrors packages/server/src/linear/state.ts. */
export type LinearExportScope = 'open' | 'all' | 'all-archive-finished';

/** How the last export, archive or retry run ended. Mirrors state.ts. */
export interface LinearBulkOutcome {
  action: 'export' | 'archive' | 'retry';
  startedAt: string;
  at: string;
  scope?: LinearExportScope;
  includeCanceled?: boolean;
  candidates: number;
  done: number;
  archivedOnArrival?: number;
  remaining: number;
  halted: 'usage-limit' | 'rate-limit' | null;
  /** Deduplicated, at most 5, a repeat counted: 'usage limit exceeded (x44)'. */
  errors: string[];
}

/** The usage-limit pause, and the counts last measured against the cap. Mirrors state.ts. */
export interface LinearCapacityState {
  limitedAt: string | null;
  /** Ordinary passes create nothing before this. */
  retryAt: string | null;
  message: string | null;
  active: number | null;
  limit: number | null;
  limitSource: 'plan' | 'observed' | null;
  plan: 'free' | 'paid' | 'trial' | 'unknown';
  checkedAt: string | null;
}

/** The coverage counts status carries. Mirrors packages/server/src/linear/coverage.ts. */
export interface LinearCoverageCounts {
  total: number;
  linked: number;
  notLinked: number;
  heldBack: number;
  queued: number;
  /** Creates that failed, the issue limit included. */
  failed: number;
  excluded: number;
}

/** Why an unlinked task has no Linear record, in precedence order. Mirrors coverage.ts. */
export type LinearUnlinkedReason =
  | 'failed'
  | 'at-capacity'
  | 'queued'
  | 'moved-out'
  | 'pull-only'
  | 'held-back'
  | 'pending';

/** One task with no Linear record, and why. Mirrors coverage.ts. */
export interface LinearUnlinkedTask {
  id: string;
  title: string;
  kind: TaskKind;
  status: string;
  finished: boolean;
  archived: boolean;
  reason: LinearUnlinkedReason;
  attempts: number;
  lastError: string | null;
  lastAttemptAt: string | null;
  retryAt: string | null;
}

/** Which tasks have a Linear record, and why each of the rest does not. Mirrors coverage.ts. */
export interface LinearCoverage {
  /** Tasks that may sync: every task but derived ones. */
  total: number;
  linked: number;
  notLinked: number;
  excluded: { derived: number };
  byEntity: {
    issue: number;
    project: number;
    milestone: number;
    initiative: number;
  };
  counts: Record<LinearUnlinkedReason, number>;
  /** Failed first, then by reason, then by title. */
  unlinked: LinearUnlinkedTask[];
}

/** How many tasks each export scope would send. Mirrors coverage.ts. */
export interface LinearExportPreview {
  open: number;
  all: number;
  allArchiveFinished: number;
  /** Finished tasks 'all' sends, which arrive as closed issues. */
  finished: number;
  /** Archived tasks only 'all-archive-finished' sends. */
  archived: number;
  /** Derived tasks, which no scope sends. */
  derived: number;
  /** Tasks 'all' sends that are not plain tasks (projects, milestones,
   *  initiatives), so most take no issue slot. */
  containers: number;
}

/** Issue counts measured against the workspace's plan cap. Mirrors
 *  packages/server/src/linear/client.ts. */
export interface LinearCapacity {
  /** Per linked team: non-archived issues, and how many of those are closed. */
  teams: {
    id: string;
    key: string;
    name: string;
    active: number;
    completed: number;
    canceled: number;
  }[];
  /** Non-archived issues across `activeScope`; null when not measured. */
  active: number | null;
  activeScope: 'workspace' | 'linked-teams';
  limit: number | null;
  limitSource: 'plan' | 'observed' | null;
  plan: 'free' | 'paid' | 'trial' | 'unknown';
  limitHitAt: string | null;
  /** A closed count stopped at its cap, so it is a floor. */
  truncated: boolean;
  checkedAt: string;
}

/** What starting an export, retry or archive answers: begun in the background
 *  (progress and the outcome arrive through status), or nothing to send. */
export interface LinearBulkStart {
  started: boolean;
  candidates: number;
  startedAt?: string;
}

// Mirrors LinearWebhookStatus in packages/server/src/linear/sync.ts.
export interface LinearWebhookStatus {
  state: 'active' | 'polling' | 'error' | 'off';
  url: string | null;
  lastDeliveryAt: string | null;
  error: string | null;
  pollSec: number;
}

export interface LinearTeam {
  id: string;
  key: string;
  name: string;
}

export interface LinearWorkflowState {
  id: string;
  name: string;
  type: string;
}

export interface LinearViewer {
  id: string;
  name: string;
  email: string;
}

// Mirrors ImpactSubject in packages/server/src/impact.ts — what a blast-radius
// query was asked about.
export type ImpactSubject =
  | { kind: 'file'; path: string }
  | { kind: 'run'; runId: string }
  | { kind: 'task'; taskId: string };

// Mirrors SUBJECT_KINDS in packages/server/src/api/impact.ts — the `subject`
// query param GET /api/impact accepts. Checked against the server source in
// server-parity.test.ts.
export const IMPACT_SUBJECT_KINDS = ['file', 'run', 'task'] as const;
export type ImpactSubjectKind = (typeof IMPACT_SUBJECT_KINDS)[number];

// Mirrors BlastEntry in packages/server/src/depmap.ts — one file reachable
// from the subject's seed set, at its closest hop distance.
export interface ImpactEntry {
  path: string;
  hops: number;
}

// Mirrors ReachResult in packages/server/src/depmap.ts — the blast radius
// computed over a subject's seed file set.
export interface ImpactReach {
  entries: ImpactEntry[];
  count: number;
  maxHops: number;
  sources: ('carto' | 'scanner')[];
  degraded: boolean;
  truncated: boolean;
  // Seeds none of `sources` could analyse (e.g. a non-.ts file under a
  // scanner-only result) — a 0 count here means "not analysed", not "no
  // dependents", and callers must render the two differently.
  unanalyzedSeeds: string[];
}

// The body of `GET /api/impact`. `reason` is set only on the 200s a task
// subject can get back with an empty reach that is still a real answer, not
// an error: `no-declared-writes` (nothing declared) or `writes-match-nothing`
// (declared writes matched no tracked file) — see getImpact in
// packages/server/src/api/impact.ts.
export interface ImpactResponse {
  subject: ImpactSubject;
  seeds: string[];
  reach: ImpactReach;
  reason?: string;
}

/** Thrown by `request()` on a non-2xx response. `message` is unchanged from
 *  a plain `Error`; `status` is additive, for telling e.g. 404 from 500. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /**
     * The server's stable `code`, when it sent one — `auth_missing_token`,
     * `auth_invalid_token`, `auth_insufficient_tier`. Key on this rather than
     * the message, which is prose and will be reworded.
     */
    public readonly code?: string,
    /** The messaging routes' `field`: which input was bad (`to[0]`,
     *  `choice`, `about`). */
    public readonly field?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** True for the 403 that means "this token is valid but ranks below decide tier". */
export function isInsufficientTier(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'auth_insufficient_tier';
}

/** Where a request goes and what credential it presents. */
interface ApiTarget {
  baseUrl: string;
  /** The daemon token; omitted only when none is available, which 401s. */
  token?: string;
  /** Stands in for global fetch, such as the phone's relay tunnel. */
  fetch?: typeof fetch;
}

interface ApiClientOptions {
  /** How requests reach the daemon; global fetch when omitted. */
  fetch?: typeof fetch;
}

// The daemon injects its agent token into the HTML it serves, because a
// browser page has no filesystem and so cannot read the daemon file itself.
export function injectedDaemonToken(): string | undefined {
  const value = (globalThis as { __DISPATCH_DAEMON_TOKEN__?: unknown })
    .__DISPATCH_DAEMON_TOKEN__;
  return typeof value === 'string' && value !== '' ? value : undefined;
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Whether a request should declare `content-type: application/json`. Reads are
// excluded on purpose: a content-type on a GET would make it a non-simple
// cross-origin request and cost a preflight for nothing.
function isStateChanging(init: RequestInit | undefined): boolean {
  if (init?.body !== undefined) return true;
  return STATE_CHANGING_METHODS.has((init?.method ?? 'GET').toUpperCase());
}

// send() with the body parsed as JSON. Every typed fetcher below is a thin
// wrapper around this.
async function request<T>(
  target: ApiTarget,
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await send(target, path, init);
  return (await res.json()) as T;
}

// Shared fetch wrapper behind request() and requestBlob(): resolves against
// `target.baseUrl`, presents its token, and throws with the server's
// `{ error }` message (falling back to the status code) on any non-2xx.
// Defaults content-type here (not per call site), so a bare `{ body: ... }`
// still passes the server's Content-Type gate. It goes on every state-changing
// request, body or not, so the gate can be a blanket rule rather than one the
// body-less POSTs (cancelRun, gitPull, clusterInbox, …) have to be exempt from.
// A FormData body is left without one so fetch writes the multipart boundary
// itself. Statuses in `allowed` come back as responses instead of throwing.
async function send(
  target: ApiTarget,
  path: string,
  init?: RequestInit,
  allowed: readonly number[] = []
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (
    !headers.has('content-type') &&
    isStateChanging(init) &&
    !(init?.body instanceof FormData)
  ) {
    headers.set('content-type', 'application/json');
  }
  if (target.token !== undefined) {
    headers.set('authorization', `Bearer ${target.token}`);
  }
  const res = await (target.fetch ?? fetch)(`${target.baseUrl}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok && !allowed.includes(res.status)) {
    throw apiError(res.status, await res.json().catch(() => null));
  }
  return res;
}

// The ApiError for a failed response's `{ error, code, field }` body.
function apiError(status: number, body: unknown): ApiError {
  const b = body as { error?: string; code?: string; field?: string } | null;
  return new ApiError(
    b?.error ?? `request failed: ${status}`,
    status,
    b?.code,
    b?.field
  );
}

// Only a whole-body save's merge conflict carries these reasons; other 409s,
// such as an archived doc's, are a plain error body.
function isDocConflict(body: unknown): body is DocConflict {
  const reason = (body as { reason?: unknown } | null)?.reason;
  return reason === 'merge-conflict' || reason === 'base-changed';
}

// request() for a binary body: same auth and error handling, the response
// as a Blob (an attachment download, a file preview). `init` carries only
// what a read needs, such as an AbortSignal.
async function requestBlob(
  target: ApiTarget,
  path: string,
  init?: RequestInit
): Promise<Blob> {
  return (await send(target, path, init)).blob();
}

// An entry's route; a `#handle` travels as %23 so it is not read as a fragment.
function memoryPath(ref: string): string {
  return `/api/memory/${encodeURIComponent(ref)}`;
}

function jsonBody(value: unknown): RequestInit {
  return {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
  };
}

// A doc's route: ids and team handles as they are, a personal handle keeps its '~'.
function docPath(ref: string): string {
  return `/api/docs/${encodeURIComponent(ref).replace(/^%7E/, '~')}`;
}

// A daemon older than `?fields=id` ignores it and sends whole docs, which
// carry the id under `meta`; read it from either shape.
type ReadyIdReply =
  | ReadyTaskRef
  | (TaskListItem & { readiness?: ReadinessReading });

function toReadyTaskRef(item: ReadyIdReply): ReadyTaskRef {
  if ('id' in item) return item;
  return item.readiness === undefined
    ? { id: item.meta.id }
    : { id: item.meta.id, readiness: item.readiness };
}

// The base path a ReviewTarget's comment routes hang off — /api/runs/:id
// or /api/prs/:number, matching the server's own run- vs PR-keyed split.
// Shared by every fetch/add/resolve/reply call below so a target's routing
// lives in exactly one place.
function reviewTargetPath(reviewTarget: ReviewTarget): string {
  return reviewTarget.kind === 'run'
    ? `/api/runs/${encodeURIComponent(reviewTarget.runId)}`
    : `/api/prs/${reviewTarget.number}`;
}

// `?k=v&…` from the defined values in insertion order, booleans as 1/0;
// '' when none is defined.
function queryString(
  params: Record<string, string | number | boolean | undefined>
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    search.set(
      key,
      typeof value === 'boolean' ? (value ? '1' : '0') : String(value)
    );
  }
  return search.size > 0 ? `?${search.toString()}` : '';
}

// Pure helper (no fetch involved) so the query-string shape is unit
// testable without a network layer: `?` + params when any filter is set, ''
// otherwise, in the same status/kind/parent order the server accepts.
// The `path` (+ optional `runId`) query every /api/files route takes. One
// builder so a scope is never half-applied — a tree request that forgot the
// run would silently browse the main checkout instead.
function workspaceQuery(path: string, scope: WorkspaceScope): string {
  const params = new URLSearchParams({ path });
  if (scope.runId != null) params.set('runId', scope.runId);
  return params.toString();
}

// `metaOnly` appends `fields=meta`, the body-less projection.
export function taskQueryString(
  filter: TaskFilter = {},
  metaOnly = false
): string {
  const params = new URLSearchParams();
  if (filter.status !== undefined) params.set('status', filter.status);
  if (filter.kind !== undefined) params.set('kind', filter.kind);
  if (filter.parent !== undefined) params.set('parent', filter.parent);
  if (filter.archived === true) params.set('archived', '1');
  if (metaOnly) params.set('fields', 'meta');
  return params.size > 0 ? `?${params.toString()}` : '';
}

/**
 * Whether a run's `prUrl` is one `submitReview({ postToGitHub: true })` can
 * actually reach. The server resolves the PR by parsing the url and 400s
 * anything it cannot, so a UI keyed on "has a prUrl" alone would offer a
 * choice that always fails. Kept in step with `parsePrUrl` in
 * packages/server/src/orchestrator/pr.ts.
 */
export function canPostReviewToPr(prUrl: string | undefined): boolean {
  if (prUrl === undefined) return false;
  return /github\.com\/[^/]+\/[^/]+\/pull\/\d+/.test(prUrl);
}

/**
 * Trades a pairing code for this device's own token on the daemon at
 * `baseUrl`. Needs no credential — the code is the credential — so it sits
 * outside createApiClient. Rejects with an ApiError whose `code` is
 * `pair_code_invalid` or `pair_code_expired` for a bad code.
 */
export async function redeemPairingCode(
  baseUrl: string,
  code: string,
  name: string
): Promise<PairedCredential> {
  return (
    await send({ baseUrl }, '/api/pair', {
      method: 'POST',
      ...jsonBody({ code, name }),
    })
  ).json() as Promise<PairedCredential>;
}

/** The `dispatch://pair?url=<daemon>&code=<code>` link `dispatch pair`
 *  prints, as its parts; null for anything else. */
export function parsePairingLink(
  link: string
): { baseUrl: string; code: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(link.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'dispatch:' || parsed.hostname !== 'pair')
    return null;
  const baseUrl = parsed.searchParams.get('url');
  const code = parsed.searchParams.get('code');
  if (baseUrl === null || code === null || code === '') return null;
  return { baseUrl, code };
}

/** Formats the link `parsePairingLink` reads. */
export function formatPairingLink(baseUrl: string, code: string): string {
  return `dispatch://pair?url=${encodeURIComponent(baseUrl)}&code=${encodeURIComponent(code)}`;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/**
 * Why a remote daemon URL is not safe to send a token to, or null when it
 * is. A token (and every task, diff and transcript after it) must not cross
 * a network in the clear, so anything off this machine has to be https.
 * Plain http is allowed to loopback only — that is where an SSH forward
 * (`dispatch remote forward`) lands, and SSH is the encryption.
 */
export function remoteUrlProblem(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return 'not a URL: expected something like https://devbox.example.com:4771';
  }
  if (url.protocol === 'https:') return null;
  if (url.protocol === 'http:') {
    return LOOPBACK_HOSTS.has(url.hostname)
      ? null
      : `${url.host} is not this machine, so the connection must be https (run the daemon with --tls-cert/--tls-key, or reach it over an SSH forward on 127.0.0.1)`;
  }
  return `unsupported scheme ${url.protocol}: use https://`;
}

/** The URL with only its origin kept — what a daemon base URL should be. */
export function normalizeDaemonUrl(raw: string): string {
  return new URL(raw.trim()).origin;
}

// Pure helper (no DOM involved): swaps an http(s) origin for its ws(s)
// equivalent and appends `/ws`.
export function httpToWs(origin: string): string {
  return `${origin.replace(/^http/, 'ws')}/ws`;
}

// Resolves the WS URL for a given baseUrl, falling back to the current
// page's own origin when baseUrl is empty — the same-origin default case
// (dispatchd serving its own static UI). The token rides in the query string
// because the browser WebSocket API cannot set an Authorization header; the
// daemon accepts it there for `/ws` and nowhere else.
export function wsUrl(baseUrl: string, token?: string): string {
  const url = httpToWs(baseUrl !== '' ? baseUrl : window.location.origin);
  return token === undefined
    ? url
    : `${url}?token=${encodeURIComponent(token)}`;
}

// The subset of the DOM `WebSocket` interface `connectEvents` needs, so
// tests can pass a plain fake object instead of a real socket (there is no
// real WS server to connect to in a unit test).
export interface SocketLike {
  addEventListener(
    type: 'message',
    listener: (event: { data: unknown }) => void
  ): void;
  addEventListener(type: 'close' | 'error', listener: () => void): void;
  close(): void;
}

/** Where an event stream stands. `connecting` is the first attempt; `open`
 *  means the daemon has answered on the current socket; `reconnecting` means
 *  the socket dropped (or never answered) and another attempt is scheduled. */
export type EventStreamState = 'connecting' | 'open' | 'reconnecting';

export interface EventStreamStatus {
  state: EventStreamState;
  /** Attempts that have failed in a row since the stream was last open. */
  failures: number;
  /** When the next attempt runs (epoch ms), while `reconnecting`. */
  retryAt: number | null;
}

export interface ConnectEventsOptions {
  // Defaults to `(url) => new WebSocket(url)`. Overridden in tests to inject
  // a fake socket instead of opening a real network connection.
  createSocket?: (url: string) => SocketLike;
  // The first retry's delay; each further failure doubles it up to
  // `maxReconnectDelayMs`. Defaults to 500ms. Overridden in tests so
  // reconnect assertions don't have to wait.
  reconnectDelayMs?: number;
  // The longest wait between attempts. Defaults to 15s: long enough that a
  // laptop whose remote daemon is gone is not hammering it, short enough
  // that the app notices it came back without a manual retry.
  maxReconnectDelayMs?: number;
  // Jitter source, [0, 1). Defaults to Math.random; injectable for tests.
  random?: () => number;
  // Called for every parsed ServerEvent, where `onChange` hears only
  // `task.changed`; a malformed frame never reaches it (see JSON.parse below).
  onEvent?: (event: ServerEvent) => void;
  // Hears every change in the stream's state, for a connection indicator.
  onStatus?: (status: EventStreamStatus) => void;
  // Daemon token for the upgrade, since the guard covers `/ws` too. Defaults
  // to whatever the daemon injected into the page it served.
  token?: string;
}

/** How long to wait before retry number `failures` (1-based): doubling from
 *  `base` up to `max`, then spread over the upper half of that window so a
 *  fleet of clients that lost the same daemon does not return in lockstep. */
export function reconnectDelay(
  failures: number,
  base: number,
  max: number,
  random: () => number = Math.random
): number {
  const ceiling = Math.min(max, base * 2 ** Math.max(failures - 1, 0));
  return Math.round(ceiling / 2 + (random() * ceiling) / 2);
}

// Opens a WS connection to dispatchd and calls `onChange` for every
// `task.changed` event. Reconnects on close/error with exponential backoff
// and jitter — the protocol is "go refetch," not a diff, so a connection
// dropping briefly just means the UI is briefly less live, never wrong. The
// backoff resets once a socket proves open by delivering a frame (the daemon
// always sends `hello` first), and a browser coming back `online` retries at
// once. Returns a disposer that stops reconnecting and closes the socket.
export function connectEvents(
  baseUrl: string,
  onChange: () => void,
  options: ConnectEventsOptions = {}
): () => void {
  const createSocket = options.createSocket ?? ((url) => new WebSocket(url));
  const baseDelay = options.reconnectDelayMs ?? 500;
  const maxDelay = options.maxReconnectDelayMs ?? 15_000;
  const random = options.random ?? Math.random;
  const token = options.token ?? injectedDaemonToken();

  let closed = false;
  let socket: SocketLike | null = null;
  let failures = 0;
  let isOpen = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // A failed browser WebSocket fires 'error' then 'close' on the same
  // socket, and both listeners below call scheduleReconnect — without this
  // guard that queues two reconnect timers per failure, each of which can
  // fail the same way and double again next generation. `scheduled` caps it
  // at one pending reconnect per socket generation; connect() resets it for
  // the next one.
  let scheduled = false;

  function report(state: EventStreamState, retryAt: number | null = null) {
    options.onStatus?.({ state, failures, retryAt });
  }

  function scheduleReconnect() {
    if (closed || scheduled) return;
    scheduled = true;
    isOpen = false;
    failures += 1;
    const delay = reconnectDelay(failures, baseDelay, maxDelay, random);
    report('reconnecting', Date.now() + delay);
    timer = setTimeout(connect, delay);
  }

  function connect() {
    if (closed) return;
    scheduled = false;
    timer = null;
    const current: SocketLike = createSocket(wsUrl(baseUrl, token));
    socket = current;
    current.addEventListener('message', (event) => {
      if (socket === current && !isOpen) {
        isOpen = true;
        failures = 0;
        report('open');
      }
      // A malformed frame (bad JSON, or JSON that isn't a ServerEvent) should
      // never take down the UI's reconnect loop — ignore it and wait for the
      // next message rather than letting JSON.parse throw out of this
      // handler.
      let data: ServerEvent;
      try {
        data = JSON.parse(event.data as string) as ServerEvent;
      } catch {
        return;
      }
      if (data.type === 'task.changed') onChange();
      options.onEvent?.(data);
    });
    // Only the live socket's failure counts: a replaced one (after an
    // `online` retry) finishing its teardown late must not queue another.
    const failed = () => {
      if (socket === current) scheduleReconnect();
    };
    current.addEventListener('close', failed);
    current.addEventListener('error', failed);
  }

  // The network came back: waiting out a 15s backoff would only make the
  // app look broken for longer than it is.
  const onOnline = () => {
    if (closed || timer === null) return;
    clearTimeout(timer);
    connect();
  };
  // React Native has a `window` without event listeners, so the check is for
  // the method, not the object. There the backoff alone brings it back.
  const win =
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function'
      ? window
      : null;
  win?.addEventListener('online', onOnline);

  report('connecting');
  connect();
  return () => {
    closed = true;
    if (timer !== null) clearTimeout(timer);
    win?.removeEventListener('online', onOnline);
    socket?.close();
  };
}

/**
 * A shell session the daemon holds open — see packages/server/src/terminals.ts.
 *
 * `total` and `trimmed` bound the byte cursor a reader holds: everything
 * between them is still in scrollback, anything below `trimmed` has aged out.
 */
export interface TerminalInfo {
  id: string;
  title: string;
  cwd: string;
  command: string[];
  cols: number;
  rows: number;
  startedAt: string;
  exitedAt: string | null;
  exitCode: number | null;
  /** `orphaned` is a session this daemon inherited from a previous process:
   * its output is readable, but nothing is listening on its stdin. */
  state: 'running' | 'exited' | 'orphaned';
  pty: boolean;
  total: number;
  trimmed: number;
  runId: string | null;
}

export interface TerminalOutput {
  id: string;
  /** Where this read actually began, clamped forward past `trimmed`. */
  since: number;
  total: number;
  trimmed: number;
  /** Base64 — output is bytes, not text, and a chunk can split a code point. */
  data: string;
  state: TerminalInfo['state'];
  exitCode: number | null;
  /** The cursor to pass to the next read. */
  next: number;
  /** True when the read hit its size cap and more is already waiting. */
  more: boolean;
}

export interface CreateTerminalInput {
  /** A run, to open on its worktree. Takes precedence over `cwd`. */
  runId?: string;
  /** A path inside the project or one of its worktrees; defaults to the root. */
  cwd?: string;
  /** Defaults to the user's login shell. */
  command?: string[];
  title?: string;
  cols?: number;
  rows?: number;
}

/** One entry in a directory listing. `path` is relative to the scope's base. */
export interface WorkspaceEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size: number;
  modifiedAt: string | null;
}

export interface WorkspaceTree {
  path: string;
  runId: string | null;
  entries: WorkspaceEntry[];
}

/**
 * A file the editor opened.
 *
 * `kind` is why there may be no text: `binary` and `too-large` are facts about
 * the file that the UI renders, not errors — both arrive with a 200.
 */
export interface WorkspaceFile {
  path: string;
  runId: string | null;
  size: number;
  modifiedAt: string;
  mime: string;
  /** How the preview pane should render it, when it cannot be edited as text. */
  preview: 'image' | 'pdf' | 'video' | 'audio' | 'none';
  kind: 'text' | 'binary' | 'too-large';
  text: string | null;
}

export interface WorkspaceSearchHit {
  path: string;
  score: number;
  /** Indices in `path` that matched, for highlighting. */
  positions: number[];
}

export interface WorkspaceSearchResult {
  runId: string | null;
  query: string;
  /** How many files were considered, so a UI can say "12 of 4,300". */
  total: number;
  results: WorkspaceSearchHit[];
}

/** Which checkout a file request is against: a run's worktree, or the repo. */
export interface WorkspaceScope {
  runId?: string | null;
}

/** A Chromium the daemon is driving — see packages/server/src/browser. */
export interface BrowserInfo {
  id: string;
  url: string;
  headless: boolean;
  startedAt: string;
  /** True while Design Mode is armed and waiting for a click. */
  picking: boolean;
}

/** What Design Mode captured: enough to tell an agent which thing is meant. */
export interface PickedElement {
  selector: string;
  tagName: string;
  id: string | null;
  className: string | null;
  text: string;
  outerHTML: string;
  /** True when the markup was cut at the capture limit. */
  outerHTMLTruncated: boolean;
  styles: Record<string, string>;
  rect: { x: number; y: number; width: number; height: number };
  devicePixelRatio: number;
  url: string;
}

export type PickOutcome =
  | { state: 'picked'; element: PickedElement; screenshot: string }
  | { state: 'cancelled' }
  | { state: 'waiting' };

// Bound client shape returned by `createApiClient` — every method already
// carries `baseUrl`, so callers never repeat it.
export interface ApiClient {
  baseUrl: string;
  fetchHealth(): Promise<HealthPayload>;
  fetchConfig(): Promise<DispatchConfig>;
  /** The board syncer's last attempt plus live pending counts — the sync chip's data source. */
  fetchSyncStatus(): Promise<SyncStatus>;
  fetchTasks(filter?: TaskFilter): Promise<TaskDoc[]>;
  /** `fetchTasks` without bodies (`fields=meta`) — for list views, which
   * fetch one task's body through `fetchTask` only when they show it. */
  fetchTaskList(filter?: TaskFilter): Promise<TaskListItem[]>;
  /** Each doc carries `readiness` when the daemon has a judgment client. */
  fetchReadyTasks(): Promise<(TaskDoc & { readiness?: ReadinessReading })[]>;
  /** `fetchReadyTasks` without bodies (`fields=meta`). */
  fetchReadyTaskList(): Promise<
    (TaskListItem & { readiness?: ReadinessReading })[]
  >;
  /** The ready queue as ids and readings only (`fields=id`), for a client
   * that already holds the task list. Judges stale tasks like the others. */
  fetchReadyTaskIds(): Promise<ReadyTaskRef[]>;
  /** The cached readiness readings by task id, for the board — no judging
   * happens here; the ready-queue fetches are what refresh stale ones. */
  fetchReadiness(): Promise<Record<string, ReadinessReading>>;
  fetchTask(id: string): Promise<TaskDoc>;
  /** File a task under a container with `parent`. A legacy `milestone` still
   * works — the daemon resolves the project/milestone it names to `parent`
   * (400 when none matches) — but is never stored. */
  createTask(input: CreateInput): Promise<TaskDoc>;
  updateTask(id: string, patch: UpdatePatch): Promise<TaskDoc>;
  amendTask(id: string, input: AmendTaskInput): Promise<TaskDoc>;
  /** Multipart upload of `files` against the task; resolves with the doc
   * carrying the grown `attachments` list. */
  uploadTaskAttachments(id: string, files: File[]): Promise<TaskDoc>;
  removeTaskAttachment(id: string, name: string): Promise<TaskDoc>;
  /** The attachment's bytes — 404 when this daemon's machine lacks the blob. */
  fetchTaskAttachment(id: string, name: string): Promise<Blob>;
  /** Whether this daemon's machine has the blob (a HEAD), so Tauri can ask
   * before handing the path to the OS. */
  hasTaskAttachment(id: string, name: string): Promise<boolean>;
  /** The people registry (team roster + config `people`) and who "me" is. */
  fetchPeople(): Promise<PeopleSnapshot>;
  /** The label registry: each label's color and external link. */
  fetchLabels(): Promise<LabelsSnapshot>;
  /** Sets one label's color (`null` clears it); answers the new registry. */
  setLabelColor(name: string, color: string | null): Promise<LabelsSnapshot>;
  /** A task's comment thread, oldest first. */
  fetchTaskComments(id: string): Promise<TaskComment[]>;
  addTaskComment(id: string, input: NewCommentInput): Promise<TaskComment>;
  /** Author only (403 otherwise). */
  updateTaskComment(
    id: string,
    commentId: string,
    patch: { body: string }
  ): Promise<TaskComment>;
  /** Author only; removes its replies too, and 409s while others replied. */
  deleteTaskComment(
    id: string,
    commentId: string
  ): Promise<{ removed: string[] }>;
  /** Turns a sentence into filter clauses the Tasks page applies as chips. */
  aiFilterTasks(sentence: string): Promise<AiTaskFilterResult>;
  // Starts a background planner turn and returns immediately with a `running`
  // `DraftRecord`; watch it settle via `fetchDrafts` or `draft.changed`.
  // `parent` is the container the saved task goes under.
  draftTask(
    prompt: string,
    options?: { parent?: string | null }
  ): Promise<DraftRecord>;
  // Every draft currently held in memory (running, ready, or failed — until
  // dismissed), newest first.
  fetchDrafts(): Promise<DraftRecord[]>;
  fetchDraft(id: string): Promise<DraftRecord>;
  // Dismisses a reviewed draft (saved or discarded) so it stops showing up in
  // `fetchDrafts`. 404s an unknown id.
  dismissDraft(id: string): Promise<void>;
  // Mirrors sendPlanMessage's shape for a draft's follow-up message.
  sendDraftMessage(draftId: string, text: string): Promise<DraftRecord>;
  // Orchestrator run endpoints (Phase 4 Slice O1/O2 API, Slice O3 client) —
  // see packages/server/src/api.ts for the exact request/response shapes
  // these mirror. `executor` defaults to 'claude' server-side when omitted;
  // 'fake' stays reachable for the dev-only manual-smoke toggle the desktop
  // UI gates behind a localStorage flag (see apps/desktop/src/lib/devTools.ts).
  // `fresh` forces a brand-new run: without it the server resumes the task's
  // most recent run when that run failed with its worktree still intact, so a
  // re-dispatch cannot silently abandon work an agent had nearly finished.
  createRun(
    taskId: string,
    opts?: {
      executor?: string;
      model?: string;
      effort?: EffortLevel;
      fresh?: boolean;
    }
  ): Promise<RunMeta>;
  fetchRuns(): Promise<RunMeta[]>;
  /** Jev (TypeSafe judgments): key, model and last failure; `probe` also times one call. */
  judgmentStatus(probe?: boolean): Promise<JudgmentStatus>;
  // The executors this daemon registered (`GET /api/executors`) and which
  // one a dispatch that names none runs on.
  fetchExecutors(): Promise<ExecutorsResponse>;
  fetchSetup(): Promise<SetupReport>;
  saveAgentKey(provider: string, apiKey: string | null): Promise<SetupReport>;
  /** The subscription accounts usage-limit failover moves runs between. */
  fetchAccounts(): Promise<AccountsReport>;
  saveAccount(
    executor: string,
    label: string,
    token: string
  ): Promise<AccountsReport>;
  removeAccount(executor: string, label: string): Promise<AccountsReport>;
  setAccountFailover(
    executor: string,
    enabled: boolean
  ): Promise<AccountsReport>;
  refreshSetup(): Promise<{ added: string[] }>;
  // Every in-memory conversation agent (planner chats, enrich agents, task
  // drafts, overseer chats), newest activity first — the non-run half of the
  // All agents page; merge with `fetchRuns` for the full picture. Refetch on
  // `plan.changed`, `draft.changed` and `overseer.changed`.
  fetchAgentSessions(): Promise<AgentSessionMeta[]>;
  fetchRun(id: string): Promise<RunDetailView>;
  cancelRun(runId: string): Promise<void>;
  /**
   * Asks a live run to stop gracefully: the agent finishes its current
   * operation, then ends, so its work is committed and reviewable. Unlike
   * `cancelRun` the run is still live when this resolves — the returned meta
   * carries `stopRequestedAt`, and the run reaches its terminal state later.
   */
  stopRun(runId: string): Promise<RunMeta>;
  // Agent-death recovery: starts a new run in a terminal run's same worktree
  // that reattaches its agent session, so the conversation it was in the
  // middle of carries over, with its survey (if any) rendered into the
  // continuation prompt. A run that never started a session gets a fresh
  // agent instead, and the run's Activity/transcript say so.
  resumeRun(runId: string): Promise<RunMeta>;
  fetchRunDiff(runId: string): Promise<DiffResult>;
  /** What the daemon is holding for this run, without starting anything —
   *  safe to poll while a preview is coming up. */
  /** Who is connected right now, and what each is running. */
  fetchPresence(): Promise<PresenceEntry[]>;
  /** Tells everyone which task this client has open, or null for none. */
  setPresenceFocus(taskId: string | null): Promise<void>;
  /** Decide-tier: who holds a credential. */
  fetchTeamTokens(): Promise<TeamTokenHolder[]>;
  /** Decide-tier, capped at the caller's own tier. `expiresInDays: null` is
   *  never; absent is the daemon's default. */
  issueTeamToken(input: {
    email?: string;
    handle?: string;
    displayName?: string;
    tier?: AuthTier;
    expiresInDays?: number | null;
  }): Promise<IssuedTeamToken>;
  /** Decide-tier: revokes whatever token the handle holds. */
  revokeTeamToken(handle: string): Promise<void>;
  /** Decide-tier: where teammates reach this daemon. */
  fetchTeamAddress(): Promise<TeamAddress>;
  /** The operator only: a one-time code another of their devices trades
   *  for its own token. `tier` defaults to operator and is capped at the
   *  caller's own. */
  offerPairing(input?: { tier?: AuthTier }): Promise<PairingOffer>;
  /** The operator only: every paired device, without tokens. */
  fetchDevices(): Promise<PairedDevice[]>;
  /** The operator only: unpairs a device; its token stops at once. */
  revokeDevice(id: string): Promise<void>;
  /** The operator only: the iPhone app's relay link and paired phones. */
  fetchRemoteAccess(): Promise<RemoteAccessStatus>;
  /** The operator only: a 10-minute pairing link for the iPhone app's QR
   *  scanner. A new one replaces any live one. */
  offerPhonePairing(): Promise<PhonePairingOffer>;
  /** The operator only: unpairs a phone; its relay sessions stop at once. */
  unpairPhone(id: string): Promise<void>;
  /** Board sync between replicas' databases (boardSync/ on the server);
   *  `{ enabled: false }` when it is off. Not `fetchSyncStatus`, which is the
   *  file backend's board syncer. */
  fetchBoardSyncStatus(): Promise<BoardSyncStatus>;
  /** Runs a board sync pass and answers with the state after it. */
  syncBoardNow(): Promise<BoardSyncStatus>;
  /** The plan this project runs on, and how many seats are in use. */
  fetchLicense(): Promise<LicenseStatus>;
  /** Whether app.dispatch.foo may reach this machine's projects (409 when
   *  no Dispatch hub runs here). */
  getWebAccess(): Promise<{ enabled: boolean }>;
  /** Turns web access on or off for this whole machine (operator only). */
  setWebAccess(enabled: boolean): Promise<{ enabled: boolean }>;
  /** Installs a license key. Rejects with the reason when it does not
   *  verify; the key already installed stays. */
  installLicense(key: string): Promise<LicenseStatus>;
  /** Decide-tier: this machine, the signed team, its roster and problems. */
  getTeamKeys(): Promise<TeamKeys>;
  /** The team in one line; plain-worded problems and teammates only at the
   *  decide tier (below it the answer is `reduced`). */
  getTeamStatus(): Promise<TeamStatus>;
  /** Operator-tier: founds the team and moves it to the relay (by default)
   *  in one step. Rejects with `confirm_required` until the relay's
   *  disclosure is confirmed. */
  startTeam(input?: StartTeamInput): Promise<StartedTeam>;
  /** Operator-tier: lets go of an invite this machine waits on. */
  leaveTeam(): Promise<RosterAnswer>;
  /** Operator-tier from here on: each signs a roster op with this machine. */
  foundTeam(
    name?: string
  ): Promise<
    { teamId: string; recoveryCode: string; fingerprint: string } & RosterAnswer
  >;
  trustFounder(fingerprint: string): Promise<RosterAnswer>;
  /** An invite link for a handle, or an email (team.yml's handle for it). */
  inviteToTeam(handleOrEmail: string): Promise<TeamInvite>;
  /** Joins with a team link (or an older invite code). */
  /** `confirmRepo` accepts an invite whose board repo is local or private,
   *  after the daemon answered `confirm_repo` for it. */
  joinTeam(code: string, opts?: { confirmRepo?: boolean }): Promise<JoinedTeam>;
  recoverTeam(code: string): Promise<RosterAnswer>;
  newRecoveryCode(): Promise<{ recoveryCode: string } & RosterAnswer>;
  shareTeamLicense(): Promise<RosterAnswer>;
  admitReplica(replica: string, input: AdmitInput): Promise<RosterAnswer>;
  revokeReplica(replica: string, reason?: string): Promise<RosterAnswer>;
  setReplicaRole(
    replica: string,
    role: 'member' | 'admin'
  ): Promise<RosterAnswer>;
  setReplicaHosts(replica: string, hosts: string[]): Promise<RosterAnswer>;
  closeLegacy(): Promise<RosterAnswer>;
  /** Switches the team between git and a relay; a relay needs
   *  `confirmed: true` once its disclosure was shown (F-D31). The
   *  switch registers the team at the relay first. */
  switchTransport(body: {
    kind: 'git' | 'relay';
    url?: string;
    confirmed?: boolean;
    /** Sent only in the relay registration the switch makes; never kept. */
    registrationToken?: string;
  }): Promise<RosterAnswer>;
  /** Whether team content is e2e, which keys this machine holds, and which
   *  machines lack the cap. */
  getContentE2e(): Promise<ContentE2eStatus>;
  /** An admin turns on e2e team content, for good; refused (409) while a
   *  machine lacks the cap or the legacy window is open. */
  enableContentE2e(): Promise<ContentE2eStatus & RosterAnswer>;
  /** FW-R8: takes an op no build reads out of every fold. */
  dismissRosterOp(
    replica: string,
    seq: number,
    hash: string
  ): Promise<RosterAnswer>;
  abandonInvite(): Promise<RosterAnswer>;
  /** Decide-tier: acknowledges a race, cut, merge or route note. */
  ackProblem(subject: string): Promise<void>;
  /** What restarting the daemon would cut short (`busy`), how many runs it
   *  would only pause because they wait on a human (`parked`), and how many
   *  items wait on a human. Request tier, so an attached window can read it. */
  fetchLiveWork(): Promise<{ busy: string[]; parked: number; waiting: number }>;
  /** Who this client's credential speaks for. */
  fetchWhoami(): Promise<{
    handle: string;
    ref: string;
    tier: AuthTier;
  }>;
  fetchRunPreview(runId: string): Promise<RunPreviewResult>;
  /** Starts this run's dev server if it has none. Decide-tier: it runs a
   *  command out of the run's own worktree. Resolves with `preview: null` and
   *  a reason when the repo has no dev script or previews are switched off —
   *  an ordinary empty state, not an error. */
  startRunPreview(runId: string): Promise<RunPreviewResult>;
  stopRunPreview(runId: string): Promise<void>;
  /** The run's requirement checklist; 404s until the finish hook wrote one. */
  fetchRunChecklist(runId: string): Promise<RunChecklist>;
  /** The full input of a call the run is parked on, which its tool-approval
   *  gate may carry only a preview of. Decide-tier; 404s once it is settled. */
  fetchRunApproval(
    runId: string,
    requestId: string
  ): Promise<{ tool: string; input: unknown }>;
  reviewRun(
    runId: string,
    action: 'merge' | 'discard' | 'pr'
  ): Promise<RunMeta>;
  /** The retry for a run merged locally that never reached origin: replays
   *  its squash onto origin's tip. Returns the run with its new merge commit. */
  publishRun(runId: string): Promise<RunMeta>;
  // Every `dispatch/*` ref that exists in git right now, joined with whatever
  // run claims it. Discarding a run is `reviewRun(id, 'discard')`.
  fetchBranches(): Promise<BranchEntry[]>;
  // GitHub PR review surface (items 3+4): read a run's PR status + conversation,
  // submit a review verdict (approve/request-changes/comment), or add a
  // PR-level comment — each POST returns the refreshed PrDetail. All 409 a run
  // with no open PR.
  fetchPrDetail(runId: string): Promise<PrDetail>;
  reviewPr(
    runId: string,
    event: PrReviewEvent,
    body?: string
  ): Promise<PrDetail>;
  commentPr(runId: string, body: string): Promise<PrDetail>;
  // Item B: every open PR in the repo (`GET /api/prs`), for the PRs page's
  // "Other open PRs" section. 409s the same way every other PR route does
  // when this project lacks the `pr` capability.
  fetchRepoPrs(): Promise<RepoPr[]>;
  // Item B's in-app review for those "Other open PRs" — the same status/
  // conversation/review/comment surface as fetchPrDetail/reviewPr/commentPr
  // above, but keyed by PR number (server resolves it to a url via
  // listRepoPrs()) instead of a run id, since these rows have no run at all.
  // 404s a number that isn't among the repo's currently-open PRs; 409s the
  // same way every other PR route does when this project lacks the `pr`
  // capability.
  fetchRepoPrDetail(number: number): Promise<PrDetail>;
  /** The PR's diff in the same shape `fetchRunDiff` returns. */
  fetchRepoPrDiff(number: number): Promise<DiffResult>;
  reviewRepoPr(
    number: number,
    event: PrReviewEvent,
    body?: string
  ): Promise<PrDetail>;
  commentRepoPr(number: number, body: string): Promise<PrDetail>;
  /**
   * Hands a repo PR to a review agent, which checks the PR's head out and
   * runs in it — executing that code on this machine. A fork PR 409s (the
   * message names the head owner) until `confirmFork` says the user agreed.
   * Resolves with the review run it started, so a caller can confirm it.
   */
  startPrAgentReview(
    number: number,
    input?: { confirmFork?: boolean }
  ): Promise<RunMeta>;
  /**
   * What agent reviews of this PR found. A located finding is also a line
   * comment on the diff; an unlocated one ("this approach is wrong") has
   * nowhere to anchor, so this is the only surface it reaches.
   */
  fetchPrFindings(number: number): Promise<Finding[]>;
  // The notes/triage hub.
  // The brain-dump inbox. `addInbox` splits its text server-side into one item per line, so
  // the splitting rule has exactly one implementation. `convertInbox` reports per-item results
  // rather than throwing on a partial failure.
  /** The allocation run log, newest first, without items. */
  fetchAllocationRuns(): Promise<AllocationRunSummary[]>;
  /** Applied runs recorded since `since` (ISO), whole: My week's "New to you". */
  fetchAppliedAllocationRuns(since: string): Promise<AllocationRun[]>;
  fetchAllocationRun(id: string): Promise<AllocationRun>;
  /** Records a dry run or an applied run the client carried out. */
  recordAllocationRun(input: AllocationRunInput): Promise<AllocationRun>;
  /** The daily digests the daemon sent or logged, newest first. */
  fetchPlanningDigests(): Promise<PlanningDigestRecord[]>;
  /** Who changed which planning setting, newest first. */
  fetchPlanningAudit(): Promise<PlanningAuditEntry[]>;
  fetchInbox(): Promise<InboxItem[]>;
  addInbox(input: {
    text: string;
    kind?: InboxKind;
    createdByRunId?: string;
  }): Promise<InboxItem[]>;
  dismissInbox(ids: string[]): Promise<{ dismissed: number }>;
  convertInbox(ids: string[]): Promise<InboxConvertResponse>;
  /** Starts an AI draft that fleshes out a task that already exists, preserving what is there. */
  enrichTask(id: string): Promise<{ planId: string }>;

  /** One side of a file in a run's worktree. `sha` is the precondition for applyRunEdit. */
  fetchRunFile(
    runId: string,
    path: string,
    side: 'old' | 'new'
  ): Promise<{ contents: string; sha: string }>;
  /** Writes a reviewer's edit into the run's worktree and commits it on the run branch. */
  applyRunEdit(
    runId: string,
    input: { file: string; contents: string; baseSha: string }
  ): Promise<{ commit: string }>;
  /** Commits a comment's suggestion. Fails if the comment's anchor line has drifted. */
  applySuggestion(
    runId: string,
    commentId: string
  ): Promise<{ commit: string }>;

  // Line-level review comments, keyed by ReviewTarget so the same four calls
  // work against a run's diff or a GitHub PR — see reviewTargetPath, which
  // picks the /api/runs/:id/… or /api/prs/:number/… URL per target.kind.
  fetchReviewComments(target: ReviewTarget): Promise<ReviewComment[]>;
  addReviewComment(
    target: ReviewTarget,
    input: {
      file: string;
      line: number;
      startLine?: number;
      anchorText: string;
      body: string;
      /** Replacement text for the commented lines. Omit for a prose-only comment. */
      suggestion?: string;
      /** Defaults to true — a comment is staged until the review is submitted. */
      pending?: boolean;
    }
  ): Promise<ReviewComment>;
  resolveReviewComment(
    target: ReviewTarget,
    commentId: string,
    resolved: boolean
  ): Promise<ReviewComment>;
  replyReviewComment(
    target: ReviewTarget,
    commentId: string,
    body: string
  ): Promise<ReviewComment>;
  /** Publishes a run's pending comments and acts on the verdict. Returns
   * how many were published. Run-keyed only — a PR target's equivalent is
   * pushPrReview below, which submits straight to GitHub instead of
   * resuming an agent or enqueuing a merge.
   *
   * `postToGitHub` (default false) also pushes the batch to the run's PR as
   * one GitHub review. Left off, the review still publishes and still goes
   * back to the agent — only the PR is untouched. True on a run with no PR
   * is a 400. */
  submitReview(
    runId: string,
    verdict: ReviewVerdict,
    body: string,
    postToGitHub?: boolean
  ): Promise<{ verdict: ReviewVerdict; published: number; error?: string }>;
  /** Submits a PR target's pending comments as one GitHub review. Hits
   * .../review-submit, not reviewRepoPr's .../review — that path already
   * exists as a one-shot `gh pr review` verdict, so reusing it here would
   * fire both for one submit action. */
  pushPrReview(
    number: number,
    verdict: ReviewVerdict,
    body: string
  ): Promise<{ pushed: number }>;
  /** Resumes the agent on the same branch with the note and every unresolved thread attached. */
  sendBackRun(runId: string, note: string): Promise<RunMeta>;
  /** Hides a run from the default Runs list, or brings it back. Nothing is deleted. */
  setRunArchived(runId: string, archived: boolean): Promise<RunMeta>;

  /** Changes settings. Mirrors core's ConfigPatch exactly — one type, so
   *  what Settings can send is what the daemon accepts. Changing any needs
   *  the decide tier; keys that run a command or send data off the machine
   *  need operator (the server's patchConfig). */
  updateConfig(patch: ConfigPatch): Promise<DispatchConfig>;
  // Linear sync. `connectLinear` posts the key once and never gets it back; every later
  // call reads `fetchLinearStatus`, which reports where a key was found but not what it is.
  fetchLinearStatus(): Promise<LinearStatus>;
  connectLinear(apiKey: string): Promise<{
    connected: boolean;
    viewer: LinearViewer;
  }>;
  disconnectLinear(): Promise<LinearStatus>;
  // "Sign in with Linear", for the daemon's owner on their own app token: the
  // account view, a start that answers Linear's consent URL to open in the
  // system browser, cancelling a pending start, and signing out (which
  // deletes the token, then revokes it at Linear).
  fetchLinearAccount(): Promise<LinearAccountView>;
  startLinearSignIn(opts?: {
    anotherWorkspace?: boolean;
  }): Promise<{ authorizeUrl: string }>;
  cancelLinearSignIn(): Promise<void>;
  // `workspaceId` names the sign-in to end (the app passes the workspace of
  // the account it shows), so signing out needs no Linear lookup first.
  signOutOfLinear(opts?: {
    workspaceId?: string;
  }): Promise<{ revoked: boolean; account: LinearAccountView }>;
  fetchLinearTeams(): Promise<LinearTeam[]>;
  fetchLinearStates(teamId: string): Promise<LinearWorkflowState[]>;
  // Runs a pass now. `taskIds` pushes exactly those tasks, bypassing the gate
  // that stops a first sync from creating an issue for every pre-existing task.
  syncLinear(taskIds?: string[]): Promise<LinearSyncSummary>;
  // Issue UUID -> { identifier, url }. `TaskMeta.external` is `linear:<uuid>`;
  // look the uuid up here to render an "ENG-123" chip that links out.
  fetchLinearLinks(): Promise<Record<string, LinearIssueLink>>;
  // Creates local tasks for Linear issues that have none. An ordinary sync never
  // imports a backlog, so this is the explicit first-sync action.
  importLinearIssues(): Promise<LinearSyncSummary>;
  // How many tasks each export scope would send. Reads the task cache only.
  previewLinearExport(): Promise<LinearExportPreview>;
  // Creates Linear records for the unlinked tasks `scope` covers, in the
  // background; `running`, `progress` and `lastExport` on status report it.
  exportToLinear(scope: LinearExportScope): Promise<LinearBulkStart>;
  // Which tasks have a Linear record, and why the rest do not. Works disconnected.
  fetchLinearCoverage(): Promise<LinearCoverage>;
  // Sends the named queued creates now, or every queued one, resetting their
  // backoff and the issue-limit pause.
  retryLinear(taskIds?: string[]): Promise<LinearBulkStart>;
  // Stops retrying these tasks' creates; they stay local until edited or sent by name.
  forgetLinear(taskIds: string[]): Promise<{ forgotten: number }>;
  // Active issues against the plan's cap. The daemon caches a measurement for a
  // minute; `refresh` measures again.
  fetchLinearCapacity(refresh?: boolean): Promise<LinearCapacity>;
  // Archives the linked teams' closed issues in Linear, in the background; the
  // linked tasks here take the archive too (decide tier).
  archiveClosedLinearIssues(opts: {
    includeCanceled: boolean;
  }): Promise<LinearBulkStart>;
  fetchPlan(planId: string): Promise<PlanRecord>;
  // Send a follow-up message on an existing plan conversation. Resolves (202)
  // with the record already back in `running` — poll `fetchPlan`/watch
  // `plan.changed` for the assistant's reply + refined proposal to land.
  sendPlanMessage(planId: string, text: string): Promise<PlanRecord>;
  confirmPlan(planId: string, proposal: PlanProposal): Promise<ConfirmResult>;
  // The overseer chat — the project-assistant conversation with human-confirmed
  // mutations. `startOverseer` opens a conversation and resolves (202) with the
  // full record already at `running`; the assistant's reply lands via
  // `overseer.changed`. `backend` follows createRun's `executor` contract:
  // optional, defaults to 'claude' server-side, 400s on an unknown name.
  // `model` is the composer's pick for this conversation, over the configured
  // `overseer` role's model; the conversation keeps it for every follow-up.
  startOverseer(
    prompt: string,
    opts?: {
      backend?: string;
      model?: string;
      effort?: EffortLevel;
      attachments?: OverseerAttachment[];
    }
  ): Promise<OverseerRecordView>;
  /** The record, with its running turn's live text while a turn runs. */
  getOverseer(id: string): Promise<OverseerRecordView>;
  /** The model and effort the conversation's next turns run on; null restores the project default. */
  setOverseerOptions(
    id: string,
    options: { model?: string | null; effort?: EffortLevel | null }
  ): Promise<OverseerRecordView>;
  // Sends a follow-up on an existing conversation. Resolves (202) with the
  // record already back in `running` — watch `overseer.changed` for the reply.
  // Mid-turn it queues for the turn's end. 404s an unknown conversation.
  sendOverseerMessage(
    conversationId: string,
    text: string,
    attachments?: OverseerAttachment[]
  ): Promise<OverseerRecordView>;
  /** Uploads files for the next overseer message to carry. */
  uploadOverseerAttachments(files: File[]): Promise<OverseerAttachment[]>;
  /** An overseer attachment's bytes, for a thumbnail or a download. */
  fetchOverseerAttachment(attachment: OverseerAttachment): Promise<Blob>;
  /** Uploads files for a run's next follow-up message to name. */
  uploadRunAttachments(runId: string, files: File[]): Promise<RunAttachment[]>;
  /** Stops the running turn; anything queued waits for the next send. */
  stopOverseer(conversationId: string): Promise<OverseerRecordView>;
  /** Jev's read on whether `text` starts a new subject; fail-open reads "no". */
  judgeOverseerTopic(
    conversationId: string,
    text: string
  ): Promise<{ newTopic: boolean; confidence: number | null }>;
  /**
   * Rewrites one queued message before it goes out; resolves with the record.
   * Rejects 409 (`overseer_queued_sent`) once the turn ended and sent it.
   */
  editQueuedOverseerMessage(
    conversationId: string,
    entryId: string,
    text: string
  ): Promise<OverseerRecordView>;
  /** Drops one queued message; same 404/409 rules as the edit. */
  removeQueuedOverseerMessage(
    conversationId: string,
    entryId: string
  ): Promise<OverseerRecordView>;
  /** The caller's own conversation on this project, newest first, or null. */
  currentOverseer(): Promise<{ conversation: OverseerRecordView | null }>;
  /** What "Allow for this conversation" still covers: per program for Bash, up to four hours. */
  listOverseerGrants(
    conversationId: string
  ): Promise<{ grants: OverseerGrant[] }>;
  /** Ends one grant at once; `revoked` is false when there was none. */
  revokeOverseerGrant(
    conversationId: string,
    key: string
  ): Promise<{ revoked: boolean }>;
  // Phase 5 P2: milestone-level concurrent dispatch. `concurrency` defaults
  // server-side to the project's `orchestrator.milestoneConcurrency` config;
  // `maxSpendUsd`/`maxRuns` are ceilings that pause the session when reached.
  startMilestone(
    milestoneId: string,
    opts?: MilestoneSessionOptions
  ): Promise<MilestoneSession>;
  /** Halts new dispatches; live runs continue. 409 unless the session is active. */
  pauseMilestone(milestoneId: string): Promise<MilestoneSession>;
  /** Fills again, optionally with new ceilings or concurrency. 409 unless paused. */
  resumeMilestone(
    milestoneId: string,
    opts?: Omit<MilestoneSessionOptions, 'executor'>
  ): Promise<MilestoneSession>;
  stopMilestone(milestoneId: string): Promise<MilestoneSession>;
  fetchMilestoneProgress(milestoneId: string): Promise<MilestoneProgress>;
  /** Progress for every non-archived milestone, `session: null` where never started. */
  fetchAllMilestoneProgress(): Promise<MilestoneProgress[]>;
  // Lands a finished milestone branch on the default base — one PR (when the
  // project has the `pr` capability) or one local merge. 409s with the
  // server's reason when the milestone is only partially done.
  landMilestone(milestoneId: string): Promise<MilestoneLandResult>;
  /** The milestone branch's diff against the default base, in `fetchRunDiff`'s shape —
   * served from the land-time snapshot once the branch is gone. */
  fetchMilestoneDiff(milestoneId: string): Promise<DiffResult>;
  // The merge queue: serialized rebase -> verify -> merge over
  // reviewed-and-approved runs. `enqueueMergeQueue` 404/409s the same way
  // the server's MergeQueue.enqueue does (unknown run, non-terminal, already
  // reviewed, already queued); `removeFromMergeQueue` 409s only when the
  // given run is the entry actively being processed.
  fetchMergeQueue(): Promise<MergeQueueSnapshot>;
  // The unified PR table: runs, the merge queue, and open/merged PRs joined
  // into one feed — server's GET /api/landing. Never 409s: a project with no
  // pr capability still gets its queue-local rows back.
  getLanding(): Promise<LandingSnapshot>;
  // Cuts (POST) or retires (DELETE) a PR's on-demand review worktree — the
  // landing row's "review this locally" action. `confirmFork` mirrors
  // startPrAgentReview's own fork-confirm contract. A dirty worktree 409s on
  // delete; both throw an ApiError the caller can inspect for that.
  createPrWorktree(
    number: number,
    opts?: { confirmFork?: boolean }
  ): Promise<PrWorktreeState>;
  removePrWorktree(number: number): Promise<{ removed: true }>;
  enqueueMergeQueue(runId: string): Promise<MergeQueueEntry>;
  // Enqueues every reviewable run in taskId's stack (blockedBy-connected
  // component), blockers first — server's MergeQueue.enqueueStack. 409s only
  // when the whole stack had nothing reviewable to enqueue.
  enqueueMergeStack(taskId: string): Promise<MergeQueueEntry[]>;
  // Enqueues every eligible run across the whole registry in one call —
  // server's MergeQueue.enqueueReady. Never errors on nothing being ready;
  // resolves `[]` in that case.
  enqueueMergeReady(): Promise<MergeQueueEntry[]>;
  removeFromMergeQueue(runId: string): Promise<void>;
  // Retries entries held in 'blocked-environment' against the current main
  // checkout. Those blockers (dirty tree, staged index, wrong branch) are
  // cleared by the user outside the app, where nothing notifies the daemon —
  // so this is the explicit "I've cleaned up, try again" nudge. Never errors on
  // an unblocked queue; returns the resulting snapshot either way.
  recheckMergeQueue(): Promise<MergeQueueSnapshot>;
  // The findings/ledger carry-forward surface — `updateFinding` reopens or
  // clears a finding; parking and blocking go through `adjudicateFinding`.
  fetchFindings(filter?: {
    taskId?: string;
    verdict?: FindingVerdict;
    severity?: FindingSeverity;
  }): Promise<Finding[]>;
  createFinding(input: CreateFindingInput): Promise<Finding>;
  updateFinding(id: string, patch: UpdateFindingPatch): Promise<Finding>;
  fetchTaskFindings(taskId: string): Promise<Finding[]>;
  // Dispatches a review run over base..head. Resolves with the run's meta as
  // soon as it is accepted; the findings land asynchronously when it ends.
  startReview(taskId: string, input: StartReviewInput): Promise<RunMeta>;
  // Dispatches a verify run against `head`; resolves to a skip payload
  // instead when the project has no `verify` config.
  startVerification(
    taskId: string,
    head: string
  ): Promise<StartVerificationResult>;
  fetchTaskVerification(taskId: string): Promise<VerificationResult>;
  // `startFixLoop` is the "Review & fix" button — it opens the loop off the
  // task's own latest implementer, so no caller has to know its base commit.
  // `advanceFixLoop` drives one step (and opens the loop when `baseSha` is
  // supplied); `adjudicateFinding` is the ruling a capped loop demands.
  fetchFixLoop(taskId: string): Promise<FixLoopState>;
  /** Every task's loop state in one read — feeds annotate rows from this. */
  fetchFixLoops(): Promise<FixLoopState[]>;
  startFixLoop(taskId: string): Promise<FixLoopState>;
  /** Caps the loop where it stands (`stopped`) and winds down its live runs.
   * `startFixLoop` on a stopped loop resumes it. */
  stopFixLoop(taskId: string): Promise<FixLoopState>;
  advanceFixLoop(
    taskId: string,
    input?: AdvanceFixLoopInput
  ): Promise<FixLoopState>;
  adjudicateFinding(
    taskId: string,
    findingId: string,
    input: AdjudicateFindingInput
  ): Promise<AdjudicateFindingResult>;
  // `milestoneId: null` asks for project-wide entries only; omit it for every entry.
  // `class: 'audit'` keeps only receipts; the lessons live in memory.
  fetchLedger(filter?: {
    milestoneId?: string | null;
    class?: 'audit';
  }): Promise<LedgerEntry[]>;
  /** Every message on a subject. `subject` is `run:…`, `worktree:…` or `pr:…`. */
  fetchConversation(subject: string): Promise<ChatMessage[]>;
  addChatMessage(input: {
    subject: string;
    role: 'human' | 'agent';
    body: string;
    snippets: Snippet[];
    target?: string;
  }): Promise<ChatMessage>;
  // The blast radius of a file, a run's diff, or a task's declared writes —
  // `GET /api/impact?subject=<kind>&id=<id>`.
  getImpact(subject: ImpactSubjectKind, id: string): Promise<ImpactResponse>;

  // Messaging; the server's messaging/routes.ts defines these shapes.
  /** Sends a message. A retry with the same `opts.idempotencyKey` replays the
   *  first attempt's result (200) instead of sending twice (201). */
  /** `continueThread` replies into the newest open root for the one run, task
   *  or person addressed, instead of starting a root per send. */
  sendMessage(
    input: SendInput,
    opts?: { idempotencyKey?: string; continueThread?: boolean }
  ): Promise<SendResult>;
  /** Flat, participant-scoped talk with a person or about a task, channel or
   *  doc; request-tier callers get their own, never a 403. */
  getConversation(query: ConversationQuery): Promise<ConversationPage>;
  getMessage(id: string): Promise<Message>;
  /** An answer if the target is a question or handoff, a plain message
   *  otherwise — the server decides which. */
  replyToMessage(id: string, input: ReplyInput): Promise<SendResult>;
  /** `wait: true` long-polls up to the server's timeout for an answer;
   *  omitted, it checks once and returns immediately. */
  waitForAnswer(
    id: string,
    opts?: { wait?: boolean }
  ): Promise<{ answer: Message | null; settlement?: Settlement }>;
  getThread(id: string): Promise<ThreadDetail>;
  /** Where a task's live run is across the team (federation). */
  getTaskPresence(taskId: string): Promise<TaskPresence>;
  /** The most recently active threads project-wide (deciding humans only);
   *  `about: 'task:<id>'` keeps those the task or its runs took part in. */
  listRecentThreads(
    limit?: number,
    opts?: { about?: string }
  ): Promise<{ threads: ThreadSummary[] }>;
  /** `address` defaults to the caller's own mailbox; `states` filters by
   *  delivery state. */
  getMailbox(
    address?: string,
    states?: DeliveryState[]
  ): Promise<{ items: MailboxItem[] }>;
  markDeliveryRead(id: string): Promise<Delivery>;
  /** `member: 'me'` keeps the channels the caller belongs to. */
  listChannels(opts?: {
    member?: 'me';
  }): Promise<{ channels: ChannelSummary[] }>;
  /** `member` defaults to the caller (a run defaults to its task). */
  joinChannel(name: string, member?: string): Promise<void>;
  /** `member` defaults to the caller (a run defaults to its task), same as
   *  `joinChannel`. */
  leaveChannel(name: string, member?: string): Promise<void>;
  listAgentRoster(): Promise<{ agents: AgentSummary[] }>;
  approveAgent(address: string): Promise<AgentSummary>;
  revokeAgent(address: string): Promise<AgentSummary>;
  /** `muted: true` mutes, `false` unmutes. */
  muteAgent(address: string, muted: boolean): Promise<AgentSummary>;
  /** Open blocking questions addressed to a human (deciding humans only). */
  openDecisions(): Promise<{ items: Message[] }>;
  /** The caller's visible entries; `state` defaults to active and stale. */
  listMemory(q?: {
    scope?: MemoryScope;
    kind?: MemoryKind;
    state?: MemoryState | 'all';
    taskId?: string;
    /** Entries imported from that source (their origin's prefix). */
    origin?: 'ledger' | 'claude' | 'amendment';
    trust?: MemoryTrust;
    limit?: number;
  }): Promise<{ entries: MemoryEntryView[] }>;
  searchMemory(q: {
    query: string;
    scope?: MemoryScope;
    kind?: MemoryKind;
    includeStale?: boolean;
    includeRetired?: boolean;
    limit?: number;
  }): Promise<{ hits: MemorySearchHit[]; search: 'fts5' | 'like' }>;
  /** `ref` is an entry id or a `#handle`. */
  getMemory(ref: string): Promise<MemoryReadResult>;
  /** The caller's index for a task, or the index a run got (the run itself
   *  or a deciding human only). */
  memoryIndex(
    q: { taskId: string } | { runId: string }
  ): Promise<MemoryIndexResult>;
  memoryRecalls(runId: string): Promise<{
    recalls: {
      memoryId: string;
      handle: string | null;
      via: string;
      at: string;
    }[];
  }>;
  memoryHealth(): Promise<MemoryHealth>;
  /** Deciding humans only; `dryRun` reports without writing. */
  importLedger(opts?: {
    dryRun?: boolean;
  }): Promise<{ report: LedgerImportReport; text: string }>;
  /** The daemon's own human only: re-runs the import of their Claude notes;
   *  `from` (absolute) or `none` answers an unconfirmed one. */
  importClaude(opts?: {
    from?: string;
    none?: boolean;
    dryRun?: boolean;
  }): Promise<{ report: ClaudeImportReport }>;
  /** A save to shared memory by anyone but a deciding human is a proposal.
   *  A retry with the same `opts.idempotencyKey` replays the first result. */
  saveMemory(
    input: {
      scope: MemoryScope;
      kind: MemoryKind;
      title: string;
      body: string;
      refs?: Ref[];
      milestone?: string | null;
      appliesTo?: string[];
      supersedes?: string;
      projectOnly?: boolean;
    },
    opts?: { idempotencyKey?: string }
  ): Promise<MemorySaveResult>;
  retireMemory(ref: string, reason: string): Promise<MemorySaveResult>;
  /** Restores the entry's previous revision. */
  undoMemory(ref: string): Promise<MemoryEntryView>;
  /** Raises an agent-trust entry to confirmed. */
  confirmMemory(ref: string): Promise<MemoryEntryView>;
  pinMemory(ref: string, pinned: boolean): Promise<MemoryEntryView>;
  /** Copies a personal entry into shared memory; the personal one stays. */
  promoteMemory(
    ref: string,
    scope: 'project' | 'team'
  ): Promise<MemorySaveResult>;
  /** The entry and its history, for good. */
  deleteMemory(ref: string): Promise<void>;
  /** The caller's personal entries narrowed to other checkouts, by key. */
  memoryProjectKeys(): Promise<{
    current: string;
    others: { key: string; count: number }[];
  }>;
  /** Moves the caller's entries narrowed to `from` to this checkout. */
  rehomeMemory(from: string): Promise<{ moved: number }>;
  /** Deciding humans see every proposal; anyone else their own. */
  listMemoryProposals(
    state?: MemoryProposalState
  ): Promise<{ proposals: MemoryProposalView[] }>;
  /** A proposal with its target as proposed against (`base`) and as it is now. */
  getMemoryProposal(id: string): Promise<{
    proposal: MemoryProposalView;
    base: MemoryEntryView | null;
    current: MemoryEntryView | null;
  }>;
  /** The caller's own personal activity, oldest first; the last day when `since` is absent. */
  memoryActivity(since?: string): Promise<{ activity: MemoryActivityRow[] }>;
  memoryIdentity(): Promise<{
    identity: string;
    aliases: { projectKey: string; handle: string }[];
    placeholderEmail: boolean;
  }>;
  /** A one-time code for linking another project, or with `fresh` a new, empty identity. */
  startMemoryLink(opts?: {
    fresh?: boolean;
  }): Promise<{ code: string; expiresAt: string } | { identity: string }>;
  completeMemoryLink(code: string): Promise<{ identity: string }>;
  listIngestProblems(): Promise<{ problems: MemoryIngestProblem[] }>;
  /** Saves a skipped file's kept content to the caller's memory with agent trust. */
  acceptIngestProblem(id: string): Promise<MemorySaveResult>;

  // Docs; the server's docs/routes.ts defines these routes. `ref` is a doc id,
  // a team handle or a personal `~handle`; `rev` a revision number or rev- id.
  listDocs(
    params?: DocListParams
  ): Promise<{ docs: DocSummary[]; total: number }>;
  /** `section` reads one heading's section; `page` pages from `offset`. */
  getDoc(
    ref: string,
    opts?: {
      rev?: string | number;
      section?: string;
      offset?: number;
      page?: boolean;
    }
  ): Promise<DocRead>;
  createDoc(input: {
    title: string;
    body: string;
    slug?: string;
    scope?: DocScope;
    links?: { target: string; rel: LinkRel }[];
  }): Promise<DocSaveResult>;
  /** A merge conflict comes back as `{ ok: false, conflict }`; other
   *  failures throw, including a 409 such as an archived doc's. */
  saveDocBody(
    ref: string,
    input: {
      baseRev: string | number;
      baseHash?: string;
      body: string;
      title?: string;
    }
  ): Promise<DocSaveOutcome>;
  editDoc(
    ref: string,
    input: { ops: DocOp[]; baseRev?: string | number }
  ): Promise<DocSaveResult>;
  renameDoc(ref: string, slug: string): Promise<DocRecord>;
  setDocStatus(ref: string, status: DocStatus): Promise<DocRecord>;
  markDocReviewed(ref: string): Promise<DocRecord>;
  sealDoc(ref: string): Promise<DocRecord>;
  revertDoc(ref: string, rev: string | number): Promise<DocSaveResult>;
  /** Copies a personal doc's head into a new team draft (its owner only). */
  promoteDoc(ref: string): Promise<DocSaveResult>;
  /** Makes a team doc a Linear document under its task's issue or project (decide tier). */
  shareDocToLinear(ref: string): Promise<{ documentId: string }>;
  /** Stores an image for a doc (png, jpeg, gif or webp, typed by its bytes; ≤ 25 MiB). */
  uploadDocAsset(
    ref: string,
    bytes: Blob | Uint8Array
  ): Promise<{ name: string; markdown: string }>;
  /** One of a doc's stored images, for a blob URL. */
  fetchDocAsset(ref: string, name: string): Promise<Blob>;
  /** Writes a reviewed or accepted team doc into the repo through an elevated task (humans only). */
  publishDoc(
    ref: string,
    input: { path: string; dispatch?: boolean }
  ): Promise<DocPublishResult>;
  deleteDoc(ref: string): Promise<void>;
  listDocRevisions(
    ref: string,
    page?: { before?: number; limit?: number }
  ): Promise<{ revisions: DocRevisionInfo[] }>;
  getDocRevision(
    ref: string,
    rev: string | number
  ): Promise<DocRevisionInfo & { body: string }>;
  diffDoc(
    ref: string,
    from: string | number,
    to: string | number
  ): Promise<DocDiff>;
  /** `target` is `type:id` (`task:t-1`); `replace` takes the spec link over
   *  from the task's current spec instead of answering 409. */
  linkDoc(
    ref: string,
    input: { target: string; rel: LinkRel; replace?: boolean }
  ): Promise<{ links: DocLink[] }>;
  unlinkDoc(ref: string, target: string): Promise<{ links: DocLink[] }>;
  /** The docs linked to `target`, a `type:id` string. */
  docsLinking(target: string): Promise<{ docs: DocLinking[] }>;
  searchDocs(
    q: string,
    opts?: { scope?: DocScope; includeArchived?: boolean; limit?: number }
  ): Promise<{ hits: DocHit[] }>;
  docsHealth(): Promise<DocsHealth>;
  /** Proposals to accepted docs the caller may see; `doc` narrows to one doc. */
  listDocProposals(params?: {
    doc?: string;
    state?: ProposalState[];
  }): Promise<{ proposals: DocProposal[] }>;
  /** A proposal's text, its diff against its base, and whether it merges onto the head. */
  getDocProposal(rev: string): Promise<DocProposalView>;
  a2aListener(): Promise<A2AListenerStatus>;
  /** Writes the listener settings and (re)opens it (operator tier). */
  setA2AListener(settings: A2AListenerSettings): Promise<A2AListenerStatus>;
  /** Closes the listener, keeping its other settings (operator tier). */
  disableA2AListener(): Promise<A2AListenerStatus>;
  /** The agent card exactly as the listener serves it. */
  a2aCard(): Promise<Record<string, unknown>>;
  a2aClients(): Promise<{ clients: A2AClientSummary[] }>;
  /** `approve` needs the decide tier; the token is returned only here. */
  addA2AClient(input: {
    name: string;
    to?: string[];
    approve?: boolean;
  }): Promise<{ address: string; token: string; status: string }>;
  /** `name` is the client's address, `a2a.` name, or name as typed. */
  rotateA2AClient(name: string): Promise<{ token: string }>;
  a2aTasks(client?: string): Promise<{ tasks: A2ATaskSummary[] }>;
  /** Closes an unanswered ask; the client sees REJECTED with the reason. */
  declineA2ATask(id: string, reason?: string): Promise<unknown>;
  a2aPeers(): Promise<{ peers: A2APeerSummary[] }>;
  /** Decide tier; private URLs, allowHttp and allowOrigin need the operator. */
  addA2APeer(input: A2APeerInput): Promise<A2APeerSummary>;
  refreshA2APeer(alias: string): Promise<A2APeerSummary>;
  /** `token` replaces the stored credential. */
  setA2APeerEnabled(
    alias: string,
    enabled: boolean,
    token?: string
  ): Promise<A2APeerSummary>;
  /** Removes the peer and its stored credential. */
  removeA2APeer(alias: string): Promise<void>;
  /** Operator tier: lets standalone hosts reach /api/a2a/port, or closes it. */
  setA2AStandalone(enabled: boolean): Promise<{ standalone: boolean }>;
  /** Decide tier: a pairing code for the other side, shown once; `link`
   *  pairs over a teammate link on that git remote. */
  createA2APairing(input: {
    alias: string;
    ttlMin?: number;
    link?: { remote: string };
  }): Promise<{
    id: string;
    code: string;
    fingerprint: string;
    expiresAt: string;
  }>;
  /** Decide tier: pairs with the side that made `code`. */
  acceptA2APairing(input: {
    code: string;
    alias: string;
  }): Promise<{ alias: string; sas: string; fingerprint: string }>;
  a2aPairings(): Promise<{ pairings: A2APairingSummary[] }>;
  /** Decide tier: teammate links' health and open link offers. */
  a2aLinks(): Promise<A2ALinksStatus>;
  cancelA2APairing(id: string): Promise<void>;
  /** Decide tier: moves a bearer peer to signed requests once its owner agrees. */
  upgradeA2APeer(
    alias: string,
    confirmFingerprint: string,
    client?: string
  ): Promise<{ state: 'pending'; id: string; fingerprint: string }>;
  a2aKeys(): Promise<A2AKeys>;
  /** Operator tier. */
  rotateA2AKey(compromised: boolean): Promise<A2ARotation>;

  /** One directory's children, for a lazily expanded tree. */
  fetchWorkspaceTree(
    path: string,
    scope?: WorkspaceScope
  ): Promise<WorkspaceTree>;
  fetchWorkspaceFile(
    path: string,
    scope?: WorkspaceScope
  ): Promise<WorkspaceFile>;
  saveWorkspaceFile(
    path: string,
    text: string,
    scope?: WorkspaceScope
  ): Promise<{ path: string; size: number; modifiedAt: string }>;
  /**
   * The raw route's URL for a file, without a credential. It is a target for
   * a download link's `href` on a team-local page, whose session cookie rides
   * along; a loopback or desktop page authenticates with the bearer header an
   * element `src` cannot send, so a preview reads the bytes with
   * `fetchWorkspaceBlob` instead.
   */
  workspaceFileUrl(path: string, scope?: WorkspaceScope): string;
  /**
   * A one-time URL that downloads a file with no credential on the request:
   * the daemon checks the path and this client's token now, and the URL then
   * serves the file once, as an attachment, within about a minute. It is what
   * a Download link on a bearer-authenticated page points at, so the browser
   * streams the file to disk instead of the page holding it in memory first.
   * Rejects with the server's error (400 outside the project or worktree, 404
   * for no such file) like any other call.
   */
  workspaceDownloadUrl(path: string, scope?: WorkspaceScope): Promise<string>;
  /**
   * A file's raw bytes, read with this client's credential like every other
   * call. A page shows them through `URL.createObjectURL`, since an `img` or
   * `iframe` pointed at the raw route would 401 on a bearer-authenticated
   * page. `signal` cancels a large read when the file changes.
   */
  fetchWorkspaceBlob(
    path: string,
    scope?: WorkspaceScope & { signal?: AbortSignal }
  ): Promise<Blob>;
  /** Quick open: fuzzy filename search, gitignore-aware. */
  searchWorkspace(
    query: string,
    scope?: WorkspaceScope & { limit?: number }
  ): Promise<WorkspaceSearchResult>;
  navigateBrowser(id: string, url: string): Promise<BrowserInfo>;
  browserClick(id: string, selector: string): Promise<void>;
  browserFill(id: string, selector: string, value: string): Promise<void>;
  browserEvaluate(id: string, expression: string): Promise<{ value: unknown }>;
  /** A base64 PNG of the page. */
  browserScreenshot(id: string): Promise<{ screenshot: string }>;
  /** Polled while a pick is armed. */
  browserPickResult(id: string): Promise<PickOutcome>;
  /** Every shell session this daemon knows about, oldest first. */
  fetchTerminals(): Promise<TerminalInfo[]>;
  fetchTerminal(id: string): Promise<TerminalInfo>;
  createTerminal(input?: CreateTerminalInput): Promise<TerminalInfo>;
  /** Scrollback after `since`; pass back the reply's `next` to resume. */
  fetchTerminalOutput(id: string, since: number): Promise<TerminalOutput>;
  /** Keystrokes, verbatim — the caller encodes its own control sequences. */
  sendTerminalInput(id: string, data: string): Promise<void>;
  resizeTerminal(id: string, cols: number, rows: number): Promise<TerminalInfo>;
  /** Ends the process, keeping the scrollback readable. */
  closeTerminal(id: string): Promise<void>;
  /** Ends the process and forgets the session, scrollback included. */
  removeTerminal(id: string): Promise<void>;
  /** The `/ws` URL, token included — it is a credential, so never render or log it. */
  wsUrl(): string;
  connectEvents(
    onChange: () => void,
    options?: ConnectEventsOptions
  ): () => void;
}

// Builds a dispatchd API client bound to one base URL. `baseUrl` is empty for
// same-origin use (the web app, served by dispatchd itself) or an explicit
// `http://127.0.0.1:<port>` for the desktop app pointing at a sidecar
// dispatchd on some other port.
//
// `token` is the daemon token every call presents. Pass the app token to reach
// the decide-tier calls and to answer gates; the agent token reaches
// everything else. Omitting it falls back to the token the daemon injected
// into the page it served, which is how the browser UI gets one at all.
export function createApiClient(
  baseUrl: string,
  token?: string,
  options: ApiClientOptions = {}
): ApiClient {
  const target: ApiTarget = {
    baseUrl,
    token: token ?? injectedDaemonToken(),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  };
  return {
    baseUrl,
    fetchHealth: () => request(target, '/api/health'),
    fetchConfig: () => request(target, '/api/config'),
    fetchSyncStatus: () => request(target, '/api/sync'),
    fetchTasks: (filter = {}) =>
      request(target, `/api/tasks${taskQueryString(filter)}`),
    fetchTaskList: (filter = {}) =>
      request(target, `/api/tasks${taskQueryString(filter, true)}`),
    fetchReadyTasks: () => request(target, '/api/tasks/ready'),
    fetchReadyTaskList: () => request(target, '/api/tasks/ready?fields=meta'),
    fetchReadyTaskIds: async () =>
      (await request<ReadyIdReply[]>(target, '/api/tasks/ready?fields=id')).map(
        toReadyTaskRef
      ),
    fetchReadiness: () => request(target, '/api/tasks/readiness'),
    fetchTask: (id) => request(target, `/api/tasks/${id}`),
    createTask: (input) =>
      request(target, '/api/tasks', { method: 'POST', ...jsonBody(input) }),
    updateTask: (id, patch) =>
      request(target, `/api/tasks/${id}`, {
        method: 'PATCH',
        ...jsonBody(patch),
      }),
    amendTask: (id, input) =>
      request(target, `/api/tasks/${id}/amend`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    fetchPeople: () => request(target, '/api/people'),
    fetchLabels: () => request(target, '/api/labels'),
    setLabelColor: (name, color) =>
      request(target, '/api/labels', {
        method: 'PUT',
        ...jsonBody({ name, color }),
      }),
    fetchTaskComments: (id) =>
      request(target, `/api/tasks/${encodeURIComponent(id)}/comments`),
    addTaskComment: (id, input) =>
      request(target, `/api/tasks/${encodeURIComponent(id)}/comments`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    updateTaskComment: (id, commentId, patch) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'PATCH', ...jsonBody(patch) }
      ),
    deleteTaskComment: (id, commentId) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'DELETE' }
      ),
    uploadTaskAttachments: (id, files) => {
      const form = new FormData();
      for (const file of files) form.append('files', file, file.name);
      return request(
        target,
        `/api/tasks/${encodeURIComponent(id)}/attachments`,
        { method: 'POST', body: form }
      );
    },
    removeTaskAttachment: (id, name) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(id)}/attachments/${encodeURIComponent(name)}`,
        { method: 'DELETE' }
      ),
    fetchTaskAttachment: (id, name) =>
      requestBlob(
        target,
        `/api/tasks/${encodeURIComponent(id)}/attachments/${encodeURIComponent(name)}`
      ),
    hasTaskAttachment: async (id, name) => {
      try {
        await send(
          target,
          `/api/tasks/${encodeURIComponent(id)}/attachments/${encodeURIComponent(name)}`,
          { method: 'HEAD' }
        );
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return false;
        throw err;
      }
    },
    aiFilterTasks: (sentence) =>
      request(target, '/api/tasks/filter/ai', {
        method: 'POST',
        ...jsonBody({ sentence }),
      }),
    draftTask: (prompt, { parent = null } = {}) =>
      request(target, '/api/tasks/draft', {
        method: 'POST',
        ...jsonBody(parent === null ? { prompt } : { prompt, parent }),
      }),
    fetchDrafts: () => request(target, '/api/tasks/drafts'),
    fetchDraft: (id) => request(target, `/api/tasks/drafts/${id}`),
    dismissDraft: async (id) => {
      await request(target, `/api/tasks/drafts/${id}`, { method: 'DELETE' });
    },
    sendDraftMessage: (draftId, text) =>
      request(target, `/api/tasks/drafts/${draftId}/message`, {
        method: 'POST',
        ...jsonBody({ text }),
      }),
    createRun: (taskId, opts = {}) =>
      request(target, `/api/tasks/${taskId}/runs`, {
        method: 'POST',
        ...jsonBody({
          ...(opts.executor !== undefined ? { executor: opts.executor } : {}),
          ...(opts.model !== undefined ? { model: opts.model } : {}),
          ...(opts.effort !== undefined ? { effort: opts.effort } : {}),
          ...(opts.fresh !== undefined ? { fresh: opts.fresh } : {}),
        }),
      }),
    fetchRuns: () => request(target, '/api/runs'),
    fetchExecutors: () => request(target, '/api/executors'),
    fetchSetup: () => request(target, '/api/setup'),
    saveAgentKey: (provider, apiKey) =>
      request(target, '/api/setup/agent-key', {
        method: 'POST',
        ...jsonBody({ provider, apiKey }),
      }),
    fetchAccounts: () => request(target, '/api/setup/accounts'),
    saveAccount: (executor, label, token) =>
      request(target, '/api/setup/accounts', {
        method: 'POST',
        ...jsonBody({ executor, label, token }),
      }),
    removeAccount: (executor, label) =>
      request(
        target,
        `/api/setup/accounts/${encodeURIComponent(executor)}/${encodeURIComponent(label)}`,
        { method: 'DELETE' }
      ),
    setAccountFailover: (executor, enabled) =>
      request(target, '/api/setup/accounts/failover', {
        method: 'POST',
        ...jsonBody({ executor, enabled }),
      }),
    refreshSetup: () =>
      request(target, '/api/setup/refresh', {
        method: 'POST',
        ...jsonBody({}),
      }),
    judgmentStatus: (probe = false) =>
      request(target, `/api/judgments/status${probe ? '?probe=1' : ''}`),
    fetchAgentSessions: () => request(target, '/api/agents'),
    fetchRun: (id) => request(target, `/api/runs/${id}`),
    cancelRun: async (runId) => {
      await request(target, `/api/runs/${runId}/cancel`, { method: 'POST' });
    },
    stopRun: (runId) =>
      request(target, `/api/runs/${runId}/stop`, { method: 'POST' }),
    resumeRun: (runId) =>
      request(target, `/api/runs/${runId}/resume`, { method: 'POST' }),
    fetchRunDiff: (runId) => request(target, `/api/runs/${runId}/diff`),
    fetchPresence: () => request(target, '/api/presence'),
    setPresenceFocus: async (taskId) => {
      await request(target, '/api/presence/focus', {
        method: 'POST',
        ...jsonBody({ taskId }),
      });
    },
    fetchTeamTokens: () => request(target, '/api/team/tokens'),
    issueTeamToken: (input) =>
      request(target, '/api/team/tokens', {
        method: 'POST',
        ...jsonBody(input),
      }),
    revokeTeamToken: async (handle) => {
      await request(target, `/api/team/tokens/${encodeURIComponent(handle)}`, {
        method: 'DELETE',
      });
    },
    fetchTeamAddress: () => request(target, '/api/team/address'),
    offerPairing: (input) =>
      request(target, '/api/pair/offer', {
        method: 'POST',
        ...jsonBody(input ?? {}),
      }),
    fetchDevices: async () =>
      (await request<{ devices: PairedDevice[] }>(target, '/api/devices'))
        .devices,
    revokeDevice: async (id) => {
      await request(target, `/api/devices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    fetchRemoteAccess: () => request(target, '/api/remote'),
    offerPhonePairing: () =>
      request(target, '/api/remote/pair', { method: 'POST', ...jsonBody({}) }),
    unpairPhone: async (id) => {
      await request(target, `/api/remote/devices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    fetchBoardSyncStatus: () => request(target, '/api/board-sync'),
    syncBoardNow: () =>
      request(target, '/api/board-sync/now', { method: 'POST' }),
    fetchLicense: () => request(target, '/api/license'),
    getWebAccess: () => request(target, '/api/machine/web-access'),
    setWebAccess: (enabled) =>
      request(target, '/api/machine/web-access', {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      }),
    installLicense: (key) =>
      request(target, '/api/license', {
        method: 'PUT',
        body: JSON.stringify({ key }),
      }),
    getTeamKeys: () => request(target, '/api/team/keys'),
    getTeamStatus: () => request(target, '/api/team/status'),
    startTeam: (input = {}) =>
      afterSharingRestart(target, () =>
        teamPost(target, '/api/team/start', input)
      ),
    leaveTeam: () => teamPost(target, '/api/team/leave', {}),
    foundTeam: (name) =>
      teamPost(target, '/api/team/found', name === undefined ? {} : { name }),
    trustFounder: (fingerprint) =>
      teamPost(target, '/api/team/trust', { fingerprint }),
    inviteToTeam: (who) =>
      teamPost(
        target,
        '/api/team/invite',
        who.includes('@') ? { email: who } : { handle: who }
      ),
    joinTeam: (code, opts) =>
      afterSharingRestart(target, () =>
        teamPost(target, '/api/team/join', {
          code,
          ...(opts?.confirmRepo === true ? { confirmRepo: true } : {}),
        })
      ),
    recoverTeam: (code) => teamPost(target, '/api/team/recover', { code }),
    newRecoveryCode: () => teamPost(target, '/api/team/recovery-key', {}),
    shareTeamLicense: () => teamPost(target, '/api/team/license', {}),
    admitReplica: (replica, input) =>
      teamPost(target, rosterPath(replica, 'admit'), input),
    revokeReplica: (replica, reason) =>
      teamPost(
        target,
        rosterPath(replica, 'revoke'),
        reason === undefined ? {} : { reason }
      ),
    setReplicaRole: (replica, role) =>
      teamPost(target, rosterPath(replica, 'role'), { role }),
    setReplicaHosts: (replica, hosts) =>
      teamPost(target, rosterPath(replica, 'hosts'), { hosts }),
    closeLegacy: () => teamPost(target, '/api/team/close-legacy', {}),
    switchTransport: (body) => teamPost(target, '/api/team/transport', body),
    getContentE2e: () => request(target, '/api/team/content-e2e'),
    enableContentE2e: () => teamPost(target, '/api/team/content-e2e', {}),
    dismissRosterOp: (replica, seq, hash) =>
      teamPost(target, '/api/team/dismiss', { replica, seq, hash }),
    abandonInvite: () => teamPost(target, '/api/team/abandon-invite', {}),
    ackProblem: async (subject) => {
      await teamPost(target, '/api/team/problems/ack', { subject });
    },
    fetchLiveWork: () => request(target, '/api/live-work'),
    fetchWhoami: () => request(target, '/api/whoami'),
    fetchRunPreview: (runId) => request(target, `/api/runs/${runId}/preview`),
    startRunPreview: (runId) =>
      request(target, `/api/runs/${runId}/preview`, { method: 'POST' }),
    stopRunPreview: async (runId) => {
      await request(target, `/api/runs/${runId}/preview`, { method: 'DELETE' });
    },
    fetchRunChecklist: (runId) =>
      request(target, `/api/runs/${runId}/checklist`),
    fetchRunApproval: (runId, requestId) =>
      request(target, `/api/runs/${runId}/approvals/${requestId}`),
    reviewRun: (runId, action) =>
      request(target, `/api/runs/${runId}/review`, {
        method: 'POST',
        ...jsonBody({ action }),
      }),
    publishRun: (runId) =>
      request(target, `/api/runs/${runId}/publish`, { method: 'POST' }),
    fetchBranches: () => request(target, '/api/branches'),
    fetchPrDetail: (runId) => request(target, `/api/runs/${runId}/pr`),
    reviewPr: (runId, event, body) =>
      request(target, `/api/runs/${runId}/pr/review`, {
        method: 'POST',
        ...jsonBody({ event, body: body ?? '' }),
      }),
    commentPr: (runId, body) =>
      request(target, `/api/runs/${runId}/pr/comment`, {
        method: 'POST',
        ...jsonBody({ body }),
      }),
    fetchRepoPrs: () => request(target, '/api/prs'),
    fetchRepoPrDetail: (number) => request(target, `/api/prs/${number}/detail`),
    fetchRepoPrDiff: (number) => request(target, `/api/prs/${number}/diff`),
    reviewRepoPr: (number, event, body) =>
      request(target, `/api/prs/${number}/review`, {
        method: 'POST',
        ...jsonBody({ event, body: body ?? '' }),
      }),
    commentRepoPr: (number, body) =>
      request(target, `/api/prs/${number}/comment`, {
        method: 'POST',
        ...jsonBody({ body }),
      }),
    startPrAgentReview: (number, input) =>
      request(target, `/api/prs/${number}/review-agent`, {
        method: 'POST',
        ...jsonBody({ confirmFork: input?.confirmFork === true }),
      }),
    fetchPrFindings: (number) => request(target, `/api/prs/${number}/findings`),
    fetchAllocationRuns: () => request(target, '/api/planning/allocation-runs'),
    fetchAppliedAllocationRuns: (since) =>
      request(
        target,
        `/api/planning/allocation-runs?appliedSince=${encodeURIComponent(since)}`
      ),
    fetchAllocationRun: (id) =>
      request(
        target,
        `/api/planning/allocation-runs/${encodeURIComponent(id)}`
      ),
    recordAllocationRun: (input) =>
      request(target, '/api/planning/allocation-runs', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    fetchPlanningDigests: () => request(target, '/api/planning/digests'),
    fetchPlanningAudit: () => request(target, '/api/planning/audit'),
    fetchInbox: () => request(target, '/api/inbox'),
    addInbox: (input) =>
      request(target, '/api/inbox', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    dismissInbox: (ids) =>
      request(target, '/api/inbox/dismiss', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    convertInbox: (ids) =>
      request(target, '/api/inbox/convert', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    enrichTask: (id) =>
      request(target, `/api/tasks/${encodeURIComponent(id)}/enrich`, {
        method: 'POST',
      }),
    fetchRunFile: (runId, path, side) =>
      request(
        target,
        `/api/runs/${encodeURIComponent(runId)}/file?path=${encodeURIComponent(path)}&side=${side}`
      ),
    applyRunEdit: (runId, input) =>
      request(target, `/api/runs/${encodeURIComponent(runId)}/edits`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    applySuggestion: (runId, commentId) =>
      request(
        target,
        `/api/runs/${encodeURIComponent(runId)}/comments/${encodeURIComponent(commentId)}/apply`,
        { method: 'POST' }
      ),
    fetchReviewComments: (reviewTarget) =>
      request(target, `${reviewTargetPath(reviewTarget)}/comments`),
    addReviewComment: (reviewTarget, input) =>
      request(target, `${reviewTargetPath(reviewTarget)}/comments`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    resolveReviewComment: (reviewTarget, commentId, resolved) =>
      request(
        target,
        `${reviewTargetPath(reviewTarget)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'PATCH', body: JSON.stringify({ resolved }) }
      ),
    replyReviewComment: (reviewTarget, commentId, body) =>
      request(
        target,
        `${reviewTargetPath(reviewTarget)}/comments/${encodeURIComponent(commentId)}/reply`,
        { method: 'POST', body: JSON.stringify({ body }) }
      ),
    updateConfig: (patch) =>
      request(target, '/api/config', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    fetchLinearStatus: () => request(target, '/api/linear/status'),
    connectLinear: (apiKey) =>
      request(target, '/api/linear/connect', {
        method: 'POST',
        ...jsonBody({ apiKey }),
      }),
    disconnectLinear: () =>
      request(target, '/api/linear/disconnect', { method: 'POST' }),
    fetchLinearAccount: () => request(target, '/api/linear/account'),
    startLinearSignIn: (opts) =>
      request(target, '/api/linear/sign-in', {
        method: 'POST',
        ...jsonBody(
          opts?.anotherWorkspace === true ? { anotherWorkspace: true } : {}
        ),
      }),
    cancelLinearSignIn: async () => {
      await send(target, '/api/linear/sign-in', { method: 'DELETE' });
    },
    signOutOfLinear: (opts) =>
      request(target, '/api/linear/sign-out', {
        method: 'POST',
        ...jsonBody(
          opts?.workspaceId === undefined
            ? {}
            : { workspaceId: opts.workspaceId }
        ),
      }),
    fetchLinearTeams: () => request(target, '/api/linear/teams'),
    fetchLinearStates: (teamId) =>
      request(
        target,
        `/api/linear/states?teamId=${encodeURIComponent(teamId)}`
      ),
    syncLinear: (taskIds) =>
      request(target, '/api/linear/sync', {
        method: 'POST',
        ...jsonBody(taskIds === undefined ? {} : { taskIds }),
      }),
    fetchLinearLinks: () => request(target, '/api/linear/links'),
    importLinearIssues: () =>
      request(target, '/api/linear/import', { method: 'POST' }),
    previewLinearExport: () => request(target, '/api/linear/export'),
    exportToLinear: (scope) =>
      request(target, '/api/linear/export', {
        method: 'POST',
        ...jsonBody({ scope }),
      }),
    fetchLinearCoverage: () => request(target, '/api/linear/coverage'),
    retryLinear: (taskIds) =>
      request(target, '/api/linear/retry', {
        method: 'POST',
        ...jsonBody(taskIds === undefined ? {} : { taskIds }),
      }),
    forgetLinear: (taskIds) =>
      request(target, '/api/linear/forget', {
        method: 'POST',
        ...jsonBody({ taskIds }),
      }),
    fetchLinearCapacity: (refresh) =>
      request(
        target,
        refresh === true
          ? '/api/linear/capacity?refresh=1'
          : '/api/linear/capacity'
      ),
    archiveClosedLinearIssues: ({ includeCanceled }) =>
      request(target, '/api/linear/archive-closed', {
        method: 'POST',
        ...jsonBody({ includeCanceled }),
      }),
    submitReview: (runId, verdict, body, postToGitHub = false) =>
      request(target, `/api/runs/${encodeURIComponent(runId)}/review-submit`, {
        method: 'POST',
        body: JSON.stringify({ verdict, body, postToGitHub }),
      }),
    pushPrReview: (number, verdict, body) =>
      request(target, `/api/prs/${number}/review-submit`, {
        method: 'POST',
        body: JSON.stringify({ verdict, body }),
      }),
    sendBackRun: (runId, note) =>
      request(target, `/api/runs/${encodeURIComponent(runId)}/send-back`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      }),
    setRunArchived: (runId, archived) =>
      request(target, `/api/runs/${encodeURIComponent(runId)}/archive`, {
        method: 'POST',
        body: JSON.stringify({ archived }),
      }),
    fetchPlan: (planId) => request(target, `/api/plan/${planId}`),
    sendPlanMessage: (planId, text) =>
      request(target, `/api/plan/${planId}/message`, {
        method: 'POST',
        ...jsonBody({ text }),
      }),
    confirmPlan: (planId, proposal) =>
      request(target, `/api/plan/${planId}/confirm`, {
        method: 'POST',
        ...jsonBody({ proposal }),
      }),
    startOverseer: (prompt, opts = {}) =>
      request(target, '/api/overseer', {
        method: 'POST',
        ...jsonBody({
          prompt,
          ...(opts.backend !== undefined ? { backend: opts.backend } : {}),
          ...(opts.model !== undefined ? { model: opts.model } : {}),
          ...(opts.effort !== undefined ? { effort: opts.effort } : {}),
          ...(opts.attachments !== undefined && opts.attachments.length > 0
            ? { attachments: opts.attachments }
            : {}),
        }),
      }),
    getOverseer: (id) => request(target, `/api/overseer/${id}`),
    setOverseerOptions: (id, options) =>
      request(target, `/api/overseer/${id}`, {
        method: 'PATCH',
        ...jsonBody(options),
      }),
    sendOverseerMessage: (conversationId, text, attachments = []) =>
      request(target, `/api/overseer/${conversationId}/message`, {
        method: 'POST',
        ...jsonBody({
          text,
          ...(attachments.length > 0 ? { attachments } : {}),
        }),
      }),
    uploadOverseerAttachments: async (files) => {
      const form = new FormData();
      for (const file of files) form.append('files', file, file.name);
      const body = await request<{ attachments: OverseerAttachment[] }>(
        target,
        '/api/overseer/attachments',
        { method: 'POST', body: form }
      );
      return body.attachments;
    },
    uploadRunAttachments: async (runId, files) => {
      const form = new FormData();
      for (const file of files) form.append('files', file, file.name);
      const body = await request<{ attachments: RunAttachment[] }>(
        target,
        `/api/runs/${encodeURIComponent(runId)}/attachments`,
        { method: 'POST', body: form }
      );
      return body.attachments;
    },
    fetchOverseerAttachment: (attachment) => {
      // `.dispatch/attachments/overseer/<uploadId>/<name>`: the last two segments.
      const [uploadId, name] = attachment.path.split('/').slice(-2);
      return requestBlob(
        target,
        `/api/overseer/attachments/${encodeURIComponent(uploadId)}/${encodeURIComponent(name)}`
      );
    },
    stopOverseer: (conversationId) =>
      request(target, `/api/overseer/${conversationId}/stop`, {
        method: 'POST',
      }),
    editQueuedOverseerMessage: (conversationId, entryId, text) =>
      request(
        target,
        `/api/overseer/${conversationId}/queued/${encodeURIComponent(entryId)}`,
        { method: 'PATCH', ...jsonBody({ text }) }
      ),
    removeQueuedOverseerMessage: (conversationId, entryId) =>
      request(
        target,
        `/api/overseer/${conversationId}/queued/${encodeURIComponent(entryId)}`,
        { method: 'DELETE' }
      ),
    currentOverseer: () => request(target, '/api/overseer/current'),
    judgeOverseerTopic: (conversationId, text) =>
      request(target, `/api/overseer/${conversationId}/topic`, {
        method: 'POST',
        ...jsonBody({ text }),
      }),
    listOverseerGrants: (conversationId) =>
      request(target, `/api/overseer/${conversationId}/grants`),
    revokeOverseerGrant: (conversationId, key) =>
      request(
        target,
        `/api/overseer/${conversationId}/grants/${encodeURIComponent(key)}`,
        { method: 'DELETE' }
      ),
    startMilestone: (milestoneId, opts = {}) =>
      request(target, `/api/milestones/${milestoneId}/dispatch`, {
        method: 'POST',
        ...jsonBody(opts),
      }),
    pauseMilestone: (milestoneId) =>
      request(target, `/api/milestones/${milestoneId}/pause`, {
        method: 'POST',
      }),
    resumeMilestone: (milestoneId, opts = {}) =>
      request(target, `/api/milestones/${milestoneId}/resume`, {
        method: 'POST',
        ...jsonBody(opts),
      }),
    stopMilestone: (milestoneId) =>
      request(target, `/api/milestones/${milestoneId}/stop`, {
        method: 'POST',
      }),
    fetchMilestoneProgress: (milestoneId) =>
      request(target, `/api/milestones/${milestoneId}/progress`),
    fetchAllMilestoneProgress: () =>
      request(target, '/api/milestones/progress'),
    landMilestone: (milestoneId) =>
      request(target, `/api/milestones/${milestoneId}/land`, {
        method: 'POST',
      }),
    fetchMilestoneDiff: (milestoneId) =>
      request(target, `/api/milestones/${milestoneId}/diff`),
    fetchMergeQueue: () => request(target, '/api/merge-queue'),
    getLanding: () => request(target, '/api/landing'),
    createPrWorktree: (number, opts = {}) =>
      request(target, `/api/prs/${number}/worktree`, {
        method: 'POST',
        ...jsonBody(opts),
      }),
    removePrWorktree: (number) =>
      request(target, `/api/prs/${number}/worktree`, { method: 'DELETE' }),
    enqueueMergeQueue: (runId) =>
      request(target, '/api/merge-queue', {
        method: 'POST',
        ...jsonBody({ runId }),
      }),
    enqueueMergeStack: (taskId) =>
      request(target, '/api/merge-queue/stack', {
        method: 'POST',
        ...jsonBody({ taskId }),
      }),
    enqueueMergeReady: () =>
      request(target, '/api/merge-queue/ready', { method: 'POST' }),
    recheckMergeQueue: () =>
      request(target, '/api/merge-queue/recheck', { method: 'POST' }),
    // Through `send()`, not `request()`: the server answers this one with
    // 204 No Content (per the merge queue's REST contract), and `request()`
    // always tries to parse a JSON body on success, which throws on an empty
    // 204 body. `send()` still presents the token and throws on non-2xx.
    removeFromMergeQueue: async (runId) => {
      await send(target, `/api/merge-queue/${runId}`, { method: 'DELETE' });
    },
    fetchFindings: (filter = {}) => {
      const params = new URLSearchParams();
      if (filter.taskId !== undefined) params.set('taskId', filter.taskId);
      if (filter.verdict !== undefined) params.set('verdict', filter.verdict);
      if (filter.severity !== undefined) {
        params.set('severity', filter.severity);
      }
      const query = params.size > 0 ? `?${params.toString()}` : '';
      return request(target, `/api/findings${query}`);
    },
    createFinding: (input) =>
      request(target, '/api/findings', { method: 'POST', ...jsonBody(input) }),
    updateFinding: (id, patch) =>
      request(target, `/api/findings/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        ...jsonBody(patch),
      }),
    fetchTaskFindings: (taskId) =>
      request(target, `/api/tasks/${encodeURIComponent(taskId)}/findings`),
    startReview: (taskId, input) =>
      request(target, `/api/tasks/${encodeURIComponent(taskId)}/review`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    startVerification: (taskId, head) =>
      request(target, `/api/tasks/${encodeURIComponent(taskId)}/verify`, {
        method: 'POST',
        ...jsonBody({ head }),
      }),
    fetchTaskVerification: (taskId) =>
      request(target, `/api/tasks/${encodeURIComponent(taskId)}/verification`),
    fetchFixLoop: (taskId) =>
      request(target, `/api/tasks/${encodeURIComponent(taskId)}/fix-loop`),
    fetchFixLoops: () => request(target, '/api/fix-loops'),
    startFixLoop: (taskId) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(taskId)}/fix-loop/start`,
        { method: 'POST' }
      ),
    stopFixLoop: (taskId) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(taskId)}/fix-loop/stop`,
        { method: 'POST' }
      ),
    advanceFixLoop: (taskId, input = {}) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(taskId)}/fix-loop/advance`,
        { method: 'POST', ...jsonBody(input) }
      ),
    adjudicateFinding: (taskId, findingId, input) =>
      request(
        target,
        `/api/tasks/${encodeURIComponent(taskId)}/findings/${encodeURIComponent(findingId)}/adjudicate`,
        { method: 'POST', ...jsonBody(input) }
      ),
    fetchLedger: (filter = {}) => {
      const params = new URLSearchParams();
      if (filter.milestoneId !== undefined) {
        params.set('milestoneId', filter.milestoneId ?? '');
      }
      if (filter.class !== undefined) params.set('class', filter.class);
      const query = params.size > 0 ? `?${params.toString()}` : '';
      return request(target, `/api/ledger${query}`);
    },
    fetchConversation: (subject) =>
      request(
        target,
        `/api/conversations?subject=${encodeURIComponent(subject)}`
      ),
    addChatMessage: (input) =>
      request(target, '/api/conversations', {
        method: 'POST',
        ...jsonBody(input),
      }),
    getImpact: (subject, id) =>
      request(
        target,
        `/api/impact?${new URLSearchParams({ subject, id }).toString()}`
      ),
    // Agent-communication bus — packages/server/src/messaging/routes.ts is
    // the source of truth for these request/response shapes.
    sendMessage: (input, opts) => {
      const headers: Record<string, string> = {
        'content-type': 'application/json',
      };
      if (opts?.idempotencyKey !== undefined) {
        headers['Idempotency-Key'] = opts.idempotencyKey;
      }
      return request(target, '/api/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify(
          opts?.continueThread === true
            ? { ...input, continueThread: true }
            : input
        ),
      });
    },
    getConversation: (query) => {
      const params = new URLSearchParams();
      if (query.with !== undefined) params.set('with', query.with);
      if (query.about !== undefined) params.set('about', query.about);
      if (query.before !== undefined) params.set('before', query.before);
      if (query.limit !== undefined) params.set('limit', String(query.limit));
      return request(target, `/api/conversations?${params.toString()}`);
    },
    getMessage: (id) => request(target, `/api/messages/${id}`),
    replyToMessage: (id, input) =>
      request(target, `/api/messages/${id}/reply`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    waitForAnswer: (id, opts = {}) =>
      request(
        target,
        `/api/messages/${id}/answer${opts.wait === true ? '?wait=1' : ''}`
      ),
    getThread: (id) => request(target, `/api/threads/${id}`),
    getTaskPresence: (taskId) =>
      request(target, `/api/team/presence?task=${encodeURIComponent(taskId)}`),
    listRecentThreads: (limit, opts = {}) => {
      const params = new URLSearchParams();
      if (limit !== undefined) params.set('limit', String(limit));
      if (opts.about !== undefined) params.set('about', opts.about);
      const qs = params.size > 0 ? `?${params.toString()}` : '';
      return request(target, `/api/threads${qs}`);
    },
    getMailbox: (address, states) => {
      const params = new URLSearchParams();
      if (address !== undefined) params.set('address', address);
      if (states !== undefined && states.length > 0) {
        params.set('state', states.join(','));
      }
      const qs = params.size > 0 ? `?${params.toString()}` : '';
      return request(target, `/api/mailbox${qs}`);
    },
    markDeliveryRead: (id) =>
      request(target, `/api/deliveries/${id}/read`, { method: 'POST' }),
    listChannels: (opts = {}) =>
      request(
        target,
        opts.member === 'me' ? '/api/channels?member=me' : '/api/channels'
      ),
    // Uses send(), not request(): the server answers 204 with no JSON body,
    // which request() would fail to parse.
    joinChannel: async (name, member) => {
      await send(target, `/api/channels/${encodeURIComponent(name)}/members`, {
        method: 'POST',
        ...jsonBody(member !== undefined ? { member } : {}),
      });
    },
    leaveChannel: async (name, member) => {
      const path =
        member !== undefined
          ? `/api/channels/${encodeURIComponent(name)}/members/${encodeURIComponent(member)}`
          : `/api/channels/${encodeURIComponent(name)}/members`;
      await send(target, path, { method: 'DELETE' });
    },
    listAgentRoster: () => request(target, '/api/agents/roster'),
    approveAgent: (address) =>
      request(target, `/api/agents/${encodeURIComponent(address)}/approve`, {
        method: 'POST',
      }),
    revokeAgent: (address) =>
      request(target, `/api/agents/${encodeURIComponent(address)}/revoke`, {
        method: 'POST',
      }),
    muteAgent: (address, muted) =>
      request(
        target,
        `/api/agents/${encodeURIComponent(address)}/${muted ? 'mute' : 'unmute'}`,
        { method: 'POST' }
      ),
    openDecisions: () => request(target, '/api/decisions/open'),
    listMemory: (q = {}) =>
      request(
        target,
        `/api/memory${queryString({ scope: q.scope, kind: q.kind, state: q.state, taskId: q.taskId, origin: q.origin, trust: q.trust, limit: q.limit })}`
      ),
    searchMemory: (q) =>
      request(
        target,
        `/api/memory/search${queryString({ q: q.query, scope: q.scope, kind: q.kind, includeStale: q.includeStale, includeRetired: q.includeRetired, limit: q.limit })}`
      ),
    getMemory: (ref) =>
      request(target, `/api/memory/${encodeURIComponent(ref)}`),
    memoryIndex: (q) =>
      request(
        target,
        `/api/memory/index${queryString('taskId' in q ? { taskId: q.taskId } : { runId: q.runId })}`
      ),
    memoryRecalls: (runId) =>
      request(target, `/api/memory/recalls${queryString({ runId })}`),
    memoryHealth: () => request(target, '/api/memory/health'),
    importLedger: (opts = {}) =>
      request(
        target,
        `/api/memory/import/ledger${opts.dryRun === true ? '?dryRun=1' : ''}`,
        { method: 'POST' }
      ),
    importClaude: (opts = {}) =>
      request(
        target,
        `/api/memory/import/claude${queryString({
          from: opts.from,
          none: opts.none === true ? true : undefined,
          dryRun: opts.dryRun === true ? true : undefined,
        })}`,
        { method: 'POST' }
      ),
    saveMemory: (input, opts) =>
      request(target, '/api/memory', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(opts?.idempotencyKey === undefined
            ? {}
            : { 'Idempotency-Key': opts.idempotencyKey }),
        },
        body: JSON.stringify(input),
      }),
    retireMemory: (ref, reason) =>
      request(target, `${memoryPath(ref)}/retire`, {
        method: 'POST',
        ...jsonBody({ reason }),
      }),
    undoMemory: (ref) =>
      request(target, `${memoryPath(ref)}/undo`, { method: 'POST' }),
    confirmMemory: (ref) =>
      request(target, `${memoryPath(ref)}/confirm`, { method: 'POST' }),
    pinMemory: (ref, pinned) =>
      request(target, `${memoryPath(ref)}/${pinned ? 'pin' : 'unpin'}`, {
        method: 'POST',
      }),
    promoteMemory: (ref, scope) =>
      request(target, `${memoryPath(ref)}/promote`, {
        method: 'POST',
        ...jsonBody({ scope }),
      }),
    memoryProjectKeys: () => request(target, '/api/memory/rehome'),
    rehomeMemory: (from) =>
      request(target, '/api/memory/rehome', {
        method: 'POST',
        body: JSON.stringify({ from }),
      }),
    deleteMemory: async (ref) => {
      await send(target, memoryPath(ref), { method: 'DELETE' });
    },
    listMemoryProposals: (state) =>
      request(target, `/api/memory/proposals${queryString({ state })}`),
    getMemoryProposal: (id) =>
      request(target, `/api/memory/proposals/${encodeURIComponent(id)}`),
    memoryActivity: (since) =>
      request(target, `/api/memory/activity${queryString({ since })}`),
    memoryIdentity: () => request(target, '/api/memory/identity'),
    startMemoryLink: (opts = {}) =>
      request(target, '/api/memory/link', {
        method: 'POST',
        ...jsonBody(opts.fresh === true ? { fresh: true } : {}),
      }),
    completeMemoryLink: (code) =>
      request(target, `/api/memory/link/${encodeURIComponent(code)}`, {
        method: 'POST',
      }),
    listIngestProblems: () => request(target, '/api/memory/ingest-problems'),
    acceptIngestProblem: (id) =>
      request(
        target,
        `/api/memory/ingest-problems/${encodeURIComponent(id)}/accept`,
        { method: 'POST' }
      ),
    // Docs — packages/server/src/docs/routes.ts. Flags go as `1` only when
    // true, since the routes read anything else as false.
    listDocs: (params = {}) => {
      const q = new URLSearchParams();
      if (params.taskId !== undefined) q.set('taskId', params.taskId);
      if (params.scope !== undefined) q.set('scope', params.scope);
      if (params.status !== undefined) q.set('status', params.status);
      if (params.unreviewed === true) q.set('unreviewed', '1');
      if (params.conflicted === true) q.set('conflicted', '1');
      if (params.q !== undefined && params.q !== '') q.set('q', params.q);
      if (params.includeArchived === true) q.set('includeArchived', '1');
      if (params.unlinked === true) q.set('unlinked', '1');
      if (params.limit !== undefined) q.set('limit', String(params.limit));
      if (params.offset !== undefined) q.set('offset', String(params.offset));
      const qs = q.toString();
      return request(target, `/api/docs${qs === '' ? '' : `?${qs}`}`);
    },
    getDoc: (ref, opts = {}) => {
      const q = new URLSearchParams();
      if (opts.rev !== undefined) q.set('rev', String(opts.rev));
      if (opts.section !== undefined) q.set('section', opts.section);
      if (opts.offset !== undefined) q.set('offset', String(opts.offset));
      if (opts.page === true) q.set('page', '1');
      const qs = q.toString();
      return request(target, `${docPath(ref)}${qs === '' ? '' : `?${qs}`}`);
    },
    createDoc: (input) =>
      request(target, '/api/docs', { method: 'POST', ...jsonBody(input) }),
    saveDocBody: async (ref, input) => {
      const res = await send(
        target,
        `${docPath(ref)}/body`,
        { method: 'PUT', ...jsonBody(input) },
        [409]
      );
      if (res.status !== 409) {
        return { ok: true, result: (await res.json()) as DocSaveResult };
      }
      const body: unknown = await res.json().catch(() => null);
      if (isDocConflict(body)) return { ok: false, conflict: body };
      throw apiError(409, body);
    },
    editDoc: (ref, input) =>
      request(target, `${docPath(ref)}/edit`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    renameDoc: (ref, slug) =>
      request(target, docPath(ref), { method: 'PATCH', ...jsonBody({ slug }) }),
    setDocStatus: (ref, status) =>
      request(target, `${docPath(ref)}/status`, {
        method: 'POST',
        ...jsonBody({ status }),
      }),
    markDocReviewed: (ref) =>
      request(target, `${docPath(ref)}/reviewed`, { method: 'POST' }),
    sealDoc: (ref) =>
      request(target, `${docPath(ref)}/seal`, { method: 'POST' }),
    revertDoc: (ref, rev) =>
      request(target, `${docPath(ref)}/revert`, {
        method: 'POST',
        ...jsonBody({ rev }),
      }),
    promoteDoc: (ref) =>
      request(target, `${docPath(ref)}/promote`, { method: 'POST' }),
    shareDocToLinear: (ref) =>
      request(target, `${docPath(ref)}/share-linear`, { method: 'POST' }),
    uploadDocAsset: (ref, bytes) =>
      request(target, `${docPath(ref)}/assets`, {
        method: 'POST',
        // The daemon takes images only as raw octet-stream bytes.
        headers: { 'content-type': 'application/octet-stream' },
        // A copy, so its buffer is a plain ArrayBuffer fetch accepts.
        body: bytes instanceof Blob ? bytes : new Uint8Array(bytes),
      }),
    fetchDocAsset: (ref, name) =>
      requestBlob(target, `${docPath(ref)}/assets/${encodeURIComponent(name)}`),
    publishDoc: (ref, input) =>
      request(target, `${docPath(ref)}/publish`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    // send(), not request(): the server answers 204 with no body.
    deleteDoc: async (ref) => {
      await send(target, docPath(ref), { method: 'DELETE' });
    },
    listDocRevisions: (ref, page = {}) => {
      const q = new URLSearchParams();
      if (page.before !== undefined) q.set('before', String(page.before));
      if (page.limit !== undefined) q.set('limit', String(page.limit));
      const qs = q.toString();
      return request(
        target,
        `${docPath(ref)}/revisions${qs === '' ? '' : `?${qs}`}`
      );
    },
    getDocRevision: (ref, rev) =>
      request(
        target,
        `${docPath(ref)}/revisions/${encodeURIComponent(String(rev))}`
      ),
    diffDoc: (ref, from, to) =>
      request(
        target,
        `${docPath(ref)}/diff?from=${encodeURIComponent(String(from))}&to=${encodeURIComponent(String(to))}`
      ),
    linkDoc: (ref, input) =>
      request(target, `${docPath(ref)}/links`, {
        method: 'POST',
        ...jsonBody(input),
      }),
    // The route takes the target's type and id as two path segments.
    unlinkDoc: (ref, link) => {
      const colon = link.indexOf(':');
      return request(
        target,
        `${docPath(ref)}/links/${encodeURIComponent(link.slice(0, colon))}/${encodeURIComponent(link.slice(colon + 1))}`,
        { method: 'DELETE' }
      );
    },
    docsLinking: (link) =>
      request(
        target,
        `/api/docs/links?${new URLSearchParams({ target: link }).toString()}`
      ),
    searchDocs: (q, opts = {}) => {
      const params = new URLSearchParams({ q });
      if (opts.scope !== undefined) params.set('scope', opts.scope);
      if (opts.includeArchived === true) params.set('includeArchived', '1');
      if (opts.limit !== undefined) params.set('limit', String(opts.limit));
      return request(target, `/api/docs/search?${params.toString()}`);
    },
    docsHealth: () => request(target, '/api/docs/health'),
    listDocProposals: (params = {}) => {
      const query = new URLSearchParams();
      if (params.doc !== undefined) query.set('doc', params.doc);
      if (params.state !== undefined)
        query.set('state', params.state.join(','));
      const qs = query.toString();
      return request(target, `/api/docs/proposals${qs === '' ? '' : `?${qs}`}`);
    },
    getDocProposal: (rev) =>
      request(target, `/api/docs/proposals/${encodeURIComponent(rev)}`),
    a2aListener: () => request(target, '/api/a2a/listener'),
    setA2AListener: (settings) =>
      request(target, '/api/a2a/listener', {
        method: 'PUT',
        ...jsonBody(settings),
      }),
    disableA2AListener: () =>
      request(target, '/api/a2a/listener', { method: 'DELETE' }),
    setA2AStandalone: (enabled) =>
      request(target, '/api/a2a/listener/standalone', {
        method: 'PUT',
        ...jsonBody({ enabled }),
      }),
    a2aCard: () => request(target, '/api/a2a/card'),
    a2aClients: () => request(target, '/api/a2a/clients'),
    addA2AClient: (input) =>
      request(target, '/api/a2a/clients', {
        method: 'POST',
        ...jsonBody(input),
      }),
    rotateA2AClient: (name) =>
      request(target, `/api/a2a/clients/${encodeURIComponent(name)}/rotate`, {
        method: 'POST',
      }),
    a2aTasks: (client) =>
      request(
        target,
        client === undefined
          ? '/api/a2a/tasks'
          : `/api/a2a/tasks?${new URLSearchParams({ client }).toString()}`
      ),
    declineA2ATask: (id, reason) =>
      request(target, `/api/a2a/tasks/${encodeURIComponent(id)}/decline`, {
        method: 'POST',
        ...jsonBody(reason === undefined ? {} : { reason }),
      }),
    a2aPeers: () => request(target, '/api/a2a/peers'),
    addA2APeer: (input) =>
      request(target, '/api/a2a/peers', { method: 'POST', ...jsonBody(input) }),
    refreshA2APeer: (alias) =>
      request(target, `/api/a2a/peers/${encodeURIComponent(alias)}/refresh`, {
        method: 'POST',
      }),
    setA2APeerEnabled: (alias, enabled, token) =>
      request(
        target,
        `/api/a2a/peers/${encodeURIComponent(alias)}/${enabled ? 'enable' : 'disable'}`,
        {
          method: 'POST',
          ...jsonBody(token === undefined ? {} : { token }),
        }
      ),
    // send(), not request(): the daemon answers 204 with no body.
    removeA2APeer: async (alias) => {
      await send(target, `/api/a2a/peers/${encodeURIComponent(alias)}`, {
        method: 'DELETE',
      });
    },
    createA2APairing: (input) =>
      request(target, '/api/a2a/pairings', {
        method: 'POST',
        ...jsonBody(input),
      }),
    acceptA2APairing: (input) =>
      request(target, '/api/a2a/pairings/accept', {
        method: 'POST',
        ...jsonBody(input),
      }),
    a2aPairings: () => request(target, '/api/a2a/pairings'),
    a2aLinks: () => request(target, '/api/a2a/links'),
    cancelA2APairing: async (id) => {
      await send(target, `/api/a2a/pairings/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    upgradeA2APeer: (alias, confirmFingerprint, client) =>
      request(target, `/api/a2a/peers/${encodeURIComponent(alias)}/upgrade`, {
        method: 'POST',
        ...jsonBody({
          confirmFingerprint,
          ...(client === undefined ? {} : { client }),
        }),
      }),
    a2aKeys: () => request(target, '/api/a2a/keys'),
    rotateA2AKey: (compromised) =>
      request(target, '/api/a2a/keys/rotate', {
        method: 'POST',
        ...jsonBody(compromised ? { compromised: true } : {}),
      }),
    fetchWorkspaceTree: (path, scope = {}) =>
      request(target, `/api/files/tree?${workspaceQuery(path, scope)}`),
    fetchWorkspaceFile: (path, scope = {}) =>
      request(target, `/api/files/read?${workspaceQuery(path, scope)}`),
    saveWorkspaceFile: (path, text, scope = {}) =>
      request(target, '/api/files/write', {
        method: 'POST',
        ...jsonBody({
          path,
          text,
          ...(scope.runId == null ? {} : { runId: scope.runId }),
        }),
      }),
    workspaceFileUrl: (path, scope = {}) =>
      `${baseUrl}/api/files/raw?${workspaceQuery(path, scope)}`,
    workspaceDownloadUrl: async (path, scope = {}) => {
      const { ticket } = await request<{ ticket: string; expiresAt: string }>(
        target,
        '/api/files/download-ticket',
        {
          method: 'POST',
          ...jsonBody({
            path,
            ...(scope.runId == null ? {} : { runId: scope.runId }),
          }),
        }
      );
      return `${baseUrl}/api/files/raw?${new URLSearchParams({ ticket }).toString()}`;
    },
    fetchWorkspaceBlob: (path, scope = {}) =>
      requestBlob(
        target,
        `/api/files/raw?${workspaceQuery(path, scope)}`,
        scope.signal === undefined ? undefined : { signal: scope.signal }
      ),
    searchWorkspace: (query, scope = {}) => {
      const params = new URLSearchParams({ q: query });
      if (scope.runId != null) params.set('runId', scope.runId);
      if (scope.limit !== undefined) params.set('limit', String(scope.limit));
      return request(target, `/api/files/search?${params.toString()}`);
    },
    navigateBrowser: (id, url) =>
      request(target, `/api/browser/${encodeURIComponent(id)}/navigate`, {
        method: 'POST',
        ...jsonBody({ url }),
      }),
    browserClick: async (id, selector) => {
      await request(target, `/api/browser/${encodeURIComponent(id)}/click`, {
        method: 'POST',
        ...jsonBody({ selector }),
      });
    },
    browserFill: async (id, selector, value) => {
      await request(target, `/api/browser/${encodeURIComponent(id)}/fill`, {
        method: 'POST',
        ...jsonBody({ selector, value }),
      });
    },
    browserEvaluate: (id, expression) =>
      request(target, `/api/browser/${encodeURIComponent(id)}/evaluate`, {
        method: 'POST',
        ...jsonBody({ expression }),
      }),
    browserScreenshot: (id) =>
      request(target, `/api/browser/${encodeURIComponent(id)}/screenshot`),
    browserPickResult: (id) =>
      request(target, `/api/browser/${encodeURIComponent(id)}/pick`),
    fetchTerminals: () => request(target, '/api/terminals'),
    fetchTerminal: (id) =>
      request(target, `/api/terminals/${encodeURIComponent(id)}`),
    createTerminal: (input = {}) =>
      request(target, '/api/terminals', { method: 'POST', ...jsonBody(input) }),
    fetchTerminalOutput: (id, since) =>
      request(
        target,
        `/api/terminals/${encodeURIComponent(id)}/output?since=${since}`
      ),
    sendTerminalInput: async (id, data) => {
      await request(target, `/api/terminals/${encodeURIComponent(id)}/input`, {
        method: 'POST',
        ...jsonBody({ data }),
      });
    },
    resizeTerminal: (id, cols, rows) =>
      request(target, `/api/terminals/${encodeURIComponent(id)}/resize`, {
        method: 'POST',
        ...jsonBody({ cols, rows }),
      }),
    closeTerminal: async (id) => {
      await request(target, `/api/terminals/${encodeURIComponent(id)}/close`, {
        method: 'POST',
        ...jsonBody({}),
      });
    },
    removeTerminal: async (id) => {
      await request(target, `/api/terminals/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    wsUrl: () => wsUrl(baseUrl, target.token),
    connectEvents: (onChange, options) =>
      connectEvents(baseUrl, onChange, { token: target.token, ...options }),
  };
}

// A federation route's POST with its JSON body.
function teamPost<T>(
  target: ApiTarget,
  path: string,
  body: object
): Promise<T> {
  return request(target, path, { method: 'POST', body: JSON.stringify(body) });
}

// A roster action on one replica's key, the replica percent-encoded.
function rosterPath(replica: string, action: string): string {
  return `/api/team/keys/${encodeURIComponent(replica)}/${action}`;
}

// How long a team action waits for the daemon to come back with board sync on.
const SHARING_RESTART_WAIT_MS = 90_000;

/**
 * Team start and join on a daemon with board sync off, or syncing somewhere
 * other than the team: it turns sync on (or moves it), answers `restarting`,
 * and comes back on the same port with the same tokens. This waits for sync
 * to be on and sends the same request again, for as long as the daemon still
 * answers `restarting`, so it stays one action for the person.
 */
async function afterSharingRestart<T>(
  target: ApiTarget,
  send: () => Promise<T>
): Promise<T> {
  let answer = await send();
  const until = Date.now() + SHARING_RESTART_WAIT_MS;
  while ((answer as { code?: unknown }).code === 'restarting') {
    if (Date.now() >= until)
      throw new Error(
        'Turned on team sync, but Dispatch did not come back within 90s. Check it is running, then try again.'
      );
    await new Promise((resolve) => setTimeout(resolve, 250));
    try {
      const sync = await request<{ enabled?: boolean }>(
        target,
        '/api/board-sync'
      );
      if (sync.enabled === true) answer = await send();
    } catch {
      // Down while it restarts; ask again.
    }
  }
  return answer;
}
