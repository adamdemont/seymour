# Seymour's blog

Posts for seymourfeeds.com/blog: how to use Seymour, where to find feeds, and news.

## What every post has

A reader should be able to do something on the page, not only read about it (Adam, January 2, 2027).
`scripts/blog.test.js` checks for each of these:

- **A tool** that does the job the post is about, in a `<section class="tool">`. Its script is in
  `app/public/blog-files/`, named in the post's `script:` line. It says what leaves the device.
- **A drawing** for the top of the post and the list, in `blog/heroes/`, named like the post.
- **Pictures** of the real steps, with words that say what they show.
- **Links** to the sources, to the right screen in Seymour, and to a related post (`related:`).

## Writing a post

1. Copy a post in this folder and name it `YYYY-MM-DD-a-short-name.md`. The short name
   becomes the address: `/blog/a-short-name`.
2. Fill in the lines at the top:
   - `title:` the headline
   - `description:` one sentence, shown in the list and in search results
   - `date:` the day it goes out, as 2027-01-15
   - `draft: true` keeps it off the site. Change it to `draft: false` to publish.
3. Write the post below the second `---` line:
   - A blank line starts a new paragraph.
   - `## A heading` makes a heading.
   - Lines starting with `- ` make a list.
   - `**words**` makes bold words; `[words](https://example.com)` makes a link.
   - Lines starting with `1. ` make numbered steps, and lines starting with `| ` a table.
   - A block that starts with a tag, like `<figure>`, goes on the page as it is.
4. Run `node scripts/blog.mjs`, which writes the pages and the RSS feed into
   app/public/blog/, and commit both. The checks fail if you forget.

Drafts are never written into app/public/blog/, so they don't reach the site.
