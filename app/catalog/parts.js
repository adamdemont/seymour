// The catalog's parts (app/words.js): each part's name and the prefix every key in it has.
// A part is app/catalog/<language>-<part>.js. Kept apart from app/words.js, which needs the
// page, so the code rules (scripts/rules.test.js) can read it in Node.

export const PARTS = /** @type {const} */ ({
  switching: 'frame.sw.',
  takeout: 'frame.out.',
  imports: 'frame.imp.',
  settings: 'frame.setting.',
  help: 'frame.help.about.',
  starters: 'frame.start.',
  pile: 'frame.pile.',
  look: 'frame.look.',
  prompts: 'frame.prompt.',
  eventform: 'frame.eventForm.',
  pdates: 'frame.pdates.',
  goals: 'frame.goals.',
  checkin: 'frame.checkin.',
  money: 'frame.money.',
  rate: 'frame.rate.',
  trip: 'frame.trip.',
  habit: 'frame.habit.',
  weather: 'frame.wx.',
  watches: 'frame.watches.',
  expire: 'frame.expire.',
  brief: 'frame.brief.',
  rows: 'frame.rows.',
  menus: 'frame.menu.',
  services: 'frame.services.',
  source: 'frame.source.',
  social: 'frame.social.',
  feedback: 'frame.fb.',
  guide: 'frame.guide.',
});
