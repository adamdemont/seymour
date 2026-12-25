import * as AtHome from '../core/household.js';
import { tidyModule } from './short.js';
import { speedHere } from './by-hand.js';
import { byKey } from './tech.js';
import { KIDS } from './software.js';
import { CARRIERS, FAILS, HOW, ONMAP, addresses, credit, deadSpots, enough, guestCard, kids, kit, mainRooms, map, mobile, moving, network, outage, publicWifi, records, remote, routerCare, signal, slow, smart, speed, travel, who, wired, wrong, TROUBLE } from './networks.js';
import { elseFor, wellSaid } from './work-else.js';

const room = (k, o = {}) => ({ key: 'room', label: 'Room', type: 'row', table: 'Rooms', where: mainRooms, sort: 'Name', default: byKey('Rooms', k), ...o });
const homeNet = { key: 'net', label: 'Network', type: 'row', table: 'Networks', where: [['NetworkType', 'is', 'Home']], default: byKey('Networks', 'l-net-home') };
const line = (o = {}) => ({ key: 'line', label: 'Phone line', type: 'row', table: 'PhoneLines', where: [['Status', 'is', 'Active']], default: byKey('PhoneLines', 'l-line-elliott'), ...o });
const how = { key: 'how', label: 'Connected by', type: 'select', options: HOW }; const change = { key: 'change', label: 'What you changed first', type: 'text', help: 'Such as "moved the router". Then you can see if it helped.' };
const IN_USE = ['Status', 'notin', ['Gone', 'Stolen', 'Lost']];

