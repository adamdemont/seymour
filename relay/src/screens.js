// The first word of every address the app has a screen for. The relay answers any other address with 404,
// so search engines and link checkers know nothing is there (January 1, 2027). The app still shows its own
// "not found" screen. relay/test/screens.test.js compares this list with app/router.js: add a new screen's word here.
export const SCREENS = new Set(`
  access alerts apps articles attractions belongings benefits beverages bills books bring budget car caregiving cat
  changed civic clients collections connect contacts contracts courses crafts creative credit dating dental devices
  digitallife documents elections estate events familytree fauna feedback feeds files fitness flights flora follow
  following forums freestuff friends fungi games garden gatherings gifts giving goals groceries habits heritage home
  homes household househunting hygiene immigration income institutions insurance inventory investments invoices jobs
  journal knowledge laws liabilities lists locals mail matters meals medical medicines memories mental microbes
  modules more movies moving music needs-attention neighborhood network notebook nutrition operations organizations
  outdoors parenting people pets photography places player podcasts politics posts preparedness products profile
  projects queue radio recalls recipes recovery regulations reproductive restaurants resume retirement saved scams
  schools search security service settings setup share sides snacks social sources sports standup systems tag tasks
  taxes television theater transit trash trips unfiled updates upkeep utilities vehicles videos vision wardrobe
  watches watchlist weather websites work
`.trim().split(/\s+/));
