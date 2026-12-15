# Products

Added December 11, 2026 (the "See More" plan). A section you turn on (`OPT_IN` in
`app/sections.js`).

## What it does

- Paste a product page's link. `app/products.js` reads it as any page (`fetchPage`, direct
  or through the relay) and `productOf` in `app/product-price.js` finds the schema.org
  `Product` (JSON-LD, in `@graph`, with `Offer`, `AggregateOffer` or variants) or the
  `product:price` meta tags: title, picture, price, currency and stock.
- Amazon (amazon.*, amzn.*, a.co) is refused before anything is asked: its terms forbid
  automated reads (Adam, December 11: no Amazon). Never affiliate links or ads.
- Checked every 6 hours (four times a day) while Seymour is open, by the leader tab, from
  `app/watches.js`'s five-minute loop. A price is kept when it changes or a day has passed,
  as a `ProductPrices` row (commons' table, December 15) and in `History` (for devices on the
  older version; a product's older `History` is copied to `ProductPrices` once); `Lowest` keeps the lowest. A check that finds no price keeps the last
  price and notes `Problem` (refused, unreachable, no-price).
- Target: "Tell me when it's at or under". Told once (`TargetToldAt`), again only after the
  price went back over.

## Data

`Products` (sync kind settings); see [data-model.md](../data-model.md).

## Later

- Deal feeds (Slickdeals and store sale RSS) as a source kind shown in Products.
- A Home card for price drops; "lowest in 90 days".
