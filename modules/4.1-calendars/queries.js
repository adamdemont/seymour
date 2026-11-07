// The Calendars module's named queries (core/queries.js), run by the library worker.

const EVENT = `i.Key AS key, i.StartTime AS start, i.EndTime AS end, i.IsAllDay AS allDay, b.EventTimeZone AS zone, b.Recurrence AS recurrence
  FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.ItemType = 'Event' AND i.StartTime IS NOT NULL AND NOT i.InTrash`;

/** @type {Record<string, any>} */
export default {
  // Events whose dates aren't worked out yet, or a single event that has moved since.
  'calendar.stale': {
    sql: `SELECT ${EVENT} AND NOT EXISTS (SELECT 1 FROM EventDates d WHERE d.ItemID = i.ID AND (b.Recurrence IS NOT NULL OR d.StartTime = i.StartTime)) LIMIT 1000`,
    tables: ['Items', 'ItemBodies', 'EventDates'],
    shape: 'rows',
    bind: () => [],
  },
  // Every repeating event, worked out again once a day as the range moves on.
  'calendar.repeating': {
    sql: `SELECT ${EVENT} AND b.Recurrence IS NOT NULL LIMIT 5000`,
    tables: ['Items', 'ItemBodies'],
    shape: 'rows',
    bind: () => [],
  },
  // The agenda: each date an event happens on, in order, between two instants.
  'calendar.agenda': {
    sql: `SELECT i.Key AS key, i.Name AS name, i.IsUnread AS unread, i.IsAllDay AS allDay, d.StartTime AS start, d.EndTime AS end,
      b.LocationText AS location, b.EventTimeZone AS zone, b.Recurrence IS NOT NULL AS repeats, f.Name AS feedName, c.Color AS categoryColor
      FROM EventDates d JOIN Items i ON i.ID = d.ItemID JOIN ItemBodies b ON b.ItemID = i.ID LEFT JOIN Feeds f ON f.ID = i.FeedID LEFT JOIN Categories c ON c.ID = i.CategoryID
      WHERE i.ItemType = 'Event' AND NOT i.InTrash AND coalesce(d.EndTime, d.StartTime) >= ? AND d.StartTime <= ? ORDER BY d.StartTime, i.Name LIMIT 1000`,
    tables: ['Items', 'ItemBodies', 'EventDates', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: (/** @type {{ from: number, to: number }} */ { from, to }) => [from, to],
  },
  // An event's next dates, for the reader.
  'calendar.next': {
    sql: `SELECT d.StartTime AS start, d.EndTime AS end FROM EventDates d JOIN Items i ON i.ID = d.ItemID
      WHERE i.Key = ? AND coalesce(d.EndTime, d.StartTime) >= ? ORDER BY d.StartTime LIMIT 6`,
    tables: ['Items', 'EventDates'],
    shape: 'rows',
    bind: (/** @type {{ key: string, from: number }} */ { key, from }) => [key, from],
  },
};
