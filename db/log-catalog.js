// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// What every log entry and problem says, why it happens, and what fixes it.
//
// Entries store a code and the values for its message (docs/logs.md). The words live
// here, in one place, so they read the same everywhere, can be translated later, and
// always name a feed or item as it's called now. Codes are never removed or reused:
// old entries must still read correctly.
//
// Message syntax:
//   {feed}                 a value
//   {count:item}           a count with its noun: "1 item", "37 items"
//   {count:entry|entries}  the same with an irregular plural
//   {free:size}            a size in bytes, shown as "1.2 GB"
//   [ and {deleted:item}]  shown only when every value inside is present and not 0
//
// Each entry has:
//   area     where it shows in the Logs tab's area filter
//   level    Normal or Debug for events; Warning (Seymour worked around it) or Error
//            (needs you) for problems
//   message  what happened
//   tip      problems only: why, and what to do, in a sentence or two
//   fixes    problems only: up to two buttons, the first one the main fix; the app maps
//            each action to the screen or command that does it
//   resolved problems only: the timeline entry when it ends
//   clears   problems only: the event (or a list of them) that ends it on its own (see docs/logs.md)
//   raise    problems only: when a warning becomes an error if it keeps happening
//   fold     events only: repeats within this many minutes join one entry
//   adds     events only: the values that add up when repeats join ("sent 212 changes");
//            "from" keeps the first value and everything else the latest
//   subject  problems only: what one problem is about (one open problem per code and subject)

export const LEVELS = ['Normal', 'Debug', 'Warning', 'Error'];
export const LEVEL_COLORS = { Normal: '#2F9E44', Debug: '#FCFF42', Warning: '#E17F0E', Error: '#D11515' };
export const AREAS = ['Feeds', 'Posts', 'Organize', 'Offline and storage', 'Sync', 'Downloads', 'Connections', 'Data', 'App'];

const DAY = 24 * 60;

