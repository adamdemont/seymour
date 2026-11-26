# Events

Every event from the calendars you follow, plus single events added from a link
(Features group 7). Upcoming by default, soonest first; the panel count is the next seven
days. Built in slice R5.

## Table

Columns (default in bold): **Title, When, Where, Source**, Category, Ends, Duration,
Tags, Favorite, Going, Reminder, Recurring, Cost, Organizer, Status (confirmed,
canceled, rescheduled, moved online), Added to calendar, Tasks (7.1). Views: Table,
Agenda by day (the phone default), Week, Month with dated tasks beside events, Map,
Cards, a year grid and On this day, Free this weekend (7.1.1). Filters: Upcoming only
(default), date range, time of day, weekday or weekend, where (place, distance, online),
free only, going or maybe, recurring, status, kind, Past (7.1.2).

## Pages

- **An event's page** (7.2): header with a map (Show the map, or always by Settings; nothing
  is sent until it shows), directions and a countdown; Add
  to calendar (device calendar or .ics, auto-add for Going) with Google Calendar and
  Outlook links (7.2.1); Going, Maybe, No with a note, registered or ticket-bought
  tracking, invite others (7.2.2); reminders with leave-by and travel time when location
  is allowed (7.2.3); conflicts and changes marked, old time kept (7.2.4); recurring
  rules, one or all, a series followable on its own, series intelligence (7.2.5); Prepare
  for and Travel tasks, Plan this day (7.2.6); past events with You went, last year this
  week (7.2.7); a weather line, off by default (7.2.8); share and .ics.
- **A calendar's page** (7.3.1): coming events, how far ahead it publishes, time zone,
  default category and reminder, color, rules per calendar.

## Add

Follow a calendar: iCal or webcal, a public Google Calendar, Meetup groups, a venue or
library site that publishes a feed; Eventbrite only through its API with your own key; a
Facebook event only as its .ics export, and the sheet says so. Add one event from a link,
with the calendar offered, or type it in yourself: what it is, the day, all day or its
times, where, notes, and whether it repeats every day, week, month or year (a birthday,
an appointment, plans). Describe it fills those in from plain words: "Dinner with Sam
Friday 7-9pm at Luigi's" is the title, the day, 7 to 9 PM and the place, and "every year"
is a repeat (core/event-words.js, on Quick add's dates). A yearly one given an old year
(a birthday with the year someone was born) starts this year, since a repeat is worked out
for twenty years from its first date (core/yearly.js). One you typed in has Edit on its page; an all-day one is kept as
midnight UTC of its day, like a calendar's, and a timed one at that time here with this
device's time zone (core/event-form.js). Follow a place (a venue or a town) and the
calendars it publishes (7.3.2).

## Uses from the core

Items plus `EventDetails` (start, end, all-day, place and coordinates, organizer, cost,
status, RSVP, reminder, series id and rule, ticket link); the table pattern and Views;
Favorite; Occasions from other sections, switched here (7.3.4); Also in for the same
event from two calendars (7.3.5); People for named organizers; time zones kept and shown
in yours (7.3.3). Relay: calendar fetching. The Map view's
OpenFreeMap tiles come straight from the device (a map is dozens of tile requests, too
many for the relay's allowance; OpenFreeMap sets no cookies and logs no addresses),
drawn by MapLibre, loaded only with the Map view or an event's map (app/maplibre.js). MET
Norway for the weather line, worldwide, the US included (`/api/svc/weather`, the place to
two decimals); OpenStreetMap's search for an event with an address but no coordinates
(`/api/svc/places/locate`, once, kept with the event); a routing service for travel time. Settings → Sections → Events: Add to calendar default, show past events,
time zone, occasions switches, reminder defaults, quiet hours, the weather line, and the map on
an event's page (when tapped, or always; on this device).

## Checks

- An .ics with repeating events shows each occurrence on its date, in the device's time
  zone, with the event's own zone named (7.1, 7.3.3).
- Going adds the event to Coming up, offers a reminder and a Prepare task due the day
  before; a changed time is marked and listed in Needs attention (7.2.2, 7.2.4).
- Free this weekend shows the next two days with no clashes against Going, nearest first
  (7.1.1).
- A Facebook event imports from its .ics export and the Add sheet explains why nothing
  else works (7.3).
- The same event from two calendars shows once with "also on" (7.3.5).
- Each occasion switch brings its items in and takes them out again (7.3.4).
- The next three events are readable offline with their addresses (7.4).
- An in-person event's page asks nothing of OpenFreeMap or OpenStreetMap until Show the map;
  then the map shows its pin, its address looked up once; an online event has no map (7.2).
- Drag onto a Month day copies the event at the new time; drag onto Tasks makes a Prepare
  task (7.5).
- The panel counts the next seven days; Coming up groups by day with conflicts and Going
  shown (7.6).

## Decided here

- Events has no event search of its own: discovery is pasting a calendar or following a
  place. Ticketmaster and SeatGeek return only if Adam says so (Waiting on you).
