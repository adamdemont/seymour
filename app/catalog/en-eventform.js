// Seymour's words, English (US): one part of the catalog, loaded with the screens that
// show it rather than in the first download (app/words.js). An event you add yourself, or
// change after (app/EventForm.jsx).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'frame.eventForm.words': 'Describe it',
  'frame.eventForm.wordsPlaceholder': 'Describe it: Dinner with Sam Friday 7-9pm at Luigi’s',
  'frame.eventForm.fill': 'Fill in',
  'frame.eventForm.read.filled': 'Filled in below. Check it, then add it.',
  'frame.eventForm.read.noDay': 'No day in that. Choose one below.',
  'frame.eventForm.title': 'What it is',
  'frame.eventForm.date': 'Day',
  'frame.eventForm.allDay': 'All day',
  'frame.eventForm.start': 'Starts',
  'frame.eventForm.startHint': 'No time makes it all day.',
  'frame.eventForm.end': 'Ends',
  'frame.eventForm.place': 'Where',
  'frame.eventForm.repeat': 'Repeats',
  'frame.eventForm.repeat.none': 'Doesn’t repeat',
  'frame.eventForm.repeat.DAILY': 'Every day',
  'frame.eventForm.repeat.WEEKLY': 'Every week',
  'frame.eventForm.repeat.MONTHLY': 'Every month',
  'frame.eventForm.repeat.YEARLY': 'Every year',
  'frame.eventForm.notes': 'Notes',
  'frame.eventForm.cancel': 'Cancel',
  'frame.eventForm.add': 'Add event',
  'frame.eventForm.save': 'Save changes',
  'frame.eventForm.error.title': 'Give it a name.',
  'frame.eventForm.error.date': 'Choose the day.',
  'frame.eventForm.error.time': 'Use a time like 9:30 AM.',
  'frame.eventForm.error.endBeforeStart': 'It ends before it starts.',
};
