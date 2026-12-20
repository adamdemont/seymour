// SAFETY (new in the framework pass): emergencies, alerts, scams and neighborhood safety were
// scattered (Weather > Be ready, a quakes tool, recalls in three modules, scam tips in Career) or
// missing. The American Time Use Survey's "personal care emergencies" and the USAGov / MyMoney
// "unplanned events" life event need one place that works when the person is scared and in a
// hurry: big buttons, offline copies, and the right phone number first.
SEY.group({
  id: 'safety', name: 'Safety', icon: 'shield-alert', pitch: 'Be ready before something happens and know what to do when it does: emergency plans and kits, every alert that affects you in one place, scams and identity theft, and neighborhood safety.',
  team: [
    { who: 'Emergency manager (CEM) and FEMA community preparedness trainer', on: 'preparedness', says: ['A plan beats a kit: where to meet, who to call out of state, how to get out, what each person and pet needs. Practice twice a year.', 'Plans must work offline and on paper; the network fails first.'],
      changed: ['Preparedness: a household plan (meeting places, out-of-area contact, evacuation routes), kits by place (home, car, work, go-bag) with expiration dates, and a printable plan cached on the device.'] },
    { who: 'Red Cross disaster services volunteer', on: 'preparedness', says: ['After a disaster people need shelters, food, cash help and FEMA registration in that order; show them by ZIP.'], changed: ['Disaster help tool shows open shelters and FEMA assistance for declared disasters (OpenFEMA).'] },
    { who: 'National Weather Service warning coordination meteorologist', on: 'alerts', says: ['Warnings mean act now, watches mean get ready; say it plainly and only for the person\'s places.', 'Wireless Emergency Alerts and NOAA Weather Radio are the backups.'],
      changed: ['Alerts gathers weather, earthquake, wildfire, air quality, recalls and disaster declarations for saved places, with plain "what to do now" steps.'] },
    { who: 'Fraud investigator (FTC, AARP Fraud Watch)', on: 'scams', says: ['Scams change monthly; the signs don\'t: urgency, secrecy, unusual payment (gift cards, crypto, wire, payment apps). Teach the signs and the report path.', 'After a scam, speed matters: call the bank, freeze credit, report to the FTC and IC3.'],
      changed: ['Scams: "Is this a scam?" checker using the signs, recent FTC alerts, and an "I was scammed" recovery plan that opens Debt and credit freezes.'] },
    { who: 'Identity theft recovery specialist', on: 'scams', says: ['IdentityTheft.gov builds a recovery plan and the FTC report; a police report is optional for most steps.'], changed: ['Recovery plan follows IdentityTheft.gov steps and logs each call with date and reference number.'] },
    { who: 'Crime prevention officer (CPTED) and victim advocate', on: 'neighborhood', says: ['Crime data is useful by trend and type, not as a scare map; pair it with practical steps (lighting, locks, neighbors).', 'Victims have rights and free help (VictimConnect, state compensation programs).'],
      changed: ['Neighborhood: crime trends from the FBI Crime Data Explorer by agency, neighborhood watch groups, home safety checklist, and victim resources; no "danger" ratings of neighborhoods.'] },
    { who: 'Fire marshal', on: 'preparedness', says: ['Smoke alarms on every level and in bedrooms, tested monthly, replaced at 10 years; CO alarms near sleeping areas; an escape plan with two ways out.'], changed: ['Home safety checklist with smoke and CO alarm dates (Home > Upkeep reminders).'] },
    { who: 'Expert developers (Seymour team)', on: 'safety', says: ['Alerts reuse what exists (NWS, AirNow, USGS, FIRMS, OpenFEMA, CPSC/NHTSA/FDA recalls) on one feed per saved place; nothing new is stored on a server.', 'The emergency plan and contacts are saved for offline use and print on one page.'] },
  ],
  modules: [
    // ---------------------------------------------------------------------------------- Preparedness
    { id: 'preparedness', name: 'Preparedness', icon: 'life-buoy', pitch: 'A family emergency plan, kits with expiration dates, important papers ready to go, and what to do for each kind of emergency where you live.',
      tabs: [
        { id: 'plan', name: 'Plan', table: 'EmergencyPlans', from: 'new', view: 'form', about: 'Meeting places, an out-of-area contact, evacuation routes, and who picks up kids and pets.',
          cols: [['HomeID', 'ref:Homes', 'Home', '', 'req auto=home.homes'], ['MeetNearby', 'text', 'Meet nearby', 'Right outside, for a fire.', 'list'], ['MeetOutside', 'text', 'Meet outside the neighborhood', '', 'list'], ['OutOfAreaContactID', 'ref:People', 'Out-of-area contact', 'Everyone texts this person.', 'list auto=core.people'], ['EvacuationRoute', 'long', 'How we leave', '', 'list'], ['PetsPlan', 'long', 'Pets', 'Pet-friendly shelters and hotels.', ''], ['LastPracticed', 'date', 'Last practiced', '', 'list']],
          rows: [['Apartment 3B', 'Front steps of building', 'Goodale Park shelter house', 'Sam Ortiz', 'I-670 west or US-33 south', 'Biscuit: carrier in hall closet; Red Roof Inn allows pets', '2026-04-12']] },
        { id: 'kits', name: 'Kits', table: 'PantryItems', from: 'commons', filter: 'Emergency kits', about: 'Water, food, medicines, batteries and supplies by kit (home, car, go-bag) with expiration dates.',
          cols: [['Name', 'text', 'Item', '', 'req list'], ['KitName', 'pick:Home|Car|Go-bag|Work|Pet', 'Kit', '', 'list new'], ['Quantity', 'num', 'How many', '', 'list'], ['ExpirationDate', 'date', 'Expires', '', 'list']],
          rows: [['Water (gallon jugs)', 'Home', '6', '2027-08-01'], ['Flashlight batteries (AA)', 'Go-bag', '8', '2031-01-01'], ['Dog food (3-day)', 'Pet', '1', '2027-03-15']] },
        { id: 'alarms', name: 'Alarms and safety gear', table: 'Belongings', from: 'commons', filter: 'Safety gear', about: 'Smoke and CO alarms, extinguishers and first-aid kits, with install dates and test reminders.',
          cols: [['Name', 'text', 'Item', '', 'req list'], ['RoomID', 'ref:Rooms', 'Where', '', 'list auto=home.homes.rooms'], ['PurchaseDate', 'date', 'Installed', 'Smoke alarms: replace at 10 years.', 'list'], ['LastTestedDate', 'date', 'Last tested', '', 'list new']],
          rows: [['Smoke alarm', 'Hallway', '2019-06-01', '2026-12-01'], ['Fire extinguisher (ABC)', 'Kitchen', '2022-01-10', '2026-12-01']] },
      ],
      tools: [
        { id: 'print', name: 'One-page plan', status: 'works', about: 'The plan, contacts, medicines and allergies, pets, and insurance numbers (last four) on one page; also saved offline.', uses: ['plan', 'core.people', 'health.medicines', 'family.pets'] },
        { id: 'grab', name: 'Grab and go papers', status: 'works', about: 'Which documents to take (from Legal > Documents and Core > Files) and a reminder to keep copies in the encrypted backup.', uses: ['legal.documents', 'core.files'] },
        { id: 'hazards', name: 'What to plan for here', status: 'works', about: 'The disasters FEMA has declared in your county since the 1950s (hurricanes, floods, storms, fires, winter weather), how often and when last, with Ready.gov\'s guide for each.', uses: ['openfema', 'ready_gov_guides'] },
      ],
      see: ['ready_gov', 'red_cross', 'fema_disaster', 'nfpa_safety', 'noaa_weather_radio'],
      data: ['fema_nri', 'ready_gov_guides', 'openfema'],
      links: [{ to: 'safety.alerts', how: 'Alerts turn plans into action.' }, { to: 'family.household', how: 'Everyone in the plan.' }, { to: 'home.upkeep', how: 'Alarm test reminders.' }, { to: 'food.groceries', how: 'Rotate kit food into the pantry.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Alerts
    { id: 'alerts', name: 'Alerts', icon: 'siren', pitch: 'Every alert that affects your places and your things in one list: weather, earthquakes, wildfire smoke, air quality, recalls and disaster declarations, with what to do now.',
      tabs: [
        { id: 'now', name: 'Now', table: 'WeatherAlerts', from: 'view', about: 'Active alerts for your saved places and matched recalls for your things, most urgent first.',
          cols: [['Kind', 'text', 'Alert', '', 'list'], ['Where', 'text', 'Where', '', 'list'], ['Until', 'datetime', 'Until', '', 'list'], ['DoNow', 'text', 'What to do', '', 'list']],
          rows: [['Winter Weather Advisory', 'Home (Columbus)', '2026-12-19 07:00', 'Allow extra time; cover outdoor faucet.'], ['Recall: power bank (example)', 'Jordan\'s things', '', 'Stop using; free replacement.']] },
        { id: 'settings', name: 'What I get', table: 'Watches', from: 'commons', filter: 'Alerts', about: 'Which alerts you get for which places, and how (Today, notification, email digest).',
          cols: [['Name', 'text', 'Alert', '', 'req list'], ['WatchType', 'pick:Price|Page Change|Search|Feed|Availability|Weather|Recall|Status|Schedule|Words|Other', 'Kind', '', 'list'], ['EntityKey', 'text', 'For', 'Place or thing.', 'list'], ['IsActive', 'bool', 'On', '', 'list']],
          rows: [['Severe weather', 'Weather', 'place:Columbus OH', 'Yes'], ['Recalls on my things', 'Recall', 'All belongings', 'Yes'], ['Earthquakes over 4.5 within 100 miles', 'Other', 'place:Columbus OH', 'Yes']] },
      ],
      tools: [
        { id: 'test', name: 'Check my alert setup', status: 'works', about: 'Makes sure phone Wireless Emergency Alerts are on, NOAA radio is set to your county code (SAME), and Seymour notifications work.', uses: ['settings'] },
      ],
      see: ['noaa_weather_radio', 'fema_wea', 'airnow_p', 'cpsc_p'],
      data: ['nws', 'usgs_quakes', 'firms', 'airnow', 'openfema', 'cpsc_recalls', 'nhtsa_recalls', 'fda_recalls'],
      links: [{ to: 'local.weather', how: 'Forecasts behind weather alerts.' }, { to: 'home.belongings', how: 'Recalls matched to your things.' }, { to: 'core.places', how: 'Alerts for each saved place.' }, { to: 'safety.preparedness', how: 'What to do.' }],
      premium: ['Text message alerts (costs per message, Premium only).'], income: [] },
    // ---------------------------------------------------------------------------------- Scams
    { id: 'scams', name: 'Scams', icon: 'badge-alert', pitch: 'Spot a scam before it costs you, and recover fast if it already did: the warning signs, current scams, and a step-by-step plan for identity theft and fraud.',
      tabs: [
        { id: 'check', name: 'Is this a scam?', table: 'ScamChecks', from: 'new', about: 'Paste a message, email or describe a call; Seymour checks it against the warning signs on the device and says what to do.',
          cols: [['Received', 'datetime', 'When', '', 'list'], ['Channel', 'pick:Call|Text|Email|Social media|Letter|In person|Website', 'How it came', '', 'list'], ['Summary', 'text', 'What they said', '', 'req list'], ['Signs', 'tags', 'Warning signs', 'Urgency, secrecy, gift cards, crypto, wire, fake login page…', 'list'], ['Verdict', 'pick:Likely scam|Unsure|Likely real', 'Verdict', '', 'list']],
          rows: [['2026-12-11 14:02', 'Text', 'USPS: your package is held, pay $1.99 redelivery fee at link', 'Urgency, Unexpected link, Small fee', 'Likely scam']] },
        { id: 'recovery', name: 'Recovery', table: 'Tasks', from: 'commons', filter: 'Scam recovery', view: 'board:Status', about: 'If you were scammed or your identity was stolen: each step, who you called, the date and reference number.',
          cols: [['Name', 'text', 'Step', '', 'req list'], ['Status', 'pick:Not Started|In Progress|Completed', 'Status', '', 'list'], ['Reference', 'text', 'Reference number', '', 'list new'], ['DoneDate', 'date', 'Done', '', 'list new']],
          rows: [], empty: 'Nothing to recover from. If something happens, "I was scammed" builds this list.' },
        { id: 'news', name: 'Current scams', table: 'Posts', from: 'view', about: 'Recent consumer alerts from the FTC, FBI and your state attorney general.',
          cols: [['Title', 'text', 'Alert', '', 'list'], ['Source', 'text', 'From', '', 'list'], ['PublishedAt', 'datetime', 'Date', '', 'list']],
          rows: [['Toll text scams are back (example)', 'FTC Consumer Alerts', '2026-12-09'], ['Holiday shopping scams (example)', 'FBI IC3', '2026-11-28']] },
      ],
      tools: [
        { id: 'scammed', name: 'I was scammed', status: 'works', about: 'Builds the recovery list: call the bank or card, payment app, gift card company; freeze credit; report to the FTC and IC3; change passwords; watch accounts.', uses: ['recovery', 'finances.debt', 'technology.security'] },
        { id: 'family', name: 'Protect a parent', status: 'works', about: 'Scam talk guide for older relatives, a code word for "family emergency" calls, and trusted contact settings at their bank.', uses: ['family.caregiving'] },
      ],
      see: ['identitytheft_gov', 'reportfraud_ftc', 'ic3', 'aarp_fraud_helpline', 'ftc_p2p_scams', 'donotcall'],
      data: ['ftc_alerts', 'ic3_psa'],
      links: [{ to: 'finances.debt', how: 'Credit freezes and disputes.' }, { to: 'finances.banking', how: 'Unusual transactions.' }, { to: 'technology.security', how: 'Accounts and passwords.' }, { to: 'home.mail', how: 'Suspicious letters and packages.' }, { to: 'career.jobs', how: 'Job scams.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Neighborhood
    { id: 'neighborhood', name: 'Neighborhood', icon: 'map-pinned', pitch: 'Safety where you live: crime trends by type, home and personal safety checklists, neighborhood groups, and help for victims.',
      tabs: [
        { id: 'trends', name: 'Crime trends', table: 'SavedPlaces', from: 'view', about: 'Reported crime by type and year for the police agency that covers each saved place (FBI Crime Data Explorer). Trends, not danger scores.',
          cols: [['Place', 'text', 'Place', '', 'list'], ['Agency', 'calc', 'Police agency', '', 'list'], ['PropertyTrend', 'calc', 'Property crime, 3 years', '', 'list'], ['ViolentTrend', 'calc', 'Violent crime, 3 years', '', 'list']],
          rows: [['Home (Columbus)', 'Columbus Police', 'Down 8 percent', 'Down 4 percent']] },
        { id: 'checklist', name: 'Safety checklist', table: 'Tasks', from: 'commons', filter: 'Home and personal safety', about: 'Locks, lighting, package theft, car break-ins, walking at night; checked off as you go.',
          cols: [['Name', 'text', 'Step', '', 'req list'], ['Status', 'pick:Not Started|Completed', 'Status', '', 'list']],
          rows: [['Ask for package lockers or delivery to work', 'Completed'], ['Motion light at back door', 'Not Started']] },
      ],
      tools: [
        { id: 'victim', name: 'Help after a crime', status: 'works', about: 'Victim rights, crime victim compensation for your state, VictimConnect and the police non-emergency number.', uses: ['trends'] },
      ],
      see: ['victimconnect', 'state_victim_comp', 'nnw', 'call_311'],
      data: ['fbi_cde', 'places'],
      links: [{ to: 'local.locals', how: 'Neighborhood groups.' }, { to: 'home.homes', how: 'Home security devices.' }, { to: 'home.househunting', how: 'Trends when choosing a place.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a warning (not a watch) covers a saved place', then: ['Show it at the top of Today with "what to do now" and the plan.'], to: ['safety.alerts', 'safety.preparedness'] },
    { when: 'a kit item expires within 30 days', then: ['Add it to the shopping list and suggest using it up.'], to: ['safety.preparedness', 'food.groceries'] },
    { when: 'it is spring or fall time change', then: ['Remind to test smoke and CO alarms and practice the plan.'], to: ['safety.preparedness', 'home.upkeep'] },
    { when: 'a disaster is declared for the person\'s county', then: ['Show FEMA assistance, shelters and the insurance claim steps.'], to: ['safety.preparedness', 'finances.insurance'] },
    { when: 'an unknown charge or new account appears on a credit report', then: ['Open the scam recovery steps and suggest a freeze.'], to: ['safety.scams', 'finances.debt'] },
  ],
});