const mod = {
  code: 'L03', icon: 'network',
  blurb: 'Say what is wrong with the internet, Wi-Fi or phone, and get the steps. The rest is here when you want it.',
  glance: [
    { label: 'Your internet', kind: 'tool', tool: 'speed' },
    { label: 'On your Wi-Fi', kind: 'tool', tool: 'who' },
    { label: 'Router care', kind: 'next', table: 'NetworkEquipment', field: 'NextCareDate' },
  ],
  tabs: [
    { id: 'wrong', name: 'What is wrong?', basic: true, blocks: [
      { tool: 'wrong' },
      { name: 'Every outage', table: 'Outages', view: 'timeline', date: 'StartedAt', where: [['OutageKind', 'in', ['Internet', 'Mobile', 'Phone']]], show: ['Problem', 'WhoseProblem', 'CauseText', 'CreditAsked', 'CreditStatus'], addName: 'an outage', add: { OutageKind: 'Internet', Problem: 'Down' } },
    ] },
    { id: 'networks', name: 'Your Wi-Fi', basic: true, blocks: [
      { tool: 'guest-card' },
      { name: 'Every network you use', table: 'Networks', view: 'cards', group: 'NetworkType', where: [['Status', 'isnt', 'Forgotten']], show: ['SSID', 'Security', 'ServiceSubscriptionID', 'EstablishmentID', 'LastUsedDate'], addName: 'a network' },
      { tool: 'network' },
      { tool: 'router-care' },
      { tool: 'kit' },
      { name: 'Your boxes', table: 'NetworkEquipment', view: 'cards', show: ['EquipmentRole', 'FirmwareVersion', 'UpdatesItself', 'NextCareDate', 'LightsText'], addName: 'a box' },
    ] },
    { id: 'devices', name: 'Devices', basic: true, blocks: [
      { tool: 'who' },
      { name: 'Every device seen', table: 'NetworkDevices', view: 'list', group: 'Trust', sort: 'LastSeenAt down', show: ['NetworkID', 'ConnectsBy', 'IPAddress', 'LastSeenAt', 'WhatIFound'], addName: 'a device', add: { AddedFrom: 'You' } },
    ] },
    { id: 'phones', name: 'Phones and trips', blocks: [
      { tool: 'mobile' },
      { name: 'Phone lines', table: 'PhoneLines', view: 'cards', where: [['Status', 'isnt', 'Canceled']], show: ['PersonID', 'HardwareItemID', 'LineCost', 'DataAllowanceGB', 'TransferLock'], addName: 'a line' },
      { tool: 'signal' },
      { name: 'Data used each month', table: 'DataUse', view: 'table', where: [['PhoneLineID', 'filled']], sort: 'PeriodStartDate down', show: ['PhoneLineID', 'PeriodStartDate', 'UsedGB', 'HotspotGB', 'OverageCost'], addName: 'a month' },
      { name: 'Plans you are looking at', table: 'ServicePlanOptions', view: 'cards', show: ['ServiceKind', 'MonthlyPrice', 'PriceAfterPromo', 'DownloadMbps', 'Verdict', 'OfferEndDate'], addName: 'a plan' },
      { tool: 'travel' },
      { name: 'Connections for trips', table: 'TripConnections', view: 'cards', show: ['TripID', 'HardwareItemID', 'DataGB', 'Price', 'Status', 'InstallByDate'], addName: 'a travel plan' },
      { tool: 'moving' },
    ] },
    { id: 'kids', name: 'Kids', for: AtHome.kids, why: 'there are no children here yet.', blocks: [
      { tool: 'kids' },
      { name: 'Rules that are set', table: 'ChildAccessRules', view: 'cards', group: 'PersonID', show: ['RuleType', 'HardwareItemID', 'IsOn', 'DaysText', 'Details', 'ReviewDate'], addName: 'a rule' },
      { name: 'Screen time by week', table: 'ScreenTime', view: 'table', sort: 'WeekStartDate down', show: ['PersonID', 'WeekStartDate', 'Hours', 'TargetHours', 'TopSoftwareProductID'], addName: 'a week' },
    ] },
    { id: 'advanced', name: 'For the network person', note: "For the person who runs the network. Everyone else can skip it.", blocks: [
      { tool: 'map' },
      { tool: 'wired' },
      { name: 'Cables', table: 'NetworkLinks', view: 'table', show: ['CableGrade', 'LengthFeet', 'MeasuredMbps', 'Status', 'Notes'], addName: 'a cable' },
      { name: 'Wall jacks', table: 'WallJacks', view: 'cards', show: ['RoomID', 'JackType', 'WorkState', 'WhereText'], addName: 'a jack' },
      { name: 'What talks to what', table: 'SmartDevices', view: 'list', group: 'Radio', show: ['HubItemID', 'WorksWithoutInternet', 'IfItFails', 'LastSeenAt'], add: false },
      { name: 'Every test', table: 'ConnectionTests', view: 'table', sort: 'TestedAt down', show: ['TestedAt', 'RoomID', 'ConnectedBy', 'DownloadMbps', 'UploadMbps', 'SignalDBM', 'ChangeText'], add: false },
      { tool: 'addresses' },
      { name: 'Open doors', table: 'PortForwards', view: 'table', show: ['OutsidePort', 'Protocol', 'IsOpen', 'AllowedFrom', 'Reason', 'ReviewDate'], addName: 'an open port' },
      { name: 'Checks from outside', note: 'A sample. Checking your own address from outside is a later step.', table: 'OpenDoorChecks', view: 'list', sort: 'CheckedAt down', show: ['PortNumber', 'ServiceGuess', 'Verdict', 'CheckedAt', 'Notes'], add: false },
      { name: 'The words, in plain English', table: 'TechTerms', view: 'list', group: 'TermKind', show: ['PlainText', 'Verdict', 'RiskText', 'InsteadText', 'CheckedDate'], add: false },
    ] },
  ],
  actions: {
    Networks: [
      { label: 'Forget it', icon: 'wifi-off', if: [['NetworkType', 'is', 'Public'], ['Status', 'isnt', 'Forgotten']], done: 'Marked. Now forget it on the phone too.', do: [{ change: 'row', set: { Status: 'Forgotten', AutoJoins: 0 } }] },
      { label: 'It is out', icon: 'cloud-off', if: [['NetworkType', 'is', 'Home']], done: 'The clock is running. Open "The internet is out" for the steps.', do: [{ add: 'Outages', set: { OutageKind: 'Internet', Problem: 'Down', StartedAt: '{now}', NetworkID: '{ID}', HomeID: '{HomeID.ID}', ServiceSubscriptionID: '{ServiceSubscriptionID.ID}', FoundBy: 'You' }, unless: [['NetworkID', 'is', '{ID}'], ['EndedAt', 'empty']] }] },
      { label: 'I changed the password', icon: 'key-round', if: [['NetworkType', 'in', ['Home', 'Guest', 'Smart home']], ['SSID', 'filled']], done: 'Dated. The new one goes in your password manager, not here.', do: [{ change: 'row', set: { PasswordChangedDate: '{today}' } }] },
    ],
    NetworkEquipment: [{ label: 'Restarted it', icon: 'power', do: [{ change: 'row', set: { LastRestartDate: '{today}' } }] }, { label: 'Care is done', icon: 'check', done: 'Next time in 90 days.', do: [{ change: 'row', set: { FirmwareCheckedDate: '{today}', NextCareDate: '{today + 90 days}' } }] }],
    NetworkDevices: [
      { label: 'I know this one', icon: 'user-check', if: [['Trust', 'in', ['Checking', 'Unknown']]], do: [{ change: 'row', set: { Trust: 'Known' } }] },
      { label: 'Block it', icon: 'ban', if: [['Trust', 'in', ['Checking', 'Unknown', 'Guest']]], done: 'Marked blocked here. Block it on the router too.', do: [{ change: 'row', set: { Trust: 'Blocked', InternetAccess: 'None' } }] },
    ],
    PortForwards: [{ label: 'Close it', icon: 'door-closed', if: [['IsOpen', 'is', 1]], done: 'Marked closed. Take it off the router too.', do: [{ change: 'row', set: { IsOpen: 0, ClosedDate: '{today}' } }] }, { label: 'Still needed', icon: 'calendar-check', if: [['IsOpen', 'is', 1]], do: [{ change: 'row', set: { ReviewDate: '{today + 6 months}' } }] }],
    ChildAccessRules: [{ label: 'Turn it on', icon: 'toggle-right', if: [['IsOn', 'is', 0]], do: [{ change: 'row', set: { IsOn: 1, SetDate: '{today}', ReviewDate: '{today + 6 months}' } }] }, { label: 'We talked it over', icon: 'messages-square', if: [['IsOn', 'is', 1]], done: 'Look at it again in six months.', do: [{ change: 'row', set: { ReviewDate: '{today + 6 months}' } }] }],
    PhoneLines: [{ label: 'The locks are on', icon: 'lock', if: [['LineType', 'is', 'Mobile'], ['Status', 'is', 'Active']], do: [{ change: 'row', set: { TransferLock: 'On', SIMChangeLock: 'On', LocksCheckedDate: '{today}' } }] }],
    TripConnections: [{ label: 'Bought it', icon: 'shopping-cart', if: [['Status', 'is', 'Considering']], do: [{ change: 'row', set: { Status: 'Bought', PaidDate: '{today}' } }] }, { label: 'It is installed', icon: 'check', if: [['Status', 'is', 'Bought']], do: [{ change: 'row', set: { Status: 'Installed' } }] }],
    ServicePlanOptions: [{ label: 'Best so far', icon: 'star', if: [['Verdict', 'is', 'Looking']], do: [{ change: 'row', set: { Verdict: 'Best so far' } }] }, { label: 'Rule it out', icon: 'x', if: [['Verdict', 'in', ['Looking', 'Best so far']]], do: [{ change: 'row', set: { Verdict: 'Ruled out' } }] }],
  },
  tools: [
    { key: 'wrong', basic: true, name: 'What is wrong?', icon: 'circle-help', about: 'Pick what you see: no internet, slow, one room, one device, no signal or a stranger on the Wi-Fi. You get the steps. For when the internet is down or not working.', features: ['L03-02', 'L03-06'], fields: [{ key: 'what', label: 'What do you see?', type: 'select', buttons: true, options: TROUBLE, default: ({ store }) => TROUBLE[store.where('Outages', (o) => !o.EndedAt && o.OutageKind === 'Internet').length ? 0 : 1] }, room('room-garage', { when: (v) => v.what === TROUBLE[2] })], run: wrong },
    { key: 'slow', basic: true, resultFirst: true, name: 'Why is it slow?', icon: 'gauge', about: 'From the street to the room: finds which part is slow, then the steps for it.', features: ['L03-02'], fields: [{ key: 'where', label: 'Where', type: 'select', options: ['At home, on Wi-Fi', 'By cable', 'Away, on my phone'] }, homeNet, room('room-garage', { when: (v) => v.where !== 'Away, on my phone' }), line({ when: (v) => v.where === 'Away, on my phone' })], run: slow },
    { key: 'outage', basic: true, name: 'The internet is out', icon: 'cloud-off', about: 'What to check, who to call and how to use your phone instead. Works with no internet.', features: ['L03-06'], fields: [homeNet, { key: 'what', label: 'Right now', type: 'select', options: ['Working through it', 'It just went down', 'It is back'] }], run: outage },
    { key: 'speed', resultFirst: true, name: 'Speed log', icon: 'chart-column', about: 'Every test by room, beside the plan you pay for.', features: ['L03-03'], fields: [room('room-office'), how, { key: 'down', label: 'Download (Mbps)', type: 'number' }, { key: 'up', label: 'Upload (Mbps)', type: 'number' }, { key: 'ping', label: 'Ping (ms)', type: 'number' }, { key: 'busy', label: 'Was the house busy?', type: 'checkbox' }, change], run: speed },
    { key: 'dead-spots', resultFirst: true, name: 'Dead spots', icon: 'signal-low', about: 'Signal by room, what moving the router did, and where an extender would go.', features: ['L03-13'], fields: [room('room-garage'), { ...how, options: HOW.slice(1) }, { key: 'signal', label: 'Signal, such as -67', type: 'number', help: 'Your phone\'s Wi-Fi details show it, or a Wi-Fi meter app.' }, { key: 'down', label: 'Download (Mbps)', type: 'number' }, change], run: deadSpots },
    { key: 'enough', resultFirst: true, name: 'Is it fast enough for us?', icon: 'users', about: 'Add up what runs at the same time, beside the speed you really get.', features: ['L03-03', 'L03-09'], fields: [{ key: 'tv', label: 'TVs in 4K', type: 'number', default: 2 }, { key: 'hd', label: 'Tablets or phones with video', type: 'number', default: 2 }, { key: 'calls', label: 'Video calls', type: 'number', default: 1 }, { key: 'games', label: 'Online games', type: 'number', default: 1 }, { key: 'cams', label: 'Cameras sending video', type: 'number', default: 1 }], run: enough },
    { key: 'credit', resultFirst: true, name: 'Getting what I pay for', icon: 'receipt', about: 'Your hours down and your real speed, turned into a fair amount and the words to say.', features: ['L03-11'], fields: [{ key: 'want', label: 'Ask for', type: 'select', options: ['A credit', 'A lower price', 'A visit to fix it'] }, { key: 'days', label: 'Look back (days)', type: 'number', default: 90 }], run: credit },
    { key: 'map', name: 'Network map', resultFirst: true, icon: 'waypoints', about: 'From the street to the last sensor. Switch a box off and see what goes dark.', features: ['L03-15'], fields: [{ key: 'off', label: 'What if this stops?', type: 'select', options: ({ store }) => ONMAP(store), default: '' }], run: map },
    { key: 'wired', resultFirst: true, name: 'What plugs in where', icon: 'ethernet-port', about: 'Jack to port to device, and the one old cable that holds a fast line back.', features: ['L03-20'], run: wired },
    { key: 'who', basic: true, resultFirst: true, name: 'Who is on my Wi-Fi?', icon: 'scan-search', about: 'Strangers first. Paste the list from your router to check everyone at once.', features: ['L03-12'], fields: [{ key: 'paste', label: 'Paste your router\'s list', type: 'textarea', help: 'One device a line: a name, its address, or both.' }], run: who },
    { key: 'guest-card', basic: true, name: 'Guest Wi-Fi card', icon: 'qr-code', about: 'A code guests scan to join. Drawn on this device, and the password is never kept.', features: ['L03-08'], fields: [{ key: 'net', label: 'Network', type: 'row', table: 'Networks', where: [['SSID', 'filled'], ['NetworkType', 'in', ['Guest', 'Home']]], default: byKey('Networks', 'l-net-guest') }, { key: 'pass', label: 'Guest password', type: 'secret', help: 'Typed each time. It is gone when you leave this page.' }], run: guestCard },
    { key: 'router-care', resultFirst: true, name: 'Look after the router', icon: 'router', about: 'Five settings that matter, then a five-minute round every three months.', features: ['L03-04'], fields: [{ key: 'box', label: 'Router', type: 'row', table: 'NetworkEquipment', where: [['EquipmentRole', 'has', 'router']], default: byKey('NetworkEquipment', 'l-eq-nar') }], run: routerCare },
    { key: 'kit', resultFirst: true, name: 'Rent the box, or buy one?', icon: 'package', about: 'Every modem, router and switch with its age, and when your own would pay for itself.', features: ['L03-24'], fields: [{ key: 'fee', label: 'Rent each month', type: 'money', help: 'Empty = the fee on your plan.' }, { key: 'price', label: 'Price of your own', type: 'money', default: 100, help: 'A guess to start with. Type a real one.' }], run: kit },
    { key: 'network', resultFirst: true, name: 'One network, everything about it', icon: 'wifi', about: 'Provider, plan, boxes, lock and who is on it.', features: ['L03-01', 'L03-19'], fields: [{ key: 'net', label: 'Network', type: 'row', table: 'Networks', default: byKey('Networks', 'l-net-home') }], run: network },
    { key: 'public', resultFirst: true, name: 'Public Wi-Fi to forget', icon: 'coffee', about: 'Where you joined, what your phone rejoins by itself, and how to forget it.', features: ['L03-23'], fields: [{ key: 'net', label: 'Forget', type: 'row', table: 'Networks', where: [['NetworkType', 'is', 'Public'], ['Status', 'isnt', 'Forgotten']], default: byKey('Networks', 'l-net-diner') }, { key: 'item', label: 'Steps for', type: 'row', table: 'HardwareItems', where: [IN_USE, ['HardwareCategoryID.KindGroup', 'in', ['Computer', 'Phone or tablet']]], default: byKey('HardwareItems', 'l-dev-kitt') }], run: publicWifi },
    { key: 'mobile', resultFirst: true, name: 'Is there a better phone plan?', icon: 'smartphone', about: 'Data by line, then other plans with the phone credits you would lose counted in.', features: ['L03-05'], fields: [line({ label: 'Log a month for', optional: true }), { key: 'used', label: 'GB used', type: 'number' }], run: mobile },
    { key: 'signal', name: 'Signal at my places', icon: 'signal', about: 'Bars by company at home, work and school, with the official maps beside them.', features: ['L03-22'], fields: [{ key: 'place', label: 'Place', type: 'row', table: 'SavedPlaces', default: byKey('SavedPlaces', 'place-mom') }, { key: 'bars', label: 'Bars (0 to 5)', type: 'number' }, { key: 'call', label: 'A call was', type: 'select', options: [{ value: '', label: 'Not tried' }, 'Clear', 'Breaks up', 'Drops', 'No calls'] }, { key: 'friend', label: 'Whose company', type: 'select', options: ({ store }) => CARRIERS(store) }, line({ default: byKey('PhoneLines', 'l-line-rowan'), when: (v) => v.bars !== null && v.bars !== undefined && v.bars !== '' })], run: signal },
    { key: 'kids', name: 'Safe internet for a child', icon: 'baby', about: 'Filter, bedtime, limits and buying on each device, and what slips past.', features: ['L03-07'], fields: [{ key: 'who', label: 'Child', type: 'select', options: ({ store }) => KIDS(store) }, { key: 'item', label: 'Steps for', type: 'row', table: 'HardwareItems', where: [IN_USE, ['HardwareCategoryID.KindGroup', 'in', ['Computer', 'Phone or tablet', 'Game console']]], optional: true, help: 'Empty = their first device.' }, { key: 'rule', label: 'Turn on', type: 'select', options: [{ value: '', label: 'Just looking' }, 'Content filter', 'Device bedtime', 'Daily time limit', 'Purchase approval', 'App approval'] }, { key: 'from', label: 'Bedtime starts', type: 'text', help: 'Such as 21:00.' }], run: kids },
    { key: 'smart', resultFirst: true, name: 'If this stops, what else does?', icon: 'house-wifi', about: 'A hub, an app or the internet. Safety devices first, with what to do by hand.', features: ['L03-21'], fields: [{ key: 'what', label: 'What stops', type: 'select', options: ({ store }) => FAILS(store), default: 'net' }], run: smart },
    { key: 'travel', resultFirst: true, name: 'Data on a trip', icon: 'plane', about: 'How much you need, which phones can use a travel plan, and codes that still go home.', features: ['L03-10'], fields: [{ key: 'trip', label: 'Trip', type: 'row', table: 'Trips', where: [['ID', 'filled']], default: byKey('Trips', 'l-trip-toronto') }, { key: 'maps', label: 'Hours a day: maps, web, mail', type: 'number', default: 3 }, { key: 'music', label: 'Hours a day: music', type: 'number', default: 1 }, { key: 'video', label: 'Hours a day: video', type: 'number', default: 0 }, { key: 'calls', label: 'Hours a day: video calls', type: 'number', default: 0.5 }], run: travel },
    { key: 'moving', resultFirst: true, name: 'Moving my internet', icon: 'truck', about: 'The dates that matter, the box to send back and the first-year cost at the new place.', features: ['L03-09'], fields: [{ key: 'date', label: 'Moving day', type: 'date' }, { key: 'plan', label: 'New plan', type: 'row', table: 'ServicePlanOptions', where: [['ServiceKind', 'in', ['Home internet', 'Mobile home internet']], ['MonthlyPrice', 'filled']], optional: true, default: byKey('ServicePlanOptions', 'l-plan-fiber') }], run: moving },
    { key: 'addresses', resultFirst: true, name: 'Addresses and subnets', icon: 'binary', about: 'Who has which address, what clashes, the next free one, and a calculator.', features: ['L03-16'], fields: [{ key: 'net', label: 'Network', type: 'row', table: 'Networks', where: [['Subnet', 'filled']], default: byKey('Networks', 'l-net-home') }, { key: 'cidr', label: 'Or work out a range', type: 'text', help: 'Such as 10.0.4.0/22.' }], run: addresses },
    { key: 'records', resultFirst: true, name: 'What a domain says', icon: 'file-search', about: 'Each record in plain words, what mail needs, and anything nobody remembers adding.', features: ['L03-17'], fields: [{ key: 'domain', label: 'Domain', type: 'row', table: 'Domains', default: byKey('Domains', 'l-dom-friends') }], run: records },
    { key: 'remote', resultFirst: true, name: 'Ways in from outside', icon: 'door-open', about: 'Each VPN and remote sign-in: why, who, when its key ends, and which to close.', features: ['L03-14'], fields: [{ key: 'way', label: 'I closed', type: 'row', table: 'RemoteAccess', where: [['EndedDate', 'empty']], optional: true }, { key: 'note', label: 'Check a note before you save it', type: 'text' }], run: remote },
  ],
  features: {
    'L03-01': { s: 'works', go: 'tool:network', try: 'Pick Maple Street for the plan, boxes and addresses. Then pick Tricorder Mobile: the same page shows phone lines instead.' },
    'L03-02': { s: 'works', go: 'tab:wrong', try: "Press each answer under What do you see? and read the steps. Then open Why is it slow? under Tools: pick the garage, then the kitchen, and see each part from the street in. Then pick \"Away, on my phone\" and Elliott's line: it used up its data." },
    'L03-03': { s: 'link', go: 'tool:speed', try: 'Open the speed test, type what it says and save. The bar for that room changes at once.', gap: 'The test runs on their site. You type the numbers in.' },
    'L03-04': { s: 'works', go: 'tool:router-care', try: "Pick Narcissus: a known flaw comes first. Then pick Mom's router, which still has the sign-in from its sticker." },
    'L03-05': { s: 'works', go: 'tool:mobile', try: "Elliott went over his 5 GB. The other plan looks cheaper, but Morgan's phone credits are counted against it." },
    'L03-06': { s: 'works', go: 'tool:outage', try: 'Press "It just went down" and save to start the clock. Come back, press "It is back", and the hours are ready for a credit.' },
    'L03-07': { s: 'works', go: 'tool:kids', try: "Pick Elliott. The console's buying rule switched itself off, and his phone slips past the router. Then turn on a rule for Newt." },
    'L03-08': { s: 'works', go: 'tool:guest-card', try: 'Type any eight letters as the guest password and scan the code. Pick Maple Street and it refuses. Leave and come back: the password is gone.' },
    'L03-09': { s: 'works', go: 'tool:moving', try: 'Pick a moving day two months out. You get dated steps, the $150 for a lost modem and the first-year price of the fiber plan.' },
    'L03-10': { s: 'works', go: 'tool:travel', try: "Pick the Toronto trip. Rowan's travel plan is big enough, Morgan's phone is locked, and the bank still texts the home number." },
    'L03-11': { s: 'works', go: 'tool:credit', try: 'Your outages and fair tests become a letter with an amount. Change it to "A lower price" and it uses the fiber offer.' },
    'L03-12': { s: 'partly', go: 'tool:who', try: 'One phone shows up only at 3 a.m. Paste "lamp 192.168.42.99 00:00:5E:00:53:99" and it is marked new.', gap: "It doesn't name the maker by itself yet. It links to the official list." },
    'L03-13': { s: 'works', go: 'tool:dead-spots', try: 'The garage went up 13 points after the router moved to the bookcase. Add a room with its signal and it takes its place in the list.' },
    'L03-14': { s: 'works', go: 'tool:remote', try: 'The Weyland VPN is from a job that ended, so it says close it. The key for Way home ends soon.' },
    'L03-15': { s: 'works', go: 'tool:map', try: 'See the house from the street to the sensors. Pick Corridor switch and Mother and the TV turn red.' },
    'L03-16': { s: 'works', go: 'tool:addresses', try: "See the next free address and the game port nobody needs now. Then type 10.0.4.0/22 to see it holds 1,022 devices." },
    'L03-17': { s: 'net', go: 'tool:records', try: 'Pick willoughbystop.example.org. One record nobody remembers comes first, and the rule for fake mail is missing.', gap: 'The records are a sample copy. The real app looks them up when you ask.' },
    'L03-18': { s: 'premium', go: 'tab:advanced', try: 'Look at "Checks from outside" for a sample: two open doors, one expected and one to close.', gap: 'A check from outside needs our server, so it is a later, paid step.' },
    'L03-19': { s: 'works', go: 'tab:networks', try: 'Scroll to every network you use, grouped by kind. Home, work, school, Bluetooth and the diner are all there.' },
    'L03-20': { s: 'works', go: 'tool:wired', try: 'The TV is held back by one old Cat 5 cable. See which ports are free and which one is dead.' },
    'L03-21': { s: 'works', go: 'tool:smart', try: 'Pick Stepford hub: the leak sensor comes first, with what to do by hand. Then pick The internet.' },
    'L03-22': { s: 'works', go: 'tool:signal', try: "At Mom's house your company has two bars and Blue Box has four. Add bars for another place." },
    'L03-23': { s: 'works', go: 'tool:public', try: "Your phone still joins the Busy Bee's Wi-Fi by itself. Follow the steps, then press the button to mark it forgotten." },
    'L03-24': { s: 'works', go: 'tool:kit', try: 'The modem is rented for $14 a month. Change the price of your own and see the month it pays off.' },
  },
};

export default wellSaid(elseFor(tidyModule(mod, {
  open: {
    networks: ['tool:guest-card', 'tool:router-care'],
    phones: ['tool:mobile', 'Phone lines'],
    kids: ['tool:kids', 'Rules that are set'],
    advanced: ['tool:map'],
  },
  join: [
    { key: 'speed', name: 'Is it fast enough?', about: 'Every speed test beside the plan you pay for, and what your house needs at once.', parts: [['speed', 'What we really get'], ['enough', 'What we need']], label: 'Show' },
  ],
  words: { wrong: 'internet wifi not working no signal', slow: 'wifi slow buffering', outage: 'internet down out', 'guest-card': 'wifi password guest visitors', who: 'stranger neighbor using wifi', mobile: 'cheaper phone plan data', 'dead-spots': 'weak wifi upstairs', kids: 'screen time parental controls bedtime', travel: 'roaming abroad phone' },
  groups: { 'Something is wrong': 'wrong speed-here slow outage dead-spots speed credit', 'Your Wi-Fi': 'guest-card who router-care kit network', 'Phones and trips': 'mobile signal travel moving public', 'Kids': 'kids', 'For the network person': 'map wired smart addresses records remote' },
  add: [[speedHere(['L03-03']), 'wrong']],
})));
