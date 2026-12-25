// What people type about government, rules and offices, in their own words, and the plain first answer. Not a module.
// Danger comes first. The rest are answers that hold in nearly every town, so a word match never sends someone to the wrong office.
const U = (label, url) => ({ label, url });
const GOV = U('Find your local government', 'https://www.usa.gov/local-governments');
const V = (label, value, note) => ({ label, value, ...(note ? { note } : {}) });

const DANGER = [
  [/overdos|not breathing|heart attack|\bstroke\b|chest pain|unconscious|won.?t wake|chok(ing|ed)\b(?! hazard)/, { headline: 'Call 911 now', warn: 'Stay with them, and do what the 911 person says.', lines: [V('Drugs or pills involved?', 'Give naloxone (Narcan) if you have it', 'It does no harm if it was not opioids. Say what they took'), V('Took something, but awake and fine?', 'Poison Control, 1-800-222-1222', 'Free, day and night')], links: [U('Poison Control', 'https://www.poison.org')] }],
  [/domestic (violence|abuse)|(hit|hits|hitting|beat|beats|beating|hurting|hurts|chok\w*|threaten\w*) (me|(my|a|the|their|his|her) (kids?|child|children|son|daughter|baby|mom|mother|dad|father|grand\w+|wife|husband|sister|brother))\b(?!.{0,12}\b(car|fence|mail ?box)\b)|(husband|wife|boyfriend|girlfriend|partner|\bex)\b.{0,20}(hit|hurt|threat|beat|chok|follow|stalk)|afraid of my (husband|wife|boyfriend|girlfriend|partner|ex)/, { headline: 'In danger now? Call 911', warn: 'Someone may check this phone. Use a safer one if you can.', lines: [V('Not safe to stay, or not sure', '1-800-799-7233, day and night', 'National Domestic Violence Hotline. Free and private. You can also text START to 88788'), V('A child is being hurt', '1-800-422-4453', 'Childhelp, day and night'), V('A court order can help', 'See which paper fits, and who helps for free')], links: [U('Which paper fits, and who helps', '#t-H02--safe'), U('The hotline', 'https://www.thehotline.org')] }],
  [/\bgas\b.{0,20}\b(smell|leak|odor|hiss)|smell\w*.{0,12}\bgas\b|carbon monoxide|\bco (alarm|detector)/, { headline: 'Leave now. Then call 911 from outside', warn: 'Do not touch a switch, light anything or use your phone until you are out.', lines: [V('After 911', 'The gas company\'s emergency line', 'It is on the bill, and someone answers all night'), V('Go back in', 'Only when they say it is safe')] }],
  [/suicid|kill (myself|himself|herself|themsel)|want(s|ed)? to die|end my life|hurt(ing)? myself/, { headline: 'Call or text 988 now', warn: 'In danger right now? Call 911.', lines: [V('988', 'Free, private, day and night', 'A trained person answers. You can call about someone else too')], links: [U('988 Suicide and Crisis Lifeline', 'https://988lifeline.org')] }],
  [/break(ing)? in(to)?\b|intruder|gun ?shots?|shots fired|shooting|stabb|house (is )?on fire|on fire\b|not breathing|overdos|heart attack|being (attacked|followed)|(hit|hits|hitting|beat|beats|beating|hurting|threaten\w*) (me|her|him|us|them|((my|a|the|their|his|her) )?(kids?|child|children|son|daughter|wife|husband|mom|mother|dad|father|baby|sister|brother|grand\w+))\b(?!.{0,12}\b(car|fence|mail ?box)\b)/, { headline: 'Call 911', warn: 'If it is happening now, get somewhere safe first. In many places you can text 911 if you can\'t talk.', lines: [V('Already over, and they are gone?', 'The police number that is not 911', 'Ask for a report number. Your insurance will want it')] }],
];
const WHO = [
  [/bull(y|ied|ying|ies)|harass\w*.{0,20}school|school.{0,20}harass/, { headline: 'The school first, in writing', warn: 'A threat, a weapon or someone hurt? Call 911.', lines: [V('Who', 'The principal, and the teacher', 'Give dates, names and what was said. Keep screenshots'), V('No answer in a few days?', 'The school district office, in writing. Ask for its bullying policy'), V('About race, sex, disability or where they are from?', 'The U.S. Education Department\'s civil rights office also takes complaints'), V('Your child talks about hurting themselves?', 'Call or text 988 now')], links: [U('StopBullying.gov', 'https://www.stopbullying.gov/resources/get-help-now'), U('Office for Civil Rights', 'https://www.ed.gov/about/ed-offices/ocr')] }],
  [/child abuse|elder abuse|\babus(e|ed|ing|ive)\b|neglect(ed|ing)?\b|unsafe at home|domestic violence/, { headline: 'In danger now: 911. If not, a free line, day and night', lines: [V('About a child', '1-800-422-4453', 'Childhelp'), V('About a partner', '1-800-799-7233', 'National Domestic Violence Hotline'), V('About an older person', 'Eldercare Locator finds the local office')], links: [U('Eldercare Locator', 'https://eldercare.acl.gov'), U('Which paper fits, and who helps', '#t-H02--safe')] }],
  [/(no|without|broken) (heat|hot water|furnace)|(heat|furnace) (is |.?s )?(out|off|broken|not work)|landlord.{0,24}(won.?t|not|never|refus|ignor).{0,14}(fix|repair|heat|do)/, { headline: 'Renting? The landlord first, in writing, today', lines: [V('No answer, or it is freezing?', 'The city housing or code office, or the health department'), V('You own it?', 'A furnace or plumbing company. Can\'t pay? Call 211'), V('Too cold to stay?', '211 knows the warm places near you')], links: [U('Renter rights and the letter', '#t-E05--tenant'), U('211', 'https://www.211.org')] }],
  [/\b(hit|crashed into|backed into|dented|scratched|keyed|smashed)\b.{0,18}\b(car|truck|van|fence|mail ?box|house)\b|car (accident|crash)|fender bender/, { headline: 'The police, then your insurance company', lines: [V('Anyone hurt, or the road is blocked?', '911'), V('Nobody hurt', 'The police number that is not 911. Ask for a report number'), V('Before they leave', 'Photos, their plate, name, phone and insurer')], links: [U('Car accident helper', '#t-D06--crash')] }],
  [/sewer|sewage|(drain|toilet)s?.{0,16}back(ing|ed|s)? ?up/, { headline: 'The city sewer or public works office, before a plumber', warn: 'Stop running water, and keep people and pets away from it.', lines: [V('Why them first', 'If the block is in the street, they clear it'), V('Only your line?', 'A plumber. In a rental, call the landlord'), V('Things ruined?', 'Take photos, then call your insurance company')] }],
  [/water bill/, { headline: 'The water company or department on the bill', lines: [V('Look first', 'A running toilet is the usual cause'), V('Ask for', 'A second reading of the meter, and a payment plan'), V('They won\'t help?', 'City water: your council member. A private company: the state utility office')] }],
  [/broke(n)? in(to)?\b|\bstole|stolen|\btheft|robbed|burglar|vandal|graffiti|hit and run|porch pirate|\bcrime\b|\bpolice\b/, { headline: 'The police, on the number that is not 911', lines: [V('Happening now, or someone is hurt?', '911'), V('Ask for', 'A report number', 'Your insurance will want it')] }],
  [/^(we have |i have |there.?s |there is )?no water|water( is|.?s)? (out|off)\b/, { headline: 'Your water company or department', lines: [V('Where the number is', 'On the water bill', 'Ask if a main broke, and when it will be back'), V('Shut off for a bill?', 'Ask for a payment plan the same day. 211 knows who can help')] }],
  [/side ?walk|\bcurb/, { headline: 'City hall: the street or public works office', lines: [V('Good to know', 'In many towns the owner beside the walk must fix it', 'Ask who pays before you hire anyone')] }],
  [/(restaurant|food|ate|diner|cafe).{0,25}(sick|poison|dirty|roach|mice|rat)|food poison|(sick|dirty).{0,20}(restaurant|food)/, { headline: 'Your county or city health department', lines: [V('Tell them', 'The place, what you ate and the time you got sick'), V('Very sick, or it lasts days?', 'Call a doctor first')] }],
  [/bed ?bug|roach|\bmice\b|\brats?\b|rodent/, { headline: 'In a rental, tell the landlord in writing first', lines: [V('They do nothing?', 'The city housing or code office, or the health department'), V('You own it?', 'A pest company. The health department has free advice')], links: [U('Renter rights and the letter', '#t-E05--tenant')] }],
  [/(speeding|traffic|parking|red light) ticket|\bgot a ticket|fight .{0,12}ticket|pay .{0,12}ticket/, { headline: 'The court or office named on the ticket', lines: [V('Look for', 'The answer-by date on it', 'Missing it can cost more, and can put your license at risk')], links: [U('My choices for a ticket', '#m-H02--tickets')] }],
  [/school ?bus|bus (stop|driver).{0,20}(school|kid|child)|(kid|child).{0,20}\bbus\b/, { headline: 'The school district\'s bus office', lines: [V('Not the school?', 'The school office can connect you', 'They know if a bus is late today')] }],
  [/(internet|wi-?fi|cable|phone|cell) .{0,14}(down|out|slow|not work|isn'?t work)|no (internet|wi-?fi|signal|service)|^(the )?(internet|wi-?fi|cable)$/, { headline: 'The company on your bill', lines: [V('They won\'t fix it or won\'t credit you?', 'Complain to the FCC', 'The company has to answer')], links: [U('FCC complaints', 'https://consumercomplaints.fcc.gov')] }],
  [/change .{0,14}\bname\b|name change|legal name/, { headline: 'A court in your county', lines: [V('Which one', 'Often the probate or family court. Ask the clerk of courts'), V('Name changed by marriage or divorce?', 'The certificate or court paper is usually enough'), V('Then tell', 'Social Security first, then the license office')] }],
  [/property tax.{0,25}(high|wrong|unfair|appeal|went up|too)|(appeal|fight|lower).{0,20}(property tax|assessment|home value)/, { headline: 'Your county assessor or auditor', lines: [V('Ask', 'How to challenge the value, and the last day to file this year'), V('Also ask', 'If a homestead, senior or disability break fits you')] }],
  [/^(my |the |about )?tax(es)?$|who .{0,12}\btaxes\b/, { headline: 'It depends on which tax', lines: [V('Federal income tax', 'The IRS', 'irs.gov'), V('State income tax', 'Your state\'s tax department'), V('Property tax', 'Your county'), V('City income tax', 'City hall, or the company the city uses')], links: [U('State tax offices', 'https://www.usa.gov/state-taxes'), U('IRS', 'https://www.irs.gov')] }],
  [/^(the )?social security( office)?$/, { headline: 'Social Security Administration', lines: [V('You can do most of it at', 'ssa.gov'), V('Lost card, a check, or a wrong year?', 'Type that, and get the exact steps')], links: [U('Social Security', 'https://www.ssa.gov')] }],
  [/(boss|employer|job|work|company).{0,24}(didn.?t|did not|won.?t|not|never|hasn.?t|owes?).{0,8}(pay|paid|me|paycheck)|unpaid (wages|overtime)|missing paycheck/, { headline: 'The Labor Department, for missing pay', lines: [V('First', 'Ask the boss in writing. Keep a copy'), V('Have ready', 'Your hours, pay stubs and texts'), V('Free either way', 'Your state labor office may be faster')], links: [U('Worker rights: the last day to file', '#t-E05--worker'), U('Federal Wage and Hour Division', 'https://www.dol.gov/agencies/whd/contact/complaints')] }],
  [/(can.?t|cannot|cant|help|trouble).{0,14}pay.{0,14}rent|homeless|need food|hungry|food (bank|pantry)|nowhere to (stay|sleep|live)/, { headline: 'Call 211', lines: [V('What it is', 'A free line that knows the help near you', 'Food, rent, shelter and bills. Many languages, any hour in most places')], links: [U('211', 'https://www.211.org'), U('What could we get?', '#t-E06--screener')] }],
  [/flood/, { headline: 'Water in the street: city hall. Danger: 911', lines: [V('Never drive through it', 'Turn around'), V('Water in your home', 'Your insurance company', 'Take photos before you clean up'), V('A drain that always backs up', 'The city street or sewer office')] }],
  [/snow ?plow|plow(ed|ing)?\b|icy road|street sign|sign (is )?(down|missing)|traffic light|stop ?light/, { headline: 'City hall: the street or public works office', lines: [V('A dark traffic light or a missing stop sign', 'Call the police, on the number that is not 911', 'It can\'t wait for morning'), V('A state highway', 'The state transportation department')] }],
  [/(raccoon|bat|coyote|bear|snake|skunk|squirrel|wild animal|wildlife)\b/, { headline: 'Alive and in your home: a licensed wildlife remover', lines: [V('A bat where someone slept', 'Call the health department today. Do not let the bat go', 'They decide if it needs a rabies test'), V('Hurt, sick or acting odd', 'The state wildlife agency or the police'), V('Dead on the road', 'The city street office')] }],
  [/restraining order|protective order|protection order|order of protection/, { headline: 'The clerk of courts in your county', warn: 'In danger now? Call 911.', links: [U('Protective order: the steps', '#t-H02--order')] }],
  [/\bprobate\b|someone died|(mom|dad|husband|wife|father|mother) (has )?died|\bestate\b/, { headline: 'The probate court in the county where they lived', lines: [V('Not every estate goes through it', 'Ask the clerk about the short way for small ones')], links: [U('When someone dies: what to do first', '#t-H03--after-death')] }],
  [/(missing|lost|late|stolen) (mail|package)|\bmail(man|box)?\b.{0,20}(late|lost|missing|not com)/, { headline: 'The Postal Service, or the company that carried it', links: [U('Find missing mail', 'https://www.usps.com/help/missing-mail.htm')] }],
  [/polling place|where (do|can) i vote|\bvoting\b/, { headline: 'Your county elections office', links: [U('Where and when to vote', '#m-E02')] }],
];
const SEAT = U('Who speaks for this address', '#t-E01--find');
const NOTE = 'This shows who has the power. It takes no side.';
const law = (what, state, nation, more) => ({ headline: 'State lawmakers and Congress', lines: [V('The issue', what), V('Your state', state), V('The nation', nation), ...(more ? [more] : []), V('For now', '', NOTE)], links: [SEAT, U('Every side at its best', '#t-E03--both-sides')] });
const DECIDE = [
  [/rent (control|cap|limit|increase|hike)|rent.{0,10}(too high|going up|went up)/, { headline: 'State lawmakers first, then city council', lines: [V('The state', 'Its law says if a city may limit rent at all'), V('The city', 'If the state allows it, council votes on it'), V('Your own rent', 'The lease and the landlord'), V('For now', '', NOTE)], links: [SEAT, U('Renter rights', '#t-E05--tenant')] }],
  [/\bvot(e|es|er|ers|ing)\b|\belections?\b|ballot|gerrymander|redistrict|district lines/, law('Voting rules', 'The legislature sets most of them. The county office runs the election', 'Congress sets some rules for the whole country', V('Courts', 'Decide if a rule fits the state or U.S. constitution'))],
  [/\btrans(gender)?\b|\bgay\b|lgbt|same.sex|civil rights|discriminat|racis[mt]/, law('Civil rights', 'The legislature writes the state\'s own rules. Some cities add theirs', 'Congress writes the main laws, and federal agencies carry them out', V('Courts', 'Decide if a law fits the state or U.S. constitution'))],
  [/minimum wage/, law('Minimum wage', 'The legislature or a ballot vote may set it higher than the nation\'s', 'Congress sets the lowest it can be')],
  [/abortion|pro.?(life|choice)|reproductive/, law('Abortion', 'The legislature writes the state\'s law. In some states voters decide by ballot', 'Congress could pass a national rule', V('Courts', 'Decide if a law fits the state or U.S. constitution'))],
  [/\bguns?\b|firearm|second amendment|assault weapon|concealed carry/, law('Gun laws', 'The legislature decides who may carry and where, and often limits what a city may do', 'Congress sets the rules for the whole country', V('Courts', 'Decide if a law fits the Second Amendment'))],
  [/marijuana|cannabis|\bweed\b/, law('Cannabis', 'The legislature or a ballot vote decides if it is allowed in the state', 'Congress and federal agencies keep their own, separate rules')],
  [/immigra|border|deport|asylum/, { headline: 'Congress and the President\'s agencies', lines: [V('Who writes the law', 'Congress'), V('Who carries it out', 'Homeland Security, and the courts that hear cases'), V('One person\'s case', 'Your U.S. representative\'s office can ask about a delay'), V('For now', '', NOTE)], links: [SEAT] }],
  [/student (loan|debt)/, { headline: 'Congress and the U.S. Department of Education', lines: [V('That is for federal loans', 'A private loan follows its own contract'), V('Your own loan', 'Call the company that sends the bill')], links: [U('Federal student aid', 'https://studentaid.gov'), SEAT] }],
  [/gas(oline)? prices?|price of gas|inflation|grocery prices?|price of (food|eggs|groceries)|cost of living/, { headline: 'No one office sets that price', lines: [V('Sellers set it', 'From supply, demand and what they paid'), V('Gas tax', 'Set by Congress and by your state'), V('Interest rates', 'Set by the Federal Reserve, not by Congress')], links: [SEAT] }],
  [/\bpolice\b|sheriff|\bcops?\b/, { headline: 'City council and the mayor or city manager', lines: [V('City police', 'The council sets the money. The mayor or manager usually picks the chief'), V('Sheriff', 'In most states, voters in the county elect one'), V('A complaint about one officer', 'The department takes it. Some cities have a review board')], links: [SEAT, U('After a police stop', '#t-E05--police')] }],
  [/\b(my|the)? ?internet|\bcable\b|cell (phone )?(service|tower)/, { headline: 'Mostly the company, not an office', lines: [V('A complaint they ignore', 'The FCC'), V('Cable lines in your street', 'City council often signs the deal')], links: [U('FCC complaints', 'https://consumercomplaints.fcc.gov')] }],
  [/^(the )?parks?$|dog park|playground/, { headline: 'It depends who owns the park', lines: [V('Town park or playground', 'City parks office, then city council'), V('County or metro park', 'The park district board'), V('State park', 'The state parks department'), V('National park', 'The National Park Service')], links: [GOV] }],
  [/\bbus (route|stop|line|fare|schedule)|transit|subway|\btrain\b/, { headline: 'The transit agency\'s board', lines: [V('A school bus instead?', 'The school board and its bus office'), V('Who picks the board', 'Usually the city or county')], links: [GOV] }],
  [/^(my |the )?tax(es)?$|taxes (are )?too/, { headline: 'It depends on which tax', lines: [V('Federal income tax', 'Congress sets it. The IRS collects it'), V('State income and sales tax', 'State lawmakers'), V('Property tax', 'Voters, schools, city and county set the rates. The county sets the value'), V('City income tax', 'City council, often with a vote')], links: [SEAT] }],
  [/school (lunch|meal|food|uniform|book|library|year|calendar|day|closing|budget|money)|\b(teachers?|principal|homework)\b/, { headline: 'The school board', lines: [V('Start with', 'The principal', 'Most things get settled there'), V('Then', 'The superintendent, then speak at a board meeting')], links: [U('Speak at a meeting', '#t-E04--speak'), SEAT] }],
  [/health ?care|health insurance|medicaid|medicare/, law('Health coverage', 'Runs Medicaid and watches insurance companies', 'Congress writes the rules for Medicare, Medicaid and the Marketplace')],
  [/death penalty|\bprisons?\b|criminal justice/, law('Crime and punishment', 'Most crimes and prisons are state matters', 'Congress sets the law for federal crimes only')],
  [/climate|pollution|clean (air|water)/, law('Clean air, water and climate', 'The state environmental agency gives most permits', 'Congress writes the main laws. The EPA carries them out')],
  [/social security|\bssi\b/, { headline: 'Congress sets the rules', lines: [V('Who runs it', 'The Social Security Administration'), V('Your own check', 'Call Social Security first. Your U.S. representative\'s office can ask about a delay')], links: [SEAT, U('Social Security', 'https://www.ssa.gov')] }],
];
const first = (l, q) => l.find(([re]) => re.test(q))?.[1] ?? null;
const tidy = (q) => String(q ?? '').toLowerCase().replace(/[’]/g, "'").replace(/[!?.,]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Someone may be thinking of suicide: any tool that takes typed words can ask this first. */
export const crisis = (q) => (DANGER[1][0].test(tidy(q)) ? DANGER[1][1] : null);
/** Who handles it, for the things people type most. null = look in the list of offices. */
export const whoSays = (q) => first([...DANGER, ...WHO], tidy(q));
/** Who has the power to change it. */
export const whoDecides = (q) => first([...DANGER, ...DECIDE], tidy(q));

/** "Can I" questions: the topic a rule is filed under, and which rules in it answer. `none` = we know what is asked, and no rule on file answers it. */
const T = (topic, name) => ({ topic, name });
const CAN = [
  [/\b(kill|murder|punch|beat up|stab|shoot|poison|hurt)\b.{0,18}\b(neighbou?rs?|boss|wife|husband|someone|somebody|him|her|them|ex|person|people|kids?|brother|sister|landlord|(dog|cat)s?)\b/, { none: 'crime' }],
  [/(leave|leaving|left).{0,24}\b(kids?|child|children|baby|son|daughter|dogs?|cats?|pets?)\b.{0,20}\b(car|truck|van)\b/, { none: 'hotcar' }],
  [/(leave|leaving|left|stay|staying).{0,30}\b(home|house) alone\b|\b(home|alone).{0,14}\b(kid|child|son|daughter)|babysit/, { none: 'alone' }],
  [/leash|\bdogs?\b.{0,16}\b(loose|run free|roam|off)/, { none: 'leash' }],
  [/(record|film|video).{0,20}(police|cop|officer)/, { none: 'police' }],
  [/record|\btape\b/, T(['Recording calls'])],
  [/\b(turn|go|right|left)\b.{0,16}\bred\b|\bred light\b/, T(['Driving'], /red/i)],
  [/(phone|text|facetime|call).{0,30}(driv|wheel|\bcar\b)|(driv|wheel).{0,30}(phone|text|facetime|call)|^text(ing)?$|hold my phone/, T(['Phones while driving'])],
  [/(drink|drunk|beer|wine|alcohol|buzz).{0,20}driv|driv.{0,30}(drink|drunk|beer|wine|alcohol)|alcohol limit|\bdui\b|\bbac\b/, { ...T(['Driving'], /^driving$/i), warn: 'If you have been drinking, get a ride. You can be arrested under the limit too, if it shows in your driving.' }],
  [/(kid|child|son|daughter|baby|booster|toddler).{0,30}(front seat|booster|car ?seat|back seat)|car ?seat|booster/, T(['Car seats'])],
  [/(teen|kid|son|daughter|1[4-7]).{0,20}\bdriv|driv.{0,14}\b(at )?1[4-7]\b|learner|(first|driving|driver'?s?) permit/, T(['Teen drivers'])],
  [/driv.{0,20}(without|no) (car )?insurance|car insurance|uninsured/, T(['Car insurance minimums'])],
  [/expired (tags|plates|registration)|registration|licen[sc]e plate|renew my plates/, T(['Vehicle registration'])],
  [/emission|e-?check|(car|vehicle|safety) inspection/, T(['Vehicle inspection'])],
  [/sleep in (my|a|the) (car|van|truck)|tint|barefoot|seat ?belt|u-?turn|headphone.{0,12}driv|\bpass(ing)?\b.{0,20}(school )?bus|pick up a hitch|motorcycle|helmet|speed(ing)?\b|speed limit/, { none: 'driving' }],
  [/\b(rv|boat|trailer|camper|motorhome)\b/, { none: 'yard' }],
  [/\bfence|fencing|privacy wall/, T(['Fences and sheds'], /fence/i)],
  [/\bshed\b|storage building/, T(['Fences and sheds'], /shed/i)],
  [/\b(goat|duck|pig|horse|cow|sheep|bee|bees|beehive|turkey|rabbit|rooster|livestock)s?\b/, { none: 'animal' }],
  [/chicken|\bhens?\b|\bcoop\b/, T(['Farm animals and bees'])],
  [/firework|sparkler|firecracker|bottle rocket/, T(['Fireworks'])],
  [/bonfire|fire ?pit|camp ?fire/, { ...T(['Burning']), say: /[^.]*fire pit[^.]*\./i }],
  [/\bburn|\bleaves\b/, T(['Burning'])],
  [/(rent out|rent|list).{0,24}(room|night|airbnb|vrbo|short)|airbnb|vrbo|short.?term rental/, T(['Short-term rentals'])],
  [/drone/, T(['Drones'])],
  [/\bweed\b|marijuana|cannabis|\bpot\b(?! ?hole)|edible|\bjoint\b/, { topic: ['Cannabis'], not: /\bgrow|sell|work|drug test|\bplant/ }],
  [/\b(beer|wine|alcohol|liquor|drink|booze)\b/, { topic: ['Alcohol'], only: /buy|sell|age|old|\b(1[5-9]|2[01])\b|teen|under ?age|minor/, none: 'public' }],
  [/\bsmok(e|ing)|\bvap(e|ing)|cigarette/, { none: 'public' }],
  [/knife|knives|blade/, T(['Knives'])],
  [/\bguns?\b|firearm|pistol|rifle|pepper spray|taser/, { none: 'weapon' }],
  [/scooter|e-?bike|\bbike|skateboard/, T(['Bikes and scooters'])],
  [/rain ?(water|barrel)|collect rain/, T(['Rainwater'])],
  [/snow|shovel/, T(['Snow removal'])],
  [/trash|garbage|recycl/, T(['Trash and recycling'])],
  [/\bpark(ing)?\b.{0,30}(street|overnight|road|curb)|street parking|overnight parking/, T(['Parking'])],
  [/(loud|noise|noisy|quiet|music|party|leaf blower|\bmow|drum|construction).{0,30}|make noise/, T(['Noise'])],
  [/(paint).{0,20}(door|house|shutter|trim|outside|siding)/, T(['Paint and exterior'])],
  [/\bramp\b|wheelchair/, T(['Building'], /ramp/i)],
  [/(bring|carry|take|fly with|travel with).{0,24}(medicine|medication|meds|pills|prescription|insulin)/, T(['Bringing medicines'])],
  [/deck|patio|porch|garage|addition|\bpool\b|\broof|carport|gazebo|driveway|hot tub|basement|bathroom|water heater|furnace|rewire|electrical|plumbing|remodel|(cut|take|chop).{0,12}\btree|\bbuild\b/, { none: 'permit' }],
  [/(break|end|get out of|leave).{0,16}\b(lease|contract)|sublet|sublease|withhold .{0,8}rent|landlord|evict|\brent\b/, { none: 'lease' }],
  [/fired|\bboss\b|\bwork(ing|place)?\b|\bjob\b|overtime|\bquit\b|unpaid|lunch break/, { none: 'work' }],
  [/\bvote\b|voting|ballot/, { none: 'vote' }],
  [/\bfish|\bhunt|trap/, { none: 'wildlife' }],
  [/sell .{0,16}(food|cookies|cakes|bread|jam|baked)|bake sale|food truck|lemonade/, { none: 'food' }],
  [/garage sale|yard sale|run a business|home business|sell .{0,16}(house|yard|street)/, { none: 'business' }],
  [/\bdogs?\b|\bcats?\b|\bpets?\b/, { none: 'pet' }],
];
const ASK = {
  police: ['You may usually film police in public, if you stay out of the way', 'Your state\'s rules on stops', U('What is happening? Police stops', '#t-E05--situation')],
  driving: ['Not on file here. Your state\'s driving rules decide', 'Your state\'s driver handbook, or the office that gives licenses', U('Your state\'s motor vehicle office', 'https://www.usa.gov/state-motor-vehicle-services')],
  crime: ['No. Hurting a person or an animal is a crime', 'Angry or scared? Call or text 988 to talk, any hour. In danger? Call 911', null],
  hotcar: ['No. A parked car gets deadly hot in minutes', 'See one alone in a car? Call 911', null],
  alone: ['Not on file here. Few states name an exact age', 'Your state\'s child services office. They can say what they look at', U('State child services offices', 'https://www.childwelfare.gov')],
  leash: ['No leash rule on file here. Keep the leash on until you ask', 'City hall or animal control. In an association, read its rules too', null],
  pet: ['No rule on file for that. Some towns limit how many, or want a license', 'City hall or the county dog warden. Renting? Read the lease too', null],
  animal: ['No rule on file for that animal. Ask before you bring one home', 'City hall. Ask for the animal rules and the zoning office', null], public: ['No rule on file for that. It often depends on the place', 'City hall, or the police on the number that is not 911', null],
  yard: ['No rule on file for that. Many towns limit where one may sit', 'City hall, zoning or code office. In an association, ask the board too', null],
  weapon: ['Not on file here. State law decides', 'Your state attorney general\'s page on weapon laws, before you carry or travel', U('State attorneys general', 'https://www.usa.gov/state-attorney-general')],
  permit: ['It may need a permit. Ask before you start', 'The building office at city hall, before you start', U('Do I need a permit?', '#t-E07--permit')],
  lease: ['Read the lease first. It usually says', 'The landlord, in writing, then free legal aid', U('Renter and landlord rights', '#t-E05--tenant')],
  work: ['Work rules answer that, not city rules', 'The Labor Department, or your union if you have one', U('Worker rights', '#t-E05--worker')],
  vote: ['Voting rules answer that one', 'Your county elections office', U('Voting: dates, ID and places', '#m-E02')],
  wildlife: ['Usually with a license, in season', 'Your state\'s wildlife agency. Most need a license', U('Hunting and fishing licenses by state', 'https://www.fws.gov/story/purchase-hunting-license')],
  food: [null, 'The county health department, about selling food made at home', null], business: [null, 'City hall. Ask about a sale or home business permit', null],
};
/** Which filed rules answer a "Can I" question. { hit: rules, ask: who to ask } or null when the words are not known. */
export function canSays(q, rules) {
  const t = tidy(q); const c = CAN.find(([re]) => re.test(t))?.[1]; if (!c) return null; const ask = ASK[c.none] ?? null;
  if (!c.topic || (c.only && !c.only.test(t)) || (c.not && c.not.test(t))) return { hit: [], ask, topic: c.topic?.[0] ?? null };
  return { say: c.say, warn: c.warn, hit: rules.filter((r) => c.topic.includes(r.Topic) && (!c.name || c.name.test(r.Name))), ask: ask ?? (/driv|vehicle|car/i.test(c.topic[0]) ? ASK.driving : null), topic: c.topic[0] };
}
