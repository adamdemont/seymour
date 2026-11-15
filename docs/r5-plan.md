# R5: Events (plan)

Written November 14, 2026, after device checkpoint 3. R5 builds Events from the approved
prototype (round 1) and [modules/events.md](modules/events.md), on what the engine already
has: calendars parsed with their repeat rules (`core/feed-parse.js`), `EventDetails`, the
dates each event happens on worked out on the device (`EventDates`,
`workers/library-ops.js`), the panel's seven-day count, and occasions (`db/v2/occasions.js`).
Each step is one pull request, merged at Adam's go-ahead; device checkpoint 4 comes after
step 5, and nothing else merges while he tests.

## Steps

1. **The Events list.** `/events` lists what's coming, soonest first, from `EventDates` (a
   repeating event shows on each date, in the device's time zone, with the event's own zone
   named when it differs). Table (Title, When, Where, Source by default; Category, Ends,
   Duration, Tags, Favorite, Going, Reminder, Recurring, Cost, Organizer, Status, In
   calendar under Columns) and Agenda by day (the phone's default), with search, Upcoming
   only, Favorites, When (today, this weekend, this week, this month), time of day, Online,
   Free only, Going or maybe, Status, Past. Canceled events are struck through; a changed
   time is marked. The heading says how many, how many you're going to, and clashes.
2. **An event's page.** `/events/:key`: when (with the event's own zone), where (the
   address, Directions and an online link), cost, organizer, the description, status
   notes (canceled, rescheduled from the old time, moved online), clashes with what you're
   going to. Going, Maybe, Not going with a note; Registered or Ticket bought. Add to
   calendar: an .ics file, Google Calendar and Outlook links; Settings can make Going add
   it. Reminders (None, at the start, 15 minutes, 1 hour, 1 day before; the default in
   Settings), shown while Seymour is open and as a system notification when allowed; quiet
   hours wait. Past events: You went,
   with a note. A changed or canceled event you're going to goes in Needs attention.
3. **More views.** Week and Month (dated tasks join them in R8), Cards, a Year grid with
   On this day, and Free this weekend? (the next weekend's events with no clash against
   what you're going to).
4. **Add for Events and a calendar's page.** Follow a calendar from an iCal or webcal link,
   a public Google Calendar link or its ID, a Meetup group, or a site that links its
   calendar; add one event from a link (the page's own event details, or an .ics); a
   Facebook event only as its .ics export, and the sheet says why. The same event from two
   calendars shows once, with "also in". A calendar's page: coming events, how far ahead
   it publishes, its time zone, default category and reminder, rename, pause, unfollow.
5. **Events' depth.** Occasions from other sections switched in Settings, Sections, Events
   (premieres and streams, anniversaries, dates written inside posts); the panel's count
   and Home's Coming up read the same dates; the next three events kept readable offline
   with their addresses; Settings, Sections, Events: Add to calendar uses, Add everything
   I'm going to, default reminder, quiet hours, show both time zones, show past events.

Device checkpoint 4 comes after step 5.

## Decided here (Adam reviews later)

- Dates come from `EventDates` only: a repeating event is one item with many dates, so
  Going, a note, a reminder or a favorite applies to every date, and its page says so.
  "This date only" waits: it needs a date to become its own item linked to the series.
- A calendar that changes an event is read as such: a moved time is Rescheduled (the old
  time kept), its STATUS canceled is Canceled, a place swapped for a meeting link is Moved
  online. One you're going to shows in Needs attention until you open it.
- Reminders are this device's, kept in `EventDetails.Reminders` so they sync, and fire on
  whichever device is open at the time; Seymour has no push server, so a reminder for a
  closed app shows when it next opens (and the .ics it adds to your calendar carries its
  own alarm). Web push waits for the Android app.
- Add to calendar writes an .ics file with the event's own time zone and an alarm for the
  reminder; Google Calendar and Outlook get their add-event links, which need no sign-in.
- Map view, distance, travel time and leave-by wait: each needs an address turned into a
  place and a routing service, and the free ones don't allow an app's traffic. The event
  page offers Directions, which opens the address in the device's maps. The weather line
  waits with them.
- Dragging an event onto a Month day or onto Tasks waits for dragging (after R11), and a
  Prepare task waits for Tasks (R8).
- Eventbrite stays off the Add sheet: it needs each person's own key. Its event pages
  describe their event, so Add one event reads them; the sheet says so.
- Occasions made by a switch have a key from where they came from, so every device makes
  the same one, and turning a switch off takes back only the ones you haven't answered,
  favorited or set a reminder on. Premieres and streams are on by default; anniversaries
  are off. Dates written inside posts and a show's expected next episode wait.
- Home's Coming up comes with Home (R10). The next events are readable offline already:
  the library is on the device.
- Built: #162 (list), #163 (an event's page), #164 (views), #165 (Add and a calendar's
  page), #166 (settings and occasions), each stacked on the one before; YouTube's newest
  50 and Load older videos (#161) are stacked on top, for the same checkpoint.
