import { tidyModule } from './short.js';
import { SAID } from './hears.js';
import { byKey } from './tech.js';
import { KIDS, SYSTEMS, TARGETS, aiTools, appHelp, appSaid, beforeUpdate, bug, canIt, command, convert, getData, instead, kidsApp, licenses, overlap, permissions, project, reinstall, selfHosted, settings, techBill, shortcuts, site, snippet, status, switchTo, systemsList, trials, updates, whichApp } from './software.js';
import { wellSaid } from './work-else.js';

const HAVE = ['Status', 'notin', ['Gone', 'Stolen', 'Lost']];
const dev = (k, o = {}) => ({ key: 'item', label: 'Device', type: 'row', table: 'HardwareItems', where: [HAVE, ['HardwareCategoryID.KindGroup', 'in', ['Computer', 'Phone or tablet']]], sort: 'Name', default: byKey('HardwareItems', k), ...o });
const app = (k, o = {}) => ({ key: 'app', label: 'App or system', type: 'row', table: 'SoftwareProducts', sort: 'Name', default: k ? byKey('SoftwareProducts', k) : null, ...o });
const OPEN = ['Status', 'notin', ['Resolved', 'Closed']]; const RUNNING = ['SoftwareProductID.SoftwareType', 'isnt', 'Operating system'];

