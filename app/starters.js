// Starter sets (R17 step 1; prototype round 10, November 21): for someone who follows
// nothing yet, a few well-known sources for each of a dozen interests, so the first minute
// ends with a full Home rather than a wall of "Nothing yet". Each set is picked by hand:
// sites that publish every day or so, shows and channels that are still going, and forums
// Seymour can read (Stack Exchange, Lemmy, Hacker News; never Reddit, decision 6). Mixed
// across the publishers' points of view where an interest has them (News).
//
// Every address here is checked weekly, and on any change to this file, by
// scripts/check-starters.mjs (.github/workflows/starters.yml): it fails when one no longer
// answers with a feed, or hasn't published in four months, so a dead one is swapped before
// a new person meets it. Loaded only with the picker, so it costs the first download
// nothing.

/** @typedef {'Articles' | 'Podcasts' | 'Videos' | 'Forums' | 'Social'} Section */
/** @typedef {{ section: Section, name: string, url: string }} Starter */
/** @typedef {{ id: string, sources: Starter[] }} Interest */

const yt = (/** @type {string} */ id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
const se = (/** @type {string} */ site) => `https://${site}.stackexchange.com/feeds`;
const lemmy = (/** @type {string} */ community) => `https://lemmy.world/feeds/c/${community}.xml?sort=Active`;

/** @type {Interest[]} */
export const INTERESTS = [
  { id: 'news', sources: [
    { section: 'Articles', name: 'BBC News: World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { section: 'Articles', name: 'NPR News', url: 'https://feeds.npr.org/1001/rss.xml' },
    { section: 'Articles', name: 'The Hill', url: 'https://thehill.com/news/feed/' },
    { section: 'Articles', name: 'Axios', url: 'https://api.axios.com/feed/' },
    { section: 'Podcasts', name: 'Up First', url: 'https://feeds.npr.org/510318/podcast.xml' },
    { section: 'Podcasts', name: 'Global News Podcast', url: 'https://podcasts.files.bbci.co.uk/p02nq0gn.rss' },
  ] },
  { id: 'tech', sources: [
    { section: 'Articles', name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
    { section: 'Articles', name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
    { section: 'Articles', name: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
    { section: 'Forums', name: 'Hacker News', url: 'https://hnrss.org/frontpage' },
    { section: 'Forums', name: 'Technology on Lemmy', url: lemmy('technology') },
    { section: 'Podcasts', name: 'The Vergecast', url: 'https://feeds.megaphone.fm/vergecast' },
    { section: 'Videos', name: 'Linus Tech Tips', url: yt('UCXuqSBlHAE6Xw-yeJA0Tunw') },
  ] },
  { id: 'science', sources: [
    { section: 'Articles', name: 'Quanta Magazine', url: 'https://www.quantamagazine.org/feed/' },
    { section: 'Articles', name: 'ScienceDaily', url: 'https://www.sciencedaily.com/rss/all.xml' },
    { section: 'Articles', name: 'Science News', url: 'https://www.sciencenews.org/feed' },
    { section: 'Podcasts', name: 'Short Wave', url: 'https://feeds.npr.org/510351/podcast.xml' },
    { section: 'Podcasts', name: 'Radiolab', url: 'https://feeds.simplecast.com/EmVW7VGp' },
    { section: 'Videos', name: 'Veritasium', url: yt('UCHnyfMqiRRG1u-2MsSQLbXA') },
    { section: 'Videos', name: 'Kurzgesagt', url: yt('UCsXVk37bltHxD1rDPwtNM8Q') },
  ] },
  { id: 'space', sources: [
    { section: 'Articles', name: 'NASA', url: 'https://www.nasa.gov/feed/' },
    { section: 'Articles', name: 'Space.com', url: 'https://www.space.com/feeds.xml' },
    { section: 'Articles', name: 'Universe Today', url: 'https://www.universetoday.com/rss.xml' },
    { section: 'Forums', name: 'Space Exploration Stack Exchange', url: se('space') },
    { section: 'Videos', name: 'NASA', url: yt('UCLA_DiR1FfKNvjuUpBHmylQ') },
    { section: 'Videos', name: 'Scott Manley', url: yt('UCxzC4EngIsMrPmbm6Nxvb-A') },
  ] },
  { id: 'cooking', sources: [
    { section: 'Articles', name: 'Smitten Kitchen', url: 'https://feeds.feedburner.com/smittenkitchen' },
    { section: 'Articles', name: 'Budget Bytes', url: 'https://www.budgetbytes.com/feed/' },
    { section: 'Articles', name: 'RecipeTin Eats', url: 'https://www.recipetineats.com/feed/' },
    { section: 'Forums', name: 'Seasoned Advice', url: se('cooking') },
    { section: 'Videos', name: 'Babish Culinary Universe', url: yt('UCJHA_jMfCvEnv-3kRjTCQXw') },
    { section: 'Videos', name: 'Joshua Weissman', url: yt('UChBEbMKI1eCcejTtmI32UEw') },
  ] },
  { id: 'sports', sources: [
    { section: 'Articles', name: 'Yahoo Sports', url: 'https://sports.yahoo.com/rss/' },
    { section: 'Articles', name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml' },
    { section: 'Articles', name: 'CBS Sports', url: 'https://www.cbssports.com/rss/headlines/' },
    { section: 'Podcasts', name: 'The Bill Simmons Podcast', url: 'https://feeds.megaphone.fm/the-bill-simmons-podcast' },
  ] },
  { id: 'movies', sources: [
    { section: 'Articles', name: '/Film', url: 'https://www.slashfilm.com/feed/' },
    { section: 'Articles', name: 'IndieWire', url: 'https://www.indiewire.com/feed/' },
    { section: 'Articles', name: 'RogerEbert.com', url: 'https://www.rogerebert.com/feed' },
    { section: 'Podcasts', name: 'The Big Picture', url: 'https://feeds.megaphone.fm/the-big-picture' },
  ] },
  { id: 'gaming', sources: [
    { section: 'Articles', name: 'Polygon', url: 'https://www.polygon.com/feed/' },
    { section: 'Articles', name: 'Rock Paper Shotgun', url: 'https://www.rockpapershotgun.com/feed' },
    { section: 'Articles', name: 'Eurogamer', url: 'https://www.eurogamer.net/feed' },
    { section: 'Videos', name: 'Game Maker’s Toolkit', url: yt('UCqJ-Xo29CKyLTjn6z2XwYAw') },
    { section: 'Forums', name: 'Gaming on Lemmy', url: lemmy('gaming') },
  ] },
  { id: 'design', sources: [
    { section: 'Articles', name: 'Smashing Magazine', url: 'https://www.smashingmagazine.com/feed/' },
    { section: 'Articles', name: 'Dezeen', url: 'https://www.dezeen.com/feed/' },
    { section: 'Articles', name: 'Colossal', url: 'https://www.thisiscolossal.com/feed/' },
    { section: 'Podcasts', name: '99% Invisible', url: 'https://feeds.simplecast.com/BqbsxVfO' },
    { section: 'Forums', name: 'User Experience Stack Exchange', url: se('ux') },
  ] },
  { id: 'money', sources: [
    { section: 'Articles', name: 'Marginal Revolution', url: 'https://marginalrevolution.com/feed' },
    { section: 'Articles', name: 'The Economist: Finance and economics', url: 'https://www.economist.com/finance-and-economics/rss.xml' },
    { section: 'Podcasts', name: 'Planet Money', url: 'https://feeds.npr.org/510289/podcast.xml' },
    { section: 'Podcasts', name: 'Freakonomics Radio', url: 'https://feeds.simplecast.com/Y8lFbOT4' },
    { section: 'Forums', name: 'Personal Finance & Money Stack Exchange', url: se('money') },
  ] },
  { id: 'health', sources: [
    { section: 'Articles', name: 'NPR: Health', url: 'https://feeds.npr.org/1128/rss.xml' },
    { section: 'Articles', name: 'ScienceDaily: Health & Medicine', url: 'https://www.sciencedaily.com/rss/health_medicine.xml' },
    { section: 'Podcasts', name: 'Life Kit', url: 'https://feeds.npr.org/510338/podcast.xml' },
    { section: 'Forums', name: 'Physical Fitness Stack Exchange', url: se('fitness') },
  ] },
  { id: 'travel', sources: [
    { section: 'Articles', name: 'Atlas Obscura', url: 'https://www.atlasobscura.com/feeds/latest' },
    { section: 'Articles', name: 'The Points Guy', url: 'https://thepointsguy.com/feed' },
    { section: 'Forums', name: 'Travel Stack Exchange', url: se('travel') },
  ] },
  { id: 'diy', sources: [
    { section: 'Articles', name: 'Lifehacker', url: 'https://lifehacker.com/feed/rss' },
    { section: 'Articles', name: 'Hackaday', url: 'https://hackaday.com/blog/feed/' },
    { section: 'Forums', name: 'Home Improvement Stack Exchange', url: se('diy') },
    { section: 'Videos', name: 'This Old House', url: yt('UCUtWNBWbFL9We-cdXkiAuJA') },
  ] },
  { id: 'books', sources: [
    { section: 'Articles', name: 'Literary Hub', url: 'https://lithub.com/feed/' },
    { section: 'Articles', name: 'Book Riot', url: 'https://bookriot.com/feed/' },
    { section: 'Forums', name: 'Literature Stack Exchange', url: se('literature') },
  ] },
  { id: 'music', sources: [
    { section: 'Articles', name: 'Stereogum', url: 'https://stereogum.com/feed' },
    { section: 'Articles', name: 'NPR Music', url: 'https://feeds.npr.org/1039/rss.xml' },
    { section: 'Articles', name: 'Pitchfork', url: 'https://pitchfork.com/feed/feed-news/rss' },
    { section: 'Podcasts', name: 'Switched On Pop', url: 'https://feeds.megaphone.fm/switchedonpop' },
  ] },
  // Life areas (December 19, the in-depth design): sources for the modules people keep, checked like the rest.
  { id: 'career', sources: [
    { section: 'Articles', name: 'Ask a Manager', url: 'https://www.askamanager.org/feed' },
    { section: 'Forums', name: 'The Workplace Stack Exchange', url: se('workplace') },
  ] },
  { id: 'rights', sources: [
    { section: 'Articles', name: 'FTC: Protecting America’s consumers', url: 'https://www.ftc.gov/feeds/press-release-consumer-protection.xml' },
    { section: 'Forums', name: 'Law Stack Exchange', url: se('law') },
  ] },
  { id: 'nature', sources: [
    { section: 'Articles', name: 'NPR: Environment', url: 'https://feeds.npr.org/1025/rss.xml' },
    { section: 'Forums', name: 'Gardening & Landscaping Stack Exchange', url: se('gardening') },
    { section: 'Forums', name: 'The Great Outdoors Stack Exchange', url: se('outdoors') },
  ] },
  { id: 'family', sources: [
    { section: 'Forums', name: 'Parenting Stack Exchange', url: se('parenting') },
    { section: 'Forums', name: 'Pets Stack Exchange', url: se('pets') },
  ] },
];