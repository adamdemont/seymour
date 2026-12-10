# Seymour's blog

Posts for seymourfeeds.com/blog: how to use Seymour, where to find feeds, and news.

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
4. Run `node scripts/blog.mjs`, which writes the pages and the RSS feed into
   app/public/blog/, and commit both. The checks fail if you forget.

Drafts are never written into app/public/blog/, so they don't reach the site.