const mod = {
  code: 'L02', icon: 'app-window',
  blurb: 'What runs on every device, what needs an update, what you pay for and how to get your things out.',
  glance: [
    { label: 'Updates', kind: 'tool', tool: 'updates' },
    { label: 'Free trials', kind: 'tool', tool: 'trials' },
    { label: 'Settings', kind: 'tool', tool: 'settings' },
    { label: 'Next name to renew', kind: 'next', table: 'Domains', field: 'ExpirationDate', where: [['Status', 'isnt', 'Letting it go']] },
  ],
  tabs: [
    { id: 'help', name: 'Help', blocks: [
      { tool: 'status' },
      { tool: 'app-help' },
      { tool: 'shortcuts' },
      { name: 'Problems and reports', table: 'SupportTickets', view: 'list', sort: 'OpenedAt down', where: [['SoftwareProductID', 'filled']], show: ['TicketType', 'Status', 'ReplyText', 'FixedInVersionID'], addName: 'a problem' },
      { tool: 'bug' },
    ] },
    { id: 'apps', name: 'Apps and updates', blocks: [
      { tool: 'updates' },
      { name: 'Every app and system', table: 'SoftwareProducts', view: 'cards', group: 'MyStatus', sort: 'Name', where: [['SoftwareType', 'isnt', 'Library/Framework']], show: ['SoftwareType', 'ForWhat', 'PriceText', 'WorksOffline', 'EndsDate'], addName: 'an app', add: { MyStatus: 'Using', SoftwareType: 'Application' } },
      { name: 'What is on which device', table: 'SoftwareInstallations', view: 'table', group: 'HardwareItemID', where: [['Status', 'isnt', 'Removed']], show: ['SoftwareVersionID', 'LastUsedDate', 'UpdatedDate', 'SizeGB', 'Reinstall'], addName: 'an app on a device' },
      { tool: 'systems' },
      { name: 'Updates planned and done', table: 'UpgradePlans', view: 'cards', show: ['ToVersionID', 'Verdict', 'VerdictReason', 'PlannedDate', 'Result'], addName: 'an update' },
      { name: 'Versions we know about', table: 'SoftwareVersions', view: 'list', sort: 'EndOfSupportDate', show: ['ReleaseDate', 'EndOfSupportDate', 'IsSecurityUpdate', 'KnownProblems'], add: false },
    ] },
    { id: 'paid', name: 'Paid apps', blocks: [
      { tool: 'trials' },
      { tool: 'tech-bill' },
      { name: 'Licenses and purchases', note: 'Where each key is kept, never the key.', table: 'SoftwareLicenses', view: 'cards', show: ['LicenseType', 'Seats', 'KeyKeptWhere', 'UpdatesUntilDate', 'MovesToNewDevice'], addName: 'a license' },
      { tool: 'licenses' },
      { tool: 'overlap' },
      { tool: 'instead' },
    ] },
    { id: 'data', name: 'My data and new devices', blocks: [
      { tool: 'get-data' },
      { name: 'Copies from each service', table: 'DataExports', view: 'cards', show: ['Status', 'LastExportDate', 'StoredWhere', 'OpenedDate', 'NextExportDate'], addName: 'a service' },
      { tool: 'permissions' },
      { name: 'What each app can use', table: 'AppPermissions', view: 'table', show: ['SoftwareInstallationID', 'PermissionType', 'Access', 'Needed', 'WantedAccess'], addName: 'a permission' },
      { tool: 'convert' },
      { tool: 'reinstall' },
      { tool: 'switch' },
      { tool: 'settings' },
      { name: 'Settings you changed', table: 'SettingChanges', view: 'list', sort: 'ChangedDate down', show: ['HardwareItemID', 'OldValue', 'NewValue', 'WhyText', 'Status'], addName: 'a setting' },
    ] },
    { id: 'kids', name: 'Kids and AI', blocks: [
      { tool: 'kids-app' },
      { name: 'What you decided', table: 'ChildApprovals', view: 'cards', where: [['SoftwareProductID', 'filled']], show: ['PersonID', 'Decision', 'ChatSetting', 'PurchaseSetting', 'AskAgainDate'], add: false },
      { tool: 'ai-tools' },
      { name: 'AI tools', table: 'AITools', view: 'cards', show: ['PersonID', 'TrainsOnIt', 'MyTrainingSetting', 'KeepsWhatYouType', 'NextReviewDate'], addName: 'an AI tool' },
    ] },
    { id: 'code', name: 'Websites and code', note: "For the person who runs a website or writes code. Everyone else can skip it.", blocks: [
      { tool: 'site' },
      { name: 'Names you own or look after', table: 'Domains', view: 'cards', sort: 'ExpirationDate', show: ['Status', 'RegistrarOrganizationID', 'IsAutoRenew', 'WebsiteCertificateEndDate', 'ContactPersonID'], addName: 'a domain' },
      { name: 'Websites', table: 'Websites', view: 'list', show: ['URL', 'Status', 'HostOrganizationID', 'CertificateEndDate'], addName: 'a website' },
      { tool: 'self-hosted' },
      { name: 'Apps you run yourself', table: 'SelfHostedApps', view: 'cards', show: ['HardwareItemID', 'ReachableFrom', 'LastStatus', 'NextUpdateDate', 'BackupJobID'], addName: 'an app you run' },
      { tool: 'command' },
      { tool: 'snippet' },
      { name: 'Your snippets', table: 'Snippets', view: 'list', where: [['IsFromLibrary', 'isnt', 1]], sort: 'UseCount down', show: ['SnippetType', 'PlatformProductID', 'UseCount', 'IsRisky'], addName: 'a snippet' },
      { tool: 'project' },
      { name: 'Projects you follow', table: 'Repositories', view: 'list', show: ['Relationship', 'LatestVersionID', 'LastReleaseDate', 'WhyText'], addName: 'a project' },
    ] },
  ],
  actions: {
    SoftwareProducts: [
      { label: 'Stop using it', icon: 'circle-off', if: [['MyStatus', 'is', 'Using'], ['SoftwareType', 'isnt', 'Operating system']], done: 'Moved to the ones you used before.', do: [{ change: 'row', set: { MyStatus: 'Used before' } }] },
      { label: 'We use this now', icon: 'check', if: [['MyStatus', 'in', ['Considering', 'Used before']]], do: [{ change: 'row', set: { MyStatus: 'Using' } }] },
    ],
    SoftwareInstallations: [
      { label: 'Used it today', icon: 'mouse-pointer-click', if: [['Status', 'isnt', 'Removed'], RUNNING], do: [{ change: 'row', set: { LastUsedDate: '{today}' } }] },
      { label: 'I removed it', icon: 'trash-2', if: [['Status', 'isnt', 'Removed'], RUNNING], done: 'Off that device. Close its account too if you are done with it.', do: [{ change: 'row', set: { Status: 'Removed' } }] },
    ],
    UpgradePlans: [
      { label: 'It went well', icon: 'thumbs-up', if: [['FinishedAt', 'empty']], done: 'Done. Look at your settings: some updates set them back.', do: [{ change: 'row', set: { FinishedAt: '{now}', Result: 'Went fine' } }] },
      { label: 'I went back', icon: 'undo-2', if: [['FinishedAt', 'empty']], done: 'Noted. Write what went wrong, for next time.', do: [{ change: 'row', set: { FinishedAt: '{now}', Result: 'Went back' } }] },
    ],
    SettingChanges: [
      { label: 'Undone', icon: 'undo-2', if: [['Status', 'is', 'In place']], do: [{ change: 'row', set: { Status: 'Undone' } }] },
      { label: 'I set it again', icon: 'refresh-cw', if: [['Status', 'is', 'Reset by an update']], do: [{ change: 'row', set: { Status: 'In place', ChangedDate: '{today}' } }] },
    ],
    DataExports: [{ label: 'I opened a few files', icon: 'folder-open', if: [['LastExportDate', 'filled']], done: 'Good. Now it counts as a copy.', do: [{ change: 'row', set: { OpenedDate: '{today}' } }] }],
    SupportTickets: [{ label: 'Solved', icon: 'check', if: [OPEN], do: [{ change: 'row', set: { Status: 'Resolved' } }] }],
  },
  tools: [
    { key: 'updates', resultFirst: true, name: 'What needs an update', icon: 'refresh-cw', about: 'Systems and apps with a newer version, or with updates that end soon.', features: ['L02-05', 'L02-01'], fields: [dev(null, { label: 'Only this one', optional: true, default: null })], run: updates },
    { key: 'systems', resultFirst: true, name: 'The system on each device', icon: 'monitor-cog', about: 'Its version, the day its updates end, and what the next one needs.', features: ['L02-23'], fields: [dev(null, { label: 'Only this one', optional: true, default: null })], run: systemsList },
    { key: 'can-it', resultFirst: true, name: 'Can it take the update?', icon: 'circle-check-big', about: "The maker's own list first, then each posted requirement, then the apps you would miss.", features: ['L02-24'], fields: [dev('l-dev-deep'), { key: 'to', label: 'Which version', type: 'select', options: ({ store }) => TARGETS(store), default: byKey('SoftwareVersions', 'l-ver-win11') }], run: canIt },
    { key: 'before-update', resultFirst: true, name: 'Before I update', icon: 'list-checks', about: 'Backup, space, charger, time, and the way back if it goes wrong.', features: ['L02-25'], fields: [{ key: 'plan', label: 'Which update', type: 'row', table: 'UpgradePlans', where: [['FinishedAt', 'empty']] }, { key: 'back', label: 'How to go back, in your words', type: 'text' }], run: beforeUpdate },
    { key: 'trials', resultFirst: true, name: 'Free trials', icon: 'hourglass', about: 'The day each one ends, what it charges then, and keep or cancel.', features: ['L02-08'], fields: [{ key: 'sub', label: 'Trial', type: 'row', table: 'ServiceSubscriptions', where: [['Status', 'is', 'Trial']], sort: 'TrialEndDate' }, { key: 'choice', label: 'Your verdict', type: 'select', options: ['Not yet', 'Keep it', 'Cancel it'] }, { key: 'proof', label: 'Cancel number or email', type: 'text' }], run: trials },
    { key: 'licenses', resultFirst: true, name: 'Seats and keys', icon: 'key-round', about: 'How many seats are used, what renews, and where each key is kept.', features: ['L02-02'], fields: [{ key: 'note', label: 'Check a note before you save it', type: 'text', help: 'It warns you when a note looks like a key.' }], run: licenses },
    { key: 'instead', name: 'Free instead', icon: 'piggy-bank', about: 'Good free or open choices for what you pay for, and what you would give up.', features: ['L02-03'], fields: [app('l-sw-daybook', { optional: true, label: 'Instead of', where: [['MyStatus', 'is', 'Using'], ['SoftwareType', 'isnt', 'Operating system']] }), { key: 'other', label: 'Another choice you heard of', type: 'text' }, { key: 'give', label: 'What you would give up', type: 'text' }], run: instead },
    { key: 'which-app', words: 'bookkeeping app, what should I use for bookkeeping, free accounting software, best app for, invoice app, free photo editor, free video editor, make a flyer', name: 'Which app for this?', icon: 'wand-sparkles', about: 'Say the job. What you already have comes first, then free, then paid.', features: ['L02-09'], fields: [{ key: 'job', label: 'I want to', type: 'text', default: null, hears: SAID, help: 'Such as keep the books, edit a photo or write a letter.' }], run: whichApp },
    { key: 'tech-bill', resultFirst: true, name: 'What our tech costs', icon: 'receipt-text', about: 'Internet, phones, apps, websites and electricity, in one yearly number.', features: ['L02-13'], fields: [], run: techBill },
    { key: 'overlap', resultFirst: true, name: 'Two apps, one job', icon: 'layers-2', about: 'Apps that do the same thing, what each costs and when you last opened it.', features: ['L02-13'], run: overlap },
    { key: 'get-data', resultFirst: true, name: 'Get my data out', icon: 'download', about: 'Ask, save, open. A copy you never opened is a guess.', features: ['L02-04'], fields: [{ key: 'from', label: 'From', type: 'row', table: 'DataExports' }], run: getData },
    { key: 'status', resultFirst: true, name: 'Is it down, or is it me?', icon: 'activity', about: 'Two quick checks, then the honest answer from their own page.', features: ['L02-06'], fields: [{ key: 'name', label: 'App or site', type: 'text', help: 'Such as Gmail, Netflix or your bank.' }, { key: 'svc', label: 'Or one you saved', type: 'row', table: 'ITServices', sort: 'Name', optional: true, default: byKey('ITServices', 'l-svc-memex'), when: (v) => !v.name }, { key: 'others', label: 'Do two other sites load?', type: 'select', options: ['Not sure', 'Yes, they load', 'No, nothing loads'] }], run: status },
    { key: 'permissions', resultFirst: true, name: 'What each app can use', icon: 'eye', about: 'The strongest ones first, and where to switch them off on this device.', features: ['L02-07'], fields: [{ key: 'app', label: 'App on a device', type: 'row', table: 'SoftwareInstallations', where: [['Status', 'isnt', 'Removed'], RUNNING] }], run: permissions },
    { key: 'app-help', words: 'whatsapp help, how to use whatsapp, facebook help, instagram help, zoom help, app not on the list', name: 'Help for one app', icon: 'life-buoy', about: 'The official page, with your notes, settings and shortcuts beside it.', features: ['L02-26', 'L02-10'], fields: [app('l-sw-libre'), { key: 'other', label: 'Or type any app', type: 'text', help: 'Such as WhatsApp or Zoom. It wins over the list above.', hears: appSaid }, { key: 'note', label: 'Add a tip for yourself', type: 'textarea' }, { key: 'url', label: 'Or a better help page', type: 'text' }], run: appHelp },
    { key: 'shortcuts', name: 'Shortcuts', icon: 'keyboard', about: 'Find one, add your own, or practice the ones you are learning.', features: ['L02-10'], fields: [app(null, { optional: true }), { key: 'find', label: 'What it does', type: 'text' }, { key: 'quiz', label: 'Practice', type: 'checkbox' }, { key: 'does', label: 'Add one: what it does', type: 'text' }, { key: 'keys', label: 'Its keys', type: 'text', help: 'Such as Ctrl+Shift+V.' }], run: shortcuts },
    { key: 'bug', name: 'Report a bug', icon: 'bug', about: 'Fills in the app, device and version, so they can fix it.', features: ['L02-11'], fields: [app('l-sw-craft'), { key: 'what', label: 'What goes wrong', type: 'text' }, { key: 'steps', label: 'How to make it happen', type: 'textarea' }], run: bug },
    { key: 'kids-app', resultFirst: true, name: 'Can my child have this app?', icon: 'baby', about: 'Age, strangers, spending and ads, then your answer with a reason.', features: ['L02-12'], fields: [{ key: 'who', label: 'Child', type: 'select', options: ({ store }) => KIDS(store) }, app('l-sw-chat', { where: [['SoftwareType', 'isnt', 'Operating system']] }), { key: 'say', label: 'Your answer', type: 'select', options: ({ store }) => [{ value: '', label: 'What Seymour suggests' }, ...store.t('ChildApprovals').byName.get('Decision').options] }, { key: 'why', label: 'Why', type: 'text' }], run: kidsApp },
    { key: 'ai-tools', resultFirst: true, name: 'Does it learn from what I type?', icon: 'bot', about: 'Which AI tools keep your words, and how to say no.', features: ['L02-18'], fields: [{ key: 'tool', label: 'Tool', type: 'row', table: 'AITools' }], run: aiTools },
    { key: 'reinstall', resultFirst: true, name: 'Set up a new device in order', icon: 'list-ordered', about: "One device's apps as a checklist, or as one command file.", features: ['L02-14'], fields: [dev('l-dev-hal'), { key: 'tool', label: 'Command file for', type: 'select', options: [{ value: 'apt', label: 'Linux (apt)' }, { value: 'Flathub', label: 'Linux (Flathub)' }, { value: 'winget', label: 'Windows' }, { value: 'Homebrew', label: 'Mac' }] }], run: reinstall },
    { key: 'switch', resultFirst: true, name: 'Move to a different system', icon: 'arrow-left-right', about: 'App by app: what carries over, what to export and what you would buy again.', features: ['L02-27'], fields: [dev('l-dev-hal'), app(null, { key: 'to', label: 'To', where: [['SoftwareType', 'is', 'Operating system']], default: byKey('SoftwareProducts', 'l-sw-win') })], run: switchTo },
    { key: 'settings', name: 'Settings I changed', icon: 'sliders-horizontal', about: 'Where, from what, to what and why. Undo it, or repeat it on a new device.', features: ['L02-28'], fields: [{ key: 'set', label: 'Undo or repeat', type: 'row', table: 'SettingChanges', optional: true }, { key: 'path', label: 'New change: where', type: 'text', help: 'Such as Settings > Display > Night light.' }, { key: 'value', label: 'Changed to', type: 'text' }, { key: 'old', label: 'It was', type: 'text' }, { key: 'why', label: 'Why', type: 'text' }, dev(null, { optional: true, default: null }), { key: 'repeat', label: 'Repeat on a new device', type: 'checkbox' }], run: settings },
    { key: 'site', resultFirst: true, name: 'One website, everything about it', icon: 'globe', about: 'When the name and its lock run out, who to call, and what is not backed up.', features: ['L02-16'], fields: [{ key: 'domain', label: 'Domain', type: 'row', table: 'Domains', default: byKey('Domains', 'l-dom-friends') }], run: site },
    { key: 'self-hosted', name: 'Before I update my own server app', icon: 'server', about: 'Backup, what it needs, what leans on it and what broke last time.', features: ['L02-21'], fields: [{ key: 'app', label: 'App', type: 'row', table: 'SelfHostedApps' }, { key: 'notes', label: 'What you had to fix', type: 'textarea' }], run: selfHosted },
    { key: 'command', name: 'Command helper', icon: 'square-terminal', about: 'Say it in plain words. Works with no internet.', features: ['L02-15'], fields: [{ key: 'q', label: 'I want to', type: 'text', default: 'biggest folders' }, { key: 'sys', label: 'On', type: 'select', options: ({ store }) => SYSTEMS(store) }, { key: 'blanks', label: 'Fill in the blanks', type: 'text', help: 'In order, with commas between.' }], run: command },
    { key: 'snippet', name: 'Snippets with blanks', icon: 'clipboard-copy', about: 'Fill, copy and go. Anything that looks like a key is stopped.', features: ['L02-19'], fields: [{ key: 'pick', label: 'Use one', type: 'row', table: 'Snippets', where: [['IsFromLibrary', 'isnt', 1]] }, { key: 'blanks', label: 'Fill in the blanks', type: 'text', help: 'In order, with commas between.' }, { key: 'body', label: 'Or keep a new one', type: 'textarea' }, { key: 'title', label: 'Name for the new one', type: 'text' }, { key: 'kind', label: 'Kind', type: 'select', options: ({ store }) => store.t('Snippets').byName.get('SnippetType').options }], run: snippet },
    { key: 'project', resultFirst: true, name: 'Follow a project', icon: 'git-branch', about: 'Paste its address. New versions come through its feed.', features: ['L02-20'], fields: [{ key: 'url', label: 'Project address', type: 'text', help: 'From GitHub, GitLab or Codeberg.' }], run: project },
    { key: 'convert', name: 'Convert a table', icon: 'file-cog', about: 'CSV, JSON, spreadsheet and Markdown, right on this device. It says what would be lost.', features: ['L02-17'], fields: [{ key: 'from', label: 'Paste it here', type: 'textarea', default: 'Name,Role,ZIP\nHAL,Desktop,01959\nMother,Server,45066' }, { key: 'to', label: 'Into', type: 'select', options: ['JSON', 'CSV', 'Tabs, for a spreadsheet', 'Markdown'] }], run: convert },
  ],
  features: {
    'L02-01': { s: 'works', go: 'tab:apps', try: 'Scroll to "What is on which device" to see HAL with five apps, each with its version. Filter it by device or person.' },
    'L02-02': { s: 'works', go: 'tool:licenses', try: 'See seats used, what is paid through a plan and where each key is kept. Type "password: hunter22" in the note box and it warns you.' },
    'L02-03': { s: 'partly', go: 'tool:instead', try: 'Pick Slug Line. LibreOffice is the free choice, and the first thing it says is what you would give up.', gap: 'Shows the choices your family wrote down. A larger built-in list needs checking first.' },
    'L02-04': { s: 'works', go: 'tool:get-data', try: 'Pick Memex Drive and Mail. The copy is ready and the link is about to stop. Tick the steps to record it, with next year on the calendar.' },
    'L02-05': { s: 'net', go: 'tool:updates', try: "Windows 10 on your mom's laptop comes first, because its fixes have ended. HeuristicOS 10.0 is waiting on HAL.", gap: 'Version and end dates are a sample copy. The real app refreshes them from a public list.' },
    'L02-06': { s: 'link', go: 'tool:status', try: 'Pick Memex Drive, then "Yes, they load". It says the trouble is probably theirs and lets you log it as down.', gap: 'You read their status page yourself. Reading it for you comes with the real app.' },
    'L02-07': { s: 'works', go: 'tool:permissions', try: 'Pick Soma Scroll on KITT. It can always see your location and does not need it. Take both back with one press.' },
    'L02-08': { s: 'works', go: 'tool:trials', try: 'Siren Song and Slug Line both charge by themselves. Pick "Cancel it", add the number they gave you and save.' },
    'L02-09': { s: 'partly', go: 'tool:which-app', try: 'Type "write a letter". LibreOffice comes first, because you have it and it is free.', gap: 'It looks through the apps in your own list. A bigger catalog comes later.' },
    'L02-10': { s: 'works', go: 'tool:shortcuts', try: 'Switch Practice on to be asked, not told. Then add one of your own with its keys.' },
    'L02-11': { s: 'works', go: 'tool:bug', try: 'Pick Slug Line and type what goes wrong. The report fills in the device and version. Save it and it follows up in two weeks.' },
    'L02-12': { s: 'works', go: 'tool:kids-app', try: 'Pick Newt and Palantir Messenger. It says not yet, because the app is for 13 and up. Then pick Elliott.' },
    'L02-13': { s: 'works', go: 'tool:overlap', try: 'Two writing apps and two cloud drives show up with their cost. Press "I need both" and that pair goes quiet.' },
    'L02-14': { s: 'works', go: 'tool:reinstall', try: "HAL's apps are in install order with where each key is kept. Change the command file to Windows, then save the checklist." },
    'L02-15': { s: 'works', go: 'tool:command', try: 'Type "delete" and it warns you before you copy. Then type "battery" for a Windows battery report.' },
    'L02-16': { s: 'partly', go: 'tool:site', try: "Pick willoughbystop.example.org. The name ends before long, the site has no backup and Tina is the one to call.", gap: 'You type the dates or open the public lookup. The real app looks them up when you ask.' },
    'L02-17': { s: 'partly', go: 'tool:convert', try: 'Paste a few rows from a spreadsheet and pick JSON or Markdown. ZIP codes keep their first zero.', gap: 'Tables and data work now. Pictures and PDFs come with the full app.' },
    'L02-18': { s: 'works', go: 'tool:ai-tools', try: 'Orac learns from you, and an update switched your no back. Press the button after you opt out again.' },
    'L02-19': { s: 'works', go: 'tool:snippet', try: 'Pick "List the ten biggest folders", type a folder name and copy it. Then paste something with "api_key: abcd1234" and it refuses.' },
    'L02-20': { s: 'net', go: 'tool:project', try: 'Paste https://github.com/libreoffice/core and save. It joins your list with a feed for new versions.', gap: 'Release dates are a sample copy. The real app reads the feed.' },
    'L02-21': { s: 'works', go: 'tool:self-hosted', try: 'Pick Home control. It says to back up first and reminds you what broke last time.' },
    'L02-22': { s: 'premium', go: 'tab:code', try: 'See the Friends site with when it was last looked at.', gap: 'Checking every few minutes needs an always-on server, so it is a later, paid step.' },
    'L02-23': { s: 'net', go: 'tool:systems', try: 'Every device with its system and the day updates end. HAL shows what version 10.0 needs.', gap: 'End dates are a sample copy. The real app refreshes them from a public list.' },
    'L02-24': { s: 'works', go: 'tool:can-it', try: "Pick Deep Thought and Windows 11. It says no and why. Then pick HAL and HeuristicOS 10.0." },
    'L02-25': { s: 'works', go: 'tool:before-update', try: "Look at HAL's next update: last time the printer vanished, and the way back is written down." },
    'L02-26': { s: 'works', go: 'tool:app-help', try: 'Pick LibreOffice. The official help page is one press away, with your note about sideways pages beside it.' },
    'L02-27': { s: 'works', go: 'tool:switch', try: 'Move HAL to Windows. Most apps carry over, Lazarus Backup does not, and the plan becomes dated tasks.' },
    'L02-28': { s: 'works', go: 'tool:settings', try: 'Pick the Orac setting an update put back and press "I set it again". Then log a new one with why.' },
  },
};

