// Seymour's words, English (US): one part of the catalog, loaded with the screens that
// show it rather than in the first download (app/words.js). Gentle habits, on a task's page
// and Tasks' Habits list (app/Habit.jsx).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'frame.habit.label': 'Habit',
  'frame.habit.none': 'Not a habit',
  'frame.habit.perWeek': { one: 'Once a week', other: '{n} times a week' },
  'frame.habit.help': 'Mark the days you do it. A skip or a rest day lowers that week’s target by one.',
  'frame.habit.see': 'See your habits',
  'frame.habit.pause': 'Take a break',
  'frame.habit.resume': 'Back from the break',
  'frame.habit.onBreak': 'On a break. Weeks on a break don’t count.',
  'frame.habit.week': 'This week',
  'frame.habit.day': '{day}: {state}',
  'frame.habit.state.none': 'not marked',
  'frame.habit.state.Done': 'done',
  'frame.habit.state.Skip': 'skipped',
  'frame.habit.state.Rest': 'rest day',
  'frame.habit.state.later': 'not yet',
  'frame.habit.thisWeek': '{done} of {need} this week',
  'frame.habit.keptWeek': { one: 'Kept this week: done once', other: 'Kept this week: done {n} times' },
  'frame.habit.doneToday': 'Done today',
  'frame.habit.skipToday': 'Skip today',
  'frame.habit.restToday': 'Rest day',
  'frame.habit.kept': 'Weeks kept: {kept} of the last {of}',
  'frame.habit.firstWeek': 'Your first week. How it’s going shows once it’s over.',
};
