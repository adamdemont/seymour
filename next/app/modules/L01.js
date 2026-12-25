import { tidyModule } from './short.js';
import { SAID, TECH_ASKED, TECH_KIND } from './hears.js';
import { callMe } from './by-hand.js';
import { today } from '../core/dates.js';
import { byKey, kindOf, live } from './tech.js';
import { dark, EASIER, FIXES, HOWTO, PLUGS, RELATIVES, backups, batteries, bench, build, cable, easier, familyHelp, first, fit, fix, guideSearch, health, howTo, letGo, loaned, lost, manual, newDevice, parts, power, repairGuide, repairOr, safetyNet, server, sheet, vintage } from './hardware.js';
import { elseFor, wellSaid } from './work-else.js';

const HAVE = ['Status', 'notin', ['Gone', 'Stolen', 'Lost']];
const dev = (k, o = {}) => ({ key: 'item', label: 'Device', type: 'row', table: 'HardwareItems', where: [HAVE], sort: 'Name', default: byKey('HardwareItems', k), ...o });
/** Your own device of a kind, when there is only one it could be. */
import { mineOf, warranties } from './hardware.js';
const KIND = 'HardwareCategoryID.KindGroup'; const personal = { where: [HAVE, [KIND, 'in', ['Computer', 'Phone or tablet']]] };
const kinds = (table, col, only) => ({ store }) => store.t(table).byName.get(col).options.filter((x) => !only || only.includes(x));

