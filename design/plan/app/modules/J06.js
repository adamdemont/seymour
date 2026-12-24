// Protists (J06): what a microscope shows, what is in the water, and small experiments. It never says water is safe.
import { today, key, MONTHS, choices } from './nature.js';
import * as P from './nature-tiny.js';
import { tides } from './nature-water.js';
import { answers } from './nature-plants.js';

const text = (k, label, help, more = {}) => ({ key: k, label, type: 'text', help, ...more });
const num = (k, label, help, more = {}) => ({ key: k, label, type: 'number', help, ...more });
const yes = (k, label, def = false) => ({ key: k, label, type: 'checkbox', default: def });
const pick = (k, label, options, more = {}) => ({ key: k, label, type: 'select', options, ...more });
const row = (k, label, table, def, more = {}) => ({ key: k, label, type: 'row', table, ...(def ? { default: key(table, def) } : {}), ...more });
const trait = (kind) => choices(kind, P.tiny); const sea = (kind) => choices(kind, (x) => x.TaxonGroup === 'Seaweeds'); const months = ['', ...MONTHS];
const TINY = ['Ciliates', 'Diatoms', 'Amoebas', 'Other algae', 'Bacteria', 'Tiny animals', 'Worms', 'Slime molds'];

export default {
  code: 'J06', icon: 'microscope', blurb: 'Life too small to see, from pond water to algae blooms and the slime mold in the maze.',
  glance: [
    { label: 'Tiny life list', kind: 'tool', tool: 'life' },
    { label: 'Bloom near home', kind: 'tool', tool: 'bloom' },
    { label: 'Experiment', kind: 'tool', tool: 'lab' },
    { label: 'Look again', kind: 'next', table: 'NatureExperiments', field: 'NextCheckDate', where: [['Status', 'in', ['Running', 'Ready']]] },
  ],
  tabs: [
    { id: 'scope', name: 'Microscope', blocks: [{ tool: 'key' }, { name: 'Samples', table: 'MicroscopeSamples', view: 'cards', sort: 'CollectedDate down', show: ['SampleKind', 'CollectedDate', 'LabelNumber', 'KeptUntilDate'], addName: 'a sample', add: { SampleKind: 'Pond or lake', CollectedDate: today() } }, { name: 'What you saw', table: 'MicroscopeViews', view: 'table', sort: 'ID down', show: ['MicroscopeSampleID', 'SightingID', 'HowItMoves', 'ShapeText', 'SizeMicrons', 'Magnification'], addName: 'a view', add: { Lighting: 'Bright field' } }, { tool: 'size' }] },
    { id: 'list', name: 'Life list and guide', blocks: [{ tool: 'life' }, { name: 'The picture guide', table: 'Species', view: 'gallery', where: [['TaxonGroup', 'in', TINY]], sort: 'CommonName', show: ['TaxonGroup', 'IsWanted'], addName: 'a kind', add: { Kingdom: 'Protozoa', TaxonGroup: 'Ciliates' } }] },
    { id: 'help', name: 'Water safety', note: 'This tab opens even when the module is locked. It can\'t tell you any water is safe.', blocks: [{ tool: 'water' }, { tool: 'bloom' }, { name: 'Ways to treat water', table: 'WaterTreatmentMethods', view: 'table', sort: 'ID', show: ['Name', 'KillsBacteria', 'KillsViruses', 'KillsGiardia', 'KillsCrypto', 'Minutes', 'CheckedDate'], add: false }, { name: 'What water and bites carry', table: 'CarriedIllnesses', view: 'list', sort: 'HowYouGetIt', show: ['HowYouGetIt', 'MonthsText', 'SymptomText', 'CallWhenText'], add: false }] },
    { id: 'bites', name: 'Ticks and mosquitoes', blocks: [{ tool: 'bites' }, { name: 'Seasons', table: 'NatureSeasons', view: 'list', where: [['SeasonKind', 'in', ['Ticks and mosquitoes', 'Harmful bloom']]], show: ['StartMonthDay', 'PeakMonthDay', 'EndMonthDay', 'TriggerText'], addName: 'a season', add: { SeasonKind: 'Ticks and mosquitoes' } }] },
    { id: 'lab', name: 'Experiments', blocks: [{ tool: 'lab' }, { name: 'Running and done', table: 'NatureExperiments', view: 'board', group: 'Status', sort: 'StartedDate down', show: ['Question', 'ForPersonID', 'NextCheckDate'], addName: 'an experiment', add: { Status: 'Idea', ExperimentKind: 'Other' } }, { tool: 'kids' }, { name: 'Every look', table: 'NatureExperimentLogs', view: 'timeline', date: 'LoggedAt', show: ['NatureExperimentID', 'SizeInches', 'RouteText', 'Notes'], addName: 'a look' }] },
    { id: 'shore', name: 'Shore', blocks: [{ tool: 'seaweed' }, { tool: 'tides' }, { tool: 'glow' }, { name: 'Glowing water', table: 'NatureSeasons', view: 'cards', where: [['SeasonKind', 'is', 'Glowing water']], show: ['StartMonthDay', 'EndMonthDay', 'NeedsDarkMoon', 'IsFollowed'], addName: 'a glowing place', add: { SeasonKind: 'Glowing water', NeedsDarkMoon: 1 } }] },
    { id: 'tank', name: 'Tank, pond, compost', blocks: [{ tool: 'tank' }, { name: 'Tank and algae trouble', table: 'Problems', view: 'cards', where: [['TestedWaterID', 'filled']], show: ['Status', 'TestedWaterID', 'LikelyCause', 'WhatWorked'], addName: 'a tank problem', add: { ProblemType: 'Algae', Status: 'Open', FirstNoticedDate: today() } }, { tool: 'soil' }] },
    { id: 'join', name: 'Help scientists', blocks: [{ tool: 'projects' }, { name: 'Water projects', table: 'ScienceProjects', view: 'cards', where: [['Subject', 'in', ['Plankton and algae', 'Water quality']]], show: ['Subject', 'Status', 'KitText', 'TrainingText'], addName: 'a project', add: { Subject: 'Plankton and algae', Status: 'Interested' } }] },
  ],
  actions: {
    MicroscopeSamples: [{ label: 'Threw it out', icon: 'trash-2', if: [['ThrownOutDate', 'empty']], done: 'Back in the same pond, or down the drain. Never in a different pond.', do: [{ change: 'row', set: { ThrownOutDate: '{today}' } }] }, { label: 'Keep it a week longer', icon: 'clock', if: [['ThrownOutDate', 'empty']], do: [{ change: 'row', set: { KeptUntilDate: '{today + 7 days}' } }] }],
    Species: [{ label: 'I want to find one', icon: 'star', if: [['IsWanted', 'is', 0], ['TaxonGroup', 'in', TINY.filter((x) => x !== 'Worms')]], do: [{ change: 'row', set: { IsWanted: 1 } }] }],
    NatureExperiments: [{ label: 'Start it', icon: 'play', if: [['Status', 'in', ['Idea', 'Ready']]], do: [{ change: 'row', set: { Status: 'Running', StartedDate: '{today}', NextCheckDate: '{today + 1 day}' } }] }, { label: 'Looked, no change', icon: 'eye', if: [['Status', 'is', 'Running']], do: [{ add: 'NatureExperimentLogs', set: { NatureExperimentID: '{row}', LoggedAt: '{now}', Notes: 'No change' } }, { change: 'row', set: { NextCheckDate: '{today + 1 day}' } }] }, { label: 'Finished', icon: 'check', if: [['Status', 'is', 'Running']], done: 'Now write what you learned.', do: [{ change: 'row', set: { Status: 'Done', EndedDate: '{today}' } }] }, { label: 'It went wrong', icon: 'x', if: [['Status', 'is', 'Running']], done: 'That counts too. Write down why.', do: [{ change: 'row', set: { Status: 'Failed', EndedDate: '{today}' } }] }],
    TestedWaters: [{ label: 'Cut the light to 6 hours', icon: 'sun', if: [['LightHoursPerDay', 'gte', 7]], do: [{ change: 'row', set: { LightHoursPerDay: 6 } }] }],
  },
  tools: [
    { key: 'key', name: 'What is that thing?', icon: 'search', about: 'Does it move, how, what shape and what color.', features: ['J06-02', 'J06-01'], fields: [pick('move', 'How it moves', trait('How it moves'), { default: 'Attached by a stalk' }), pick('shape', 'Shape', trait('Shape under a lens')), pick('color', 'Color', trait('Color under a lens')), pick('size', 'Size', trait('Size under a lens')), row('sample', 'Which sample', 'MicroscopeSamples', 'j-ms-pond', { optional: true })], run: P.key1 },
    { key: 'size', name: 'How big is it?', icon: 'ruler', about: 'From how much of the view it fills.', features: ['J06-01'], fields: [row('lens', 'Power', 'MicroscopeLenses', 'j-ml-100'), num('percent', 'Percent of the view it fills', null, { default: 11 }), num('count', 'Or how many fit across'), row('sample', 'Save it with', 'MicroscopeSamples', 'j-ms-pond', { optional: true })], run: P.size },
    { key: 'life', name: 'Tiny life list', icon: 'list', about: 'Every group and kind you have seen, and what still has no name.', features: ['J06-12'], fields: [], run: P.life },
    { key: 'water', name: 'What stops which germ', icon: 'droplet', about: 'Boil, filter, tablets or light, against the four kinds that make people sick.', features: ['J06-04'], fields: [row('method', 'What you have', 'WaterTreatmentMethods', 'j-wtm-1'), pick('source', 'Water from', ['A clear creek or lake', 'Cloudy water', 'Green or scummy water', 'Near a mine, farm or road', 'City water under a boil notice']), num('feet', 'How high up (feet)')], run: P.water },
    { key: 'bloom', name: 'Algae bloom watch', icon: 'triangle-alert', about: 'What the water looks like, what it could be, and who it hurts.', features: ['J06-03'], fields: [pick('looks', 'The water looks like', ['', 'Pea soup or spilled paint', 'Long green threads', 'Little green leaves floating', 'Brown foam or film']), row('water', 'Where', 'WaterPlaces', null, { optional: true })], run: P.bloom },
    { key: 'bites', name: 'Tick and mosquito illness', icon: 'bug', about: 'What is about this month, the first signs, and when to call.', features: ['J06-13'], fields: [pick('place', 'Where', P.places), pick('month', 'Month', months, { default: () => MONTHS[Number(today().slice(5, 7)) - 1] }), yes('fever', 'Someone has a fever')], run: P.bites },
    { key: 'lab', name: 'Experiment log', icon: 'flask-conical', about: 'Growth, your guess, and the next look.', features: ['J06-05'], fields: [row('exp', 'Experiment', 'NatureExperiments', 'j-ne-maze'), num('size', 'Size now (inches)'), text('note', 'What you see')], run: P.lab },
    { key: 'kids', name: 'Classroom kit', icon: 'backpack', about: 'Fits the age, the group and the time, with safety first.', features: ['J06-11'], fields: [num('age', 'Age', null, { default: 9 }), num('group', 'How many children', null, { default: 1 }), num('minutes', 'Minutes you have', null, { default: 30 }), row('pick', 'Or this one', 'NatureActivities', null, { optional: true })], run: P.kids },
    { key: 'seaweed', name: 'What seaweed is this?', icon: 'waves', about: 'Color, shape and how high on the shore.', features: ['J06-06'], fields: [pick('color', 'Color', sea('Main color'), { default: 'Brown' }), pick('shape', 'Shape', sea('Shape')), pick('shore', 'Shore level', sea('Shore level'))], run: P.seaweed },
    { key: 'tides', name: 'Next low tide', icon: 'arrow-up-down', about: 'Low water in daylight. Sample times.', features: ['J06-06'], fields: [row('water', 'Beach', 'WaterPlaces', 'j-wp-amity')], run: tides },
    { key: 'glow', name: 'Nights that glow', icon: 'moon', about: 'Dark nights in the season, with no moon in the way.', features: ['J06-07'], fields: [row('season', 'Place', 'NatureSeasons', 'j-ns-glow', { where: [['SeasonKind', 'is', 'Glowing water']] }), { key: 'day', label: 'Starting', type: 'date' }], run: P.glow },
    { key: 'tank', name: 'Algae in the tank', icon: 'fish', about: 'Color and feel, the tank\'s age and its last test.', features: ['J06-08'], fields: [row('tank', 'Tank or pond', 'TestedWaters', 'j-tw-tank', { where: [['WaterKind', 'has', 'aquarium']] }), pick('color', 'What color?', answers('What color?', ['Aquarium', 'Pond']), { default: 'Brown' }), pick('feel', 'How does it feel?', answers('How does it feel?', ['Aquarium', 'Pond']))], run: P.tank },
    { key: 'soil', name: 'Compost and soil life', icon: 'recycle', about: 'What a drop from the pile hints about water and air.', features: ['J06-09'], fields: [row('sample', 'Sample', 'MicroscopeSamples', 'j-ms-compost', { where: [['SampleKind', 'in', ['Compost', 'Soil', 'Leaf litter', 'Moss or lichen']]] })], run: P.soilLife },
    { key: 'projects', name: 'Help water scientists', icon: 'binoculars', about: 'Plankton, blooms and how clear the water is.', features: ['J06-10'], fields: [row('project', 'Project', 'ScienceProjects', 'j-sci-secchi', { where: [['Subject', 'in', ['Plankton and algae', 'Water quality']]] }), num('feet', 'Clear down to (feet)'), row('water', 'Where', 'WaterPlaces', null, { optional: true })], run: P.projects },
  ],
  features: {
    'J06-01': { s: 'works', go: 'tool:size', try: 'Something filling 11% of the view at 100 times is 198 microns, near three hairs wide. Save it with the pond jar.' },
    'J06-02': { s: 'works', go: 'tool:key', try: 'Attached by a stalk is Vorticella or Stentor. Set the shape to Bell on a stalk and it settles on one.' },
    'J06-03': { s: 'net', go: 'tool:bloom', try: 'Pick Pea soup or spilled paint. It gets the dog out first and writes a report for you to send.', gap: 'Notices are samples. Live bloom reports need the internet.' },
    'J06-04': { s: 'works', go: 'tool:water', try: 'Boiling is 1 minute. Type 8000 feet and it is 3. Then pick Green or scummy water: nothing fixes that.' },
    'J06-05': { s: 'partly', go: 'tool:lab', try: 'The slime mold dropped the long arm of the maze. See how fast it grew and log the next look.', gap: 'Photos every 15 minutes need the phone app.' },
    'J06-06': { s: 'net', go: 'tool:seaweed', try: 'Brown and one long ribbon is Sugar Kelp. The tide tool below gives a low tide in daylight.', gap: 'Four seaweeds are saved, and tide times are samples.' },
    'J06-07': { s: 'works', go: 'tool:glow', try: 'It picks a night in the season with no moon and plans the trip. Type a later start to see other nights.' },
    'J06-08': { s: 'works', go: 'tool:tank', try: 'Brown is diatoms, and harmless. Change to Blue-green for the slimy sheet that needs work.' },
    'J06-09': { s: 'works', go: 'tool:soil', try: 'Forty ciliates in one view says the tumbler is too wet. The pile\'s own log agrees.' },
    'J06-10': { s: 'link', go: 'tool:projects', try: 'Type 6 feet for the Secchi disk and save the reading. The project page is one tap away.', gap: 'You send readings on the project\'s own site.' },
    'J06-11': { s: 'works', go: 'tool:kids', try: 'For age 9 and 30 minutes it lists what fits. Pick Mold on bread and it checks for asthma first.' },
    'J06-12': { s: 'works', go: 'tool:life', try: 'Every tiny kind you have seen, with its size and jar. Two things still have no name.' },
    'J06-13': { s: 'net', go: 'tool:bites', try: 'Pick July for Lyme, two more from ticks, and West Nile. Turn on Someone has a fever.', gap: 'No case counts are saved. The CDC maps are linked.' },
  },
};
