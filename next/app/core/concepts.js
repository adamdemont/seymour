// Everyday ideas, about 760 of them: words that mean the same thing to a person looking for help, and the places that fit best.
// One line each: words and short phrases, then >, then places, best first (CODE/tool, CODE:tab, CODE for a whole module, x- for a screen).
// find.js uses them both ways: a search for "apartment" also reads tools that say "rental", and an idea lifts its own places a little.
const LINES = `
renting a home, renter, renters, tenant, landlord, lease, rental, apartment, apt, property manager, sublet, super, rental unit > E05/tenant G01:lease G01/lease G01/repair
evict, eviction, kicked out, kick me out, kicking us out, locked me out, lockout, notice to quit, notice to vacate, pay or quit > E05/tenant E05/situation E06/housing H02/find-help
landlord won't fix, repair request, slumlord, won't fix, habitability > G01/repair E05/tenant
move out, moving out, moved out, deposit back, security deposit, get my deposit, normal wear > G04/deposit E05/tenant
rent went up, raising my rent, raise the rent, rent increase, rent hike > E05/tenant G04/afford
rent, monthly rent, late rent, behind on rent, back rent > G01/lease G01:lease E06/housing
roommate, roommates, housemate, share an apartment > G04/roommates D02/settle
rental application, apply for an apartment, application fee, rental references > G04/packet
house hunting, apartment hunting, looking for a place, place to live, find an apartment, find a house > G04:places G04/compare G04/tour
buying a house, buy a house, buy a home, first home, first time buyer, homebuyer, down payment, closing costs, preapproval, pre-approved > G04/buying G04/afford G04/rent-buy
selling the house, sell my house, sell our home, home offer, realtor, real estate agent, listing > G04/selling G04/questions
home inspection, inspector, inspection report > G04/findings
mortgage, home loan, home equity, heloc, escrow, pmi > G01/mortgage D03/refinance
refinance, refi, lower rate > D03/refinance
moving, move, movers, mover, moving truck, moving company, relocate, relocating, packing up > G04/plan x-life-moving G04/movers G04/budget
moving boxes, which box, packed box, unpack, unpacking > G04/boxes
change my address, change of address, forward mail, mail forwarding, forwarding, new address, post office > G04/tell
movers holding, movers broke, mover damage, hostage, broken in the move > G04/claim G04/movers
switch utilities, turn on electricity, start service, stop service, transfer service, utilities set up > G04/services
homeowner association, hoa, condo board, condo association, association fine, covenants > E07/notice E07:hoa E07/papers
permit, building permit, zoning, shed, fence, deck, setback, addition > E07/permit E07/can
neighbor, neighbors, next door, neighborhood > I03:street I03/street I03/welcome
noise, noisy, loud, barking, loud music, noise complaint > E07/can I03/who-to-call E05/tenant
block party, block association, neighborhood watch > I03/block I03/start
trash day, garbage day, recycling, recycle, trash pickup, bulk pickup, trash, garbage, which bin, dump > I03/where-goes I03/town
new in town, just moved here, new city, new town > I03/new-here I02/newhere
pothole, streetlight, street light, 311, report a problem, graffiti, abandoned car > E04/report I03/who-to-call
snow removal, plow, shovel, snow > I05/school I05/drive G01/season
siren, sirens, helicopter, what is that sound > I03/sirens I05/warnings
garage sale, yard sale, estate sale, flea market > I03/sales G03/sell
lost and found, found a, missing item > I03/lost
ride for someone, need a ride, give a ride, ride to the doctor > I03/rides I03/help-near E06/local
volunteer, volunteering, give time, help out > D05/fit I03/volunteer D05/shift
food bank, food pantry, hungry, groceries for free, free food, soup kitchen, out of food, no food > E06/local I03/help-near E06/screener
homeless, nowhere to sleep, shelter, lost my home, sleeping in my car > E06/housing E06/local
home repair, handyman, contractor, contractors, plumber, electrician, roofer, repairman, hire someone > G01/pros G01/quotes I03/shops
contractor quote, estimate for work, quotes, bids > G01/quotes G01/remodel
contractor took my money, bad work, never finished, contractor disappeared, sloppy work > H02/small-claims E04/complaint D08/letter
diy, fix it myself, patch, drywall, squeaky, leaky faucet, dripping, running toilet, stuck door, unclog > G01/fix B03/how-to
leak, leaking, leaks, burst, flooding, water everywhere, water damage, pipe, pipes, ceiling dripping, basement flooded > G01/trouble D06/covered D06/claim
clogged, clog, drain, toilet, backed up, sewage, sewer, plunger > G01/trouble G01/fix
furnace, heater, heat is out, no heat, heating, boiler, hvac, thermostat, air conditioner, air conditioning, ac > G01/trouble G01:upkeep G01/manual
gas smell, smell gas, carbon monoxide, co alarm, smoke alarm, smoke detector, beeping, chirping > G01/trouble L01/batteries
breaker, outlet, sparks, electrical, wiring, lights flickering, tripped > G01/trouble
freezing pipes, frozen pipes, pipes freeze, winterize > G01/season G01/trouble I05/limits
roof, gutter, gutters, siding, foundation, crack, water heater, sump pump, septic > G01/wear G01/season G01/pros
home maintenance, upkeep, filter, change filter, maintenance schedule, seasonal chores > G01:upkeep G01/season G01/month
remodel, renovate, renovation, kitchen remodel, bathroom remodel, redo the kitchen > G01/remodel G01/project G01/quotes
paint, painting a room, paint color, wall color, gallons of paint > G01/paint
flooring, tile, carpet, laminate, hardwood > G01/floor
furniture, couch, sofa, fit through the door, measure room, will it fit > G01/plan
appliance, appliances, dishwasher, washer, dryer, fridge, refrigerator, oven, stove, microwave > G03/repair G01/manual L01/repair-or
manual, instructions, owner's manual, user guide > G01/manual L01/manual
warranty, still covered, guarantee, extended warranty > G03/warranty D06/layers H01/who-fixes
electric bill, power bill, utility bill, gas bill, water bill, bill so high, high bill, energy bill, bill jumped > G01/jump G01/energy D02/negotiate
solar, solar panels > G01/solar
tap water, lead in water, water quality, drinking water, well water > G01/water J06/water
smart home, smart lights, doorbell, camera, home security, alarm system > G01/smart L03/smart
package stolen, porch pirate, stolen package, package thief, missing package > D08/parcel G01/mail
package, parcel, delivery, tracking number, where is my order, shipped, shipment, never arrived, didn't arrive > D08/parcel D08/letter
mail, junk mail, mailbox > G01/mail L04/brokers
cleaning, clean the house, dusting, vacuum, mop, deep clean, messy house > G01/clean G02:chores
laundry, wash, stain, stains, fabric care, laundry symbol, shrink, bleach > G03/care G03/tag F04/fresh-linens
sheets, towels, bedding, linens > F04/fresh-linens
declutter, clutter, too much stuff, get rid of, decluttering, minimalism, hoarding, tidy > G03/five G03/one-out G03:go
sell stuff, sell my things, sell online, marketplace, resell > G03/sell
storage unit, storage, self storage > G03/storage
what is it worth, appraisal, appraise, antique, antiques, value of > G03/value C02/worth
inventory, list of belongings, home inventory, what we own > G03/inventory G03/start-five
borrowed, lent, loaned, who has my, never gave back, never returned, lend > G03/lending D03/lent
where did i put, can't find my, misplaced, lost my keys, where is my > G03/where
closet, clothes, outfit, wardrobe, wear > G03/closet I05/wear
mold, mildew, black mold, musty > J05/mold G01/repair
bugs in the house, roach, roaches, cockroach, ants, bed bugs, bedbugs, termites, pest, exterminator, spiders in the house, fleas in the house > J03/bug G01/pros E05/tenant
mice, mouse, rats, rodent > J03/bug J03/yard G01/pros
raccoon in attic, squirrel in attic > J03/yard G01/pros J03/animal
break in, burglary, burglar, robbed, stolen, theft, stole > G03/theft D06/claim G03/claim
house sitter, guests staying, airbnb guests, house guest, wifi for guests > G01/guests L03/guest-card
deed, title fraud, property records, title > G01/fraud
property tax, assessment, assessed, tax on my house > D09/property

job, work, employer, boss, manager, supervisor, workplace > A01
clock in, clock out, time card, timesheet, punch in > A01/clock A01/visits
overtime, time and a half, extra hours, hours short, missing hours, over 40 hours > A01/hours A01/owed E05/worker
unpaid wages, not paid, didn't pay me, short on my check, last paycheck, final paycheck, wage theft, owes me money for work, paycheck late > A01/owed A01/stub-check E05/worker
pay stub, paystub, paycheck, pay check, paycheck wrong, check is short, deductions from my check > A01/stub-check D09/withholding
raise, ask for more money at work, pay raise, promotion, promoted > A01/raise-case A01/pay-fair
underpaid, fair pay, salary, wage, what do others make, going rate > A01/pay-fair A04/decoder
quit, quitting, resign, resignation, two weeks, give notice, leave my job, leaving my job > A01/leaving A04/before
fired, laid off, layoff, layoffs, let go, terminated, severance, lost my job, lose my job > A01/laid-off x-life-losing-a-job E06/jobless
unemployment, unemployment benefits, jobless, out of work, weekly claim > E06/jobless A04/worklog A01/laid-off
harassment, harassed, hostile, discrimination, discriminated, retaliation, bullied at work, creepy coworker, unfair treatment > A01/incident H02/work E05/worker
write-up, written up, wrote me up, warning at work, disciplinary, performance plan, pip, bad review > A01/warning
performance review, annual review, self review, evaluation > A01/review-prep
one on one, meeting with my boss, talk to my boss > A01/one-on-one
time off, vacation days, pto, sick day, sick days, call in sick, call out, days off, leave of absence, request off > A01/time-off E05/worker
family leave, fmla, maternity leave, paternity leave, parental leave, medical leave > E05/worker A01/time-off E05/accommodation
workers comp, hurt at work, injured at work, work injury, injury on the job, hurt on the job > H02/work E05/worker A01/incident
new job, starting a job, first day at work, onboarding, start work > A01/new-job A01/first-90
benefits at work, open enrollment, enrollment, health plan at work, pick a plan > A01/enroll D06/plans A01/left-behind
burnout, burned out, burnt out, exhausted from work, hate my job > A01/burnout A04/explore
commute, drive to work, bus to work, way to work > A01/commute I01/commute
mileage, work miles, miles for work, reimbursement, reimbursed, expense report > A01/miles D09/mileage A01:expenses
shift, shifts, night shift, swap shifts, work schedule, rotation, graveyard > A01:shifts K02/shifts F07/body-clock
breaks, lunch break, minimum wage, labor law, worker rights, my rights at work > A01/rights E05/worker
professional license, nursing license, license renewal, continuing education, ce hours, ceu, certification renewal > A01/credits A02/renew B02/ce-credits
accommodation, disability at work, wheelchair at work, can't stand all day > E05/accommodation A04/fair
resume, cv, curriculum vitae > A02/resume A02/check A02/first-resume
employment gap, gap in my resume, years off, stay at home mom going back, back to work after > A02/gaps
references, reference letter, job reference, vouch for me > A02/references A03/reference
employment verification, proof of employment, proof i worked, verify employment, old employer, closed down company > A02/employer A02/ten-years A02/pay-history
background check, criminal record, felony, conviction, record on application > A04/fair H02/sealing
expunge, expungement, seal my record, clear my record, old charge > H02/sealing
job hunting, looking for work, find a job, job search, hiring, job openings, need a job, get a job, jobs near me > A04:postings A04/search A04/stats
job posting, job ad, job listing, job description > A04/reader A04/fit
fake job, job scam, is this job real, recruiter text, work from home offer > A04/scam L04/scam
cover letter, letter for a job > A04/letter
job interview, interview, interview questions, interviewer > A04/prep A04/practice A02/stories
after the interview, haven't heard back, follow up, thank you after interview, ghosted by employer > A04/followups A04/debrief
job offer, offer letter, two offers, counter offer, negotiate salary > A04/offers A04/negotiate H01/work-paper
non-compete, noncompete, employment contract, nda, severance agreement > H01/work-paper H01/read-it
career change, change careers, new career, what job should i do, what should i be > A04/explore A04/jobfacts A04/gaps
job training, trade school, apprenticeship, learn a trade, free training > A04/training B02/ready-paths
networking, linkedin, connections, business contact > A03 A03/linkedin A03/reach
recruiter, headhunter, staffing agency > A03/recruiter A04/scam
business card, my card > A03/scan A03/card
mentor, mentoring, advice on my career > A03/mentor
clients, client, customers, customer, regulars > A03/clients-due A01:expenses D09/books
side job, side hustle, gig, freelance, self-employed, self employed, small business, my business, contractor income, 1099, driving for > D09/books D09/quarterly D09/mileage
invoice, client won't pay, client hasn't paid, customer owes > H02/small-claims D08/letter D09/books
conference, convention, trade show, networking event > A03/event A03/events

school, teacher, classroom, principal, kindergarten, elementary, middle school, high school > B01
bully, bullied, bullying, picked on, being mean at school > B01/ask-meeting B01/contact-sheet E05/school
absent, absence, missed school, sick from school, truancy, tardy, late to school, keep home from school > B01/absences
school closed, no school, snow day, day off school, teacher workday > B01/days-off I05/school
enroll in school, register for school, school registration, school forms, new school, permission slip > B01/new-year B01/form-packet
special education, iep, 504, special ed, accommodations at school, speech therapy at school, dyslexia, learning disability > B01/school-clock B01/service-gap B01:support E05/school
homeschool, homeschooling, teach at home > B01/homeschool
parent teacher conference, meet the teacher, talk to the teacher > B01/ask-meeting
report card, failing, failing a class, bad grades, grades, grade, gpa > B02/running-grade B01/gpa-what-if B01/my-school
homework, assignment, due dates for class, term paper, essay for class > B01/my-school B02/study-plan
study, studying, exam, test tomorrow, midterm, final exam, flashcards, flash cards, memorize, quiz me > B02/study B02/study-plan B02/quiz
ged, high school equivalency, finish high school, never finished high school, diploma > B02/ged
times tables, multiplication, math facts, math help, struggling with math > B02/math-facts B02/study
learn to read, reading level, behind in reading, reading log > B02/reading-sheet B02/reading-comfort C03/sheet
tutor, tutoring, class near me, take a class, online course, night class, evening class > B02/find-course B02/worth-it
learn a language, learn spanish, learn english, esl, speak spanish, vocabulary, practice french > B02:cards B02/study B02/find-course
certification exam, licensing exam, board exam, cdl test, driver's test, written test > B02/cert-ready B02/test-days
sat, act, test scores, ap exam > B02/test-days B01/application-ready
college, university, community college, campus, colleges > B01:applying B01/compare-colleges B01:paying
college application, apply to college, application essay, personal statement, common app > B01/application-ready B01/essay-fit
fafsa, financial aid, aid letter, pell grant, student aid, award letter > B01/fafsa B01/aid-letter
scholarship, scholarships, grants for school > B01/scholarship-check
pay for college, afford college, tuition, cost of college > B01/four-years B01/aid-letter B01/cheapest-credits D07/college
student loan, student loans, loan forgiveness, loan servicer, repayment plan > D03/student B01/loan-view
college savings, 529, save for college > D07/college
transcript, transcripts, school records > B01/transcript-request
degree, credits to graduate, classes left, graduate on time > B01/degree-progress
letter of recommendation, recommendation letter > B01/ask-recommendation
accredited, diploma mill, is this college real > B01/accredited
school lunch, free lunch, school fees, field trip money, school supplies > B01/school-bills E06/family E06/screener
summer camp, camp, spring break, summer break, school break > G02/planner B01/days-off
science fair, science project, experiment for kids > J06/lab J06/kids J06/projects
fact, true or false, is it true, fact check, myth > B03/fact-check B03/look-up
research, paper, source, cite, citation, bibliography, works cited > B03/papers B03/cite
define, definition, meaning of the word, what does the word, dictionary, spell > B03/look-up B02/words
translate, translation, translator, in spanish, interpreter > E05/languages K06/two-languages A04/two-languages
library, library card, librarian > D04/library B03/card-finder C03/loans D04/library-ask
focus, can't concentrate, can't focus, distracted, procrastinate, procrastinating > B02/focus F06/one-thing K03/stuck

board game, board games, card game, tabletop, game night > C01/tonight C01/night-planner
video game, video games, console, xbox, playstation, nintendo, steam, gaming > C01/time-left C01/prices C01/can-it-run C01/tonight
refund a game, return a game > C01/refund
game rules, settle an argument, rules question, house rule > C01/rules
keep score, scorekeeper, scoreboard > C01/score-keeper
roll dice, flip a coin, coin flip, turn timer > C01/dice
screen time, too much screen, kid on the tablet, limit screens, kids and phones > C01/kid-time L03/kids L02/kids-app
puzzle, puzzles, crossword, jigsaw, sudoku > C01/puzzle-streaks
bracket, tournament, league standings > C01/league
knit, knitting, crochet, yarn, pattern, sewing, quilt, fabric, sew > C02/can-make C02/counter C02/yarn
woodworking, lumber, board feet, workshop > C02/shop-math
hobby, hobbies, new hobby, pick up a hobby > C02/new-hobby C02/space
collection, collecting, coin collection, baseball cards, trading cards, stamps, comic collection, coins > C02/worth C02/have-it C02/gaps C02/trade
photography, take better photos, golden hour, photo shoot > C02/light
sell crafts, craft fair, sell what i make, etsy, handmade, price my work > C02/made-cost C02/sales-year C02/photos
book, books, novel, read next, good book, reading > C03/next C03/sit C03/free
overdue book, library book, library books, book due, return library book, renew library > C03/loans C03:shelf D04/library
book club > C03/club
book series, next in the series, order of the books > C03/series
ebook, audiobook, audio book, free books, free ebook > C03/free
comic book, comic shop, pull list > C03/pull
movie, movies, film, films > C04/tonight C04/services C04/log
where to stream, where can i watch, streaming, what service is it on > C04/services C10/services
what to watch, something to watch, watch tonight, movie night > C04/tonight C10/tonight
movie theater, movie tickets, cinema > C04/tickets C04/member
appropriate for kids, okay for kids, too scary, rated, ok for a 5 year old, right for kids > C04/ready C10/kids C09/bring
tv show, tv shows, television, series, episode, season > C10/next C10/tonight C10/recap
spoiler, spoilers > C10/shield
cancel streaming, which streaming, too many streaming > C10/services C10/pause
antenna, free tv, cut the cord, cord cutting, cable tv > C10/antenna C10/services
concert, concerts, live music, band playing, gig tonight > C05/shows C05/cost C05/went
song, songs, name of that song, song stuck, what song > C05/heard C07/song
music, album, playlist, spotify > C05 C05/playlist C05/album
guitar, piano, violin, drums, instrument, tune, tuner, chords, strings > C05/chords C05/care C05/practice
sheet music, lyrics > C05/scores C05/words
hearing damage, earplugs, too loud concert, ringing after concert > C05/ears F05/hearing
podcast, podcasts > C06/queue C06/discover C06/search-shows
podcast storage, podcasts take up, podcast downloads > C06/downloads
long drive listen, something for the car, road trip kids, listen in the car > C06/car-ride C07/road-dial
radio, radio station, fm, am radio > C07/find-station C07/on-now
ham radio, call sign, amateur radio > C07/log-contact C07/ham-log
sports team, my team, watch the game, what channel is the game, game on > C08/watch C08/scores C08/my-teams
score of the game, scores, standings, who won > C08/scores
kids sports, little league, soccer practice, team snack, snack schedule, coach, coaching, youth sports > C08/kid-team C08/lineup C08/swap
concussion, hit his head, hit her head, head injury, knocked heads, bumped head, hit my head > C08/return-steps F05/find-care F05/first-aid
sprained, twisted ankle, sprain, sports injury, pulled a muscle, pulled muscle, injured > C08/log-injury F03/sore-spot F05/first-aid
pitch count, pitcher, arm rest > C08/pitch-rest
golf, handicap, tee time > C08/golf
stadium, ballpark, arena, tailgate > C08/venue C08/record
pickup game, find a league, adult league, rec league, play basketball > C08/find-game
comedy, comedian, stand-up, standup, jokes, joke, open mic, funny, laugh, cheer me up > C09/laugh C09/watch-next C09/clubs C09/tour
theater, theatre, musical, broadway, play tickets, ballet, opera > C11/to-see C11/cheap C11/near
wheelchair seats, accessible seats, captioned, accessible show > C11/access I02/access I02/works
audition, acting, actor, monologue, learn my lines, memorize lines, school play > C11/audition C11/lines

bank, bank account, banking, checking, checking account, open an account, credit union > D01/switch-banks D01/balances D01:accounts
overdraft, overdrawn, overdrew, bounced, bounced check, nsf, bank fee, bank fees, monthly fee > D01/fees D01/until-payday
switch banks, change banks, close my bank account, new bank > D01/switch-banks
lost card, lost debit card, lost credit card, card stolen, stolen card, lost my wallet, wallet stolen, stolen wallet, purse stolen, lost purse, card declined, new card number > D01/lost-card D01/first-aid
charge i don't recognize, don't recognize, strange charge, unauthorized, someone used my card, charges i didn't make, fraud charge, weird charge, charged twice, double charged > D01/first-aid D08/letter L04/scam
savings, saving, save money, save up, saving up, put money away, sinking fund > D01/pots D02/trim D01/better-rate
emergency fund, rainy day, rainy day fund > D01/emergency
interest rate on savings, high yield, better interest, cd rates, certificate of deposit > D01/better-rate D01/maturity
bank statement, reconcile, balance my checkbook, checkbook, balance is off > D01/reconcile D01/adds-up D01/import
kid's bank account, teach kids money, money for my kid, piggy bank > D01/kids G02/payday
allowance, pay my kids, chores for money > G02/payday
budget, budgeting, where does my money go, money goes, spending too much, spend less, spreadsheet for money, envelopes, live on less > D02/first-month D02/month D02/propose D02/insights
safe to spend, can i afford, afford, enough money > D02/safe D02/what-if
until payday, before payday, short this month, not enough money, im broke, so broke, broke until, tight this month, money is tight, can't pay my bills, can't pay bills, can't make ends meet, behind on bills > D02/short D01/until-payday E06/screener D02/negotiate
bill, bills, bill due, pay the bill, pay bills, when are bills due, autopay > D02:bills D02/pay-bill D01/pays-what
subscription, subscriptions, monthly charges, signed up for, free trial, forgot to cancel > D02/subs D02/trim L02/trials
cancel, how to cancel, cancel subscription, cancel membership, unsubscribe, stop paying > D02/cancel H01/keep-leave
price went up, bill went up, raised the price, more expensive > D02/increases D02/negotiate
lower my bill, negotiate, lower bills, cheaper bill, haggle > D02/negotiate G01/internet L03/mobile
split the bill, split costs, split expenses, owes me, owe me, who owes, pay me back, chip in, share costs > D02/settle D03/lent I01/split
money with my partner, joint account, fight about money, fighting about money, money fights, argue about money, combine finances > D02/couple D02/meeting
no spend, savings challenge, stop buying > D02/challenge D02/habit D08/wait
smoking cost, coffee every day, cost of my habit > D02/habit
debt, debts, owe, in debt, credit card debt, pay off, payoff, paying off, get out of debt > D03/debts D03/payoff D03/extra
debt collector, collections, collector, collection agency, collection letter, collection call > D03/collections D03/dispute
garnish, garnishment, garnished, wages garnished, wage garnishment, wage levy > D03/collections H02/find-help H02/money
credit score, my score, score drop, score dropped, bad credit, build credit, fix my credit, raise my credit > D03/score D03/moves D03/one-card
credit report, free credit report, mistake on my credit, error on credit, late payment on credit > D03/reports D03/dispute D03/read-report
freeze credit, credit freeze, identity theft, identity stolen, stole my identity, opened an account in my name, someone used my name, social security number stolen > D03/theft D03/freeze L04/freeze
credit card, new credit card, first credit card, card to use, which card, cash back > D03/right-card D03/one-card D03/annual-fee
balance transfer, zero percent, no interest, promo rate, deferred interest > D03/promo
loan, borrow money, personal loan, car loan, auto loan, monthly payment, payday loan, interest on a loan > D03/loan D03/ready
co-sign, cosign, cosigned, co-signed > D03/cosigned
lend money, lent money, loaned money, loan to a friend, friend owes me, borrowed money from me, iou > D03/lent D02/settle
medical bill, hospital bill, doctor bill, er bill, surprise bill, ambulance bill > F05/bill-check D03/medical
free stuff, freebies, free things, free samples, sample > D04/samples D04/due D04/days
birthday freebies, free on my birthday > D04/birthday
free museum, free days, free museum day > D04/days I02/cheap
giveaway, sweepstakes, contest, raffle > D04/enter D04/too-good
rewards points, loyalty points, frequent flyer, miles expire, points expire > D04/points I01/points
gift card, gift cards, unused gift card, leftover gift card > D04/spend
unclaimed money, unclaimed property, money owed to me, forgotten account > D04/lost
class action, settlement check, class action lawsuit > D04/settle
rebate, mail-in rebate > D04/rebate
senior discount, student discount, aarp, discount for seniors > D04/age I02/pay
donate, donation, donations, donating, charity, charities, give to charity > D05/log D05/real D05/near
donate clothes, donate furniture, drop off donations, who takes old, goodwill > D05/where D05/values
donation receipt, tax receipt, charitable deduction > D05/receipts D05/deduction
donate blood, give blood, blood drive > D05/blood
fundraiser, fund raiser, raise money, bake sale, crowdfunding > D05/fundraiser D05/page
in memory of, memorial donation, instead of flowers > D05/honor
insurance, policy, insured, coverage, covered, does insurance cover, insurance cover > D06/covered D06/ask D06:policies
insurance claim, file a claim, claim, adjuster > D06/claim D06/packet
denied claim, claim denied, insurance denied, insurance won't pay, won't cover, denied coverage, appeal insurance > D06/appeal D06/approvals
renters insurance, homeowners insurance, flood insurance > D06/gaps D06/things D06/covered
car insurance, auto insurance, insurance went up, cheaper insurance, premium > D06/renewal D06/compare D06/discounts
life insurance, enough life insurance, term life > D06/life
health insurance, marketplace plan, obamacare, health plan, lost my insurance, no insurance, uninsured > D06/plans D06/windows E06/medicare
deductible, out of pocket, copay, coinsurance > D06/meter D06/words D06/plans
prior authorization, preapproval for treatment, approval for surgery, referral > D06/approvals
insurance card, proof of insurance, certificate of insurance > D06/card
medicare, part b, part d, turning 65, medicare advantage, supplement > D06/windows E06/medicare
invest, investing, investment, investments, stocks, stock, index fund, mutual fund, brokerage, portfolio > D07/holdings D07/learn D07/mix
401k, 401 k, employer match, retirement at work, pension > D07/one-plan D07/match D07/lost-plans
retire, retirement, retiring, when can i retire, enough to retire, ira, roth > D07/on-track D07/income-plan D07/independence
old 401k, lost pension, old retirement account > D07/lost-plans
social security, collect social security, claim social security, social security at 62 > D07/social-security E06/earnings
net worth, what am i worth > D07/net-worth
financial advisor, financial adviser, financial planner, advisor > D07/adviser
beneficiary, beneficiaries, who gets my 401k > D07/beneficiaries H03/heirs
crypto, bitcoin > D07/learn D07/holdings D09/gains
rmd, required distribution, must withdraw > D07/must-take
shopping, buy, purchase, want to buy, big purchase > D08/compare D08/wait D08/best-time
return, return it, returning, send it back, return window, take it back to the store, exchange > D08/returns D08/letter
refund, money back, get my money back, store won't refund, won't refund, want my money back > D08/letter D08/returns E05/consumer
broken when it arrived, arrived broken, defective, wrong item, wrong size, not as described > D08/letter D08/returns
receipt, receipts, lost the receipt, scan receipt > D08/receipt D08/returns
coupon, coupons, promo code, discount code > D08/coupons
fake store, fake website, is this store legit, site legit, online store scam > D08/real L04/scam
good price, is it a good deal, black friday, on sale, best time to buy, price drop > D08/prices D08/best-time F02/good-price
recall, recalled, recalls, safety recall > D08/recalls G03/recall F02/recall-check G06/recalls
gift, gifts, present, presents, gift idea, gift ideas, birthday present, what to get, christmas shopping > D08/gifts D08/claims
secret santa, draw names, gift exchange > D08/swap
wish list, wishlist, registry > D08:want D08/share
ink, cartridge, printer ink, replacement part, light bulb, spare part > L01/parts D08/parts G03/parts
size, shoe size, clothing size, what size > D08:sizes
taxes, tax, tax return, file my taxes, do my taxes, tax season, irs > D09/estimate D09/free D09/small-steps
tax refund, where's my refund, refund from the irs, refund status > D09/refund D09/estimate
irs letter, letter from the irs, tax notice, irs notice, audit, audited > D09/notice D09/explain D09/proof
owe taxes, can't pay taxes, back taxes, owe the irs, payment plan with the irs, haven't filed, didn't file > D09/owe D09/small-steps
w-2, w2, w4, w-4, withholding, tax form, tax forms, 1098, 1095 > D09/forms D09/withholding
free tax help, file for free, file taxes free, tax preparer > D09/free D09/packet
tax credit, earned income, child tax credit, tax deduction, write off, deduct, deductible expense, home office > D09/credits D09/deductions
estimated taxes, quarterly taxes > D09/quarterly
state taxes, state return > D09/state-tax
last year's taxes, old tax return, copy of my tax return > D09/returns D09/year-to-year
how long to keep, keep tax papers, shred > K06/shred D09/shred
capital gains, sold stock, sold investments > D09/gains D07/sell
married filing, filing jointly, filing status, claim my kid, dependent > D09/joint D09/life D09/credits

representative, congress, congressman, senator, mayor, city council, governor, who represents, elected, politician > E01/find E01/voted E01/write
write to congress, contact my representative, call my senator, complain to the city > E01/write E01/who-decides
government agency lost, stuck case, passport delayed, agency won't answer, case stuck, va claim > E01/casework E04/waiting
town hall, city council meeting, public comment, speak at a meeting, school board > E04/speak E01/town-hall E07/comment
campaign money, donors, lobbyist, who funds > E01/funds E01/filings
vote, voting, polling place, polls, ballot box, election, elections, where do i vote > E02/sites E02/deadlines E02/voter-id
register to vote, registered to vote, voter registration > E02/registered E02/deadlines
absentee, mail ballot, mail in ballot, vote by mail > E02/mail E02/away
ballot, ballot measure, proposition, candidates, who is running, referendum > E02/ballot E02/compare E02/measure
voter id, id to vote > E02/voter-id
poll worker, work the election > E02/work-polls
politics, political, issue, both sides, debate, abortion, gun control, immigration policy, climate policy > E03/both-sides E03/issue E03/talk
political argument, family politics, argue politics, politics at dinner > E03/talk E03/break
news bias, biased news, media bias, too much news, tired of the news, doomscrolling > E03/news-diet E03/break E03/same-story
filibuster, gerrymander, electoral college, primary, caucus > E03/terms E07/process
political ad, who paid for the ad, campaign text > E03/who-paid
new law, bill in congress, law passed, legislation > E07/bill E07/starting E07/touches
is it legal, legal to, illegal, against the law, allowed to, law about, what is the law, ordinance > E07/can E07/lookup E07/place
dmv, driver's license, drivers license, license plate, real id, state id, vehicle registration > E04/before-you-go E04/who-handles K06/expiring G06/papers
passport, renew passport, passport expired, new passport > K06/expiring K06/ids E04/errand I01/ready
birth certificate, copy of birth certificate, marriage certificate, vital records, social security card, replace social security card > E04/errand E04/who-handles K06/missing
name change, change my name, maiden name, changed my name > H02/new-name E04/errand
government office, office hours, city hall, county office, clerk, closed on the holiday, open on monday > E04/closings E04/before-you-go E04:offices
file a complaint, complain about, report a business, better business bureau, attorney general > E04/complaint E04/report D08/letter
public records, records request, foia, police report, copy of a report > E04/records
police, cops, officer, pulled over, traffic stop, arrested, searched my car, stopped by police > E05/police E05/situation
rights, my rights, know my rights, civil rights > E05/situation E05
service dog, service animal, emotional support animal > E05/accommodation E05/tenant
consumer rights, cooling off, change my mind, back out of, get out of a contract > H01/change-mind E05/consumer
my data, delete my data, privacy rights, data request > E05/my-data L04/brokers
constitution, bill of rights, declaration, amendment > E05/documents
benefits, assistance, public assistance, government help, help paying, welfare, tanf, cash assistance, qualify > E06/screener E06/local E06/dates
food stamps, snap, ebt, wic, food assistance, ebt card > E06/screener E06/card E06/amount E06/packet
medicaid, chip, state insurance, lost medicaid, medicaid cut off > E06/medicare E06/appeal E06/dates
benefits renewal, recertify, recertification, renewal packet, renew my benefits > E06/dates E06/packet
benefits cut, benefits stopped, benefits denied, cut off my, denied benefits, caseworker > E06/appeal E06/amount E06/followup
disability, ssi, ssdi, disability benefits, can't work anymore, too sick to work > E06/disability E06/appeal
housing voucher, section 8, rent help, rental assistance, help with rent, public housing > E06/housing E06/local
heating assistance, help with electric bill, liheap, shutoff, shut off, shutoff notice, disconnect notice, turn off my power, lights turned off > E06/screener E06/local D02/negotiate D02/short
childcare, daycare, day care, help paying for daycare, child care > E06/family G02/sitter E06/screener

toothache, tooth hurts, tooth pain, teeth hurt, sore tooth, sensitive teeth, cavity > F01/tooth-pain F01/find-affordable-care
chipped tooth, broken tooth, knocked out tooth, tooth fell out, cracked tooth, lost a filling, crown fell off, crown came off > F01/dental-emergency
dentist, dental, teeth cleaning, root canal, crown, filling, tooth pulled > F01/who-is-due F01/before-my-visit F01/my-share
cheap dentist, dentist without insurance, can't afford the dentist, no dental insurance > F01/find-affordable-care F01/my-share
afraid of the dentist, dentist anxiety, scared of dentist > F01/comfort-card
braces, retainer, aligner, aligners, orthodontist, bracket, broken bracket, wire poking > F01/wear-time F01/dental-emergency F01/tooth-pain
dentures, denture, false teeth, implant > F01/denture
brushing, brush teeth, floss, flossing, won't brush > F01/this-week F01/kids-teeth
baby teeth, loose tooth, teething, tooth fairy > F01/kids-teeth
dinner, supper, meals, meal plan, meal planning, what to cook, cook, cooking, eat tonight, what to make > F02/the-week F02/cook-with-what-i-have
recipe, recipes, grandma's recipe, family recipe, cookbook > F02/read-a-recipe F02/recipe-book F02/cooking-mode
double a recipe, half a recipe, substitute, out of eggs, instead of buttermilk, swap ingredient, conversion > F02/scale-and-swap
leftovers, leftover, how long does it keep, gone bad, still good, expired food, expired, expiration, sat out, left out, spoiled, safe to eat > F02/safe-food F02/leftovers F02/use-soon
cook temperature, chicken temperature, internal temperature, undercooked, pink chicken, defrost, thaw > F02/safe-food
grocery list, groceries, grocery, shopping list, grocery store, supermarket > F02/shopping-list F02/cheapest-store K05/add
cheap groceries, groceries cost, food budget, save on groceries, cheap meals > F02/cheapest-store F02/meal-costs F02/good-price
lunchbox, pack lunch, school lunches, lunch ideas > F02/lunch-ideas
picky eater, won't eat, picky > F02/lunch-ideas F02/cook-with-a-kid
allergy, allergic, peanut, nut allergy, food allergy, gluten, celiac, dairy free, lactose > F02/check-a-dish F05/allergy-history F02/allergy-card
diabetes, diabetic, blood sugar, prediabetes, carbs, carb, insulin, a1c, sugar > F02/carbs-and-sugar F05/condition-page F05/readings
lose weight, weight loss, diet, calories, overweight, weigh, scale, eat healthy, eat better > F02/weight-trend F02/goals F02/log-it
fasting, intermittent fasting > F02/fasting
eating disorder, binge, purge, scared of food > F02/food-without-numbers F06/find-support
food diary, food log, what i ate, bloated, stomach after eating, food makes me sick > F02/log-it F02/symptom-detective F02/elimination
drink more water, dehydrated, hydration > F02/drinks
potluck, bring a dish, what to bring > F02/dish-list
thanksgiving, big dinner, cook for a crowd, holiday meal, turkey > F02/big-meal K02/host F02/dish-list
freezer meals, batch cook, meal prep, cook ahead > F02/freezer-day
baby food, first foods, solids, can i eat while pregnant > F02/pregnancy-and-baby

exercise, work out, workout, working out, get in shape, fitness, gym, out of shape > F03/quick-session F03/start-a-program F03/log-it
walk, walking, start walking, steps, walk more > F03/start-a-program F03/active-week F03/places-to-move
run, running, 5k, 10k, half marathon, couch to 5k, race training > F03/plan-to-event F03/start-a-program
lift, lifting, weights, strength, bench press, squat, muscle > F03/next-weights F03/plates F03/bests
stretch, stretches, stretching, yoga, pilates > F03/find-exercise F03/guided
back hurts, back pain, knee hurts, knee pain, shoulder pain, neck pain, sore, my back, my knee, hurts when > F03/sore-spot F03/other-ways F05/log-symptom
physical therapy, pt exercises, rehab, physical therapist > F03/therapy-round F03/therapy-report
fall risk, afraid of falling, keeps falling, balance, prevent falls, unsteady, grab bars > F03/falls-check
senior exercise, exercise sitting down, chair exercise, bad knees > F03/other-ways F03/start-a-program
desk all day, sit all day, stiff from sitting > F03/desk-breaks
running shoes, worn out shoes > F03/shoes
haircut, barber, salon, hairdresser, stylist, trim > F04/next-cut F04/show-the-barber
hair dye, hair color, dye my hair, roots, going gray > F04/hair-color
skin care, skincare, acne, pimples, rash, dry skin, eczema, itchy, hives > F04/skin-diary F04/suspects F05/log-symptom
mole, spot on my skin, skin cancer, weird spot > F04/spot-check
sunscreen, sunburn, spf > F04/sunscreen
makeup, shampoo, lotion, ingredients in, fragrance, beauty products > F04/check-a-label F04/open-or-finish
lice, head lice, nits > F04/care-log F05/first-aid B01/absences
puberty, first period, body odor, smell, deodorant, shaving, teen hygiene > F04/teen-guide
kid won't bathe, bath time, kid hygiene, morning routine for kids > F04/for-kids G02/board
bathing a parent, help someone shower, dressing mom, bed bath, caregiver bathing > F04/care-log
toiletries, wash bag > F04/wash-bag

doctor, physician, checkup, check up, physical, appointment, see a doctor, medical appointment > F05/before-visit F05/whats-due F05/book-a-visit
emergency room, er, urgent care, go to the hospital, should i go to the doctor, see a doctor > F05/find-care
first aid, burn, burned, cut, bleeding, bee sting, choking, nosebleed, splinter, cpr, fainted > F05/first-aid F05/find-care
fever, temperature, cough, flu, cold, sore throat, vomiting, throwing up, diarrhea, headache, dizzy, symptom, symptoms, earache, ear infection, stomach ache > F05/log-symptom F05/find-care F05/first-aid
chest pain, stroke, can't breathe, heart attack, trouble breathing, seizure, passed out > x-emergency F05/first-aid F05/find-care
medicine, medication, medications, meds, pill, pills, drug, prescription, prescriptions, dose, tablets > F05/todays-doses F05/refills F05/add-a-medicine
missed a dose, forgot my pill, took it twice, too soon for, double dose, took too much, another tylenol, more ibuprofen > F05/can-i-take-another
refill, out of pills, running out of medicine, pharmacy > F05/refills
drug interaction, take together, mix medicines, side effect, side effects, safe to take with > F05/label-check F05/list-checkup F05/clinician-page
cheaper medicine, prescription cost, can't afford my medicine, insulin cost, expensive prescription > F05/pay-less
old pills, expired medicine, get rid of medicine, throw away pills > F05/old-medicine
fly with medicine, medicine on a plane, bring medicine, travel with medication, medicine time zone > F05/time-zones I01/fly I01/pack E05/trip
found a pill, what pill is this, mystery pill > F05/which-pill
high blood pressure, blood pressure, bp, hypertension, heart rate, pulse, cholesterol > F05/readings F05/condition-page
test results, lab results, blood test, lab work, mri, x-ray results, what do my results mean > F05/test-results F05/explain-result
surgery, operation, hospital stay, anesthesia, knee replacement, before surgery > F05/surgery-planner
after the hospital, discharged, discharge, home from the hospital > F05/after-visit
new diagnosis, diagnosed, diagnosis, cancer, chronic, asthma, copd, arthritis, lupus, kidney > x-life-new-diagnosis F05/condition-page
medical records, my records from the doctor, health records, records request hospital > F05/get-records F05/doctor-report
vaccine, vaccines, shots, shot, flu shot, immunization, immunizations, vaccination, booster, tetanus, shot record > F05/shot-record F05/whats-due
mammogram, colonoscopy, screening, pap smear, prostate > F05/whats-due
glasses, contacts, eye doctor, eye exam, vision, prescription glasses > F05/eyes
hearing aid, hearing aids, hard of hearing, hearing loss, can't hear > F05/hearing
wheelchair, walker, cane, oxygen, medical equipment, crutches, hospital bed > F05/equipment F05/access-card
pregnant, pregnancy, expecting, due date, trying to get pregnant, prenatal, morning sickness > F05/pregnancy x-life-new-baby F02/pregnancy-and-baby
period, period late, cycle, cramps, menopause, hot flashes, ovulation > F05/cycle
clinical trial, experimental treatment, study to join > F05/trials
second opinion > F05/questions-to-ask F01/second-opinion-packet
poison, poisoned, swallowed, drank, ate something bad > x-emergency F05/first-aid
sad, down, depressed, depression, low, crying, hopeless, empty, feel nothing, unmotivated > F06/low-day F06/phq-9 F06/help-now
anxious, anxiety, worry, worried, worrying, nervous, panic, panic attack, racing thoughts, overthinking, stressed, stress > F06/calm F06/worry-time F06/gad-7
therapist, therapy, counselor, counseling, psychiatrist, someone to talk to, mental health > F06/find-support F06/therapy
drinking too much, alcohol, sober, sobriety, quit drinking, addiction, relapse, quit smoking, quit vaping, craving, stop smoking > F06/recovery F06/craving
grief, grieving, miss my mom, miss my dad, miss him, miss her, i miss, mourning, widow, widower > F06/grief F06/hard-date
angry, anger, lose my temper, yelling at my kids, irritable > F06/calm F06/thought-record F06/what-helps
lonely, loneliness, no friends, alone, isolated, make friends > F06/find-support K07/first-five I03/groups
overwhelmed, too much, can't cope, falling apart > F06/one-thing F06/calm K03/load
boundaries, toxic, controlling, breakup, broke up, breaking up, dumped > F06/boundaries F06/grief
worried about my friend, worried about my son, worried about someone > F06/loved-one
adhd, forgetful, scatterbrained > F06/one-thing K03/break K03/stuck
sleep, can't sleep, trouble sleeping, insomnia, fall asleep, wake up at night, waking up, up all night, awake at 3 > F07/bedtime F07/sleep-window F07/diary
tired, exhausted, always tired, no energy, sleepy, fatigue > F07/tired-today F07/trend
snore, snores, snoring, sleep apnea, apnea, stops breathing, gasping > F07/snoring-check F07/machine
cpap, sleep machine, mask leak > F07/machine
nap, napping > F07/nap
nightmare, nightmares, dream, bad dreams > F07/dreams F07/child-sleep
jet lag, time change, working nights sleep > F07/body-clock
baby won't sleep, toddler won't sleep, kid won't sleep, bedtime for kids, child bedtime > F07/child-sleep F07/night-feeds
white noise, sleep sounds, rain sounds > F07/sounds
caffeine, coffee late > F07/caffeine

family, kids, children, son, daughter, grandson, granddaughter, grandkids, my boy, my girl, toddler > G02
husband, wife, spouse, boyfriend, girlfriend, fiance > G02/two-of-us D02/couple
mom, dad, parents, my folks > G02/parent H03/parent
babysitter, sitter, nanny, watch the kids, date night sitter > G02/sitter
pick up the kids, pickup, pick up from school, school pickup, carpool, who can pick up > G02/pickup G02/week G02/pickup-list
chores, chore chart, kids chores, kids help around the house > G02:chores G02/rewards G02/kid-page
custody, custody schedule, co-parent, coparenting, two homes, my ex, visitation > G02/two-homes H02/family
divorce, divorcing, separated, separation, split up > x-life-divorce H02/family
child support, alimony > H02/family H02/money
marriage, married, getting married, engaged, wedding, bride > x-life-getting-married K02/big K02/seats
marriage trouble, keep fighting, relationship, partner, husband and i, wife and i > G02/two-of-us G02/meeting D02/couple
newborn, new baby, baby, feeding, diapers, diaper, breastfeeding, bottle > G02/baby x-life-new-baby F07/night-feeds
milestone, first steps, first word, growth chart, how tall > G02/milestones G02/growth
teen, teenager, my teenager, curfew > G02/agreement G06/teen L03/kids
house rules, family rules, phone contract > G02/agreement
aging parent, elderly, elderly parent, mom can't live alone, take care of my mom, taking care of my dad, dementia, alzheimer's, caregiver, caregiving, assisted living, nursing home, home aide > x-life-parent-needs-help G02/parent F05/family-care H03/parent
break from caregiving, respite > G02/breaks E06/folder
family tree, genealogy, ancestors, ancestry, great grandmother, dna test > G02/tree G02/records G02/dna
family stories, record my grandma, life story, tell her story > G02/story G02/interview K04/story
family meeting > G02/meeting
in-laws, relatives visiting, family visiting > G02/visit G01/guests
live alone, living alone, checks on me, check on me > G02/on-my-own
foster, foster care, adoption, adopt a child, guardianship, raising my grandkids > B01/who-signs H02/family E06/family
divided work, does everything around the house, does all the work, mental load, fair share > G02/load

vet, veterinarian, sick dog, sick cat, my dog, my cat, dog ate, cat ate, vomiting dog, limping > G05/emergency G05/first G05/vet-visit
vet bill, vet costs, can't afford the vet, cheap vet > G05/help-paying G05/insurance G05/costs
dog ate chocolate, ate chocolate, ate grapes, ate raisins, toxic to dogs, toxic to cats, safe for dogs, safe for cats > G05/chocolate G05/safe J04/toxic
lost dog, lost cat, lost pet, missing dog, missing cat, dog ran away, cat got out > G05/lost
pet, pets, dog, cat, puppy, kitten, rabbit, hamster, guinea pig, bird > G05 G05/first G05/today
new puppy, adopt a dog, adopt a cat, get a dog, get a pet, adopting > G05/adopt G05/meet
rabies, dog shots, cat shots, pet vaccine, flea, fleas, heartworm, dewormer > G05/due G05/record
dog training, potty train, housebreak, puppy bites, barks, barking dog, leash, separation anxiety, scratching the furniture, litter box > G05/behavior G05/training
dog food, cat food, pet food, switch food > G05/food G05/recalls
dog sitter, pet sitter, kennel, board the dog, dog walker, groomer > G05/sitter G05/visits
dog license, leash law, dog breed ban > G05/license
travel with dog, fly with cat, fly with my dog > G05/travel
put down my dog, put her down, dog died, cat died, pet died, old dog, time to say goodbye > G05/remember G05/wellbeing
aquarium, fish tank, fish dying, turtle, lizard, snake pet, terrarium > G05/tank J06/tank
chickens, hens, eggs, coop, bees, beehive, hive > G05/flock G05/hive

car, truck, vehicle, suv, van > G06
car won't start, dead battery, flat tire, broke down, breakdown, broken down, tow, towed, stranded, locked keys in car, locked out of my car, jump start > G06/roadside
check engine, warning light, dashboard light, light came on, oil light > G06/light
car noise, squealing, grinding, brakes, shaking, overheating, smoke from hood, weird noise > G06/look-over G06/light G06/shop-sheet G06/fair-price
car accident, crash, fender bender, rear ended, hit my car, wreck, collision, hit and run > G06/crash D06/crash
oil change, tune up, car service, car maintenance, rotate tires > G06/next G06/diy
tires, tire, tread, tire pressure, new tires > G06/tires
mechanic, car repair, repair quote, overcharged by mechanic, repair shop > G06/fair-price G06/shop-sheet
worth fixing, keep fixing the car, fix or sell > G06/repair-or-replace
gas, gas prices, cheap gas, gas mileage, mpg, fuel, charging station, electric car > G06/stations G06/mpg
buying a car, buy a car, used car, new car, car dealer, dealership, test drive > G06/look-over G06/compare G06/vin
sell my car, sold my car, sell a car, trade in, bill of sale > G06/bill-of-sale G06/sale-safe
car registration, registration, inspection, emissions, tags expired, license plates, smog > G06/papers G06/glove-box
where i parked, parked, parking spot, parking garage > G06/parked
teach my kid to drive, learner's permit, learners permit, driving hours, new driver, drivers ed > G06/teen
car seat, booster seat, front seat > G06/car-seat
bike, bicycle, bike tire, motorcycle > G06/bike
boat, trailer, rv, camper, snowmobile > G06/boat G06/season

contract, agreement, terms, sign a contract, fine print, before i sign, sign this > H01/before H01/read-it H01/compare
cancel a contract, get out of my gym, membership contract, auto renew, automatic renewal > H01/keep-leave D02/cancel H01/dates
write a contract, simple contract, put it in writing, written agreement > H01/agreement
lawyer, attorney, legal aid, legal help, free lawyer, legal advice, need a lawyer > H02/find-help H01/lawyer-page H02/lawyer
sue, small claims, take to court, sue someone, collect a judgment, won in court, judgment > H02/small-claims H02/money
sued, being sued, served papers, lawsuit, summons, court papers > H02/dates H02/find-help H02/file
court, court date, hearing, judge, missed court > H02/dates H02/court-day H02/lookup
ticket, speeding ticket, parking ticket, traffic ticket, fight a ticket > H02/ticket
jury, jury duty, jury summons > H02/jury
restraining order, protective order, order of protection > H02/order L04/unsafe
abuse, abusive, domestic violence, hits me, scared of my husband, afraid of my, unsafe at home, stalking > L04/unsafe H02/order H02/safe
mediation, settle out of court, settlement offer > H02/mediation H02/settle
immigration, visa, green card, citizenship, asylum, uscis, work permit, naturalization > H02/immigration E05/helper
evidence, proof, prove it, screenshots > H02/proof E05/write-down
estate, probate, executor, executor of > H03/executor H03/worth
will, wills, make a will, write a will, trust, living trust, last will > H03/will-trust H03/ready H03/packet
power of attorney, healthcare proxy, living will, advance directive, dnr, end of life > H03/care H03/sign H03/ready
someone died, passed away, died, death, mom died, dad died, husband died, funeral, burial, cremation, obituary > H03/after-death x-life-someone-dies H03/certificates
death certificate > H03/certificates
inherit, inheritance, inherited, heirs, who gets what, heirloom, heirlooms > H03/heirs H03/keepsakes G03/heirs
who would take my kids, guardian, guardian for my kids > H03/guardians
funeral wishes, my own funeral, plan my funeral > H03/service
if something happens to me, in case i die, letter to my kids > H03/book H03/card H03/later-letter
accounts after death, facebook after death, digital accounts > H03/digital H03/tell

trip, vacation, travel, traveling, itinerary, getaway > I01/trip I01/ready I01/ideas
flight, flights, airport, airplane, plane, boarding, tsa, carry on > I01/fly I01/rights
flight canceled, delayed flight, missed connection, lost luggage, lost bag, bumped > I01/rights
packing, what to pack, suitcase, packing list > I01/pack G03/pack
hotel, hotels, airbnb, place to stay, motel > I01/stay
road trip, driving to, long drive > I01/drive C06/car-ride
trip cost, travel budget, cost of the trip, how much will the trip > I01/budget
group trip, trip with friends, pick dates, dates work > I01/vote I01/split
travel abroad, foreign, currency, exchange rate, customs, international trip > I01/land I01/ready L03/travel
bus, train, subway, transit, bus schedule, bus fare, next bus > I01/transit
toll, tolls, parking pass, unpaid toll > I01/passes L04/scam
something to do, things to do, weekend, bored, fun this weekend, saturday, activities, day out > I02/weekend I02/three I02/cheap
restaurant, restaurants, eat out, eating out, takeout, where to eat, breakfast place, lunch place, pizza > I02/eat I02/tables
events near me, festival, fair, what's going on, happening this weekend, show tickets, tickets > I02/near I03/whats-on I02/ticket
date night, romantic, anniversary plans, date ideas > I02/together
park, parks, playground, picnic > I02/parks
museum, zoo, aquarium tickets > I02/cheap I02/pay D04/days
wheelchair accessible, accessible, can we get in, ramp > I02/access I02/works I01/access
out late, walk home, safe at night, going out > I02/safe
staycation, stay home vacation > I02/stay
visitors, show them around, out of town guests > I02/guests
history, local history, old photos of town, history of my house, who lived here > I04/house I04/here I04/then-now
cemetery, grave, graves, gravestone, buried > I04/graves
old letters, old photos, preserve, scan old photos, family photos > I04/preserve I04/type-it K04/photos
weather, forecast, rain, going to rain, rain tomorrow, hot today, cold today > I05/now I05/forecast
storm, tornado, hurricane, warning, storm coming, severe weather, flood warning > I05/warnings I05/storm I05/plan-kit
power is out, power out, lost power, outage, blackout, no electricity > I05/outage F02/power-cut L01/dark
emergency kit, go bag, prepare for a storm, prepper, evacuate, evacuation, emergency plan > I05/plan-kit I05/hazards
storm damage, tree fell, after the storm, hail damage, roof damage > I05/after-storm D06/claim E06/disaster
heat wave, extreme heat, too hot, too cold, wind chill > I05/limits I05/warnings
earthquake, wildfire, smoke, smoky, air quality, fire near me > I05/nearby I05/air J01/quakes
pollen, allergies outside, hay fever > I05/air J04/pollen
eclipse, stars, meteor shower, moon, sunset, sunrise, northern lights, planets > I05/sky J01/dark

hike, hiking, trail, trails > J01/find-trail J01/plan J01/before
camp, camping, campsite, tent, campground > J01/camp J01/pack
fishing, fish, fishing license, caught a fish > J01/fish-rules J01/fish J01/eat
hunting license, season dates > J01/fish-rules
beach, tide, tides, rip current, ocean, swimming in the lake, swim in the river > J01/beach J01/tides J01/water-now J06/bloom
walk on ice, ice thick, ice fishing, frozen lake > J01/ice
kayak, canoe, paddle, boating > J01/float J01/water-now
rock, rocks, crystal, fossil, gem, geode, mineral > J01/rock J01/add-find
climbing, rock climbing, cave, caving, scuba, diving > J01/climb J01/cave J01/dive
lost in the woods, compass, tell someone where i'm going > J01/plan J01/before
wild animal, bear, coyote, snake, raccoon, fox, deer, bobcat, skunk > J03/danger J03/animal J03/bite
injured animal, baby bird, hurt bird, injured bird, orphaned, baby squirrel, baby bunny > J03/rescue
bird feeder, birds, bird watching, birding, what bird > J03/animal J03/targets J03/life J03/yard
bug, insect, spider, beetle, what bug > J03/bug
bite, bitten, stung, sting, dog bite, bat, snake bite, spider bite, wasp > J03/bite F05/first-aid
tick, ticks, lyme, mosquito, mosquitoes > J06/tick J06/bites
droppings, tracks, footprints, paw print, scat > J03/signs
garden, gardening, vegetables, plant tomatoes, when to plant, raised bed, planting > J04/now J04/bed J04/frost
houseplant, plant, plants, water my plants, plant dying, yellow leaves, brown leaves, wilting, drooping > J04/wrong J04/care J04/light
lawn, grass, mow, weeds, dandelions, reseed > J04/lawn
tree, trees, dead branch, prune > J04/tree
compost, composting > J04/compost J06/soil
soil, fertilizer, soil test > J04/soil
poison ivy, poison oak, poisonous plant, toxic plant > J04/toxic J04/what
plant name, what plant, identify a plant, what flower > J04/what
frost, freeze tonight, first frost > J04/frost
seeds, start seeds, seedlings > J04/seeds J04/now
mushroom, mushrooms, toadstool, fungus > J05/key J05/never J05/ate
sourdough, starter, bread, bake bread, baking > J05/starter J05/bread
kombucha, pickles, ferment, fermenting, brew beer, sauerkraut > J05/brew
algae, green water, pond, scum on the lake > J06/bloom J06/tank
microscope, bacteria, germs > J06/key J06/size

news feed, rss, feeds, follow a site, follow a website, blog > K01/follow K01/queue K01/for-us
save an article, read later, save a page > K01/keep K01/queue
website changes, tell me when a page changes, watch a page > K01/page-watch
calendar, schedule, busy, this week, what's happening, plans > K02/days K02/quick x-calendar
schedule conflict, double booked, overlap, two things at once > K02/clashes G02/week
find a time, time to meet, when is everyone free > K02/find
when to leave, how early, be on time, always late, running late > K02/leave K02/buffers
birthday, birthdays, anniversary, forgot her birthday > K02/birthdays K02/countdown
birthday party, party, throw a party, host, hosting, baby shower, graduation party, guest list, invite, invitations, rsvp > K02/host K02/day-of K02/seats
holiday, holidays, days off this year, long weekend > K02/holidays
reminder, remind me, reminders, don't forget, keep forgetting, forgot > x-reminders K03/capture K03/when-then
to do list, to-do, tasks, task, to do today, get things done, organized, get organized > K03/now K03/plan K03/capture
errands, errand, run errands > K03/errands
project, big project, plan a project, break down > K03/break K03/template
habit, habits, streak, new habit > K03/check K03/goal
goal, goals, new year's resolution, resolution > K03/goal
delegate, nag, ask my husband to, ask him again > K03/nudge K03/hand
diary, journal, journaling, write about my day > K04/write K04/prompt
notes, note, jot down, write down > K04/note
meeting notes, minutes > K04/meeting
memories, photos, photo album, pictures > K04/photos K04/photo K04/on-this-day
hard decision, big decision, decide, can't decide, choose between, pros and cons > K05/decide K05/pick K04/decided
checklist, list, make a list, shared list > K05/add K05/ready K05/columns
tally, count things, counter, keep count > K05/tally
documents, paperwork, papers, important papers, file, files, scan, organize papers > K06/find K06/pile K06/file-it K06/snap
emergency folder, grab and go, important documents in a fire > K06/emergency
expires, expiring, about to expire, renew, renewal > K06/expiring x-reminders
fill out a form, fill in a form, form, sign a pdf, sign a document, pdf > K06/fill K06/black-out
send documents, send papers, copies of > K06/packet K06/black-out
contact, contacts, phone numbers, address book, phone number > K07/remember-who K07/bring-in x-people
keep in touch, stay in touch, old friend, lost touch, haven't talked, reconnect > K07/week K07/log A03/reach
forget names, his name, her name, who was that > K07/remember-who K07/before
christmas cards, holiday cards, greeting cards, address labels, thank you notes, thank you cards > K07/cards K07/labels
first date, online dating, dating, dating app > K07/date L04/scam
sympathy, what to say, condolences, friend in the hospital, friend is sick, what do i say to > K07/kind K07/like

computer, laptop, pc, desktop, tablet, device, devices > L01/fix L01/health
phone broken, cracked screen, broken screen, dropped my phone, phone in water, wet phone, charging port, won't charge, won't turn on > L01/fix L01/repair-or L01/repair-guide
slow computer, computer slow, frozen, freezes, freezing up, crashing, keeps crashing, laggy, virus, popup, pop ups, malware > L01/bench L01/fix L04/clicked
printer, won't print, printing, scanner > L01/fix
storage full, out of storage, phone full, no space, free up space > L01/health L01/how-to
lost phone, stolen phone, lost my phone, stolen laptop, find my phone > L01/lost
back up, backup, lost my photos, save my photos, external drive > L01/backups x-backup
new phone, new computer, set up, switch phones, transfer to new phone, upgrade > L01/new-device L02/reinstall L02/switch
old phone, get rid of computer, wipe, sell my phone, recycle electronics > L01/let-go
battery, battery dies, battery drain, batteries > L01/health L01/batteries L01/parts
bigger text, hard to see, large print, can't read the screen, small print, too small > L01/easier x-themes
how do i, screenshot, take a screenshot, change my ringtone, block a number, teach me my phone > L01/how-to
tech support, help grandma with her phone, parents phone, help with computer > L01/family-help L01/call-me
cable, hdmi, usb, charger, adapter, which cord > L01/cables
app, apps, app not working, app crashes, app won't open, website down, site down, is it down, not loading, gmail, email not working > L02/status L02/app-help
update, updates, software update, windows update, new version > L02/updates L02/before-update L02/can-it
app permissions, app tracking me, location tracking, listening to me > L02/permissions L04/privacy
app for, what app, best app > L02/which-app
artificial intelligence, chatbot, ai > L02/ai-tools
app for kids, app safe for my kid, kid wants an app > L02/kids-app L03/kids
website, my website, domain, web page > L02/site L03/records
code, coding, programming, github, terminal, command line > L02/command L02/project B02/find-course
wifi, wi-fi, internet, slow internet, slow wifi, router, modem, no internet, keeps dropping, buffering > L03/wrong L03/slow L03/speed-here
internet out, internet down, wifi down, wifi not working > L03/outage L03/wrong
dead spot, weak signal, wifi upstairs, doesn't reach > L03/dead-spots
internet bill, internet provider, cheaper internet, internet plan > G01/internet L03/speed L03/kit
wifi password, wi-fi password, network name > L03/guest-card
cell phone plan, phone bill, phone plan, cheaper phone, cell service, no bars, no signal, carrier, verizon > L03/mobile L03/signal
roaming, phone overseas, data abroad, sim card, esim > L03/travel
parental controls, kid safe internet, block websites, online safety for kids, what my kid sees > L03/kids L02/kids-app L04/family
public wifi, hotel wifi, airport wifi > L03/public
scam, scams, scammer, scammed, fraud, suspicious, phishing, fake, too good to be true, weird text, strange call, is this legit, gift card scam, bail money, bail, sent money to > L04/scam L04/clicked L04/current
clicked a link, clicked on a link, opened an attachment, gave them my, gave my card number > L04/clicked L04/scam
hacked, someone logged in, got into my account, account taken over, can't log in, locked out of my account, locked out of email > L04/hacked L04/recovery
data breach, breach, leaked, my info was leaked > L04/breach L04/leaked
password, passwords, forgot my password, password manager, passkey, two factor, 2fa, two-step, verification code > L04/leaked L04/two-step L04/recovery
spam, spam calls, robocalls, telemarketers, unwanted calls, junk email > L04/aliases L04/brokers L04/number L04/scam
privacy, remove my info, take my address off, online presence, people search > L04/brokers L04/privacy
close an account, delete my facebook, delete my account, old accounts > L04/close
sim swap, phone number hijacked > L04/number
apple, apples, banana, bananas, grapes, strawberries, blueberries, raspberries, watermelon, mango, lemons, limes, peaches, pears, cherries, pineapple, avocado, fruit > F02/in-season F02/use-soon
tomato, tomatoes, cucumber, cucumbers, zucchini, squash, pepper, peppers, lettuce, spinach, kale, broccoli, carrots, onions, potatoes, corn, beans, peas, pumpkin, pumpkins, cabbage, celery, veggies, vegetable, basil, herbs > J04/now J04/harvest F02/use-soon
burger, burgers, fries, taco, tacos, pizza, sandwich, burrito, nachos, sushi, pasta, spaghetti, lasagna, soup, stew, salad, casserole, noodles, ramen, meatloaf, chili, curry, steak, wings, hot dog, omelet, pancakes, oatmeal, cereal > F02/log-it F02/the-week F02/cook-with-what-i-have
chicken, beef, pork, ham, bacon, sausage, salmon, tuna, shrimp, meat, hamburger, ground beef, ribs, deli meat > F02/safe-food F02/good-price
milk, butter, cheese, yogurt, cream, sour cream, mayo, flour, rice, sugar, oil, bread, cream cheese > F02/scale-and-swap F02/shopping-list F02/safe-food
cookies, cake, pie, brownies, cupcakes, muffins, dessert, ice cream, candy, chocolate, frosting > F02/recipe-book F02/cook-with-a-kid
coffee, tea, soda, espresso, energy drink, latte, juice > F02/drinks F07/caffeine
beer, wine, whiskey, vodka, liquor, cocktail, booze, drunk, hangover > F06/craving F07/caffeine F06/recovery
almonds, cashews, walnuts, shellfish, soy, wheat, sesame, eggs allergy, milk allergy, vegan, vegetarian, kosher, halal, keto > F02/check-a-dish F02/allergy-card
arm, leg, shoulder, knee, ankle, wrist, elbow, hip, neck, foot, toe, finger, hand, heel, thigh, calf, hamstring, groin > F03/sore-spot F05/log-symptom
stomach, belly, chest, throat, ear, nose, lungs, kidney, liver, bladder, gallbladder, thyroid, tonsils, appendix, heart > F05/log-symptom F05/condition-page
migraine, headaches, nausea, nauseous, chills, vomit, constipated, constipation, cramp, itch, swelling, swollen, hives, numb, tingling, dizziness, runny nose, congestion, puke, puking, threw up, aches > F05/log-symptom F05/find-care
diabetic, epilepsy, crohns, colitis, ibs, fibromyalgia, parkinsons, ms, multiple sclerosis, heart failure, heart disease, afib, anemia, gout, psoriasis, celiac disease, glaucoma, osteoporosis, sickle cell, endometriosis, pcos, long covid > F05/condition-page x-life-new-diagnosis F05/trials
ibuprofen, advil, aspirin, tylenol, acetaminophen, aleve, benadryl, zyrtec, claritin, antibiotic, antibiotics, amoxicillin, metformin, lisinopril, statin, prednisone, antihistamine, cough syrup, painkiller, painkillers, melatonin > F05/label-check F05/can-i-take-another F05/todays-doses
zoloft, prozac, lexapro, antidepressant, antidepressants, xanax, adderall, ritalin, lithium, bipolar, ptsd, ocd > F06/mood-meds F06/therapy
stitches, x-ray, broken bone, broken arm, fracture, cast, infected, infection, concussed, bruise, wound, gash > F05/find-care F05/first-aid
cardiologist, dermatologist, pediatrician, gynecologist, neurologist, specialist, surgeon, nurse, oncologist, urologist, obgyn > F05/clinician-page F05/before-visit F05/book-a-visit
measles, chickenpox, mmr, hpv, shingles, polio, covid shot, pneumonia shot, whooping cough > F05/shot-record F05/whats-due
hamster, gerbil, parrot, parakeet, ferret, goldfish, betta, gecko, bearded dragon, iguana, tortoise, frog, hermit crab, pet snake > G05/tank G05/safe G05/adopt
labrador, poodle, beagle, pit bull, retriever, bulldog, chihuahua, kitty, pup, doggy, mutt, terrier, shepherd, husky, siamese, tabby > G05 G05/first
horse, horses, cow, cows, goat, goats, pig, sheep, duck, ducks, rooster, chicken coop, quail, turkey hens > G05/flock E07/can
wolf, wolves, elk, moose, mountain lion, cougar, alligator, rattlesnake, copperhead, badger, porcupine, opossum, possum, beaver, otter, weasel, coyotes, bears, snakes > J03/danger J03/animal J03/near
squirrel, squirrels, chipmunk, groundhog, gopher, mole in yard, vole, armadillo, rabbits, deer eating > J03/yard J03/animal
hawk, eagle, owl, hummingbird, hummingbirds, cardinal, robin, robins, woodpecker, crow, crows, blue jay, goose, geese, heron, finch, sparrow, warbler, falcon, vulture, osprey, pigeon > J03/log J03/animal J03/life
moth, moths, butterfly, butterflies, caterpillar, dragonfly, cicada, firefly, ladybug, centipede, silverfish, gnats, fruit flies, flies, stink bug, earwig, wasp nest, hornet, hornets, black widow, brown recluse, bedbug, termite, weevil > J03/bug J03/bite
trout, bass, catfish, walleye, pike, perch, crappie, bluegill, carp, bait, lure, fishing pole, fly fishing > J01/fish J01/fish-rules J01/eat
whale, whales, dolphin, seal, seals, shark, sharks, jellyfish, octopus, crab, crabs, sea turtle, starfish, manatee > J03/near J01/beach J06/seaweed
oak, maple, pine, birch, elm, willow, spruce, cedar, sapling, branch, branches, stump, limb > J04/tree J04/what
rose, roses, tulip, tulips, daffodil, daffodils, lily, lilies, orchid, orchids, hydrangea, sunflower, daisy, peony, lavender, azalea, flower, flowers, wildflower, wildflowers > J04/bloom J04/what J04/wrong
fern, succulent, succulents, cactus, aloe, monstera, pothos, ivy, philodendron, snake plant, spider plant, basil plant > J04/care J04/light J04/wrong
morel, morels, chanterelle, chanterelles, oyster mushroom, puffball, shiitake, truffle, porcini, death cap > J05/key J05/season J05/pairs
quartz, agate, granite, limestone, amethyst, obsidian, geodes, arrowhead, meteorite, gemstone, pyrite, slate, shell, shells, sea glass > J01/rock J01/add-find
sofa, recliner, chair, chairs, table, desk, dresser, bookshelf, mattress, bed frame, lamp, rug, cabinet, bench seat > D08/compare G01/plan G03/sell D05/where
screwdriver, hammer, drill, saw, ladder, wrench, lawnmower, mower, power washer, pressure washer, chainsaw, toolbox, nails, screws, bolts, tape measure > G03/lending I03/borrow G03/parts
jacket, coat, dress, suit, jeans, sweater, boots, shoes, sneakers, shirt, socks, hat, gloves, purse, handbag, watch, sunglasses > G03/closet G03/care D08:sizes I05/wear
necklace, ring, earrings, bracelet, jewelry, diamond, wedding ring, pearls, china, silverware > D06/things H03/keepsakes G03/value
blender, air fryer, toaster, instant pot, slow cooker, coffee maker, vacuum, mixer, grill, espresso machine > D08/compare G03/repair G01/manual
toyota, honda, ford, chevy, chevrolet, nissan, hyundai, kia, subaru, jeep, bmw, tesla, volkswagen, mazda, camry, civic, corolla, minivan, pickup truck, sedan, prius > G06 G06/ideas G06/compare G06/recalls
alternator, transmission, radiator, muffler, spark plugs, catalytic converter, timing belt, starter motor, shocks, struts, brake pads, windshield, wipers, headlight, headlights, bumper, dent, exhaust, clutch, axle, fuel pump > G06/fair-price G06/shop-sheet G06/diy
amazon, walmart, target, costco, best buy, home depot, ikea, kohls, macys, ebay, temu, shein > D08/returns D08/parcel D08/prices
netflix, hulu, disney plus, hbo, max, paramount, peacock, prime video, apple tv, youtube tv, sling, roku, fire stick > C10/services C10/leaving C10/pause D02/cancel
facebook, instagram, tiktok, snapchat, twitter, reddit, whatsapp, discord, social media, pinterest, telegram, messenger > L04/privacy L04/close F06/enough L02/kids-app
venmo, zelle, cash app, paypal, apple pay, western union, wire transfer, crypto wallet, moneygram > L04/scam D01/first-aid D02/settle
iphone, android, samsung, pixel, ipad, galaxy, macbook, chromebook, imac, kindle, airpods, smartwatch, apple watch, headphones, earbuds, dell, hp > L01/how-to L01/fix L01/new-device
excel, word, powerpoint, google docs, google drive, dropbox, onedrive, outlook, zoom, teams, photoshop, icloud, chrome, safari, firefox, acrobat, office, notion > L02/app-help L02/which-app L02/status L02/shortcuts
windows, macos, linux, ios, operating system, mac > L02/systems L02/can-it L02/before-update L02/switch
alexa, google home, siri, ring doorbell, nest, smart plug, smart bulb, smart tv, homekit > L03/smart G01/smart L04/privacy
comcast, xfinity, spectrum, att, at&t, tmobile, t-mobile, mint mobile, cricket wireless, fios, starlink > L03/mobile D02/negotiate G01/internet L03/outage
bluetooth, keyboard, mouse pad, monitor, speaker, speakers, webcam, microphone, charging, power button, touchscreen, trackpad > L01/fix L01/cables
geico, progressive, state farm, allstate, aflac, blue cross, aetna, cigna, humana, unitedhealthcare, kaiser > D06/card D06/compare D06/company
chase, wells fargo, bank of america, citibank, capital one, ally, discover card, amex, visa card, mastercard > D01/balances D01/fees D03/right-card
stephen king, harry potter, tolkien, gatsby, shakespeare, dickens, jane austen, agatha christie, dr seuss, hunger games, twilight, to kill a mockingbird, romance novel, mystery novel, thriller, sci fi, memoir, biography, poetry > C03/next C03/series C03/authors C03/assigned
star wars, marvel, batman, spiderman, avengers, pixar, disney movie, james bond, jurassic park, horror movie, rom com, action movie, documentary, titanic, godfather > C04/order C04/tonight C04/log C04/services
friends, the office, game of thrones, stranger things, breaking bad, grey's anatomy, seinfeld, the bear, sitcom, soap opera, reality show, cartoon, cartoons, bluey, anime > C10/next C10/coming C10/kids C10/recap
taylor swift, beyonce, drake, beatles, billie eilish, metallica, bruce springsteen, eminem, adele, rihanna, u2, pearl jam, dolly parton, coldplay, kendrick, singer, rapper, band, bands, jazz, country music, rap, classical > C05/shows C05/friday C05/connect C05/live
coachella, bonnaroo, lollapalooza, glastonbury, music festival, burning man > C05/festival
cello, trumpet, flute, saxophone, ukulele, banjo, bass guitar, clarinet, keyboard lessons, harmonica, drum set, scales, recital > C05/practice C05/care C05/chords
hamilton, wicked, lion king, phantom, les mis, cats musical, nutcracker, rent musical > C11/to-see C11/cheap C11/went
monopoly, scrabble, chess, catan, uno, checkers, clue, risk, dungeons and dragons, rummy, yahtzee, dominoes, charades, jenga, euchre, hearts, spades, solitaire > C01/tonight C01/rules C01/quick C01/score-keeper
minecraft, fortnite, zelda, mario, pokemon game, call of duty, elden ring, animal crossing, madden, cyberpunk, baldurs gate, roblox, stardew valley, halo, grand theft auto, skyrim > C01/log-game C01/kid-time C01/time-left C01/can-it-run C01/refund
pokemon, charizard, magic cards, yugioh, funko, beanie babies, action figures, legos, lego, dolls, barbie dolls, hot wheels, sports cards, vinyl figures, model trains, model kit > C02/worth C02/trade C02/gaps C02/have-it
candles, soap making, resin, pottery, painting, watercolor, sketching, embroidery, cross stitch, scrapbook, scrapbooking, origami, calligraphy, leather, beading, wood carving, macrame, clay, sculpture, drawing > C02/made-cost C02/new-hobby C02/space C02/gallery
lakers, yankees, cowboys, patriots, packers, red sox, warriors, steelers, dodgers, cubs, bulls, celtics, eagles game, chiefs, nba, nfl, mlb, nhl, ncaa, wnba, mls, football, baseball, basketball, hockey, soccer game > C08/scores C08/watch C08/my-teams
olympics, world cup, super bowl, march madness, wimbledon, world series, stanley cup, kentucky derby, tour de france, boston marathon, playoffs, finals game > C08/big-event C08/party-sheet C08/watch
soccer, tennis, volleyball, lacrosse, softball, gymnastics, wrestling, karate, cricket, rugby, pickleball, bowling, frisbee, track meet, swim meet, cheerleading, ballet class > C08/kid-team C08/rules C08/find-game G02/activities
pushups, situps, planks, deadlift, burpees, lunges, curls, pullups, treadmill, elliptical, rowing machine, dumbbells, kettlebell, crossfit, zumba, spin class, jog, jogging, jogged, swim laps, cardio > F03/log-it F03/find-exercise F03/next-weights
algebra, geometry, calculus, biology, chemistry, physics, history class, english class, spanish class, statistics, geography, civics, science class, bio, chem, trig, economics > B02/running-grade B02/find-course B01/my-school B02/study
english, spanish, french, german, japanese, chinese, mandarin, italian, korean, portuguese, arabic, russian, sign language, language > B02:cards B02/words E05/languages
harvard, yale, ohio state, state university, fraternity, sorority, freshman, sophomore, junior year, senior year, dean, dorm, dorms, campus tour > B01/compare-colleges G04/starter B01/my-school
electrician job, welder, welding, plumbing, carpenter, carpentry, truck driver, truck driving, cashier, waitress, waiter, bartender, cook job, janitor, cleaner, warehouse, security guard, teacher job, nursing, paralegal, coding job, receptionist, barista, landscaper, roofer job, mechanic job > A04/search A04/jobfacts A04/training A01/pay-fair
denver, austin, chicago, new york, los angeles, seattle, boston, atlanta, phoenix, portland, dallas, miami, nashville, raleigh, texas, florida, california, ohio, georgia, arizona, colorado, carolina, tennessee, oregon, michigan, city or, versus city > G04/cities E07/compare I05/trip-weather E05/differs
rome, paris, london, tokyo, japan, italy, france, spain, mexico, canada, europe, germany, ireland, greece, hawaii, cancun, caribbean, cruise, disney, disney world, las vegas, yellowstone, grand canyon > I01/trip I01/days I01/land I01/ideas
euros, pesos, yen, pounds sterling, visa on arrival, embassy, foreign language phrases, passport control > I01/land I01/card
christmas, thanksgiving dinner, halloween, new year's eve, fourth of july, mothers day, fathers day, valentines, birthday cake, memorial day, labor day > K02/holidays G02/tradition D08/gifts K02/host
monday, tuesday, wednesday, thursday, friday, saturday, sunday, noon, 3pm, oclock > K02/quick K02/days
democrat, democrats, republican, republicans, liberal, conservative, socialist, president, white house, supreme court, tariffs, border, inflation policy, taxes on the rich, welfare reform, gun laws, climate change, healthcare debate > E03/issue E03/both-sides E03/parties E07/rulings
fox news, cnn, msnbc, npr, new york times, headline, headlines, journalist, newspaper, reporter > E03/same-story E03/news-diet K01/read K01/page
marijuana, weed, cannabis, fireworks, guns, gun, bonfire, burn leaves, drone, raw milk, tattoo, vaping > E07/can E07/compare E07/travel E05/differs
fema, irs, epa, fbi, ftc, fda, osha, usda, hud, cdc, medicare office, social security office, va, tsa agency > E04/agency E04/numbers E04/is-it-real E07/comment
felon, probation, parole, jail, prison, dui, dwi, misdemeanor, warrant, bond, bail hearing, inmate, juvenile > H02/sealing H02/lookup A04/fair H02/file
stroller, crib, car seat baby, high chair, pacifier, formula, swaddle, onesie, nursery, nap time, tummy time, crawling, crawl, first tooth, potty > G02/baby G02/milestones G02/growth
wheelchair ramp, scooter, blind, deaf, autism, autistic, down syndrome, low vision, stairs, elevator, disabled, handicapped, mobility > I02/access E05/accommodation F05/access-card
dialysis, chemo, chemotherapy, radiation, transplant, pacemaker, stent, iv, catheter, colostomy, feeding tube > F05/condition-page I03/rides F05/surgery-planner
uber, lyft, taxi, doordash, instacart, rideshare, grubhub, delivery driver, airbnb host, etsy shop, my shop, my store, my truck business > D09/books D09/mileage A01/worth
raccoons, skunk, skunks, bats in attic, bird in the house, mouse in the house, snake in the house, animal in the attic > J03/yard J03/danger I03/who-to-call
blizzard, ice storm, sleet, snowstorm, hailstorm, thunder, thunderstorm, lightning, windy, fog, foggy, humidity, humid, drizzle, tropical storm, icy, sunny, cloudy, chilly > I05/forecast I05/now I05/warnings I05/drive
library of congress, census records, archives, historian, historical society, landmark, monument, old mill, old building, downtown, main street, railroad, native american, tribe, settlers, pioneers > I04/here I04/then-now I04/events I04/nations
kids show, kids movie, show ok for, movie ok for, age rating, age appropriate, too scary, parents guide, okay for kids > C04/ready C04/tonight C04/vote
rental inspection, landlord inspection, move in inspection, move out inspection, walk through, walkthrough, condition report > G04/deposit G04/tour E05/tenant G01/lease
employment verification, verify employment, proof of employment, proof of work, worked there > A02/pay-history A02/employer A02/import
open early, open late, hours, open now, open on sunday, what time does, closing time, opening time > I02/eat I03/shops
trivia, trivia night, quiz night, pub quiz, general knowledge > C01/tonight B03/weekly-quiz B03/look-up
drinks too much, drinking too much, drunk every night, always drunk, addicted, addiction, using drugs, hooked on > F06/loved-one F06/recovery F06/craving
someone owes me, he owes me, she owes me, they owe me, friend owes, never paid me back, wont pay me back > D03/lent D02/settle
`;
/** [{ says: ['renter', ...], to: ['t-E05--tenant', ...] }], in the order written. */
export const CONCEPTS = LINES.split('\n').filter((l) => l.includes('>')).map((l) => { const [a, b] = l.split(' > '); return { says: a.split(',').map((x) => x.trim()).filter(Boolean), to: b.trim().split(/\s+/).map((x) => (x.startsWith('x-') ? x : x.includes('/') ? `t-${x.replace('/', '--')}` : x.includes(':') ? `m-${x.replace(':', '--')}` : `m-${x}`)) }; });
