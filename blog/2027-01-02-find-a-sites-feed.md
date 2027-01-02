---
title: How to find any site's feed
description: Most sites still have a feed. They just stopped showing it. Paste an address and this page finds it for you.
date: 2027-01-02
draft: false
script: find-feed
related: leave-your-feed-reader
---
<section class="tool" aria-labelledby="finder-title">
<h2 id="finder-title">Find a feed</h2>
<form id="finder" hidden>
<label for="site">A site, a YouTube channel or an @name</label>
<div class="ask"><input id="site" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="nasa.gov"><button class="main">Find the feed</button></div>
<p class="try">Or try <button type="button" data-try="https://www.quantamagazine.org/">Quanta Magazine</button> <button type="button" data-try="https://www.budgetbytes.com/">Budget Bytes</button> <button type="button" data-try="@NASA">NASA on YouTube</button></p>
</form>
<div id="found" aria-live="polite"></div>
<p class="small">The address goes through <a href="/privacy">Seymour's relay</a>, which looks at the site for you and keeps no record of it.</p>
<noscript><p>The finder needs JavaScript. The table below works without it.</p></noscript>
</section>

A feed is a plain list of a site's newest posts, kept at its own address. A feed reader checks that list for you, so you see what's new without visiting 40 sites, and without an algorithm choosing for you.

Browsers used to show a feed button. They took it away, but the sites kept the feeds.

## Where each kind of site keeps it

Replace the part in bold with the site or person you want.

| Site | Its feed's address | Good to know |
| --- | --- | --- |
| WordPress | `**example.com**/feed` | A huge share of the web runs on it, so try this first |
| Substack | `**name**.substack.com/feed` | Free posts in full, paid posts as a preview |
| Medium | `medium.com/feed/@**name**` | For a publication, leave out the @ |
| Blogger | `**name**.blogspot.com/feeds/posts/default` | |
| Tumblr | `**name**.tumblr.com/rss` | |
| Ghost | `**example.com**/rss` | |
| YouTube | The channel's page, or its @name | The real address has a long code in it. The finder gets it for you |
| Mastodon | `**server**/@**name**.rss` | Works for any public account |
| Bluesky | `bsky.app/profile/**name**/rss` | |
| GitHub | `github.com/**owner**/**project**/releases.atom` | New versions of a program |
| Podcasts | The show's name | Seymour looks it up in the [Podcast Index](https://podcastindex.org/) |

## Look for it yourself

When you can't guess it, the page itself usually tells you. On a computer:

1. Open the site, then press **Ctrl + U**. On a Mac, press **Command + Option + U** in Chrome or Safari, or **Command + U** in Firefox.
2. Press **Ctrl + F**, or **Command + F** on a Mac, and search for `rss+xml`. If nothing comes up, search for `atom+xml`.
3. Copy the address that comes after `href=`.

<figure class="code" aria-label="What to look for in a page's source"><pre><code>&lt;title&gt;Riverside Birds&lt;/title&gt;
<mark>&lt;link rel="alternate" type="application/rss+xml"
      href="https://riverside-birds.example/feed"&gt;</mark>
&lt;link rel="icon" href="/favicon.ico"&gt;</code></pre><figcaption>The highlighted line is the one you want. Sites have agreed on writing it this way, called <a href="https://www.rssboard.org/rss-autodiscovery" target="_blank" rel="noopener">autodiscovery</a>, for many years.</figcaption></figure>

If the address starts with a slash, like `/feed`, put the site's name in front of it.

## When a site has no feed

- **Watch the page instead.** Seymour can check a page and tell you when its words change. That works well for a town's meeting list or a waiting list. Choose Follow anything, paste the page, and pick **Watch this page instead**.
- **Follow it through Google News.** Put the site's name after `site:` in `news.google.com/rss/search?q=site:**example.com**`. It brings headlines only.
- **Look for the same person somewhere open.** Many people who post on X also post on Bluesky or Mastodon.

Some big sites shut everyone out. Instagram, Facebook, X, TikTok and LinkedIn have no feeds. Reddit had them for years and [turned them off on November 13, 2026](https://techcrunch.com/2026/09/30/reddit-is-killing-rss-feeds-ending-public-api-access-because-of-ai-bots/).

## Follow it in Seymour

You don't need to find the feed first. Give Seymour the site's ordinary address and it does this whole page for you.

<ol class="walk">
<li><figure><img src="/blog-files/follow-1.webp" width="1252" height="364" alt="The Follow anything page with riverside-birds.example typed in its box" loading="lazy"><figcaption>Open <a href="/follow">Follow anything</a> and paste the site's address.</figcaption></figure></li>
<li><figure><img src="/blog-files/follow-2.webp" width="1264" height="530" alt="Seymour found the Riverside Birds feed: 3 items, the newest from 3 hours ago, with a Follow button" loading="lazy"><figcaption>Seymour shows what it found, and how fresh it is. Press <strong>Follow</strong>.</figcaption></figure></li>
</ol>

## Five good feeds to start with

<ul class="picks">
<li data-copy="https://www.quantamagazine.org/feed/"><a href="https://www.quantamagazine.org/" target="_blank" rel="noopener">Quanta Magazine</a><span>Math and science, told with patience</span></li>
<li data-copy="https://www.nasa.gov/feed/"><a href="https://www.nasa.gov/" target="_blank" rel="noopener">NASA</a><span>Launches, pictures and discoveries</span></li>
<li data-copy="https://www.budgetbytes.com/feed/"><a href="https://www.budgetbytes.com/" target="_blank" rel="noopener">Budget Bytes</a><span>Dinner, with the cost of every recipe</span></li>
<li data-copy="https://feeds.bbci.co.uk/news/world/rss.xml"><a href="https://www.bbc.com/news/world" target="_blank" rel="noopener">BBC News: World</a><span>World headlines through the day</span></li>
<li data-copy="https://feeds.npr.org/510351/podcast.xml"><a href="https://www.npr.org/podcasts/510351/short-wave" target="_blank" rel="noopener">Short Wave</a><span>NPR's short science podcast</span></li>
</ul>

Want more? Seymour has [starter sets](/follow) for news, science, cooking, sports and other interests. And if a site should work and doesn't, [tell me](/feedback).

<p class="sources">Checked January 2, 2027. Address patterns: <a href="https://zapier.com/blog/how-to-find-rss-feed-url/" target="_blank" rel="noopener">Zapier's guide</a>, <a href="https://finder.wprssaggregator.com/rss-feeds/platform" target="_blank" rel="noopener">RSS by platform</a> and the <a href="https://www.rssboard.org/news/211/every-mastodon-user-has-rss-feed" target="_blank" rel="noopener">RSS Advisory Board</a>.</p>