export const CATALOG = {
  /* ------------------------------------------------------------ Feeds: events */
  'feeds.checked': { area: 'Feeds', level: 'Normal', message: 'Checked {checked:feed} and found {newItems:new item}[; {failed} couldn\'t be checked]' },
  'feed.added': { area: 'Feeds', level: 'Normal', message: 'Subscribed to {feed}[ and found {items:item}]' },
  'feed.unsubscribed': { area: 'Feeds', level: 'Normal', message: 'Unsubscribed from {feed}[ and moved its {deleted:item} to the Trash]' },
  'feed.deleted': { area: 'Feeds', level: 'Normal', message: 'Moved {feed} to the Trash[ with its {deleted:item}]' },
  'feed.resubscribed': { area: 'Feeds', level: 'Normal', message: 'Resubscribed to {feed}[ and restored {restored:deleted item}]' },
  'feed.started-fresh': { area: 'Feeds', level: 'Normal', message: 'Resubscribed to {feed} as a new copy; the old one is in the Trash' },
  'feed.type-changed': { area: 'Feeds', level: 'Normal', message: 'Changed {feed} from {from} to {to}[ and moved its {moved:item}]' },
  'feed.address-updated': { area: 'Feeds', level: 'Normal', message: '{feed} moved to a new address, so Seymour now checks {address}' },
  'feed.older-items': { area: 'Feeds', level: 'Normal', message: 'Fetched {count:older item} for {feed} from {source}' },
  'feed.type-detected': { area: 'Feeds', level: 'Debug', message: 'Detected {feed} as {type}: {reason}' },

  /* ------------------------------------------------------------ Feeds: problems */
  'feed.unreachable': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-ok', raise: { count: 3, minutes: DAY },
    message: '{feed} couldn\'t be reached: {reason}',
    tip: 'The site may be down or slow. Seymour tries again at each check; if it keeps failing for a day, the site may have moved or closed.',
    fixes: [['check-now', 'Check now'], ['find-address', 'Find its new address']],
    resolved: '{feed} is working again',
  },
  'feed.gone': {
    area: 'Feeds', level: 'Error', subject: 'feed', clears: 'feed-ok',
    message: 'The address for {feed} doesn\'t work any more: the site says it\'s gone ({status})',
    tip: 'Sites sometimes move or rename their feed. Seymour can look for it on the site.',
    fixes: [['find-address', 'Find its new address'], ['unsubscribe', 'Unsubscribe']],
    resolved: '{feed} is working again',
  },
  'feed.refused': {
    area: 'Feeds', level: 'Error', subject: 'feed', clears: 'feed-ok',
    message: '{feed} refused the request ({status})',
    tip: 'The site blocks feed readers or needs you to sign in. A private feed\'s address may have expired; get a new one from the site.',
    fixes: [['open-site', 'Open the site'], ['edit-address', 'Change the address']],
    resolved: '{feed} is working again',
  },
  'feed.closed-to-readers': {
    area: 'Feeds', level: 'Error', subject: 'feed', clears: 'feed-ok',
    message: '{site} has closed its feeds to outside apps, so {feed} can\'t be followed any more',
    tip: 'Only the site can change this. The items you already have stay in your library; unsubscribe to stop checking.',
    fixes: [['unsubscribe', 'Unsubscribe'], ['open-site', 'Open the site']],
    resolved: '{feed} can be followed again',
  },
  'feed.relay-refused': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-relay-ok',
    message: '{site} turned away Seymour\'s server, so {feed} is checked from this device instead',
    tip: 'Nothing to do. Some sites block servers that fetch for many people; checking from your device works wherever the site allows it.',
    fixes: [],
    resolved: '{feed} can be checked through Seymour\'s server again',
  },
  'feed.not-a-feed': {
    area: 'Feeds', level: 'Error', subject: 'feed', clears: 'feed-ok',
    message: 'The address for {feed} now leads to a web page, not a feed',
    tip: 'The site probably changed its design. Seymour can look for the feed on the new page.',
    fixes: [['find-address', 'Find its new address']],
    resolved: '{feed} is working again',
  },
  'feed.unreadable': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-ok', raise: { count: 3, minutes: DAY },
    message: 'Parts of {feed} couldn\'t be read: {reason}',
    tip: 'The feed has a formatting mistake. Seymour reads what it can; only the site can fix the rest.',
    fixes: [['check-now', 'Check now'], ['open-feed', 'Open the feed']],
    resolved: '{feed} reads correctly again',
  },
  'feed.slow': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-fast',
    message: '{feed} took {seconds} seconds to answer',
    tip: 'Nothing to do unless it starts timing out. Seymour gives up after the time limit in Updates settings.',
    fixes: [['updates-settings', 'Change the time limit']],
    resolved: '{feed} answers quickly again',
  },
  'feed.fallback': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-file-ok',
    message: 'The feed file for {feed} didn\'t work, so Seymour used {method} instead',
    tip: 'Nothing to do: new items still arrive.',
    fixes: [],
    resolved: 'The feed file for {feed} works again',
  },
  'feed.quiet': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-new-item',
    message: '{feed} hasn\'t posted anything since {date}',
    tip: 'It may have stopped publishing or moved somewhere else. Unsubscribe if you no longer need it.',
    fixes: [['find-address', 'Find its new address'], ['unsubscribe', 'Unsubscribe']],
    resolved: '{feed} is posting again',
  },
  'feed.duplicate': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-merged',
    message: 'You\'re subscribed to {feed} twice',
    tip: 'Two devices added it at the same moment, or under different addresses. Merging keeps every item, with its filing and tags.',
    fixes: [['merge-feeds', 'Merge them']],
    resolved: 'Merged the two copies of {feed}',
  },
  'feed.older-items-stopped': {
    area: 'Feeds', level: 'Warning', subject: 'feed', clears: 'feed-older-items-done',
    message: 'Fetching older items for {feed} stopped after {count:item}: {reason}',
    tip: 'The archive stopped answering. Seymour can carry on from where it stopped.',
    fixes: [['continue-older-items', 'Continue']],
    resolved: 'Finished fetching older items for {feed}',
  },

  /* ------------------------------------------------------------ Posts */
  'item.added-by-hand': { area: 'Posts', level: 'Normal', message: 'Saved "{item}"' },
  'items.marked': { area: 'Posts', level: 'Normal', fold: 10, adds: ['count'], message: 'Marked {count:item} as {state}' },
  'items.deleted': { area: 'Posts', level: 'Normal', fold: 10, adds: ['count'], message: 'Moved {count:item} to the Trash' },
  'items.cleaned-up': { area: 'Posts', level: 'Normal', message: 'Deleted {count:item} older than {age} for good, as set in Storage settings' },
  'items.refreshed': { area: 'Posts', level: 'Normal', message: 'Fetched {platform}\'s details again for {count:item}, as its rules ask every 30 days[; {gone:item} no longer on {platform} kept only your own marks and notes]' },
  'items.type-changed': { area: 'Posts', level: 'Normal', fold: 10, adds: ['count'], message: 'Changed {count:item} to {to}' },
  'trash.restored': { area: 'Posts', level: 'Normal', fold: 10, adds: ['count'], message: 'Restored {count:thing} from the Trash' },
  'trash.deleted': { area: 'Posts', level: 'Normal', fold: 10, adds: ['count'], message: 'Deleted {count:thing} from the Trash for good' },
  'trash.emptied': { area: 'Posts', level: 'Normal', message: 'Emptied the Trash: {count:thing} deleted for good[, freeing {size:size}]' },
  'item.full-text-failed': {
    area: 'Posts', level: 'Warning', subject: 'site', clears: 'site-full-text-ok',
    message: 'Whole articles from {site} couldn\'t be fetched, so its items show the feed\'s summary',
    tip: 'The site blocks this or needs you to sign in. Opening an item\'s original always works; if it keeps happening, turn off whole articles for that feed.',
    fixes: [['open-original', 'Open the original'], ['feed-settings', 'Feed settings']],
    resolved: 'Whole articles from {site} can be fetched again',
  },
  'episode.unplayable': {
    area: 'Posts', level: 'Warning', subject: 'item', clears: 'episode-played',
    message: '"{item}" couldn\'t play: {reason}',
    tip: 'The podcast\'s server didn\'t send the audio, or this browser can\'t play its format. Plain-http episodes already go through Seymour\'s server; the episode\'s own page may have another way to listen.',
    fixes: [['open-original', 'Open the original']],
    resolved: '"{item}" plays again',
  },
  'video.unplayable': {
    area: 'Posts', level: 'Warning', subject: 'item', clears: 'video-played',
    message: '"{item}" can\'t play inside Seymour: {reason}',
    tip: 'Some videos only play on YouTube itself: their owners turn off playing elsewhere, or they\'re removed, private or limited by age or country. It may still play there.',
    fixes: [['open-original', 'Open on YouTube']],
    resolved: '"{item}" plays again',
  },
  'item.link-dead': {
    area: 'Posts', level: 'Warning', subject: 'item', clears: 'item-link-ok',
    message: 'The link for "{item}" no longer works ({status})',
    tip: 'The page was moved or removed. The Wayback Machine may have a saved copy.',
    fixes: [['open-archived', 'Open a saved copy']],
    resolved: 'The link for "{item}" works again',
  },

  /* ------------------------------------------------------------ Organize */
  'organize.renamed': { area: 'Organize', level: 'Normal', message: 'Renamed {kind} {from} to {to}' },
  'organize.moved': { area: 'Organize', level: 'Normal', message: 'Moved {count:item} to {to}' },
  'organize.deleted': { area: 'Organize', level: 'Normal', message: 'Moved {kind} {name} to the Trash[ with {count:item}]' },
  'rule.applied': { area: 'Organize', level: 'Normal', fold: 60, adds: ['count'], message: 'Rule "{rule}" changed {count:item}' },
  'rule.broken': {
    area: 'Organize', level: 'Error', subject: 'rule', clears: 'rule-saved',
    message: 'Rule "{rule}" couldn\'t run: {reason}',
    tip: 'It names a category, tag or feed that no longer exists, or its pattern isn\'t valid.',
    fixes: [['edit-rule', 'Edit the rule']],
    resolved: 'Rule "{rule}" runs again',
  },
  'organize.duplicate-name': {
    area: 'Organize', level: 'Warning', subject: 'name', clears: 'names-merged',
    message: 'Two {kind}s are called {name}[ under {parent}]',
    tip: 'They were made on two devices at once, or one was renamed to match the other. Merging moves everything into one.',
    fixes: [['merge-names', 'Merge them'], ['rename', 'Rename one']],
    resolved: 'The two {kind}s called {name} were merged',
  },
  'organize.lost-parent': {
    area: 'Organize', level: 'Warning', subject: 'category', clears: 'category-refiled',
    message: '{name} lost its {parentKind} when that was deleted on another device',
    tip: 'Its items are kept. Choose where it belongs now.',
    fixes: [['refile-category', 'Choose where it goes']],
    resolved: '{name} has a place again',
  },

  /* ------------------------------------------------------------ Offline and storage */
  'offline.kept': { area: 'Offline and storage', level: 'Normal', fold: 10, adds: ['count', 'size'], message: 'Kept {count:item} offline ({size:size})' },
  'offline.removed': { area: 'Offline and storage', level: 'Normal', fold: 10, adds: ['count', 'size'], message: 'Removed {count:offline item}, freeing {size:size}' },
  'storage.low': {
    area: 'Offline and storage', level: 'Warning', subject: 'storage', clears: 'storage-ok',
    message: 'Seymour has {free:size} of space left on this device',
    tip: 'New downloads stop below the level in Storage settings. Removing offline items you\'ve finished with frees space fastest.',
    fixes: [['open-storage', 'Open Storage']],
    resolved: 'Space on this device is back above the warning level',
  },
  'storage.not-protected': {
    area: 'Offline and storage', level: 'Warning', subject: 'storage', clears: 'storage-protected',
    message: 'This browser may clear Seymour\'s offline items when the device runs low on space',
    tip: 'Installing Seymour as an app usually lets it keep them. On iPhone, add it to the Home Screen.',
    fixes: [['install', 'Install Seymour'], ['request-protection', 'Ask again']],
    resolved: 'The browser now keeps Seymour\'s offline items',
  },
  'storage.items-cleared': {
    area: 'Offline and storage', level: 'Error', subject: 'storage', clears: 'storage-redownloaded',
    message: 'The browser removed {count:offline item} ({size:size}) to free space',
    tip: 'Your items, filing and settings are safe; only the offline copies are gone.',
    fixes: [['redownload', 'Download them again']],
    resolved: 'Downloaded the removed offline items again',
  },

  /* ------------------------------------------------------------ Downloads */
  'download.done': { area: 'Downloads', level: 'Normal', message: 'Downloaded "{item}" ({size:size}[, {format}])' },
  'download.failed': {
    area: 'Downloads', level: 'Error', subject: 'item', clears: 'download-ok',
    message: '"{item}" didn\'t finish downloading: {reason}',
    tip: 'What arrived so far is kept, and trying again carries on from there.',
    fixes: [['retry-download', 'Try again']],
    resolved: 'Finished downloading "{item}"',
  },
  'download.no-space': {
    area: 'Downloads', level: 'Error', subject: 'item', clears: 'download-ok',
    message: '"{item}" wasn\'t downloaded: it needs {needed:size} and {free:size} is free',
    tip: 'Free some space, or save it to the device\'s Downloads folder instead.',
    fixes: [['open-storage', 'Free up space'], ['save-to-device', 'Save to device']],
    resolved: 'Finished downloading "{item}"',
  },
  'download.file-changed': {
    area: 'Downloads', level: 'Warning', subject: 'item', clears: 'download-ok',
    message: '"{item}" changed on the podcast\'s server during the download, so Seymour started it again',
    tip: 'Nothing to do. Podcasts often insert different ads in each download.',
    fixes: [],
    resolved: 'Finished downloading "{item}"',
  },
  'download.convert-failed': {
    area: 'Downloads', level: 'Error', subject: 'item', clears: 'download-ok',
    message: '"{item}" couldn\'t be converted to {format}',
    tip: 'The episode as published is still available.',
    fixes: [['download-original', 'Download as published']],
    resolved: 'Finished downloading "{item}"',
  },

  /* ------------------------------------------------------------ Sync */
  'import.brought': { area: 'Sync', level: 'Normal', message: 'Brought in from {app}: {what}' },
  'import.undone': { area: 'Sync', level: 'Normal', message: 'Undid the import from {app}: {trashed:thing} moved to the Trash' },
  'files.synced': { area: 'Sync', level: 'Normal', message: 'Files through your cloud: {sent} sent, {got} brought to this device[, {removed} removed][, {left} next time]' },
  'backup.made': { area: 'Sync', level: 'Normal', message: 'Made a backup of the whole library ({size:size})' },
  'backup.restored': { area: 'Sync', level: 'Normal', message: 'Restored the library from a backup[ made on {device}]' },
  'sync.restored-everywhere': { area: 'Sync', level: 'Normal', message: 'Restored the library on every device; the others start again from it at their next sync' },
  'sync.restored-elsewhere': { area: 'Sync', level: 'Normal', message: '{device} restored the library from a backup; this device starts again from it' },
  'sync.synced': { area: 'Sync', level: 'Normal', fold: 60, adds: ['sent', 'received'], message: 'Synced with {provider}: sent {sent:change}, received {received:change}' },
  'sync.connected': { area: 'Sync', level: 'Normal', message: 'Connected to {provider}, library "{library}"' },
  'sync.disconnected': { area: 'Sync', level: 'Normal', message: 'Disconnected from {provider}[; this device\'s copy was {kept}]' },
  'sync.reloaded': { area: 'Sync', level: 'Normal', message: 'This device was away for {days:day}, so it reloaded the library and kept its {kept:change}' },
  'sync.started': { area: 'Sync', level: 'Normal', message: 'Started from a copy of the library in {provider}[ and kept the {kept:change} made on this device]' },
  'sync.device-removed': { area: 'Sync', level: 'Normal', message: 'Removed {device} from the library; it stops syncing the next time it opens' },
  'sync.removed': {
    area: 'Sync', level: 'Warning', subject: 'sync', clears: 'sync-ok',
    message: '{device} removed this device from syncing',
    tip: 'This device keeps its library as it was. To sync it again, connect it in Settings → Sync and devices.',
    fixes: [['sync-settings', 'Sync settings']],
    resolved: 'Syncing again',
  },
  'sync.passphrase-removed': { area: 'Sync', level: 'Normal', message: 'The library\'s passphrase was removed; its files are written again without encryption' },
  'sync.folder-deleted': { area: 'Sync', level: 'Normal', message: 'Deleted the library from the cloud: {files:file}' },
  'sync.cleared': { area: 'Sync', level: 'Normal', message: 'Cleared what came from other devices[; kept the {kept:change} made here and not yet synced]' },
  'sync.passphrase-changed': { area: 'Sync', level: 'Normal', message: 'Changed the library\'s passphrase; other devices keep syncing without asking' },
  'sync.signed-out': {
    area: 'Sync', level: 'Error', subject: 'sync', clears: 'sync-ok',
    message: 'Seymour can\'t reach your {provider} any more: access has expired',
    tip: 'Reconnecting takes a moment. Changes made on this device meanwhile are kept and sync afterward.',
    fixes: [['reconnect', 'Reconnect']],
    resolved: 'Syncing with {provider} again',
  },
  'sync.unreachable': {
    area: 'Sync', level: 'Warning', subject: 'sync', clears: 'sync-ok', raise: { count: 10, minutes: DAY },
    message: 'Couldn\'t sync with {provider}: {reason}[; {waiting:change} waiting on this device]',
    tip: 'Your changes are safe on this device and sync when the connection returns.',
    fixes: [['sync-now', 'Sync now']],
    resolved: 'Syncing with {provider} again',
  },
  'sync.full': {
    area: 'Sync', level: 'Error', subject: 'sync', clears: 'sync-ok',
    message: 'Your {provider} is full, so changes can\'t be saved there',
    tip: 'Free some space in it, or turn off syncing media files.',
    fixes: [['open-provider', 'Open {provider}'], ['sync-settings', 'Sync settings']],
    resolved: 'Syncing with {provider} again',
  },
  'sync.locked': {
    area: 'Sync', level: 'Error', subject: 'sync', clears: 'sync-unlocked',
    message: 'This device needs the library\'s passphrase to keep syncing',
    tip: 'Enter the passphrase used on your other devices. Without it, nobody can read the library, Seymour included.',
    fixes: [['enter-passphrase', 'Enter passphrase']],
    resolved: 'Unlocked the library',
  },
  'sync.gone': {
    area: 'Sync', level: 'Error', subject: 'sync', clears: 'sync-ok',
    message: 'The library was deleted from {provider}',
    tip: 'This device keeps its copy. Disconnect it, then connect again to start a new library.',
    fixes: [['sync-settings', 'Sync settings']],
    resolved: 'Syncing with {provider} again',
  },
  'sync.damaged-file': {
    area: 'Sync', level: 'Warning', subject: 'sync', clears: 'sync-ok',
    message: 'A sync file from {device} was damaged and skipped',
    tip: 'Nothing to do: that device writes it again.',
    fixes: [],
    resolved: 'Syncing with {provider} again',
  },
  'sync.newer-version': {
    area: 'Sync', level: 'Warning', subject: 'sync', clears: 'app-updated',
    message: '{device} uses a newer version of Seymour',
    tip: 'Update this device so both handle the library the same way.',
    fixes: [['update-app', 'Update Seymour']],
    resolved: 'This device is up to date',
  },

  /* ------------------------------------------------------------ Connections */
  'connection.shared-limit': {
    // Ended by the service answering again, or by Seymour's server no longer marking it over its limit (0.11.3).
    area: 'Connections', level: 'Warning', subject: 'connection', clears: ['connection-ok', 'connection-unpaused'],
    message: 'Seymour\'s shared {service} allowance is used up until {time}',
    tip: '{paused} wait until then. Adding your own free {service} key lifts the limit.',
    fixes: [['add-key', 'Add your own key']],
    resolved: '{service} is available again',
  },
  'connection.key-rejected': {
    area: 'Connections', level: 'Error', subject: 'connection', clears: 'connection-ok',
    message: 'Your {service} key was rejected: {reason}',
    tip: 'Check it was copied in full and is still active in your {service} account.',
    fixes: [['edit-key', 'Edit the key']],
    resolved: 'Your {service} key works again',
  },
  'connection.unavailable': {
    area: 'Connections', level: 'Warning', subject: 'connection', clears: 'connection-ok',
    message: '{service} isn\'t answering',
    tip: 'Nothing to do: Seymour tries again later.',
    fixes: [],
    resolved: '{service} is available again',
  },
  // v0.5 (0.11.2, 0.11.3): a service Seymour's server pauses for everyone, and your own key's allowance.
  'connection.paused': {
    area: 'Connections', level: 'Warning', subject: 'connection', clears: 'connection-unpaused',
    message: 'Seymour has paused {service} for now: {why}',
    tip: 'Nothing to do: it comes back by itself, with no update.[ It should be back about {time}.]',
    fixes: [['connections', 'Open Connections']],
    resolved: '{service} is back',
  },
  'connection.own-limit': {
    area: 'Connections', level: 'Warning', subject: 'connection', clears: 'connection-ok',
    message: 'Your own {service} key\'s allowance is used up until {time}',
    tip: '{paused} wait until then. Removing your key uses Seymour\'s shared allowance meanwhile.',
    fixes: [['edit-key', 'Edit the key']],
    resolved: 'Your {service} key works again',
  },
  'relay.unreachable': {
    area: 'Connections', level: 'Warning', subject: 'relay', clears: 'relay-ok',
    message: 'Seymour\'s server can\'t be reached, so feeds are checked from this device where sites allow it',
    tip: 'This is usually brief. Feeds that only work through Seymour\'s server wait until it\'s back.',
    fixes: [['check-now', 'Check now']],
    resolved: 'Seymour\'s server is reachable again',
  },
  'relay.device-limit': {
    area: 'Connections', level: 'Warning', subject: 'relay', clears: 'relay-ok',
    message: 'This device reached today\'s limit on Seymour\'s server; feeds that need it resume at {time}',
    tip: 'Checking feeds less often keeps you under the limit.',
    fixes: [['updates-settings', 'Check less often']],
    resolved: 'Seymour\'s server is reachable again',
  },

  /* ------------------------------------------------------------ Data */
  'data.imported': { area: 'Data', level: 'Normal', message: 'Imported {imported:item} from {file}' },
  'data.exported': { area: 'Data', level: 'Normal', message: 'Exported {what} to {file}' },
  'import.partial': {
    area: 'Data', level: 'Warning', subject: 'file', clears: 'import-ok',
    message: 'Imported {imported:item} from {file}; {skipped:item} couldn\'t be read',
    tip: 'The skipped items are listed in the details. The rest imported normally.',
    fixes: [['show-skipped', 'Show skipped items']],
    resolved: 'Imported {file}',
  },
  'import.failed': {
    area: 'Data', level: 'Error', subject: 'file', clears: 'import-ok',
    message: 'Couldn\'t import {file}: {reason}',
    tip: 'Make sure it\'s an OPML file or a Seymour backup, and that it isn\'t damaged.',
    fixes: [['choose-import', 'Choose another file']],
    resolved: 'Imported {file}',
  },
  'export.failed': {
    area: 'Data', level: 'Error', subject: 'export', clears: 'export-ok',
    message: 'Couldn\'t save the export: {reason}',
    tip: 'Check there\'s space on the device, then try again.',
    fixes: [['retry-export', 'Try again']],
    resolved: 'Saved the export',
  },

  /* ------------------------------------------------------------ App */
  'settings.changed': { area: 'App', level: 'Normal', fold: 10, message: 'Changed {setting} from {from} to {to}' },
  'app.updated': { area: 'App', level: 'Normal', message: 'Updated Seymour to version {version}' },
  'app.debug': { area: 'App', level: 'Debug', message: '{text}' },
  'app.error': {
    area: 'App', level: 'Error', subject: 'error', clears: 'app-reloaded',
    message: 'Something went wrong in {where}: {reason}',
    tip: 'Reloading usually fixes it. If it keeps happening, sending a report helps get it fixed.',
    fixes: [['reload', 'Reload'], ['send-report', 'Send a report']],
    resolved: 'Seymour reloaded',
  },
  'app.database-repaired': {
    area: 'App', level: 'Warning', subject: 'database', clears: 'app-reloaded',
    message: 'Seymour found damage in its database on this device and repaired it from {source}',
    tip: 'Nothing to do. If this happens often, the device\'s storage may be failing.',
    fixes: [],
    resolved: 'The database is healthy',
  },
  'app.update-failed': {
    area: 'App', level: 'Warning', subject: 'update', clears: 'app-updated',
    message: 'An update to Seymour couldn\'t be installed: {reason}',
    tip: 'Seymour keeps working on the current version and tries again later.',
    fixes: [['update-app', 'Try again']],
    resolved: 'Updated Seymour',
  },
};

