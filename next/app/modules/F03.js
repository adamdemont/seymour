// Fitness: the week in minutes, the log, the exercise library, programs, therapy, progress, going outside, gear and friends.
import { startWith } from './start.js';
import { live } from './health-with.js';
import { DO } from './fit-do.js';
import { SEE } from './fit-see.js';

export default startWith({
  code: 'F03', icon: 'dumbbell',
  blurb: 'Move a little more, skip what hurts, and see it add up.',
  glance: [
    { label: 'Active minutes', kind: 'tool', tool: 'active-week' },
    { label: 'Next session', kind: 'next', table: 'ProgramDays', field: 'PlannedDate', where: [['FitnessProgramID.PersonID', 'me'], ['Status', 'notin', ['Done', 'Skipped']]] },
    { label: 'Next weights', kind: 'tool', tool: 'next-weights' },
    { label: 'This week', kind: 'tool', tool: 'training-load' },
  ],
  tabs: [
    { id: 'week', name: 'This week', blocks: [
      { tool: 'active-week' },
      { tool: 'quick-session' },
      { name: 'Coming up', table: 'ProgramDays', view: 'list', sort: 'PlannedDate', where: [['PlannedDate', 'within', [0, 14]], ['Status', 'notin', ['Done', 'Skipped']]], show: ['PlannedDate', 'SessionType', 'TargetMinutes', 'TargetMiles', 'Status'], addName: 'session' },
      { tool: 'desk-breaks' },
    ] },
    { id: 'log', name: 'Log', blocks: [
      { tool: 'log-it' },
      { tool: 'repeat-last' },
      { name: 'Everything we did', table: 'Workouts', view: 'timeline', date: 'StartedAt', show: ['PersonID', 'DurationMinutes', 'DistanceMiles', 'Effort'], where: [['WorkoutType', 'isnt', 'Physical therapy']], addName: 'workout' },
    ] },
    { id: 'exercises', name: 'Exercises', blocks: [
      { tool: 'find-exercise' },
      { tool: 'other-ways' },
      { name: 'My notes and settings', table: 'MyExercises', view: 'cards', sort: 'IsFavorite down', show: ['PinnedNote', 'SetupText', 'UsualRestSeconds', 'StepPounds', 'IsHidden'], addName: 'note' },
      { name: 'The whole library', table: 'FitnessExercises', view: 'list', group: 'ExerciseType', sort: 'Name', show: ['Difficulty', 'IsSeated', 'IsQuiet', 'IsMine'], addName: 'move of your own', add: { IsMine: 1 } },
    ] },
    { id: 'programs', name: 'Programs', blocks: [
      { name: 'Ours', table: 'FitnessPrograms', view: 'cards', sort: 'Status', where: [['IsBuiltIn', 'isnt', 1]], show: ['PersonID', 'ProgramKind', 'Status', 'DaysPerWeek', 'EventDate', 'Notes'], addName: 'program' },
      { tool: 'start-a-program' },
      { tool: 'missed-a-day' },
      { tool: 'plan-to-event' },
      { name: 'The plan on a calendar', table: 'ProgramDays', view: 'calendar', date: 'PlannedDate', where: [['PlannedDate', 'filled']], show: ['SessionType', 'TargetMinutes', 'Status'], addName: 'session' },
      { tool: 'easy-return' },
      { name: 'Starters', table: 'FitnessPrograms', view: 'cards', sort: 'Name', where: [['IsBuiltIn', 'is', 1]], show: ['Goal', 'MadeFor', 'DaysPerWeek', 'MinutesPerSession'], add: false },
    ] },
    { id: 'therapy', name: 'Therapy and aches', blocks: [
      { tool: 'therapy-round' },
      { tool: 'therapy-report' },
      { tool: 'sore-spot' },
      { name: 'What hurts, and what healed', table: 'BodyLimits', view: 'cards', sort: 'IsActive down', show: ['PersonID', 'BodySide', 'SinceDate', 'AvoidText', 'SeenBy', 'IsActive'], addName: 'sore place' },
      { tool: 'falls-check' },
      { tool: 'guided' },
    ] },
    { id: 'progress', name: 'Progress', blocks: [
      { tool: 'next-weights' },
      { tool: 'bests' },
      { tool: 'training-load' },
      { name: 'Active minutes by day', table: 'DailyActivity', view: 'chart', date: 'ActivityDate', chart: 'line', amount: 'ActiveMinutes', add: false, where: [['IsLeftOut', 'isnt', 1]] },
      { tool: 'then-and-now' },
      { tool: 'my-zones' },
      { name: 'Typed bests and firsts', table: 'FitnessBests', view: 'list', sort: 'BestDate down', show: ['PersonID', 'BestType', 'Value', 'Unit', 'BestDate'], addName: 'best' },
    ] },
    { id: 'outside', name: 'Outside', blocks: [
      { tool: 'best-window' },
      { tool: 'places-to-move' },
      { tool: 'read-a-route' },
    ] },
    { id: 'gear', name: 'Gym and gear', blocks: [
      { tool: 'gym-cost' },
      { tool: 'plates' },
      { tool: 'shoes' },
      { name: 'What I have, and where', table: 'MyFitnessEquipment', view: 'list', group: 'KeptWhere', show: ['WeightPounds', 'Quantity', 'IsPlate', 'Notes'], addName: 'piece of equipment' },
    ] },
    { id: 'together', name: 'Friends and files', blocks: [
      { tool: 'challenge' },
      { tool: 'read-a-file' },
      { name: 'Where the numbers come from', table: 'HealthDataSources', view: 'cards', sort: 'Priority', show: ['PersonID', 'Priority', 'ReadsSteps', 'ReadsWorkouts', 'ReadsSleep', 'LastReadAt', 'IsOn'], addName: 'source', note: 'The lowest number wins when two sources overlap. Live phone data waits for the phone app.' },
      { tool: 'coach-draft' },
    ] },
  ],
  actions: {
    Workouts: [
      { label: 'Same again today', icon: 'copy', do: [{ add: 'Workouts', set: { PersonID: '{PersonID}', Name: '{Name}', WorkoutType: '{WorkoutType}', DurationMinutes: '{DurationMinutes}', DistanceMiles: '{DistanceMiles}', Effort: '{Effort}', EffortRating: '{EffortRating}', StartedAt: '{today}', EstablishmentID: '{EstablishmentID}', IsIndoor: '{IsIndoor}' } }] },
      { label: 'It was harder than that', icon: 'flame', if: [['Effort', 'is', 'Moderate']], do: [{ change: 'row', set: { Effort: 'Vigorous' } }] },
    ],
    ProgramDays: [
      { label: 'Did it today', icon: 'circle-check', if: [['Status', 'notin', ['Done', 'Skipped']], ['PlannedDate', 'filled']], do: [{ add: 'Workouts', set: { PersonID: '{FitnessProgramID.PersonID}', Name: '{Name}', WorkoutType: 'Other', StartedAt: '{today}', DurationMinutes: '{TargetMinutes}', DistanceMiles: '{TargetMiles}', Effort: 'Moderate', ProgramDayID: '{row}' } }, { change: 'row', set: { Status: 'Done' } }] },
      { label: 'Skip this one', icon: 'skip-forward', if: [['Status', 'in', ['Planned', 'Moved', 'Eased']], ['PlannedDate', 'filled']], do: [{ change: 'row', set: { Status: 'Skipped' } }] },
      { label: 'Do an easier version', icon: 'feather', if: [['Status', 'in', ['Planned', 'Moved']], ['PlannedDate', 'filled']], do: [{ change: 'row', set: { Status: 'Eased', TargetEffort: 'Easy' } }] },
    ],
    FitnessPrograms: [
      { label: 'Pause for two weeks', icon: 'pause', if: [['Status', 'is', 'Active'], ['IsBuiltIn', 'isnt', 1]], do: [{ change: 'row', set: { Status: 'Paused', PausedUntilDate: '{today + 14 days}' } }] },
      { label: 'Start it again', icon: 'play', if: [['Status', 'in', ['Paused', 'Draft']]], do: [{ change: 'row', set: { Status: 'Active', PausedUntilDate: null } }] },
      { label: 'Finished', icon: 'flag', if: [['Status', 'is', 'Active'], ['IsBuiltIn', 'isnt', 1]], do: [{ change: 'row', set: { Status: 'Finished', EndDate: '{today}' } }] },
    ],
    BodyLimits: [
      { label: 'All better', icon: 'heart', if: [['IsActive', 'is', 1]], do: [{ change: 'row', set: { IsActive: 0, UntilDate: '{today}' } }] },
      { label: 'Healing', icon: 'trending-up', if: [['IsActive', 'is', 1], ['HowBad', 'isnt', 'Healing']], do: [{ change: 'row', set: { HowBad: 'Healing' } }] },
      { label: 'Have it looked at', icon: 'stethoscope', if: [['IsActive', 'is', 1]], do: [{ add: 'Tasks', set: { Name: 'Have it looked at: {AnatomyID}', DueDate: '{today + 3 days}', ModuleCode: 'F03' } }] },
    ],
    FitnessExercises: [
      { label: 'Make it a favorite', icon: 'heart', do: [{ add: 'MyExercises', set: { FitnessExerciseID: '{row}', IsFavorite: 1 } }] },
      { label: 'Never show me this', icon: 'eye-off', do: [{ add: 'MyExercises', set: { FitnessExerciseID: '{row}', IsHidden: 1 } }] },
    ],
  },
  tools: live('F03', [...DO, ...SEE]),
  features: {
    'F03-01': { s: 'works', go: 'tool:repeat-last', try: 'Pick Dumbbells in the basement and type "row 12, 12 at 20" in What changed today. Today\'s column shows the row at 20 lb and the rest stay the same.' },
    'F03-02': { s: 'works', go: 'tool:find-exercise', try: 'Pick Lower back as the part and Home as the place. Bird dog is on the list and marked fine for you. Or press the drawing of the body. "Find more" asks the free wger list for others.' },
    'F03-03': { s: 'works', go: 'tool:start-a-program', try: 'Pick First month at the gym with Where set to Home. It swaps the leg press and the bike for things you own, then Make it mine adds the program and two calendar blocks.' },
    'F03-04': { s: 'works', go: 'tool:active-week', try: 'Look at Rowan\'s active minutes against 150, then tick Also count what the watch saw and see the total go up. A workout and the watch on one day count once.' },
    'F03-05': { s: 'works', go: 'tool:quick-session', try: 'Pick 10 minutes at Home and tick Keep it quiet. You get a move for each minute, and the lines say what was left out for the sore knee. Then press Start the clock and it calls out each move.' },
    'F03-06': { s: 'partly', go: 'tool:plates', try: 'Type 95 at the Gym and see 25 on each side. Type 97 and see the nearest below and above, 95 and 100. Then press Start the rest.', gap: 'The rest timer rings while this page is open, and keeps the screen on. A web page can\'t ring once the screen is off. That needs the phone app.' },
    'F03-07': { s: 'works', go: 'tool:bests', try: 'One-arm dumbbell row shows 15 lb and about 21 lb for one. The 2009 5K in 28:42 is still there, marked as typed in.' },
    'F03-08': { s: 'works', go: 'tool:places-to-move', try: 'Pick Paths and trails and tick Step-free. Riverbend Path shows as 1.6 miles, paved and wheelchair friendly. Press Find trails near me or Find parks near me for new ones.' },
    'F03-09': { s: 'works', go: 'tool:then-and-now', try: 'Keep the two dates. Waist shows 37.5 in then and 36.25 in now, and two progress photos are listed to compare. Add two photos and slide one over the other.' },
    'F03-10': { s: 'works', go: 'tool:guided', try: 'Open a stretch or balance session and press Start the clock. It counts each move down and says it out loud. The Falls check asks three questions before balance work.' },
    'F03-11': { s: 'works', go: 'tool:best-window', try: 'Pick each session in the list. A day with snow or too much cold says to do it inside and gives the reason, using Rowan\'s asthma limits. Buttons get the air quality and UV for your ZIP.' },
    'F03-12': { s: 'works', go: 'tool:gym-cost', try: 'Look at Fortress Fitness: 7 visits in three months for $102 is $14.57 a visit, more than the $12 day pass. The cancel-by day is shown.' },
    'F03-13': { s: 'works', go: 'tool:shoes', try: 'See the gray walking shoes at 81 percent of 400 miles, marked as getting worn. Pick a pair to give it the runs that have no shoes.' },
    'F03-14': { s: 'works', go: 'tool:start-a-program', try: 'Pick Strong from a chair. Every move is seated, and the page links to your rights at a gym. One strong arm and Hear it, do it are there too.' },
    'F03-15': { s: 'works', go: 'tool:next-weights', try: 'The one-arm row goes up to 20 lb because every set hit 12 twice. The shoulder press goes down to 10 lb after two misses, and the squat stays put.' },
    'F03-16': { s: 'works', go: 'tool:read-a-file', try: 'Leave the box empty to read the sample. Two rows are already here, two are new and one is under two minutes. Add them, and Undo takes them back. Press Open the export for a file from Apple Health, Garmin, Strava or a watch.' },
    'F03-17': { s: 'works', go: 'tool:read-a-route', try: 'Leave the box empty to read the sample. It shows 2.9 miles in 38:00 with mile splits, and says it is already in your log. Open a GPX, TCX or FIT file of your own to see it drawn.' },
    'F03-18': { s: 'works', go: 'tool:sore-spot', try: 'Pick Shoulder. It lists what to skip and what to do instead. Type 20 days and it says to have it looked at.' },
    'F03-19': { s: 'works', go: 'tool:therapy-report', try: 'See the step-down pain fall from the first half to the second, with the rounds over the limit of 3. The text at the bottom is ready to print or send.' },
    'F03-20': { s: 'works', go: 'tool:missed-a-day', try: 'Keep the long run. It looks at the next three days, skips the ones that are taken or next to a hard day, and says where to move it or to skip it.' },
    'F03-21': { s: 'partly', go: 'tool:challenge', try: 'Pick Sam, paste one line with today\'s date like 2026-12-24, 6.5 and save. Sam\'s bar and the team total grow by 6.5 miles.', gap: 'You send and open small files. A link that friends open, and that ends by itself, needs a sharing service.' },
    'F03-22': { s: 'works', go: 'tool:training-load', try: 'See this week against the last four, the minutes in each zone, and resting heart rate beside your sleep. A route file with heartbeats in it adds its own minutes in each zone.' },
    'F03-23': { s: 'phone', go: 'tab:together', try: 'Look at Where the numbers come from. The watch export is first choice and the phone step counter second, ready for live data.', gap: 'A website can\'t read the phone\'s health store. The phone app will, into these same tables.' },
    'F03-24': { s: 'ai', go: 'tool:coach-draft', try: 'Read the text that would be sent. Then paste "run 300 min" and "lunge 3 x 10". The lunge is turned down for the sore knee, and the minutes are over your cap.', gap: 'Needs your own AI account. Here you copy the text out and paste the answer back.' },
    'F03-25': { s: 'works', go: 'tool:easy-return', try: 'Pick Surgery. It says to get cleared first. Tick A clinician cleared me and a plan starts at half of your usual minutes.' },
    'F03-26': { s: 'partly', go: 'tool:desk-breaks', try: 'Pick 3 breaks. It spreads them over the desk shift. Pick 2 for times you said not now and it stops for the day.', gap: 'It saves the reminders, and the two minutes run on a clock. A web page can\'t pop up a reminder while it is closed. That needs the phone app.' },
  },
});
