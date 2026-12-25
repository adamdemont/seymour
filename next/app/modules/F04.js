// Hygiene: routines, the shelf, labels, hair, skin, laundry, travel and hands-on care.
import { togetherTool } from './brush.js';
import { WASH_LOAD } from './right-now.js';
import * as AtHome from '../core/household.js';
import { startWith } from './start.js';
import { CARE } from './care.js';

export default startWith({
  code: 'F04', icon: 'sparkles',
  blurb: 'Small daily care, kept easy: routines, products, hair, skin and helping hands.',
  glance: [
    { label: 'Up next', kind: 'tool', tool: 'todays-care' },
    { label: 'Time for a new one', kind: 'tool', tool: 'replace-soon' },
    { label: 'Next cut', kind: 'next', table: 'GroomingVisits', field: 'NextVisitDate', where: [['PersonID', 'me']] },
    { label: 'Spots to look at', kind: 'count', table: 'BodySpots', where: [['Status', 'is', 'Watching'], ['NextCheckDate', 'onOrBefore', '{today}']], note: 'monthly look is due' },
  ],
  tabs: [
    { id: 'today', name: 'Today', blocks: [
      { tool: 'todays-care' },
      { tool: 'replace-soon' },
      { tool: 'sunscreen' },
      { name: 'Everyone\'s routines', table: 'CareRoutines', view: 'cards', sort: 'TimeText', where: [['IsActive', 'is', 1], ['IsPrivate', 'isnt', 1]], show: ['PersonID', 'Schedule', 'TimeText', 'DaysText', 'NextDueDate'], addName: 'routine', note: 'Private routines stay off this page.' },
      { name: 'Every step, in order', table: 'CareRoutineSteps', view: 'list', group: 'CareRoutineID', sort: 'SortOrder', where: [['CareRoutineID.IsPrivate', 'isnt', 1]], show: ['CareProductID', 'DaysText', 'HelpNeeded'], addName: 'step' },
    ] },
    { id: 'shelf', name: 'The shelf', blocks: [
      { tool: 'open-or-finish' },
      { name: 'What we have', table: 'CareProducts', view: 'list', group: 'StorageLocationID', sort: 'ReplaceDate', where: [['Status', 'in', ['In use', 'Unopened']]], show: ['PersonID', 'ProductType', 'Status', 'AmountLeft', 'HowItWorks'], addName: 'product' },
      { tool: 'shelf-cleanout' },
      { tool: 'year-of-care' },
      { name: 'Finished and given up on', table: 'CareProducts', view: 'table', where: [['Status', 'in', ['Finished', 'Gave up', 'Thrown out', 'Given away']]], sort: 'FinishedDate down', show: ['Status', 'HowItWorks', 'WouldRebuy', 'Price'], add: false },
    ] },
    { id: 'labels', name: 'Labels and reactions', blocks: [
      { tool: 'check-a-label' },
      { tool: 'patch-test' },
      { tool: 'suspects' },
      { name: 'Avoid, careful, look for', table: 'IngredientRules', view: 'board', group: 'Choice', show: ['PersonID', 'Reason', 'Notes'], addName: 'ingredient rule' },
      { name: 'Patch tests', table: 'PatchTests', view: 'timeline', date: 'AppliedAt', show: ['Result24', 'Result48', 'SuspectIngredientID'], addName: 'patch test' },
      { name: 'What ingredients do', table: 'Ingredients', view: 'list', sort: 'Name', show: ['PlainText', 'IsFragrance'] },
    ] },
    { id: 'hair', name: 'Hair and nails', blocks: [
      { tool: 'show-the-barber' },
      { tool: 'next-cut' },
      { name: 'Visits', table: 'GroomingVisits', view: 'timeline', date: 'VisitDate', show: ['PersonID', 'StylistPersonID', 'Cost', 'Tip', 'HowItWent', 'ColorText'], addName: 'visit' },
      { name: 'How we like it', table: 'StyleReferences', view: 'cards', sort: 'IsCurrent down', show: ['PersonID', 'WhatToSay', 'GuardText', 'DontDoText'], addName: 'style' },
      { tool: 'hair-color' },
      { name: 'Color and treatments', table: 'HairTreatments', view: 'timeline', date: 'TreatmentDate', show: ['PersonID', 'FormulaText', 'DeveloperText', 'MinutesLeftOn', 'ResultText'], addName: 'treatment' },
    ] },
    { id: 'skin', name: 'Skin', blocks: [
      { tool: 'spot-check' },
      { name: 'Spots we watch', table: 'BodySpots', view: 'cards', sort: 'Status down', show: ['PersonID', 'SpotType', 'AnatomyID', 'Status', 'NextCheckDate'], addName: 'spot' },
      { name: 'Every look', table: 'BodySpotChecks', view: 'timeline', date: 'CheckedDate', show: ['BodySpotID', 'WidthMm', 'HasChanged', 'Notes'], add: false },
      { tool: 'skin-diary' },
      { name: 'Sunscreen log', table: 'SunscreenLog', view: 'timeline', date: 'AppliedAt', show: ['PersonID', 'UVIndex', 'IsInWater', 'ReapplyAt'], addName: 'time' },
    ] },
    { id: 'kids', name: 'Kids and teens', for: AtHome.kids, why: 'there are no children here yet.', blocks: [
      { tool: 'for-kids' },
      { tool: 'teen-guide' },
      { name: 'Ticked lately', table: 'CareStepLogs', view: 'timeline', date: 'DoneAt', where: [['CareRoutineStepID.CareRoutineID.RoutineKind', 'is', 'Child']], show: ['CareRoutineStepID', 'Status'], add: false },
    ] },
    { id: 'helping', name: 'Helping someone', blocks: [
      { tool: 'care-log' },
      { name: 'Care notes', table: 'CareLogs', view: 'timeline', date: 'LoggedAt', where: [['CareTask', 'filled']], show: ['CareTask', 'HelpLevel', 'HowTheyFelt', 'SkinText', 'ByPersonID', 'Notes'], add: { EntryType: 'Hands-on care' }, addName: 'care note' },
      { tool: 'free-help' },
    ] },
    { id: 'home', name: 'House and travel', blocks: [
      { tool: 'fresh-linens' },
      { tool: 'house-nudge' },
      { name: 'Laundry chores', table: 'Chores', view: 'list', sort: 'NextDueDate', where: [['Area', 'is', 'Laundry']], show: ['Frequency', 'LastDoneAt', 'Instructions'], add: { Area: 'Laundry' } },
      { tool: 'wash-bag' },
      { name: 'The wash bag', table: 'ListItems', view: 'checklist', done: 'IsChecked', where: [['ListID.ModuleCode', 'is', 'F04']], group: 'ListID', sort: 'SortOrder', show: ['Notes'], addName: 'thing to pack' },
    ] },
  ],
  actions: {
    CareProducts: [
      { label: 'Opened it', icon: 'package-open', if: [['Status', 'is', 'Unopened']], do: [{ change: 'row', set: { Status: 'In use', OpenedDate: '{today}' } }] },
      { label: 'Finished it', icon: 'circle-check', if: [['Status', 'is', 'In use']], do: [{ change: 'row', set: { Status: 'Finished', FinishedDate: '{today}', AmountLeft: 'Empty' } }] },
      { label: 'Finished, buy more', icon: 'shopping-cart', if: [['Status', 'is', 'In use'], ['WouldRebuy', 'isnt', 'No']], do: [{ find: 'list', table: 'Lists', where: [['ListType', 'is', 'Groceries']], needed: true }, { change: 'row', set: { Status: 'Finished', FinishedDate: '{today}', AmountLeft: 'Empty' } }, { add: 'ListItems', set: { ListID: '{list}', Text: '{Name}', Purpose: 'Buy' } }] },
      { label: 'It irritates me', icon: 'thumbs-down', if: [['HowItWorks', 'isnt', 'Irritates']], do: [{ change: 'row', set: { HowItWorks: 'Irritates', Status: 'Gave up', FinishedDate: '{today}', WouldRebuy: 'No' } }] },
    ],
    CareRoutines: [
      { label: 'All done', icon: 'circle-check', if: [['IsForHousehold', 'isnt', 1]], do: [{ each: 'step', table: 'CareRoutineSteps', where: [['CareRoutineID', 'is', '{row}'], ['IsActive', 'is', 1]], do: [{ add: 'CareStepLogs', unless: [['CareRoutineStepID', 'is', '{step}'], ['LogDate', 'is', '{today}']], set: { CareRoutineStepID: '{step}', PersonID: '{PersonID}', LogDate: '{today}', Status: 'Done' } }] }] },
      { label: 'Just the short version', icon: 'feather', if: [['IsForHousehold', 'isnt', 1]], do: [{ each: 'step', table: 'CareRoutineSteps', where: [['CareRoutineID', 'is', '{row}'], ['IsShortVersion', 'is', 1]], do: [{ add: 'CareStepLogs', unless: [['CareRoutineStepID', 'is', '{step}'], ['LogDate', 'is', '{today}']], set: { CareRoutineStepID: '{step}', PersonID: '{PersonID}', LogDate: '{today}', Status: 'Done' } }] }] },
      { label: 'Did it, next week', icon: 'calendar-plus', if: [['Schedule', 'is', 'Weekly']], do: [{ change: 'row', set: { NextDueDate: '{today + 7 days}' } }] },
    ],
    GroomingVisits: [
      { label: 'Loved it', icon: 'heart', if: [['HowItWent', 'isnt', 'Loved it'], ['VisitDate', 'onOrBefore', '{today}']], do: [{ change: 'row', set: { HowItWent: 'Loved it' } }] },
      { label: 'Book the next one', icon: 'calendar-plus', if: [['NextVisitDate', 'filled'], ['IsNextSettled', 'isnt', 1]], do: [{ add: 'GroomingVisits', set: { PersonID: '{PersonID}', VisitType: '{VisitType}', VisitDate: '{NextVisitDate}', StylistPersonID: '{StylistPersonID}', StyleReferenceID: '{StyleReferenceID}' } }, { change: 'row', set: { IsNextSettled: 1 } }] },
    ],
    BodySpots: [
      { label: 'Looked, no change', icon: 'eye', if: [['Status', 'is', 'Watching']], do: [{ add: 'BodySpotChecks', set: { BodySpotID: '{row}', CheckedDate: '{today}', HasChanged: 0 } }, { change: 'row', set: { NextCheckDate: '{today + CheckEveryDays days}' } }] },
      { label: 'Have it looked at', icon: 'stethoscope', if: [['Status', 'isnt', 'Doctor to see it']], do: [{ change: 'row', set: { Status: 'Doctor to see it' } }, { add: 'Tasks', about: 'row', set: { Name: 'Book: have {Name} looked at', DueDate: '{today + 3 days}', ModuleCode: 'F04' } }] },
    ],
    PatchTests: [
      { label: 'Nothing at 48 hours', icon: 'circle-check', if: [['Verdict', 'is', 'Waiting']], do: [{ change: 'row', set: { Result48: 'Nothing', Verdict: 'OK to use' } }] },
      { label: 'It reacted', icon: 'thumbs-down', if: [['Verdict', 'is', 'Waiting']], do: [{ change: 'row', set: { Result48: 'Red or bumpy', Verdict: "Don't use" } }] },
    ],
  },
  tools: [...CARE, togetherTool, WASH_LOAD],
  features: {
    'F04-01': { s: 'works', go: 'tool:todays-care', try: 'Pick Night teeth and face. Four steps show with the brush and lotion to use. Tap All done and the list is finished for today.' },
    'F04-02': { s: 'partly', go: 'tool:open-or-finish', try: 'Keep Quiet Soap. It shows about 13 cents a use after 50 days. Pick Opened it today and type 12 months, and it sets the replace-by date.', gap: 'You type the product. Scanning a barcode needs the real app and the open product list.' },
    'F04-03': { s: 'works', go: 'tool:replace-soon', try: 'The toothbrush, lens case, shower sponge and Morgan\'s mascara are past due, each with who says so. Pick Soft toothbrush under I replaced and save to restart its clock.' },
    'F04-04': { s: 'works', go: 'tool:next-cut', try: 'Rowan\'s usual gap is 6 weeks. Type a $32 bill and the tip is 25 percent like last time, $8.' },
    'F04-05': { s: 'net', go: 'tool:check-a-label', try: 'Keep Grandma\'s bath oil. It warns to keep it away from Newt because of peanut oil, and says no for Rowan because of fragrance.', gap: 'Checks labels you paste or that are on file. Looking up a barcode or reading a photo needs the live list and a camera.' },
    'F04-06': { s: 'partly', go: 'tool:spot-check', try: 'Keep Left shoulder mole and tick More than one color. It says to have someone look and adds a task to book. It never names a disease.', gap: 'Spots are listed by body part. The body map to tap and photos side by side come with the real app.' },
    'F04-07': { s: 'net', go: 'tool:sunscreen', try: 'Type 7 for the UV index and tick Swimming or sweating. It gives the time to put it on again in 80 minutes. Pick Backup sunscreen and it says that one expired.', gap: 'Uses the sample forecast. The live hourly UV index comes from the EPA in the real app.' },
    'F04-08': { s: 'partly', go: 'tool:for-kids', try: 'Pick Newt at night and tick the first step. The next step moves up. Then open Plain guides for teens and read Shaving.', gap: 'Pictures are named, not drawn full screen, in this prototype.' },
    'F04-09': { s: 'works', go: 'tool:todays-care', try: 'Pick Night teeth and face and turn on The two-minute version. Only brushing and the night guard stay, and doing them finishes the day.' },
    'F04-10': { s: 'partly', go: 'tool:show-the-barber', try: 'Pick Rowan: My usual. The words are big at the top, with guards 3 and 5, no hard line, and a short glossary.', gap: 'Photos are listed by name. The full-screen photo page comes with the real app.' },
    'F04-11': { s: 'works', go: 'tool:hair-color', try: 'Keep Rowan. It shows deep auburn, 25 minutes, 4 of 5, and warns that the patch test is still running.' },
    'F04-12': { s: 'works', go: 'tool:suspects', try: 'Three products irritated Rowan. Fragrance is in all three and in none of the good ones, so it is the suspect.' },
    'F04-13': { s: 'works', go: 'tool:fresh-linens', try: 'Gym clothes are due now. Turn on Someone is sick and save. Sheets, towels and pillows move to today.' },
    'F04-14': { s: 'works', go: 'tool:wash-bag', try: 'Keep the Overlook trip. The 16 ounce soap is too big for a carry-on, and medicines are counted for the days away. Save to make the list.' },
    'F04-15': { s: 'link', go: 'tool:free-help', try: 'Pick Showers and laundry. Lantern Street shows with its hours. 211 is at the top, with links to the official finders.', gap: 'New places come from the official finders, which open as links.' },
    'F04-16': { s: 'works', go: 'tool:year-of-care', try: 'Pick Everyone. Haircuts lead the chart, tips included, and the list shows what was given up on and what it cost.' },
    'F04-17': { s: 'works', go: 'tool:skin-diary', try: 'Keep Skin on my face. It points to the Starlight night cream, opened two days before the flares began, and writes a page for the dermatologist.' },
    'F04-18': { s: 'works', go: 'tool:care-log', try: 'Pick Agatha. It says how long since her bath and shows who helped last. Log mouth care and it goes to the top of the list.' },
    'F04-19': { s: 'works', go: 'tool:house-nudge', try: 'Type "Elliott needs a shower" as your own words. It asks you to leave the name out. Pick Clean pajamas night instead and save.' },
    'F04-20': { s: 'works', go: 'tool:shelf-cleanout', try: 'Pick Under the sink. It says what to toss and why. Set About to buy to Shampoo and it says you have 2 unopened.' },
    'F04-21': { s: 'works', go: 'tool:patch-test', try: 'Keep the hair color test and pick Blister or swelling. Washing it off and when to call 911 come first, and saving marks the product Irritates.' },
  },
});
