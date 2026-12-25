import { samples } from './samples.js';
import { orElse } from './money-else.js';
import { forNow } from './firsts.js';
import { foldAfter } from './groups.js';
import { CHOICES, ANSWERS, EARLY, KINDS, LIVE, SAMPLE, agree, beforeSign, changeMind, compareTwo, covered, dates, decide, lawyerPage, readIt, talk, things, toAI, workPaper, yearCost } from './contracts.js'; import { kindOf } from '../core/contractread.js'; import { sideFields } from '../core/contractside.js';
import { homeState, idOf, person, stateOptions } from './civic.js';

const pick = (label, d, where = [], extra = {}) => ({ key: 'c', label, type: 'row', table: 'Contracts', where, sort: 'Name', default: ({ store }) => idOf(store, 'Contracts', d), ...extra });
const WHERE = ['At my home', 'Their place of business', 'Temporary place such as a fair or hotel', 'Online', 'Phone', 'Mail'];
const TYPES = ['Purchase or sale', 'Contractor or repair', 'Car purchase', 'Service', 'Gym or club', 'Phone or internet', 'Timeshare', 'Lease or rental', 'Loan', 'Subscription', 'Event or vendor', 'Other'];
const WORDED = [['FullText', 'filled']];

const ASKED = 'Usher & Sons Roofing agrees with Rowan Castle, 22 Maple Street, phone 440-555-0101, customer number 88120046, to replace the shingles on the north slope for $5,900. Contractor guarantees workmanship for five years and will repair any leak within 14 days of notice.';

