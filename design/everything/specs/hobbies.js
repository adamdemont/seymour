// HOBBIES (new in the framework pass): the American Time Use Survey's "Arts and entertainment",
// "Relaxing and leisure" and hobby activities are among the biggest uses of free time, but Seymour
// only covered consuming (books, films, games), not making or collecting. Collections were folded
// into Investments > Assets in Round 3; they come back here with grades, values and sales (commons
// collections group), and Assets still counts their value in net worth.
SEY.group({
  id: 'hobbies', name: 'Hobbies', icon: 'palette', pitch: 'What you make and collect: crafts and DIY projects with patterns and supplies, collections with values, photography, and creative work like writing, music and art.',
  team: [
    { who: 'Craft and DIY instructor (knitting, sewing, woodworking)', on: 'crafts', says: ['Crafters lose track of supplies (yarn, fabric, wood, filament) and buy duplicates; a stash with photos and quantities pays for itself.', 'Projects need the pattern, the gauge or measurements, progress and notes for next time.'],
      changed: ['Crafts: projects with pattern, materials from the stash, progress photos and notes; a stash inventory; free pattern sources.'] },
    { who: 'Collector and appraiser (coins, cards, comics, records)', on: 'collections', says: ['Condition and grade drive value; record grade, grading company and certificate number, and value from sold prices, not asking prices.', 'Insure valuable collections separately; homeowners policies cap collectibles.'],
      changed: ['Collections use commons CollectibleItems with grade, valuations from sold comps or price guides, and a total that feeds net worth and insurance.'] },
    { who: 'Professional photographer and photo archivist', on: 'photography', says: ['Track gear with serials for insurance; plan shoots with golden hour and weather; back up with 3-2-1.'], changed: ['Photography: gear, shoot plans with sun and weather, photo locations and a backup check.'] },
    { who: 'Writer, musician and visual artist (creative practice coaches)', on: 'creative', says: ['Creative work grows with a practice log and finished pieces; submissions and gigs need tracking like job applications.', 'Register copyright for work you sell; it\'s cheap and protects you.'],
      changed: ['Creative: works in progress, a practice log, submissions and gigs with status, and copyright registration links.'] },
    { who: 'Expert developers (Seymour team)', on: 'hobbies', says: ['Commons covers Collections, CollectibleItems, Acquisitions, ItemValuations, Listings and ItemSales; Works for creative pieces; MediaFiles for photos. New: CraftProjects, SupplyStash, PracticeSessions, Submissions.', 'Card and coin lookups (Scryfall, Pokémon TCG, Numista) are optional and called only when the person searches.'] },
  ],
  modules: [
    // ---------------------------------------------------------------------------------- Crafts
    { id: 'crafts', name: 'Crafts and DIY', icon: 'scissors', pitch: 'Knitting, sewing, woodworking, 3D printing and any project you make: patterns, materials from your stash, progress and notes.',
      tabs: [
        { id: 'projects', name: 'Projects', table: 'CraftProjects', from: 'new', view: 'board:Status', about: 'Each project with craft, pattern, materials, progress and photos.',
          cols: [['Name', 'text', 'Project', '', 'req list'], ['Craft', 'pick:Knitting|Crochet|Sewing|Quilting|Woodworking|3D printing|Painting|Jewelry|Paper|Electronics|Other', 'Craft', '', 'list'], ['Status', 'pick:Idea|Ready|In progress|Finished|Frogged', 'Status', '', 'req list'], ['PatternURL', 'url', 'Pattern', '', 'list'], ['ForPersonID', 'ref:People', 'For', 'A gift? It shows in Gifts.', 'list'], ['PhotoURL', 'file', 'Photo', '', '']],
          rows: [['Biscuit\'s winter sweater', 'Knitting', 'In progress', 'ravelry.com/patterns/… (example)', '', ''], ['Wall shelf for board games', 'Woodworking', 'Idea', '', '', '']] },
        { id: 'stash', name: 'Stash', table: 'SupplyStash', from: 'new', view: 'cards', about: 'Yarn, fabric, wood, filament and other supplies with amount, color and where it\'s stored.',
          cols: [['Name', 'text', 'Supply', '', 'req list'], ['Kind', 'pick:Yarn|Fabric|Wood|Filament|Paint|Beads|Hardware|Other', 'Kind', '', 'list'], ['Quantity', 'num', 'Amount', '', 'list'], ['Unit', 'text', 'Unit', 'Skeins, yards, board feet…', 'list'], ['Color', 'text', 'Color', '', 'list'], ['StorageLocation', 'text', 'Stored', '', 'adv']],
          rows: [['Worsted wool, navy', 'Yarn', '3', 'skeins', 'Navy', 'Bin 2'], ['Pine 1x8', 'Wood', '6', 'feet', '', 'Closet']] },
      ],
      tools: [
        { id: 'free-patterns', name: 'Free patterns', status: 'works', about: 'Free patterns and plans that use what\'s in your stash (Ravelry free patterns, library makerspace classes).', uses: ['stash', 'ravelry'] },
        { id: 'cost', name: 'What it cost to make', status: 'works', about: 'Materials used from the stash and purchases, for gifts or pricing to sell.', uses: ['projects', 'stash', 'business.inventory'] },
      ],
      see: ['library_card', 'extension_4h', 'craft_yarn_council'],
      data: ['ravelry', 'thingiverse'],
      links: [{ to: 'social.gifts', how: 'Handmade gifts.' }, { to: 'business.inventory', how: 'Sell what you make.' }, { to: 'finances.shopping', how: 'Supplies on sale.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Collections
    { id: 'collections', name: 'Collections', icon: 'gem', pitch: 'Cards, coins, stamps, comics, records, toys and more: what you have and want, grade and value from real sales, and what to sell.',
      tabs: [
        { id: 'items', name: 'Items', table: 'CollectibleItems', from: 'commons', view: 'cards', about: 'Each item with year, edition, condition or grade, where it\'s stored and status (keeping, wanted, for sale).',
          cols: [['Name', 'text', 'Item', '', 'req list auto=scryfall,tcgdex,numista,discogs'], ['CollectionID', 'ref:Collections', 'Collection', '', 'list'], ['Year', 'int', 'Year', '', 'list'], ['Condition', 'pick:New|Like New|Very Good|Good|Fair|Poor|For Parts', 'Condition', '', 'list'], ['Grade', 'text', 'Grade', 'PSA 9, MS-65…', 'list'], ['GradingCompany', 'text', 'Graded by', '', 'adv'], ['Status', 'pick:Keeping|Wanted|For Sale|Listed|Sold|Gifted|Lost', 'Status', '', 'list'], ['PhotoURL', 'file', 'Photo', '', '']],
          rows: [['1999 Pokémon Base Set Charizard (example)', 'Pokémon cards', '1999', 'Good', '', '', 'Keeping', ''], ['Wingspan (first printing)', 'Board games', '2019', 'Like New', '', '', 'Keeping', '']] },
        { id: 'values', name: 'Values', table: 'ItemValuations', from: 'commons', view: 'timeline', about: 'Value over time from sold comps, price guides or appraisals; totals feed net worth and insurance.',
          cols: [['CollectibleItemID', 'ref:CollectibleItems', 'Item', '', 'req list auto=items'], ['ValuationDate', 'date', 'Date', '', 'req list'], ['Value', 'money', 'Value', '', 'req list'], ['Source', 'pick:Sold Comps|Price Guide|Appraisal|Estimate', 'Source', '', 'list'], ['SourceURL', 'url', 'Link', '', '']],
          rows: [['1999 Pokémon Base Set Charizard (example)', '2026-11-01', '310', 'Sold Comps', '']] },
        { id: 'wanted', name: 'Want list', table: 'CollectibleItems', from: 'commons', filter: 'Wanted', about: 'What you\'re hunting for, with the most you\'d pay.',
          cols: [['Name', 'text', 'Item', '', 'req list'], ['MaxPrice', 'money', 'Pay up to', '', 'list new'], ['Notes', 'text', 'Notes', '', 'list']],
          rows: [['Agricola (revised edition)', '35', 'Check thrift stores']] },
      ],
      tools: [
        { id: 'value', name: 'What\'s my collection worth?', status: 'works', about: 'Totals by collection from the latest valuations, flags items whose value changed, and checks your insurance limit.', uses: ['values', 'finances.insurance', 'finances.investments'] },
        { id: 'sell', name: 'Sell an item', status: 'works', about: 'Moves it to Business > Products with cost basis, suggested price from sold comps and marketplace fees.', uses: ['items', 'business.inventory'] },
      ],
      see: ['ana_coins', 'library_card'],
      data: ['scryfall', 'tcgdex', 'numista', 'discogs', 'bgg', 'comicvine'],
      links: [{ to: 'finances.investments', how: 'Collection value in net worth (Assets).' }, { to: 'finances.insurance', how: 'Scheduled personal property.' }, { to: 'home.belongings', how: 'Where they\'re stored.' }, { to: 'entertainment.games', how: 'Board game collection.' }, { to: 'entertainment.music', how: 'Record collection (Discogs).' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Photography
    { id: 'photography', name: 'Photography', icon: 'camera', pitch: 'Gear, shoot plans with golden hour and weather, favorite locations, and a check that your photos are backed up.',
      tabs: [
        { id: 'gear', name: 'Gear', table: 'Belongings', from: 'commons', filter: 'Camera gear', view: 'cards', about: 'Cameras, lenses and accessories with serial (last four) and value, for insurance.',
          cols: [['Name', 'text', 'Item', '', 'req list'], ['BrandID', 'ref:Brands', 'Brand', '', 'list'], ['PurchasePrice', 'money', 'Paid', '', 'list'], ['SerialLastFour', 'last4', 'Serial (last 4)', '', 'list new']],
          rows: [['Pixel 7 (main camera)', 'Google', '599', ''], ['Clip-on macro lens', 'Moment', '40', '']] },
        { id: 'shoots', name: 'Shoots', table: 'CalendarEvents', from: 'commons', filter: 'Photo shoots', about: 'Planned shoots with golden hour, blue hour, weather and moon phase for the place and date.',
          cols: [['Title', 'text', 'Shoot', '', 'req list'], ['StartAt', 'datetime', 'When', '', 'req list'], ['LocationText', 'text', 'Where', '', 'list'], ['GoldenHour', 'calc', 'Golden hour', 'Calculated on the device.', 'list'], ['Forecast', 'calc', 'Forecast', '', 'list']],
          rows: [['Fall color at Highbanks', '2026-10-24 17:30', 'Highbanks Metro Park', '5:52 to 6:31 PM', 'Partly cloudy']] },
        { id: 'spots', name: 'Spots', table: 'SavedPlaces', from: 'commons', filter: 'Photo spots', about: 'Locations you like or want to shoot, with best season and time.',
          cols: [['Name', 'text', 'Spot', '', 'req list'], ['PlaceKey', 'place', 'Where', '', 'list'], ['BestTime', 'text', 'Best time', '', 'list new']],
          rows: [['Scioto Mile skyline', 'Columbus OH', 'Blue hour, from the Main Street Bridge']] },
      ],
      tools: [
        { id: 'plan', name: 'Plan a shoot', status: 'works', about: 'Sun and moon times, weather and cloud cover for a place and date.', uses: ['shoots', 'local.weather'] },
        { id: 'backup', name: 'Are my photos backed up?', status: 'works', about: 'Checks Technology > Backups for each device that takes photos.', uses: ['technology.systems.backups'] },
      ],
      see: ['library_card'],
      data: ['nws'],
      links: [{ to: 'personal.memories', how: 'Your best photos become memories.' }, { to: 'nature.fauna', how: 'Wildlife photos and sightings.' }, { to: 'technology.systems', how: 'Backups.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Creative
    { id: 'creative', name: 'Creative work', icon: 'pen-tool', pitch: 'Writing, music, art and anything you create: works in progress, a practice log, submissions and gigs, and protecting your work.',
      tabs: [
        { id: 'works', name: 'Works', table: 'Works', from: 'commons', filter: 'Made by you', view: 'board:CreativeStatus', about: 'Your stories, songs, paintings and projects from idea to finished.',
          cols: [['Name', 'text', 'Work', '', 'req list'], ['WorkType', 'text', 'Kind', 'Story, poem, song, painting…', 'list'], ['CreativeStatus', 'pick:Idea|Drafting|Revising|Finished|Published', 'Status', '', 'list new'], ['WordCount', 'int', 'Words', 'For writing.', 'list new'], ['FileURL', 'file', 'File', '', 'new']],
          rows: [['Short story: "The Last Help Desk Ticket"', 'Story', 'Revising', '3400', '']] },
        { id: 'practice', name: 'Practice', table: 'PracticeSessions', from: 'new', view: 'timeline', about: 'Minutes practiced or written, by skill, with notes.',
          cols: [['PracticeDate', 'date', 'Date', '', 'req list'], ['Skill', 'text', 'Skill', 'Guitar, drawing, writing…', 'req list'], ['Minutes', 'int', 'Minutes', '', 'req list'], ['Notes', 'text', 'Notes', '', 'list']],
          rows: [['2026-12-16', 'Guitar', '25', 'Barre chords, F still buzzes']] },
        { id: 'submissions', name: 'Submissions and gigs', table: 'Submissions', from: 'new', view: 'board:Status', about: 'Where you sent work or applied to perform, with status and fees (like job applications).',
          cols: [['WorkID', 'ref:Works', 'Work', '', 'req list auto=works'], ['OrganizationID', 'ref:Organizations', 'To', 'Magazine, contest, gallery, venue.', 'list'], ['SubmittedDate', 'date', 'Sent', '', 'list'], ['Fee', 'money', 'Fee', '', 'list'], ['Status', 'pick:Planned|Sent|Accepted|Declined|Withdrawn', 'Status', '', 'req list']],
          rows: [['Short story: "The Last Help Desk Ticket"', 'Columbus Writers Conference contest (example)', '2026-11-30', '0', 'Sent']] },
      ],
      tools: [
        { id: 'copyright', name: 'Protect your work', status: 'works', about: 'When and how to register copyright (US Copyright Office), Creative Commons licenses if you want to share, and what a contract should say.', uses: ['works'] },
        { id: 'streak', name: 'Practice streak', status: 'works', about: 'Minutes this week per skill; can feed a Habit.', uses: ['practice', 'personal.habits'] },
      ],
      see: ['copyright_office', 'creative_commons', 'library_card', 'nea_arts'],
      data: ['gutendex', 'imslp'],
      links: [{ to: 'personal.habits', how: 'Practice as a habit.' }, { to: 'business.inventory', how: 'Sell your art.' }, { to: 'career.profile', how: 'Published work on your résumé.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'a craft project is marked for a person and their occasion is within 30 days', then: ['Show progress on Today ("12 days to Mom\'s birthday, sweater 60 percent").'], to: ['hobbies.crafts', 'social.gifts'] },
    { when: 'a collection\'s value passes the insurance limit for collectibles', then: ['Suggest scheduling it on the policy.'], to: ['hobbies.collections', 'finances.insurance'] },
    { when: 'a wanted item appears in a watched price feed under the max price', then: ['Put it on Today with the link.'], to: ['hobbies.collections'] },
    { when: 'a submission has had no answer past its response time', then: ['Suggest a polite query or sending elsewhere.'], to: ['hobbies.creative'] },
  ],
});
