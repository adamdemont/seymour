import { heedPlace } from './place-said.js';
import { orElse } from './money-else.js';
import { forNow } from './firsts.js';
import { toShare } from './firsts.js';
import { foldAfter, inGroups } from './groups.js';
import { FACTS, REASONS, cared, careWishes, guardians, heirs, lawyerPacket, meId, paperKinds, papers, people, readiness, review, signIt, willTrust, worth } from './estate.js';
import { BODY, STEP_TYPES, TALKS, afterDeath, book, card48, cash, certificates, digital, executor, guides, keepBills, keepClose, keepsakes, laterLetter, moneyAfter, parentTalk, release, service, tellCompany } from './estate-after.js';
import { cantSign, cantSignFields } from './cant-sign.js';
import { homeState, idOf, stateOptions } from './civic.js';

const who = (d = null, label = 'Whose') => ({ key: 'who', label, type: 'select', options: ({ store }) => people(store), default: ({ store }) => (d ? idOf(store, 'People', d) : meId(store)) });
const plan = (d = 'h3-plan-rowan', where = []) => ({ key: 'plan', label: 'Plan', type: 'row', table: 'EstatePlans', where, default: ({ store }) => idOf(store, 'EstatePlans', d) });
const row = (key, label, table, d, where = [], extra = {}) => ({ key, label, type: 'row', table, where, default: ({ store }) => (d ? idOf(store, table, d) : null), ...extra });
const ask = (set) => ({ key: 'ask', label: 'Question', type: 'row', table: 'ReadyQuestions', where: [['QuestionSet', 'is', set]], sort: 'SortOrder', optional: true });
const state = { key: 'state', label: 'State', type: 'select', options: () => stateOptions(), default: ({ store }) => homeState(store) };
const someone = (key, label) => ({ key, label, type: 'row', table: 'People', where: [['DeathDate', 'empty']], sort: 'FirstName', optional: true });
const text = (key, label, help) => ({ key, label, type: 'text', optional: true, ...(help ? { help } : {}) });

/** Family who are living come after the people already marked, so a husband or wife is in the list on the first day. */
const whoDied = ({ store }) => { const me = store.me()?.ID; const name = (p) => store.title('People', p); const gone = store.where('People', (p) => p.DeathDate).sort((a, b) => String(b.DeathDate).localeCompare(String(a.DeathDate))); const kin = [...new Set(store.where('PersonRelationships', (r) => r.PersonID === me).map((r) => r.RelatedPersonID))].map((id) => store.get('People', id)).filter((p) => p && !p.DeathDate); return [{ value: '', label: 'Pick someone' }, ...gone.map((p) => ({ value: p.ID, label: name(p) })), ...kin.map((p) => ({ value: p.ID, label: name(p) }))]; };