export default orElse(samples({
  code: 'H01', icon: 'file-pen-line',
  blurb: 'Every agreement you signed, the date to speak up by, and the words to read first.',
  glance: [
    { label: 'Next date', kind: 'tool', tool: 'dates' },
    { label: 'What they cost', kind: 'tool', tool: 'year-cost' },
    { label: 'Waiting to be signed', kind: 'count', table: 'Contracts', where: [['Status', 'in', EARLY]] },
    { label: 'Promises they broke', kind: 'count', table: 'ContractObligations', where: [['ResponsibleParty', 'is', 'Them'], ['Status', 'in', ['Late', 'Broken', 'Disputed']]] },
  ],
  tabs: foldAfter({ all: 2, cancel: 2, sign: 1, read: 1, signed: 2 }, [
    { id: 'all', basic: true, name: 'My agreements', blocks: [
      { tool: 'dates' },
      { name: 'In force', table: 'Contracts', view: 'list', where: [['Status', 'in', LIVE]], sort: 'ExpirationDate', show: ['ContractType', 'OtherPartyOrganizationID', 'OtherPartyPersonID', 'PaymentAmount', 'ExpirationDate', 'CancelByDate'] },
      { name: 'Not signed yet', table: 'Contracts', view: 'list', where: [['Status', 'in', EARLY]], sort: 'DecideByDate', show: ['Status', 'OtherPartyOrganizationID', 'DecideByDate', 'PaymentAmount'], addName: 'one I am thinking about', add: { Status: 'Considering' } },
      { name: 'Over', table: 'Contracts', view: 'table', where: [['Status', 'in', ['Ended', 'Canceled', 'Declined']]], sort: 'EndedDate down', show: ['ContractType', 'Status', 'EndedDate', 'EndReason'], add: false },
    ] },
    { id: 'cancel', basic: true, name: 'Keep or leave', blocks: [
      { tool: 'keep-leave' },
      { tool: 'year-cost' },
      { name: 'What each stretch cost', table: 'ContractTerms', view: 'table', sort: 'StartDate', show: ['StartDate', 'PaymentAmount', 'Decision', 'WhyText'] },
      { name: 'Cancel letters', table: 'SentDocuments', view: 'list', where: [['EntityType', 'is', 'Contracts']], sort: 'SentDate down', show: ['Status', 'SentDate', 'SentMethod', 'ReplySummary'], add: false },
    ] },
    { id: 'sign', basic: true, name: 'Before I sign', blocks: [
      { tool: 'before' },
      { name: 'Answers so far', table: 'CheckAnswers', view: 'list', where: [['ContractID', 'filled']], group: 'Status', show: ['AnswerText', 'IsInWriting', 'AnsweredByText'], add: false },
      { tool: 'change-mind' }, { tool: 'lawyer-page' },
      { name: 'Places you asked for help', table: 'LegalHelpRequests', view: 'list', where: [['ContractID', 'filled']], show: ['HelpType', 'Status', 'AskedDate', 'WhatTheySaid'] },
    ] },
    { id: 'read', name: 'Read it', blocks: [
      { tool: 'read-it' },
      { name: 'What was found', table: 'ContractClauses', view: 'cards', sort: 'Status', show: ['ClauseType', 'Quote', 'Concern', 'Status', 'PlainMeaning'], empty: 'Paste a contract above to fill this.' },
      { tool: 'compare' },
      { name: 'Versions and new terms', table: 'ContractVersions', view: 'timeline', date: 'ReceivedDate', show: ['ContractID', 'VersionType', 'ChangeSummary', 'OptOutByDate', 'MyDecision'] },
      { tool: 'ask-ai' },
      { name: 'Words it looks for', table: 'ClauseFinders', view: 'table', sort: 'SortOrder', show: ['Concern', 'PlainMeaning', 'AskText', 'IsOn'], addName: 'my own words', add: { IsTypedByMe: 1, IsOn: 1, LanguageCode: 'en', Concern: 'Ask about it', Reads: 'Nothing', SortOrder: 90 } },
    ] },
    { id: 'promises', name: 'Promises', blocks: [
      { name: 'They promised', table: 'ContractObligations', view: 'list', where: [['ResponsibleParty', 'is', 'Them'], ['Status', 'notin', ['Done', 'Waived']]], sort: 'DueDate', show: ['ContractID', 'DueDate', 'Status', 'Amount', 'Notes'] },
      { name: 'I promised', table: 'ContractObligations', view: 'checklist', done: 'DoneDate', where: [['ResponsibleParty', 'in', ['Me', 'Both']]], sort: 'DueDate down', show: ['ContractID', 'DueDate', 'Amount'], add: { ResponsibleParty: 'Me', Status: 'Open' } },
      { name: 'Kept, late or missed', table: 'ContractObligationChecks', view: 'timeline', date: 'ForDate', show: ['ContractObligationID', 'Result', 'Notes'] },
      { name: 'Promises already kept', table: 'ContractObligations', view: 'table', where: [['ResponsibleParty', 'is', 'Them'], ['Status', 'in', ['Done', 'Waived']]], show: ['ContractID', 'DoneDate', 'PaidAmount'], add: false },
    ] },
    { id: 'talks', name: 'Talks', blocks: [
      { tool: 'talk' },
      { name: 'Every talk', table: 'NegotiationPlans', view: 'list', group: 'Status', show: ['WithOrganizationID', 'TalkDate', 'BestAmount', 'WalkAwayAmount'] },
      { name: 'Offers, in order', table: 'NegotiationRounds', view: 'timeline', date: 'OfferDate', show: ['NegotiationPlanID', 'MadeBy', 'Amount', 'Answer', 'ConditionsText'] },
    ] },
    { id: 'work', name: 'Work papers', blocks: [
      { tool: 'work-paper' },
      { name: 'Job papers', table: 'EmploymentTerms', view: 'cards', show: ['ContractID', 'PaperType', 'RestrictionEndsDate', 'RepaymentEndsDate', 'SeveranceAmount'] },
      { name: 'What they limit', table: 'EmploymentLimits', view: 'table', show: ['AreaText', 'ExceptText', 'EndsDate', 'IsReleased'] },
      { name: 'Side jobs', table: 'FreelanceTerms', view: 'cards', show: ['ContractID', 'DeliveryDate', 'Rate', 'DepositReceivedDate', 'WhoOwnsWork'] },
    ] },
    { id: 'coverage', name: 'Who fixes it', blocks: [
      { tool: 'who-fixes' },
      { name: 'Warranties and service plans', table: 'Warranties', view: 'table', where: [['StoppedDate', 'empty']], sort: 'EndDate', show: ['WarrantyType', 'CoveredText', 'KeepValidByDate', 'EndDate'] },
      { name: 'Repairs you asked for', table: 'WarrantyClaims', view: 'list', sort: 'ClaimDate down', show: ['Status', 'ClaimDate', 'FixExpectedDate', 'DenialReason'] },
    ] },
    { id: 'signed', name: 'Signed forms', blocks: [
      { name: 'Waiting for a signature', table: 'Signatures', view: 'list', where: [['Status', 'in', ['Asked', 'Viewed']]], sort: 'SignByDate', show: ['SignerPersonID', 'Status', 'SignByDate', 'NotaryHow'] },
      { name: 'Permission slips and waivers', table: 'WaiverDetails', view: 'cards', show: ['ContractID', 'ReturnFormByDate', 'ReturnedDate', 'GivesUpInjuryClaims', 'AllowsPhotos', 'AllowsMedicalCare'] },
      { tool: 'agreement' },
      { name: 'Everything signed', table: 'Signatures', view: 'timeline', date: 'SignedDate', where: [['Status', 'is', 'Signed']], show: ['SignerPersonID', 'SignerText', 'SignedAs', 'Method', 'GotCopy'], addName: 'a signature', add: { Status: 'Signed' } },
    ] },
  ]),
  actions: {
    Contracts: [
      { label: 'We both signed', icon: 'pen-line', if: [['Status', 'in', EARLY]], do: [{ change: 'row', set: { Status: 'Active', SignedDate: '{today}' } }] },
      { label: 'No, thank you', icon: 'x', if: [['Status', 'in', EARLY]], do: [{ change: 'row', set: { Status: 'Declined', EndedDate: '{today}' } }] },
      { label: 'The charges stopped', icon: 'circle-check', if: [['CheckBillingDate', 'filled'], ['BillingStoppedDate', 'empty']], do: [{ change: 'row', set: { BillingStoppedDate: '{today}' } }] },
      { label: 'Remind me a week before', icon: 'bell', if: [['CancelByDate', 'after', '{today}'], ['Status', 'is', 'Active'], { missing: { table: 'Tasks', where: [['EntityType', 'is', 'Contracts'], ['EntityKey', 'is', '{Key}'], ['Status', 'in', ['Not started', 'In progress']]] } }], do: [{ add: 'Tasks', about: 'row', set: { Name: 'Decide on {Name}: keep it or leave', DueDate: '{CancelByDate}', DoOnDate: '{CancelByDate - 7 days}', Status: 'Not started', Priority: 'High', ModuleCode: 'H01' } }] },
      { label: 'It ended', icon: 'flag', if: [['Status', 'in', LIVE], ['ExpirationDate', 'onOrBefore', '{today + 60 days}']], do: [{ change: 'row', set: { Status: 'Ended', EndedDate: '{today}', EndReason: 'Finished' } }] },
    ],
    ContractObligations: [
      { label: 'Done today', icon: 'check', if: [['Status', 'in', ['Open', 'Partly done', 'Late']], ['Frequency', 'is', 'Once']], do: [{ change: 'row', set: { Status: 'Done', DoneDate: '{today}' } }] },
      { label: 'They are late', icon: 'clock', if: [['ResponsibleParty', 'is', 'Them'], ['Status', 'in', ['Open', 'Partly done']], ['Frequency', 'is', 'Once']], do: [{ change: 'row', set: { Status: 'Late' } }] },
      { label: 'Make it a task', icon: 'list-plus', if: [['ResponsibleParty', 'in', ['Me', 'Both']], ['Status', 'in', ['Open', 'Partly done']]], do: [{ add: 'Tasks', about: 'row', set: { Name: '{Description}', DueDate: '{DueDate}', Status: 'Not started', ModuleCode: 'H01' } }] },
      { label: 'Kept this time', icon: 'circle-check', if: [['Frequency', 'in', ['Weekly', 'Monthly', 'Quarterly', 'Yearly', 'As needed']], ['Status', 'in', ['Open', 'Late']]], do: [{ add: 'ContractObligationChecks', set: { ContractObligationID: '{row}', ForDate: '{today}', Result: 'Kept', DoneDate: '{today}' }, unless: [['ContractObligationID', 'is', '{row}'], ['ForDate', 'is', '{today}']] }], okSame: true },
      { label: 'Missed this time', icon: 'circle-x', if: [['Frequency', 'in', ['Weekly', 'Monthly', 'Quarterly', 'Yearly', 'As needed']], ['Status', 'in', ['Open', 'Late']]], do: [{ add: 'ContractObligationChecks', set: { ContractObligationID: '{row}', ForDate: '{today}', Result: 'Missed' }, unless: [['ContractObligationID', 'is', '{row}'], ['ForDate', 'is', '{today}']] }], okSame: true },
    ],
    ContractVersions: [
      { label: 'I accept the new terms', icon: 'check', if: [['VersionType', 'is', 'New terms from them'], ['MyDecision', 'is', 'Undecided']], do: [{ change: 'row', set: { MyDecision: 'Accepted', DecidedDate: '{today}' } }] },
      { label: 'I said no in writing', icon: 'ban', if: [['VersionType', 'is', 'New terms from them'], ['MyDecision', 'is', 'Undecided']], do: [{ change: 'row', set: { MyDecision: 'Opted out', DecidedDate: '{today}' } }] },
    ],
    ContractClauses: [
      { label: 'That is right', icon: 'check', if: [['Status', 'is', 'Found']], do: [{ change: 'row', set: { Status: 'Confirmed' } }] },
      { label: 'Not that', icon: 'x', if: [['Status', 'is', 'Found']], do: [{ change: 'row', set: { Status: 'Wrong' } }] },
    ],
    ClauseFinders: [{ label: 'Stop looking for this', icon: 'eye-off', if: [['IsOn', 'is', 1]], do: [{ change: 'row', set: { IsOn: 0 } }] }, { label: 'Look for this again', icon: 'eye', if: [['IsOn', 'is', 0]], do: [{ change: 'row', set: { IsOn: 1 } }] }],
    Signatures: [
      { label: 'Signed today', icon: 'pen-line', if: [['Status', 'in', ['Asked', 'Viewed']]], do: [{ change: 'row', set: { Status: 'Signed', SignedDate: '{today}' } }] },
      { label: 'I have my copy', icon: 'file-check', if: [['Status', 'is', 'Signed'], ['GotCopy', 'in', ['No', 'Asked for it']]], do: [{ change: 'row', set: { GotCopy: 'Yes' } }] },
    ],
    WaiverDetails: [{ label: 'Form sent back', icon: 'send', if: [['ReturnFormByDate', 'filled'], ['ReturnedDate', 'empty']], do: [{ change: 'row', set: { ReturnedDate: '{today}' } }, { find: 'c', table: 'Contracts', where: [['ID', 'is', '{ContractID}'], ['Status', 'is', 'Waiting for signatures']] }, { change: 'c', set: { Status: 'Active', SignedDate: '{today}' } }] }, { label: 'Take back permission for photos', icon: 'camera-off', if: [['AllowsPhotos', 'is', 'Yes']], do: [{ change: 'row', set: { AllowsPhotos: 'I said no' } }] }],
    FreelanceTerms: [{ label: 'The deposit came in', icon: 'banknote', if: [['DepositReceivedDate', 'empty'], ['Rate', 'filled']], do: [{ change: 'row', set: { DepositReceivedDate: '{today}' } }] }, { label: 'Used a round of changes', icon: 'refresh-cw', if: [['RevisionsIncluded', 'filled'], ['RevisionsUsed', 'is', 0]], do: [{ change: 'row', set: { RevisionsUsed: 1 } }] }, { label: 'I delivered it', icon: 'package-check', if: [['DeliveryDate', 'filled'], ['DeliveredDate', 'empty']], do: [{ change: 'row', set: { DeliveredDate: '{today}' } }] }],
  },
  tools: forNow({ 'read-it': ['This reads English only. For a paper in another language, ask for an English copy, or sit down with a free helper before you sign.', { label: 'A card that asks for a free interpreter', url: '#t-E05--languages' }], agreement: ['Both sign on paper, then add a picture of the page to the agreement here. For a paper that must hold up, use pen and ink or a signing service both of you trust.'] }, [
    { key: 'dates', basic: true, name: 'What is coming', icon: 'calendar-clock', about: 'Notice dates, price changes, new terms, end dates and forms due back.', features: ['H01-02', 'H01-01'], fields: [{ key: 'span', label: 'How far ahead', type: 'select', options: ['Next 30 days', 'Next 3 months', 'Next year'], default: 'Next 3 months' }], run: dates },
    { key: 'keep-leave', basic: true, words: 'cancel gym membership cancel my gym quit my gym quit the gym get out of a contract', name: 'Keep it or leave', icon: 'split', about: 'Counts the last day to speak up, then gives you the words for each choice.', features: ['H01-02', 'H01-04'], fields: [pick('Agreement', 'h1-gym', [['Status', 'in', ['Active', 'Paused']]]), { key: 'choice', label: 'What do you want to do?', type: 'select', buttons: true, options: CHOICES, hears: (w) => (/better (?:deal|price)|cheaper|lower|negotiat/i.test(w) ? CHOICES[2] : /cancel|quit|leave|get out|end|stop/i.test(w) ? CHOICES[3] : /keep|renew|stay/i.test(w) ? CHOICES[1] : undefined) }, { key: 'price', label: 'Price you want or were given', type: 'money', optional: true }, { key: 'why', label: 'Why (goes in the letter)', type: 'text', optional: true }], run: decide },
    { key: 'before', basic: true, name: 'Before I sign', icon: 'list-checks', about: 'The questions for this kind of paper, what a good answer sounds like, and what was only said out loud.', features: ['H01-03'], fields: [pick('Paper', 'h1-nautilus', [['Status', 'in', EARLY]]), { key: 'ask', label: 'Answer a question', type: 'row', table: 'ReadyChecks', where: [['ListKind', 'is', 'Before you sign']], sort: 'SortOrder', optional: true }, { key: 'mark', label: 'How was the answer?', type: 'select', options: [{ value: '', label: 'Not asked yet' }, ...ANSWERS], default: '' }, { key: 'said', label: 'What they said', type: 'text', optional: true }, { key: 'written', label: 'It is in writing', type: 'checkbox' }], run: beforeSign },
    { key: 'change-mind', basic: true, name: 'Can I change my mind?', icon: 'undo-2', about: 'The rules that may let you cancel a sale, the last day, and the letter. Each rule shows its source.', features: ['H01-05'], fields: [{ ...pick('Agreement', 'h1-solar', [], { optional: true }), default: null }, { key: 'where', label: 'Where did you sign?', type: 'select', options: [{ value: '', label: 'As it says on the agreement' }, ...WHERE], default: '' }, { key: 'kind', label: 'What was it for?', type: 'select', options: [{ value: '', label: 'As it says on the agreement' }, ...TYPES], default: '' }, { key: 'signed', label: 'Day you signed', type: 'date', optional: true }, { key: 'first', label: 'Gym or lessons not open yet? The day it opens', type: 'date', optional: true }, { key: 'price', label: 'Price', type: 'money', optional: true }, { key: 'state', label: 'State', type: 'select', options: () => stateOptions(), default: ({ store }) => homeState(store), when: (v) => !!(v.c || v.kind || v.where) }], run: changeMind },
    { key: 'read-it', resultFirst: true, basic: true, words: 'contract red flags fine print check a contract lease read my lease find the words that matter should i sign this waiver gym contract job offer rental agreement', name: 'Read a contract with me', icon: 'highlighter', about: 'Paste a contract. It says who may do what, the notice and the fees, what is one-sided, and what it could not read. On this device only.', features: ['H01-10', 'H01-19'], fields: [{ key: 'text', label: 'The words of the contract', type: 'textarea', sample: SAMPLE }, { key: 'kind', label: 'What kind of paper?', type: 'select', options: [{ value: '', label: 'Work it out from the words' }, 'Lease or rental', 'Gym or club', 'Employment', 'Phone or internet', 'Waiver or permission slip', 'Freelance or side work', 'Contractor or repair', 'Loan', 'Car purchase', 'HOA or condo', 'School or child care', 'Service', 'Other'], default: '' }, ...sideFields(kindOf), { ...pick('Save it with', 'h1-nautilus', [], { optional: true }), default: null, help: 'Left empty, saving makes a new agreement.' }, { key: 'right', label: 'I checked the dates and fees against the paper', type: 'checkbox', help: 'Yes saves them as checked. No saves them as found by Seymour.', when: (v) => !!v.text }], run: readIt },
    { key: 'compare', resultFirst: true, name: 'What changed?', icon: 'git-compare', about: 'Two versions, word by word, with money and dates first. Paste new terms to check them against the old.', features: ['H01-17', 'H01-16'], fields: [{ key: 'a', label: 'Older version', type: 'row', table: 'ContractVersions', where: WORDED, sort: 'ReceivedDate', default: ({ store }) => idOf(store, 'ContractVersions', 'h1-v-roof1') }, { key: 'b', label: 'Newer version', type: 'row', table: 'ContractVersions', where: WORDED, sort: 'ReceivedDate', default: ({ store }) => idOf(store, 'ContractVersions', 'h1-v-roof2') }, { key: 'text', label: 'Or paste the new words', type: 'textarea', optional: true }, { key: 'page', label: 'Or the web address of their terms', type: 'text', optional: true, help: 'Starts with https. Seymour reads the page once, when you ask.' }, ...sideFields(kindOf)], run: compareTwo },
    { key: 'lawyer-page', name: 'Questions for a lawyer', icon: 'clipboard-pen', about: 'Your questions, unclear answers and worrying clauses on one page, and low-cost places to ask.', features: ['H01-09'], fields: [pick('Agreement', 'h1-gym'), { key: 'ask', label: 'Add a question', type: 'text', optional: true }], run: lawyerPage },
    { key: 'agreement', basic: true, words: 'loan to a friend iou', resultFirst: true, name: 'Write a simple agreement', icon: 'handshake', about: 'Lend money or a thing, sell a car, share a home, or hire a pet sitter. Print it and both sign.', features: ['H01-12', 'H01-07'], fields: [{ key: 'kind', label: 'What is it for?', type: 'select', buttons: true, options: KINDS }, { key: 'who', label: 'With', type: 'row', table: 'People', sort: 'FirstName', default: ({ store }) => idOf(store, 'People', 'p-sam') }, { key: 'amount', label: 'Money', type: 'money', sample: 200, optional: true }, { key: 'parts', label: 'Number of payments', type: 'number', sample: 4, optional: true }, { key: 'from', label: 'First payment or start', type: 'date', optional: true }, { key: 'back', label: 'Comes back or ends', type: 'date', optional: true }, { key: 'what', label: 'The thing or the pet', type: 'text', optional: true }, { key: 'car', label: 'The car', when: (v) => v.kind === 'Sell a car', type: 'row', table: 'Vehicles', optional: true }, { key: 'extra', label: 'What else you agreed', type: 'text', optional: true }], run: agree },
    { key: 'year-cost', name: 'What my agreements cost', icon: 'coins', about: 'Every regular payment for the next 12 months, at the new price from the day it changes.', features: ['H01-08'], fields: [{ key: 'who', label: 'Whose', type: 'select', options: ({ store }) => [{ value: 'ours', label: 'Our home' }, ...[...new Set(store.where('Contracts', (c) => c.PersonID && LIVE.includes(c.Status) && c.PaymentAmount && c.MoneyDirection === 'I pay').map((c) => c.PersonID))].map((id) => ({ value: id, label: person(store, id) }))], default: 'ours' }], run: yearCost },
    { key: 'talk', resultFirst: true, name: 'Where the talk stands', icon: 'messages-square', about: 'Their last offer beside your walk-away point, and what is agreed but not on paper.', features: ['H01-13'], fields: [{ key: 'p', label: 'Talk', type: 'row', table: 'NegotiationPlans', sort: 'TalkDate down', default: ({ store }) => idOf(store, 'NegotiationPlans', 'h2-np-roof') }, { key: 'by', label: 'New offer from', type: 'select', options: ['Them', 'Me', 'Mediator'] }, { key: 'offer', label: 'New offer', type: 'money', optional: true }, { key: 'said', label: 'In their words', type: 'text', optional: true }, { key: 'until', label: 'Answer by', type: 'date', optional: true }, { key: 'written', label: 'It is in writing', type: 'checkbox' }], run: talk },
    { key: 'work-paper', name: 'What does this work paper do?', icon: 'briefcase-business', about: 'Limits after a job, pay to give back, and for side jobs the deposit, changes and late fee.', features: ['H01-14', 'H01-15'], fields: [pick('Paper', 'h1-bemis', [['ContractType', 'in', ['Employment', 'Freelance or side work']]]), { key: 'owed', label: 'Amount they owe', type: 'money', optional: true, help: 'For side jobs. Left empty, it uses the price less the deposit.' }, { key: 'late', label: 'Days late', type: 'number', optional: true }], run: workPaper },
    { key: 'who-fixes', name: 'Who fixes it?', icon: 'wrench', about: 'Every layer of cover on one thing, what keeps it valid, and a claim letter.', features: ['H01-06'], fields: [{ key: 'thing', label: 'What broke?', type: 'select', options: (x) => [{ value: '', label: 'Pick, or type it below' }, ...things(x)], default: '' }, { key: 'problem', label: 'What is wrong?', type: 'text', optional: true, help: 'Such as: furnace makes a loud noise. It goes in the letter.' }], run: covered },
    { key: 'ask-ai', name: 'Ask my own AI helper', icon: 'sparkles', about: 'Covers names, addresses and numbers, and shows the exact text before anything leaves this device.', features: ['H01-18'], fields: [pick('Agreement', 'h1-roof', [], { optional: true }), { key: 'text', label: 'The words to ask about', type: 'textarea', optional: true, help: 'Leave it empty to use the text saved with the agreement.' }], run: toAI },
  ]),
  features: {
    'H01-01': { s: 'works', go: 'tab:all', try: 'Open Gym membership under In force. The price, the notice terms, the old membership it replaced and the letters are all on one page.' },
    'H01-02': { s: 'works', go: 'tool:keep-leave', try: 'Gym membership is picked. It counts back 30 days and warns that mail may be too slow. Choose Keep it and see next year\'s date.' },
    'H01-03': { s: 'works', go: 'tool:before', try: 'Family phone plan, four lines has one red flag and one answer that was only said out loud. Pick another question, mark it and save.' },
    'H01-04': { s: 'works', go: 'tool:keep-leave', try: 'Choose Leave for Gym membership. The letter is signed by Morgan and names 30 days of notice. Save it and the status turns to Notice given.' },
    'H01-05': { s: 'works', go: 'tool:change-mind', try: 'The solar sale shows its last day and that you made it. Then clear the agreement, pick Online and Purchase or sale, and see a plain no.' },
    'H01-06': { s: 'works', go: 'tool:who-fixes', try: 'Type furnace makes a loud noise and it finds the furnace. Pick Television: the maker\'s year is over and the card\'s extra year has it. Furnace service agreement warns about the tune-up that keeps it valid.' },
    'H01-07': { s: 'works', go: 'tab:signed', try: 'The Cayuga research agreement waits for your signature. Open it and press Signed today, then find it in Everything signed.' },
    'H01-08': { s: 'works', go: 'tool:year-cost', try: 'Home internet is counted at 65 dollars, then 89 from the day it goes up. A warning says the bill and the agreement don\'t match.' },
    'H01-09': { s: 'works', go: 'tool:lawyer-page', try: 'Gym membership brings in three clauses with what to ask about each. Add a question of your own and save it.' },
    'H01-10': { s: 'works', go: 'tool:read-it', try: 'The made-up phone contract is already pasted. Red flags come first, each with its exact words. Turn one off under Words it looks for.' },
    'H01-11': { s: 'works', go: 'tab:promises', try: 'Ash\'s next payment and Henry\'s late boxes are under They promised. Open Send a note after each visit and mark it kept or missed.' },
    'H01-12': { s: 'works', go: 'tool:agreement', try: 'Type 200 dollars and four payments. Save it, and the agreement has four dated promises and two signatures to collect.' },
    'H01-13': { s: 'works', go: 'tool:talk', try: 'Roof repair money puts their 900 dollar offer beside your walk-away point. Type a new offer from them and save it.' },
    'H01-14': { s: 'works', go: 'tool:work-paper', try: 'Pick Library archives certificate, paid by work. It says what you would owe if you left early, and until when.' },
    'H01-15': { s: 'works', go: 'tool:work-paper', try: 'With Catalog Henry\'s library, type 20 days late and see the late fee. Research for a Cayuga Pictures pilot shows what the paper leaves out.' },
    'H01-16': { s: 'partly', go: 'tool:compare', try: 'Pick Signed copy as the older version, paste a few changed words, and save them as their new terms with your choice still open.', gap: 'It reads the company\'s page when you give the address, or you paste the notice. It does not read your email.' },
    'H01-17': { s: 'works', go: 'tool:compare', try: 'Estimate and draft against Signed copy finds the guarantee that was added. Save the list with the newer version.' },
    'H01-18': { s: 'ai', go: 'tool:ask-ai', try: 'North roof repair is picked. See the exact text that would be sent, with names covered, and copy it if you like.', gap: 'It covers the private details and writes the question. Sending it needs your own AI connection, which is a later step.' },
    'H01-19': { s: 'phone', go: 'tool:read-it', try: 'Change the end date in the sample text. The dates, notice and speak-up day follow, and they are saved only after you tick that you checked them.', gap: 'Your phone can already copy words out of a photo; paste them here. The camera button comes with the phone app.' },
    'H01-20': { s: 'works', go: 'tab:signed', try: 'Open the science center field trip form and press Form sent back. The climbing waiver shows what you gave up.' },
  },
}));
