// How people say it: for every tool, a few of the ways someone would ask for it out loud, slang, brand names and all. Never shown, only matched.
// A module code on its own line, then "tool: phrase, phrase". find.js reads them with the tool's own words. Written for Seymour by hand.
const LINES = `
A01
job-glance: my job details, my manager's name, my badge number, my pay rate, when did i start here, employee number, work phone number
clock: im at work now, just got to work, off work now, starting my break, forgot to clock out, forgot to punch in, heading home from work
visits: at a client's house, client visit hours, home visit started, home health visit, evv, log my visits
week: how many hours this week, what will i get paid this week, too many days in a row, back to back shifts, hours between shifts, how much will my check be
extra-shift: pick up a shift, cover a shift, asked me to cover, coworker wants me to cover, work saturday for someone, is overtime worth it, come in on my day off
hours: worked over forty hours, paid straight time, worked through lunch, off the clock, 45 hours no overtime
stub-check: whats this deduction, taken out of my check, my check is less than usual, wrong hours on check, net pay smaller, payday was light
pay-fair: is this good pay, dollars an hour any good, hourly rate for this job, coworker makes more than me, new hire makes more, what do nurses make here
raise-case: how to ask for more money, havent had a raise in years, convince boss i deserve more, cost of living raise
worth: real hourly pay after gas and commute, total compensation, what do i really make, is this job worth it
commute: gas to get to work, how long is my drive to work, cost of driving to work, moving farther from work
time-off: how much vacation do i have, use or lose vacation, take friday off, how many sick days left, plan my vacation days, accrued hours
left-behind: free money from work, perks at my job, tuition reimbursement, does my job offer, employee discount, gym money from work, hsa match
enroll: pick benefits by friday, which plan at work, benefits window closes, fsa or hsa, change my benefits
owed: boss shorted me, didnt pay my overtime, still waiting on expense money, last check never came, boss owes me, stole my tips
miles: drove for work today, mileage between clients, business trip in my car, drove my own car to the job site
review-prep: my review is tomorrow, what did i do this year, yearly review at work, self evaluation, brag about my work
one-on-one: talk to my manager tomorrow, check in with boss, weekly meeting with my supervisor, what to bring up with my boss
credits: how many ceus left, license credits, nursing credits due, hours for my license, renew my cna
who: who handles payroll, who do i ask at work, who does what, new coworkers names, org chart
handover: someone covering for me, training my replacement, notes for whoever takes over, cover my work while im gone
rights: can my boss do that, do i get a break, can they change my schedule, can they make me stay late, legal lunch break, minors working hours, break on an 8 hour shift, am i owed a break, do i get a lunch break
warning: got a write up i disagree with, boss gave me a warning, called into hr, unfair write up, sign the write up
incident: coworker keeps touching me, manager screams at us, racist comment at work, write down what happened at work, unsafe at work, reported my boss
burnout: dread going to work, cant take this job anymore, crying before work, so done with work, sick of my job
laid-off: they cut my position, plant is closing, got canned, let me go today, sign the severance, walked me out
new-job: i got the job, start monday, first day paperwork, new hire forms, what to bring first day, w4 and i9
first-90: probation period, new at work how to do well, first months at a new job, make a good impression at work
leaving: how to quit, two weeks notice letter, putting in my notice, exit interview, last day at work, what to do before i quit
A02
resume: make a resume, need a cv, update my resume, one page resume, print my resume, write my resume for me, build a resume
first-resume: never had a job before, teen first job, no experience resume, resume for my son, first job ever
federal: usajobs, government job resume, federal job application, apply for a post office job
check: is my resume any good, why does nobody call me back, fix my resume, look over my resume, typos in my resume, resume keeps getting rejected
truth: ai rewrote my resume, resume exaggerates, did the rewrite make things up, chatgpt resume
copy: paste into job application, online application wants dates, fill out the application again, same questions every application
ten-years: list every job for ten years, all my old addresses, security clearance form, every place ive worked, background form, background check jobs and addresses
references: list of references, three references, who can vouch for me, people to put down as references
done: what did i accomplish, my achievements, list my wins, forgot what i did last year, things im proud of at work
stories: tell me about a time, star answers, examples for interview, time i failed, difficult coworker question, biggest weakness
skills: prove i can do it, what am i good at, show my skills, list of my skills, do i really know excel
gaps: explain years not working, took time off to raise kids, hole in my work history, was in prison years, out of work since, time out for illness
portfolio: samples of my work, show my work to employers, page of my projects, work samples online
cite: list my awards, employee of the month, publications, how to list an award
year: my work year, what i did at work this year, look back on my career, twenty years of work
pay-history: what did i used to make, my old salary, how has my pay changed, past raises, what i earned at my last job
employer: old company went out of business, company got bought, company changed names, my old job is closed, who has my records now
import: upload my old resume, bring in my resume, read my resume file, copy my linkedin history
renew: license about to expire, renew my cosmetology license, renew my certification, my cdl expires, teaching license renewal
A03
reach: who should i catch up with for work, old coworkers, havent talked to old boss, stay in touch with coworkers, professional contacts
who: know anyone at the hospital, who do i know that works there, friend at that company, anyone work at, connection inside the company
thanks: thank someone who helped me get the job, owe someone a thank you, thank my references, who helped me
give: how can i help my contacts, return the favor, do something nice for a coworker, share a job lead
news: someone i know got promoted, congratulate a colleague, contact changed jobs, who moved to a new job
clients-due: client hasnt been in, who needs a touch up, regulars i havent seen, overdue customers, rebook a client, add a client
draft: what do i say to an old colleague, message to reconnect, write to someone i havent talked to, ask for a favor nicely, cold email, wedding toast, write a toast, toast for my brother, best man speech
intro: introduced me to, someone connected us, thank for the introduction, follow up with someone i was introduced to
reference: tell my reference what to say, someone is calling my reference, help my reference, prep my old boss for a call
log: ran into an old coworker, talked to someone from work, had lunch with a contact, write down what we talked about
event: going to a mixer, at a conference right now, who did i meet, remember names at an event, job fair today, name tags
scan: got a business card, stack of business cards, type in a card, photo of a business card
mentor: coffee with my mentor, meeting with my mentor, questions for a mentor, find a mentor
recruiter: recruiter wants my resume, recruiter wants to submit me, recruiter called, temp agency wants to send me
circles: group my contacts, sort contacts, who are my close contacts, organize my network
map: who knows who, how are my contacts connected, picture of my network, who can introduce me
profiles: update my linkedin, my profile is out of date, old job on my profile, profile photo
card: share my number and email, qr code with my contact info, give someone my info, digital business card
members: association dues, professional membership, union dues worth it, renew my membership in the association
events: meetups for my field, workshops near me, trade events, where do people in my field meet
chat: coffee with someone in my field, informational interview, fifteen minutes with someone, questions to ask about their job
linkedin: download linkedin connections, import linkedin, linkedin csv
A04
search: any new jobs, search jobs, warehouse jobs, part time jobs, remote jobs, welder jobs, cleaner jobs, jobs hiring now, second job
reader: paste a job ad, what does this job want, read this job listing, job ad doesnt say the pay, long job posting
scam: job wants my bank info, they want me to buy gift cards, job sent me a check, hired without an interview, pay for training up front, is this employer real, too good job
fit: am i qualified, should i apply, dont meet all the requirements, do i have the skills for this job
follow: want to work there someday, watch a company, tell me when they hire, dream company
kit: everything for this application, apply today, get my application ready, what do i send
letter: write a cover letter, letter to go with my resume, why i want this job, introduce myself to an employer
two-languages: job message in spanish, english for a job, ask about a job in spanish, no hablo ingles trabajo
sent: which version did i send, what resume did i give them, did i already apply here
followups: they never called back, waiting to hear, should i email them again, been two weeks since i applied, no word from the job
archive: save a job ad before it disappears, job posting gone, keep a copy of the listing
prep: interview tomorrow, what to know before my interview, what should i wear to an interview, interview at ten
practice: mock interview, practice questions, rehearse interview answers, nervous about interview
debrief: interview went badly, bombed the interview, just got out of my interview, how did it go, what they asked me
offers: got two job offers, which job is better, more pay but longer drive, compare two jobs
negotiate: ask for a higher offer, offer is too low, counter their offer, ask for more vacation
decoder: hourly to yearly, what is 50000 a year hourly, base plus commission, 1099 pay or w2, how much is that after taxes
before: thinking of quitting, should i quit first, have another job lined up, quit without another job
runway: how long will my savings last, can i afford to be out of work, savings gone if i dont work, months without a paycheck
worklog: proof i looked for work, three job contacts a week, unemployment work search, list where i applied
layoffs: which companies are laying off, is my company closing, warn notice, plant closing
stats: how many jobs have i applied to, applying everywhere no luck, how long does it take to find work, interviews per application
explore: dont know what i want to do, what am i suited for, job for people who like, start over in a new field, career quiz
jobfacts: how much do electricians make, what does a job pay, day in the life of, is there demand for, how to become a nurse
gaps: what do i need to learn for that job, skills im missing, get from here to that job
training: apprenticeship, trade program, free classes for work, job corps, learn welding, cdl school, coding bootcamp, workforce center
fair: do i have to tell them about my record, job with a felony, need help at the interview deaf, ban the box, hire people with records
B01
school-day: whats going on at school today, my kids teacher and room, bell schedule, what does my kid have today, bus number
days-off: who watches the kids on a day off, is there school monday, school calendar, half day, early dismissal
absences: how many days has she missed, kid is sick tell the school, excused absence note, too many absences letter
ask-meeting: talk to the principal, kid being bullied, my kid is having trouble in class, email the teacher, teacher problem, nobody at school listens
new-year: back to school, school supplies list, first day of school, what does kindergarten need, register my kid
near-schools: which school is better, compare schools, good schools near me, school ratings, charter or public
form-packet: school form again, field trip form, emergency card for school, medical form for school, sports physical form
contact-sheet: school phone number, school nurse number, who do i call at school, bus driver number
school-bills: owe the school money, lunch account, yearbook money, picture day cost, school fees
service-gap: school skipped speech therapy, missed therapy minutes, iep not followed, school isnt giving services, no aide this week
school-clock: how long does the school have, asked for testing weeks ago, school wont test my child, iep deadline
who-signs: foster child school forms, grandparent signing school papers, not the legal guardian, who is allowed to sign
homeschool: log homeschool hours, homeschool attendance, required homeschool days, homeschool records
my-school: what is due in my classes, my professors, my class schedule, assignments due, syllabus
gpa-what-if: what will my gpa be, raise my gpa, if i get a b, gpa calculator
degree-progress: what classes do i still need, how many credits left, am i going to graduate, degree audit, classes to graduate
cheapest-credits: cheap college credits, clep, test out of a class, transfer credits, community college first
application-ready: college deadlines, am i done with my application, whats missing on my college application, early decision
essay-fit: essay too long, 650 words, does my essay answer the question, college essay check, count words in essay
ask-recommendation: ask my teacher for a letter, teacher writing me a letter, letter for college from a teacher, remind teacher about my letter
compare-colleges: which college, state school or private, colleges side by side, pick a college, graduation rate
transcript-request: send my transcript, get my high school records, official transcript, old college transcript
accredited: is this school legit, online school real, will my credits count, fake degree
fafsa: financial aid form, parents tax info for college, when is fafsa due, moms tax stuff for financial aid
scholarship-check: free money for college, scholarship asking for a fee, find scholarships, scholarship deadline
aid-letter: what does this aid offer mean, how much is loans, is this a grant or a loan, colleges aid package
four-years: total cost of college, what will four years cost, can we pay for college, college bill all years
loan-view: how much have i borrowed for school, which school loan, my student loan balance
alumni: career help from my old school, alumni perks, alumni association, use my college library
B02
study: study for a test, go over my cards, review my flashcards, test on friday, learn these words
listen: study in the car, drill me while i drive, listen to my notes, study without looking, hands full study
quiz: test me, quiz me on, ask me questions, practice test, see what i know
focus: need to concentrate, pomodoro, 25 minute timer, stay off my phone and study, study timer
practice: practice every day, streak, didnt practice today, log my practice, keep up my spanish
teach-back: explain it in my own words, do i really understand it, teach it to someone, feynman
words: how many words do i know, my spanish words, words i learned, vocabulary list
running-grade: what do i need on the final, what grade do i have, what do i need to pass, am i passing, grade calculator, got a 70 on the test
study-plan: exam in two weeks, plan my studying, spread out studying, cram, how should i study
ged: get my ged, finish school as an adult, ged math, ged test, hiset
cert-ready: am i ready to take the test, pass my nursing exam, nclex, real estate exam, food handler test, citizenship test practice
test-days: when is my sat, test registration, my test score, retake the test, act date
ce-credits: hours to renew my license, ce class, continuing ed, credits before renewal
find-course: learn to code, take a pottery class, someone to help with algebra, spanish class near me, free online class, learn excel, computer class for beginners
ready-paths: where do i start learning, learn from scratch, step by step to learn, beginner lessons
worth-it: is this class worth the money, bootcamp worth it, pay for a certificate, online course price
course-from-list: turn a playlist into a course, youtube videos course, make my own class, learn from a book
note-cards: make flashcards from my notes, turn notes into cards, cards from a chapter
cards-in-out: import anki, quizlet, export my cards, share my deck
study-group: study with friends, start a study group, message my classmates, meet to study
math-facts: multiplication practice, times tables for my kid, adding and subtracting practice, 7 times 8
reading-sheet: 20 minutes of reading, sign the reading log, reading minutes for school, kid read tonight
reading-comfort: dyslexia font, words jump around, bigger letters for reading, read it to me, easier to read
what-helped: best way for me to learn, what study method works, how do i learn best
certificate: finished a course, put my certificate somewhere, course completed, proof i took the class
B03
look-up: how many cups in a quart, convert, what is 15 percent of, days until, how do you spell, what does it mean, capital of, how tall is, calculator, random question
name-card: who is that person, who was, what is that thing, tell me about, never heard of
how-to: how do i get gum out, how do you fix, how to tie a tie, remove a stain, steps to fix, zipper stuck, how to unclog
ask-who: no idea who to ask, who would know, question for an expert, free expert, call someone who knows
answer: a question i keep wondering, find out something, look into it later, open question, curious about
fact-check: is that really true, saw it on facebook, uncle says, heard that, fake news, is this real or fake, debunk, conspiracy
source-check: is what i saved still true, facts out of date, info changed, is this website telling the truth, can i trust this website, is this site reliable, website telling the truth
compare: difference between, side by side, which is better, this versus that, vs
papers: scientific study, research article, find a study about, journal article, doi
cite: mla citation, apa, how do i cite a website, bibliography for my paper, footnote
data: csv file chart, make a graph, look at my spreadsheet, average a column, plot numbers
timeline: put events in order, history timeline, dates for my project, what happened when
daily: random fact, fun fact, something interesting today, word of the day, learn something today
weekly-quiz: quiz me on what i read, do i remember this week, test my memory of saved things
save-word: new word i heard, keep this word, word i didnt know, remember a word
levels: explain it simply, explain like im five, too hard to understand, simpler version, article is too hard
free-copy: paywall, article behind a paywall, read this paper for free, cant open the article
card-finder: what can i get with my library card, free with library card, library databases, newspapers from the library
subject: everything about space, all i saved about, gather everything on, deep dive on
shelf: read offline, reference books offline, no signal reading, books on my phone for a trip
C01
tonight: game for six people, what game should we play, something short to play, board game with kids, quick game, games for two, what can we play, six people and an hour, game for 6 people, we have an hour to play, game for a group
refund: game is terrible refund, bought the wrong game, steam refund, hours played refund, want my money back for a game
quick: we just finished a game, who won tonight, log a play, i won at catan, played cards last night
win-rates: who wins the most, how often do i win, my wife always wins, win loss record at games
night-planner: hosting game night, friends coming over to play, enough chairs and games, game night friday
puzzle-streaks: wordle streak, sudoku time, finished a jigsaw, crossword time, days in a row puzzle
league: bracket for cornhole, eight player tournament, round robin, who plays who next, league night
score-keeper: keep score for us, scrabble score, add up points, who is ahead, scores for cards
dice: roll a die, heads or tails, random number, whose turn, timer for turns, d20
log-game: beat a game, finished a video game, rolled credits, completed a game
import: add my steam games, bring in my board games, boardgamegeek, list of all my games
prices: game on sale, wait for a sale on a game, tell me when the game is cheaper, steam sale
time-left: how long to beat, short game to finish, my backlog, too many unfinished games, almost done with a game
rules: how do you play, can you stack draw fours in uno, does an ace count high, argument about the rules, rule book
kid-time: son plays too much, fortnite all day, kid wont get off the game, hours on the xbox, limit gaming
cost-per-hour: was that game worth it, spent on games, money on video games
can-it-run: will this game run on my laptop, is my computer good enough for, minimum specs, graphics card, steam deck
C02
space: my knitting, my hobby stuff, everything for my hobby, where was i with my project
can-make: have enough yarn, do i have the supplies, what can i make with what i have, enough fabric for
photos: photograph my crafts, picture of what i sold, what did mine sell for, price i sold it for
worth: are my cards worth anything, pokemon card value, how much is my coin collection, old stamps worth, vinyl figures value
gaps: which ones am i missing, complete the set, checklist of cards, missing from my collection
trade: fair trade, trade my card for his, swap cards, is this trade fair, who gets the better deal
practice-look: am i getting better at drawing, compare my old drawings, my progress in art
light: best time to take pictures, sunset photos, when is golden hour, portrait outside
send-check: submit my story, enter an art contest, send my manuscript, submission rules, publish my poem
sales-year: how much did i make selling crafts, etsy income, booth sales, profit from my hobby
counter: what row am i on, count rows, lost count of my stitches, row counter
in-time: finish the blanket by christmas, will the quilt be done, deadline for a handmade gift
timer: how long did this take me, track time on a project, hours i put in
made-cost: what should i charge, price my quilt, materials cost, how much did it cost me to make
have-it: already own this one, buy a duplicate, do i have this issue, do i already have this card
color: match this paint color, thread color match, what color goes with, color code, dmc floss
yarn: different yarn for this pattern, yarn discontinued, yarn weight substitute, gauge, how many skeins
shop-math: how much wood do i need, board feet, yards of fabric, cut list, model scale 1 to 48, resize a pattern
gallery: show off my work, share pictures of my quilts, page of my art, photos of things i made
new-hobby: something to do with my hands, try something new, bored need a hobby, cheap hobby, hobby for retirement
safety: resin fumes, is this glue safe, paint fumes, kiln, ventilation, old paint in my craft room, dust mask
wind-down: selling all my yarn, quit a hobby, get rid of craft supplies, done with this hobby
C03
sit: read forty pages, just read a chapter, log my reading, on page 120, finished my book
loans: library books due, which library book first, hold came in, returning books, late library book, libby loan
series: which book comes next, how many books in the series, what order do i read, last one i read in the series
authors: new book by, favorite author coming out, when is the next book, is there a sequel
pull: new comics wednesday, comics on hold, my comic subscriptions, issue number out this week
quote: save a line from a book, favorite quote, passage i liked, underlined
who: forgot who this character is, too many characters, who is he again in the book, character list
club: book club tuesday, what are we reading, questions for book club, whose turn to pick the book, book club snacks
sheet: summer reading, reading chart for my kid, library summer reading, reading prize
assigned: have to read a book for class, reading for english class, chapters due, book report
next: recommend a book, something good to read, need a new book, a book like, beach read, whats next on my list
finish: how long to finish this book, done by book club, pages a day
free: get this book free, is it at the library, dont want to buy the book, free kindle, book too expensive
import: goodreads, storygraph, move my books over, upload my book list
goal: 50 books this year, reading goal, behind on my reading goal, books a year
year: how many books did i read, my reading year, best books i read this year
screen: is there a movie of this book, read before the movie, book or movie first
topics: does the dog die, trigger warning, upsetting things in this book, is this book okay for my daughter, sad book
scan: add all my books, books on my shelf, scan the barcode of a book, list of books i own
papers: paying for a newspaper, magazine subscription, news subscription worth it, new york times
back: lent my book, who has my book, someone never gave back my book, want my book back
C04
tonight: movie for tonight, something under two hours, movie on the couch, funny movie, date movie, family movie, movie without a dog dying, a movie where the dog lives, nothing sad to watch
add-films: movie i want to see, add to my watchlist, someone told me to watch, remember this movie
log: just saw a movie, watched a movie last night, rate a movie, four stars
services: is it on netflix, where can i stream, what app has this movie, rent a movie, is it free to watch
coming: when does the movie come out, release date, new movies this month, out on dvd, still in theaters
people: seen all of his movies, movies by this director, tom hanks movies, what else was she in
vote: cant agree on a movie, everyone pick a movie, vote on a movie, we never agree what to watch
ready: is this movie too scary, movie ok for my 7 year old, pg-13, does it have violence, flashing lights
tickets: cheap movie tickets, matinee, how much is the movie for four, popcorn price, tuesday discount
member: movie pass, amc stubs, theater membership, unlimited movies worth it
festival: film festival schedule, two films at the same time, sundance
own: do i have this dvd, already own this blu-ray, buy the same dvd twice
order: star wars order, marvel order, which one first, watch in order, prequel first
marathon: all the movies in one day, movie marathon, lord of the rings back to back, how long would all of them take
ballot: oscar picks, oscar party, awards pool, predict the winners, best picture
notes: write about a film for class, film class, scenes to remember, movie analysis
places: where did they film, filming locations, visit the movie house, shot in
heard: who told me about this movie, friend with good taste, whose picks do i like
year: how many movies did i see, favorite movies this year, my movie stats
import: letterboxd, imdb list, bring in my ratings
C05
friday: new albums this week, anything new from, new songs out today, latest releases
connect: bands like, who produced this, similar artists, what else did she sing on, who plays drums on this
shows: bands coming to town, who is playing near me, tour dates, is she coming here, concert tickets
setlist: what songs will they play, what will they open with, songs on this tour, learn the songs before the show
festival: coachella schedule, two bands at the same time, lollapalooza, who overlaps, which stage
live: songs ive seen live, have i heard them play it, how many times have i seen them
cost: how much is a concert really, parking and drinks at the show, ticket fees, what we spent on concerts, show was canceled, ticket refund, concert canceled refund, canceled concert money back
album: listened to an album, rate this album, new record i loved
pressing: do i have this vinyl, first pressing, already own this record, record store
play: put on some music, play something, play my records, listen now
playlist: move my playlist, spotify to apple music, copy a playlist, party playlist, songs for the wedding
words: what are the lyrics, what is this song about, words to the song, song meaning
heard: whats that song, song stuck in my head, song from the commercial, shazam, what were they playing
practice: practice guitar today, piano practice, what to work on, metronome, practice log
scores: free sheet music, piano music for, notes for this song, public domain music
chords: tune my guitar, out of tune, how do i play g, ukulele chords, chord chart
care: restring my guitar, change strings, piano needs tuning, clean my trumpet, humidity guitar
year: my top songs, spotify wrapped, what did i listen to most, my music stats
import: bring in spotify history, last.fm, upload my listening
ears: ears ringing, headphones too loud, how loud is too loud, protect my hearing at concerts
went: went to a concert last night, saw a band, add a concert i saw, ticket stub
C06
queue: twenty minutes to listen, something short to listen to, episode for my walk, what should i listen to
resume: where did i stop in the episode, keep playing my podcast, pick up where i left off
smart-list: only new episodes, make a list of short episodes, automatic playlist of episodes
listening-stats: how much do i listen, hours of podcasts, most listened show
worth-it: patreon, paying for a podcast, support a show, membership for bonus episodes, cancel my patreon
bring-in: follow a podcast, add a podcast, move from spotify podcasts, import opml podcasts, subscribe to a show
take-out: export my podcasts, leave with my subscriptions, back up my podcasts
car-ride: audio for a long drive, three hour drive listen, kids podcast for the car, something for everyone in the car
notes-to-list: they mentioned a book, save what they said, tip from a podcast, note from an episode
trim: podcasts i never listen to, unfollow shows, too many podcasts, stop following
heard-it: already listened to this one, is this a rerun, heard this episode before
search-shows: which episode talked about, find the episode where, search podcasts for a word, someone said on a podcast
person: every interview with her, episodes with a guest, where else was he on
discover: true crime podcast, recommend a podcast, new podcast to try, podcast about history, shows like
downloads: podcasts filling my phone, delete old episodes, download for the plane
how-it-plays: play faster, skip the intro, speed up a podcast, skip silence, volume too low
C07
on-now: what is on the radio, ball game on the radio, talk show now, whats on air
weather-radio: noaa radio, weather radio code, program my weather radio, same code
song: what did the radio just play, song on the radio, name of that tune, just heard a song
log-contact: talked to someone on the radio, worked a station, qso, contact in alaska
ham-log: adif, export my contacts ham, logbook of the world, import qso
membership: npr member, pledge drive, tote bag, public radio donation
find-station: country station near me, jazz station, what station plays oldies, station in this town, sports radio, frequency of the local npr, public radio near me, what frequency is the station
play: listen to the radio, sleep to the radio, fall asleep with the radio, radio sleep timer, stream a station
missed-it: missed my radio show, morning show replay, listen to yesterday's show, was it recorded
reach: just static, station fades out, better antenna radio, cant get the station, reception is bad, what am stations at night
road-dial: stations along the way, radio while driving across, lose the station on the road, stations between here and there
world-dial: radio from france, stations around the world, listen to radio from another country, random station
contest: call in to win, tenth caller, radio contest number, win tickets on the radio
C08
my-teams: follow the lakers, my favorite teams, when do we play next, add a team, did my team win, next game
watch: where is the game on, stream the game, blackout, which channel has football, listen to the game
mark-games: only show big games, too many games on my calendar, pick games i care about
season: put the season on my calendar, import schedule, team schedule file
scores: did they win, final score, what place are we in, who won last night, playoff picture
kid-team: my sons soccer team, jersey number, practice times, coachs number, registration for baseball, swim meet this weekend, swim meet, meet this saturday
lineup: who bats when, equal playing time, batting order, who sits out, positions for each inning, substitute players
pitch-rest: how many pitches, pitched yesterday, days of rest, arm is sore pitcher
swap: whose turn for snack, orange slices, trade carpool day, cant bring snack
bests: my fastest mile, personal record, her best time, season best
log-game: played tennis today, ran a race, bowling score, we won our game, game stats
golf: my golf score, shot a 92, golf round, whats my handicap
find-game: pickup basketball, softball league for adults, tennis partner, join a team, over 40 soccer
record: games ive been to, ballparks i have visited, all thirty ballparks, my record in person
venue: can i bring a bag to the game, clear bag, parking at the stadium, what time do gates open, stadium food
athlete: stats for a player, how old is, player injured, is he playing tonight
big-event: olympics schedule, world cup, super bowl, march madness, gymnastics what time, watch the marathon on tv
party-sheet: super bowl party, people over to watch the game, squares, who brings wings
return-steps: concussion when can he play, seeing stars after a hit, cleared to play, headache after getting hit
log-injury: rolled my ankle, jammed finger, hurt knee at practice, hurt in the game
season-cost: travel team cost, how much is hockey, cleats and fees, club soccer price, sports are expensive
rules: offside, how does cricket work, explain football to me, what is icing, what counts as a foul
C09
comic: ali wong, john mulaney, everything a comedian has done, all his specials, that comedian from
bring: dirty jokes, clean comedy, can i bring my mom to this comedian, show ok for teens comedy, swearing
tour: comedian coming near me, comedian tour dates, stand up near me, is he touring
dates: add tour dates, paste tour dates, tour schedule file
night-out: two drink minimum, comedy club night, dinner before the show, what will the comedy club cost
openers: who was the opener, funny guy who went first, opening act name
watch-next: funny special, comedy on netflix, something funny to watch, new special
laugh: tell me a joke, need a laugh, dad jokes, make me smile, bad day need something funny
clubs: open mic near me, where can i try stand up, sign up for open mic, perform comedy
rewrite: joke isnt working, punch up a joke, fix the punchline, make this funnier
set-builder: five minute set, order my jokes, put together a set, ten minutes of material
after-mic: just did an open mic, bombed on stage, they laughed at, record how my set went, killed tonight
stage-time: how many times have i performed, minutes on stage, my gigs
went: saw a comedian last night, went to a comedy show, log a comedy show
C10
next: which episode am i on, next episode, continue my show, what season was i on, one more episode, just one more episode, whats the next episode
import: netflix history, trakt, tv time, upload what i watched
tonight: whats on tv tonight, new episodes tonight, something on right now
coming: when does it come back, new season date, is it canceled, season finale, premiere
episodes: season two is out, add new episodes, new season dropped
together: dont watch ahead, he watched without me, wait for my wife, shows we watch together
party: watch at the same time long distance, watch party with my sister, sync our tv, press play same time
before: is this show any good, too violent show, worth starting a new show, does it end well
finish: how long to binge, hours left in the show, catch up before the finale
leaving: leaving netflix, last day to watch, going away soon, expiring from my list
rate: what did i think of that show, review an episode, remember this show, loved that finale
recap: what happened last season, forgot what happened, catch me up, previously on
who: seen that actor before, what is she from, who plays the dad, that guy from that show
year: how much tv did i watch, my tv stats, shows i finished
services: too many streaming services, do i need hulu, which service has my shows, drop a streaming service
pause: pause netflix, cancel until the new season, rotate streaming, resubscribe
kids: one more episode, cartoon time, kid screen limit tv, what can the kids watch
antenna: tv without cable, free channels, rabbit ears, local channels, no signal tv channel
shield: dont spoil it, dont tell me who dies, no spoilers, hide the ending, avoid spoilers
stop: give up on a show, bored with this show, stop watching, show got bad
C11
to-see: closing soon, last weekend for the show, play i want to see, how long is it running
before-go: how long is the play, is there an intermission, dress code theater, late seating, what to wear to the opera
performer: where is that actor now, who was in the original cast, understudy, seen her on stage before
today: rush tickets, lottery tickets, same day theater tickets, standing room
cheap: discount broadway tickets, see plays without paying full price, student tickets theater, pay what you can
season: season subscription theater, six show package, buy the whole season
diary: remember that night at the theater, playbill, what did i think of the play
near: community theater, plays near me, local theater, touring shows
seat: best seats in the theater, balcony or orchestra, can you see from, obstructed view, legroom
usher: volunteer usher, work the theater, see shows for free
access: sign language performance, sensory friendly show, wheelchair seat, audio description, captions at the theater
plays: play for eight actors, short play for school, find a script, monologue for a woman, one act
audition: tryouts, audition saturday, what to sing for my audition, callback
resume: acting resume, headshot, roles ive played
lines: help me learn my lines, forgot my lines, run lines, cue me
script: upload my script, paste a script, highlight my part
rehearse: who is called tonight, rehearsal schedule, actors missing rehearsal, which scenes can we do
ran: rehearsal notes, how long did the show run, late start, show report
cues: light cue, sound cue, stage manager, stand by, go
props: need a fake sword, costume list, who has the hat, prop table
went: saw a musical, went to a play last night, add a show i saw
D01
hold: deposited check bounced, my deposited check bounced, deposited a check that bounced, check is on hold
balances: how much money do i have, whats in my checking, all my accounts, total cash
until-payday: make it to friday, how much can i spend before payday, will i run out before payday, 40 dollars left until friday, make it to friday on what i have, make it to payday, enough to last until friday
cash-flow: will i have enough next month, money coming in and out, big bills coming, months ahead
pays-what: which card is netflix on, what comes out of this account, automatic payments, what is on autopay, closing an account what breaks
lost-card: dropped my card, new card came, card number changed, update my card everywhere, wallet gone
first-aid: money missing from my account, someone drained my account, bank says fraud, zelle stolen, charge i never made, call the bank, somebody took money out of my checking, somebody took 60 dollars, someone took money from my account and it wasnt me, somebody took dollars out of my checking and it wasnt me, a charge that wasnt me, says he is from my bank wants me to move my money, bank called told me to move my money, caller says move my money to a safe account
fees: bank charged me 35 dollars, why did the bank charge me, atm fee, maintenance fee, get a fee back
reconcile: bank balance doesnt match, balance the checkbook, off by a few dollars, match my statement
pots: save for vacation, christmas money, set aside for, saving for a car, separate money for
emergency: three months of expenses, how much should i have saved, money for emergencies
better-rate: savings earns nothing, better savings account, earn more on my savings, best interest, bank pays almost nothing
maturity: my cd is up, cd renews, savings bond, cash in a bond, old savings bonds from grandma, i bonds
insured: is my bank safe, fdic, bank failing, over 250000, what if my bank closes
import: download from my bank, bank csv, upload transactions, qfx
file-helper: bank file wont load, which file do i download, columns are wrong, how do i export from my bank
rule-maker: always put this store under groceries, wrong category, sort automatically, rename a payee
transfers: moved money between accounts, pending charge, still pending, transfer counted twice
adds-up: numbers dont match, totals look wrong, duplicate transactions, something is off
export: spreadsheet of my spending, send to my accountant, download my transactions, excel
kids: my kids savings, open an account for my son, birthday money for kids, custodial
switch-banks: open a bank account, move direct deposit, leave my bank, first checking account, change my direct deposit
D02
tip: tip, tip calculator, calculate the tip, how much to tip, 20 percent tip, split the bill, split the check, split dinner, split a restaurant bill, tip on 60 dollars, how much is each person
safe: how much can i spend today, can i buy lunch, can i buy this, whats left to spend, ok to spend
moves: extra 200 what should i do with it, smartest thing to do with my money, where should money go first
short: cant pay everything this month, which bill first, not enough for rent, bills more than paycheck, lost income what bills can wait
pay-bill: paid the electric, just paid rent, i paid that already, mark as paid
insights: why am i spending more, where did my money go, spent more this month, what changed in spending
first-month: never made a budget, new to budgeting, start a budget, how do i budget
propose: make a budget for me, budget from what i spend, realistic budget
month: am i over budget, how is my budget, groceries over budget, left in my budget, envelopes
style: 50 30 20, envelope system, zero based budget, which way to budget
subs: what am i subscribed to, how much on streaming, list my subscriptions, paying monthly for
trim: charged for something i dont use, find subscriptions to cancel, forgotten subscription, cut monthly costs
cancel: cancel planet fitness, cancel amazon prime, cancel hulu, they wont let me cancel, get out of a membership, cancel gym membership
increases: netflix went up again, bill keeps creeping up, price hike, who raised prices
negotiate: get my cable bill lower, call comcast, what to say to lower a bill, ask for a discount, ask for more time to pay
pay-dates: get paid every two weeks, bills due before payday, change my due date, line up bills with paychecks, three paycheck month
odd: once a year bills, car tax due in fall, amazon prime yearly, irregular expenses, christmas is coming cost
what-if: can we afford a baby, can i afford a new car, what if i work less, what if rent goes up, if i lost my job could we pay
settle: roommate owes me for, split dinner, who paid for what, even up, venmo me, she paid the cabin
couple: husband earns more, split bills fairly with my girlfriend, 50/50, separate accounts, my wife spends, moving in together money
challenge: no spend month, 52 week challenge, save five dollars a day, stop eating out for a month
habit: how much do i spend on coffee, cigarettes cost a year, cost of eating out, energy drinks every day
meeting: talk about money with my wife, money date, go over the bills together
year-end: money at the end of the year, how did we do this year, where did it all go this year
trends: groceries cost more than last year, everything is more expensive, inflation for me, prices then and now
D03
debts: how much do i owe, everything i owe, all my loans, total debt
payoff: snowball or avalanche, when will i be debt free, get rid of my debt, which card to pay first, drowning in credit cards
extra: extra 50 a month, pay more than the minimum, only paying the minimum, how much faster
medical: owe the hospital, hospital payment plan, charity care, doctor bill in collections
paid-off: paid off my loan, letter saying its paid, finished paying, lien release
one-card: my first credit card, never had credit, start building credit, got a card what now
card-use: maxed out, using too much of my limit, how much of my card, utilization
right-card: which card for gas, best card for groceries, which card gets points
promo: interest free ends, 0 percent runs out, store card no interest, before the rate jumps
annual-fee: 95 dollar card fee, keep the card with a fee, downgrade a card
score: my credit score, why did my score drop, check my score, score went down
moves: what hurts my credit, raise my score fast, does checking hurt my score, close an old card
reports: see my credit report, equifax, annual credit report, check my credit free
read-report: what does charge off mean, dont understand my credit report, account i dont know on my report
collections: debt collector keeps calling, collector calling my work, is this debt real, old debt, they say i owe
dispute: wrong on my credit report, not my account, remove a late payment, fix a mistake at equifax
theft: someone opened a card in my name, loan i never took, somebody is using my identity, my ssn was used
freeze: lock my credit, unfreeze for a loan, stop people opening accounts, freeze my kids credit
ready: can i get a loan, will i be approved, good enough credit for a house, before i apply for a loan
loan: what would the payment be, 20000 loan, car payment, how much interest will i pay, payoff a car early
refinance: lower my car payment, is refinancing worth it, rates dropped, swap my loan
student: student loan payment, sallie mae, income driven, loans coming out of forbearance, forgiveness
cosigned: signed for my son's loan, on someone else's loan, is my name on it, cosigner not paying
lent: brother owes me 200, borrowed money from my mom, loaned a friend money, hasnt paid me back, write an iou
D04
due: coupon runs out, free trial of perks ending, use before it expires, points about to expire
days: free zoo day, free entry, museums free this month, national park free day
birthday: free on my birthday, birthday meal, free birthday stuff
enter: win something, enter to win, contests today, sweepstakes
perks: aaa discount, triple a, does my card give me, discount from my membership, costco perk, discount here
points: how many points, are my points worth it, hotel points, airline miles about to expire
spend: old gift cards in a drawer, 12 dollars left on a card, check gift card balance, use up gift cards
library: borrow tools, free passes from the library, things the library lends, library has more than books, wifi hotspot library
library-ask: ask a librarian, library question, does my library have
age: over 60 discount, student deals, teacher discount, im 65 what do i get, discount with ebt, veterans discount
lost: old account money, state is holding my money, money from a dead relative, forgotten deposit, unclaimed check
settle: got an email about a lawsuit payout, claim form settlement, am i in a class action, data breach payout
rebate: mail in rebate, get 50 back, rebate deadline, energy rebate
samples: try it free, free shampoo, test products, product tester
help: free lawyer hour, free tax help, free advice, free counselor for money
swap: buy nothing, giving away a couch, free couch, trade stuff with neighbors, freecycle
software: free photoshop, free word, free version of office, stop paying for software
too-good: won an iphone, you have been selected, free cruise, congratulations you won, claim your prize
tally: how much have i saved with free stuff, money saved this year, total of freebies
D05
log: gave 50 dollars to, dropped off clothes at goodwill, put money in the kettle, donated today
real: is this charity legit, charity called me, where does the money go, gofundme real, fake charity
near: help kids near me, local cause, good causes here, animal shelter donate
budget: they asked for a donation, how much can we give, asked for money at school, afford to give
pledges: monthly donation, stop a monthly donation, recurring gift, sponsor a child
family: kids choose a charity, decide together where to give, family giving
receipts: need a letter for my donation, missing donation receipt, charity never sent receipt
deduction: tax break for donating, write off donations, can i deduct a donation, donations on taxes
match: company doubles donations, work matches gifts, matching gift
values: what is a bag of clothes worth, value of donated couch, goodwill value
fit: volunteer on weekends, volunteer with kids, how can i help, volunteer from home, good at cooking help
shift: volunteered today, two hours at the shelter, log my hours helping
hours: proof of volunteer hours, community service hours, hours signed, court ordered service, honor society hours, volunteer hours for school, service hours for school
where: donate old furniture, who takes mattresses, give away baby clothes, donate a car, donate books, donate eyeglasses
blood: donate plasma, last time i gave blood, can i donate blood with a tattoo, red cross
neighbors: neighbor needs help, meals for a new mom, help an elderly neighbor, meal train
fundraiser: school fundraiser, car wash money, run a bake sale, raise money for the team
page: write a gofundme, words for asking for money, fundraising story
honor: donate in moms memory, gift in her name, donation instead of flowers
smart: donate stock, give from my ira, bunch donations, best way to give
year: how much did we give, donations this year, total giving
D06
crash: someone hit my car, accident what do i tell insurance, exchange information, other driver has no insurance
covered: does my insurance pay for, tree fell on my fence is it covered, water heater leaked covered, stolen bike covered, rental car covered
claim: how is my claim going, adjuster hasnt called, claim number, roof claim, waiting on insurance
packet: papers for my claim, photos for the claim, what do i need to file, proof for insurance
appeal: insurance said no, they wont pay, fight the insurance company, denied my mri, not medically necessary
storm: take pictures before the hurricane, proof of my house, video my stuff for insurance
words: what is a deductible, what does copay mean, ppo or hmo, explain my policy, coinsurance
card: my insurance card, policy number, group number, member id, show insurance at the doctor
meter: have i met my deductible, how much left on deductible, out of pocket so far
grid: is my son on our insurance, who is on the plan, kid turning 26, are we all covered
tree: whose name is on the policy, all our policies, who has what insurance
layers: is the phone still under warranty, credit card warranty, extended protection
things: is my jewelry covered, ring insured, how much are my things insured for, expensive bike insurance
ask: what does my policy say about, search my policy, flood in my policy, read my policy
costs: how much do i pay for insurance, all my premiums, insurance total a year
renewal: insurance went up, premium jumped, policy renews, new bill from insurance higher, state farm raised
compare: three insurance quotes, switch car insurance, geico or progressive, cheaper insurance, shop around insurance
discounts: safe driver discount, bundle home and auto, good student discount, lower my premium
gaps: do i need renters insurance, am i missing any insurance, need flood insurance, umbrella policy, what insurance do i need
life: how much life insurance, if i die will they be ok, term or whole, life insurance through work enough
change: just got married insurance, had a baby add to insurance, bought a car add it, son got his license insurance, moved tell insurance
plans: pick a health plan, high deductible plan, bronze or silver, best plan for my family, hsa plan
windows: when can i sign up for medicare, sign up for health insurance, missed open enrollment, special enrollment, turning 65
approvals: insurance has to approve, waiting on approval for my mri, referral needed, authorization expired
company: is this insurance company any good, complaints about insurance company, bad insurer
D07
net-worth: how much am i worth, add up everything i own, assets minus debts
on-track: saved enough for my age, behind on retirement, am i saving enough, retire at 65, will i have enough
independence: retire early, fire number, when can i stop working, never have to work
return: how are my investments doing, did i make money, beat the market, what did i earn
one-plan: just my 401k, 401k at work what do i pick, target date fund, new 401k
match: free money from employer 401k, how much to put in for the match, leaving match money, percent to contribute
limits: how much can i put in my ira, max out my 401k, contribution limit, catch up over 50
must-take: have to take money out at 73, rmd, inherited ira withdraw, penalty for not taking
social-security: when should i take social security, 62 or 67, how much social security will i get, spouse benefit
income-plan: living on my savings, how much can i take out each year, make my money last, four percent
mix: all in one stock, too risky, stocks or bonds, rebalance, too much in stocks
fees: what am i paying my advisor, fund fees, expense ratio, hidden fees in my 401k
holdings: what stocks do i own, my shares, list my investments
before-sell: should i sell, stocks crashing, market is down, tax if i sell, panic selling
adviser: is my financial guy legit, broker check, is this advisor licensed, guy wants to manage my money
watch-list: stock i almost bought, was i right about that stock, watch a stock
learn: whats an etf, what is a bond, index fund, what is a dividend, how do stocks work, beginner investing
update: bought more shares, update my 401k balance, change my holdings
sell: sold some stock, sold shares today, log what i sold
home-value: what is my house worth, zillow, house worth now, equity in my home
payouts: dividends this year, interest i earned, when is my dividend paid
ladder: cd ladder, treasury bills, bonds come due
college: save for my kids college, 529, how much for college savings, baby college fund
work-stock: rsu, stock options, espp, my shares vest, company stock
beneficiaries: ex wife still on my 401k, who gets my retirement, update my beneficiary, never named anyone
letter: letter about my accounts for my wife, if i die where is the money, list of accounts for my spouse
lost-plans: 401k from an old job, old pension, job from twenty years ago retirement, find my old 401k
D08
wait: do i really need it, talk me out of buying, impulse buy, want it but, sleep on it
compare: which vacuum should i buy, kindle or kobo, best blender, compare tvs, which one to get
per-use: worth the money if i use it, cost each time i use it, expensive boots worth it
best-time: when do tvs go on sale, when to buy a mattress, wait for black friday, cheapest month to buy
prices: is this a real discount, was it cheaper before, price history, fake sale, tell me when it drops
real: sketchy website, is this website real, never heard of this store, instagram ad store, website too cheap
borrow: buy it used, rent instead of buy, only need it once, refurbished, secondhand
aisles: order my list by aisle, in the store now, where in the store
unit: big box or small box, price per ounce, bulk cheaper, family size better deal, same price smaller package, smaller package same price, package got smaller, shrinkflation, less in the bag
coupons: code for checkout, discount code for, promo code target
scan: scan this barcode, what is this product, upc, got overcharged at the store, rang up wrong, wrong price at the register, charged more than the shelf
parts: vacuum bags, filter for my, replacement head, right refill, coffee filters size
receipt: read this receipt, type in my receipt, whats on this receipt, long receipt
history: how often do we buy, how long does detergent last, last time we bought, running low again
returns: can i still return this, 30 days to return, no receipt return, too late to return, last day to return
parcel: package says delivered, where is my package, amazon late, tracking says, order hasnt come
letter: company wont refund me, complaint letter, they ignored my email, product broke after a month, chargeback
recalls: is my stroller recalled, recalled air fryer, product recall, unsafe product
gifts: gift for my dad, what to get my mom, gifts i still need, ideas for a teenager, 30 dollar gift, what did i give her last year
claims: is anyone getting her this, dont buy the same gift, who is getting what, already bought
swap: secret santa, white elephant, name out of a hat, who do i buy for
share: send my wish list, what do you want for christmas, baby registry list, link my list
plan: save for a new couch and a tv, big things we need, which to buy first, new fridge then couch
D09
estimate: how much will i get back, will i owe taxes, how big is my refund, tax calculator
state-tax: state income tax, two states taxes, moved states taxes, do i file in another state
withholding: too much tax taken out, fill out my w4, change my withholding, taxes on my paycheck, always owe in april
quarterly: estimated payment due, pay taxes four times a year, self employed payments
small-steps: when are taxes due, tax deadline, havent started my taxes, file an extension, scared to do my taxes
notice: got something from the irs, cp2000, irs says i owe, letter says audit
owe: cant pay my taxes, cant afford what i owe in april, irs payment plan, owe the irs thousands
refund: refund still processing, when will i get my refund, tax money not here yet
pin: ip pin, someone filed my taxes, already filed under my name, return rejected
forms: waiting for my w2, which tax papers do i need, didnt get my 1099, forms not here yet
packet: papers for my tax guy, what to bring to h&r block, get ready for my accountant
proof: if i get audited, proof for my deductions, records for the irs
free: do my taxes free, free turbotax, vita, free file, someone to do my taxes free
joint: married file together or apart, separate or joint, just married taxes
returns: what did i put last year, agi from last year, copy of an old return
year-to-year: why is my refund smaller, owed more this year than last, compare last year
shred: how long keep old taxes, throw out tax returns, 2015 taxes toss
credits: credit for daycare, child credit, eitc, credit for solar, credits im missing
deductions: can i write this off, deduct my home office, medical expenses taxes, itemize
gains: tax on selling stock, sold crypto taxes, sold my house taxes, loss on stock
property: house assessed too high, property tax went up, county says my house is worth, homestead exemption
books: money from my side work, uber income, what i made and spent, profit from my business, sold things online taxes
mileage: write off driving, business miles, mileage rate, drove for doordash
life: had a baby taxes, got divorced taxes, started a business taxes, turned 65 taxes, bought a house taxes
figures: standard deduction, tax brackets, this years limit, mileage rate this year
explain: dont understand this tax letter, read this letter from the irs, what does this tax letter want
E01
find: who is my congressman, who represents me, my district, my senator's number, who is my mayor
who-decides: who is in charge of roads, city or state, who can change this, who makes that rule
write: email my senator, tell my representative, script for calling congress, letter to the mayor
casework: va wont answer, passport stuck, social security messed up nobody helps, congressman help me with an agency, immigration case taking forever
seat: what does a comptroller do, what does the county clerk do, what does a senator do, job of the sheriff
voted: how did my senator vote, did she vote for the bill, voting record
match: politicians who agree with me, which one thinks like me, who votes my way
bills: laws my guy wrote, bills he introduced, what has she sponsored
attendance: does he show up, missed votes, how often absent congress
funds: who pays for his campaign, donors, big money, corporate donations to
filings: stock trades by congress, what does he own, financial disclosure
town-hall: question for my congressman, meet my representative, what to ask at a town hall
follow-posts: what did the governor say, statements from my senator, press release
add: add my city council member, new school board member, local official missing
E02
deadlines: when is the election, last day to register, primary date, next election
registered: can i vote if i moved, check my registration, moved can i still vote, am i on the rolls, sign up to vote, turning 18 vote
sites: where is my polling place, early voting hours, where do i go to vote, polls close
mail: did my ballot get there, request a mail ballot, track my ballot, ballot hasnt arrived, drop box, cant get to the polls, cant go to the polls that day, out of town on election day, vote from home
voter-id: do i need id, expired license vote, what to bring to vote, no license can i vote
help: ride to the polls, help reading the ballot, vote with a disability, vote in spanish, blind voter
away: college student voting, vote from another state, out of the country vote, traveling on election day
after: who won the election, when are results final, recount, are votes still being counted
work-polls: paid to work the election, sign up as a poll worker, get paid on election day
household: everybody vote together, who in the house has voted, get my kids to vote
how: ranked choice, how does voting work here, first time voting, open primary, straight ticket
ballot: whats on the ballot, who is on my ballot, sample ballot, judges on the ballot
mark: my picks, fill in my sample ballot, decide my votes, who am i voting for
compare: difference between the candidates, who should i vote for, where do they stand, two people for mayor
measure: what is prop 12, what does a yes vote mean, bond issue, question on the ballot, levy
rumor: they say voting machines, dead people voting, is this voting thing true, election rumor
print: take my notes to vote, print my choices, cheat sheet for voting
E03
issue: understand the housing issue, minimum wage debate, whole story on an issue, tell me about gun laws issue
both-sides: what do the other side think, arguments for and against, fair to both sides, pros and cons of a policy
gather: everything saved about the border, all articles on an issue
my-household: how will this affect us, does this policy hurt my family, what will tariffs cost me
my-view: write what i believe, my opinion on, changed my mind about, what do i think
values: am i liberal or conservative, political quiz, where do i fit politically
same-story: how does fox and cnn cover this, other side of the news, compare headlines
poll: is this poll any good, margin of error, who did they ask, poll legit
news-diet: is my news one sided, where do i get my news, only read one side
parties: what do republicans want, democrats platform, third party, party platforms
promise: did he keep his promise, he said he would lower prices, campaign promises, did he really say that, did she really say that, is this quote real
who-paid: who paid for this ad, nasty political ad, mailer about a candidate, text from a campaign
involved: get involved in politics, join a campaign, start a petition, protest, what can one person do
talk: argue with my dad about politics, thanksgiving politics, talk to someone who disagrees
terms: what is a filibuster, what is gerrymandering, what does bipartisan mean, super pac
budget: where do my taxes go, city budget, how much on schools, government spending
break: sick of politics, stop political news, mute the election, need a break from the news
E04
who-handles: which office do i go to, who do i call for a birth certificate, where do i get a license, who takes care of, street not plowed who do i call, who plows my road, street not plowed
waiting: sent in my application months ago, still waiting on the government, mailed my form, track my passport
is-it-real: irs called me, social security called, government text, is this letter really from, fake government
numbers: real irs number, right phone number for social security, official number, number for the dmv
before-you-go: what do i bring to the dmv, dmv hours, line at the dmv, appointment at the social security office
closings: is the post office open today, bank holiday, are government offices closed, mail on monday
errand: get a copy of my birth certificate, renew my passport, replace my social security card, steps to get a real id, lost my social security card, replace social security card
report: pothole on my street, streetlight is out, report illegal dumping, tree down on the road, dead animal on the road, street not plowed, street hasnt been plowed, my street hasnt been plowed, plow never came, road not plowed, snow plow missed my street, icy road report, city didnt plow
speak: talk at the city council, three minutes to speak, school board meeting speak, comment at a hearing
records: ask for public records, get the police report, body cam, foia letter
complaint: complain about a landlord to the state, report a contractor, complain about my bank, who do i complain to
agency: what does the ftc do, about fema, one agency phone and hours
districts: who runs the water, water district, fire district, soil board, who is on the library board
accounts: login.gov, id.me, irs account login, my social security login
status: how long do passports take, va wait time, visa backlog, processing times
E05
situation: what are my rights right now, someone at my door, ice at my door, being kicked out today, officer wants to come in
police: cop stopped me, police took my phone, what happened with the police, write down the badge number, complain about an officer
polls: they wont let me vote, name not on the list, told me to leave the polls, long line at the polls, provisional ballot
write-down: what should i write down, keep notes about what happened, record the police, details to remember
trip: airline kicked me off, tsa took my, search my phone at the border, passenger rights
tenant: landlord walks in without asking, landlord wont give notice, no heat landlord, landlord changed the locks, can my landlord
worker: fired for being pregnant, can they fire me, boss wont pay overtime law, union rights, equal pay
consumer: store wont take it back, lemon law, car dealer lied, charged for something i didnt order, false advertising
patient: hospital wont give me my records, say no to treatment, er turned me away, doctor wouldnt listen, visitor in the hospital
accommodation: need a ramp, service dog denied, need a chair at work, ask for large print, need extra time, service dog not allowed in restaurant, restaurant wont let my service dog in, store kicked out my service dog, wont let my dog in
school: can the school search his backpack, suspended from school, expelled, school records rights, dress code rights
languages: my rights in spanish, need an interpreter, red card, rights card
helper: notario, paid someone for immigration papers, immigration consultant, is my immigration lawyer real
documents: read the constitution, first amendment, declaration of independence, bill of rights
duties: do i have to vote, selective service, do i have to go to jury duty, do i have to shovel my sidewalk, report address change
my-data: companies selling my info, delete what they have on me, what does google know about me, opt out of sale
differs: is it legal in other states, marijuana law in another state, moving states what changes, gun laws other state
changed: when did women get to vote, history of a right, how did this right change
E06
screener: am i eligible for help, single mom need help, low income help, any programs for me, can i get food stamps, help paying for food, help buying groceries, cant afford groceries, what help can i get
dates: when do i renew medicaid, recertify snap, benefits interview date, paperwork due
scam: someone called about my benefits, ebt card skimmed, snap text message, pay to get benefits
local: food near me tonight, free diapers, help with utility bill, church pantry, 211, shelter tonight
packet: papers for food stamps, proof of income, what do i need to apply, apply for medicaid
followup: application still pending, caseworker wont call back, been 30 days, call the welfare office
interview: food stamp interview, phone interview with caseworker, what will they ask me at the benefits office
appeal: they denied my medicaid, cut my food stamps, ask for a hearing, turned down for disability, stopped my benefits, they say i was overpaid, overpaid benefits, overpayment letter, food stamp overpayment letter, snap overpayment, they want food stamps back, social security says i owe them, benefits office says i owe money
change: i got a raise do i tell them, moved tell snap, someone moved in with me, report a new job, had a baby tell welfare
amount: my food stamps went down, why did my check change, less this month from social security, overpayment letter
card: ebt balance, lost my ebt card, when do food stamps load, food stamps gone, what can i buy with ebt
folder: handle my moms benefits, apply for someone else, representative payee, help my brother with his ssi
raise: will a raise kill my medicaid, lose benefits if i work more, more hours or keep my benefits, benefits cliff
more: earn more lose snap, how much can i make, what happens to benefits if i earn
jobless: file for unemployment, unemployment denied, how much unemployment will i get, certify this week
disability: apply for disability, denied ssdi, cant work because of my back, how long for disability
earnings: check my social security record, missing year of earnings, work credits, wrong wages on social security
family: wic, head start, help paying child care, free school lunch, help for a new baby
housing: section 8 waiting list, help paying rent, about to be homeless, affordable housing, eviction help money
medicare: medicaid or medicare, extra help with drug costs, medicare savings program, help with premiums, covered at 65
disaster: fema, lost my house in a flood, tornado help, disaster loan
E07
touches: how will the new law affect me, laws that affect small business, does this bill affect my family
can: can i burn leaves, can i park my rv in the driveway, can i keep chickens, allowed to build a shed, can i shoot fireworks, how late can neighbors be loud
place: rules in my town, city code, quiet hours, local ordinance, parking overnight on the street
driving: when can my kid sit up front law, helmet law, phone while driving, window tint, child seat law, golf cart on road, radar detector legal, drive to another state with a radar detector, driving laws in another state, window tint in another state
travel: laws in another state, can i bring my gun to, drive through states, weed on a plane, medicine to another country
notice: hoa letter about my fence, hoa fine, answer the hoa, violation notice, hoa says my trash cans
deadline: how many days to respond, time limit to sue, statute of limitations, is it too late to, i got served papers, got served papers, served papers, being sued, im being sued, someone is suing me, got sued, how long to answer a lawsuit, papers say i am being sued, sued by a debt collector
permit: do i need a permit for a deck, permit for a fence, water heater permit, business permit
papers: what do the hoa rules say about, search the bylaws, covenants say about paint
bill: did the bill pass, status of a bill, where is that law now, sb 123
topic: follow laws about rent, tell me about new gun laws, keep up with education bills
process: how does a law get made, committee, what happens after the house votes
versions: what did they change in the bill, amended, old version and new version
starting: laws starting january, new laws this year, law takes effect
comment: tell the epa what i think, comment on a regulation, public comment period, federal register
line: explain this law line by line, plain words for a law, what does section 4 say
word: what does shall mean in law, tort, legal word, what is a misdemeanor, what is a lien
lookup: find a law, statute number, law about dogs, state code
rulings: supreme court decision, court ruled, new court ruling about
compare: which states allow, state by state, minimum wage by state, compare laws between states
covered: is my city in here, which towns do you have, can i read my county code
F01
tooth-pain: my tooth is killing me, hurts when i chew, cold hurts my teeth, gum swollen, jaw hurts, throbbing tooth, bleeding gums
dental-emergency: broke a tooth, chipped my tooth, tooth got knocked out, filling fell out, crown popped off, wire poking my cheek, face swollen from tooth
denture: denture is loose, dentures hurt, broke my dentures, clean my partial, new dentures sore, clean my night guard
who-is-due: when was my last cleaning, kids need the dentist, book a cleaning, six months dentist, overdue for a cleaning
before-my-visit: dentist appointment tomorrow, what to ask the dentist, new dentist, forms for the dentist
comfort-card: terrified of the dentist, hate the drill, gag at the dentist, numb me, nervous about the dentist, sedation
move-my-x-rays: send my x-rays, switching dentists, old dentist has my records, dental records
tooth-chart: which teeth have fillings, map of my teeth, tooth number, what work has been done on my teeth
one-tooth: history of one tooth, root canal on which tooth, that back molar
this-week: did i floss, brushing streak, forgot to brush, flossing every day
kids-teeth: first tooth, lost a tooth, when do baby teeth fall out, thumb sucking, first dentist visit for baby, sealants
wear-time: forgot to wear my invisalign, change my trays, retainer at night, hours wearing aligners, rubber bands braces, bracket came off
my-share: how much will a crown cost, what do i pay for a filling, cost of a root canal, dental insurance pays how much
what-was-that-code: whats this charge from the dentist, d2740, dental code, dentist bill code
compare-plans: two dentists say different things, one says crown one says filling, dentist wants to do a lot of work
second-opinion-packet: another dentist's opinion, not sure i need this root canal, get a second dentist
use-it-or-lose-it: dental benefits end in december, left on my dental insurance, use up dental before new year, yearly dental max
dental-spending: what we spent on teeth, braces total cost, dentist costs this year
find-affordable-care: need a dentist no money, dental school, dentist sliding scale, free dental clinic, dentist takes medicaid
F02
the-week: plan dinners for the week, whats for dinner, dinner ideas, what are we eating tonight, quick supper, taco night, meals this week
cook-with-what-i-have: got chicken and rice what can i make, nothing in the fridge, dinner from the pantry, use what i have, make something with eggs
cooking-mode: read me the recipe, hands are messy, next step recipe, keep the screen on while cooking, start cooking
scale-and-swap: no buttermilk, out of eggs baking, half the recipe, recipe for twelve, replace butter, how many tablespoons, substitute for
lunch-ideas: what to pack for lunch, kid sick of sandwiches, lunch for work, nut free lunch, tired of pb&j
cook-with-a-kid: bake with my daughter, kids in the kitchen, easy thing for a child to cook, cookies with the kids
shopping-list: what do i need from the store, going to the store, groceries for this week, ingredients to buy
cheapest-store: aldi or walmart, which store is cheaper, where are groceries cheapest
good-price: is this a good price for chicken, 4 dollars a pound, eggs price, stock up price
meal-costs: how much does this dinner cost, cost per serving, cheaper than takeout, eat out or cook
in-season: what fruit is good now, when are strawberries in season, farmers market now
freezer-day: cook a bunch and freeze, meals before baby comes, freeze ahead, make ahead casseroles
check-a-dish: does this have nuts, can my son eat this, is this gluten free, groundnut oil, vegan friend coming can she eat this, contains dairy
safe-food: chicken smells funny, how long is rice good, left the milk out, is it still ok to eat, meat turned brown, how long cook pork, food poisoning, eggs past the date
recall-check: lettuce recall, recalled peanut butter, is my food recalled, listeria, salmonella
barcode: scan this food, whats in this box, calories on a label
use-soon: food about to go bad, use up spinach, bananas going brown, whats expiring in the fridge, stop wasting food
leftovers: leftover turkey ideas, too much rice left, what to do with leftover, soup from leftovers
power-cut: power was out is my food ok, freezer thawed, fridge was off for hours, freezer door left open
allergy-card: tell the waiter im allergic, peanut allergy in thai, allergy in spanish, allergy card for restaurants
pregnancy-and-baby: can i eat sushi pregnant, when can baby eat peanut, starting solids, honey for baby, cheese while pregnant
carbs-and-sugar: how many carbs in, count carbs, what can i eat with diabetes, sugar went up after eating, bagel carbs, low carb
goals: eat more vegetables, more protein, less salt, eat healthier, cut back on sugar, fiber
log-it: had a burger and fries, ate a sandwich, what i ate today, track my food, count calories
drinks: am i drinking enough water, glasses of water today, had two coffees, log my water, soda
week-in-food: how did i eat this week, food this week, too much takeout this week
food-without-numbers: dont want to count calories, hate dieting, bad relationship with food, stop thinking about food
symptom-detective: what food upsets my stomach, bloated after dinner, heartburn after, food makes me itch, headaches from food, ibs
elimination: cut out dairy, try without gluten, low fodmap, add foods back
weight-trend: stepped on the scale, did i lose weight, weight goes up and down, gained five pounds
fasting: 16 8, when can i eat, break my fast, how long have i been fasting, stop eating at eight
for-the-clinic: food report for my doctor, show my dietitian, what i eat for the nutritionist
read-a-recipe: recipe from a website, save this recipe, photo of a recipe card, type in a recipe, tiktok recipe
recipe-book: grandmas pie, moms recipes, make a family cookbook, print our recipes
dish-list: who is bringing what, potluck friday, sign up for dishes, what should i bring
big-meal: thanksgiving timing, when to put the turkey in, everything ready at once, christmas dinner for ten
ask-for-a-menu: ai meal plan, chatgpt menu, prompt for a menu
F03
active-week: how active was i, 150 minutes, enough exercise this week, minutes of exercise
quick-session: ten minute workout, workout at home no equipment, quick exercise, no time to exercise
log-it: just walked 3 miles, went for a run, did yoga, lifted today, swam laps, bike ride today
repeat-last: same workout as last time, do that workout again
desk-breaks: sitting all day, stretch at my desk, remind me to stand up, stiff neck computer
best-window: too hot to jog, when to run today, run outside or treadmill, air bad to run
sore-spot: my knee hurts when i run, back hurts after lifting, shoulder clicks, shin splints, pulled a hamstring, foot hurts in the morning
other-ways: exercise with bad knees, easier than a pushup, chair workout, exercise in a wheelchair, harder version
therapy-round: do my pt exercises, physical therapy homework, knee exercises done
therapy-report: show my physical therapist, how my rehab is going, did i do my exercises for pt
falls-check: dad keeps falling, make the house safe for mom, almost fell, rugs and stairs, balance is bad
easy-return: havent worked out in months, getting back to exercise after being sick, working out after surgery, after baby exercise
missed-a-day: skipped the gym, missed my workout, too tired to work out, cant make it to the gym
find-exercise: exercise for my lower back, how to do a squat, leg exercises, abs, stretches for hips, what works the shoulders
start-a-program: how do i start exercising, beginner workout plan, start running, walking plan, get in shape, water aerobics
plan-to-event: training for a 5k, race in october, marathon training, ready for the big hike
guided: follow along workout, timer for intervals, talk me through a workout, hiit timer
coach-draft: ai workout, chatgpt workout plan
next-weights: how much should i bench, add weight, what did i lift last time, how heavy
bests: heaviest deadlift, my fastest 5k, new pr, most pushups
training-load: am i overdoing it, need a rest day, too much training, overtraining
my-zones: zone 2, target heart rate, max heart rate, heart rate when running
then-and-now: progress pictures, am i getting stronger, before and after
challenge: step contest with friends, workout buddy, compete with my sister on steps, group fitness challenge
places-to-move: pool near me, gym near me, basketball court, indoor track, free places to exercise
gym-cost: is my gym membership worth it, never go to the gym, cost per visit gym
shoes: new running shoes yet, miles on my shoes, when to replace sneakers
plates: which plates for 185, load the bar, barbell math
read-a-route: gpx run, elevation of my run, route file, map my run
read-a-file: garmin, fitbit, apple watch, strava, import my workouts
F04
wash-a-load: blood on a shirt, shirt has blood on it, get red wine out of a shirt, stain on my shirt, get a stain out, grass stain on jeans, how to wash out blood
todays-care: morning routine, wash my face, did i take my shower, skin routine tonight, how often to wash my face, how often should i wash my hair
for-kids: kid wont brush his teeth, kid needs a bath, wash your hands, getting my kid to shower, chart for brushing teeth
teen-guide: got my first period, how to shave, voice changing, bra, teenage son smells, talk about puberty, wet dreams, zits
sunscreen: how much sunscreen, uv today, reapply, sunburn how bad, sunscreen for baby
check-a-label: is this shampoo safe for me, sulfate free, has fragrance, ingredient im allergic to
replace-soon: toothbrush is old, new razor, when to toss mascara, change my razor
open-or-finish: opened a new lotion, finished the shampoo, how long does a bottle last
shelf-cleanout: old makeup, expired lotion, clean out the bathroom cabinet, too many products
year-of-care: how much do i spend on makeup, haircuts a year cost, skincare spending
wash-bag: toiletries for the plane, 3 ounce liquids, what to pack for the bathroom, toothbrush for trip
spot-check: mole looks different, new freckle, strange spot on my back, mole getting bigger, bed sore, bedsore, pressure sore, red heel, check a wound, wound wont heal, sore that wont heal, is this cut infected, foot sore diabetes
skin-diary: breaking out again, my skin today, rash comes and goes, eczema flare, photo of my rash
suspects: which product gave me a rash, what is irritating my skin, allergic to a lotion
patch-test: try a new cream safely, test on my arm, new skin product
show-the-barber: what do i tell the barber, picture of the haircut i want, number 2 on the sides, last good haircut
next-cut: need a haircut, how much to tip, tip my hairdresser, when was my last haircut
hair-color: what box dye did i use, touch up my roots, same color as last time, hair color formula
fresh-linens: when did i last wash the sheets, change the bed, how often wash towels, stinky gym clothes
house-nudge: remind everyone to wash hands, everybody brush, flu going around wash
care-log: helped mom shower, changed dads bandage, clipped grandpas nails, head lice comb, bathing my husband, head lice treatment, comb out lice
free-help: free haircut, free period products, showers for homeless, free diapers and soap, hygiene bank
F05
ran-out: pharmacy is out of my medicine, pharmacy doesnt have it, medicine is on back order
first-aid: cut my finger, burned my hand, kid swallowed something, nosebleed wont stop, bee sting swelling, choking, someone fainted, grease burn, hit his head
find-care: er or urgent care, should i go to the hospital, doctor open now, walk in clinic, is this serious, nurse line, minute clinic
emergency-card: medical id, allergies and meds on one card, wallet medical card, card for the ambulance
rescue-ready: epipen expired, where is the inhaler, epipen, narcan, rescue inhaler
todays-doses: did i take my pills, take my meds, morning pills, moms pills today, what do i take tonight
can-i-take-another: can i take more tylenol, when can i take ibuprofen again, too soon for another dose, forgot my dose
refills: running low on pills, how many pills left, call in my prescription, out of refills, pharmacy pickup
add-a-medicine: doctor put me on a new medicine, new prescription, started a new pill, type in my medicines
label-check: can i drink with this, can i take these together, does it make you sleepy, grapefruit, what does the label say, medicine and driving
which-pill: found a pill on the floor, white round pill, whose pill is this
medicine-chart: pill schedule for grandma, chart of moms medicines, print my medicines, sitter give medicine
list-checkup: taking too many pills, do i still need this medicine, go over my meds, old medicines still on my list
pay-less: medicine costs too much, prescription is 300 dollars, goodrx, cheaper insulin, generic
old-medicine: get rid of old pills, flush medicine, expired tylenol, drug take back
time-zones: take my pill in another time zone, birth control while traveling, medicine on vacation
before-visit: doctor appointment tomorrow, what to tell the doctor, get ready for my physical, see the specialist
questions-to-ask: things to ask my doctor, forgot to ask the doctor, questions for the surgeon
after-visit: just got back from the doctor, what did the doctor say, doctor told me to, instructions from the hospital
book-a-visit: make a doctor appointment, schedule a checkup, see the doctor next week, need a new doctor
surgery-planner: surgery next month, getting my knee replaced, what to bring to the hospital, someone to drive me home, stop eating before surgery, c-section
doctor-report: report for my doctor, summary of my health, send readings to my doctor
clinician-page: my heart doctor, all my doctors, what does each doctor do, cardiologist info
readings: my blood pressure today, 140 over 90, sugar was 180, average blood pressure, log my weight and pressure, oxygen level, hypo at night, low blood sugar at night, low sugar while asleep, my sugar is
meter-file: dexcom, libre, upload my glucose, omron file
log-symptom: headache again, my stomach hurts, threw up, felt dizzy, fever of 101, coughing all night, migraine
symptom-timeline: when did this start, how long have i been sick, history of my headaches, show doctor my symptoms
test-results: my cholesterol, what was my a1c, lab results came back, blood work, thyroid number
explain-result: what does this lab mean, explain my mri, high on my blood test, understand my results
condition-page: living with diabetes, my asthma, high blood pressure what to do, moms heart failure, arthritis, epilepsy
cycle: when is my period, period is late, cramps, spotting, hot flashes, track my cycle, pms
pregnancy: how many weeks am i, im pregnant, baby due, kicks, contractions, positive test, trying for a baby
whats-due: when do i need a colonoscopy, mammogram, am i due for a checkup, what tests at 50, need a flu shot
shot-record: vaccine record for school, when was my last tetanus shot, proof of vaccination, kids shots, covid shot
allergy-history: allergic to penicillin, what am i allergic to, reaction to a medicine, broke out in hives from
eyes: my glasses prescription, order contacts, need new glasses, eye exam, pupil distance, broke my glasses
hearing: cant hear people, hearing test, hearing aid batteries, turn the tv up, hearing aid cost
equipment: cpap supplies, walker for mom, wheelchair repair, borrow a wheelchair, oxygen tank, test strips
access-card: what helps me at appointments, tell people im deaf, autism card, need a quiet room, talk to me slowly
bill-check: hospital bill is wrong, er bill 3000 dollars, charged for something they didnt do, itemized bill, doctor bill makes no sense
before-the-reset: met my deductible what should i get done, do it before january, use my fsa
get-records: copies of my medical records, get my chart, records from old doctor, xray copies
import-records: mychart download, portal file, bring in my health records
family-care: everyones appointments, health of the whole family, who needs what doctor, looking after mom and dad
trials: join a study, new treatment study, paid medical study
F06
help-now: need to talk to someone right now, dont want to be here anymore, crisis line, cant go on, 988
calm: heart is racing, cant calm down, breathing exercise, panic attack now, freaking out, so stressed, deep breaths
safety-plan: plan for when i feel suicidal, my warning signs and who to call, keep myself safe
craving: want a cigarette, really want a drink, urge to use, about to relapse, want to smoke
low-day: cant get out of bed, feel awful today, nothing matters today, having a bad day, feel like crap
check-in: how am i feeling, log my mood, feeling good today, mood today, meh
worry-time: cant stop thinking, worried about everything, mind wont stop, write down my worries, what if thoughts
one-thing: cant get started, too many tabs in my head, adhd day, just tell me one thing to do, paralyzed
enough: stuck scrolling, on my phone too much, stop scrolling, put the phone down, too much tiktok, screen time for me
thought-record: everyone hates me, im a failure, negative thoughts, thinking the worst, cbt
find-support: find a therapist, need a counselor, cheap therapy, support group, talk to a professional, therapist who takes my insurance
therapy: therapy tomorrow, what to bring up in therapy, last therapy session, tell my therapist
mood-meds: is my antidepressant working, new dose mood, zoloft, side effects mood
phq-9: am i depressed, depression test, depression screening
gad-7: do i have anxiety, anxiety test, how bad is my anxiety
patterns: why am i always sad on sundays, what makes me feel better, mood and sleep, mood and weather
early-signs: i can tell when im slipping, signs its coming back, before it gets bad
what-helps: what calms me, my triggers, things that set me off, coping skills
helped-before: will this ever get better, last time i felt like this, got through it before
gratitude: something good today, grateful for, thankful, three good things
reflect: talk something out, think out loud, sort out my feelings, need to vent
loved-one: my friend is depressed, worried about my brother, my kid is hurting herself, someone i love drinks, how to help him
boundaries: how to say no, toxic mother, he always leaves me angry, set limits with my family, people walk all over me, going through a breakup
grief: miss my dad, lost my wife, cant stop crying since he died, first year without her, miscarriage, what do i say at a funeral, what to say to someone grieving
hard-date: anniversary of his death, first christmas without mom, dreading the holidays, her birthday is coming and shes gone
recovery: days sober, aa meeting, 30 days clean, sober date, sponsor, slipped up last night
extra-lock: hide my mental health stuff, dont want anyone to see this, lock my mood notes
F07
bedtime: what time should i go to bed, get up at six, early flight bedtime, how many hours of sleep
wind-down: relax before bed, cant turn my brain off at night, bedtime routine, help me fall asleep
sounds: rain noise, white noise, fan sound, ocean waves to sleep
caffeine: is it too late for coffee, wine before bed, stop drinking coffee when
night-mode: wake me up, dim the clock, bedside clock, alarm, stop using my phone in bed, scrolling in bed, phone in bed
tired-today: exhausted can barely function, slept three hours, no sleep last night, zombie today, up all night with work
nap: take a nap, how long to nap, power nap, nap too late
easing: catching up on sleep, several bad nights, short on sleep this week, too tired to drive
diary: slept badly, went to bed at eleven, woke up at three, how did i sleep
trend: am i sleeping enough, sleep this month, average hours of sleep
what-affects: why do i sleep badly, does wine hurt my sleep, what helps me sleep
bedroom: room too hot to sleep, bedroom too bright, noisy bedroom, mattress is old
sleep-window: awake for hours at night, lie there awake, insomnia every night, wake up at 3 and cant get back
dreams: weird dream last night, keep having the same dream, remember my dream
snoring-check: wife says i snore, stop breathing at night, wake up gasping, snoring so loud, sleep test
machine: cpap mask leaking, clean my cpap, cpap hours, new cpap filter, apap
clinic-diary: sleep log for my doctor, two week sleep diary, sleep study
household: baby sleeping keep it down, everyones bedtime, quiet hours at home
night-feeds: baby up every two hours, whose turn to get up with the baby, newborn nights, up with the baby
child-sleep: toddler wont stay in bed, kid has nightmares, bedtime battles, drop the nap, how much sleep does a 5 year old need, wets the bed
body-clock: switching to nights, sleep during the day, jet lag from japan, clocks change, sleep after night shift
import-sleep: oura, fitbit sleep, watch sleep data, import my sleep
G01
trouble: water on the floor, toilet overflowing, smell gas, no hot water, heat not working, sparks from the outlet, sewage smell, where is the shutoff, co alarm going off, pipe burst
month: what should i do around the house this month, house chores for october, home to do
fraud: someone could steal my house, deed fraud, stranger filed papers on my house
mail: mail didnt come, package stolen from porch, hold my mail, informed delivery, neighbor got my mail
ready: ready for winter, is the house ready for a storm season, winter prep score, fire extinguisher inspection, check the fire extinguisher
season: get the house ready for winter, clean gutters, drain the hoses, spring house jobs, turn off sprinklers
wear: how old is my roof, when will the water heater die, how long do dishwashers last, furnace age, save up for a new roof
clean: house is a pigsty, what should i clean, last time i cleaned the oven, cleaning before guests, bathroom is gross
fix: patch a hole in the wall, faucet drips, door squeaks, replace a light switch, caulk the tub, toilet keeps running, unclog the sink
pros: need a plumber, good electrician, who fixed the furnace last time, roofer number, handyman
packet: explain the problem to the repairman, photos of the leak for the plumber, details of the problem
book: whats the paint color in the bedroom, everything about my house, filter size, house details
manual: manual for the dishwasher, how do i work the thermostat, instructions for the oven, oven code e2
paint: how many gallons, paint for a 12 by 12 room, paint the bedroom
floor: how much tile for the bathroom, boxes of laminate, square feet of carpet
plan: will the couch fit, measure my living room, move the furniture around, king bed fit
history: past repairs, who built this house, when was the roof done, old permits on my house
smart: what is my thermostat doing, camera offline, smart lock battery, doorbell not ringing
internet: cheaper internet, switch from comcast, internet deal is ending, better phone and internet
project: how is the kitchen going, bathroom project, contractor schedule, whats left on the remodel
quotes: three roof estimates, which contractor is cheaper, quote looks high, bid for windows, quote from the roofer, roofer quote seems high, is this quote too high
remodel: should i redo the kitchen, add a bathroom value, does a new deck pay off
jump: electric bill doubled, why is my water bill so high, gas bill higher than last year
energy: house is drafty, lower my electric bill, insulation, windows leak air, cost of heating
solar: solar panels worth it, solar salesman, how long till solar pays off
water: tap tastes like metal, brown water, is my water safe, water test, hard water, lead pipes
lease: when is my lease up, can i have a pet in my lease, rent due date, renew my lease, guest rules in my lease
repair: landlord wont fix the heat, tell my landlord about the leak, heater broken in my apartment, broken stove rental, mold in my apartment
mortgage: how much do i still owe on the house, pay off mortgage early, drop pmi, escrow went up, equity
rental: rent out my house, be a landlord, rent out a room, airbnb my place
guests: instructions for the house sitter, someone is staying at our house, wifi and door code for guests, how things work here
ask: when did we change the filter, question about my house, where is the breaker for
G02
still-driving: keeps leaving the stove on, is it safe for grandpa to live alone, grandpa forgets the stove, grandma got lost driving
cant-reach: stopped answering his phone, isnt picking up the phone, cant reach my dad, cant reach my mom, not answering my calls, check on my father, check on my mother, hasnt answered in two days, welfare check, wellness check, someone to knock on her door
two-of-us: time together with my husband, just us, feel distant from my wife, check in with my partner
on-my-own: if i fell nobody would know, who checks on me, living by myself, someone to check on me daily
far-apart: kids live far away, call grandma, family in another state, my brother overseas, visit my parents far away
load: i do everything around here, husband doesnt help, split the housework, not fair who does chores, mental load
away: im away for a week, who does my stuff while im gone, husband traveling for work, in the hospital who runs the house
board: get everyone out the door, morning rush, who needs what today, whats everyone doing today
week: who drives saturday, two kids two places, nobody can take her to practice, ride for soccer
pickup: who is getting the kids, can grandma pick her up, stuck at work who gets the kids, get him from school
activities: sign up for swimming lessons, kids classes, after school activities, too many activities, dance class
payday: allowance day, pay the kids, owe my kid allowance, how much allowance
rewards: sticker chart, earn points, prize for chores, star chart
kid-page: page for my daughter, kids own list, what my son has to do
list: send my husband a list, ask my wife to get, share a list with my family, honey do list
sitter: babysitter tonight, info for the babysitter, bedtime and allergies for the sitter, grandparents watching the kids
planner: summer camps, what to do with kids all summer, childcare gap in june, winter break plans
two-homes: is it my weekend, kids at their dads, custody calendar, swap weekends, holiday with my ex, whose night
milestones: she took her first steps, first word, baby rolled over, lost first tooth, baby book
growth: how tall is my son, weight percentile, growth spurt, measure the kids, height on the wall
baby: when did the baby last eat, wet diapers, last feeding, baby wont stop crying, which side, bottle ounces, how long did she nap
pickup-list: add grandma to the school pickup list, allowed to take my child from school, authorized pickup
parent: how is mom doing today, dads day, did mom eat, check on my dad, mom cant make decisions anymore, dad cant make decisions anymore, parent cant make decisions, cant decide for herself anymore
breaks: need a break from taking care of mom, exhausted caregiver, someone to sit with dad, respite care
visit: inlaws are coming, mom is staying with us, grandma visiting, get the guest room ready
meeting: talk as a family, family meeting sunday, agenda for the family
agreement: phone rules for my teen, curfew, screen time contract, rules everyone signs
tradition: what did we do last christmas, same as last year, yearly tradition, halloween again
change: tell the kids were moving, new sibling coming, tell the kids about the divorce, starting a new school worries
person: moms sizes and favorites, everything about my son, my husbands info
tree: whos my second cousin, how are we related, build a family tree, great grandparents
interview: questions for my daughters birthday, same questions every year, what do you want to be when you grow up
story: get grandpa to tell his stories, record my dad talking, stories about the war years, remember moms stories
gedcom: ancestry file, import family tree
records: find my great grandfather, census, ship records, birth records for ancestors, ellis island
health-tree: heart disease runs in my family, what did grandma die of, breast cancer in the family, family medical history
dna: 23andme, dna cousin, who is this dna match, centimorgans
G03
sell-many: price everything in the house, sell everything in the house, estate sale, price things for a yard sale, sell a whole house of things, clear out moms house
where: where did i put my, cant find the scissors, where are the christmas lights, lost my glasses, which drawer, where did i put the spare key, where did i put it, spare key
parts: do i have a screw for this, spare fuse, do i have batteries, extra key
label: label my boxes, qr code sticker, name tag for kids stuff, print a label
tag: what does the triangle mean, laundry tag, dry clean only, wash symbol
inventory: list everything i own, whats in the garage, stuff in the house, serial numbers, what is my stuff worth for insurance, list my stuff for insurance, everything i own for insurance
start-five: dont know where to start with my stuff, first things to list, write down my valuables
capture: add my new tv, take a picture of my things, add an item fast
name: whats in this box, pile of stuff, sort a pile, junk drawer
receipt: bought a new drill add it, add from receipt, keep the receipt with it
value: how much is my old guitar worth, antique clock value, is this vase worth anything, worth of my ring, record player worth
recall: is my crib recalled, my dresser recalled, recall on something i own
warranty: tv died is it covered, still under warranty, how long is the warranty, warranty on the washer
claim: list of what burned, list for the insurance after the fire, what was lost in the flood
theft: bike got stolen, garage broken into, serial number for the police, my laptop was taken
repair: fridge dying buy new, is it worth fixing the washer, fix the tv or get a new one, repair cost too high
care: clean a cast iron pan, leather couch care, oil the cutting board, get a red wine stain out, sharpen knives, dress alterations, prom dress alterations, hem my pants
setup: put away the christmas tree, set up the tent, how did this go together, take apart the crib
storage: paying for a storage unit, whats in storage, get rid of the storage unit
lending: who has my drill, neighbor borrowed my ladder, lent my jacket, borrowed from my brother give back
five: get rid of five things, clear out a little every day, too much junk, house is full of stuff
one-out: bought new shoes get rid of a pair, stop collecting stuff, one in one out
sell: sell my couch, facebook marketplace, sell old clothes, ebay, pawn, what price to ask
heirs: who gets grandmas ring, give my things to my kids, moms china
closet: nothing to wear, clothes i never wear, cost per wear, too many clothes, capsule wardrobe
pack: what clothes to pack, pack for cold weather, outfit for the trip
G04
held-load: movers wont give me my furniture, movers holding my things, movers want more money before they unload, movers raised the price
compare: which apartment is better, saw three houses, two places we like
scam: landlord wants a deposit before i see it, rental too cheap, craigslist apartment, zelle the deposit, landlord is out of the country
tour: going to see an apartment, look at a house today, what to check when touring, water pressure
questions: what to ask the landlord, ask the realtor, ask before renting
street: is this street noisy at night, safe neighborhood, what is the area like, parking at night there
listing: price dropped on the house, listing changed, house back on the market
cities: cost of living in denver, move to texas or stay, compare two cities, cheaper place to live
packet: apply for the apartment, proof of income for apartment, credit check for rent, application for a rental
roommates: split rent with bigger bedroom, split rent by room size, who pays more rent, bigger room pays more, roommate rules, moving in with friends, who pays what with roommates, roommate wont pay, split rent with a bigger bedroom, who pays more for the big room, bigger bedroom rent
starter: off to college need stuff, dorm list, first apartment needs, what to buy for my first place, pots and pans to start
deposit: landlord kept my deposit, clean before moving out, deposit not returned, take pictures when i move in
afford: how much house can i buy, how much rent can i pay, income for a 300000 house, too much rent
rent-buy: keep renting or buy, should i buy a house now
buying: made an offer on a house, steps to buy a house, closing day, earnest money, first time home buyer
findings: inspection found problems, ask the seller to fix, bad roof on inspection, foundation crack inspection
selling: two offers on my house, what will i make selling my house, realtor commission, sell without a realtor
next: what do i do next for the move, whats left before we move
plan: were moving in june, when to start packing, moving checklist, eight weeks until we move, moving across the country
boxes: which box has the coffee maker, label moving boxes, box number, found an unlabeled box
lighten: take the couch or leave it, sell before we move, too heavy to move, buy new there
tell: update my address, tell the bank i moved, mail going to my old house, usps change of address, moved who to tell, tell everyone we moved, we moved, new address who to tell
services: shut off the electric at the old house, start water at the new place, internet at the new house, cancel utilities
day: moving day, movers are here, keys and first night bag
first-month: just moved in now what, first week in the new house, change the locks, new state new license
kids-pets: move with a cat, kids sad about moving, new school after moving, dog in the car for the move
budget: how much does moving cost, uhaul or movers, moving truck price
movers: is this moving company legit, movers want cash, reviews for movers, mover wants a deposit
claim: movers broke my tv, movers lost a box, movers wont deliver my stuff, damaged by movers
help: help me move, pay for moving, job paying for my move, friends to help move
abroad: moving to canada, move overseas, visa to live in, ship my stuff to another country
G05
emergency: dog is throwing up, cat isnt eating, dog hit by a car, cat cant pee, dog having a seizure, pet er, dog limping, dog fight at the park, attacked by another dog, dog got bit
chocolate: dog ate a brownie, ate a hershey bar, how much chocolate is bad
safe: can dogs eat grapes, is this plant bad for cats, dog ate gum, can cats have milk, dog ate an onion
first: whats wrong with my pet care, what does my dog need, pet to do
lost: dog got out, cat is missing, lost dog poster
found: i found a dog, found a dog, found a cat, found a stray, stray dog in my yard, dog followed me home, dog with no collar, scan for a chip
evacuate: evacuate with pets, hotel that takes dogs in a hurricane, pet go bag
today: did anyone feed the cat, who walked the dog, dog already ate, feed the fish
due: rabies shot due, flea medicine, heartworm pill, when is the next shot, dogs weight, cat vaccines
food: out of kibble soon, how much to feed my dog, switch dog food, dog food left, new cat food
recalls: dog food recall, bad pet treats
record: vet records for the groomer, proof of rabies, shot record for boarding
vet-visit: vet tomorrow, what to tell the vet, taking the cat to the vet
training: teach my dog to sit, puppy potty training, crate training, dog pulls on the leash
behavior: cat peeing outside the box, dog barks all day, why does my cat, dog chews everything, dog is scared of thunder, dog growls, keeps peeing inside, puppy keeps peeing inside, dog peeing in the house
wellbeing: old dog suffering, is it time, quality of life dog, good days and bad days
costs: how much does the dog cost, spent on the cat, pets are expensive
insurance: pet insurance worth it, insure my puppy
help-paying: vet wants 2000, low cost spay, vet payment plan, cheap shots for dogs, cant pay the vet
visits: dog groomer appointment, boarding dates, dog walker came, daycare for the dog
sitter: instructions for the cat sitter, someone watching my dog, feeding instructions
license: dog tag from the city, how many dogs can i have, is my breed allowed, register my dog
travel: take my dog to canada, fly with a cat, health certificate for dog, dog on a plane
adopt: should we get a dog, thinking about a puppy, shelter dog, right pet for us
meet: brought home a kitten, introduce the new cat, first week with a puppy, cat hates new dog
birthday: dogs birthday, gotcha day, picture of the cat every year
remember: my dog died, lost our cat, ashes, had to put him to sleep, how to tell kids the dog died
tank: betta fish, cloudy tank, ammonia, change the tank water, gecko, hermit crab, tank temperature
flock: how many eggs today, hens stopped laying, chicken feed, ducks
hive: varroa, check my hive, honey harvest, swarm, mites
G06
roadside: car wont start, flat tire, stuck on the side of the road, need a jump, ran out of gas, locked keys in the car, aaa, car stuck in snow
light: yellow light on my dash, engine light, light with an exclamation point, tire light, blinking light car, oil light
crash: got in an accident, someone hit me and drove off, backed into a pole, got rear ended, scratched someones car
parked: where did i park, what level am i on, remember my parking spot
stations: cheapest gas near me, charge my ev, gas on the way, tesla charger
first: what does my car need, car to do list, car stuff due
next: oil change due, when was my last oil change, rotate the tires, changed the oil today, car service
ideas: what maintenance does a honda need, timing belt when, maintenance at 60000 miles
tires: tires are bald, tread depth, penny test, snow tires, tire size, psi for my tires, need new tires
recalls: recall on my car, airbag recall, is my toyota recalled
diy: change my own oil, replace wiper blades, change a headlight, what oil does it take, air filter, torque for lug nuts, how tight are lug nuts, lug nut torque
shop-sheet: car makes a grinding noise tell the mechanic, taking the car in tomorrow, brakes squeal, steering wheel shakes, car pulls to one side, car pulls left when i brake
fair-price: mechanic wants 900 for brakes, repair quote seems high, am i being ripped off, cost to replace alternator
repair-or-replace: keep fixing this car or buy one, transmission died worth it, 200000 miles, junk my car, kelley blue book, blue book value, kbb
mpg: filled up the tank, miles per gallon, gas mileage got worse, 40 dollars of gas
real-cost: what does my car cost a year, car is eating my money, own two cars cost
papers: registration expires, when is my inspection, renew my tags, car insurance card expires, plate number, lost my car title, register my car after moving, new state car registration, plates after a move
glove-box: papers to keep in the car, registration and insurance in the car
teen: son is learning to drive, log driving hours, permit hours, night driving hours, road test, kid just turned 15 driving, learner permit, my teen wants to drive, driving practice hours
car-seat: baby seat too small, when can she face forward, booster age, move to the front seat, car seat expired
history: all the work done on my car, service records to sell my car
look-over: checking out a used car, what to look for buying used, test drive, private seller car
compare: honda or toyota, which car should i buy, suv or minivan, two cars im looking at
vin: carfax, vin number check, was this car wrecked
crash-facts: is this car safe, crash test rating, real mpg of a car, safest car for a teen
sale-safe: buyer wants to send a check for my car, car seller wants a deposit, car too cheap, meet to sell my car
bill-of-sale: sold my car what paperwork, sign over the title, sold the truck, plates after i sell
boat: launch the boat, boat registration, life jackets, winterize the boat trailer, jet ski
bike: flat on my bicycle, bike chain, tune up my bike, bike brakes, kids bike size, e-bike
season: store the motorcycle for winter, put the mower away, get the camper out, winterize the rv
H01
dates: contract ends soon, when does my contract renew, notice deadline, promise i made
keep-leave: break my contract, get out of my phone contract, is it worth staying, fee to cancel early, stuck in a contract, gym took money after i cancelled, took money after i cancelled, still charging me after i cancelled, charged after canceling
before: about to sign something, should i sign this, sales guy wants me to sign today, sign a lease tomorrow
change-mind: signed yesterday and regret it, three days to cancel, door to door salesman, timeshare, buyers remorse
read-it: what does this contract say, find the catch, gym contract fine print, long agreement, scary words in a contract, arbitration
compare: they changed the terms, new version of the contract, terms of service update, what did they change
lawyer-page: what to ask a lawyer about this contract, have a lawyer look at it
agreement: handshake deal enough, write up a deal with a friend, sell to my neighbor in writing, loan agreement for family, paper we both sign
year-cost: stuff im locked into per year, how much are my contracts, everything i signed up for
talk: going back and forth on the price, their last offer, where did we leave it, negotiating a deal
work-paper: job wants me to sign a noncompete, can i work for a competitor, nda, severance papers
who-fixes: landlord or me who fixes it, who is responsible for the repair, is it the store or the maker
ask-ai: ask ai about a contract, chatgpt contract
H02
dates: when is my court date, deadline to answer, response due, hearing coming up
file: whats happening with my case, case number, my lawsuit so far, notes on my case
letter: demand letter, write to the other side, cease and desist, letter before i sue, letter to a judge
find-help: cant afford a lawyer, public defender, legal aid, pro bono, need legal advice, got served
safe: leaving an abuser, hide where i live, he found my new address, court and safety
small-claims: neighbor broke my fence wont pay, sue my old roommate, take someone to court for money, contractor took my money, won my case how do i get paid
court-day: going to court tomorrow, what to wear to court, what to say to the judge, first time in court
packet: summary for my lawyer, meet my lawyer, facts of my case
proof: text messages as proof, screenshots for court, witness, do i have enough evidence
lookup: find my case online, look up someones court case, docket
ticket: got a speeding ticket, fight a parking ticket, red light camera, points on my license, traffic school
jury: got a jury summons, get out of jury duty, missed jury duty, jury duty pay
order: restraining order against my ex, protective order expires, he broke the order
money: what will this lawsuit cost, how much could i win, collect a judgment, he owes me from court
settle: they offered to settle, take the settlement, settlement offer too low
lawyer: lawyer bill too high, lawyer wont call me back, retainer, how much is my lawyer charging
family: child support late, change custody, modify child support, papers for the divorce, adopt my stepson, mom cant make decisions anymore, dad cant make decisions anymore, parent cant make decisions, cant decide for herself anymore
mediation: mediator, meet with a mediator, work it out without court
new-name: change my last name, back to my maiden name, change my childs name, legal name change
immigration: green card application, visa expires, citizenship interview, daca, uscis case, sponsor my wife
work: fired unfairly, sue my employer, hurt at work, workers comp denied, slipped at work, boss retaliated
hide: dont let my family see my case, private legal matter
sealing: old arrest still showing up, clear my record, expunge, dui from years ago, juvenile record
H03
after-death: my dad just died what do i do, someone passed away, husband died, who do i call when someone dies at home
tell: tell social security she died, notify the bank of a death, close moms accounts, call companies after a death
certificates: copies of the death certificate, how many death certificates
executor: im the executor, settle moms estate, probate, letters of administration, pay her bills after death
ready: no will yet, should i have a will, do i need an estate plan, havent done my will, get my affairs in order
review: update my will, will is ten years old, divorced since my will, new grandchild will
packet: meet the estate lawyer, what to bring for a will
will-trust: will or trust, living trust, avoid probate, do i need a trust
sign: witnesses for my will, notarize, is my will valid, does a will need to be notarized
papers: where is moms will, where do i keep my will, find the deed, important papers when im gone, where is the original will, where is the will, find the original will, original of my will
heirs: who gets my house, who gets what when i die, leave money to my grandkids, cut someone out, who gets my dads house, who gets the house, who inherits, no will who gets it, who gets moms house
worth: size of my estate, estate tax, what would i leave behind
keepsakes: sisters fighting over moms things, who gets the ring, leave my watch to, divide moms stuff
guardians: who gets my kids if we die, godparents, choose a guardian, guardian for my special needs son
card: if i die what to do first, first two days, who to call if i die
book: my wife wouldnt know where anything is, instructions for my family, in case something happens
release: let my wife in if something happens to me, dead man switch, unlock if i dont answer
money-after: will my family be ok without me, survivors, income if my husband dies, widow money
keep-close: which bills to cancel after death, stop dads subscriptions, moms phone bill after death
digital: moms facebook after she passed, dads email password after death, photos on her phone after death, memorialize
care: dont keep me on machines, living will, healthcare proxy, dnr, who decides if im in a coma, organ donor
service: songs for my funeral, cremate me, what i want for my funeral, plan my own funeral, scatter my ashes
later-letter: letter for my daughters wedding, letter to my kids when im gone, message for later, goodbye letter
parent: get my parents to make a will, talk to mom about her wishes, dad wont talk about his will, moms power of attorney
I01
trip: florida trip, whole plan for our vacation, my trip details, itinerary
ready: leaving in a week what do i need to do, passport ok for the trip, get ready for vacation, stop the mail before vacation, shots for travel
days: what to do each day in rome, plan our days, itinerary day by day, too much in one day
confirm: paste my booking, hotel confirmation email, add my flight, confirmation number
cancel: cancel the hotel free, last day to cancel, refundable booking, cancel my trip, my flight got canceled, flight was canceled
fly: what time to leave for the airport, flight tomorrow, gate, tsa rules, check in for my flight, seat on the plane, bring this on a plane
stay: hotel or airbnb, which hotel, compare rentals for vacation, resort fee
rights: flight got canceled, airline lost my bag, delayed five hours, bumped from my flight, missed connection
pack: what to pack for the beach, packing list, forgot my charger, carry on only, pack for kids
folk: fly with a baby, stroller on the plane, wheelchair at the airport, kid flying alone, fly pregnant, car seat on the plane
access: roll in shower, hotel wheelchair, elevator at the hotel, walker on a cruise
card: emergency info while traveling, embassy number, lost passport abroad, hospital overseas
land: exchange money, tip in italy, plug adapter for europe, say thank you in japanese, customs form
budget: how much will disney cost, cost of the trip, spending on vacation, cheap vacation
split: who paid for gas on the trip, split the cabin, trip expenses with friends, she paid the hotel
vote: everybody pick a weekend, when can everyone go, group vote on dates, reunion dates
points: pay with miles or cash, use my points for a flight, airline points
commute: usual way to work today, traffic to work, train to work
transit: when is the next bus, bus pass, subway fare, train schedule
passes: ez pass, toll bill, parking permit, parking meter, monthly parking
drive: how long is the drive to, gas for the road trip, stops along the way, where to stop overnight
ideas: where should we go for spring break, cheap places to go, getaway, somewhere warm
copy: same trip as last year, go back to the lake again
lesson: what went wrong on our trip, next time bring, notes for next trip
been: states ive been to, countries i visited, map of where weve been
I02
weekend: bored on saturday, what to do with kids today, rainy day with kids, something to do today, nothing to do this weekend, half a day free
three: plan my saturday, quick plan for today, pick something for us to do
guests: friends visiting from out of town, show my cousin around, best of our town
spot: our favorite park details, notes on a place, when is it busy
eat: somewhere to eat, place for dinner tonight, vegan restaurant, good breakfast place, kid friendly restaurant, open late food, restaurant for ten people
tables: reservation for four, waitlist, get a table, no show fee
ticket: my tickets for saturday, qr code ticket, where are my tickets, sell my extra ticket
near: farmers market this weekend, festival near me, fireworks tonight, whats happening in town, fair this weekend
safe: first tinder date being careful, walking home at night, share my location, blind date, ride home drunk, out with strangers
cheap: free things to do, no money weekend, cheap fun, free outdoor movie
pay: discount at the zoo, cheaper tickets at the door, museum pass
works: is it loud there, ok for a stroller, too long to stand, autism friendly
access: wheelchair ramp, are there steps, accessible bathroom, can a scooter get in
parks: playground with a fence, dog park, splash pad, park with bathrooms
together: date night idea, night out with my wife, see my friends more, girls night
season: pumpkin patch, christmas lights, cherry blossoms, apple picking
stay: time off but staying home, vacation at home, be a tourist here
visit: we went to the zoo, loved that restaurant, been there today
outings: how much do we spend going out, zoo membership worth it
challenge: try every pizza place, visit all the parks, bucket list for our town
newhere: just moved find a pharmacy, need a library and grocery store here
I03
town: my town info, city website, town hall hours, when is trash day
where-goes: where do i throw out batteries, is pizza box recyclable, old paint, throw away a mattress, e-waste
new-here: just moved here what do i do, new to the area, new neighbor tasks
read-flyer: photo of a flyer, poster on a pole, add from a flyer
roads: main street torn up, road closed, construction on my way, detour, bridge closed
news: local news, whats going on in my hometown, news from where my mom lives
street: neighbors name, who lives next door, new people across the street, neighbors phone
borrow: borrow a ladder, does a neighbor have a truck, need a tent for one night
welcome: bring something to new neighbors, say hi to neighbors, new family moved in
groups: my clubs, running club, moms group, book group in town, join a group
block: plan a block party, block captain, street clean up
vote: poll the neighbors, do the neighbors want a speed bump, ask the street
split: neighbors share a snowblower, who paid for the block party
start: start a community garden, start a club, little free library, petition for a stop sign
who-to-call: loud neighbors, dead raccoon in the road, power line down, stray dog, water main break, non emergency number
shops: is the pharmacy open, hardware store hours, open sunday, good dry cleaner
help-near: free clothes, food pantry near me, help with rent near me, need diapers
rides: mom needs a ride to the doctor, ride for a senior, no car how do i get there, give someone a lift
sirens: why are there sirens, loud boom, helicopters overhead, tornado siren test, fireworks or gunshots, was that a gunshot, loud boom outside, heard a bang
whats-on: anything happening at the library, parade, high school game, town supper, town calendar
sales: garage sales saturday, thrift, yard sale route, rummage sale
volunteer: where can i help in town, animal shelter volunteer, coach kids, read to kids
lost: found a wallet, lost my keys at the park, found someones phone, lost teddy bear
numbers: how many people live here, crime in my area, average income here, population of my town
I04
here: what used to be here, old story about this street, what happened in this town
today: this day in local history, anniversary of the flood
left: historic sites i havent seen, museums left to visit
nations: native people who lived here, whose land was this, tribe that lived here
timeline: history of our town in order, when was the town founded
names: why is it called that, how did our street get its name, name of the creek
events: historical society talk, theyre tearing down the old mill, open house historic home, ghost tour
house: who lived in my house before, how old is my house, history of my address
notebook: looking into an old mystery, research about my town, my history research
should-be: which records would he be in, what records exist for 1900
where-look: where do i find old records, county archives, who has old photos
papers: old newspaper about my grandfather, obituary from 1950, newspaper archive
tour: walking tour, historic walk downtown, self guided tour, field trip to local history, history walk with a class
hunt: scavenger hunt, treasure hunt around town, class field trip, field trip to local history, field trip ideas history
trip: history stops on our road trip, historic markers on the way
then-now: old photo of downtown same spot, before and after photo of a street, how it used to look
maps: old maps of my town, street that isnt there anymore, sanborn
listen: hear an old interview, oral history, listen to town history
interview: record an old neighbor, interview an old timer about the town, capture a story
type-it: cant read this cursive, transcribe an old letter, old handwriting, grandmas diary
graves: find a grave, where is my great grandmother buried, clean a headstone, cemetery visit
preserve: old photos falling apart, save an old bible, keep a newspaper clipping, digitize slides, old vhs tapes
I05
now: do i need an umbrella, is it going to rain on us, weather right now, whats the temperature
forecast: weather this weekend, weather tomorrow, ten day, will it snow
wear: do i need a jacket, what should the kids wear today, coat weather, how do i dress for the cold, what to wear at 10 degrees, dress for 10 degrees
warnings: tornado warning what do i do, flash flood, alert on my phone, watch or warning, take shelter
alert-rules: will my phone wake me for a tornado, alerts at night, too many weather alerts
move-plans: rain on the cookout, move the party inside, game rained out, plans if it storms
best-hour: best time to mow, when will the rain stop, dry time to walk the dog, best hour for a run
limits: too hot for the baby, too cold for recess, heat and grandpa, how long outside in the cold, dog paws hot pavement
plan-kit: flashlight and water supply, ready for a hurricane, what should be in a go bag, family meeting place, how much water to store
outage: lights just went out, no power, electric is out, when will power come back, generator
storm: where is the hurricane, track the storm, storm path, snowstorm coming
after-storm: tree on my roof, shingles blew off, flooded basement after storm, hail dents, clean up after a tornado
hazards: do i live in a flood zone, earthquake risk here, wildfire risk, what disasters happen here
nearby: did you feel that shaking, earthquake just now, smoke in the air, fire near us
sky: when is sunset, full moon, meteor shower tonight, what planet is that, when does it get dark
log: we got 9 inches of snow, rain gauge, how much did it rain, low was 12 degrees
climate: weather in arizona all year, is it hotter than it used to be, average temperature in may
score: forecast was wrong, weatherman always wrong, which weather app is right
station: backyard weather station, my thermometer outside, connect my weather station
air: pollen today, air quality, sneezing outside, uv index, smoke bad for asthma
trip-weather: weather in orlando next week, weather for our vacation, will it rain on our trip
drive: roads icy, safe to drive tonight, fog, snow on the highway, drive in the storm
school: will school close tomorrow, snow day, two hour delay, is school closed tomorrow, snow day tomorrow
wall: weather on the kitchen tablet, print the forecast, weather display
J01
today: good day to be outside, go outside today, where should i go outdoors today
plan: going hiking alone tell someone, let someone know where i am, back by six, trail plan for my wife
before: what do i need for a hike, permit for the park, trailhead parking, is the trail open
totals: how many miles have i hiked, peaks ive climbed, national parks ive been to
find-trail: easy hike near me, hike with a stroller, dog friendly trail, waterfall hike, flat trail
month: wildflowers now, what is blooming, whales now, fall colors now
water-now: is the river too high, water temperature, lake level, is it safe to swim, river flow
ice: is the ice thick enough, safe to skate on the pond, walk on the lake
tides: high tide today, low tide when, tide chart
float: kayaking saturday, paddle plan, canoe trip, tubing down the river
fish: caught a huge bass, log my catch, 18 inch trout, what bait worked
camp: camping this weekend, campsite reservation, camping gear list, tent sites, rv campground
add-find: found a cool rock, found a shell, shark tooth, add to my rock collection
rock: what kind of rock, shiny gold rock, is this a fossil, is this gold, purple crystal, heavy black rock magnet
ground: what is under my house, bedrock, geology here
climb: sent a route, climbing gym, 5.10, belay, bouldering
cave: going in a cave, cave gear, spelunking
quakes: volcano erupting, big earthquake, recent quakes
test-water: test the creek, ph of the stream, stream sampling, is it safe to swim here, is the water clean enough to swim
tally: beach cleanup, picked up trash on the trail, bags of litter
label: label my rocks, specimen label
pack: backpack too heavy, base weight, backpacking gear, what my pack weighs
land: who owns this land, topo map, ridge and valley, read a map
dark: dark sky place, see the milky way, stargazing spot
may-take: can i take rocks from the park, pick up shells legal, keep an arrowhead, take driftwood
gpx: track from my hike, import a trail, garmin hike
beach: beach today, flags at the beach, jellyfish, rip currents, water quality at the beach
fish-rules: do i need a fishing license, how many trout can i keep, size limit, when does fishing season start
eat: can i eat fish from this lake, mercury in fish, how much tuna
dive: scuba log, fly after diving, dive computer, snorkeling
J03
log: saw a deer in the yard, saw an owl, log a sighting, spotted a fox
back: when do hummingbirds come back, geese leaving, when do the monarchs come
life: every bird ive seen, my bird list, new bird for me
animal: what is this animal, something in my yard at night, was that a coyote or wolf, big brown bird, animal with a long tail
signs: what made these tracks, poop in my yard, what is that howling, bird sound, scratching noise in the attic
ask-ai: ask ai what animal, chatgpt photo of a bird
targets: birds i havent seen yet, rare bird near me, what birds are here now
bird-file: ebird upload, submit my checklist
near: what animals are around here, snakes around here, whales spotted, bears near here
yard: squirrels eating the bird feeder, keep deer out of the garden, when to clean the feeder, attract butterflies, moles in the lawn, groundhog under the shed
regular: same fox every night, that crow keeps coming back
nest: birds nesting on my porch, eggs in the nest box, baby birds in the birdhouse
yard-year: birds in my yard this year, visitors to the feeder
camera: trail cam pictures, sort trail camera photos, deer on camera
bug: tiny brown bugs in the kitchen, bugs in my bed, is this a termite, ants everywhere, black widow or not, bug with lots of legs, moths in the pantry
bite: got stung, bit by a dog, spider bit me, bat in the bedroom, snake bit, bite is swelling, wasp nest sting
rescue: baby bird fell out of the nest, found a baby bunny, hit a deer still alive, hurt owl, cat caught a bird, orphaned squirrel
danger: bear on the trail, coyote following my dog, are there poisonous snakes here, mountain lion, alligator, raccoon acting strange
counts: count birds for science, christmas bird count, count butterflies
protected: rare animals here, endangered species near me, is this turtle protected
J04
care: water the plants, when do i fertilize, repot, which plants need water today, forgot to water
light: not enough sun for my plant, what window for a fern, grow light, shady room plants, plant for a dark apartment, plant for a dark room, low light plants, no sunny window
now: can i plant tomatoes yet, what can i plant in march, when to plant garlic, too late to plant
bed: raised bed layout, how far apart to plant, what grows next to tomatoes, plan my garden
frost: will it freeze tonight cover the plants, last frost date, what zone am i in, bring plants inside
money: did my garden save money, garden cost, worth growing my own
seeds: old seeds still good, seeds didnt come up, how long to sprout, germination
cuttings: grow a plant from a cutting, root in water, propagate, succulent leaf
swap: extra zucchini, give away tomatoes, plant swap, trade seeds
harvest: picked ten pounds of tomatoes, first tomato, how much did i grow
lawn: brown spots in my grass, when to seed the lawn, crabgrass, lawn full of dandelions, how short to mow, moss
tree: tree is leaning, dead limb over the house, prune the apple tree, bark falling off, hire an arborist
compost: compost smells, can i compost this, compost not breaking down, fruit flies compost
soil: ph of my soil, lime, clay soil, soil test results
water: sprinkler timer, drip irrigation, sprinkler head broken, rain barrel, how much water should a cactus get, how often to water
wrong: leaves turning yellow, something eating my tomatoes, white stuff on my plant, plant is dying, spots on leaves, aphids, blossom end rot, fire blight, branches look burned, blight on my tree, black spots on leaves
local: master gardener, extension office, garden question for an expert
ask-ai: ask ai about my plant, chatgpt plant photo
what: what is this plant, weed or flower, name this tree, vine with three leaves, purple flower in the yard
belongs: is this plant invasive, native plants for my yard, plants for bees
forage: wild berries spot, where i found ramps, blackberries by the road
bloom: when do the lilacs bloom, first daffodil, leaves changing color
pollen: sneezing like crazy every spring, allergies acting up, itchy eyes, ragweed, hay fever
life: wildflowers ive seen, plant life list
toxic: touched poison ivy, is this berry poisonous, are lilies bad for cats, kid ate a leaf, rash from a plant, kid ate a berry from the yard
away: who waters my plants on vacation, plant sitter
plot: community garden plot, my allotment, garden plot rules
J05
log: found a mushroom, saw a big orange fungus, log a mushroom
photos: take a picture of a mushroom, which parts to photograph
print: spore print, mushroom cap on paper
life: mushrooms ive found, fungi list
key: mushroom in my yard, identify a mushroom, white mushroom ring, brown mushroom on a tree
pairs: chanterelle or jack o lantern, look alike mushrooms, false morel, tell them apart
never: can i eat this mushroom, is this mushroom safe, edible mushroom, eat wild mushrooms
ate: my kid ate a mushroom, dog ate a mushroom, sick after mushrooms
season: when do morels come up, after rain mushrooms, good time for mushrooms
pick: allowed to pick mushrooms in the park, foraging rules
mold: black stuff on the bathroom wall, mold in the basement, moldy smell, mold after a leak, clean mold
plants: white powder on my squash, rust on my roses, rings on my lawn, fungus on leaves, mushrooms in my mulch
starter: feed my sourdough, starter smells, starter not rising, liquid on my starter
bread: bread schedule, when to shape the dough, dough didnt rise, bake tomorrow morning, proof overnight
brew: kombucha second ferment, pickles are cloudy, homebrew beer, kimchi, sauerkraut smells, vinegar mother
grow: mushroom grow kit, oyster mushrooms in a bucket, shiitake log
lichen: green stuff on the tree bark, crusty stuff on rocks, lichen
read: how do mushrooms grow, what is a fungus, learn about fungi
J06
tick: tick on my dog, found a tick on me, pull out a tick, bullseye rash, tick stuck
bites: mosquitoes are bad, bug spray, when is tick season, standing water
water: drink from a stream, boil water notice, camping water filter, well water safe
sick: sick after swimming, diarrhea after camping, itchy after the lake, swimmers itch, sick from the creek
bloom: green scum on the lake, blue green algae, can the dog swim in green water, lake closed algae
tank: green water in my aquarium, brown slime in the fish tank, hair algae, pond is green
key: wiggly thing under the microscope, what is this in pond water, tiny creature
size: how small is a bacteria, microscope scale, measure a cell
life: tiny things ive seen, microscope list, tardigrade
lab: mold on bread experiment, log my experiment, petri dish, yeast balloon
kids: microscope for the classroom, science lesson germs, handwashing experiment
soil: worms in my soil, what lives in compost, soil life
seaweed: what is this seaweed, kelp washed up, slimy green beach stuff
glow: glowing waves, bioluminescence, fireflies in the water
projects: report algae, test water for scientists, citizen science water
K01
read: read the news, whats new, open my feeds, headlines, unread
page: news for today just the best, short news, morning news, catch me up on news
queue: something to read or watch in 20 minutes, listen to an article, videos i saved
search: where did i read that, article about bees i saw, find that article
for-us: news that affects us, anything in the news about my car, news about my bills
follow: follow a website, subscribe to a youtube channel, newsletter, substack, follow a subreddit
keep: save this link, save an article for later, bookmark, keep this page, pocket
packs: good sources about gardening, news about my town sources, starter feeds
page-watch: tell me if this page changes, watch for tickets on a page, page updated, when the city site changes, tell me when a page changes, watch a website for changes
mute: hide posts about, stop seeing a topic, mute a word, block someone
rule: automatically star posts, if a post mentions, filter my feed
why: why is this in my feed, why did i get this post
stories: all coverage of one story, follow a news story, whats the latest on that story
make: turn this post into a task, add this article to my calendar
around: comments on this post, what people say about this article, reddit thread
share: send this story to my sister, share an article, read together
marks: my highlights, what i underlined, highlighted text
fix: feed stopped working, feed is broken, no new posts from a site
report: is this newsletter worth it, sources i never read, too many feeds
settings: feed settings, how often to refresh, change all my feeds at once
stats: how much news do i read, time reading
bring: feedly, inoreader, google reader, opml, switch from my old reader
K02
days: whats coming up, what am i doing this week, whats on friday, my schedule
quick: dentist tuesday at 3, add an appointment, put it on the calendar, lunch with sam friday
leave: when should i leave, how long to get there, be there by nine, traffic to my appointment
prep: what do i need for my appointment, meeting tomorrow get ready, bring to the appointment
clashes: two things at the same time, overbooked, too much on tuesday, conflict on my calendar
repeat: every other thursday, last friday of the month, repeating event, recurring meeting
once: skip this week only, move just this one, practice canceled this week
shifts: work 4 on 3 off, put my shifts on the calendar, rotating schedule, nurse schedule
birthdays: whose birthday is it, moms birthday, birthdays this month, wedding anniversary
holidays: is monday a holiday, next long weekend, federal holidays, when is thanksgiving, when is easter
countdown: how many days until christmas, days until my trip, countdown to
find: when are we all free, schedule a call with three people, find a time for dinner with friends
host: planning a birthday party, having people over, baby shower, bbq at our house, retirement party
day-of: schedule for the wedding day, party day timeline, run of show
seats: seating chart, who sits by who, tables at the wedding
big: wedding vendors, pay the caterer, photographer deposit, dj, venue balance due
blocks: block off time, time for deep work, plan my hours, schedule time to study
buffers: back to back meetings, time between appointments, need breathing room
backward: work back from the date, invitations out by when, when do i need to start
time: where does my time go, how much time in meetings, hours spent this week
bring: ics file, import google calendar, outlook calendar, export my calendar
K03
capture: need to remember to, add a task, remind me to call, dont let me forget, buy stamps
now: what should i do right now, got ten minutes, so much to do, low energy tasks, im bored and need to be productive
do: work on this task, start a task, timer on a task
done: took out the trash, finished that, check it off, already did it, crossed off
plan: plan my day, whats today look like, too much for today, organize my day, i have so much to do
errands: post office bank then groceries, route for my errands, best order for errands, stops on the way
here: im at walmart, at the store what do i need, while im here
break: big task too scary, dont know how to start cleaning the garage, smaller steps, steps for a big job
stuck: keep putting it off, been on my list forever, procrastinating on a task, cant get started on anything, cant get myself started, cant make myself start
load: too much on my plate, i cant do it all, overloaded, drop some tasks, way too much to do
someday: maybe one day, bucket list, not now but later, idea for later
template: same checklist every time, before vacation checklist, reuse a task list, closing checklist
life: big life change, having a baby what to do, everything for a wedding tasks
order: cant do this until, what comes first, waiting for the permit before
suggested: tasks you think i need, ideas for my to do list, what am i forgetting
when-then: when i get paid do this, automatically make a task, every time i travel
nudge: remind my husband, he still hasnt done it, ask again, follow up on a favor
hand: give this to my son to do, assign a task, ask someone else to do it
check: did my pushups today, meditated, drank my water habit, trying to drink water every day, keep my streak
goal: am i on track with my goal, lose 20 pounds goal, save 5000 goal, new years resolutions
review: sunday reset, plan next week, end of week, go over my list
finished: what did i get done this week, done list, things i finished
bring: todoist, import tasks, from another to do app, paste my list
K04
write: dear diary, write about today, journal entry, what happened today
photo: write about this picture, photo of today
start-me: dont know what to write, blank page, help me start writing
prompt: question to write about, journal prompt, writing idea
note: jot this down, quick note, write this down, voice note
paper: scan my old diary, photo of my journal, handwritten pages
find: find what i wrote about, entry about the beach, when did i write
on-this-day: this time last year, a year ago today, memories from today, what was i doing
five-years: same day every year, five year diary
habit: write every day, how often do i write, journaling streak
trends: am i happier this year, words i use most, mood in my journal
best-of: highlights of the year, year in review letter, best moments, christmas letter
where-was-i: what was i doing in 2015, where did i live in, what year did we go
story: write my life story, memoir, tell my story for my grandkids, my childhood
book: print my journal, make a book of my life, turn my diary into a book
photos: too many photos, pick the best pictures, delete duplicate photos, photo book
ask: ask me something next year, remind me to write about
answer: todays question, answer my question from last year
seal: letter to my future self, time capsule, open in ten years, do not open until
meeting: boss is talking take this down, notes from a meeting, who said they would do what, minutes for the pta
decided: why did i decide that, write down my decision, made up my mind
look-back: was it the right choice, how did that decision work out
lock: hide my diary, someone reads my journal, private entry
bring-in: day one, import my journal, old blog, notes from my phone
K05
add: add milk, put eggs on the list, need paper towels, add to the grocery list
left: what else do i need, whats left on the list, did we get everything
facts: my license plate number, shoe size of my son, locker number, model of my printer, gate code, what size filter
see: ask dad next time i see him, tell my sister when i see her, bring up with
tally: how many pushups so far, count laps, count cars, tap counter
again: same list again, reuse the packing list, restart my list, uncheck everything
ready: camping list, list for a new baby, ready made checklist, beach list
print: print my list, copy my list, list on paper
pick: choose for me, pick a name, random winner, who goes first, draw a straw
decide: should i take the job or stay, pros and cons, help me choose, torn between
rank: rank my favorites, top ten, put these in order, which do i like more
columns: table of plants, spreadsheet list, list with prices, track things in a table
smart: list that updates itself, automatic list, everything due this month as a list
know: list with prices and links, phone number in my list, dates in my list
send-on: turn list into tasks, move these lines, send list items to calendar
K06
find: find a document, where is my lease paper, search my papers, the letter about the roof, find the contract
given: who sent me this file, when did i get this, came from which email
used-in: where is this file used, same file in two places
things: no photo of my card, missing pictures of documents, receipt photo missing
expiring: when does my passport expire, license runs out, what is about to expire, renew this year
ids: my drivers license, my passport number, where is my birth certificate, social security card where, id card
missing: what papers am i missing, papers everyone should have, no birth certificate
proof: show proof of insurance, prove my address, proof of vaccination, show my card
snap: take a picture of this letter, snap this receipt, scan with my phone, scan a document
file-it: where should this go, put this file away, sort this document
pile: pile of mail, stack of papers on the table, box of papers, paperwork everywhere
packet: put papers together for, combine pdfs, send all documents, papers for the mortgage
two-languages: write to an office in spanish, ask for an interpreter, carta en ingles, english and spanish message
black-out: cover my social security number, hide account number, redact, cross out before i send
fill: fill out this pdf, same form again, forms ask my address, sign and send
shred: can i throw this out, old bank statements trash them, how long do i keep bills, what papers to keep, shred old bills
drawers: clean out the file cabinet, one drawer today, organize my file cabinet
same: two copies of the same file, newest version, duplicate files, which one is the final
emergency: papers to grab in a fire, important papers in one place, go folder, copies for my sister
take-all: download all my stuff, export everything, leave this app, copy of all my files
K07
remember-who: whats her name, guy i met at the party, neighbor with the red truck, forgot someones name
first-five: i have no friends, want more friends, who are my people, start with contacts
person: everything about sam, what do i know about my cousin
services: my hair stylists number, my doctor's phone, plumber we used, our accountant
connected: how do i know him, friend of a friend, who introduced us
call-order: if im hurt who do they phone, emergency contact, who to call first
week: havent called my aunt in ages, who should i call, catch up with someone, old friends
log: talked to my brother, called mom today, saw jen for lunch, we texted
before: seeing friends tonight whats new with them, kids names of my friend, what did we talk about last time
note: she likes tulips, his wife is named, allergic to cats remember, remember that he
like: text or call, best time to call her, doesnt like phone calls
kind: friend is in the hospital, her dad died what do i say, congratulate my cousin, send flowers, bring food, get well
owed: i owe him a call, owe a favor, promised to send, owe someone lunch
cards: christmas cards, who sent us a card, card list, thank you notes, wedding thank yous
copy-all: email the whole team, text everyone, message all the parents, group text
labels: envelope labels, print addresses, avery
check: is this still his number, old address, update contact info, email bounced
share: send someones number, share a contact, give out my sisters number
bring-in: import contacts, contacts from my phone, vcard, google contacts
merge: bobby is in here twice, duplicate contacts, same person listed twice
let-go: delete my ex, remove a person, stop reminding me about, dont want to see her name
date: meeting someone from an app, tinder, bumble, is he who he says, met online
L01
fix: printer wont print, phone wont charge, laptop wont turn on, screen is black, no sound, mouse not working, keyboard stuck, tv remote, tablet frozen, bluetooth wont connect
call-me: have my son call me about the computer, need someone to help me with this, ask for help with my phone
lost: left my phone in a cab, phone is gone, find my ipad, someone took my laptop, erase my lost phone
first: what needs attention on my devices, device problems now
repair-or: is my laptop worth fixing, 200 to fix the screen, old computer fix or buy new
repair-guide: replace my phone battery myself, open up my laptop, fix a cracked screen myself
how-to: how do i take a screenshot, turn off notifications, copy and paste, send a photo, make a video call, change my wallpaper, clear space on my phone, rotate the screen, i deleted a file by accident, get a deleted file back, recover a deleted file
easier: make the letters bigger, cant see the screen, voice control, read text out loud, louder ringer, shaky hands, captions on my phone
manual: manual for my router, instructions for my camera, how does this gadget work
family-help: fix moms ipad, help dad with his computer, set up grandmas phone, remote help
backups: are my photos safe, back up my phone, hard drive dying, icloud full, lose everything if my computer dies
protection: is my laptop encrypted, phone lock, if someone stole my laptop could they get in
health: phone dies by noon, battery wont hold a charge, ipad dies after an hour, laptop is hot, phone is full, storage almost full
bench: computer got slow, laptop slower than before, takes forever to start, speed up my computer
batteries: smoke detector chirping, which batteries does it take, change the remote batteries, key fob battery
parts: ink for my printer, what bulb is this, toner, replacement charger, watch battery
cables: which cord for my monitor, hdmi or displayport, usb c, connect laptop to tv, adapter
fit: will this ram fit, does this case fit, compatible with my
power: cost to leave the computer on, how much electricity does, space heater cost
dark: battery backup, ups, how long will the battery last in a blackout, charge phones without power
new-device: just got a new phone, set up my new laptop, new tablet now what
let-go: selling my old phone, wipe my laptop, recycle an old computer, trade in my phone, factory reset
loaned: work laptop give back, return the cable box, school chromebook, borrowed a charger
device: specs of my laptop, how old is my computer, serial number of my phone
server: nas, raspberry pi, home server down, what breaks if the server goes down
build: build a pc, parts for a gaming pc, power supply big enough
vintage: old commodore, retro console, old computer in the attic, floppy disks
L02
status: is facebook down, is it just me, website wont load, gmail not working, is zoom down, netflix not working
app-help: how do i use this app, excel help, app is confusing, zoom help, where is the setting in
shortcuts: keyboard shortcut for, ctrl z, faster typing, undo key
bug: app keeps crashing report it, tell the developer, error message
which-app: what app opens this file, best app to edit photos, app for scanning, open a heic
updates: what needs updating, update my apps, old software, my phone wants to update
systems: what version of windows, windows 10 is ending, ios version, macos on each computer
can-it: will my old phone get the new update, can my computer run windows 11, too old to update
before-update: should i install the new ios, is it safe to update, wait to update
trials: free trial ends, started a free trial, cancel before it charges me, trial about to charge
tech-bill: how much do i pay for apps, software cost, app store charges
licenses: product key for office, how many computers can i install, license key
overlap: two apps that do the same thing, paying for both, cheaper than adobe
get-data: download my data from google, export from an app, get my photos off facebook
permissions: which apps use my location, app wants my contacts, microphone access, camera access
reinstall: new computer install everything, set up my computer again, list of my programs
switch: iphone to android, windows to mac, switch to linux, move from
settings: what setting did i change, undo a setting, my settings list
convert: csv to table, turn this into a spreadsheet, json, convert a file
kids-app: is roblox ok for my kid, my kid wants snapchat, is tiktok safe for kids, app age rating, discord for a 12 year old, kids tablet limit apps, limit apps on the kids tablet, is this app ok for kids
ai-tools: is chatgpt keeping what i say, ai privacy, does it train on my data, copilot
site: my websites hosting, ssl certificate, domain renews, wordpress
self-hosted: update my docker, nextcloud update, home assistant update, plex
command: what does this command do, terminal, bash, powershell, regex
project: new release of, github project, watch a repo, open source
L03
wrong: wifi connected but no internet, internet not working, zoom keeps freezing, phone has no signal, one computer wont connect
speed-here: run a speed test, how fast is my internet, mbps
slow: internet so slow, netflix buffering, video keeps freezing, slow at night, games lagging
outage: internet has been out all day, comcast down, use my phone as a hotspot, when will the internet be back
dead-spots: no wifi in the bedroom, no bars in the basement, wifi doesnt reach the garage, mesh, extender
speed: do i need faster internet, 100 mbps enough, plan for four people streaming
credit: money back for the outage, paying for speed i dont get, internet was down all week refund
guest-card: whats the wifi password, give guests the wifi, qr code for wifi
who: stranger on my wifi, neighbor stealing my wifi, unknown device, kick someone off
router-care: restart my router, change my wifi password, router old, router login, router settings
kit: buy my own modem, modem rental fee, return the cable modem, which router
network: my internet account, provider number, network details
mobile: cheaper phone plan, too much data, switch from verizon, prepaid, add a line, phone bill too high
signal: no service at work, one bar at home, dropped calls, wifi calling, coverage
travel: use my phone in mexico, roaming charges, esim for europe, data overseas
moving: transfer my internet, internet at the new place, set up internet before moving
public: airport wifi safe, coffee shop wifi, forget a network
kids: block bad websites, wifi off at bedtime, internet filter for kids, what is my kid looking at
map: draw my network, what is connected to what
wired: which port, ethernet cable, switch port, patch panel
smart: alexa stopped turning on lights, smart plug offline, google home not responding, ring camera offline, thermostat lost wifi
addresses: ip address, vlan, subnet, static ip, dhcp
records: dns, mx record, who owns this domain, whois
remote: vpn into my house, port forwarding, open ports, remote desktop
L04
clicked: clicked a bad link, opened a weird attachment, typed my password on a fake site, gave them my bank info, let someone into my computer, gave a scammer the code, sent money to a scammer
scam: grandson in jail needs money, irs called for gift cards, text about a package, is this email real, microsoft called me, caller says my account is locked, romance scam, he asked me for money online, won a prize pay a fee
link: is this link ok, check a website address, short link, qr code safe, weird url
hacked: someone is in my email, my facebook got hacked, posts i didnt make, password changed and it wasnt me, locked out of my instagram, cant get into my account
breach: company got hacked my data, letter about a data breach, my info leaked, free credit monitoring
unsafe: husband tracks my phone, he checks my phone, someone put a tracker on my car, afraid at home, leave safely, stalker
checkup: am i safe online, make my accounts safer, security check, what should i do to be safe
urgent: security update now, dangerous flaw, patch now
two-step: turn on two factor, authenticator app, code by text, passkey, security key
leaked: was my password stolen, is my password any good, same password everywhere, pwned
freeze: freeze my social security number, lock my identity, stop someone being me
number: someone stole my phone number, sim swap, port out pin, phone suddenly no service
recovery: lost my recovery codes, backup codes, new phone lost authenticator, how do i get back in
weakest: which account is least safe, weak passwords, worst passwords
unlocks: if my email got hacked what else, account that opens the others, reset links go to
access: who has my netflix password, ex still has my passwords, shared accounts, sign out everywhere, old roommate has my login
close: kill my old myspace, delete my account, old account i dont use, close paypal
import: import from lastpass, bitwarden, list of my accounts, password manager export
privacy: facebook privacy, stop tracking me, ads follow me, turn off location, hide my profile
brokers: my address is online, whitepages, take my name off, people search sites, stop junk mail, telemarketers keep calling
aliases: who sold my email, spam started after, fake email address, hide my email
border: phone search at customs, crossing the border with my laptop, travel laptop
seymour: is this app safe, who can see my data here, where is my data kept
family: protect my parents from scams, code word for the family, kids online safety talk, grandma almost got scammed
current: new scams, latest scams, scam going around, toll text
A01
job-glance: who is my supervisor again, what's my title, hr phone number, my work address
clock: made it to work, leaving work, back from lunch break
visits: arrived at mrs smith's, two hours with a client, caregiver hours
week: big check this week, seven days straight, how much am i making this week, tired from all these shifts
extra-shift: they need someone tonight, working on my day off worth it, somebody called out can i come in, double shift
hours: they never pay me extra, i worked 50 hours, stayed late unpaid, are they counting my hours right
stub-check: hours missing, check looks light, what is fica, they took out too much
pay-fair: make peanuts, am i getting ripped off at work, what should a cook make, is 22 an hour good
raise-case: i deserve more, want more money from my job, been here five years same pay
worth: after gas and lunch what do i make, is this job even paying
commute: an hour each way, spending so much on gas to work, closer job
time-off: want a week off in july, any vacation left, can i take monday off, days i can take
left-behind: what does my job give me besides pay, benefits nobody told me about
enroll: health plan choices at work due, hr wants my benefits picks
owed: where's my money boss, check bounced from my job, never paid me for last week
miles: drove to three jobs today, gas money from work, company owes me for driving
review-prep: boss is grading me, evaluation coming up, prove i did good work
one-on-one: sitting down with my boss, tell my boss something hard
credits: need classes to keep my license, hours due for my nursing license
who: which person at work does, who approves time off
handover: teach the new guy my job, leaving notes for my coworker, maternity leave cover
rights: twelve hour day no break, boss texts me off hours, are they allowed to do that at work, schedule changed last minute
warning: got in trouble at work, boss says im always late, final warning
incident: coworker threatened me, he said something gross at work, keep a log of what my boss does, boss bullies me
burnout: so tired of work, sunday dread, i want to quit everything
laid-off: lost my position, they let us all go, no job as of today, company shut down
new-job: starting work monday, orientation, paperwork for a new job, forgot what to bring to orientation
first-90: want them to keep me, first week at work went, new guy at work
leaving: im done here how do i tell them, resign nicely, give my boss notice, quitting friday
A02
resume: put my jobs on one page, need something to hand employers, resume for a cook job
first-resume: babysitting only experience, 16 and need a job, resume with nothing on it
federal: work for the government, park ranger application, apply to the va job
check: nobody answers my applications, resume too long, is this resume ok
truth: resume says stuff i never did, computer wrote my resume
copy: typing my jobs in again, same boxes on every job site
ten-years: every address and boss, list all my jobs with dates, government form wants all my jobs
references: who will say good things about me, names and numbers for a job
done: what did i even do all year, big wins, stuff i pulled off
stories: they ask about a conflict, handled a mad customer, example of leadership
skills: good with my hands, i can drive a forklift, things i know how to do
gaps: stayed home with the kids now need work, took care of my mom two years, been out of work a while
portfolio: show pictures of my work to a boss, before and after jobs i did
cite: won an award, got published, trophy at work
year: where has my career gone, how far ive come at work
pay-history: what was i making in, my pay ten years ago, how much did i start at
employer: place i worked shut down, prove i worked at a closed store, old boss retired who confirms
import: already have a resume file, old resume in word
renew: license runs out next month, teaching certificate, keep my certification
A03
reach: lost touch with old coworkers, message an old boss
who: do i know anybody at, inside person at the company, friend who works at the bank
thanks: she got me the interview, he put in a good word
give: help out someone who helped me, know a job a friend would like
news: she just made manager, he switched companies, send congrats
clients-due: time to call my customers, client usually comes every six weeks, slow week who can i book
draft: awkward to message them, how do i ask for help finding work
intro: thank whoever hooked us up, my friend gave me someone's number for work
reference: my old boss is getting a call about me, warn my reference
log: good talk with someone at lunch, note about a work call
event: walking into a room full of strangers, met five people tonight, job fair
scan: wallet full of cards people gave me, someone handed me their card
mentor: older coworker giving me advice, meet someone who does my dream job regularly
recruiter: headhunter messaged me, agency wants my social, recruiter lowball
circles: too many contacts mix work and friends
map: who can get me in the door
profiles: profile picture is ten years old, employers look me up
card: whats a quick way to give my number, tap to share my info
members: pay dues every year for what, is the chamber worth it
events: places to meet people in my trade, meetup
chat: buy someone coffee and pick their brain, ask someone about their job
linkedin: get my contacts out of linkedin
A04
search: need work now, who's hiring, night cleaning jobs, driving jobs
reader: this ad is confusing, what are they really asking for, help wanted sign
scam: they hired me by text, asked for my social before an interview, job says deposit this check, mystery shopper
fit: they want five years experience, underqualified, could i do this job
follow: place i would love to work
kit: get everything ready to apply
letter: they want a letter too, say why im right for the job
two-languages: my english isnt good and i need a job, how do i tell a boss in english
sent: forgot which resume i used, already applied there
followups: crickets from the company, been ghosted, no answer from the interview
archive: posting got taken down
prep: got an interview, big interview friday, research the company before i go in
practice: i freeze up in interviews, pretend interview, ask me job questions
debrief: i blew it, interview went great, froze on a question
offers: one pays more one is closer, take the first offer or wait
negotiate: they lowballed me, get them to pay more, what do i say to their offer
decoder: salary to hourly, is 60k good, what does doe mean, take home from this offer
before: i want to quit but have nothing lined up, walk out or wait
runway: how many months can i last with no job
worklog: unemployment wants my job contacts, prove im looking
layoffs: rumors of cuts, factory shutting down, is my job safe
stats: sent fifty applications, why is nobody hiring me, how many interviews have i had
explore: hate my field, too old to start over, what jobs dont need a degree, what should i do with my life
jobfacts: do plumbers make good money, what is it like being a nurse, will this job be around
gaps: need to know excel for the job, what am i missing to be a manager
training: get paid to learn, become an electrician, free certificate, retrain
fair: got a record who will hire me, bad back need a stool at work, they asked about my past
B01
school-day: what time does school let out, which bus is she on, library day at school
days-off: no school who watches them, teacher in service day, kids off friday
absences: she threw up keep her home, missed ten days, we're going on a trip during school, letter about attendance
ask-meeting: kids are mean to my son, teacher hates my kid, son got in a fight, worried about my daughter at school
new-year: school starts next week, need notebooks and shoes, new school shots
near-schools: is this a good school, which school would my kid go to
form-packet: school sent home more papers, sign this for the school, same emergency form for three kids
contact-sheet: call the school office, teacher's email
school-bills: how much for the yearbook, school wants money again, band fees
service-gap: aide wasnt there, no speech this month, school owes her therapy hours
school-clock: school keeps stalling, still no evaluation, waiting on testing for my son
who-signs: my niece lives with me now school papers, im her grandma can i sign
homeschool: teaching the kids at home, how many days do we have to teach, homeschool report to the state
my-school: paper due monday, what did the professor assign, when is my class
gpa-what-if: if i fail this class, bring up my average
degree-progress: when do i graduate, how many classes left
cheapest-credits: college is too expensive cheaper way, get credit by exam
application-ready: college app due, what else do they need from me, applying to six schools
essay-fit: cut 100 words, is my essay on topic
ask-recommendation: need a teacher to vouch for me, thank the teacher who wrote my letter
compare-colleges: state or community college, cheaper school or better school, visited two campuses
transcript-request: need my old grades sent, proof i graduated, lost my diploma
accredited: online degree ad, is this degree any good
fafsa: my parents wont give me their tax info, do we qualify for college money, form for college money
scholarship-check: money for college i dont pay back, they want 50 dollars to apply, essay contest for school money
aid-letter: how much do we actually pay, school gave us an offer, unsubsidized
four-years: price for all four years, will we go broke sending her to college
loan-view: borrowed every semester, what do i owe for school
alumni: im a graduate do i still get, alumni card
B02
study: quiz words tonight, cram for the test, spanish test tomorrow, cards to review
listen: learn while driving, read my notes to me, study while i cook
quiz: am i ready for the quiz, throw questions at me, grill me
focus: keep picking up my phone, sit down and study, get this done without distractions
practice: ten minutes a day, missed a day of practice, keep my streak alive
teach-back: say it in plain words, i thought i understood it
words: how many french words do i know
running-grade: got a D, what happens if i bomb the final, how am i doing in math
study-plan: finals are coming, three tests next week, too much to study
ged: dropped out want to finish, high school diploma at 40
cert-ready: big licensing test, will i pass, practice for my cdl
test-days: what time is the test, how did i do on the act
ce-credits: what classes count to renew
find-course: want to learn guitar, class for seniors on computers, teach me photography, where can i learn english
ready-paths: teach me from the beginning, no idea where to begin learning
worth-it: they want 2000 for a course, is this guru legit
course-from-list: bunch of videos i want to learn from
note-cards: too many notes, make me cards
cards-in-out: move my flashcards, send my cards to a friend
study-group: anyone want to study together, classmates meet up
math-facts: my daughter cant multiply, 8 times 7, subtraction practice
reading-sheet: she read for twenty minutes, teacher wants reading minutes, sign his reading paper
reading-comfort: letters swim, lose my place when i read, hard to read long pages
what-helped: nothing sticks, i study and forget
certificate: got my certificate, finished the training put it somewhere
B03
look-up: how many ounces in a cup, whats 20 percent of 80, spell necessary, feet to meters, what does ironic mean, when was
name-card: whos this guy on the news, what's a ombudsman, who is that lady
how-to: jar wont open, get wax out of carpet, how to fold a fitted sheet, iron a shirt, tie a knot
ask-who: this is a weird question who knows, poison plants expert, somebody smart about old cars
answer: always wondered why, look this up when i have time
fact-check: cousin posted that, does that really work, they say you only use ten percent, sounds made up
source-check: did the number change since i saved it
compare: which one is bigger, how are they different, two countries side by side
papers: is there research on, doctors study about coffee
cite: works cited, where did i get this quote for my essay
data: what does this spreadsheet say, turn numbers into a graph
timeline: what order did it happen, dates in a line
daily: tell me something cool, did you know, teach me one thing
weekly-quiz: did i actually learn anything
save-word: heard a word i liked, fancy word
levels: say it for a kid, dumb it down, way over my head
free-copy: wants 40 dollars to read the article, locked article
card-finder: free stuff online with library card
subject: all my stuff about volcanoes, i want to learn all about
shelf: books for a cabin with no internet
C01
tonight: bored of monopoly, five of us want to play, game for a rainy night, teach kids a game
refund: this game stinks, bought it yesterday dont like it, get my money back on a game
quick: grandma beat us at rummy, just played scrabble
win-rates: who beats who, who's the champ in our house, my record against my brother
night-planner: six people coming to play, snacks and games, do we have enough players
puzzle-streaks: did the crossword in ten minutes, wordle in three, lost my streak
league: who's playing who saturday, set up a bracket, ping pong tournament
score-keeper: whats the score, need paper for scores, yahtzee score
dice: lost the dice, pick a number 1 to 10, who goes first
log-game: finally beat zelda, finished that game
import: get my game list in here
prices: is that game on sale yet, dont want to pay 70 for a game
time-left: something i can beat this weekend, games i never finished, how much is left in this game
rules: can you do that in monopoly, he says thats cheating, how many cards do you deal
kid-time: hes been playing for five hours, roblox all weekend, get my kid off the xbox
cost-per-hour: 60 bucks for a game i played twice
can-it-run: is my pc good enough, will it lag on my computer
C02
space: pull up my quilting, all my model trains
can-make: leftover yarn what can i knit, got enough wood, use up my fabric
photos: how much did that one sell for, pictures of finished pieces
worth: grandpas stamps worth money, old baseball cards in the attic, is this coin rare
gaps: two cards short of a set, which ones do i need still
trade: is he ripping me off on this trade, even swap
practice-look: my drawings from last year, have i improved
light: pretty light for pictures, when to shoot outside
send-check: can i submit this poem, contest closes, magazine wants 3000 words
sales-year: did i make any money on crafts, craft fair totals
counter: which row was i on, stitch count
in-time: baby blanket before the baby comes, done by the birthday
timer: hours on this quilt
made-cost: how much to charge for my, what is my time worth on this, selling price for a cutting board
have-it: did i buy this one already, second copy by mistake
color: what blue is this, paint that matches my wall, whats the hex
yarn: store is out of my yarn, thicker yarn instead
shop-math: how many yards for curtains, plywood sheets, half size pattern
gallery: put my paintings online, show grandma what i made
new-hobby: need something to do, i want a hobby, something creative to try, bored in the evenings
safety: fumes giving me a headache, is this paint toxic, sawdust
wind-down: giving up knitting, sell all my craft stuff, lost interest in my hobby
C03
sit: finished that book, read two chapters, started a new book, read before bed
loans: books are due tuesday, renew my book, how many books do i have out
series: what number am i on, whats after the second one, next harry potter
authors: anything new from stephen king, does she have another book
pull: comic day, pick up my comics
quote: love this line, write down this sentence from the book
who: wait who is he, lost track of the characters
club: havent read it and book club is tomorrow, host book club, whats the book this month
sheet: kid needs to read ten books, library prize chart
assigned: english teacher assigned, book for school, finish this book by the test
next: nothing to read, just finished a great book now what, book for the plane
finish: 300 pages to go, will i finish before its due
free: cheap way to read this, borrow instead of buying the book
import: switch from goodreads
goal: how many books so far, read more this year
year: what did i read this year
screen: saw theres a movie coming of the book, read it first
topics: is this book too sad, any violence in this book
scan: put my bookshelf in here, how many books do i own
papers: do i still read that magazine, newspaper costs too much
back: who borrowed my book, she still has my book
C04
tonight: movie night, something scary tonight, got two hours, couch and popcorn
add-films: that movie looks good, want to see that one, movie list
log: just saw it loved it, just saw barbie, saw a movie with, that movie was awful
services: where can i see it, who has the movie, watch it online free
coming: is it out yet, when can i see the new one, trailer looked good
people: everything denzel is in, more from that director
vote: he wants action i want comedy, can never decide what to watch
ready: will this give my kid nightmares, is it ok for grandma, bad language in movie
tickets: how much for 4 at the movies, movies are expensive
member: i go to the movies twice a month, monthly movie pass
festival: ten films in three days
own: is that one on my shelf, blu ray at a garage sale
order: which star trek first, do i need to see the first one
marathon: watch them all in a row
ballot: my oscar guesses, who will win best actor
notes: film paper, professor wants a film analysis
places: is that town real in the movie, where was that scene
heard: he always picks good ones, who said watch this
year: movies this year total
import: my netflix ratings, bring my movie list
C05
friday: did they put out anything new, new music
connect: more like this band, whos singing backup, who wrote this
shows: is she coming to my city, touring this summer, any concerts this weekend
setlist: will they play my favorite, how long do they play
festival: cant see both bands, three stages
live: have i seen this band before, did they play that when i went
cost: how much did that concert set me back
album: played the whole album, new favorite album
pressing: is this record in my collection, two copies of this vinyl
play: put something on while i cook, music please
playlist: get my playlists off spotify, songs for a party, mix for the road
words: cant understand what hes singing, sing along
heard: song in the grocery store, goes like la la la, cant place this song
practice: play for twenty minutes, havent touched the piano, my scales
scores: notes for happy birthday on piano, sheet music for beginners
chords: guitar sounds off, how to play this chord
care: strings are old, dusty violin, cello cracked
year: what did i play the most
import: all my old listening
ears: that was so loud, my ears hurt from the concert
went: great show last night, finally saw them live
C06
queue: something to listen to on my commute, half an hour to kill listening, on the treadmill
resume: lost my place in the show, finish that episode
smart-list: only the short ones, newest first automatically
listening-stats: how many hours do i listen
worth-it: five bucks a month for bonus episodes, do i still support them
bring-in: add this show, my shows are in another app
take-out: get my shows out of here
car-ride: long car trip need audio, keep the kids quiet in the car, all day in the car
notes-to-list: she recommended a book on the show, look up what he mentioned
trim: too many shows piling up, never play this one, drop some shows
heard-it: this sounds familiar, already played that one
search-shows: they talked about sleep on some show, which one had the story about
person: every interview with, he was a guest on
discover: need a new show, something about murder, funny shows to listen to, good show for history lovers
downloads: no room for more episodes, get episodes for the flight
how-it-plays: they talk too slow, skip the ads, so quiet i cant hear it
C07
on-now: anything good on the radio, is the game on the radio
weather-radio: hear storm alerts at night, radio that wakes me up for storms, emergency radio
song: they didnt say who sang that, what did they just play on the air
log-contact: made contact with, reached a guy in japan
ham-log: move my radio log
membership: they want me to pledge, station keeps asking for money
find-station: something with classic rock, new town what stations, news on the radio
play: radio off in thirty minutes, turn itself off after i fall asleep
missed-it: wasnt up in time for the show, play yesterdays show
reach: station comes and goes, all fuzz, why cant i pick up that station
road-dial: what to tune in to on the drive, keep losing the station
world-dial: hear whats on in brazil, foreign radio
contest: win tickets from the station, busy signal contest
C08
my-teams: im a packers fan, who do we play sunday, hows my team doing
watch: not on my channels, is it on tv, watch the match
mark-games: just the rivalry games
season: get all the games on my phone
scores: who won, did we win, whats the score, are we in first
kid-team: her games this season, what field is it at, tryouts, picture day for the team
lineup: parents mad about playing time, every kid gets to play, who plays goalie
pitch-rest: he threw 60 pitches, can he pitch saturday
swap: my snack week, cant drive saturday can someone, trade my turn
bests: ran my best time, new record for her
log-game: we won 4 to 2, scored a goal, played nine holes
golf: broke 90, putts per round
find-game: want to play soccer again, need a fourth for doubles, bowling league
record: every ballpark ive been to, never seen them win in person
venue: what can i bring in, where to park for the game
athlete: is he hurt, how many home runs
big-event: when is the opening ceremony, whens the final, swimming tonight at the games
party-sheet: everyone coming for the game
return-steps: got his bell rung, dizzy after a hit, hit heads, when can she play again
log-injury: twisted my knee, sore after the game, ice my ankle
season-cost: baseball is costing us a fortune, new bats again
rules: whats a balk, why was that a penalty, how do you score in tennis
C09
comic: that guy with the airplane bit, more from her
bring: is he dirty, comedian for my parents
tour: is she coming to my town, funny people coming to town
dates: list of dates from the website
night-out: dinner and a comedy show cost
openers: guy before the main act was funny
watch-next: feel like laughing tonight, new stand up
laugh: make me laugh, i need a joke for work, joke for a kid, knock knock
clubs: want to try stand up, first time on stage
rewrite: nobody laughed at this one, better ending for my joke
set-builder: what order do i tell them in, closer
after-mic: they loved it tonight, i died up there, room was dead
stage-time: total time on stage
went: comedy club last night was great
C10
next: where was i in this show, which one do i watch now
import: all the shows i have seen already
tonight: anything on, whats on at 8, nothing to watch
coming: when does the bear come back, is there another season, did they cancel it
episodes: more episodes came out
together: she's ahead of me, wait for me to watch
party: watch with my sister in another state, hit play together
before: should i start this show, heard it gets bad
finish: can i finish it this weekend, 40 episodes left
leaving: disappearing from hulu, watch it before its gone
rate: that ending was terrible, best episode ever
recap: dont remember season one, whats happened so far
who: i know that face, wasnt he in something else
year: too much tv this year
services: paying for five of them, hulu or disney, cheaper streaming
pause: not watching anything on netflix right now, stop paying for a few months
kids: they want another cartoon, how much tv today for the kids
antenna: watch local news free, sick of paying for cable, channels keep breaking up
shield: havent seen it yet dont say, stay off spoilers
stop: not worth finishing, cant get into this show
C11
to-see: play ends sunday, catch it before it leaves
before-go: never been to an opera, when does it let out, bring a coat
performer: what is she in now, saw him in something before
today: any cheap seats tonight, line up for tickets
cheap: too expensive to see a show, discount seats
season: see all six plays, subscribe to the theater
diary: what was that play we saw
near: any plays around here, high school musical dates
seat: couldnt see a thing, behind a pole, front row or middle
usher: hand out programs, get in free by helping
access: interpreter at the show, grandpa cant do stairs at the theater, relaxed performance
plays: need a play for our club, play with mostly women
audition: trying out for a part, sing sixteen bars
resume: list my roles, shows ive been in
lines: opening night and i dont know my lines, read the other part with me
script: got the script as a file
rehearse: half the cast is out, who has to be there tonight
ran: show ran long, what went wrong in the show tonight
cues: when do the lights change, call cues
props: who has the lantern, need a costume by friday
went: saw hamilton, loved the play
D01
balances: am i broke, whats in the bank, add up my accounts
until-payday: 60 dollars till friday, can i get to payday, broke until the first
cash-flow: will i be ok in march, whats coming out next month, money ahead
pays-what: what is charging this card, which bills come out of checking, card expired whats on it
lost-card: cant find my debit card, my wallet is gone, left my card at the store, purse got stolen
first-aid: charge from a place ive never been, bank account got emptied, i didnt buy that, somebody used my debit card
fees: 35 dollars for what, why did they charge me, stop paying the bank
reconcile: my numbers and the banks dont match, statement came
pots: save for a trip, putting money aside, saving up for a couch, vacation fund
emergency: car broke and no savings, enough saved if i lost my job
better-rate: my bank pays me pennies, where should i keep my savings
maturity: bank wants to know what to do with my cd, found savings bonds
insured: will i lose my money if the bank fails, bank collapse
import: get my bank stuff in here
file-helper: bank download is a mess
rule-maker: target is always groceries, stop putting it in the wrong place
transfers: says pending for days, moved money to savings
adds-up: same charge in there twice, total is wrong
export: give my tax guy my spending
kids: my daughter wants to save, first bank account for a kid
switch-banks: sick of my bank, get my own bank account, paycheck goes to the old bank
D02
safe: can i afford takeout tonight, how much is left this week, can i go out tonight
moves: tax refund what do i do with it, got a bonus, pay debt or save
short: not enough this month, rent or electric, money ran out, bills are due and im broke, behind on everything
pay-bill: just paid the water, sent the rent, paid the phone
insights: money just disappears, we spent how much, why is there nothing left
first-month: bad with money help, where do i start with money, get my money together
propose: what should i spend on food, just make me a budget
month: how are we doing this month, spent too much on food, whats left for groceries
style: cash in envelopes, simple way to budget
subs: what am i paying for every month, all these little charges, streaming adds up
trim: stuff i pay for and never use, save 50 a month, cut back
cancel: stop my gym, get rid of hulu, how do i get out of this subscription
increases: it was 12 now its 18, everything keeps going up
negotiate: get a better deal on my bill, ask for more time, call and complain about the price
pay-dates: everything is due the same week, move my due date
odd: forgot the car registration bill, twice a year insurance, surprise bills
what-if: one of us stops working, cut my hours what happens, buy a truck can we
settle: who owes who, he paid for pizza, split it four ways, pay back my friends
couple: she makes less than me, my boyfriend moved in who pays, he spends too much
challenge: not buying anything this month, save 1000 by christmas
habit: how much am i spending on cigarettes, my lottery and coffee, vape money
meeting: sit down about money
year-end: did we save anything this year
trends: food costs so much now, what did we pay last year
D03
cant-pay: payday loan is due and i cannot pay, cant pay my payday loan, behind on car payment, behind on my car loan, missed a car payment, they are going to repo my car, my car got repossessed, title loan due, cant make my loan payment
bankruptcy: should i file bankruptcy, reaffirmation agreement, reaffirm my car loan, chapter 7 or chapter 13, will i lose my house in bankruptcy, wipe out my debts
debts: who do i owe, credit cards and car loan total
payoff: want out of debt, too many cards, which one do i pay off first
extra: throw 100 more at it, pay it off faster
medical: cant pay the hospital, hospital keeps billing me
paid-off: last car payment, made my final payment
one-card: 18 and want a credit card, no credit history
card-use: my card is almost full, high balance
right-card: which card do i use here, best card for gas
promo: no interest for 12 months ends soon
annual-fee: is this card worth 95 a year
score: is 640 good, my number went down, credit karma
moves: how do i get to 700, why is my score low, will this hurt my credit
reports: whats on my credit, look at my credit for free
read-report: whats all this on my credit report
collections: they call me every day about money, bill from years ago, stop calling me about a debt
dispute: thats not my debt, they got my credit wrong
theft: bill for something i never opened, someone pretending to be me
freeze: nobody can open credit as me, thaw my credit
ready: will they give me a loan, want a car loan is my credit ok
loan: 300 a month for how long, what will i pay on 15000, cost of borrowing
refinance: my rate is 9 percent, better rate on my car loan
student: loans from college, cant pay my student loans, public service forgiveness
cosigned: my nephew stopped paying the loan i signed for
lent: he never paid me back, my sister borrowed 500, i owe my dad money
D04
due: use this up before it expires, deal ends
days: free day at the museum, go somewhere free
birthday: its my birthday what do i get, free ice cream birthday
enter: win a car, giveaway
perks: do i get money off here, member discount, what does my membership get me
points: use my points, how much are my points worth in dollars
spend: found a gift card in a drawer, half used gift card
library: can the library lend me, free passes, borrow a cake pan
library-ask: call the library and ask
age: do seniors pay less, im a student any deals, turned 60
lost: does the state owe me money, old bank account from years ago, money i forgot about
settle: letter says i can get money from a lawsuit
rebate: mail in the thing for money back, 20 back by mail, send in the receipt for cash back
samples: free makeup, try before i buy
help: talk to an expert free, free money advice
swap: anybody want this couch, get stuff free from neighbors
software: dont want to pay for word, free photo editor
too-good: click here you won, free vacation call, says i won
tally: how much free stuff did i get
D05
shift: background check for volunteers
log: gave 50 to the food bank, gave clothes away, wrote a check to charity
real: someone at the door asking for money for kids, are they a real charity, wheres my donation going
near: who around here helps kids, give to someone local
budget: everyone asks us for money, can we give this year
pledges: stop my monthly gift, i give every month
family: let the kids decide who gets our donation
receipts: charity owes me a letter, paper for my donation
deduction: do donations help my taxes
match: my job will match what i give
values: how much for a bag of old clothes on taxes
fit: want to give back, something good to do with my free time, help people
shift: helped at the food bank today, three hours at the church kitchen
hours: school needs my service hours, letter for my hours
where: old couch who takes it, somewhere to drop off toys, who wants old blankets, get rid of a car to charity
blood: can i give blood again yet
neighbors: family lost their house how do we help, lady next door cant cook, bring dinner to
fundraiser: need money for the team trip, sell candy bars, raise 500
page: how do i ask people for money online
honor: he died what do we give instead of flowers
smart: give more and pay less tax
year: what did we give away this year
D06
crash: just had a wreck, he ran a red light, got his plate now what
covered: tree fell on my roof, pipe burst will they pay, someone fell on my steps, phone stolen does insurance pay
claim: insurance hasnt paid yet, waiting for the adjuster
packet: what do i send the insurance
appeal: they said no to my surgery, fight them on the claim, insurance turned me down
storm: hurricane coming film everything, photos of the house before
words: i dont get my insurance, what does out of pocket mean
card: pharmacy wants my insurance card, where is my card
meter: did i hit my deductible
grid: is the baby covered yet, my kid is 25, am i on his plan
tree: grandmas policies, who pays for which insurance
layers: is it the store warranty or the card
things: would they replace my camera, my ring is worth 5000
ask: am i covered if, look in my policy
costs: insurance is eating us alive, all insurance together
renewal: my rate went up for no reason, bill for car insurance jumped
compare: better car insurance, find cheaper, two quotes
discounts: any money off my insurance, good driver
gaps: do i even need this insurance, what if i get sued, renting do i need insurance
life: what happens to them if i die, leave money for my kids, 500000 enough
change: teen started driving, moved in together insurance, new roof tell insurance
plans: which health plan, three plans to choose from, cheap plan big deductible
windows: lost my job need health insurance, am i too late to sign up, about to be 65
approvals: waiting for insurance to say yes, doctor sent it to insurance
company: do they pay claims, is this insurer shady
D07
plan-loan: borrow from my 401k, take a loan from my retirement, 401k loan, how much can i borrow from my 401k, quit with a 401k loan
must-take: required minimum distribution
net-worth: what do i have minus what i owe, am i a millionaire
on-track: im 50 with no retirement, will i ever retire, how much should i have by 40
independence: quit working at 55, enough to never work
return: am i making money on this, is my 401k growing
one-plan: only have my work plan, what fund do i pick
match: company puts in 4 percent, am i getting the full amount from work
limits: can i put in more this year, how much am i allowed to save
must-take: im 73 what do i have to take out, dad has to take money out
social-security: wait till 70, should i start my checks, how much a month at 62
income-plan: retired now how much can i spend, dont outlive my money
mix: all my money in tesla, too much risk at my age
fees: how much do they take, is my fund expensive
holdings: how many shares do i have
before-sell: market is crashing get out, sell everything
adviser: guy at church wants to invest my money, is my money guy ripping me off
watch-list: should have bought it, how did that stock do
learn: new to investing, what is a roth, explain stocks to me
update: put in my new balance
sell: got rid of my shares
home-value: house down the street sold for, how much is my place
payouts: got a dividend, how much do my stocks pay
ladder: when do my cds come up
college: baby is two save for school, will we have enough for college
work-stock: company gave me stock, shares vest
beneficiaries: my ex is still listed, who gets it if i die
letter: my wife doesnt know our accounts
lost-plans: left a job years ago with money in the plan
D08
returns: couch delivered damaged, it came broken, furniture arrived damaged, delivered with a dent
wait: about to spend 400, keep looking at this jacket, stop me from buying
compare: which washer, help me pick a car seat, two phones cant decide
per-use: 200 dollar shoes worth it
best-time: is now a good time to buy a tv, will it go cheaper
prices: says 50 percent off is it, cheaper last month
real: website looks fake, too cheap to be real, ad on facebook store
borrow: need a drill once, find it used
aisles: walk the store once
unit: is the big one cheaper, two small or one large
coupons: any codes, money off my order
scan: whats this thing barcode
parts: need bags for my vacuum, which filter fits
receipt: turn this receipt into a list
history: when did we last buy toothpaste, always running out of
returns: dont like it can i take it back, bought it a month ago, opened the box can i return
parcel: says delivered but its not here, still no package, my stuff hasnt come
letter: they wont give me my money back, junk product, store ignores me, sent me the wrong one
recalls: is this blender dangerous, on the news they recalled
gifts: no idea what to get him, birthday friday need a gift, what does she like
claims: did anyone get him the lego set
swap: who has who for christmas, pull names
share: tell grandma what the kids want
plan: need a mattress a car and a tv
D09
send-1099: 1099 for a contractor, do i send a 1099 to someone i paid, paid a helper for my business, 1099 nec due date, need a w9 from my contractor, issue 1099s
estimate: am i getting money back, how bad are my taxes, do i owe this year
state-tax: lived in two states, work in another state
withholding: claim zero or one, too much taken out, second job taxes
quarterly: i freelance when do i pay, set aside for taxes
small-steps: its april help, taxes are late, never filed last year
notice: irs letter in the mail, they say i owe
owe: owe 3000 and dont have it, irs wants money i dont have
refund: wheres my money irs, still no refund
pin: somebody filed with my social
forms: still missing a w2, which papers are coming
packet: what does the tax lady need
proof: keep what in case they check
free: cant pay someone to do my taxes, cheapest way to file
joint: got married how do we file
returns: need last year's taxes for a loan
year-to-year: got less back this year
shred: box of old taxes
credits: what do i get for my kids on taxes, am i missing a tax break
deductions: is my uniform deductible, can i deduct my internet
gains: made money on stocks, sold my house do i pay
property: taxes on my house are crazy, appeal my property tax
books: my etsy shop taxes, i mow lawns for cash, small business money in and out
mileage: drive for uber, miles for my side job
life: baby this year taxes, retired this year taxes, spouse died taxes
figures: how much is the standard deduction, what's the gift limit
explain: what is the irs telling me, tax letter in plain words
E01
voted: how did she vote on the library budget, how did the council vote on, how did the mayor vote
find: which politician is mine, who do i call about this in government, who's my councilman
who-decides: is that the city or the county, who sets the speed limit
write: tell congress what i think, mad at my senator, sign for a stop sign ask the city
casework: social security wont fix it, visa stuck for a year, no one at the agency answers
seat: whats an alderman, what does the attorney general do
voted: did he vote yes, how she votes
match: which politician thinks like i do
bills: what laws did she write
attendance: does she even show up to work
funds: who is buying my senator
filings: is my congressman trading stocks
town-hall: meet the mayor, ask him a hard question
follow-posts: what is my mayor saying
add: put in our new councilwoman
E02
deadlines: did i miss it, how long until the election
registered: moved do i need to sign up again, never voted before, 18 now
sites: what time do the polls open, where do we vote now, vote early
mail: did they get my ballot, never got my ballot
voter-id: lost my license and its election day, what do i bring
help: grandma cant stand in line to vote, cant read the ballot
away: im at school in another state, on vacation election day
after: who won last night, did my guy win, still counting
work-polls: make money on election day, help at the polls
household: is everyone in the house registered
how: how do i vote, is it winner take all
ballot: who's running, what are we voting on
mark: write down who im picking
compare: dont know who to pick, whats different about them
measure: school tax question, yes or no on
rumor: someone said they moved the vote, is it rigged
print: paper with my choices
E03
issue: what is the fuss about, catch me up on health care debate
both-sides: why would anyone think that, best argument against
gather: save all i can find on housing
my-household: does this help or hurt people like us, what does it mean for our bills
my-view: where i stand on, my stance
values: what party am i, left or right
same-story: every channel says something different
poll: 52 percent say, who did they call for this survey
news-diet: am i in a bubble
parties: what does each party stand for
promise: he said hed fix the roads, did she do what she said
who-paid: who sent me this flyer, ugly commercial about a candidate
involved: make a difference, march, volunteer for a campaign
talk: my uncle and i fight about politics, keep the peace at dinner
terms: what is a caucus, what does pac mean
budget: where does the money go, how much do they spend on police
break: news makes me anxious, cant take any more politics
E04
who-handles: where do i even go for this, which office, need a fishing license who
waiting: they said six weeks, no word from the office, applied and heard nothing
is-it-real: says he's from social security, is this the real irs, medicare called me
numbers: real number for medicare, who do i call at the irs
before-you-go: do i need an appointment, what papers for the dmv, how long is the line
closings: is the bank open monday, courthouse open, is there mail today
errand: lost my birth certificate, new license after moving, steps for a passport
report: big hole in the road, light out on my corner, trash dumped, broken sidewalk
speak: say something at the council, how long can i talk
records: get the accident report, whats public about this
complaint: who do i report this company to, landlord is breaking the law who do i tell
agency: which agency does food safety
districts: who is in charge of the sewer
accounts: cant log in to the irs, government password
status: how long is this going to take, passport wait
E05
police: can police look in my phone, can cops search my phone, do i have to give police my passcode
situation: police want my phone password, cops asked to unlock my phone, no heat and the landlord will not fix it
situation: they want to search my car, do i have to let them in, do i have to show id, police at my door
police: cop was rude, got stopped last night, officer hurt me
polls: they said im not on the list, sent me away from voting
write-down: something bad just happened what do i write
trip: they took my stuff at the airport, kicked off the plane
tenant: landlord came in without asking, wont fix it can i stop paying rent, how much notice does he have to give, locked out by landlord
worker: boss fired me for being sick, not getting breaks, asked about my pay and got in trouble
consumer: car i bought is a lemon, they wont honor the price
patient: can i see my chart, dont want the treatment, doctor ignored me
accommodation: my dog helps me and they said no, need a parking spot close, cant do stairs at work
school: school suspended my son, they searched her phone
languages: dont speak english well, someone to translate at the hospital
helper: she says she can get my papers fast, notary immigration
documents: what does the second amendment say
duties: what do i legally have to do, turned 18 what now
my-data: they have all my info, get my data back, take me out of their system
differs: is it allowed in florida, moving to texas rules
changed: when did this become legal
E06
screener: what help can i get, on my own with two kids no money, lost my job whats out there, is there help for people like me
dates: when is my renewal, paper from the benefits office due
scam: my ebt got emptied, they texted about my benefits
local: somewhere to eat free, need food today, help with my light bill
packet: what papers do they want, applying for food help
followup: they lost my paperwork, on hold with the benefits office
interview: phone call with the food stamp lady
appeal: they said no to my food stamps, cut off for no reason, disagree with their decision
change: started working do i report it, my boyfriend moved in food stamps
amount: got less this month, they say i was overpaid
card: how much is on my card food, card wont work at the store food
folder: do moms medicaid papers
raise: afraid to work more, lose my insurance if i take the raise
more: making more now will they cut me off
jobless: how do i get unemployment, unemployment check late
disability: cant work anymore, hurt my back for good, denied disability twice
earnings: did my job report my wages, social security statement
family: need daycare to work, formula help, baby on the way no money
housing: cant make rent, need a cheaper place now, waiting for section 8
medicare: turning 65 what do i do, cant pay my part b
disaster: flood wrecked our house, tornado took the roof, fire burned us out help
E07
touches: new rule at the state, does this change anything for us
can: can i have chickens in my yard, neighbor's tree hangs over, can i shoot off fireworks, can i record a call, build a treehouse
place: how loud is too loud here, how many pets allowed, overnight parking
driving: can i text at a red light, how old for the front seat, motorcycle helmet
travel: can i take my pepper spray, driving through canada
notice: hoa is mad about my grass, letter from the association
deadline: how long do i have to answer, too late to sue
permit: replacing my water heater do i need, putting up a fence, finish the basement
papers: does our hoa allow
bill: whats happening with that bill, did it become law
topic: keep me posted on rent laws
process: how do laws happen
versions: whats different in this draft
starting: what changes in january
comment: have my say on a rule
line: legal mumbo jumbo, translate this law
word: what does liable mean, what's a felony
lookup: whats the law on, code section
rulings: what did the supreme court say
compare: which state is best for, is it legal in ohio
covered: do you have my towns rules
F01
tooth-pain: woke up with a toothache, ice cream hurts, sore gums, my face hurts by my tooth
dental-emergency: tooth pulled bleeding wont stop, bleeding after a tooth was pulled, tooth pulled still bleeding, extraction wont stop bleeding, bit down and something broke, tooth is hanging, cap fell off, knocked his tooth out at practice
denture: my teeth dont fit right, sore spot under my plate, false teeth broke
who-is-due: been a year since the dentist, kids teeth cleaning
before-my-visit: dentist at two, first visit with a new dentist
comfort-card: scared to go to the dentist, i hate needles in my mouth
move-my-x-rays: new dentist wants my x-rays
tooth-chart: how many crowns do i have
one-tooth: that tooth has been trouble for years
this-week: am i brushing enough, kids brushing
kids-teeth: tooth is wiggly, tooth fairy tonight, baby has two teeth
wear-time: lost my retainer, tray cracked, bracket popped, elastics
my-share: whats a crown going to run me, dentist says 1200
what-was-that-code: whats d1110, strange code on dentist bill
compare-plans: dentist says i need four fillings really, two different prices for the same tooth
second-opinion-packet: not sure i trust this dentist
use-it-or-lose-it: money left in dental, year is almost over dentist
dental-spending: teeth cost me how much
find-affordable-care: no insurance and my tooth hurts, cheapest dentist
F02
the-week: no idea what to cook, dinner tonight, feed five people, what are we having
cook-with-what-i-have: only have eggs and potatoes, too lazy to shop, empty fridge dinner
cooking-mode: walk me through the recipe, making it right now
scale-and-swap: cooking for ten instead of four, dont have any milk, use oil instead
lunch-ideas: she wont eat her lunch, bring lunch to work
cook-with-a-kid: my son wants to help cook
shopping-list: heading to the store, make my shopping list
cheapest-store: where should i shop this week
good-price: 3.99 for eggs, is that cheap for beef
meal-costs: is it cheaper to eat at home, feed a family for ten dollars
in-season: are peaches good right now
freezer-day: stock the freezer, cook once eat all week
check-a-dish: my nephew is allergic, whats in this, is there milk in this, can a celiac have this
safe-food: chicken sat out all night, can i still eat this, smells off, how hot should burgers be, leftover pizza on the counter
recall-check: did they recall the lettuce i bought
barcode: how much sugar is in this
use-soon: about to go bad, milk expires tomorrow, wilted lettuce
leftovers: tons of ham left, eat this again tomorrow
power-cut: fridge been off all night, throw out the freezer food
allergy-card: say no peanuts in spanish, eating out with allergies
pregnancy-and-baby: can i have coffee pregnant, baby ready for food, deli meat while pregnant
carbs-and-sugar: what can i eat diabetic, sugar spiked, is rice bad for my sugar
goals: trying to eat better, cut out soda, more veggies
log-it: ate a whole pizza, had eggs for breakfast, skipped lunch
drinks: forgot to drink water, too much coffee today, eight glasses
week-in-food: how bad did i eat
food-without-numbers: i feel guilty when i eat, diets make me crazy
symptom-detective: something i eat makes me sick, stomach hurts every time i eat
elimination: stop eating bread and see
weight-trend: scale says up two pounds, am i losing
fasting: skip breakfast, when do i stop eating tonight
for-the-clinic: dietitian wants to know what i eat
read-a-recipe: saw a recipe online keep it, grandmas recipe card
recipe-book: all our family recipes in one place
dish-list: whos making the salad, everyone bring something
big-meal: cooking for twenty, christmas dinner timing, first time hosting thanksgiving
ask-for-a-menu: have ai plan my meals
F03
active-week: did i move enough, been lazy this week
quick-session: just ten minutes, exercise before work, quick sweat
log-it: walked the dog two miles, went to the gym, played basketball for an hour
repeat-last: same as tuesday workout
desk-breaks: my butt hurts from sitting, neck is stiff from the computer
best-window: when is it cool enough to run, rain or run
sore-spot: threw out my back, my hip hurts, pulled something, elbow hurts when i lift
other-ways: i cant get on the floor, too hard need easier, exercise for seniors
therapy-round: did my knee stretches from pt
therapy-report: pt wants to know how it went
falls-check: mom fell again, scared of falling, slippery bathroom
easy-return: havent exercised in years, had covid getting back to it
missed-a-day: didnt go to the gym, no workout today
find-exercise: get rid of my belly, strengthen my back, arm workout with bands
start-a-program: want to get fit, so out of shape, start jogging, plan for beginners
plan-to-event: signed up for a race, 10k in spring, training for a triathlon
guided: tell me what to do next workout, count for me
coach-draft: chatgpt as my trainer
next-weights: 135 was easy, how much weight today
bests: most ive ever lifted, fastest mile ever
training-load: sore all the time, should i take a day off
my-zones: how fast should my heart go
then-and-now: do i look any different
challenge: bet with a friend who walks more
places-to-move: where can i swim, somewhere to walk indoors
gym-cost: pay for the gym and never go
shoes: are my shoes shot
plates: how do i load 225
read-a-route: file from my run
read-a-file: get my watch workouts in
F04
todays-care: did i wash my hair, get ready in the morning
for-kids: he wont take a bath, brush teeth chart
teen-guide: i stink what do i do, first bra, hair down there, pimple before picture day
sunscreen: got burnt at the pool, pale skin beach, how often do i put it on
check-a-label: whats in my lotion, does this have parabens
replace-soon: how old is my toothbrush, razor is dull
open-or-finish: just opened this cream
shelf-cleanout: drawer full of old makeup
year-of-care: my wife spends a fortune on her hair
wash-bag: what liquids can i bring, soap and shampoo for the trip
spot-check: weird bump on my arm, this freckle is new, dark spot
skin-diary: face is a mess, red patches again
suspects: new soap made me itch
patch-test: scared to try this cream
show-the-barber: want it like last time, photo of my hair for the salon
next-cut: my hair is too long, how long since i got a haircut, what do i tip
hair-color: grays are showing, which shade was it
fresh-linens: how often do you wash sheets, sweaty gym bag, towels smell
house-nudge: everyones sick wash hands
care-log: gave mom her bath, turned dad in bed, nits in her hair
free-help: cant afford shampoo, place to shower
F05
first-aid: sliced my hand, hot oil burn, splinter deep, she's choking, passed out, kid has a bead up his nose, bleeding wont stop
find-care: does this need stitches, is it broken, sunday and im sick, go in or wait
emergency-card: if im in an accident they should know, allergies on my phone lock screen
rescue-ready: does she have her epipen, inhaler running out
todays-doses: missed pill, missed a pill, missed a dose, forgot a dose, skipped a pill by accident, did mom take her pills, forgot if i took my pill, night meds
can-i-take-another: tylenol wore off, two advil at noon, how long between doses
refills: almost out of my blood pressure pills, pick up my prescription
add-a-medicine: got a new prescription today, doctor gave me something
label-check: advil and tylenol together, wine with my medicine, will this make me drowsy
which-pill: pill in the couch, little blue pill
medicine-chart: list of meds for the nurse, dads pills for my sister
list-checkup: mom takes 14 pills, do i need all these
pay-less: cant afford my medicine, pharmacy wants 200
old-medicine: cabinet full of old pills
time-zones: pill at 8 but im in hawaii
before-visit: seeing the doctor friday, new doctor first visit
questions-to-ask: always forget what to ask, questions about my surgery
after-visit: what did the doc say again, they sent me home with papers
book-a-visit: need to see someone about my knee, set up a doctor visit
surgery-planner: getting my gallbladder out, going under, in the hospital next week, new hip
doctor-report: show my doctor everything, print out for the doctor
clinician-page: who is my kidney doctor, which doctor gave me this
readings: pressure is 150, sugar this morning, temp and pulse
meter-file: get my glucose meter in here
log-symptom: feel sick, my back is killing me, nauseous, chills, sore throat since monday, rash on my leg
symptom-timeline: been sick for three weeks, comes and goes since june
test-results: got my blood work, is my cholesterol better
explain-result: whats a high wbc, lab says abnormal
condition-page: just found out im diabetic, my kid has asthma, my heart condition, crohns
cycle: im late, how long is my cycle, cramps are bad, hot flash
pregnancy: am i pregnant, week 20, when is the baby coming, baby kicking less
whats-due: turned 50 what tests, been years since a checkup, due for a physical
shot-record: did i get my shingles shot, school wants his shots, which shots has she had
allergy-history: what medicine am i allergic to, bees make me swell
eyes: cant see far, need reading glasses, contacts running out
hearing: huh what, tv is always too loud, ringing in my ears
equipment: need a shower chair, order test strips, walker broke
access-card: explain my disability to staff, i need extra time to talk
bill-check: 900 for a band aid, hospital charged me twice, why is this bill so high from the doctor
before-the-reset: already paid my deductible, use up fsa money
get-records: need my old charts, new doctor wants my records
import-records: file from the hospital website
family-care: keep track of everyones doctors
trials: nothing works want to try something new
F06
help-now: i want to give up, thinking about ending it, nobody would miss me
calm: im losing it, chest is tight and im scared, need to breathe, hands shaking
safety-plan: what to do when it gets dark again
craving: dying for a cigarette, day three no drinking and its hard, almost bought a bottle
low-day: everything sucks today, stayed in bed all day, cant do anything today, so down
check-in: feel ok, im in a good mood, rough day
worry-time: wide awake worrying, what if i lose my job, brain wont shut up
one-thing: a million things to do cant start, brain fog, just staring at the wall
enough: been on instagram for two hours, doomscrolling, waste my day on my phone
thought-record: im so stupid, nobody likes me, always mess up
find-support: i think i need help, talk to somebody, someone to talk to who gets it
therapy: see my therapist thursday, forgot what we talked about in therapy
mood-meds: did the new pills change my mood
phq-9: dont enjoy anything anymore, is this depression
gad-7: always on edge, is this anxiety
patterns: am i worse in winter, what makes my days bad
early-signs: starting to slide again
what-helps: things that help when im upset, what sets me off
helped-before: feels like this will never end
gratitude: one good thing, what went right today
reflect: need to get this off my chest
loved-one: my son wont leave his room, she keeps talking about dying, hes drinking again
boundaries: my mother in law walks all over me, cant say no, he left me, she yells at me
grief: my mom is gone, i keep setting a place for him, crying over my dad
hard-date: a year since she died, fathers day without dad
recovery: ninety days today, went to a meeting, i drank last night
extra-lock: nobody should see my mood stuff
F07
bedtime: have to be up at 5, what time do i go to sleep
wind-down: cant settle down at night, mind racing in bed
sounds: need noise to sleep, thunder sounds
caffeine: coffee at 4, can i have a soda this late
night-mode: screen too bright at night
tired-today: didnt sleep, half asleep at work, dragging today, need coffee so tired
nap: quick snooze, lie down for twenty minutes, sleepy after lunch
easing: awful sleep all week, make up for lost sleep
diary: slept like a rock, slept five hours, tossed and turned
trend: how much have i been sleeping
what-affects: do i sleep worse after beer
bedroom: too hot at night, street light in my window
sleep-window: wide awake at 3am, havent slept right in months, lie there for hours
dreams: dreamed about my grandmother, bad dream
snoring-check: husband snores like a train, wake up choking
machine: mask leaves marks, air blowing in my eyes, machine is loud
clinic-diary: sleep doctor wants a log
household: shh kids asleep, everyones asleep by ten
night-feeds: baby latch hurts, latch hurts, nipple pain breastfeeding, sore nipples, cracked nipples, pump and store milk, how long does breast milk last, keep my milk supply up, low milk supply, plugged duct, mastitis, up all night with the baby, baby wakes every hour
child-sleep: she wont go to bed, up at 5am toddler, kid crawls in our bed, bad dreams kid
body-clock: back from london body all messed up, work nights cant sleep days, daylight savings
import-sleep: my watch tracks my sleep
G01
trouble: water pouring from the ceiling, its freezing in here heat is dead, toilet is overflowing, rotten egg smell, power out in one room, no water
month: what needs doing at home, sunday house chores
fraud: is my house title safe
mail: who's stealing my packages, stop my mail while im gone, wrong mail
ready: is the house ready for the cold
season: leaves in the gutters, turn off outside water, getting cold what do i do to the house
wear: water heater is 14 years old, roof is old
clean: company coming clean what first, havent dusted in weeks, filthy kitchen
fix: hole in the drywall, screen door is torn, doorknob is loose, sink is slow, tile came loose
pros: who can fix my roof, someone to cut down a tree, the guy who did our pipes
packet: show the repair guy whats wrong
book: which paint did we use, what year is the water heater
manual: lost the instructions, dishwasher blinking, error on the washer
paint: two coats how much
floor: new floor how many boxes
plan: is the fridge too wide, table fit in the dining room
history: what did the last owner do, old repairs
smart: doorbell camera stopped, lights schedule
internet: paying too much for internet
project: is the bathroom done yet, waiting on tile
quotes: two guys gave me prices, is 8000 for a roof fair
remodel: new kitchen worth it, finish the basement worth it
jump: water bill tripled, whys my electric so high
energy: cold drafts, save on heating, keep the house warm cheap
solar: guy at the door selling solar
water: water smells like eggs, is the tap safe, cloudy water
lease: can i paint in my rental, when does my lease end, what does my lease say
repair: landlord ignores me, stove broke in my apartment, told him three times about the leak
mortgage: how much house do i own, house payment went up
rental: rent the upstairs, become a landlord
guests: friend is staying while were gone, sheet for the house sitter
ask: how old is the furnace
G02
two-of-us: we never talk anymore, spend more time with my wife
on-my-own: what if i fall and nobody knows, someone to call me every morning
far-apart: my kids moved across the country, time to call mom
load: i do all the dishes, he never helps, who does what at home
away: gone for ten days who feeds everyone, going into the hospital
board: whats everybody got today, who needs lunch money
week: two games at the same time, need someone to drive her
pickup: stuck in traffic get the kids, can my neighbor pick him up
activities: sign her up for dance, swimming lessons for kids
payday: owe the kids for chores, ten dollars a week for my son
rewards: gold stars, earn a toy
kid-page: just my sons stuff
list: text my husband what to buy, can you get these
sitter: leaving the kids with grandma tonight, notes for the babysitter
planner: what do we do with them all summer, kids home for two weeks
two-homes: is he with me this weekend, trade weekends with my ex, christmas with dad or mom
milestones: is my baby crawling late, she said mama, he walked, potty trained
growth: he grew two inches, is she small for her age
baby: how many bottles today, last diaper, baby is fussy
pickup-list: who can take my kid from daycare
parent: is mom ok today, dad skipped dinner
breaks: i need a day off from caring for him, worn out taking care of mom
visit: grandma is coming to stay, his parents are here for a week
meeting: we all need to sit down
agreement: phone at the dinner table, what time does she have to be home
tradition: what did we do for easter, same party as last year
change: how do i tell my kids, new baby and a jealous toddler
person: what size is my husband, her favorite things
tree: is he my uncle or cousin, who was my great grandma
interview: ask my son what he wants to be
story: get nana on tape, grandpas stories, before she forgets
gedcom: file from ancestry
records: where did my family come from, great grandparents came over on a boat
health-tree: does cancer run in our family, my dad had a heart attack at 50
dna: who is this person i match with
G03
where: cant find the tape measure, wheres my passport, put it somewhere safe
parts: got a spare bulb, have any aa batteries
label: which bin is which
tag: can i put this in the dryer, circle with an x
inventory: everything in this room, how much stuff do i have
start-five: list my stuff but its too much
capture: just got a new bike add it
name: box of cables what is it
receipt: bought a tv today keep the receipt
value: whats grandmas clock worth, is this old thing worth money, worth on ebay
recall: did they recall my crib
warranty: broke after a year, do i still have a warranty
claim: everything we lost in the fire
theft: someone took my bike, they broke in, stole my tools
repair: washer died, throw it out or fix it, fridge dying
care: spilled wine on the couch, rust on my pan, scratched table
setup: how do you put up this tent, crib instructions
storage: 90 a month for storage
lending: who has my ladder, he never returned my saw, lent it to somebody
five: too much stuff, where do i start decluttering, closets are packed
one-out: stop buying stuff
sell: get rid of this treadmill for money, how much should i ask for my couch
heirs: which grandkid gets the piano
closet: i have nothing to wear, never wear this
pack: three days in the cold what clothes
G04
compare: apartment downtown or the one by work
scam: he wants money before showing me the place, rent is way too cheap
tour: looking at a place at 4
questions: what do i ask about the apartment
street: is it a bad area, trains at night
listing: did they lower the price
cities: austin or raleigh, is it cheaper in ohio
packet: they want pay stubs and references for the apartment, denied an apartment
roommates: my roommate never cleans, roommate leaving
starter: first place with no furniture, what do i need for my own place, dorm room
deposit: he wont give my deposit back, took 400 out for cleaning
afford: can i pay 1500 rent, how big of a house, rent on 40000 a year
rent-buy: tired of renting
buying: want to own a house, got approved now what, make an offer
findings: inspector found termites, roof needs work on the house were buying
selling: put my house up for sale, how much will i walk away with
next: moving next week whats left
plan: we have to be out by the 30th, moving in three weeks, moving out of state
boxes: where did we pack the plates
lighten: dont want to move all this junk
tell: moved who needs to know, mail still goes to the old place
services: get electric in my name, turn on the gas
day: truck comes at 8
first-month: just got the keys, moved in yesterday
kids-pets: kids dont want to move, cat in a new house
budget: cheapest way to move, rent a truck
movers: movers with no reviews, guy with a truck off craigslist
claim: they scratched my table movers, movers are holding my stuff
help: no money to move, need hands to move a couch
abroad: living in mexico, work in another country
G05
emergency: cat hasnt peed, dog wont get up, dog swallowed a sock, puppy has blood in poop, cat breathing funny
chocolate: dog got into the halloween candy, puppy ate m and ms
safe: can dogs have peanut butter, dog licked antifreeze, lily and cats
first: whats up with my pets
lost: she ran off the leash, havent seen the cat in two days
evacuate: hurricane and i have three cats
today: who fed the dog, did he go out
due: when does he need his rabies, fleas again, worming
food: bag is almost empty dog, how many cups for a puppy
recalls: is my cat food safe
record: groomer wants shot papers
vet-visit: taking him to the vet at 3
training: puppy wont listen, he jumps on people
behavior: why does he eat grass, cat hides all day, dog bit someone, cat scratching the couch
wellbeing: hes 15 and cant walk, is he in pain, when do you know its time
costs: this dog is costing me
insurance: should i insure my cat
help-paying: vet says 3000, cant afford to fix my dog
visits: dog needs a haircut, who walks him tomorrow
sitter: neighbor is feeding the cats
license: how many cats can i own, dog needs a tag
travel: driving to canada with the dog
adopt: kids want a dog, can we handle a puppy
meet: bringing the puppy home saturday, old cat new cat
birthday: he turns five woof
remember: had to say goodbye to my cat, lost my best friend dog
tank: fish keep dying, water is cloudy fish, turtle wont eat
flock: no eggs this week, chickens
hive: bees look weak
G06
roadside: dead battery, car just died, stuck in a ditch, locked my keys inside, blew a tire, nobody around car broke
light: something is blinking on the dash, triangle light, battery light on
crash: hit a parked car, bumped someone, got sideswiped
parked: cant find my car, level 3 blue
stations: need gas, where can i charge
first: anything wrong with the car
next: when is my next oil change, did the brakes in may, 5000 miles since oil
ideas: just bought a used car what does it need, how often change the filter
tires: tire looks low, spare tire, are my tires safe
recalls: letter about my airbag
diy: how do i change a wiper, do my own brakes
shop-sheet: car is making a noise, clunk when i turn, tell the shop
fair-price: they want 1200 to fix my car, is this mechanic honest
repair-or-replace: car needs 3000 of work, time for a new car
mpg: got gas today, put 40 in the tank
real-cost: is my truck worth keeping
papers: sticker is expired, tags due, cant find my registration
glove-box: got pulled over where are my papers
teen: my daughter wants to drive, forty hours of practice
car-seat: shes 40 pounds which seat, can he sit in front
history: prove i took care of my car
look-over: going to see a used car, whats wrong with this car
compare: need a new car which one, hybrid or gas
vin: has this car been in a wreck, run the vin
crash-facts: safe car for my kid
sale-safe: selling my car buyer is weird, he wants to pay with a cashiers check
bill-of-sale: just sold my truck, take the plates off
boat: getting the boat ready
bike: chain fell off, squeaky bike brakes
season: put the bike away for winter, mower wont start after winter
H01
dates: whats about to renew, anything ending soon
keep-leave: want out of this contract, can i get out early, what if i break it
before: they want me to sign today, read this before i sign, pressure to sign
change-mind: i changed my mind, signed up at the door, bought a timeshare
read-it: whats the catch, 20 pages of legal stuff, does this say i cant sue
compare: they sent new terms
lawyer-page: seeing a lawyer about a contract
agreement: friend borrowing my truck, write it up, deal with my brother on paper, renting my room to a friend paper
year-cost: how much am i locked into
talk: they came back with a new number
work-paper: sign this or no severance, cant work for anyone else for a year
who-fixes: whose job is it to fix this
ask-ai: have ai read my contract
H02
collect: they lost and never paid me, collect money i won in court, won in small claims and not paid, how do i collect my judgment, garnish their wages, put a lien on their house
dates: do i have to be in court, papers say respond by
file: whats going on with my case
letter: write a letter that sounds serious, tell them to stop or else
find-help: need a lawyer no money, someone is suing me
safe: he cant know where i am
small-claims: she owes me 800 and wont pay, dry cleaner ruined my suit, take my landlord to court
court-day: judge tomorrow what do i do
packet: tell my lawyer everything
proof: i have the texts, how do i prove he said it
lookup: what is he charged with, case online
ticket: got pulled over ticket, camera ticket in the mail, no insurance ticket
jury: cant make jury duty, called for jury
order: keep him away from me, he keeps coming to my house
money: is it worth suing, he was ordered to pay me
settle: should i take their money
lawyer: my lawyer charged me what
family: he wont pay child support, want full custody
mediation: talk it out with a referee
new-name: got married new last name, change my name after divorce
immigration: my papers, how do i become a citizen, bring my mother here
work: got hurt on the job, they fired me after i complained
hide: keep this secret from my family
sealing: mistake when i was 19, get this off my record
H03
after-death: mom passed this morning, he died what now
tell: who do i tell that she died
certificates: funeral home asks how many copies
executor: im in charge of dads stuff now, he left a mess, uncle named me in his will
ready: i dont have a will, should i write a will at 35
review: my will is old
packet: seeing the estate lawyer
will-trust: difference between a will and a trust
sign: who has to watch me sign my will
papers: where did dad keep his papers
heirs: does it all go to my wife, leave my son out
worth: how much would i leave
keepsakes: they all want the piano, who gets the jewelry
guardians: who raises the kids if we're gone, if we both die
card: what should my wife do first if i die
book: write down everything for my family
release: someone gets in if im gone
money-after: will she have enough when im gone
keep-close: hes gone but the bills keep coming
digital: his phone is locked and he died, delete her facebook she passed
care: pull the plug, no feeding tube, who speaks for me at the hospital
service: what i want at my funeral, no church service
later-letter: note for my kids when they grow up
parent: my parents have nothing written down
I01
trip: all the details for our trip
ready: trip is in two weeks, before we leave for vacation, do i need a visa
days: three days in chicago, whats the plan each day
confirm: got the hotel email
cancel: cant go anymore get my money back hotel
fly: fly out at 7am, can i bring peanut butter through security, what gate
stay: which place to stay, is this airbnb any good
rights: stuck at the airport, they lost my suitcase, flight is five hours late, airline owes me
pack: what am i forgetting, going somewhere cold, bag for the weekend
folk: flying with a toddler, grandma needs a wheelchair at the gate
access: is there an elevator, room for my chair
card: if something happens to me overseas
land: how much is 100 euros, how do i say hello, do they take dollars
budget: can we afford this trip, what did vacation cost
split: i paid for the airbnb, everyone owes me for the trip
vote: find a weekend for the cousins, nobody can agree on dates
points: is it worth using my miles
commute: how do i get to work today
transit: which bus goes to, how much is the train
passes: got a toll bill, monthly pass
drive: 13 hour drive, how much gas to florida, where do we stop
ideas: need a vacation, somewhere cheap to go, beach trip ideas
copy: same cabin again
lesson: never doing that again on a trip
been: how many states have i been to
I02
weekend: kids stuck inside raining, what should we do today, free saturday
three: decide for us what to do
guests: cousins in town what do we show them
spot: how was that park
eat: im hungry, pizza place, birthday dinner restaurant, anywhere open late
tables: is there a wait, how do i get a reservation
ticket: whats my seat number, two extra tickets
near: anything going on tonight, live music tonight
safe: meeting a stranger from online, text my friend where i am
cheap: broke but wanna go out, fun without money, free with kids
pay: do they have a kids price
works: can grandma handle it, crowds are hard for him
access: is there a ramp, can i get my wheelchair in
parks: which park has swings, park with shade
together: need a date night, anniversary dinner, see my buddies
season: where to see fall leaves, sledding
stay: not going anywhere for vacation
visit: great restaurant remember it
outings: spent how much on fun
challenge: try something new every week
newhere: need a dentist and a grocery store new here
I03
town: when is the dump open, my town phone number
where-goes: can i recycle this, get rid of paint cans, big trash day
new-here: just moved who do i tell, first week in town
read-flyer: sign on the telephone pole
roads: why is traffic so bad, street closed, tearing up the road
news: whats going on at home, anything in the local paper
street: who lives in the blue house, whats my neighbors name
borrow: need a truck for an hour, anyone have a pressure washer
welcome: someone moved in next door
groups: join a club, people who like hiking, moms with babies
block: get the street together, block party saturday
vote: what do the neighbors think
split: went in on a mower with the neighbors
start: want to start a garden club
who-to-call: neighbor's music at 2am, dead deer in the road, wires down
shops: whats open now, is the hardware store open
help-near: need clothes for the kids, someone who can help me with groceries
rides: old neighbor needs a lift, cant drive anymore, ride to dialysis
sirens: what was that boom, siren wont stop
whats-on: parade saturday, whats going on in town
sales: any yard sales
volunteer: help at the shelter, who needs help around here
lost: someone left a phone, lost my ring at the park
numbers: is my town growing, how safe is it here
I04
here: was this always a parking lot, what happened on this corner
today: what happened here years ago today
left: old places i havent been to
nations: who was here first
timeline: how old is this town
names: who was this street named for
events: they're tearing down the old school, tour the old mansion
house: who built my house, was my house always here
notebook: trying to find out what happened to the old mill
should-be: where would my grandfather be written down
where-look: who keeps the old records
papers: story about my family in the old paper
tour: history walk, walk with scouts, show people the old buildings
hunt: clue game for kids downtown
trip: old forts on the way
then-now: what did main street look like in 1950, compare old picture to now
maps: where did the railroad go
listen: old folks talking about the town
interview: get my neighbor's stories, record a talk with an old timer
type-it: old letter hard to read, handwriting from 1910
graves: where is he buried, family plot
preserve: pictures are fading, old films in a box, moms wedding dress
I05
now: umbrella today, is it windy, how hot is it
forecast: nice this weekend, snow coming
wear: is it jacket weather
warnings: sirens and dark sky, flood alert, get to the basement
alert-rules: slept through the warning, phone buzzes for every storm
move-plans: picnic and it might rain, outdoor wedding rain
best-hour: when can i cut the grass, dry spell today
limits: grandma has no ac, how cold is too cold to walk, kids at recess heat
plan-kit: storm coming what do i need, water and batteries, where do we meet
outage: lights went out, whole block is dark, power company number
storm: is the hurricane coming here, when will it hit
after-storm: tree fell on my house, fence blew down, basement flooded
hazards: could we get a tornado, is this a flood area
nearby: house just shook, smell smoke outside
sky: what's that bright star, when does the sun go down, eclipse
log: write down the snow, inch and a half of rain
climate: is it always this hot here
score: they said it would snow and it didnt
station: my rain gauge
air: eyes itch, bad air today, can i go out with asthma
trip-weather: what will it be like in denver
drive: black ice, should i drive in this
school: is school canceled
wall: big weather screen
J01
today: go outside today
plan: if im not back by dark, hiking by myself
before: road to the trail open, dogs allowed there
totals: how far have i hiked
find-trail: short walk in the woods, somewhere to hike with kids
month: what's out there in april
water-now: can we float the river today, how deep is the river
ice: can i walk on the pond, four inches of ice
tides: when is the water out
float: taking the kayak out
fish: got a big trout, nothing biting
camp: tent trip with kids, campground full
add-find: picked up a pretty stone
rock: heavy black rock, sparkly stone, is this a meteorite
ground: why is my dirt red
climb: finished a hard climb
cave: want to explore a cave
quakes: was there an earthquake
test-water: check the creek water
tally: cleaned up the beach
label: tags for my rocks
pack: my pack is killing me
land: is this private land, contour lines
dark: somewhere dark to see stars
may-take: can i keep this shell, take home a rock
gpx: file of my hike
beach: is the beach safe today, purple flag
fish-rules: how big does it have to be to keep, need a license to fish
eat: is it ok to eat this fish
dive: dove yesterday fly today
J03
log: saw a bald eagle, turkeys in the yard
back: when do the robins come back
life: how many birds have i seen
animal: something big in my yard, weird looking bird, furry thing with a stripe
signs: tracks in the snow, something digging holes, noise at night outside
ask-ai: have ai look at my animal photo
targets: what birds should i look for
bird-file: send my birds to ebird
near: are there wolves here
yard: deer eating my flowers, squirrel proof, skunk under the porch, bring birds to my yard
regular: he comes every night the raccoon
nest: bird made a nest in my wreath
yard-year: how many kinds of birds came
camera: hundreds of trail camera pictures
bug: whats this bug, little black bugs in the sink, long brown bug in the bathroom, bug in my flour
bite: something bit me, stung by a bee, bat got in, two red dots on my leg
rescue: bird hit my window, baby deer alone, duckling lost its mom, turtle hit by a car
danger: bear in the trash, snake in the garage, coyote near the house, rattlesnake
counts: count birds this weekend
protected: am i allowed to move this turtle
J04
care: do my plants need water
light: is this window enough sun
now: what do i put in the garden now, is it time for peas
bed: how close do i plant them, garden plan
frost: freezing tonight cover my tomatoes
money: is the garden worth it
seeds: seeds from 2019, nothing sprouted
cuttings: piece of the plant broke off grow it
swap: too many cucumbers, share plants
harvest: picked beans
lawn: grass is dying, bare patches, weeds took over
tree: big limb over my car, tree looks dead
compost: whats that smell in my compost, can i put meat in
soil: my dirt is bad
water: sprinklers wont turn on
wrong: droopy plant, holes in the leaves, tomatoes turning black, bugs on my roses, crispy brown edges
local: who knows about gardens here
ask-ai: ai look at my plant
what: what is growing in my yard, whats this flower
belongs: should i pull this out, plant for butterflies
forage: berries by the creek remember where
bloom: first flower of spring
pollen: cant stop sneezing, eyes watering outside
life: flowers ive seen
toxic: is this plant poison, three leaves rash, baby chewed a leaf
away: gone two weeks plants
plot: my spot in the community garden
J05
log: saw some mushrooms on a log
photos: how to take a picture so someone can tell me what it is
print: spores on paper
life: how many mushrooms have i found
key: whats this mushroom, orange shelf on a tree, mushrooms popped up on the lawn
pairs: is it a real chanterelle
never: safe to eat this, cook wild mushrooms
ate: he ate one from the yard
season: any mushrooms out now
pick: mushroom hunting in the state park, am i allowed to pick these
mold: fuzzy black spots, smells musty, mold in the shower
plants: orange spots on leaves, circle of mushrooms in the grass
starter: is my starter dead, hooch on top
bread: when do i start the bread for dinner, flat bread loaf
brew: is my kombucha bad, fizzy pickles
grow: grow my own mushrooms
lichen: gray crust on a tree
read: are mushrooms plants
J06
tick: tick in my hair, pulled one off, ring around a bite
bites: eaten alive by mosquitoes, ticks bad right now
water: drank from a stream, pump water safe to drink, water after a flood
sick: sick after the river, stomach bug from the lake, rash after swimming
bloom: water looks like green paint, dog swam in scum
tank: glass is turning green, black fuzz on tank plants
key: saw something swimming under the scope
size: how many fit on a pin
life: found a water bear
lab: grow bacteria, which bread molds first
kids: science for third graders, show kids germs
soil: tiny white bugs in the dirt
seaweed: green slime on the rocks at the shore
glow: water that lights up at night
projects: help scientists with water
K01
read: whats going on in the world, whats new today
page: just give me the main news, news in five minutes
queue: stuff i saved for later
search: i read something about, where was that article
for-us: does any of this news matter to me
follow: want posts from this site, follow this blog, get this newsletter
keep: hang on to this article, save this page
packs: what should i follow, good sources to start
page-watch: let me know when this page changes, back in stock page
mute: tired of hearing about, no more celebrity news
rule: anything about my school put on top
why: why is it showing me this
stories: how did this story turn out
make: remind me about this article
around: what are people saying about it
share: my sister would love this article, send this to mom
marks: things i highlighted
fix: nothing new from my favorite site
report: which sources waste my time
settings: check for new posts less often
stats: do i read too much news
bring: used another reader before, move my subscriptions here
K02
days: am i busy friday, whats next, whats happening this week
quick: party saturday at 6, put this on my calendar, doctor on the 5th
leave: how early do i leave, will i be late
prep: big meeting tomorrow, what do i take with me
clashes: im supposed to be in two places
repeat: first monday of every month, trash every thursday
once: no practice this tuesday, moved just for this week
shifts: nights this week days next week, my work schedule on the calendar
birthdays: did i forget a birthday, who has a birthday soon
holidays: do we get monday off, what day is christmas
countdown: how long until vacation, how many sleeps
find: when can we all meet, everyone is busy
host: having twenty people over, throw a shower, kid turning six party
day-of: who does what at the party, hour by hour
seats: uncle cant sit near, where does everybody sit
big: when is the caterer due money, wedding money
blocks: no time for anything set aside time
buffers: always running from one thing to the next
backward: due in june when do i start
time: where did the week go
bring: get my google calendar in here
K03
capture: remind me, remember to call the bank, dont forget milk money, write this down to do
now: have half an hour, what can i knock out, what's most important
do: lets get this done, start the timer
done: did it, all done with that, finished the dishes
plan: busy day tomorrow, whats first today, too much today
errands: bank then store then pharmacy, five stops
here: at target now, by the hardware store anything i need
break: where do i even start, huge project
stuck: ive been avoiding this, why cant i just do it
load: everyone wants something from me, drowning in tasks, said yes to too much
someday: learn piano one day, no rush but
template: do this every trip, opening checklist
life: having a baby in june everything
order: cant paint until its patched
suggested: am i forgetting something
when-then: after payday do this automatically
nudge: he said hed do it last week
hand: my son can do this one
check: went to bed on time habit, did i meditate
goal: how close am i, halfway to my goal
review: look over the week, get ready for monday
finished: i did nothing today, what did i even do this week
bring: tasks from my old app
K04
write: today was, tell about my day
photo: story behind this picture
start-me: want to journal but nothing comes
prompt: ask me something to write about
note: quick thought, wrote on a napkin
paper: old journals in a box
find: what did i say about the lake
on-this-day: what happened a year ago
five-years: this day last five years
habit: havent written in weeks
trends: have i been happier
best-of: what was good this year
where-was-i: what was i doing in march 2019
story: my life for the grandkids, when i was a kid
book: make my diary a real book
photos: 4000 pictures on my phone
ask: check in with me in six months
answer: question for today
seal: me in ten years, open this later
meeting: write down what they say in the meeting, notes for the pta
decided: we decided on the blue one why
look-back: glad i did that or not
lock: nobody better read this, keep my diary private
bring-in: leaving my old journal app
K05
add: out of eggs, need toilet paper
left: did i get it all
facts: what size air filter, my wifes ring size, locker combination hint, my plate
see: ask jim about it later, next time i see mom
tally: count how many times, how many days since, days without
again: camping list same as last summer, use this list again
ready: what do people take camping, first aid kit list
print: list for the fridge
pick: cant pick you pick, draw a name
decide: stay or go, should i or shouldnt i, move or not
rank: which is my favorite
columns: names and phone numbers in a table
smart: list of whatever is due
know: make the links on my list work
send-on: put these on my calendar
K06
find: where is that paper, letter from the school, find the receipt for the couch
given: where did this file come from
used-in: do i need this file anywhere
things: get a picture of my insurance card
expiring: is my license still good, passport good until
ids: whats my license number, wheres my social security card, my passport
missing: do i have all my important papers
proof: they want proof i live here, show my insurance
snap: got a letter take a picture, scan this
file-it: what folder does this go in
pile: mail all over the counter, shoebox of papers
packet: lender wants ten documents, put these in one file
two-languages: letter to the office in english and spanish
black-out: hide my number on this
fill: hate filling out forms, sign this pdf
shred: do i need to keep this, toss old bills
drawers: file cabinet is stuffed
same: which copy is newest
emergency: one folder if we have to run
take-all: i want out give me my data
K07
remember-who: i forgot his name, that lady from the gym
first-five: lonely new in town no friends
person: moms number, my brother's address, when is my cousins birthday
services: whos our plumber, number for the vet, the babysitters number
connected: how do i know this person
call-order: something happens to me call who
week: who have i been ignoring, call grandma
log: ran into an old friend, had coffee with pam
before: seeing my cousin after two years, what are her kids called
note: he just lost his job remember that
like: she hates voicemail
kind: friends mom died what do i say, new baby what do i send, he's going through a divorce
owed: she bought lunch last time, i still owe him
cards: who gets a christmas card this year, thank everyone for the gifts
copy-all: let everyone know at once
labels: print envelopes
check: that number doesnt work anymore
share: give my sister the plumbers number
bring-in: get my phone contacts in here
merge: two of the same person
let-go: dont talk to him anymore
date: got a date friday from an app
L01
fix: printer is offline, phone is acting up, computer wont start, sound doesnt work, camera is blurry, spilled coffee on my laptop
call-me: i give up someone help me with this computer
lost: cant find my phone, dropped my phone somewhere
first: which gadget needs help
repair-or: screen is cracked worth it, five year old laptop died
repair-guide: change the battery in my phone
how-to: turn on dark mode, send a picture to my son, get rid of these notifications, make a folder, attach a file
easier: text is too tiny, everything is too small, cant hear my phone ring, have it read to me
manual: how do i set this thing up
family-help: moms computer is messed up, dad cant work his phone
backups: if my phone died would i lose my pictures
protection: anyone could get into my laptop
health: phone dies so fast, no space left on my phone
bench: so slow lately, computer takes ten minutes to start
batteries: what battery goes in this, beeping smoke alarm
parts: out of ink, which bulb
cables: what plug is this, hook my laptop to the tv
fit: will it work with my computer
power: does leaving it plugged in cost much
dark: lights out and phone is at 10 percent
new-device: new ipad for grandma, first thing to do with a new phone
let-go: giving my old laptop away
loaned: have to give the work phone back
device: how much memory do i have
server: my little home server
build: building my own computer
vintage: does this old computer still work
L02
status: app wont load, is it down, website not working for anyone, cant get on email
app-help: cant figure out this app, where did the button go
shortcuts: faster way to copy, key for undo
bug: it crashes every time i
which-app: make a photo collage, which program, app to track my, what do i use to edit video
updates: am i out of date, it keeps asking me to update
systems: which windows do i have
can-it: is my phone too old
before-update: will the update break anything
trials: signed up for a free week, before they charge me
tech-bill: all my app subscriptions cost
licenses: where is my product key
overlap: paying twice for cloud storage, dropbox and google both
get-data: leaving this app want my stuff
permissions: that app is listening to me, why does it need my location
reinstall: wiped my computer now what
switch: got a mac now, moving to android
settings: changed something and now its weird
convert: make this a csv
kids-app: she wants instagram, is this game safe for my son, everyone at school has this app
ai-tools: does ai save what i type
site: my website is down, renew my domain
self-hosted: my own server app update
command: what does sudo do
project: tell me when a new version is out
L03
wrong: blinking red light on the box, wifi says connected but nothing loads, cant get online
speed-here: check my internet speed
slow: why is netflix buffering, internet crawls at night
outage: no internet at all, whole street has no internet
dead-spots: wifi is bad upstairs, no signal in the back room
speed: am i paying for more speed than i need
credit: internet out for days want money back
guest-card: friends want the wifi
who: something weird on my wifi, neighbors on my internet
router-care: unplug the box, change my wifi name
kit: paying 15 a month for a modem
network: who is my internet company
mobile: phone bill is crazy, cheaper cell phone, how much data do i use
signal: calls keep dropping, no bars here
travel: will my phone work in canada
moving: take my internet with me
public: is starbucks wifi safe
kids: what are my kids seeing online, turn off the wifi at night
map: which thing plugs into which
wired: need a longer network cable
smart: lights wont listen to alexa, doorbell offline
addresses: what is my ip
records: who owns this website
remote: get to my home computer from work
L04
clicked: i clicked it, gave them my card number, let him take over my computer, sent gift cards
scam: someone says my nephew is in trouble, weird text from the bank, he wants me to pay with gift cards, is this for real, caller wants my social, met online now needs money
link: should i click this, link looks funny
hacked: my friends got weird messages from me, someone changed my password, cant get in my email
breach: got a letter my info was stolen
unsafe: he reads my messages, he always knows where i am, scared of my boyfriend
checkup: how do i stay safe online
urgent: big security hole on the news
two-step: they want a code every time, add a second lock
leaked: is my password out there
freeze: protect my social security number
number: my phone stopped working and bank texts
recovery: got a new phone cant log in, lost my codes
weakest: my passwords are bad
unlocks: if they get my email they get everything
access: my ex can still log in, who else uses my account
close: get rid of an old account, delete my profile
import: all my logins from another app
privacy: ads know everything about me, facebook sees too much
brokers: strangers can find my address, my name is all over google
aliases: getting so much spam, who gave out my email
border: will they look through my phone at the airport
seymour: do you sell my data, is my info private here
family: my mom falls for scams, teach my kids about strangers online
current: what scams are out there now
scam: pop up says i have a virus, popup says my computer is infected, fake virus warning, virus warning on my screen, your computer is locked call microsoft, my phone says it has a virus, pop up says call this number
J01
overdue: hiker overdue, someone is lost in the woods, lost hiker what do i tell 911, he isnt back from his hike, my husband went hiking and isnt back, lost on the trail, i am lost in the woods
J03
rescue: raccoon in my attic, raccoon in the house, raccoon in the chimney, squirrel in the attic, baby squirrel, baby raccoon, baby opossum, squirrel fell out of the nest, bird stuck in the house
J04
wrong: apple scab, spots on my apple tree, crabapple losing leaves, whats eating my plant
J05
bread: when do i feed my starter before baking, colder kitchen slower rise
C07
two-way: walkie talkie, walkie talkies for kids, gmrs, frs, do i need a license for a walkie talkie, two way radio, cb radio
C02
stitch: dropped stitch, i dropped a stitch, how to knit, learn to knit, my knitting has a hole, my stitches dont add up, knitting curls up
C11
before-go: how early to get to the theater, what time should we arrive at the show, what time should i get there for the play, when should we get to the theater
C05
cost: concert parking, how much will the concert cost with parking
I02
works: quiet place for a group of seniors, quiet places, quiet restaurant, somewhere quiet, sensory friendly places
eat: open at 3 am, late night food, food open now, whats open late to eat
I05
tent: wind limit for a tent, too windy for a canopy, will my pop up tent blow away, how windy is too windy for a market
I03
block: block party permit, close the street for a party
B02
ready-paths: cdl practice test, hazmat test, commercial drivers license, cdl permit test, truck driving test, become a truck driver
B01
absences: sick today, my kid is sick today, home sick from school today, call in sick for my child
B03
look-up: ounces in a cup, how many ounces in a cup, how many cups in a quart, what does ephemeral mean
C03
next: book for a 7 year old, good book for my kid, what should my daughter read
C01
night-planner: next d&d session, when is our next game night
K02
once: swim practice moved, practice got moved, practice canceled, lesson moved to another day, piano moved this week
shifts: work four on three off, three on four off, my shift pattern, four on four off
K07
remember-who: the lady with the dog, who was that guy, forgot her name
K06
black-out: hide my passport number, cover up personal info, black out account numbers, remove personal details before i send it
L02
app-help: whatsapp, how to use whatsapp, whatsapp help, how do i use zoom
L01
how-to: send grandma a picture, how do i send a photo
A04
scam: is this job offer real, is this job real, fake job offer, is this recruiter real
B01
school-day: is there school today, is school open today, school today, do the kids have school tomorrow
K03
now: what should i do now, what do i do first, i don't know where to start
K07
date: first date safety, meeting someone from an app, blind date, going on a first date
`;
let at = '';
/** [[place, 'phrase, phrase'], ...] */
export const SAYINGS = LINES.split('\n').filter(Boolean).flatMap((l) => { if (/^[A-L]\d\d$/.test(l)) { at = l; return []; } const i = l.indexOf(': '); return [[`t-${at}--${l.slice(0, i)}`, l.slice(i + 2)]]; }).concat([
  ['t-F06--loved-one', 'my husband drinks too much, my wife drinks too much, my son is using drugs, someone i love is an alcoholic'],
  ['t-J06--sick', 'brain eating amoeba, brain-eating amoeba, amoeba in the lake, naegleria, got water up my nose at the lake, sick after swimming in a lake'], ['t-J06--water', 'amoeba in tap water, neti pot water, is the lake safe to swim in'],
  ['t-C07--reach', 'scanner frequency, fire department frequency, police scanner frequency, listen to the fire department, air traffic frequency'], ['t-C07--two-way', 'radio frequency for a walkie talkie'],
  ['t-C04--coming', 'showtimes, movie times, movie showtimes, now playing in theaters, what is playing at the movies, whats in theaters, now playing'], ['t-C04--tickets', 'showtimes, movie times near me, now playing'],
  ['t-C09--after-mic', 'heckler, hecklers, someone heckled me, dealing with a heckler, i bombed'], ['t-C05--care', 'bow rehair, rehair my bow, violin bow hair, cello bow, new strings for my guitar, restring my guitar'],
  ['t-C06--start-show', 'my recording has echo, echo in my recording, audio has an echo, my podcast sounds bad, room echo, background noise in my recording'],
  ['t-I03--shops', 'whats open at 4 am, open at 4 am, whats open late, whats open now, open 24 hours, is anything open on christmas'], ['t-J04--tree', 'when to prune apple tree, prune fruit trees, when to prune, pruning time'],
  ['t-F03--sore-spot', 'stress fracture, stress fracture foot running, shin splints, sprained ankle, twisted my ankle, pulled a muscle, sprained wrist'], ['t-F05--first-aid', 'sprained ankle, twisted ankle, rolled my ankle'],
  ['t-G05--behavior', 'cat accident, cat peed on the bed, cat not using litter box, cat pooping outside the box, dog accident in the house, dog peed on the rug'],
  ['t-G04--job-move', 'relocation package, company paid my move, pay back relocation money, relocation repayment, lump sum relocation, relocation taxes, job is paying for my move'],
  ['t-G01--trouble', 'radiator not getting hot, radiator cold, steam radiator, radiator hissing, radiator leaking in the apartment, radiator banging, baseboard heater not working, boiler not working'], ['t-G01--fix', 'bleed a radiator, steam radiator, radiator hissing, radiator knocking, smelly washer'],
  ['t-G01--clean', 'smelly washer, washing machine smells, smelly washing machine, washer smells like mildew, smelly dishwasher, clean the washer'], ['t-G03--warranty', 'home warranty, home warranty claim, home warranty company wont pay'],
  ['x-emergency', 'one page med list, one page med list to hand to the er, medicine list for the hospital, list of meds for the ambulance, what to hand the paramedics'], ['t-F05--emergency-card', 'med list for my wallet, one page med list, medicine list to carry'],
  ['x-life-getting-married', 'premarital, premarital counseling, before we get married, prenup, marriage license'], ['t-I03--who-to-call', 'car was towed, my car got towed, find my towed car, where did they tow my car'], ['t-G06--parked', 'car was towed, my car is gone from where i parked'],
  ['t-G05--hive', 'hive inspection, inspect my hive, check the bees'], ['t-F01--denture', 'dentures fell in toilet, dropped my dentures, dentures broke, lost my dentures, broken partial'],
  ['t-D09--dependent', 'am i a dependent, can my parents claim me, dad still claims me on his taxes, someone claimed me as a dependent, can i file if my parents claim me'], ['t-D09--life', 'can i claim my mother, claim my parent as a dependent, who claims the kids'],
  ['t-D02--couple', 'we make different amounts, partner and i make different amounts, split bills by income, how should we split bills, fair share of the rent, he makes more than me'],
  ['t-H03--cant-sign', 'dad has dementia and no power of attorney, mom has dementia and no poa, mom can no longer sign papers, dad cant sign anymore, guardianship of my father, guardianship of my mother, conservatorship of a parent'],
  ['t-L01--fix', 'cant get calls, phone doesnt ring, phone wont ring, not getting calls, calls go straight to voicemail, not getting texts'], ['t-L03--signal', 'cant get calls, calls keep dropping, no bars at home'],
  ['t-A01--week', 'how many hours did i work this week, hours i worked this week, hours so far this week'], ['x-letters', 'proof of employment letter, employment verification letter, letter that says i work here, proof of income letter'],
  ['t-I01--drive', 'deliver package route, delivery route, best route for my deliveries, route with several stops'], ['t-A04--practice', 'why did you leave your last job, what do i say when they ask why i left, why i left, how to explain being fired'], ['t-A02--gaps', 'why i left, explain why i left my job, what do i say when they ask why i left'],
  ['t-K04--find', 'what did i do on halloween, what did i do on my birthday, what did i do last weekend, what did i write about'], ['t-K04--on-this-day', 'what did i do on halloween, what was i doing a year ago'], ['t-K04--write', 'write about my wife who died, write about my dad who died, write about someone who died, write down my memories of her'],
  ['t-L02--app-help', 'excel formula, google sheets formula, how do i do a formula, vlookup, sum a column, pivot table'], ['t-D08--unit', 'is the bigger one cheaper, price by the ounce, which size is the better deal'], ['t-D03--loan', 'dealer offered me, car loan offer, months at percent, monthly payment on a car'],
  ['t-C08--watch', 'what time is the game, when is the game, game time, what channel is the game'], ['t-C08--scores', 'who won the game, final score, did we win'],
  ['t-F06--recovery', 'i drink too much, i think i have a drinking problem'],
  ['t-D03--lent', 'someone owes me 40 dollars, my friend owes me money, get my money back from a friend'],
]);
