import { heedPlace } from './place-said.js';
import { orElse } from './money-else.js';
import { collect, collectFields } from './in-trouble.js';
import { forNow } from './firsts.js';
import { foldAfter, inGroups } from './groups.js';
import { LETTERS, letterFor, lateInvoice, OLD_CASES, NEEDS, PROBLEMS, SAFETY, courtDay, dates, family, file, findHelp, hide, immigration, jury, lawyer, lookup, mediation, money, newName, order, packet, proof, safe, sealing, settle, smallClaims, ticket, work, write } from './court.js';
import { OPENLY, OPENLY_OF } from './legal.js';
import { homeState, idOf, stateOptions, RULE_STATES } from './civic.js';

const matter = (d, where = [], extra = {}) => ({ key: 'm', label: 'Matter', type: 'row', table: 'LegalMatters', where: [OPENLY, ...where], sort: 'OpenedDate down', default: ({ store }) => (d ? idOf(store, 'LegalMatters', d) : null), ...extra });
const row = (key, label, table, d, where = [], extra = {}) => ({ key, label, type: 'row', table, where, default: ({ store }) => idOf(store, table, d), ...extra });
const HIDDEN = { exists: { table: 'RecordMarks', where: [['EntityType', 'is', 'LegalMatters'], ['EntityKey', 'is', '{Key}'], ['IsHiddenFromHome', 'is', 1]] } };

