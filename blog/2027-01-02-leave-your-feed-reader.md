---
title: How to change feed readers without losing anything
description: Your list of feeds belongs to you, and it fits in one small file. Take it out, check it here, and bring it anywhere.
date: 2027-01-02
draft: false
script: check-list
related: find-a-sites-feed
---
Following 200 sites takes years. Moving them takes about ten minutes, because almost every feed reader can save the whole list as one small file. The file is called OPML, and almost any reader can open it.

## Take your list out

Choose the reader you're leaving.

<div class="readers">
<details name="reader"><summary>Feedly</summary>
<ol><li>Sign in to Feedly in a browser. The phone app can't do this.</li><li>Open <a href="https://feedly.com/i/opml" target="_blank" rel="noopener">feedly.com/i/opml</a> and download the file.</li></ol>
<p><strong>It leaves out</strong> Boards, Read Later, AI Feeds and Reddit feeds. Open Boards and Read Later and keep what you still want before you go. <a href="https://docs.feedly.com/article/52-how-can-i-export-my-sources-and-feeds-through-opml" target="_blank" rel="noopener">Feedly's own steps</a></p></details>
<details name="reader"><summary>Inoreader</summary>
<ol><li>Open <strong>Preferences</strong>, the gear at the bottom of the tab bar.</li><li>Choose <strong>Account</strong>, then <strong>Export and backup</strong>.</li><li>Choose <strong>Download OPML file</strong>.</li></ol>
<p><strong>It leaves out</strong> newsletters, web feeds and social feeds. For your tagged and saved articles, ask for the full archive on the same page. It comes by email, and you have 7 days to download it. <a href="https://www.inoreader.com/help/basic/preferences-customization/can-i-export-my-subscriptions-and-content" target="_blank" rel="noopener">Inoreader's own steps</a></p></details>
<details name="reader"><summary>Feeder</summary>
<ol><li>On the web, open <strong>Library</strong>, then the <strong>Import &amp; Export</strong> tab, and choose <strong>Export to OPML</strong>.</li><li>On a phone, open <strong>Discover</strong> and tap <strong>Export as OPML</strong> at the bottom.</li></ol>
<p><a href="https://feeder.co/help/get-started/import-and-export-feeds-with-opml/" target="_blank" rel="noopener">Feeder's own steps</a></p></details>
<details name="reader"><summary>NetNewsWire</summary>
<ol><li>On a Mac, choose <strong>File</strong>, then <strong>Export Subscriptions</strong>, then <strong>Export OPML</strong>.</li><li>On an iPhone or iPad, tap the Settings button on the Feeds screen, then <strong>Export Subscriptions</strong>.</li></ol>
<p>If you have more than one account in it, save each one. Steps for <a href="https://netnewswire.com/help/mac/6.0/en/export-opml.html" target="_blank" rel="noopener">Mac</a> and <a href="https://netnewswire.com/help/ios/6.0/en/export-opml.html" target="_blank" rel="noopener">iPhone</a></p></details>
<details name="reader"><summary>Feedbin</summary>
<ol><li>Open <strong>Settings</strong>, then <strong>Import/Export</strong>, at <a href="https://feedbin.com/settings/import_export" target="_blank" rel="noopener">feedbin.com/settings/import_export</a>.</li><li>Save your subscriptions from there.</li></ol></details>
<details name="reader"><summary>Another reader</summary>
<p>Look in its settings for the word <strong>Export</strong>, <strong>Backup</strong> or <strong>OPML</strong>. It's often next to Import. If there's no such thing, ask its support for an OPML file. It's your list.</p></details>
</div>

<section class="tool" aria-labelledby="checker-title">
<h2 id="checker-title">Check your file</h2>
<p>See what's really in it before you move: feeds listed twice, feeds that went quiet years ago, and feeds that are gone.</p>
<div id="checker" hidden>
<div class="drop" id="drop"><label class="main" for="list-file">Choose your file</label><input id="list-file" type="file" accept=".opml,.xml,text/xml,text/x-opml"><span class="here">or drop it here</span><button type="button" class="quiet" id="sample">Try it with a sample</button></div>
</div>
<div id="report" aria-live="polite"></div>
<p class="small">Your file is read on this device and isn't sent anywhere. Nothing is asked of any site until you press the button for it.</p>
<noscript><p>The checker needs JavaScript. You can move without it.</p></noscript>
</section>

## What moves, and what stays behind

| Yours | In the file? | What to do |
| --- | --- | --- |
| The sites you follow | Yes | Nothing |
| Your folders | Yes | In Seymour they become categories |
| Podcasts and YouTube channels | Yes, if you followed them by feed | Nothing |
| What you've read | No | Mark it all read on the first day, and start fresh |
| Saved and starred articles | No | Open each one you still want, and save it in the new reader |
| Newsletters sent to your reader | No | Change your address with each newsletter, or [find its feed](/blog/find-a-sites-feed) |
| Reddit | No | Reddit [turned its feeds off](https://techcrunch.com/2026/09/30/reddit-is-killing-rss-feeds-ending-public-api-access-because-of-ai-bots/) in November 2026 |

## Bring it into Seymour

Seymour is free and has no account, so there's nothing to cancel if it isn't for you.

<ol class="walk">
<li><figure><img src="/blog-files/import-1.webp" width="1124" height="356" alt="Seymour's Bring things in card, with a place to drop a file" loading="lazy"><figcaption>Open <a href="/settings/io">Your data</a> in Settings, and choose your file under <strong>Bring things in</strong>.</figcaption></figure></li>
<li><figure><img src="/blog-files/import-2.webp" width="1248" height="564" alt="Seymour lists what it found before the import: 7 articles feeds, 1 podcast, 1 video channel and 4 categories" loading="lazy"><figcaption>See where everything lands. Nothing changes until you press <strong>Bring it in</strong>.</figcaption></figure></li>
<li><figure><img src="/blog-files/import-3.webp" width="1124" height="304" alt="The finished import in the list of recent imports, with an Undo button" loading="lazy"><figcaption>Changed your mind? <strong>Undo</strong> takes the whole import back out for 30 days.</figcaption></figure></li>
</ol>

## Keep both for a week

1. **Day 1.** Bring the file in, and mark everything read in both places.
2. **Days 2 to 6.** Read in the new one. If a site seems too quiet, look at the old one. If it has posts the new one doesn't, [search for the feed again](/blog/find-a-sites-feed).
3. **Day 7.** Save anything left in the old one, then close the account.

Keep the file. It's a spare copy of years of choosing, and it works in any reader. That goes for leaving Seymour too: **Your sources (OPML)** on [the same page](/settings/io) gives you your list again.

<p class="sources">Checked January 2, 2027, against each reader's own help, linked with its steps.</p>
