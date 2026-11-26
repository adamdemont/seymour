// Seymour's words, English (US): one part of the catalog, loaded with the screens that
// show it rather than in the first download (app/words.js). Home's Today's briefing
// (app/Briefing.jsx).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'frame.brief.nothing': 'Nothing new to read since the last one.',
  'frame.brief.tasks': { one: 'One task for today', other: '{n} tasks for today' },
  'frame.brief.noTasks': 'No tasks for today',
  'frame.brief.events': { one: 'One event today', other: '{n} events today' },
  'frame.brief.noEvents': 'Nothing on today',
  'frame.brief.end': 'That’s today’s briefing.',
  'frame.brief.finish': 'Done: mark these read',
  'frame.brief.finishEmpty': 'Done',
  'frame.brief.finished': 'Briefing done. The next one starts from here.',
  'frame.brief.done': 'You’ve read today’s briefing. There’s a new one tomorrow.',
  'frame.brief.again': 'What’s new since',
};