export default heedPlace(orElse({
  code: 'H02', icon: 'gavel',
  blurb: 'Every date, letter and piece of proof for a legal problem, and free help close by.',
  glance: [
    { label: 'Next date', kind: 'tool', tool: 'dates' },
    { label: 'Open matters', kind: 'count', table: 'LegalMatters', where: [['Status', 'in', ['Open', 'Thinking about it']], OPENLY] },
    { label: 'Tickets to answer', kind: 'count', table: 'FineTickets', where: [['Status', 'is', 'Open']] },
    { label: 'Proof still to get', kind: 'count', table: 'EvidenceItems', where: [['HaveIt', 'in', ['Need to get it', 'Asked for it']], OPENLY_OF] },
  ],
  tabs: foldAfter({ matters: 2, court: 2, proof: 1, money: 1, tickets: 2, family: 1, private: 2 }, [
    { id: 'matters', basic: true, name: 'My matters', blocks: [
      { tool: 'dates' },
      { name: 'Open', table: 'LegalMatters', view: 'list', where: [['Status', 'in', ['Open', 'Thinking about it', 'On hold']], OPENLY], sort: 'OpenedDate down', show: ['MatterType', 'MyRole', 'NextStepText', 'FileByDate'] },
      { tool: 'file' },
      { name: 'Settled and closed', table: 'LegalMatters', view: 'table', where: [['Status', 'in', ['Settled', 'Closed']], OPENLY], sort: 'ClosedDate down', show: ['MatterType', 'Status', 'ClosedDate', 'AmountClaimed'], add: false },
    ] },
    { id: 'court', basic: true, name: 'Court dates', blocks: [
      { tool: 'court-day' },
      { name: 'Deadlines', table: 'MatterDeadlines', view: 'list', where: [['Status', 'in', ['Upcoming', 'Missed']], OPENLY_OF], sort: 'DueDate', show: ['LegalMatterID', 'DueDate', 'Status', 'RuleText'] },
      { name: 'Court dates', table: 'CourtDates', view: 'cards', where: [OPENLY_OF], sort: 'CalendarEventID.StartAt down', show: ['CalendarEventID', 'HowToAppear', 'WorkTold', 'WentHow', 'WhatWasDecided'] },
      { name: 'Papers handed over', table: 'PapersServed', view: 'timeline', date: 'AttemptedAt', where: [OPENLY_OF], show: ['LegalMatterDocumentID', 'Method', 'Result', 'ProofFiledDate'] },
      { tool: 'small-claims' }, { tool: 'lookup' },
    ] },
    { id: 'proof', name: 'Proof', blocks: [
      { tool: 'proof' },
      { name: 'What happened, by date', table: 'MatterEvents', view: 'timeline', date: 'HappenedDate', where: [OPENLY_OF], show: ['LegalMatterID', 'WhatHappened', 'WitnessText'] },
      { name: 'Proof', table: 'EvidenceItems', view: 'table', where: [OPENLY_OF], sort: 'SortOrder', show: ['LegalMatterID', 'EvidenceType', 'ShowsText', 'HaveIt', 'HelpsOrHurts'] },
      { tool: 'letter' },
      { name: 'Calls and letters', table: 'Interactions', view: 'timeline', date: 'InteractionDate', where: [['EntityType', 'is', 'LegalMatters']], show: ['InteractionType', 'OrganizationID', 'RepresentativeName', 'PromisedText', 'Outcome'], addName: 'a call or visit', add: { EntityType: 'LegalMatters', EntityKey: 'h2-roof' } },
      { name: 'Letters', table: 'SentDocuments', view: 'list', where: [['EntityType', 'is', 'LegalMatters'], ['EntityKey', 'notin', ['h2-order']]], sort: 'SentDate down', show: ['Status', 'SentDate', 'ReplyDueDate', 'ReplySummary'], add: false },
      { tool: 'packet' },
    ] },
    { id: 'money', name: 'Money', blocks: [
      { tool: 'money' }, { tool: 'settle' }, { tool: 'lawyer' },
      { name: 'How it ended', table: 'MatterOutcomes', view: 'cards', where: [OPENLY_OF], sort: 'OutcomeDate down', show: ['LegalMatterID', 'OutcomeType', 'Amount', 'CollectStatus', 'StillOwedAmount', 'NextInstallmentDate'] },
      { name: 'What each side must do', table: 'MatterOrderTerms', view: 'checklist', done: 'DoneDate', where: [{ missing: { table: 'RecordMarks', where: [['EntityType', 'is', 'LegalMatters'], ['EntityKey', 'is', '{MatterOutcomeID.LegalMatterID.Key}'], ['IsHiddenFromHome', 'is', 1]] } }], show: ['WhoMust', 'DueDate', 'Status'] },
    ] },
    { id: 'tickets', name: 'Tickets and jury', blocks: [
      { tool: 'ticket' },
      { name: 'Tickets and fines', table: 'FineTickets', view: 'table', sort: 'IssuedDate down', show: ['TicketType', 'IssuedDate', 'FineAmount', 'Points', 'Status'] },
      { tool: 'jury' },
      { name: 'Jury duty', table: 'JuryServices', view: 'cards', sort: 'SummonsDate down', show: ['PersonID', 'Status', 'AnswerByDate', 'ReportDate', 'AmountReceived'] },
    ] },
    { id: 'family', name: 'Family and papers', blocks: [
      { tool: 'family' },
      { name: 'Support', table: 'SupportOrders', view: 'cards', show: ['ForPersonID', 'Amount', 'SharePercent', 'Status', 'StartDate', 'ReviewDate'] },
      { tool: 'mediation' }, { tool: 'new-name' }, { tool: 'immigration' },
      { name: 'Immigration cases', table: 'ImmigrationCases', view: 'list', show: ['PersonID', 'Status', 'ResponseDueDate', 'StatusCheckedDate'] },
    ] },
    { id: 'work', name: 'Hurt or at work', blocks: [
      { tool: 'work' },
      { name: 'Work problems', table: 'WorkplaceCaseDetails', view: 'cards', show: ['PersonOrganizationID', 'ProblemType', 'ToldDate', 'AgencyStatus', 'WagesOwed'] },
      { name: 'Injuries', table: 'InjuryDetails', view: 'cards', show: ['InjuryDate', 'InjuryText', 'FirstTreatedDate', 'AdjusterRulesText', 'PaybackOwedText'] },
      { name: 'Every loss', table: 'MatterMoney', view: 'table', where: [['MoneyType', 'is', 'Loss']], sort: 'MoneyDate down', show: ['LegalMatterID', 'Category', 'Amount', 'HowSure'] },
    ] },
    { id: 'private', name: 'Private', blocks: [
      { tool: 'safe' }, { tool: 'order' },
      { name: 'Private matters', table: 'LegalMatters', view: 'list', where: [HIDDEN], show: ['CoverName', 'Status'], add: false },
      { tool: 'hide' }, { tool: 'sealing' },
    ] },
    { id: 'help', basic: true, name: 'Get help', blocks: [{ tool: 'find-help' }, { name: 'Places to call', table: 'LegalHelpSites', view: 'list', group: 'HelpType', show: ['WhoItServes', 'CostText', 'Phone', 'CheckedDate'] }] },
  ]),
  actions: {
    LegalMatters: [
      { label: 'I worked on it today', icon: 'clock', if: [['Status', 'in', ['Open', 'Thinking about it']]], do: [{ add: 'LegalTimeEntries', set: { LegalMatterID: '{row}', WorkDate: '{today}', Minutes: 30, Description: 'My own time' } }] },
      { label: 'Close it', icon: 'archive', if: [['Status', 'in', ['Open', 'Settled', 'On hold']]], do: [{ change: 'row', set: { Status: 'Closed', ClosedDate: '{today}' } }] },
    ],
    MatterDeadlines: [
      { label: 'Done', icon: 'check', if: [['Status', 'is', 'Upcoming']], do: [{ change: 'row', set: { Status: 'Done', DoneDate: '{today}' } }] },
      { label: 'Make it a task', icon: 'list-plus', if: [['Status', 'is', 'Upcoming'], ['TaskID', 'empty']], do: [{ add: 'Tasks', as: 'task', about: 'row', set: { Name: '{Name}', DueDate: '{DueDate}', DoOnDate: '{DueDate - 7 days}', Priority: 'High', Status: 'Not started', ModuleCode: 'H02' } }, { change: 'row', set: { TaskID: '{task}' } }] },
    ],
    EvidenceItems: [{ label: 'I have it now', icon: 'check', if: [['HaveIt', 'in', ['Asked for it', 'Need to get it']]], do: [{ change: 'row', set: { HaveIt: 'Have it' } }] }, { label: 'Gave it to the court', icon: 'landmark', if: [['HaveIt', 'is', 'Have it'], ['GivenToCourtDate', 'empty'], OPENLY_OF], do: [{ change: 'row', set: { GivenToCourtDate: '{today}' } }] }],
    CourtDates: [{ label: 'I told work', icon: 'briefcase', if: [['WorkTold', 'is', 'Not yet']], do: [{ change: 'row', set: { WorkTold: 'Yes' } }] }, { label: 'I asked for help or a seat', icon: 'accessibility', if: [['AccessRequestStatus', 'is', 'Ask']], do: [{ change: 'row', set: { AccessRequestStatus: 'Asked' } }] }],
    FineTickets: [
      { label: 'Paid today', icon: 'banknote', if: [['Status', 'is', 'Open'], ['FineAmount', 'filled']], do: [{ change: 'row', set: { Status: 'Paid', MyChoice: 'Pay', PaidDate: '{today}', PaidAmount: '{FineAmount}' } }] },
      { label: 'I answered it', icon: 'send', if: [['Status', 'is', 'Open'], ['AnsweredDate', 'empty']], do: [{ change: 'row', set: { AnsweredDate: '{today}', Status: 'Waiting for court' } }] },
    ],
    JuryServices: [{ label: 'I answered', icon: 'send', if: [['Status', 'is', 'Summoned']], do: [{ change: 'row', set: { Status: 'Answered' } }] }, { label: 'Not needed after all', icon: 'x', if: [['Status', 'in', ['Summoned', 'Answered', 'On call', 'Postponed']]], do: [{ change: 'row', set: { Status: 'Not needed' } }] }],
    MatterOutcomes: [{ label: 'A payment came in', icon: 'banknote', if: [['WhoPays', 'is', 'They pay me'], ['InstallmentAmount', 'filled'], ['StillOwedAmount', 'gt', 0]], do: [{ add: 'MatterMoney', set: { LegalMatterID: '{LegalMatterID}', MoneyType: 'Received', Category: 'Other', Description: 'Payment on: {Summary}', Amount: '{InstallmentAmount}', MoneyDate: '{today}', Status: 'Paid', MatterOutcomeID: '{row}' } }, { change: 'row', set: { NextInstallmentDate: '{today + 1 month}' } }] }, { label: 'Paid in full', icon: 'circle-check', if: [['StillOwedAmount', 'gt', 0]], do: [{ change: 'row', set: { StillOwedAmount: 0, CollectStatus: 'Paid', PaidInFullDate: '{today}' } }] }],
    LegalHelpRequests: [{ label: 'They called back', icon: 'phone', if: [['Status', 'in', ['To call', 'Left a message', 'Applied', 'Waitlist']]], do: [{ change: 'row', set: { Status: 'Appointment set' } }] }, { label: 'Not a fit', icon: 'x', if: [['Status', 'in', ['To call', 'Left a message', 'Applied', 'Waitlist']]], do: [{ change: 'row', set: { Status: 'Not a fit' } }] }],
    ImmigrationCases: [{ label: 'I sent what they asked for', icon: 'send', if: [['ResponseDueDate', 'filled'], ['ResponseSentDate', 'empty']], do: [{ change: 'row', set: { ResponseSentDate: '{today}' } }, { add: 'ImmigrationStatusUpdates', set: { ImmigrationCaseID: '{row}', StatusText: 'We sent the papers they asked for', StatusDate: '{today}' } }] }],
    RecordClearings: [{ label: 'I filed it', icon: 'send', if: [['Status', 'in', ['Checking', 'Getting papers']]], do: [{ change: 'row', set: { Status: 'Filed', FiledDate: '{today}' } }] }],
    NegotiationPlans: [{ label: 'We agreed', icon: 'handshake', if: [['Status', 'in', ['Preparing', 'Talking']]], do: [{ change: 'row', set: { Status: 'Agreed' } }] }],
    NegotiationRounds: [{ label: 'They said yes', icon: 'check', if: [['Answer', 'is', 'Waiting']], do: [{ change: 'row', set: { Answer: 'Accepted' } }] }, { label: 'They said no', icon: 'x', if: [['Answer', 'is', 'Waiting']], do: [{ change: 'row', set: { Answer: 'Refused' } }] }],
    NegotiationPoints: [{ label: 'Settled', icon: 'check', if: [['Status', 'is', 'Open']], do: [{ change: 'row', set: { Status: 'Agreed', AgreedDate: '{today}', AgreedText: '{WhatICouldAccept | As we asked}' } }] }],
    MatterOrderTerms: [{ label: 'Done today', icon: 'check', if: [['Status', 'in', ['Open', 'Doing it']]], do: [{ change: 'row', set: { Status: 'Done', DoneDate: '{today}' } }] }],
    LegalTimeEntries: [{ label: 'Ask about this line', icon: 'message-circle', if: [['Amount', 'filled'], ['IsQuestioned', 'isnt', 1]], do: [{ change: 'row', set: { IsQuestioned: 1 } }] }],
  },
  tools: forNow({ 'small-claims': ['Seymour is in English for now. Ask the clerk early if the court can give you an interpreter.', { label: 'A card that asks for a free interpreter', url: '#t-E05--languages' }] }, inGroups({ 'Do this first': 'dates file letter find-help safe', 'Going to court': 'small-claims collect court-day packet proof lookup', 'Tickets, jury and orders': 'ticket jury order', 'Money': 'money settle lawyer', 'Family, papers and work': 'family mediation new-name immigration work', 'Private': 'hide sealing' }, [
    { key: 'dates', basic: true, name: 'What is due', icon: 'calendar-clock', about: 'Every date across your matters, tickets, jury duty and talks. Private ones show a cover name.', features: ['H02-02'], fields: [{ key: 'span', label: 'How far ahead', type: 'select', options: ['Next 2 weeks', 'Next 2 months', 'Next year'], default: 'Next 2 months' }], run: dates },
    { key: 'file', basic: true, name: 'Where a matter stands', icon: 'folder-open', about: 'The step you are on, who acts next, and the last day to file.', features: ['H02-01', 'H02-23'], fields: [matter('h2-roof')], run: file },
    { key: 'court-day', name: 'Court day page', icon: 'landmark', about: 'What to say, wear and bring, and what is still to do before you go.', features: ['H02-08'], fields: [row('c', 'Court date', 'CourtDates', 'h2-cd-1', [OPENLY_OF], { sort: 'CalendarEventID.StartAt down' })], run: courtDay },
    { key: 'proof', name: 'Can I prove it?', icon: 'search-check', about: 'Each thing you must show, the proof behind it, and what is missing.', features: ['H02-03'], fields: [matter('h2-roof'), { key: 'what', label: 'Write down what happened', type: 'textarea', optional: true }, { key: 'on', label: 'Day', type: 'date', optional: true }, { key: 'time', label: 'About what time', type: 'text', optional: true }, { key: 'saw', label: 'Who saw it', type: 'text', optional: true }], run: proof },
    { key: 'letter', words: 'client won\'t pay demand letter unpaid invoice client hasn\'t paid my invoice freelance customer owes me cease contact', basic: true, resultFirst: true, name: 'Write a letter', icon: 'mail', about: 'Ask for a fix, a late invoice, proof of a debt or your records, with a day to answer by.', features: ['H02-05'], fields: [{ key: 'kind', label: 'Letter', type: 'select', buttons: true, options: LETTERS, hears: letterFor }, { ...matter('h2-roof', [], { optional: true }), when: (v) => !['Pay my invoice', 'Prove this debt'].includes(v.kind) }, { key: 'inv', label: 'Invoice', type: 'row', table: 'Invoices', optional: true, where: [['BalanceDue', 'gt', 0]], default: lateInvoice, when: (v) => v.kind === 'Pay my invoice' }, { key: 'debt', label: 'Debt', type: 'row', table: 'DebtCollections', when: (v) => v.kind === 'Prove this debt' }, { key: 'to', label: 'To', type: 'text', optional: true, help: 'Empty uses the name on file. Another name clears what belongs to the first one.' }, { key: 'owed', label: 'Still owed', type: 'money', optional: true, help: 'Empty uses the invoice.', when: (v) => v.kind === 'Pay my invoice' }, { key: 'what', label: 'What happened or what you want', type: 'textarea', optional: true }, { key: 'by', label: 'Answer by', type: 'date', optional: true }], run: write },
    { key: 'collect', basic: true, words: 'won in court not paid collect a judgment they lost and never paid me collect money i won garnish their wages lien bank levy', resultFirst: true, name: 'I won. Now get paid', icon: 'hand-coins', about: 'The court does not collect it for you. The letter, the form to ask for, and what is off limits.', features: ['H02-12'], fields: collectFields, run: collect },
    { key: 'small-claims', basic: true, words: 'sue owes me money contractor took my money client won\'t pay', resultFirst: true, name: 'Small claims guide', icon: 'scale', about: 'The limit, the fee, the last day to file and each step.', features: ['H02-12'], fields: [matter('h2-roof', [], { optional: true }), { key: 'amount', label: 'How much money', type: 'money', optional: true }, { key: 'about', label: 'What is it about?', type: 'select', options: ['A written deal', 'A spoken deal', 'An injury', 'I want a thing back'] }, { key: 'on', label: 'Day it went wrong', type: 'date', optional: true }, { key: 'state', label: 'State', type: 'select', options: () => stateOptions([...new Set([...RULE_STATES.filter((k) => k !== 'state:CA-ON'), 'state:US-CA', 'state:US-TX', 'state:US-FL'])]).concat({ value: 'other', label: 'Another state' }), default: ({ store }) => homeState(store) }], run: smallClaims },
    { key: 'lookup', words: 'subpoena, serve papers, served', name: 'Look up a case', icon: 'search', about: 'Where the court lists its cases, and what to type.', features: ['H02-15'], fields: [matter('h2-estate', [], { optional: true })], run: lookup },
    { key: 'packet', name: 'One page for my lawyer', icon: 'file-text', about: 'The story, dates, people, papers and proof in one page you can print.', features: ['H02-22'], fields: [matter('h2-roof'), { key: 'priv', label: 'Include private items', type: 'checkbox' }], run: packet },
    { key: 'money', resultFirst: true, name: 'Money at stake', icon: 'coins', about: 'Each loss, how sure it is, what was offered and what is still owed.', features: ['H02-24', 'H02-19'], fields: [matter('h2-roof'), { key: 'what', label: 'Add a loss', type: 'text', optional: true }, { key: 'amount', label: 'Amount', type: 'money', optional: true }, { key: 'kind', label: 'Kind', type: 'select', options: ['Medical', 'Lost pay', 'Property damage', 'Repair', 'Travel and miles', 'Help at home', 'Other'] }, { key: 'sure', label: 'How sure?', type: 'select', options: ['Proven', 'Likely', 'A guess'] }], run: money },
    { key: 'settle', words: 'client not paying, customer won\'t pay my invoice', name: 'Take the offer or go on?', icon: 'split', about: 'Sets an offer beside your own guess at court, less what it costs.', features: ['H02-21'], fields: [row('p', 'Talk', 'NegotiationPlans', 'h2-np-roof', [['PlanType', 'in', ['Settlement', 'Mediation']]]), { key: 'offer', label: 'Offer', type: 'money', optional: true }, { key: 'win', label: 'Your guess at winning (%)', type: 'number', optional: true }, { key: 'award', label: 'Likely award', type: 'money', optional: true }, { key: 'cost', label: 'Cost to go on', type: 'money', optional: true }, { key: 'fee', label: 'Lawyer\'s part (%)', type: 'number', optional: true }], run: settle },
    { key: 'lawyer', name: 'Check a lawyer\'s bill', icon: 'receipt', about: 'What is left of the deposit, each line checked, and what you would keep.', features: ['H02-13'], fields: [row('f', 'Fee agreement', 'LegalFeeAgreements', 'h2-fa-2'), { key: 'amount', label: 'If you got', type: 'money', optional: true, help: 'For a lawyer paid by a percent.' }, { key: 'costs', label: 'Costs', type: 'money', optional: true }], run: lawyer },
    { key: 'ticket', words: 'speeding parking fine', name: 'What to do about a ticket', icon: 'ticket', about: 'Pay, go to court, take a class or ask for less, with points and dates.', features: ['H02-07'], fields: [row('k', 'Ticket', 'FineTickets', 'h2-t-speed', [], { sort: 'IssuedDate down' }), { key: 'pick', label: 'My choice', type: 'select', options: ['Undecided', 'Pay', 'Fight', 'Take a class', 'Ask for a lower fine', 'Payment plan'] }], run: ticket },
    { key: 'jury', name: 'Jury duty', icon: 'users', about: 'Your dates, the pay, your job\'s duties and a letter for a better day.', features: ['H02-09'], fields: [row('j', 'Summons', 'JuryServices', 'h2-j-morgan', [], { sort: 'SummonsDate down' }), { key: 'days', label: 'Days you serve', type: 'number', optional: true }, { key: 'dayPay', label: 'Your pay for one day', type: 'money', optional: true }, { key: 'reason', label: 'Why another date', type: 'text', optional: true }, { key: 'better', label: 'Weeks that would work', type: 'text', optional: true }], run: jury },
    { key: 'family', name: 'Family law page', icon: 'users-round', about: 'Property, support and shared costs, with safety first.', features: ['H02-18'], fields: [matter('h2-tina', [['MatterType', 'in', ['Divorce or custody', 'Support']]]), { key: 'got', label: 'Support received since the order', type: 'money', optional: true }, { key: 'bill', label: 'A shared bill', type: 'money', optional: true }], run: family },
    { key: 'mediation', name: 'Get ready for mediation', icon: 'messages-square', about: 'What matters most, what you could live with, and how to stay safe.', features: ['H02-25'], fields: [matter('h2-tina'), { key: 'most', label: 'What matters most to you', type: 'text', optional: true }, { key: 'least', label: 'What you could live with', type: 'text', optional: true }, { key: 'afraid', label: 'I\'m afraid of the other person', type: 'checkbox' }], run: mediation },
    { key: 'new-name', name: 'Change a name', icon: 'signature', about: 'The court steps, how many copies to order, and who to tell in what order.', features: ['H02-14'], fields: [row('n', 'Name change', 'NameChanges', 'h2-nc-tina'), { key: 'safe', label: 'Someone could find me through court records', type: 'checkbox' }], run: newName },
    { key: 'immigration', name: 'Immigration case', icon: 'globe', about: 'Green card, visa or citizenship. The next date, what the status means and who may give advice.', features: ['H02-17'], fields: [row('c', 'Case', 'ImmigrationCases', 'h2-im-1'), { key: 'status', label: 'What the status page says today', type: 'text', optional: true }], run: immigration },
    { key: 'work', words: 'fired for speaking up wrongful termination', name: 'A problem at work', icon: 'briefcase', about: 'Which office takes it, the last day, and what to bring.', features: ['H02-20'], fields: [matter(null, [['MatterType', 'is', 'Workplace']], { optional: true }), { key: 'problem', label: 'What happened?', type: 'select', options: PROBLEMS, default: 'Punished for speaking up' }, { key: 'on', label: 'Last day it happened', type: 'date', optional: true, help: 'The last day to file is counted from this.' }], run: work },
    { key: 'order', words: 'restraining order stalking', name: 'Protective order', icon: 'shield', about: 'What it says, when it ends, and a dated log if they break it.', features: ['H02-10'], fields: [row('o', 'Order', 'ProtectiveOrders', 'h2-po-2', [['MySide', 'in', ['Protects me', 'Protects my child']]], { sort: 'IssuedDate down' }), { key: 'what', label: 'They broke it. What happened?', type: 'textarea', optional: true }, { key: 'how', label: 'How', type: 'select', options: ['In person', 'Drove by or waited outside', 'Call', 'Text or message', 'Social media', 'Mail or gift', 'Through someone else', 'Tracked or watched', 'Damage', 'Other'] }, { key: 'on', label: 'Day', type: 'date', optional: true }, { key: 'saw', label: 'Who saw it', type: 'text', optional: true }, { key: 'report', label: 'Police report number', type: 'text', optional: true }], run: order },
    { key: 'hide', resultFirst: true, name: 'Keep a matter private', icon: 'eye-off', about: 'A cover name, off the first page, and covered until you tap.', features: ['H02-11'], fields: [{ key: 'm', label: 'Matter', type: 'row', table: 'LegalMatters', sort: 'OpenedDate down', default: ({ store }) => idOf(store, 'LegalMatters', 'h2-collect') }, { key: 'level', label: 'How private?', type: 'select', options: ['As it is', 'Quiet', 'Extra private', 'Not private'] }, { key: 'cover', label: 'Cover name', type: 'text', optional: true }], run: hide },
    { key: 'sealing', name: 'Could an old case be sealed?', icon: 'file-lock', about: 'The waiting time by rule, with the source, and what to gather.', features: ['H02-16'], fields: [row('c', 'Case', 'RecordClearings', 'h2-rc-1', [], { optional: true }), { key: 'level', label: 'How it ended', type: 'select', options: [{ value: '', label: 'As it says on the case' }, ...Object.keys(OLD_CASES)], default: '' }, { key: 'st', label: 'State where it was decided', type: 'select', options: [{ value: '', label: 'As it says on the case' }, ...stateOptions(['state:US-OH', 'state:US-CO', 'state:US-NY', 'state:US-PA', 'state:US-MI'])], default: '', optional: true }, { key: 'ended', label: 'Day the sentence, fines and probation were all done', type: 'date', optional: true }], run: sealing },
    { key: 'safe', name: 'Safety first', icon: 'shield-alert', about: 'Numbers to call now, and what helps. Nothing you pick here is saved.', features: ['H02-10'], fields: [{ key: 'what', label: 'What is happening?', type: 'select', buttons: true, options: SAFETY }], run: safe },
    { key: 'find-help', basic: true, resultFirst: true, name: 'Free and low-cost help', icon: 'life-buoy', about: 'Legal aid, court help and hotlines for your state, and who you already asked.', features: ['H02-04'], fields: [{ key: 'need', label: 'What do you need?', type: 'select', buttons: true, options: NEEDS }, { key: 'state', label: 'State', type: 'select', options: () => stateOptions(), default: ({ store }) => homeState(store) }, matter(null, [], { optional: true, label: 'For this matter' })], run: findHelp },
  ])),
  features: {
    'H02-01': { s: 'works', go: 'tab:matters', try: 'Open Leaking roof, Usher & Sons. People, papers, proof, money and dates are all on the page, and Where a matter stands shows the next step.' },
    'H02-02': { s: 'works', go: 'tool:dates', try: 'See the next two months in one list. A date on a weekend or holiday names the open day before it.' },
    'H02-03': { s: 'works', go: 'tool:proof', try: 'Leaking roof has one point with nothing behind it yet. Write down what happened, add who saw it and save it to the log.' },
    'H02-04': { s: 'works', go: 'tool:find-help', try: 'Pick Immigration papers and read the warning. Then pick An everyday legal problem and choose a matter to keep track of who you asked.' },
    'H02-05': { s: 'works', go: 'tool:letter', try: 'Pick Write a second time for the roof. Then pick Tina\'s divorce and Stop contacting me: it tells you not to send it.' },
    'H02-06': { s: 'works', go: 'tab:proof', try: 'Calls and letters shows each call to the roofer, who answered and what they promised. Add one of your own.' },
    'H02-07': { s: 'works', go: 'tool:ticket', try: '48 mph in a 35 zone is open. Compare paying with court and a class, then pick one and save it as a task.' },
    'H02-08': { s: 'works', go: 'tool:court-day', try: 'The traffic hearing says what to wear, say and bring, and that work has not been told yet.' },
    'H02-09': { s: 'works', go: 'tool:jury', try: 'Morgan\'s summons needs an answer. Type a reason and better weeks, and the letter asks for a new date.' },
    'H02-10': { s: 'partly', go: 'tool:safe', try: 'Pick each line and see the numbers change. Leave this page opens the weather. The order itself is under Private.', gap: 'Leave this page opens a new tab but can\'t close this one or clear the browser\'s list.' },
    'H02-11': { s: 'partly', go: 'tool:hide', try: 'Pick Debt that isn\'t ours, choose Extra private and a cover name, and save. It leaves My matters and moves to Private.', gap: 'It is covered and off the first page and Home. A password for one matter, and leaving it out of search, still need the app\'s help.' },
    'H02-12': { s: 'works', go: 'tool:small-claims', try: 'The roof fits under Ohio\'s limit. Type 9,000 to see what you would give up, then pick I want a thing back.' },
    'H02-13': { s: 'works', go: 'tool:lawyer', try: 'One line on the estate bill looks 26 dollars too high, and the letter asking about it is written.' },
    'H02-14': { s: 'works', go: 'tool:new-name', try: 'Tina is taking her old name back. See how many copies to order and who comes first. Tick that court records could put her at risk.' },
    'H02-15': { s: 'link', go: 'tool:lookup', try: 'Dad\'s estate, court file names the court and the last four of the case, then opens the state\'s court page.', gap: 'Each county has its own search page and none share one feed, so this opens the page and you type the name.' },
    'H02-16': { s: 'works', go: 'tool:sealing', try: 'Ash\'s 2009 case: the waiting time looks finished. Try "Felony, 3rd degree" to see a different wait, with its source. With no case picked, choose any state.' },
    'H02-17': { s: 'works', go: 'tool:immigration', try: 'Lena\'s case asks for tax records by a date. Type what the status page says today and save it.' },
    'H02-18': { s: 'works', go: 'tool:family', try: 'Tina\'s divorce starts with safety. Type 1,500 received to see what is behind, or a 200 dollar bill to see his part.' },
    'H02-19': { s: 'works', go: 'tool:money', try: 'Pick Elliott and the dog bite. See the losses, the rule for talking to the insurer, and who may want money back.' },
    'H02-20': { s: 'works', go: 'tool:work', try: 'Punished for speaking up counts 30 days from today. Change it to Overtime and the last day moves out by years.' },
    'H02-21': { s: 'works', go: 'tool:settle', try: 'Their 900 dollar offer against going on. Type 3,500 and watch it change, then lower your guess at winning.' },
    'H02-22': { s: 'premium', go: 'tool:packet', try: 'See the one-page story for the roof. Private items are left out until you say so. Copy it or save it.', gap: 'You can copy or print it now for free. A private link your lawyer opens is part of the paid plan.' },
    'H02-23': { s: 'works', go: 'tool:file', try: 'The roof is at Ask in writing first. Press the button to move to the next step and see what changes.' },
    'H02-24': { s: 'works', go: 'tool:money', try: 'The roof losses are split into proven, likely and a guess. Mold has no number yet. Add a loss and save.' },
    'H02-25': { s: 'works', go: 'tool:mediation', try: 'For Tina it says first that she can ask for separate rooms or to skip it. Pick the roof to see an ordinary talk.' },
  },
}), { 'find-help': { state: 'state', text: ['need_else'] } });
