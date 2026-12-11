import type { ImageSourcePropType } from 'react-native';

import bookText from '../assets/icons/book-text.png';
import botActive from '../assets/icons/bot-active.png';
import bot from '../assets/icons/bot.png';
import gitMergeActive from '../assets/icons/git-merge-active.png';
import gitMerge from '../assets/icons/git-merge.png';
import historyActive from '../assets/icons/history-active.png';
import history from '../assets/icons/history.png';
import inboxActive from '../assets/icons/inbox-active.png';
import inbox from '../assets/icons/inbox.png';
import lifeBuoy from '../assets/icons/life-buoy.png';
import listTodo from '../assets/icons/list-todo.png';
import milestone from '../assets/icons/milestone.png';
import rotateCcw from '../assets/icons/rotate-ccw.png';
import settingsActive from '../assets/icons/settings-active.png';
import settings from '../assets/icons/settings.png';
import share from '../assets/icons/share.png';
import squareKanban from '../assets/icons/square-kanban.png';

// The app's icons: the Lucide icons the desktop uses (lucide.dev, ISC), as
// black PNGs at 1x/2x/3x so the app needs no SVG library or native rebuild.
// Whatever draws one sets tintColor to colour it.

/** A tab's icon at two weights: iOS draws the selected tab heavier, and
 *  Lucide has no filled set, so the selected one is a bolder stroke (2.5
 *  against 1.75) rather than a fill. */
export interface TabGlyph {
  idle: ImageSourcePropType;
  active: ImageSourcePropType;
}

export const TAB_ICONS = {
  needsYou: { idle: inbox, active: inboxActive },
  runs: { idle: history, active: historyActive },
  overseer: { idle: bot, active: botActive },
  review: { idle: gitMerge, active: gitMergeActive },
  settings: { idle: settings, active: settingsActive },
} satisfies Record<string, TabGlyph>;

/** Glyphs for rows in a list, drawn inside a tinted tile. */
export const ROW_ICONS = {
  tasks: listTodo,
  board: squareKanban,
  milestones: milestone,
  docs: bookText,
  help: lifeBuoy,
  share,
  reset: rotateCcw,
} satisfies Record<string, ImageSourcePropType>;
