// Sleep: the diary, tonight, what helps, children, breathing and the machine, the bedroom, new hours and the clinic page.
import * as AtHome from '../core/household.js';
import { startWith } from './start.js';
import { SLEEP } from './sleep.js';
import { SLEEPING } from './sleeping.js';
import { NIGHT_FEEDS } from './night-feeds.js';

const ME = [['PersonID', 'me'], ['IsLeftOut', 'isnt', 1]];
export default startWith({
  code: 'F07', icon: 'moon',
  blurb: 'How everyone sleeps, what helps, and a kinder tonight.',
  glance: [
    { label: 'Tonight', kind: 'tool', tool: 'bedtime' },
    { label: 'Lately', kind: 'tool', tool: 'trend' },
    { label: 'The house', kind: 'tool', tool: 'household' },
    { label: 'Sleep machine', kind: 'tool', tool: 'machine' },
  ],
  tabs: [
    { id: 'diary', name: 'Diary', blocks: [
      { tool: 'diary' },
      { tool: 'trend' },
      { name: 'Nights, newest first', table: 'SleepLog', view: 'table', sort: 'SleepDate down', where: ME, show: ['SleepKind', 'HoursSlept', 'Rested', 'MinutesToFallAsleep', 'AwakeMinutes', 'SnoringLevel', 'Notes'], addName: 'night' },
      { name: 'Awake in the night', table: 'SleepWakings', view: 'table', sort: 'WokeAt down', show: ['WokeAt', 'MinutesAwake', 'SettledHow', 'SettledByPersonID'], addName: 'waking' },
    ] },
    { id: 'tonight', name: 'Tonight', blocks: [
      { tool: 'bedtime' },
      { tool: 'wind-down' },
      { tool: 'caffeine' },
      { tool: 'sounds' },
      { name: 'Sounds on this device', table: 'SleepSounds', view: 'cards', sort: 'IsFavorite down', show: ['SoundKind', 'VolumePercent', 'FadeMinutes', 'MixedWithID'], addName: 'sound' },
    ] },
    { id: 'today', name: 'Tired today', blocks: [
      { tool: 'tired-today' },
      { tool: 'nap' },
      { tool: 'easing' },
      { name: 'Naps', table: 'SleepLog', view: 'list', sort: 'SleepDate down', where: [['SleepKind', 'is', 'Nap']], show: ['PersonID', 'SleepDate', 'HoursSlept'], add: { SleepKind: 'Nap' }, addName: 'nap' },
    ] },
    { id: 'helps', name: 'What helps', blocks: [
      { tool: 'what-affects' },
      { name: 'One change at a time', table: 'ChangeTests', view: 'cards', sort: 'StartDate down', where: [['WatchSeries', 'has', 'SleepLog']], show: ['PersonID', 'Status', 'LookBackDate', 'BeforeAverage', 'DuringAverage', 'Result', 'KeepIt'], addName: 'test' },
      { tool: 'bedroom' },
      { name: 'Bedroom checks', table: 'BedroomChecks', view: 'cards', sort: 'CheckedDate down', show: ['CheckedDate', 'TemperatureF', 'LightLevel', 'NoiseLevel', 'FixText', 'NextCheckDate'], addName: 'check' },
      { tool: 'sleep-window' },
      { name: 'Sleep window, week by week', table: 'SleepProgramWeeks', view: 'table', sort: 'StartDate', show: ['StartDate', 'WindowBedText', 'WindowWakeText', 'AverageHoursSlept', 'SleepPercent'], addName: 'week', note: 'The program from last summer. More under Tools: bring in nights from a device.' },
    ] },
    { id: 'house', name: 'Kids and house', for: AtHome.others, why: 'you are the only person here.', blocks: [
      { tool: 'household' },
      { tool: 'child-sleep' },
      { name: 'Everyone\'s hours', table: 'SleepSchedules', view: 'list', sort: 'PersonID', where: [['IsActive', 'isnt', 0]], show: ['PersonID', 'BedTimeText', 'WakeTimeText', 'DaysText', 'GoalHours', 'NightModeOn'], addName: 'schedule' },
      { tool: 'night-mode' },
      { name: 'Everyone else\'s nights', table: 'SleepLog', view: 'list', sort: 'SleepDate down', where: [['PersonID', 'filled']], show: ['PersonID', 'SleepKind', 'SleepDate', 'HoursSlept', 'Notes'], addName: 'night' },
    ] },
    { id: 'breathing', name: 'Snoring and machine', blocks: [
      { tool: 'snoring-check' },
      { tool: 'machine' },
      { tool: 'clinic-diary' },
      { name: 'Machine nights', table: 'SleepMachineNights', view: 'table', sort: 'NightDate down', show: ['NightDate', 'HoursUsed', 'EventsPerHour', 'LeakText', 'MaskFit', 'ProblemText'], addName: 'night' },
    ] },
    { id: 'dreams', name: 'Dreams', blocks: [
      { tool: 'dreams' },
      { name: 'Dream journal', table: 'JournalEntries', view: 'timeline', date: 'EntryDate', where: [['EntryKind', 'is', 'Dream']], show: ['DreamKind', 'Content', 'SleepLogID'], add: false, note: 'Add one with the tool above, so it goes in the locked journal.' },
    ] },
    { id: 'hours', name: 'Shifts and jet lag', blocks: [
      { tool: 'body-clock' },
      { name: 'Plans', table: 'BodyClockPlans', view: 'cards', sort: 'StartDate down', show: ['PersonID', 'Status', 'StartDate', 'EndDate', 'FromBedText', 'ToBedText'], addName: 'plan' },
      { name: 'Day by day', table: 'BodyClockDays', view: 'table', group: 'BodyClockPlanID', sort: 'PlanDate', show: ['PlanDate', 'BedAt', 'WakeAt', 'LightFromAt', 'LightUntilAt', 'NapAt', 'WasFollowed'], addName: 'day' },
    ] },
  ],
  actions: {
    SleepLog: [
      { label: 'Leave this one out', icon: 'eye-off', if: [['IsLeftOut', 'isnt', 1]], do: [{ change: 'row', set: { IsLeftOut: 1 } }] },
      { label: 'Count it again', icon: 'eye', if: [['IsLeftOut', 'is', 1]], do: [{ change: 'row', set: { IsLeftOut: 0 } }] },
      { label: 'I was up in the night', icon: 'moon', if: [['SleepKind', 'is', 'Night']], do: [{ add: 'SleepWakings', set: { SleepLogID: '{row}', Reason: 'No idea' } }] },
    ],
    SleepSchedules: [
      { label: 'Turn night mode on', icon: 'moon-star', if: [['NightModeOn', 'isnt', 1]], do: [{ change: 'row', set: { NightModeOn: 1, HideFeedsAtNight: 1, SilenceReminders: 1 } }] },
      { label: 'Turn night mode off', icon: 'sun', if: [['NightModeOn', 'is', 1]], do: [{ change: 'row', set: { NightModeOn: 0 } }] },
    ],
    ChangeTests: [{ label: 'Stop this test', icon: 'square', if: [['Status', 'in', ['Underway', 'Planned']]], do: [{ change: 'row', set: { Status: 'Stopped' } }] }],
    SleepSounds: [{ label: 'Make it a favorite', icon: 'star', if: [['IsFavorite', 'isnt', 1]], do: [{ change: 'row', set: { IsFavorite: 1 } }] }],
    BedroomChecks: [{ label: 'Make the fix a task', icon: 'list-checks', if: [['FixText', 'filled']], do: [{ add: 'Tasks', set: { Name: 'Bedroom: {FixText}', DueDate: '{today + 7 days}', LifeArea: 'Health' }, about: 'row' }] }],
    SleepMachineNights: [{ label: 'Ask the supplier', icon: 'phone', if: [['MaskFit', 'isnt', 'Good']], do: [{ add: 'Tasks', set: { Name: 'Ask the supplier about the mask: {ProblemText | poor fit}', DueDate: '{today + 1 day}', LifeArea: 'Health' }, about: 'row' }] }],
    BodyClockPlans: [
      { label: 'Start this plan', icon: 'play', if: [['Status', 'is', 'Planned']], do: [{ change: 'row', set: { Status: 'Underway' } }] },
      { label: 'Stop this plan', icon: 'square', if: [['Status', 'in', ['Planned', 'Underway']]], do: [{ change: 'row', set: { Status: 'Stopped' } }] },
    ],
    BodyClockDays: [
      { label: 'Did it', icon: 'check', if: [['WasFollowed', 'isnt', 'Yes']], do: [{ change: 'row', set: { WasFollowed: 'Yes' } }] },
      { label: 'Missed it', icon: 'x', if: [['WasFollowed', 'empty']], do: [{ change: 'row', set: { WasFollowed: 'No' } }] },
    ],
  },
  tools: [...SLEEP, ...SLEEPING, NIGHT_FEEDS],
  features: {
    'F07-01': { s: 'works', go: 'tool:diary', try: 'Your usual times are filled in. Nudge the time you woke, tap how rested you feel, and save. The night changes on the Diary page.' },
    'F07-02': { s: 'works', go: 'tool:trend', try: 'Compare 2 weeks with 4 weeks. See how far short of your goal you are, how much bedtime wanders, and that no night gets a score.' },
    'F07-03': { s: 'works', go: 'tool:bedtime', try: 'Pick a morning with an early first event. Bedtime moves earlier and names the event that set it, but never later than your usual.' },
    'F07-04': { s: 'works', go: 'tool:wind-down', try: 'Type a worry and tomorrow\'s top three, then press "Done for tonight". The worry waits for worry time and the plan is on tomorrow. Try the two-minute version.' },
    'F07-05': { s: 'works', go: 'tool:child-sleep', try: 'Pick Oscar, tap "Fell asleep" and save. Then tap "Woke up": the next nap shows as a range for his age. Newt shows a bad dream Morgan settled.' },
    'F07-06': { s: 'link', go: 'tool:snoring-check', try: 'Pick "Gasping or pauses" and tick sleepy while driving: the safety line comes first. Copy the page for the doctor, or save it as a question.', gap: 'The eight-question screener opens on its official page, and you type the score back.' },
    'F07-07': { s: 'partly', go: 'tool:night-mode', try: 'See the critical medicines that always get through, by name. Untick "Hide feeds and news" and save the change for that schedule.', gap: 'Your choices are saved. The app going dark and quiet by itself at bedtime comes with the real app.' },
    'F07-08': { s: 'partly', go: 'tool:dreams', try: 'See that "elevator" came back in two dreams. Write a dream with a train in it, save, and it joins the Dream journal.', gap: 'Typing works. Speaking a dream into the phone and tagging people come later.' },
    'F07-09': { s: 'partly', go: 'tool:sounds', try: 'Pick "Starship engine hum" to see it mixed with rain. Set the volume to 70 and a safety note appears. Save your mix.', gap: 'The mix, volume and fade are saved. There are no sound files in this preview to play.' },
    'F07-10': { s: 'works', go: 'tool:bedroom', try: 'Set the heat to 66 and the light to Dark: the first fix changes, and the mattress stays last. Save it and the two-week test starts.' },
    'F07-11': { s: 'works', go: 'tool:nap', try: 'Switch from 20 to 90 minutes, then lie down at 17:00. It says a nap that late may cost you tonight.' },
    'F07-12': { s: 'works', go: 'tool:caffeine', try: 'Change the extra drink to 200 mg, or its time to 09:00, and watch the range left at bedtime move. It never says you are fit to drive.' },
    'F07-13': { s: 'works', go: 'tool:what-affects', try: 'See your best and worst nights side by side, with caffeine as the biggest difference. A running test shows its numbers so far. Pick how it went to finish it, then start another.' },
    'F07-14': { s: 'works', go: 'tool:sleep-window', try: 'Pick "Pregnant" and it stops and sends you to a doctor. Pick "None of these" to see a window from your own diary and how last summer went.' },
    'F07-15': { s: 'partly', go: 'tool:import-sleep', try: 'The example adds three nights, fills blanks in two you already have, and leaves out the line it can\'t read. Save, then undo.', gap: 'Pasted text with these columns works. Reading each watch and ring\'s own file comes later.' },
    'F07-16': { s: 'works', go: 'tool:machine', try: 'See Agatha\'s nights against the 21 of 30 that Medicare asks for, from the official figure. Type 6 hours for last night, tap a mask fit and save.' },
    'F07-17': { s: 'works', go: 'tool:household', try: 'See the hours for loud chores. They leave out Morgan\'s sleep after a night shift. Tap "Some" to note snoring kindly.' },
    'F07-18': { s: 'works', go: 'tool:easing', try: 'Type 5 hours for last night and 5.5 for the night before. It lists what could move, one by one, and changes nothing until you say yes.' },
    'F07-19': { s: 'works', go: 'tool:body-clock', try: 'See Morgan\'s move to nights day by day, with light, dim and last coffee. Switch to "A trip" and pick a stop from your trips, or a time zone such as Tokyo.' },
    'F07-20': { s: 'phone', go: 'tab:diary', try: 'Use the diary for now. Nights from a phone will land in the same list, marked with where they came from.', gap: 'Listening for movement and a gentle alarm need the phone app.' },
    'F07-21': { s: 'works', go: 'tool:clinic-diary', try: 'See fourteen nights in the grid clinics know, with averages. Tick "Leave the name off", then copy or print it.' },
    'F07-22': { s: 'works', go: 'tool:tired-today', try: 'See three things that must happen, three small wins and an earlier bedtime. Save, and the tasks that can wait move to tomorrow.' },
  },
});