const mod = {
  code: 'L01', icon: 'monitor-smartphone',
  blurb: 'Every device in the house: what is wrong, what is backed up, what fits it, and how to let it go safely.',
  glance: [
    { label: 'Do first', kind: 'tool', tool: 'first', note: 'safety and data come before the rest' },
    { label: 'Backups', kind: 'tool', tool: 'backups' },
    { label: 'In use', kind: 'count', table: 'HardwareItems', where: [['Status', 'is', 'In use']], note: 'devices' },
    { label: 'Next battery', kind: 'next', table: 'SmartDevices', field: 'NextBatteryDate' },
  ],
  tabs: [
    { id: 'fix', name: 'Fix it and how to', blocks: [
      { tool: 'fix' },
      { name: 'Problems, now and before', table: 'SupportTickets', view: 'list', where: [['HardwareItemID', 'filled'], ['SoftwareProductID', 'empty']], sort: 'OpenedAt down', show: ['HardwareItemID', 'Status', 'TriedText', 'Resolution'], addName: 'a problem', add: { TicketType: 'Problem', Status: 'Open' } },
      { tool: 'repair-or' },
      { name: 'Work done on them', table: 'MaintenanceLogs', view: 'timeline', date: 'DoneDate', where: [['HardwareItemID', 'filled']], show: ['HardwareItemID', 'WorkType', 'Cost', 'DidFixIt'], addName: 'a repair', add: { WorkType: 'Repair', DoneDate: today() } },
      { tool: 'how-to' },
      { tool: 'easier' },
      { tool: 'manual' },
      { name: 'Manuals and your own steps', table: 'UserGuides', view: 'list', show: ['GuideType', 'HardwareModelID', 'LinkStatus', 'PaperCopyLocationID', 'Notes'], addName: 'a guide' },
      { name: 'Pages you marked', table: 'Highlights', view: 'list', where: [['EntityType', 'is', 'UserGuides']], show: ['Quote', 'Note', 'LocationText'], add: false },
    ] },
    { id: 'devices', name: 'Devices', blocks: [
      { tool: 'first' },
      { name: 'Every device', table: 'HardwareItems', view: 'cards', where: [HAVE, ['ParentItemID', 'empty'], ['HardwareCategoryID.KindGroup', 'notin', ['Smart home']]], show: ['HardwareCategoryID', 'AssignedPersonID', 'HardwareModelID', 'SupportEndsDate', 'WorkingCondition'], sort: 'Name', addName: 'a device' },
      { tool: 'device' },
      { tool: 'warranties' },
      { tool: 'protection' },
      { name: 'Gone, lost or stolen', table: 'HardwareItems', view: 'list', where: [['Status', 'in', ['Gone', 'Stolen', 'Lost']]], show: ['Status', 'HardwareCategoryID', 'Notes'], add: false },
    ] },
    { id: 'backups', name: 'Backups and health', blocks: [
      { tool: 'backups' },
      { name: 'Every backup', table: 'BackupJobs', view: 'cards', show: ['CopyType', 'Frequency', 'Status', 'LastSuccessAt', 'LastRestoreTestDate', 'LastProblem'], addName: 'a backup' },
      { name: 'What is in each one', table: 'BackupContents', view: 'table', group: 'BackupJobID', show: ['ContentType', 'IsIncluded', 'Description'], addName: 'something it copies' },
      { name: 'Copies of your Seymour library', table: 'LibraryExports', view: 'list', sort: 'ExportedAt down', show: ['ExportedAt', 'KeptAtText', 'TestedAt', 'NextDueDate'], add: false },
      { tool: 'health' },
      { name: 'Every reading', table: 'DeviceReadings', view: 'table', sort: 'ReadAt down', show: ['HardwareItemID', 'ReadingType', 'Value', 'Unit', 'ReadAt', 'Conditions'], add: false },
      { name: 'What the numbers mean', table: 'ReadingRanges', view: 'list', where: [['Measure', 'in', ['Battery health', 'Free storage share', 'Processor temperature']]], show: ['UseText', 'PlainText', 'GoodAt', 'BadAt', 'CheckedDate'], add: false },
    ] },
    { id: 'parts', name: 'Batteries and parts', blocks: [
      { tool: 'batteries' },
      { name: 'Sensors, hubs and wearables', table: 'SmartDevices', view: 'cards', show: ['DeviceType', 'BatteryPercent', 'NextBatteryDate', 'HubItemID', 'WorksWithoutInternet', 'IfItFails'], addName: 'a smart device' },
      { name: 'What has a camera or microphone', table: 'SmartDevices', view: 'list', where: [{ any: [[['HasCamera', 'is', 1]], [['HasMicrophone', 'is', 1]]] }], show: ['RecordsWhere', 'KeepsRecordingsDays', 'OnlineAccountID'], add: false },
      { tool: 'cables' },
      { name: 'The cable drawer', table: 'CablesAndSpares', view: 'table', show: ['SpareKind', 'ConnectorOne', 'ConnectorTwo', 'MaxWatts', 'Quantity', 'StorageLocationID', 'ForHardwareItemID'], addName: 'a cable' },
      { tool: 'parts' },
      { name: 'Ink, bulbs, batteries and filters', table: 'PartsAndRefills', view: 'list', where: [['HardwareItemID', 'filled']], sort: 'NextDueDate', show: ['HardwareItemID', 'PartNumber', 'Status', 'QuantityOnHand', 'LevelPercent', 'NextDueDate'], addName: 'a part' },
      { name: 'Checked before', table: 'FitChecks', view: 'list', sort: 'CheckedDate down', show: ['HardwareItemID', 'Verdict', 'ReasonText', 'CheckedDate'], add: false },
      { name: 'How cables differ', table: 'CableTypes', view: 'table', show: ['CableKind', 'TopMbps', 'MaxFeet', 'MaxWatts', 'PlainText', 'CheckedDate'], add: false },
    ] },
    { id: 'coming-going', name: 'Coming and going', blocks: [
      { tool: 'new-device' },
      { tool: 'let-go' },
      { name: 'Leaving, and gone', table: 'DeviceRetirements', view: 'cards', show: ['BackedUpDate', 'CodesMovedDate', 'SignedOutDate', 'ErasedDate', 'EraseMethod', 'LeftDate'], add: false },
      { tool: 'loaned' },
      { tool: 'family-help' },
      { tool: 'vintage' },
    ] },
    { id: 'server', name: 'Power and server', blocks: [
      { tool: 'server' },
      { name: 'Drives', table: 'DriveDetails', view: 'cards', show: ['DriveType', 'BayLabel', 'PoolName', 'Health', 'FileSystem', 'NextCheckDate', 'ContentsText'], addName: 'a drive' },
      { tool: 'dark' },
      { tool: 'power' },
      { tool: 'build' },
      { name: 'Computers you are building', table: 'HardwareBuilds', view: 'cards', show: ['Purpose', 'Status', 'Budget', 'TargetDate', 'ForPersonID'], addName: 'a build' },
    ] },
  ],
  actions: {
    HardwareItems: [
      { label: 'It is acting up', icon: 'wrench', if: [['Status', 'is', 'In use'], ['WorkingCondition', 'is', 'Works']], done: 'Noted, with an open problem. Fix it has the steps.', do: [{ change: 'row', set: { WorkingCondition: 'Works with faults' } }, { add: 'SupportTickets', set: { Name: '{Name} is acting up', HardwareItemID: '{ID}', TicketType: 'Problem', Status: 'Open', OpenedAt: '{now}' } }] },
      { label: 'Get it ready to leave', icon: 'package-open', if: [['Status', 'in', ['In use', 'Stored']], ['PersonOrganizationID', 'empty']], done: 'Started. Copy first, sign out next, erase last.', do: [{ add: 'DeviceRetirements', set: { HardwareItemID: '{ID}' }, unless: [['HardwareItemID', 'is', '{ID}']] }, { add: 'Tasks', set: { Name: 'Copy, sign out and erase {Name}', DueDate: '{today + 3 days}', Status: 'Not started', ModuleCode: 'L01' }, about: 'row' }] },
      { label: 'Put it away', icon: 'archive', if: [['Status', 'is', 'In use']], do: [{ change: 'row', set: { Status: 'Stored' } }] },
      { label: 'Use it again', icon: 'play', if: [['Status', 'in', ['Stored', 'Being repaired', 'Lent out']]], do: [{ change: 'row', set: { Status: 'In use' } }] },
    ],
    BackupJobs: [
      { label: 'It ran today', icon: 'check', if: [['Status', 'isnt', 'Retired']], done: 'Good. Marked as working.', do: [{ change: 'row', set: { LastSuccessAt: '{now}', LastCheckedAt: '{now}', Status: 'OK', LastProblem: null } }] },
      { label: 'I opened a file from it', icon: 'folder-open', if: [['CopyType', 'isnt', 'Sync only']], done: 'Tested. We will ask again in six months.', do: [{ change: 'row', set: { LastRestoreTestDate: '{today}', RestoreTestResult: 'Worked', NextRestoreTestDate: '{today + 6 months}' } }] },
    ],
    SmartDevices: [{ label: 'Changed the battery', icon: 'battery-full', if: [['PowerSource', 'is', 'Battery']], done: 'Fresh battery. The next one is on the calendar.', do: [{ change: 'row', set: { BatteryChangedDate: '{today}', BatteryPercent: 100, BatteryReadAt: '{now}', NextBatteryDate: '{today + BatteryLifeMonths months}' } }] }],
    DriveDetails: [{ label: 'Looks good today', icon: 'check', done: 'Next look in three months.', do: [{ change: 'row', set: { Health: 'Good', LastCheckedDate: '{today}', NextCheckDate: '{today + 3 months}' } }] }, { label: 'It is getting worse', icon: 'triangle-alert', if: [['Health', 'in', ['Good', 'Watch', 'Not checked']]], done: 'Marked failing. Copy it first, then replace it.', do: [{ change: 'row', set: { Health: 'Failing', LastCheckedDate: '{today}' } }, { add: 'Tasks', set: { Name: 'Copy and replace {HardwareItemID.Name}', DueDate: '{today}', Priority: 'High', Status: 'Not started', ModuleCode: 'L01' }, about: 'row' }] }],
    PartsAndRefills: [{ label: 'It came', icon: 'package-check', if: [['Status', 'in', ['Ordered', 'Needed', 'Looking']]], do: [{ change: 'row', set: { Status: 'On hand', QuantityOnHand: 1 } }] }],
    HardwareBuildParts: [{ label: 'It arrived', icon: 'package-check', if: [['Status', 'in', ['Picked', 'Ordered']]], do: [{ change: 'row', set: { Status: 'Arrived' } }] }],
  },
  tools: [
    { key: 'first', resultFirst: true, name: 'What needs you first', icon: 'list-ordered', about: 'Every device, safety and data first, then updates, then batteries and ink.', features: ['L01-01', 'L01-02'], fields: [dev(null, { label: 'Only this one', optional: true, default: null })], run: first },
    { key: 'warranties', resultFirst: true, name: 'What is still under warranty?', icon: 'shield-check', about: 'Every device in one list, with the day its warranty ends.', words: 'which laptops are out of warranty, out of warranty, warranty on all our devices, warranty list, still covered', features: ['L01-01'], fields: [{ key: 'kind', label: 'Kind', type: 'select', options: ({ store }) => [{ value: '', label: 'Every kind' }, ...[...new Set(live(store).map((h) => kindOf(store, h)).filter(Boolean))].sort()], default: '' }], run: warranties },
    { key: 'device', resultFirst: true, name: 'One device, everything about it', icon: 'monitor', about: 'Whose it is, what is inside, when updates and the warranty end, and what it has cost.', features: ['L01-01', 'L01-02'], fields: [dev('l-dev-hal')], run: sheet },
    { key: 'protection', resultFirst: true, name: 'Would a thief get in?', icon: 'shield-check', about: 'Find, encrypt, lock and update, for every device in one look.', features: ['L01-01', 'L01-09'], run: safetyNet },
    { key: 'fix', words: 'spilled coffee on my laptop, spilled water on my computer, laptop got wet, phone got wet, phone in the toilet, dropped my phone in water, water damage, dropped my phone, cracked screen, hard drive is clicking, clicking noise, computer grinding noise, computer won\'t turn on, laptop will not start, black screen, phone is dead, computer virus, pop ups on my computer, charger sparked, swollen battery, puffy battery, bulging battery, phone is bulging, phone is very hot, smells like burning, blue screen, blue screen of death, stop code, computer keeps restarting, computer keeps crashing, phone will not charge', name: 'Fix it, step by step', icon: 'wrench', about: 'Printer not working, computer slow, no sound: easy steps first, for this device. Steps your records already prove are ticked.', features: ['L01-03', 'L01-25'], fields: [{ key: 'problem', label: 'What is wrong', type: 'select', buttons: true, options: ({ store }) => FIXES(store), default: 'slow', hears: TECH_ASKED, blank: true }, dev('l-dev-hal', { optional: true, blank: true, hears: (w, { store }) => { const k = TECH_KIND(w); if (!k) return store.byKey('HardwareItems', 'l-dev-hal')?.ID; return mineOf(store, k)?.ID ?? null; }, where: [HAVE, [KIND, 'in', ['Computer', 'Phone or tablet', 'Network', 'Screen or TV', 'Game console', 'Printer or scanner']]] })], run: fix },
    { key: 'lost', name: 'Lost or stolen', icon: 'map-pin-off', about: 'Lock it, stop the line, sign it out, report it. Erase it last.', features: ['L01-09'], fields: [{ key: 'item', label: 'Which one', type: 'row', table: 'HardwareItems', where: [['Status', 'isnt', 'Gone'], [KIND, 'in', ['Computer', 'Phone or tablet', 'Wearable']]], default: byKey('HardwareItems', 'l-dev-kitt') }, { key: 'how', label: 'What happened', type: 'select', options: ['Lost', 'Stolen'] }, { key: 'seen', label: 'Last seen', type: 'text' }], run: lost },
    { key: 'backups', resultFirst: true, name: 'Are we backed up?', icon: 'database-backup', about: 'Three copies, two kinds of storage, one away from home. A sync does not count.', features: ['L01-05'], fields: [{ key: 'job', label: 'Backup', type: 'row', table: 'BackupJobs', default: byKey('BackupJobs', 'l-bak-mother') }, { key: 'did', label: 'What you did', type: 'select', options: ['Just looking', 'It ran today', 'I opened a file from it', 'It failed'] }], run: backups },
    { key: 'health', words: 'battery health, storage full, phone running hot', resultFirst: true, name: 'Battery, storage and heat', icon: 'heart-pulse', about: 'Where to find the number, what it means, and where it is heading.', features: ['L01-06'], fields: [dev('l-dev-hal'), { key: 'type', label: 'Which number', type: 'select', options: kinds('DeviceReadings', 'ReadingType', ['Battery health', 'Free storage', 'Processor temperature', 'Drive health', 'Battery runtime', 'Startup time', 'Pages printed']), default: 'Free storage' }, { key: 'value', label: 'What it says now', type: 'number', help: 'Leave empty to see what is saved.' }], run: health },
    { key: 'bench', resultFirst: true, name: 'Is it slower than it was?', icon: 'gauge', about: 'The same test on the same device, before and after an update or repair.', features: ['L01-21'], fields: [dev('l-dev-hal', personal), { key: 'type', label: 'Test', type: 'select', options: kinds('DeviceReadings', 'ReadingType', ['Processor score', 'Graphics score', 'Drive read speed', 'Drive write speed', 'Frame rate', 'Startup time']) }, { key: 'test', label: 'Name of the test', type: 'text', help: 'Empty = the last one you used.' }, { key: 'value', label: 'New result', type: 'number' }, { key: 'load', label: 'What it was doing', type: 'select', options: ['Idle', 'Everyday use', 'Full load', 'After restart'] }], run: bench },
    { key: 'how-to', words: 'deleted a file by accident, accidentally deleted a file, recover a deleted file, get back deleted photos, copy and paste, how to paste, open a pages file, pages file on windows, phone says storage is full, out of storage, no space left, make a video call, turn off autocorrect, send a picture, take a screenshot, make text bigger', name: 'How do I?', icon: 'circle-help', about: 'Short steps for this device and its system.', features: ['L01-25', 'L01-06'], fields: [{ key: 'find', label: 'Say it your way', type: 'text', hears: SAID, help: 'One thing at a time, such as "copy and paste" or "storage full". Or pick below.' }, { key: 'job', label: 'Pick a job', type: 'select', options: ({ store }) => [{ value: '', label: 'Pick one' }, ...HOWTO(store)], default: '' }, dev('l-dev-joshua', personal)], run: howTo },
    { key: 'easier', name: 'Easier to see, hear and use', icon: 'accessibility', about: 'Bigger words, captions, voice, less motion and hearing aids, kept so your next device gets them too.', features: ['L01-08'], fields: [{ key: 'help', label: 'What would help', type: 'select', buttons: true, options: ({ store }) => EASIER(store) }, dev('l-dev-tars', personal)], run: easier },
    { key: 'manual', resultFirst: true, name: 'Its manual and reset steps', icon: 'book-open', about: 'A guide belongs to the model, so every device like it shows the same one.', features: ['L01-24', 'L01-26', 'L01-12'], fields: [dev('l-dev-hal'), { key: 'url', label: 'Found one? Paste the link', type: 'text' }], run: manual },
    { key: 'guide-search', name: 'Search every manual', icon: 'search', about: 'Your own marks first, then the text of each guide. Nothing is sent anywhere.', features: ['L01-27', 'L01-26'], fields: [{ key: 'q', label: 'Look for', type: 'text', default: 'panel' }], run: guideSearch },
    { key: 'batteries', resultFirst: true, name: 'Batteries to change', icon: 'battery-low', about: 'By the day each one runs out. Safety sensors come first.', features: ['L01-17'], fields: [{ key: 'item', label: 'I changed', type: 'row', table: 'SmartDevices', where: [['PowerSource', 'is', 'Battery']], sort: 'NextBatteryDate' }], run: batteries },
    { key: 'cables', name: 'Which cable do I need?', icon: 'cable', about: 'Two that look the same can be very different. This finds the right one in the drawer.', features: ['L01-11'], fields: [{ key: 'job', label: 'I want to', type: 'select', options: ['Charge', 'Show a picture', 'Move files or data'] }, { key: 'one', label: 'One end', type: 'select', options: ({ store }) => [{ value: '', label: 'Any' }, ...PLUGS(store)], default: 'USB-C' }, { key: 'two', label: 'Other end', type: 'select', options: ({ store }) => [{ value: '', label: 'Any' }, ...PLUGS(store)], default: '' }], run: cable },
    { key: 'parts', resultFirst: true, name: 'The exact ink, bulb or battery', icon: 'printer', about: 'The number to buy, the one not to, and one press to put it on the list.', features: ['L01-12'], fields: [dev(null, { label: 'Only this one', optional: true, default: byKey('HardwareItems', 'l-dev-marvin') })], run: parts },
    { key: 'fit', resultFirst: true, name: 'Will it fit?', icon: 'puzzle', about: 'Checks a part, charger or cable against the device, spec by spec, and says what it cannot tell.', features: ['L01-16'], fields: [dev('l-dev-hal'), { key: 'part', label: 'A part', type: 'row', table: 'HardwareModels', where: [[KIND, 'in', ['Computer part', 'Storage', 'Power']]], optional: true, default: byKey('HardwareModels', 'l-mod-gpu') }, { key: 'spare', label: 'Or a cable or charger', type: 'row', table: 'CablesAndSpares', optional: true }], run: fit },
    { key: 'new-device', words: 'move to a new phone, set up a new computer, new laptop', resultFirst: true, name: 'A new device, first hour', icon: 'sparkles', about: 'The safe things first, and what to bring over from the old one.', features: ['L01-07'], fields: [dev('l-dev-joshua', { label: 'The new one', ...personal }), dev('l-dev-kitt', { key: 'old', label: 'The one it replaces', optional: true, where: [['HardwareCategoryID.KindGroup', 'in', ['Computer', 'Phone or tablet']]] })], run: newDevice },
    { key: 'let-go', resultFirst: true, name: 'Before a device leaves you', icon: 'package-open', about: 'Sell, give, recycle or return it, with nothing of yours left on it.', features: ['L01-04'], fields: [dev('l-dev-deep', personal)], run: letGo },
    { key: 'loaned', resultFirst: true, name: 'Things to give back', icon: 'undo-2', about: 'Rented, borrowed or from work: what each costs if it is lost, and how it goes back.', features: ['L01-13'], fields: [{ key: 'item', label: 'Sent back', type: 'row', table: 'HardwareItems', where: [['Status', 'isnt', 'Gone'], ['BelongingID.HeldAs', 'notin', ['Owned', 'Shared']], ['BelongingID', 'filled']], optional: true }, { key: 'track', label: 'Tracking number or receipt', type: 'text' }], run: loaned },
    { key: 'repair-or', words: 'fix or replace, worth fixing', resultFirst: true, name: 'Fix it or replace it?', icon: 'scale', about: 'The cost of each more year, either way.', features: ['L01-15'], fields: [dev('l-dev-hal'), { key: 'cost', label: 'Repair costs', type: 'money', help: 'Empty = your latest quote.' }, { key: 'years', label: 'Years it would add', type: 'number' }, { key: 'price', label: 'A new one costs', type: 'money' }], run: repairOr },
    { key: 'repair-guide', resultFirst: true, name: 'Repair it yourself', icon: 'hammer', about: 'Opens repair guides with the model filled in, and keeps quotes and parts together.', features: ['L01-10'], fields: [dev('l-dev-hal'), { key: 'part', label: 'What is broken', type: 'text', help: 'Such as fan, screen or battery.' }, { key: 'price', label: 'Part price', type: 'money' }], run: repairGuide },
    { key: 'vintage', resultFirst: true, name: 'Old machines worth keeping', icon: 'joystick', about: 'What works, what it needs, and what is known about it.', features: ['L01-14'], fields: [dev('l-dev-c64', { where: [['IsCollectible', 'is', 1]] })], run: vintage },
    { key: 'family-help', resultFirst: true, name: "Help a relative with theirs", icon: 'hand-helping', about: 'Their devices, what needs doing, and how a safe help call goes.', features: ['L01-18'], fields: [{ key: 'who', label: 'Who', type: 'select', options: ({ store }) => RELATIVES(store), default: byKey('People', 'p-agatha') }, { key: 'what', label: 'What they called about', type: 'text' }, { key: 'fixed', label: 'What fixed it', type: 'text' }], run: familyHelp },
    { key: 'dark', resultFirst: true, name: 'If the power goes out', icon: 'zap-off', about: 'What in the house stops, what keeps watching, and what to do in the first minutes.', features: ['L01-19'], fields: [{ key: 'hours', label: 'For how long', type: 'select', buttons: true, options: [{ value: 1, label: 'An hour' }, { value: 4, label: 'Four hours or more' }], default: 4 }], run: dark },
    { key: 'power', words: 'what does it cost to run, electric use', resultFirst: true, name: 'What it costs to run', icon: 'zap', about: 'At your own price for power, with what each uses while nobody is there.', features: ['L01-19'], fields: [dev('l-dev-mother', { label: 'Look at one', optional: true }), { key: 'watts', label: 'Watts in use', type: 'number', help: 'From a plug-in meter.' }, { key: 'hours', label: 'Hours a day', type: 'number' }, { key: 'rate', label: 'Price for a kilowatt-hour', type: 'money', help: 'Empty = the price on your electric account.' }], run: power },
    { key: 'server', resultFirst: true, name: 'What stops if this stops?', icon: 'server', about: 'Its drives, its job, and everything that leans on it.', features: ['L01-22'], fields: [dev('l-dev-mother', { label: 'Machine' })], run: server },
    { key: 'build', resultFirst: true, name: 'The computer you are building', icon: 'cpu', about: 'Price, power, missing parts and the last day to send something back.', features: ['L01-20'], fields: [{ key: 'build', label: 'Build', type: 'row', table: 'HardwareBuilds', default: byKey('HardwareBuilds', 'l-build-grid') }], run: build },
  ],
  features: {
    'L01-01': { s: 'works', go: 'tool:device', try: 'Pick a few devices. The page shows who uses it, its system, warranty and what is inside.' },
    'L01-02': { s: 'works', go: 'tool:first', try: 'Look for devices past their last update. Phones and computers rank above the TV.' },
    'L01-03': { s: 'works', go: 'tool:fix', try: 'Pick "My computer is slow" and HAL. The free storage reading tells you which answer to give. Press Yes, and the next step comes up. That fixed it keeps what worked.' },
    'L01-04': { s: 'works', go: 'tool:let-go', try: "Pick Mom's laptop, Deep Thought. It says the backup is not ready before it lets you think about erasing." },
    'L01-05': { s: 'partly', go: 'tool:backups', try: 'See which devices have three copies. The phone photo sync does not count, and the note says why.', gap: 'You mark when a backup ran. Seymour cannot look inside another backup app yet.' },
    'L01-06': { s: 'works', go: 'tool:health', try: 'Pick HAL and Free storage. The line falls and it guesses the month the drive fills up. Type a new number and save it.' },
    'L01-07': { s: 'works', go: 'tool:new-device', try: 'Pick Joshua as the new one and KITT as the old one. The sign-in codes on the old phone come first.' },
    'L01-08': { s: 'works', go: 'tool:easier', try: 'Pick captions, then a device. The path matches that device, and saving it repeats the setting on the next one.' },
    'L01-09': { s: 'works', go: 'tool:lost', try: 'Pick KITT and mark it lost. The fraud number and the accounts on it are at the top, and erase is the last step.' },
    'L01-10': { s: 'link', go: 'tool:repair-guide', try: 'Type "fan" for HAL. The iFixit link has the model and the part filled in already.', gap: 'The guide opens at iFixit. The search is theirs, so a rare model may have none.' },
    'L01-11': { s: 'works', go: 'tool:cables', try: 'Choose "Show a picture" with USB-C on both ends. It picks the USB4 cable, not the charging one that looks the same.' },
    'L01-12': { s: 'works', go: 'tool:parts', try: 'Pick Marvin the printer. It names the toner to buy, the one to skip, and adds it to a shopping list.' },
    'L01-13': { s: 'works', go: 'tool:loaned', try: 'See what the modem and the work laptop would cost if they were lost, and how each goes back.' },
    'L01-14': { s: 'works', go: 'tool:vintage', try: "Open William's Commodore 64. It shows what works, the parts to find and where the paper manual is." },
    'L01-15': { s: 'works', go: 'tool:repair-or', try: 'HAL gets no updates soon, so a cheap repair still loses. Then try Joshua with a $90 repair and an $850 new one.' },
    'L01-16': { s: 'works', go: 'tool:fit', try: 'The graphics card is a third of an inch too long for HAL, and it says so. Then try the memory kit.' },
    'L01-17': { s: 'works', go: 'tool:batteries', try: 'The basement leak sensor is almost out. Press the button and the battery, the log and the spares count all change.' },
    'L01-18': { s: 'works', go: 'tool:family-help', try: 'Pick your mom. You see her devices, what needs doing, last fixes and the rule about who calls whom.' },
    'L01-19': { s: 'works', go: 'tool:power', try: 'Mother runs all day, so she costs more than HAL. Change the price for power and every bar moves.' },
    'L01-20': { s: 'works', go: 'tool:build', try: "Open Elliott's game computer. The price fits the budget, but the case and the motherboard are still missing." },
    'L01-21': { s: 'works', go: 'tool:bench', try: 'HAL lost 12 percent after a system update. Type a second low score and it says the drop is real.' },
    'L01-22': { s: 'works', go: 'tool:server', try: 'Pick Mother to see her two drives and everything that stops with her. Then pick the router.' },
    'L01-23': { s: 'premium', go: 'tab:devices', try: 'Open any device and look at its specs. Later a small helper could read these for you.', gap: 'The helper program that reads specs is a later, paid step. For now you type them.' },
    'L01-24': { s: 'partly', go: 'tool:manual', try: "Open HAL to see the owner's guide, the page you marked and the reset steps together.", gap: 'It opens the maker\'s page. You download the PDF yourself and add it in Files.' },
    'L01-25': { s: 'works', go: 'tool:how-to', try: 'Type "earbuds" or pick a job. Change the device and the steps change with its system.' },
    'L01-26': { s: 'partly', go: 'tab:fix', try: "Scroll to the pages you marked in HAL's guide, with your note about the panel that sticks.", gap: 'You type the page and the words. Marking right on the PDF page comes with the full app.' },
    'L01-27': { s: 'partly', go: 'tool:guide-search', try: 'Search for "panel" or "toner". Your own marks come first, then your notes and reset steps.', gap: 'It searches names, notes, marks and any saved text. Reading the words in a scanned PDF comes later.' },
  },
};

