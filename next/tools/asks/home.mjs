// Real questions for look-home.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
const twoPlaces = (s) => { const l = s.all('SavedPlaces'); return { a: l.find((p) => p.Name === 'Binghamton')?.ID, b: l.find((p) => p.Name === 'Haddonfield')?.ID }; };
export const TRY = {
  'car-safety': [{ year: 2017, model: 'Mazda Mazda3' }, { model: '2015 Honda Fit' }], 'car-mileage': [{ year: 2017, model: 'Mazda Mazda3' }, { model: '2019 Subaru Outback' }], 'car-vin': [{ vin: '1M8GDM9AXKP042788' }, { vin: '5UXWX7C5*BA'.replace('*', '0') + '000000' }].slice(0, 1), 'car-chargers': [{ kind: 'Charging' }, { kind: 'Gas' }],
  barcode: [{ code: '016000275287' }, { code: '3017620422003' }], 'wish-link': [{ link: 'https://www.lodgecastiron.com/products/round-cast-iron-classic-skillet' }, { link: 'https://bookshop.org/p/books/dune-frank-herbert/8616073' }], 'recall-word-products': { q: 'Graco' }, 'recall-word-food': [{ q: 'peanut butter' }, { q: 'dog food' }, { q: 'pet' }],
  'fdic-bank': [{}], 'site-age': [{ site: 'wikipedia.org' }, { site: 'seymourfeeds.com' }], 'ftc-refunds': [{}],
  'place-census': twoPlaces, 'place-rent': twoPlaces, 'place-normals': twoPlaces, 'home-water': (s) => ({ home: s.one('Homes', { Name: 'Probe home' })?.ID }), 'mover-check': { dot: '125563' }, 'near-causes': [{ cause: 'Hunger' }, { cause: 'Any cause', city: 'Haddonfield, NJ' }], 'near-shelters': {}, 'near-lost': {}, 'near-free': { kind: 'Everything' }, 'where-am-i': [],
};
export const before = (s) => {
  const o = s.save('Organizations', { Name: 'Tioga State Bank' }); const a = s.save('Accounts', { Name: 'Probe savings', AccountType: 'Savings', OrganizationID: o.ID }); void a; const c = s.save('Categories', { Name: 'Probe groceries', CategoryLevel: 'Category' }); s.save('CategoryTotals', { CategoryID: c.ID, PeriodDate: '2024', Amount: 100 });
  const b = s.save('Brands', { Name: 'Purina' }); const p = s.save('Pets', { Name: 'K-9', Species: 'Dog' }); s.save('PetFoods', { PetID: p.ID, Name: 'Dog chow', BrandID: b.ID, FoodType: 'Dry' }); const g = s.save('Brands', { Name: 'Great Value' }); s.save('Products', { Name: 'Shredded cheese', BrandID: g.ID, ProductType: 'Food', Status: 'Purchased' }); s.save('Homes', { Name: 'Probe home', PlaceKey: 'postal:US-13901', HomeUse: 'Main home' });
};
