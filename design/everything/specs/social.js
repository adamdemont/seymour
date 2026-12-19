// SOCIAL (new in the framework pass): the American Time Use Survey's "Socializing, relaxing and
// leisure" and "Attending or hosting social events" categories, and the "life partners" life event,
// had only a Contacts tab. Loneliness is a public health problem (the US Surgeon General's 2023
// advisory); Seymour can help people keep in touch, plan time together and remember what matters to
// the people they love. People live in Core > People; Social adds the jobs around them.
SEY.group({
  id: 'social', name: 'Social', icon: 'party-popper', pitch: 'Keep the people you love close: stay in touch, date safely, host and plan gatherings from dinners to weddings, and never miss a birthday or a good gift idea.',
  team: [
    { who: 'Social psychologist (relationships and loneliness)', on: 'friends', says: ['Regular small contact keeps friendships alive; people drift without noticing. A gentle "it\'s been a while" with a reason to reach out works better than a streak.', 'Remember what\'s going on in their life (new job, sick parent) and ask about it.'],
      changed: ['Friends: circles (close, friends, acquaintances), how often you want to be in touch, "it\'s been a while" on Today with something to talk about from your notes.'] },
    { who: 'Dating coach and online safety advocate', on: 'dating', says: ['Share date plans with a friend, meet in public, video chat first, and never send money; romance scams cost Americans over a billion dollars a year (FTC).'],
      changed: ['Dating: dates with a safety check-in to a trusted friend, notes, and the romance scam warning signs.'] },
    { who: 'Event planner and wedding coordinator', on: 'gatherings', says: ['Every gathering has the same bones: guest list with RSVPs and dietary needs, a budget, a timeline of tasks, vendors, and a run-of-show for the day.', 'Weddings are just big gatherings with more vendors and contracts.'],
      changed: ['Gatherings: events with guests, RSVPs, diets (from People), menu (from Meals), budget, vendors and a task timeline; templates for dinner party, birthday, holiday, shower and wedding.'] },
    { who: 'Etiquette and gift expert', on: 'gifts', says: ['Write gift ideas down the moment you hear them; track what you gave so you don\'t repeat; send thank-you notes.'], changed: ['Gifts: ideas per person all year, sizes from Wardrobe, budgets per occasion, what was given and received, and thank-you reminders.'] },
    { who: 'Expert developers (Seymour team)', on: 'social', says: ['Commons has Contacts (with ReachOutEveryDays), Interactions, Occasions, GiftIdeas, Gifts, Events, EventRegistrations; new tables are Dates and GatheringGuests.', 'Dating notes are private (app lock) and never synced to a shared household.'] },
  ],
  modules: [
    // ---------------------------------------------------------------------------------- Friends
    { id: 'friends', name: 'Friends', icon: 'smile', pitch: 'Stay in touch with the people who matter: circles, how often you want to connect, what\'s going on in their lives, and plans to see each other.',
      tabs: [
        { id: 'circles', name: 'Circles', table: 'Contacts', from: 'commons', filter: 'Friends and family', view: 'board:Circle', about: 'Your people by closeness, with how often you\'d like to be in touch and when you last were.',
          cols: [['PersonID', 'ref:People', 'Person', '', 'req list auto=core.people'], ['Circle', 'pick:Closest|Close friends|Friends|Acquaintances', 'Circle', '', 'list new'], ['ReachOutEveryDays', 'int', 'Touch base every (days)', '', 'list'], ['LastContact', 'calc', 'Last in touch', 'From Interactions, messages you log and events.', 'list'], ['WhatsNew', 'text', 'What\'s going on with them', '', 'list new']],
          rows: [['Sam Ortiz', 'Closest', '14', '2026-12-12', 'Training for a half marathon'], ['Priya Nair', 'Close friends', '30', '2026-10-30', 'New baby in October'], ['Marcus Lee', 'Friends', '60', '2026-08-14', 'Moved to Cincinnati']] },
        { id: 'plans', name: 'Plans', table: 'CalendarEvents', from: 'commons', filter: 'With friends', about: 'Get-togethers you\'re planning or have on the calendar.',
          cols: [['Title', 'text', 'Plan', '', 'req list'], ['StartAt', 'datetime', 'When', '', 'list'], ['With', 'tags', 'With', '', 'list new'], ['LocationText', 'text', 'Where', '', 'list']],
          rows: [['Board game night', '2026-12-18 19:00', 'Sam Ortiz, Priya Nair', 'Jordan\'s apartment'], ['Crew game', '2027-03-07 14:00', 'Marcus Lee', 'Lower.com Field']] },
      ],
      tools: [
        { id: 'nudge', name: 'Who to reach out to', status: 'works', about: 'Three people a week who are past their touch-base time, with something to ask about from your notes.', uses: ['circles', 'core.people'] },
        { id: 'free-time', name: 'Find a time', status: 'works', about: 'Your free evenings and weekends in the next two weeks, as a message to send.', uses: ['core.calendar'] },
      ],
      see: ['surgeon_general_connection', 'meetup_free', 'library_card'],
      data: [],
      links: [{ to: 'core.people', how: 'Friends are People.' }, { to: 'social.gifts', how: 'Birthdays and gift ideas.' }, { to: 'entertainment.games', how: 'Game nights.' }, { to: 'local.attractions', how: 'Things to do together.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Dating
    { id: 'dating', name: 'Dating', icon: 'heart', pitch: 'Date safely and remember who\'s who: dates with a safety check-in, notes, ideas for what to do, and the romance scam warning signs.',
      tabs: [
        { id: 'dates', name: 'Dates', table: 'Dates', from: 'new', view: 'timeline', about: 'Who, where and when, with a safety check-in sent to a friend you choose.',
          cols: [['PersonName', 'text', 'Who', 'First name is enough.', 'req list priv'], ['MetVia', 'pick:App|Friends|Work|Event|Other', 'Met through', '', 'list'], ['StartAt', 'datetime', 'When', '', 'req list'], ['Place', 'text', 'Where', 'A public place for first dates.', 'list'], ['CheckInPersonID', 'ref:People', 'Safety check-in', 'Gets your plan and a "home safe" message.', 'list'], ['Notes', 'long', 'Notes', '', 'priv']],
          rows: [], empty: 'Private and locked. Add a date to send a safety check-in to a friend.' },
        { id: 'ideas', name: 'Date ideas', table: 'ListItems', from: 'commons', filter: 'Date ideas', about: 'Ideas from your city\'s events, free things to do and restaurants on your list.',
          cols: [['Text', 'text', 'Idea', '', 'req list'], ['Cost', 'pick:Free|$|$$|$$$', 'Cost', '', 'list new'], ['Source', 'text', 'From', '', 'list new']],
          rows: [['Columbus Museum of Art (free Sundays)', 'Free', 'Things to do'], ['Trivia at Land-Grant Brewing', '$', 'Events']] },
      ],
      tools: [
        { id: 'safety', name: 'Date safety check-in', status: 'works', about: 'Sends your plan to a friend and a "home safe" message when you tap it (from your phone, nothing stored on a server).', uses: ['dates'] },
        { id: 'romance-scam', name: 'Romance scam check', status: 'works', about: 'The FTC\'s warning signs as a checklist (never met in person, asks for money or crypto, moves off the app fast), a reverse image search link for a profile photo, and where to report (ReportFraud.ftc.gov, IC3).', uses: ['safety.scams', 'ftc_alerts', 'ic3_psa'] },
      ],
      see: ['ftc_romance', 'loveisrespect', 'rainn'],
      data: [],
      links: [{ to: 'safety.scams', how: 'Romance scams.' }, { to: 'food.dining', how: 'Restaurants to try.' }, { to: 'local.attractions', how: 'Things to do.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Gatherings
    { id: 'gatherings', name: 'Gatherings', icon: 'party-popper', pitch: 'Host anything from a dinner party to a wedding: guests and RSVPs with dietary needs, menu, budget, vendors and a timeline of tasks.',
      tabs: [
        { id: 'events', name: 'Gatherings', table: 'Events', from: 'commons', filter: 'You\'re hosting', view: 'cards', about: 'Each gathering with date, place, budget and template.',
          cols: [['Name', 'text', 'Gathering', '', 'req list'], ['EventType', 'pick:Dinner|Birthday|Holiday|Shower|Wedding|Graduation|Reunion|Memorial|Game Night|Other', 'Kind', '', 'list more'], ['StartTime', 'datetime', 'When', '', 'req list'], ['PlaceName', 'text', 'Where', '', 'list'], ['Budget', 'money', 'Budget', '', 'list new'], ['Status', 'pick:Scheduled|Completed|Postponed|Cancelled', 'Status', '', 'list']],
          rows: [['Holiday dinner', 'Holiday', '2026-12-25 15:00', 'Jordan\'s apartment', '120', 'Scheduled']] },
        { id: 'guests', name: 'Guests', table: 'GatheringGuests', from: 'new', about: 'Invitations, RSVPs, plus-ones, dietary needs and what they\'re bringing.',
          cols: [['EventID', 'ref:Events', 'Gathering', '', 'req list auto=events'], ['PersonID', 'ref:People', 'Guest', '', 'req list auto=core.people'], ['RSVP', 'pick:Invited|Yes|No|Maybe', 'RSVP', '', 'list'], ['PlusOnes', 'int', 'Plus', '', 'list'], ['Diet', 'calc', 'Dietary needs', 'From their People record.', 'list'], ['Bringing', 'text', 'Bringing', '', 'list']],
          rows: [['Holiday dinner', 'Linda Ellis', 'Yes', '0', 'Low sugar (diabetes)', 'Green bean casserole'], ['Holiday dinner', 'Sam Ortiz', 'Yes', '1', 'Vegetarian', 'Wine']] },
        { id: 'timeline', name: 'Timeline', table: 'Tasks', from: 'commons', filter: 'For this gathering', view: 'board:Status', about: 'Tasks counted back from the day (invites, shopping, cleaning, cooking), from the template.',
          cols: [['Name', 'text', 'Task', '', 'req list'], ['DueDate', 'date', 'By', '', 'list'], ['Status', 'pick:Not Started|In Progress|Completed', 'Status', '', 'list']],
          rows: [['Order the turkey breast', '2026-12-18', 'Completed'], ['Shopping list from menu', '2026-12-22', 'Not Started']] },
      ],
      tools: [
        { id: 'menu', name: 'Menu for these guests', status: 'works', about: 'Suggests recipes from your Meals that fit everyone\'s diets and the headcount, and builds the shopping list.', uses: ['guests', 'food.meals', 'food.groceries'] },
        { id: 'invite', name: 'Send invitations', status: 'works', about: 'An invitation with a calendar file (.ics) to text or email from your own phone; RSVPs typed back in.', uses: ['guests'] },
      ],
      see: ['foodsafety_gov', 'usda_hotline'],
      data: ['ics'],
      links: [{ to: 'food.meals', how: 'Menu and recipes.' }, { to: 'food.groceries', how: 'Shopping list.' }, { to: 'core.people', how: 'Guests and their diets.' }, { to: 'legal.contracts', how: 'Vendor contracts for big events.' }, { to: 'finances.expenses', how: 'What it cost.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Gifts
    { id: 'gifts', name: 'Gifts', icon: 'gift', pitch: 'Ideas for every person all year, sizes and wish lists, budgets per occasion, what you gave and got, and thank-you notes.',
      tabs: [
        { id: 'given', name: 'Given and received', table: 'Gifts', from: 'commons', view: 'timeline', about: 'What you gave and received, for which occasion, and whether you sent a thank-you.',
          cols: [['Direction', 'pick:Given|Received', 'Given or received', '', 'req list'], ['PersonID', 'ref:People', 'Person', '', 'req list auto=core.people'], ['Description', 'text', 'Gift', '', 'req list'], ['OccasionID', 'ref:Occasions', 'Occasion', '', 'list auto=core.calendar.occasions'], ['Cost', 'money', 'Cost', '', 'list'], ['ThankYouSentAt', 'datetime', 'Thank-you sent', '', 'list']],
          rows: [['Given', 'Linda Ellis', 'Heated throw blanket', 'Mom\'s birthday', '45', ''], ['Received', 'Sam Ortiz', 'Wingspan board game', 'Jordan\'s birthday', '', '2026-06-20 12:00']] },
        { id: 'wishlists', name: 'Wish lists', table: 'ListItems', from: 'commons', filter: 'Wish lists', about: 'Your own wish list to share, and links to others\' wish lists (any store).',
          cols: [['Text', 'text', 'Item', '', 'req list'], ['ForPersonID', 'ref:People', 'Whose list', '', 'list new'], ['URL', 'url', 'Link', '', 'list new'], ['Price', 'money', 'Price', '', 'list new']],
          rows: [['Trail running shoes (10.5)', 'Jordan Ellis', 'rei.com/… (example)', '140']] },
      ],
      tools: [
        { id: 'budget', name: 'Holiday gift budget', status: 'works', about: 'Everyone you\'re buying for, budget per person, ideas picked and spent so far (spending comes from Finances).', uses: ['gifts', 'given', 'finances.expenses'] },
        { id: 'thanks', name: 'Thank-you notes', status: 'works', about: 'Gifts received without a thank-you, with a short note to send.', uses: ['given'] },
      ],
      see: ['buy_nothing'],
      data: [],
      links: [{ to: 'core.calendar', how: 'Occasions and birthdays.' }, { to: 'home.wardrobe', how: 'Sizes.' }, { to: 'finances.shopping', how: 'Price watch on gift ideas.' }, { to: 'home.mail', how: 'Shipping gifts.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a person in a circle is past their touch-base time', then: ['Suggest reaching out on Today, with what\'s new with them.'], to: ['social.friends'] },
    { when: 'a birthday or occasion is 14 days away and no gift idea is picked', then: ['Show ideas you saved and a budget reminder.'], to: ['social.gifts', 'core.calendar'] },
    { when: 'a gathering is 7 days away', then: ['Check RSVPs and diets and build the menu and shopping list.'], to: ['social.gatherings', 'food.meals'] },
    { when: 'a gift is received', then: ['Add a thank-you task 3 days later.'], to: ['social.gifts', 'core.tasks'] },
    { when: 'a friend has a life event noted (new baby, move, loss)', then: ['Suggest a card, a meal or a call.'], to: ['social.friends', 'social.gifts'] },
  ],
});
