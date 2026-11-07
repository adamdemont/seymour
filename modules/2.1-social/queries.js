// The Social module's named queries (core/queries.js), run by the library worker.

/** @type {Record<string, any>} */
export default {
  // What the timeline shows of the posts on screen, beyond their rows: the whole post.
  'social.posts': {
    sql: `SELECT i.Key AS key, b.Content AS content, b.Summary AS summary, b.Media AS media, b.Details AS details, b.RepostOf AS repostOf,
      i.IsSensitive AS sensitive FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.Key IN (SELECT value FROM json_each(?))`,
    tables: ['Items', 'ItemBodies'],
    shape: 'rows',
    bind: (/** @type {{ keys: string[] }} */ { keys }) => [JSON.stringify(keys)],
  },
  // A thread: the account's own posts in one conversation, in order (ItemsThread).
  'social.thread': {
    sql: `SELECT i.Key AS key, i.Name AS name, i.AuthorName AS author, i.PublishedAt AS publishedAt, i.IsUnread AS unread, i.IsSensitive AS sensitive,
      b.ExternalID AS externalId, b.ItemURL AS url, b.Content AS content, b.Summary AS summary, b.Media AS media, b.Details AS details, b.RepostOf AS repostOf
      FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.FeedID = ? AND i.ThreadExternalID = ? AND NOT i.InTrash ORDER BY i.PublishedAt ASC LIMIT 200`,
    tables: ['Items', 'ItemBodies'],
    shape: 'rows',
    bind: (/** @type {{ feedId: number, thread: string }} */ { feedId, thread }) => [feedId, thread],
  },
};