/** Every device here is a phone or a tablet. */
const onlyPhones = (s) => { const l = s.where('HardwareItems', (h) => h.Status === 'In use'); return l.length > 0 && l.every((h) => /phone|tablet|watch/i.test(s.get('HardwareCategories', h.HardwareCategoryID)?.Name ?? '')); };
export default wellSaid(tidyModule(mod, {
  open: {
    apps: ['tool:updates', 'Every app and system'],
    paid: ['tool:trials', 'tool:tech-bill'],
    help: ['tool:status', 'tool:app-help'],
    data: ['tool:get-data', 'tool:permissions'],
    kids: ['tool:kids-app', 'tool:ai-tools'],
    code: ['tool:site', 'Names you own or look after'],
  },
  join: [
    { key: 'overlap', name: 'Pay less for apps', about: 'Two apps that do one job, and free choices for what you pay for.', parts: [['overlap', 'Two apps, one job'], ['instead', 'Free instead']], label: 'Look for' },
    { key: 'command', name: 'Command helper', about: 'Say it in plain words, or fill in one you saved. Works with no internet.', parts: [['command', 'Find a command'], ['snippet', 'Use one I saved']], label: 'Do this' },
  ],
  words: { trials: 'cancel subscription free trial', updates: 'update software', status: 'app website not working down gmail email not working netflix facebook won\'t open is it down', 'get-data': 'download my photos google takeout', 'kids-app': 'app for kids safe game', bug: 'crash', overlap: 'cheaper save money apps' },
  groups: { 'Help': 'status app-help shortcuts bug which-app', 'Updates': 'updates systems can-it before-update', 'What it costs': 'trials tech-bill licenses overlap', 'My data and new devices': 'get-data permissions reinstall switch settings convert', 'Kids and AI': 'kids-app ai-tools', 'Websites and code': 'site self-hosted command project' },
  suits: { code: [(s) => !onlyPhones(s), 'You have only phones and tablets here'] },
  basic: 'help apps paid / status app-help updates trials kids-app',
}));