// How a problem's timeline entries read: when it starts, gets worse, ends or is hidden.
export const PHASES = {
  opened: (message) => message,
  raised: (message) => `${message} (still happening, now needs attention)`,
  resolved: (_message, entry, params) => `${fill(entry.resolved, params)}${params.count > 1 ? ` (it happened ${params.count} times)` : ''}`,
  dismissed: (message) => `Hid "${message}"`,
  expired: (message) => `No longer happening: ${message}`,
};

// How numbers are written in messages and sizes (0.12.2): US English unless the page says
// otherwise (core/language.js sets the device's or the chosen formats). The worker keeps
// the default; it only stores codes and values, never words.
let numberFormat = (n, options) => new Intl.NumberFormat('en-US', options).format(n);
export function setNumberFormat(fn) { numberFormat = fn; }

const plural = (n, noun) => {
  const [one, many] = noun.includes('|') ? noun.split('|') : [noun, `${noun}s`];
  return `${numberFormat(Number(n))} ${Number(n) === 1 ? one : many}`;
};

export function formatSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n)) return String(bytes);
  if (n < 1024) return `${numberFormat(n)} bytes`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024; let u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u += 1; }
  return `${v < 10 ? numberFormat(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : numberFormat(Math.round(v))} ${units[u]}`;
}

