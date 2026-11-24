# Round 18: categories and tags you can manage, and the panel's menus (plan)

Written November 23, 2026. Working toward the rest of 0.6.4 (a menu on every section,
category, tag and source), I found that Seymour had no way to make a category at all
(they came only from imports and starter sets), nor to rename or remove a category or a
tag, though the help said "from its menu". This builds both.

## Decided (prototype round 18, approved by me November 23)

- **Making:** New category and New tag at the end of the panel's Taxonomy tab, and New
  category… in a source's Category list (which files the source there). A name is asked
  for in a small sheet; Enter makes it.
- **The panel's menus,** on a right-click (Shift and right-click keeps the browser's) or a
  long press on a phone's More screen:
  - a section: Open, Add to it, Mark everything as read, Clear the pile, Check every
    source now (the content sections; Home, Tasks and the rest only Open);
  - a category: Open, Mark everything as read (its subcategories too), Rename…, New
    subcategory… (top level only: two levels, as the schema allows), Move to Trash (its
    subcategories with it, as the Trash already shows them);
  - a tag: Open, Mark everything as read, Rename…, Move to Trash;
  - a source: Open its page, Open its site, Check now, Mark everything as read, Unfollow.
  Each says what it did, with Undo. A category's or tag's page has the same menu behind
  More, so none of it depends on knowing to right-click.
- **Still to come for 0.6.4:** the menu on column headers (sort, hide, reset), with the
  tables' own Columns menus meanwhile.

## Steps

1. All of it, in one pull request.