export default heedPlace(orElse({
  code: 'H03', icon: 'scroll-text',
  blurb: 'Who decides, who gets what and what to do first, written down while it is easy.',
  glance: [
    { label: 'Where you stand', kind: 'tool', tool: 'ready' },
    { label: 'Papers not finished', kind: 'count', table: 'EstateDocuments', where: [['PersonID', 'me'], ['Status', 'in', ['Need', 'Drafting', 'Needs review']]] },
  ],
  tabs: foldAfter({ plan: 1, died: 1, book: 1, papers: 1, heirs: 1, care: 1, money: 1, wishes: 1, parents: 1 }, [
    { id: 'plan', basic: true, name: 'My plan', blocks: [
      { tool: 'ready' },
      { name: 'Plans', table: 'EstatePlans', view: 'cards', show: ['MyPart', 'Choice', 'LastReviewedDate', 'NextReviewDate'] },
      { tool: 'will-trust' }, { tool: 'review' },
      { name: 'Each time we looked', table: 'EstatePlanReviews', view: 'timeline', date: 'ReviewDate', show: ['EstatePlanID', 'Result', 'WhatChangedText', 'FixedText'], add: false },
      { tool: 'packet' },
    ] },
    { id: 'died', basic: true, name: 'When someone dies', note: 'Nothing here has to be done in one day.', blocks: [
      { tool: 'after-death' },
      { name: 'Estates', table: 'Estates', view: 'cards', show: ['MyRole', 'Status', 'CourtPath', 'FinalAccountDueDate'] },
      { name: 'Who has been told', table: 'PlacesToTell', view: 'list', where: [['EstateID', 'filled']], sort: 'SortOrder', group: 'Status', show: ['PlaceType', 'WhatToDo', 'FollowUpDate', 'AmountReceived'], addName: 'a place to tell' },
      { tool: 'tell' }, { tool: 'certificates' }, { tool: 'executor' },
      { name: 'What there was and what was owed', table: 'EstateItems', view: 'table', where: [['EstateID', 'filled']], group: 'ItemKind', show: ['Category', 'Value', 'Status', 'AmountCollected', 'AmountPaid'], addName: 'something owned or owed' },
      { name: 'Given to each person', table: 'EstateDistributions', view: 'timeline', date: 'GivenDate', show: ['ToPersonID', 'Amount', 'Status', 'ReceiptAttachmentID'], addName: 'a gift from the estate' },
      { name: 'Hours', table: 'LegalTimeEntries', view: 'table', where: [['EstateID', 'filled']], sort: 'WorkDate down', show: ['WorkDate', 'Minutes', 'Miles', 'Amount'], addName: 'my time' },
    ] },
    { id: 'book', basic: true, name: 'For my family', blocks: [
      { tool: 'card' }, { tool: 'book' },
      { name: 'What to do, in order', table: 'AfterMeSteps', view: 'list', sort: 'SortOrder', group: 'Timing', show: ['StepType', 'CallPersonID', 'IsOnCard', 'AppliesIf'], addName: 'a step' },
      { name: 'Answers in the book', table: 'LifeBookPages', view: 'list', group: 'Section', show: ['AnswerText', 'PersonID', 'LastReviewedDate'], addName: 'an answer' },
      { tool: 'release' },
    ] },
    { id: 'papers', name: 'Papers', blocks: [
      { tool: 'papers' }, { tool: 'sign' },
      { name: 'Every paper', table: 'EstateDocuments', view: 'board', addName: 'a paper', group: 'Status', show: ['PersonID', 'SignedDate', 'LooseEndText'] },
      { name: 'Who is named, and for what', table: 'EstateDocumentPeople', view: 'table', where: [['Role', 'notin', ['Witness', 'Notary']]], show: ['EstateDocumentID', 'Role', 'ChoiceOrder', 'Asked', 'HasCopy'], addName: 'someone named' },
      { name: 'Originals and copies', table: 'FileCopies', view: 'table', where: [['LibraryExportID', 'empty'], ['EntityType', 'isnt', 'ProtectiveOrders']], show: ['EntityKey', 'KeptWhere', 'WithPersonID', 'LastSeenDate', 'IsMissing'], addName: 'where a paper is' },
      { name: 'Signing rules by state', table: 'SigningRules', view: 'table', show: ['PlaceKey', 'WitnessesNeeded', 'NotaryNeeded', 'CheckedDate'], add: false },
    ] },
    { id: 'heirs', name: 'Who gets what', blocks: [
      { tool: 'heirs' },
      { name: 'Everyone named', table: 'Beneficiaries', view: 'table', sort: 'CheckedDate', show: ['AccountID', 'InsurancePolicyID', 'SharePercent', 'BeneficiaryType', 'CheckedDate', 'Status'] },
      { tool: 'worth' },
      { name: 'What passes, and how', table: 'EstateItems', view: 'table', where: [['EstatePlanID', 'filled']], group: 'PassesBy', show: ['Category', 'Value', 'OwnedPercent'] },
      { tool: 'keepsakes' },
      { name: 'Special things', table: 'KeepsakeWishes', view: 'gallery', show: ['ToPersonID', 'Told', 'GivenDate'], addName: 'a special thing' },
      { name: 'Who asked for them', table: 'KeepsakeAsks', view: 'table', show: ['KeepsakeWishID', 'Answer', 'WhyText'], addName: 'who asked' },
    ] },
    { id: 'care', name: 'Care', blocks: [
      { tool: 'guardians' },
      { name: 'Who would step in', table: 'GuardianChoices', view: 'table', sort: 'ChoiceOrder', show: ['ChildPersonID', 'PetID', 'GuardianFor', 'ChoiceOrder', 'Asked', 'IsNamedInWriting'] },
      { tool: 'care' },
      { name: 'Care wishes', table: 'CareWishes', view: 'cards', sort: 'SortOrder', show: ['PersonID', 'Answer', 'InMyWords', 'HowFirm'] },
    ] },
    { id: 'money', name: 'Accounts', blocks: [
      { tool: 'money-after' }, { tool: 'keep-close' }, { tool: 'digital' },
      { name: 'Before and after', table: 'SurvivorMoneyLines', view: 'table', group: 'LineType', show: ['AmountBefore', 'AmountAfter', 'Frequency', 'StartsAfterMonths', 'HowSure'] },
      { name: 'First suggestions', table: 'AfterMeIdeas', view: 'list', group: 'StepType', sort: 'SortOrder', show: ['Timing', 'WhyText'], add: false },
    ] },
    { id: 'wishes', name: 'Wishes', blocks: [
      { tool: 'service' },
      { name: 'Wishes', table: 'ServiceWishes', view: 'cards', show: ['BodyChoice', 'ServiceType', 'PrepaidStatus', 'ToldPersonID'] },
      { tool: 'later-letter' },
      { name: 'Letters', table: 'LaterLetters', view: 'list', where: [['FromPersonID', 'me']], show: ['ToPersonID', 'OpenWhenText', 'OpenOnDate', 'GivenByPersonID'] },
    ] },
    { id: 'parents', name: 'My parents', blocks: [
      { tool: 'parent' }, { tool: 'cant-sign' },
      { name: 'Their plans', table: 'EstatePlans', view: 'cards', where: [['MyPart', 'is', 'Helping']], show: ['TalkStatus', 'TalkedDate', 'AskAgainDate', 'NextReviewDate'], add: { MyPart: 'Helping' }, addName: 'a parent\'s plan' },
      { name: 'What we know so far', table: 'LifeBookPages', view: 'list', where: [['PersonID', 'filled'], ['PersonID.IsMe', 'isnt', 1]], group: 'Section', show: ['PersonID', 'AnswerText', 'LastReviewedDate'] },
      { name: 'Their papers', table: 'EstateDocuments', view: 'list', where: [['PersonID', 'filled'], ['PersonID.IsMe', 'isnt', 1], ['PersonID.DeathDate', 'empty'], ['PersonID.Key', 'isnt', 'p-morgan']], show: ['PersonID', 'Status', 'SignedDate', 'ExpiresDate'], add: false },
    ] },
  ]),
  actions: {
    EstatePlans: [
      { label: 'Looked it over today', icon: 'check', if: [['NextReviewDate', 'onOrBefore', '{today + 60 days}'], ['TalkStatus', 'isnt', "They'd rather not"]], do: [{ add: 'EstatePlanReviews', set: { EstatePlanID: '{row}', ReviewDate: '{today}', Reason: '{ReviewReason | Yearly}', Result: 'Nothing to change' } }, { change: 'row', set: { LastReviewedDate: '{today}', NextReviewDate: '{today + 1 year}' } }] },
      { label: 'We talked today', icon: 'message-circle', if: [['MyPart', 'is', 'Helping'], ['TalkStatus', 'isnt', "They'd rather not"]], do: [{ change: 'row', set: { TalkStatus: 'Talked a little', TalkedDate: '{today}', AskAgainDate: '{today + 60 days}' } }] },
      { label: "They'd rather not", icon: 'bell-off', if: [['MyPart', 'is', 'Helping'], ['TalkStatus', 'isnt', "They'd rather not"]], do: [{ change: 'row', set: { TalkStatus: "They'd rather not", AskAgainDate: null } }] },
    ],
    EstateDocuments: [
      { label: 'Give someone a copy', icon: 'copy', if: [['Status', 'is', 'Signed']], do: [{ add: 'FileCopies', set: { EntityType: 'EstateDocuments', EntityKey: '{Key}', KeptWhere: 'With a person', GivenDate: '{today}', OwnerPersonID: '{PersonID}' } }] },
      { label: 'It needs a look', icon: 'search', if: [['Status', 'is', 'Signed']], do: [{ change: 'row', set: { Status: 'Needs review' } }] },
      { label: 'Still fine', icon: 'check', if: [['Status', 'in', ['Signed', 'Needs review']], ['ReviewDate', 'onOrBefore', '{today + 30 days}']], do: [{ change: 'row', set: { ReviewDate: '{today + 1 year}', Status: 'Signed' } }] },
      { label: 'A newer one took its place', icon: 'archive', if: [['Status', 'in', ['Signed', 'Needs review']]], do: [{ change: 'row', set: { Status: 'Replaced' } }] },
    ],
    EstateDocumentPeople: [{ label: 'They said yes', icon: 'check', if: [['Asked', 'in', ['Not yet', 'Asked']]], do: [{ change: 'row', set: { Asked: 'Said yes', AskedDate: '{today}' } }] }, { label: 'They said no', icon: 'x', if: [['Asked', 'in', ['Not yet', 'Asked']]], do: [{ change: 'row', set: { Asked: 'Said no', AskedDate: '{today}' } }] }, { label: 'They have a copy', icon: 'copy', if: [['HasCopy', 'isnt', 1], ['Asked', 'is', 'Said yes']], do: [{ change: 'row', set: { HasCopy: 1 } }] }],
    GuardianChoices: [
      { label: 'They said yes', icon: 'check', if: [['Asked', 'in', ['Not yet', 'Asked']]], do: [{ change: 'row', set: { Asked: 'Said yes', AskedDate: '{today}', AskAgainDate: '{today + 1 year}' } }] },
      { label: 'They said no', icon: 'x', if: [['Asked', 'in', ['Not yet', 'Asked']]], do: [{ change: 'row', set: { Asked: 'Said no', AskedDate: '{today}' } }] },
      { label: 'Still good', icon: 'refresh-cw', if: [['Asked', 'is', 'Said yes'], ['AskAgainDate', 'onOrBefore', '{today + 30 days}']], do: [{ change: 'row', set: { AskedDate: '{today}', AskAgainDate: '{today + 1 year}' } }] },
      { label: 'Now in a signed paper', icon: 'file-check', if: [['IsNamedInWriting', 'isnt', 1], ['Asked', 'is', 'Said yes']], do: [{ change: 'row', set: { IsNamedInWriting: 1 } }] },
    ],
    AfterMeSteps: [{ label: 'Put it on the card', icon: 'pin', if: [['IsOnCard', 'isnt', 1]], do: [{ change: 'row', set: { IsOnCard: 1 } }] }, { label: 'Take it off the card', icon: 'pin-off', if: [['IsOnCard', 'is', 1]], do: [{ change: 'row', set: { IsOnCard: 0 } }] }, { label: 'Still right', icon: 'check', do: [{ change: 'row', set: { LastReviewedDate: '{today}' } }] }],
    LifeBookPages: [{ label: 'Still right', icon: 'check', if: [['AnswerText', 'filled']], do: [{ change: 'row', set: { LastReviewedDate: '{today}', IsDone: 1 } }] }, { label: 'Leave it out of the printed book', icon: 'eye-off', if: [['IsPrinted', 'is', 1]], do: [{ change: 'row', set: { IsPrinted: 0 } }] }, { label: 'Put it in the printed book', icon: 'eye', if: [['IsPrinted', 'is', 0]], do: [{ change: 'row', set: { IsPrinted: 1 } }] }],
    KeepsakeWishes: [{ label: 'I gave it today', icon: 'gift', if: [['GivenDate', 'empty']], do: [{ change: 'row', set: { GivenDate: '{today}', GiveWhen: 'Now', Told: 'Told them' } }] }, { label: 'I told them', icon: 'message-circle', if: [['Told', 'isnt', 'Told them']], do: [{ change: 'row', set: { Told: 'Told them' } }] }, { label: 'Now in a signed paper', icon: 'file-check', if: [['IsInSignedDocument', 'isnt', 1], ['GivenDate', 'empty']], do: [{ change: 'row', set: { IsInSignedDocument: 1 } }] }],
    CareWishes: [{ label: 'Still how I feel', icon: 'check', do: [{ change: 'row', set: { LastReviewedDate: '{today}' } }] }],
    ServiceWishes: [{ label: 'Still what I want', icon: 'check', do: [{ change: 'row', set: { LastReviewedDate: '{today}' } }] }],
    Estates: [
      { label: 'The will is at the court', icon: 'landmark', if: [['WillStatus', 'in', ['Found', 'Not found']]], do: [{ change: 'row', set: { WillStatus: 'Filed with court', OpenedDate: '{today}', Status: 'Open' } }] },
      { label: 'Final report turned in', icon: 'send', if: [['FinalAccountDueDate', 'filled'], ['FinalAccountFiledDate', 'empty']], do: [{ change: 'row', set: { FinalAccountFiledDate: '{today}' } }] },
      { label: 'Told the home insurer', icon: 'house', if: [['InsurerToldEmptyDate', 'empty'], ['Status', 'isnt', 'Closed']], do: [{ change: 'row', set: { InsurerToldEmptyDate: '{today}' } }] },
      { label: 'It is closed', icon: 'archive', if: [['Status', 'in', ['Handing out', 'Open', 'Paying debts']]], do: [{ change: 'row', set: { Status: 'Closed', ClosedDate: '{today}' } }] },
    ],
    EstateItems: [{ label: 'We have the money', icon: 'banknote', if: [['EstateID', 'filled'], ['ItemKind', 'is', 'Owned'], ['AmountCollected', 'empty'], ['Value', 'filled']], do: [{ change: 'row', set: { Status: 'Collected', AmountCollected: '{Value}', ClosedDate: '{today}' } }] }, { label: 'Paid it', icon: 'check', if: [['EstateID', 'filled'], ['ItemKind', 'is', 'Owed'], ['AmountPaid', 'empty'], ['Value', 'filled'], ['ClaimDecision', 'isnt', 'Refused']], do: [{ change: 'row', set: { Status: 'Paid', AmountPaid: '{Value}', ClosedDate: '{today}' } }] }, { label: 'I refused this claim', icon: 'ban', if: [['ItemKind', 'is', 'Owed'], ['ClaimAnsweredDate', 'empty'], ['EstateID', 'filled'], ['Status', 'isnt', 'Paid']], do: [{ change: 'row', set: { ClaimDecision: 'Refused', ClaimAnsweredDate: '{today}', Status: 'Disputed' } }] }],
    EstateDistributions: [{ label: 'Given today', icon: 'gift', if: [['Status', 'in', ['Planned', 'Offered']]], do: [{ change: 'row', set: { Status: 'Given', GivenDate: '{today}' } }] }, { label: 'They said no', icon: 'x', if: [['Status', 'in', ['Planned', 'Offered']]], do: [{ change: 'row', set: { Status: 'Refused' } }] }, { label: 'Ask for a signed receipt', icon: 'list-plus', if: [['Status', 'is', 'Given'], ['ReceiptAttachmentID', 'empty']], do: [{ add: 'Tasks', about: 'row', set: { Name: 'Get a signed receipt: {Description}', DueDate: '{today + 7 days}', Status: 'Not started', ModuleCode: 'H03' } }] }],
  },
  tools: forNow({ 'after-death': ['Copy the list below and send it to a brother or sister, or print it. Ask each person to write back what is done.'] }, toShare('after-death', 'We can split this up. Put your name beside what you can take.', inGroups({ 'When someone dies': 'after-death tell certificates executor', 'My plan': 'ready review packet will-trust sign papers', 'Who gets what': 'heirs worth keepsakes guardians', 'For my family': 'card book release money-after keep-close digital', 'Care and wishes': 'care service later-letter parent cant-sign' }, [
    { key: 'ready', basic: true, resultFirst: true, name: 'Do I have a plan?', icon: 'clipboard-check', about: 'Reads your own records first and asks only what it can\'t see. The most urgent gap comes first.', features: ['H03-01'], fields: [who(), ask('Do I have a plan'), { key: 'answer', label: 'Your answer', type: 'select', options: [{ value: '', label: 'Not now' }, 'Yes', 'No', 'Not sure', 'Does not fit me'], default: '' }], run: readiness },
    { key: 'will-trust', name: 'A will, a trust or both?', icon: 'scale', about: 'Both side by side, with the lines that matter for your facts first. It doesn\'t pick for you.', features: ['H03-16'], fields: [plan(), { key: 'flip', label: 'Change one fact and see', type: 'select', options: [{ value: '', label: 'Leave as is' }, ...FACTS.map(([value, label]) => ({ value, label }))], default: '' }, { key: 'choice', label: 'My choice', type: 'select', options: [{ value: '', label: 'Not yet' }, 'Will', 'Living trust', 'Both', 'Not sure'], default: '' }, text('why', 'Why')], run: willTrust },
    { key: 'review', resultFirst: true, name: 'Look it over again', icon: 'refresh-cw', about: 'What changed in life since the last look, and which papers it touches.', features: ['H03-09'], fields: [who(), { key: 'reason', label: 'Why now', type: 'select', options: REASONS, default: 'Yearly' }, text('changed', 'What changed'), text('fixed', 'What I fixed'), { key: 'done', label: 'I went through the list', type: 'checkbox' }], run: review },
    { key: 'packet', name: 'Ready for the lawyer', icon: 'briefcase', about: 'Family, money, choices and questions on one page, which can shorten a paid meeting.', features: ['H03-19'], fields: [plan(), text('ask', 'Add a question')], run: lawyerPacket },
    { key: 'after-death', basic: true, words: 'died funeral death', resultFirst: true, name: 'One thing at a time', icon: 'heart-handshake', about: 'What to do today, this week and later, and who to tell. Steps that don\'t fit are left out.', features: ['H03-05'], fields: [{ key: 'who', label: 'Who died', type: 'select', options: whoDied, default: ({ store }) => store.byKey('People', 'h3-p-vera')?.ID ?? store.where('People', (p) => p.DeathDate).sort((a, b) => String(b.DeathDate).localeCompare(String(a.DeathDate)))[0]?.ID ?? '', deaf: true }, { key: 'on', label: 'The day', type: 'date', optional: true, help: 'You can leave it empty for now.', when: (v, ctx) => !!v.who && !ctx?.store?.get('People', Number(v.who))?.DeathDate }, { key: 'home', label: 'They had a home that is empty now', type: 'checkbox', default: true }, { key: 'job', label: 'They had a job', type: 'checkbox' }, { key: 'papers', label: 'They had a license or passport', type: 'checkbox', default: true }, { key: 'life', label: 'They may have had life insurance', type: 'checkbox' }, { key: 'pets', label: 'They had pets', type: 'checkbox' }], run: afterDeath },
    { key: 'tell', basic: true, name: 'Tell a company', icon: 'mail', about: 'The letter, what they will ask for, and when to follow up.', features: ['H03-05'], fields: [row('place', 'Who to tell', 'PlacesToTell', 'h3-pt-3', [['EstateID', 'filled']]), text('want', 'What you need from them')], run: tellCompany },
    { key: 'certificates', name: 'How many death certificates?', icon: 'files', about: 'Counts the places that want one, the ones that send it back, and two spare.', features: ['H03-13'], fields: [row('estate', 'Estate', 'Estates', 'h3-estate-aunt'), { key: 'extra', label: 'Extra copies', type: 'number', optional: true }, { key: 'hand', label: 'In your hand now', type: 'number', optional: true, help: 'Left empty, it counts from your list.' }], run: certificates },
    { key: 'executor', words: 'letters of administration letters testamentary probate executor', resultFirst: true, name: 'If you are in charge', icon: 'landmark', about: 'Dates, money in and out, who is paid first, and the final report.', features: ['H03-20'], fields: [row('estate', 'Estate', 'Estates', 'h3-estate'), { key: 'minutes', label: 'Add my time (minutes)', type: 'number', optional: true }, text('did', 'What I did'), { key: 'miles', label: 'Miles', type: 'number', optional: true }], run: executor },
    { key: 'card', basic: true, name: 'First 48 hours', icon: 'id-card', about: 'One page to print: who to call, in order, and what not to do yet.', features: ['H03-23'], fields: [who()], run: card48 },
    { key: 'book', resultFirst: true, name: 'If something happens to me', icon: 'book-open', about: 'A book for your family. Your library fills most of it; you answer the rest.', features: ['H03-02'], fields: [who(), ask('If something happens to me'), { key: 'said', label: 'Your answer', type: 'textarea', optional: true, help: 'Never a password or code. Say where to look.' }, { key: 'printed', label: 'I printed it (then the box above is where it is kept)', type: 'checkbox' }], run: book },
    { key: 'release', resultFirst: true, name: 'Open pages if I stop answering', icon: 'key-round', about: 'Try out the timing before this exists.', features: ['H03-22'], fields: [row('rel', 'Who I trust', 'TrustedReleases', 'h3-tr-1'), { key: 'every', label: 'Ask me every (days)', type: 'number', default: 30 }, { key: 'miss', label: 'Misses before a warning', type: 'number', default: 3 }, { key: 'wait', label: 'Then wait (days)', type: 'number', default: 14 }], run: release },
    { key: 'papers', basic: true, resultFirst: true, name: 'Where the papers are', icon: 'folder-search', about: 'Originals, copies, who has them, and who should have one and doesn\'t.', features: ['H03-03'], fields: [{ key: 'who', label: 'Whose', type: 'select', options: ({ store }) => [{ value: '', label: 'Everyone' }, ...people(store)], default: '' }, row('copy', 'I looked for one', 'FileCopies', null, [['LibraryExportID', 'empty'], ['EntityType', 'isnt', 'ProtectiveOrders']], { optional: true }), text('place', 'Where it is now'), { key: 'gone', label: "It wasn't there", type: 'checkbox' }], run: (v, ctx) => papers({ ...v, who: v.who || null }, ctx) },
    { key: 'sign', words: 'power of attorney, durable power of attorney, power of attorney form, living will, advance directive', name: 'Sign it the right way', icon: 'pen-line', about: 'A will, power of attorney or health care paper: your state\'s free form, the witnesses and the notary.', more: 'makes count can\'t', features: ['H03-06'], fields: [{ key: 'kind', label: 'Paper', type: 'select', options: paperKinds, default: 'Health care power of attorney' }, who(null, 'For'), state, { key: 'mine', label: 'It is signed and dated', type: 'checkbox' }, { key: 'witnesses', label: 'Witnesses who signed', type: 'number', optional: true }, { key: 'notary', label: 'A notary stamped it', type: 'checkbox' }], run: signIt },
    { key: 'heirs', words: 'beneficiary who gets my dads house, who inherits the house no will', name: 'Who is named on what', icon: 'users-round', about: 'Every account, life policy and deed, and what needs fixing. These names beat a will.', features: ['H03-04'], fields: [who(), row('fix', 'I checked one', 'Beneficiaries', null, [], { optional: true }), { key: 'right', label: 'It is right', type: 'checkbox', default: true }], run: heirs },
    { key: 'worth', name: 'What would it be worth?', icon: 'calculator', about: 'What is owned less what is owed, how each part passes, and the state\'s small estate limit.', features: ['H03-17'], fields: [plan(), state], run: worth },
    { key: 'keepsakes', name: 'Who gets special things', icon: 'gem', about: 'Each thing, its story, who asked for it, and the note that goes with it.', features: ['H03-11'], fields: [row('thing', 'Thing', 'KeepsakeWishes', 'h3-kw-1'), text('item', 'Or add a new one'), someone('to', 'For'), { key: 'story', label: 'The story, or why them', type: 'textarea', optional: true }], run: keepsakes },
    { key: 'guardians', resultFirst: true, name: 'Who would take care of them?', icon: 'baby', about: 'First choice, backup and money for each child and pet, with a care letter.', features: ['H03-08'], fields: [{ key: 'who', label: 'For', type: 'select', options: cared, buttons: true, default: ({ store }) => `c${idOf(store, 'People', 'p-newt')}` }, { key: 'day', label: 'A normal day', type: 'textarea', optional: true }, { key: 'comfort', label: 'When they are sad or scared', type: 'textarea', optional: true }], run: guardians },
    { key: 'care', name: 'Care I would want', icon: 'heart-pulse', about: 'One plain question at a time, and a page for family and doctors.', features: ['H03-07'], fields: [who(), ask('Care wishes'), { key: 'answer', label: 'Answer', type: 'select', options: [{ value: '', label: 'Not yet' }, 'Yes', 'No', 'Try it for a while', 'Let my agent decide', 'Not sure'], default: '' }, text('words', 'In your own words'), { key: 'firm', label: 'How closely to follow it', type: 'select', options: [{ value: '', label: 'Not said' }, 'Follow it exactly', 'Use good judgment', 'Not sure'], default: '' }, someone('give', 'I gave this page to')], run: careWishes },
    { key: 'money-after', name: 'Money for the people left', icon: 'coins', about: 'Income and bills before and after, the gap at the start, and how long savings last.', features: ['H03-18'], fields: [plan(), { key: 'savings', label: 'Savings they could use', type: 'money', optional: true, help: 'Empty uses the savings and everyday accounts on file for this person.' }, { key: 'life', label: 'Count the life insurance', type: 'checkbox' }, { key: 'month', label: 'Paid in month', type: 'number', default: 2 }], run: moneyAfter },
    { key: 'keep-close', resultFirst: true, name: 'Keep, stop or move each bill', icon: 'list-checks', about: 'Every repeating bill with a first suggestion and the reason. Your answer always wins.', features: ['H03-24'], fields: [{ key: 'bill', label: 'Bill', type: 'select', options: keepBills, default: ({ store }) => idOf(store, 'RecurringTransactions', 'd1-rec-internet') }, { key: 'what', label: 'My answer', type: 'select', options: [{ value: '', label: 'Use the suggestion' }, ...STEP_TYPES], default: '' }, { key: 'when', label: 'When', type: 'select', options: [{ value: '', label: 'As suggested' }, 'First week', 'First weeks', 'First months', 'Later'], default: '' }, text('why', 'Why')], run: keepClose },
    { key: 'digital', resultFirst: true, name: 'Online accounts after me', icon: 'cloud', about: 'What should happen to each, and how to set the company\'s own legacy contact.', features: ['H03-15'], fields: [row('acc', 'Account', 'OnlineAccounts', 'l-acc-rekall', [['Status', 'notin', ['Closed', 'Service shut down']], ['OwnerPersonID', 'me']]), { key: 'guide', label: 'Setup guide', type: 'select', options: guides, default: '' }, { key: 'wish', label: 'What should happen', type: 'select', options: [{ value: '', label: 'Not decided' }, 'Memorialize', 'Delete', 'Download for family', 'Transfer'], default: '' }, someone('who', 'Who does it'), { key: 'set', label: 'The legacy contact is set', type: 'checkbox' }], run: digital },
    { key: 'service', name: 'Service wishes, on one page', icon: 'flower-2', about: 'What you want, what is paid, and what to spend at most.', features: ['H03-12'], fields: [who(), { key: 'body', label: 'Change the choice', type: 'select', options: BODY, default: '' }, someone('tell', 'I gave this page to')], run: service },
    { key: 'later-letter', name: 'A letter for later', icon: 'mail-open', about: 'For one person: now, on a day, or after you\'re gone.', features: ['H03-10'], fields: [someone('to', 'For'), { key: 'text', label: 'The letter', type: 'textarea', optional: true }, { key: 'when', label: 'When they get it', type: 'select', options: [{ value: 'gone', label: "After I'm gone" }, { value: 'day', label: 'On a day' }, { value: 'event', label: 'When something happens' }, { value: 'now', label: 'Now' }] }, { key: 'on', label: 'Day', type: 'date', optional: true }, text('event', 'Which moment', 'For example, the day she gets her license.'), someone('by', 'Who hands it over'), text('where', 'Where a paper copy is'), { key: 'seal', label: 'Seal it', type: 'checkbox' }], run: laterLetter },
    { key: 'cant-sign', first: ['who', 'Pick who can’t sign'], words: 'dad has dementia and no power of attorney, mom can no longer sign papers, guardianship of my father, guardianship of my mother, guardian for my parent, conservatorship, representative payee, mom cannot sign, dad too sick to sign, too late for power of attorney, parent lost capacity, incompetent parent, take over moms finances, alzheimers no power of attorney, manage dads social security check, mom had a stroke and cant sign', basic: true, name: 'When someone can\'t sign anymore', icon: 'file-warning', about: 'What a parent or another adult can still sign, and what comes next if they can\'t.', more: 'signed lawyer does', features: ['H03-14'], fields: cantSignFields, run: cantSign },
    { key: 'parent', resultFirst: true, name: 'Talk with a parent', icon: 'messages-square', about: 'One easy question at a time, a kind script, and a place for what you learn.', features: ['H03-14'], fields: [plan('h3-plan-mom', [['MyPart', 'is', 'Helping']]), { ...ask('Talking with a parent'), default: ({ store }) => idOf(store, 'ReadyQuestions', 'h-rq-parent-doctors') }, { key: 'said', label: 'What you learned', type: 'textarea', optional: true }, { key: 'status', label: 'How it went', type: 'select', options: TALKS, default: '' }], run: parentTalk },
  ]))),
  features: {
    'H03-01': { s: 'works', go: 'tool:ready', try: 'The first gap is who would raise the children, because no signed paper names anyone. Pick a question about benefits, answer Yes and save: one more is in place.' },
    'H03-02': { s: 'works', go: 'tool:book', try: 'Most chapters fill in from the library. Pick the question about work, type an answer and save it. Then type "password 12345" and see it refuse.' },
    'H03-03': { s: 'works', go: 'tool:papers', try: 'The deed to the cemetery plot is missing and comes first. Pick it under I looked for one, type where it was and press I saw it today.' },
    'H03-04': { s: 'works', go: 'tool:heirs', try: 'The old freight company 401(k) still names Dad, who has died. Switch to Agatha to see her deed split between Rowan and Dana.' },
    'H03-05': { s: 'works', go: 'tool:after-death', try: 'Vera Miles is picked. Tick They had a job and their employer joins the list. Save it, and the places show under Who has been told.' },
    'H03-06': { s: 'works', go: 'tool:sign', try: 'Tick signed and dated and type 1 witness: it says what is missing. Tick the notary and every part is there. Pick Colorado to see that no rule is guessed.' },
    'H03-07': { s: 'works', go: 'tool:care', try: 'Pick If my heart stopped, choose Let my agent decide and save. The page for family and doctors has the new answer.' },
    'H03-08': { s: 'works', go: 'tool:guardians', try: 'For Newt, the backup has not been asked. The care letter already has her peanut allergy and medicines. Press K-9 to see the pet version.' },
    'H03-09': { s: 'works', go: 'tool:review', try: 'See what changed since the last look. Tick I went through the list and save; it shows under Each time we looked.' },
    'H03-10': { s: 'works', go: 'tool:later-letter', try: 'Pick Newt, write a line, choose On a day and a day ahead, and name who hands it over. Seal it, save it, and find it under Letters.' },
    'H03-11': { s: 'works', go: 'tool:keepsakes', try: 'The piano is for Dana, and Rowan would take it too. Type a new thing, pick a person and save it to the list.' },
    'H03-12': { s: 'works', go: 'tool:service', try: 'Rowan\'s page has the music and the spending limit. Switch to Agatha: part of her plan is paid, and the plot deed is missing.' },
    'H03-13': { s: 'works', go: 'tool:certificates', try: 'For Vera it suggests nine and says why. Switch to William Castle to see ten received, two on the way and which places still want one.' },
    'H03-14': { s: 'works', go: 'tool:parent', try: 'Agatha is picked, with the script below. Type what you learned and save it to her book. Then choose They\'d rather not and save: the nudges stop.' },
    'H03-15': { s: 'works', go: 'tool:digital', try: 'Pick Google account as the setup guide to see each step and what family would get. Choose Download for family and save it for Rekall photos.' },
    'H03-16': { s: 'works', go: 'tool:will-trust', try: 'Change one fact to Property in another state. That line jumps up and the advice about what tips it changes.' },
    'H03-17': { s: 'works', go: 'tool:worth', try: 'Only the part that passes by will is held against Ohio\'s limit. Books and comics have no value, so they are listed and not guessed.' },
    'H03-18': { s: 'works', go: 'tool:money-after', try: 'See the gap before Social Security for the kids begins. Set savings to 3,000 and see the month it runs out. Then count the life insurance.' },
    'H03-19': { s: 'works', go: 'tool:packet', try: 'The page lists family, money, papers and questions, and says what to bring. Add a question of your own and save.' },
    'H03-20': { s: 'works', go: 'tool:executor', try: 'Dad\'s estate: money in, out and given adds up to zero left, and three gifts have no receipt. Add 45 minutes of your time and save.' },
    'H03-22': { s: 'premium', go: 'tool:release', try: 'Set it to ask every 14 days with 2 misses. The day it would open moves up. Nothing is turned on.', gap: 'Approved for later. It needs a small service that is always on. Here you can set the people, the pages and the timing.' },
    'H03-23': { s: 'works', go: 'tool:card', try: 'One page with numbered calls, phone numbers, who has the children tonight and what not to do yet. Press I printed this today.' },
    'H03-24': { s: 'works', go: 'tool:keep-close', try: 'Pick Little Shop Dental, which has no suggestion. Choose Keep paying, add a reason and save. The table now says You.' },
  },
}), { sign: { state: 'state', text: ['kind_else'] } });