const present = (v) => v !== undefined && v !== null && v !== 0 && v !== '';

function fill(template, params = {}) {
  const value = (name, kind) => {
    const v = params[name];
    if (v === undefined || v === null) return undefined;
    if (kind === 'size') return formatSize(v);
    return kind ? plural(v, kind) : String(v);
  };
  const withOptional = template.replace(/\[([^\]]*)\]/g, (_, inner) => {
    const names = [...inner.matchAll(/\{(\w+)(?::[^}]*)?\}/g)].map((m) => m[1]);
    return names.every((n) => present(params[n])) ? inner : '';
  });
  return withOptional.replace(/\{(\w+)(?::([^}]*))?\}/g, (m, name, kind) => value(name, kind) ?? `{${name}}`);
}

// The words for one timeline entry or problem. A problem's timeline entries carry
// params.phase: opened, raised, resolved or dismissed.
export function render(code, params = {}) {
  const entry = CATALOG[code];
  if (!entry) return `${code}${params && Object.keys(params).length ? ` ${JSON.stringify(params)}` : ''}`;
  const message = fill(entry.message, params);
  return entry.subject ? PHASES[params.phase ?? 'opened'](message, entry, params) : message;
}

// The tip and buttons for a problem, with any values filled in.
export function help(code, params = {}) {
  const entry = CATALOG[code];
  if (!entry?.tip) return null;
  return { tip: fill(entry.tip, params), fixes: entry.fixes.map(([action, label]) => ({ action, label: fill(label, params) })) };
}

// A request detail (the Debug level) in words.
export function renderRequest(r) {
  const answer = r.Status != null ? `${r.Status}${r.Failure ? ` (${r.Failure})` : ''}` : (r.Failure ?? 'no answer');
  const size = r.Bytes != null ? `, ${formatSize(r.Bytes)}` : '';
  const via = r.Via === 'Relay' ? ' through Seymour\'s server' : ' from this device';
  return `${r.Purpose}: ${r.Host}${r.Path ?? ''} answered ${answer} in ${r.Ms} ms${size}${via}${r.Note ? `; ${r.Note}` : ''}`;
}