export default wellSaid(tidyModule(elseFor(mod), {
  open: {
    devices: ['tool:first', 'Every device'],
    fix: ['tool:fix', 'tool:call-me'],
    backups: ['tool:backups', 'tool:health'],
    parts: ['tool:batteries', 'tool:parts'],
    'coming-going': ['tool:new-device', 'tool:let-go'],
    server: ['tool:server', 'tool:dark'],
  },
  join: [
    { key: 'manual', name: 'Manuals', about: 'The guide for one device and its reset steps, or a search through every guide you keep.', parts: [['manual', 'For one device'], ['guide-search', 'Search them all']], label: 'Look' },
  ],
  words: { fix: 'printer computer laptop frozen slow broken will not turn on', lost: 'phone stolen missing', backups: 'back up photos copy', batteries: 'dead battery smoke alarm', cables: 'charger cord usb', 'family-help': 'mom dad grandma computer help', easier: 'text bigger large print hearing vision', 'let-go': 'sell recycle old phone', dark: 'power outage blackout' },
  groups: { 'Something is wrong': 'fix call-me lost first repair-or repair-guide', 'How do I?': 'how-to easier manual family-help', 'Keep it safe': 'backups protection health bench', 'Parts and power': 'batteries parts cables fit power dark', 'Coming and going': 'new-device let-go loaned device warranties', 'For the enthusiast': 'server build vintage' },
  add: [[callMe(['L01-18']), 'fix']],
  basic: 'fix devices backups / fix call-me lost easier backups',
}));
