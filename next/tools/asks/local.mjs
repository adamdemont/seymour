// Real questions for look-local.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
export const TRY = {};
export const before = () => {};
// A first look at each candidate site, only when asked for by name.
if ((process.env.ONLY ?? '').includes('locraw')) {
  const e = encodeURIComponent; const arc = 'returnGeometry=false&f=json'; const sparql = (q) => `https://query.wikidata.org/sparql?format=json&query=${e(q)}`;
  const L = [
    ['ncei search normals', 'https://www.ncei.noaa.gov/access/services/search/v1/data?dataset=normals-monthly-1991-2020&bbox=42.45,-76.25,41.75,-75.55&dataTypes=MLY-TMAX-NORMAL&limit=8&offset=0'],
    ['ncei normals', 'https://www.ncei.noaa.gov/access/services/data/v1?dataset=normals-monthly-1991-2020&stations=USW00004725&startDate=0000-01-01&endDate=9996-12-31&dataTypes=MLY-TMAX-NORMAL,MLY-TMIN-NORMAL,MLY-PRCP-NORMAL,MLY-SNOW-NORMAL,MLY-PRCP-AVGNDS-GE001HI,MLY-TMAX-AVGNDS-GRTH090,MLY-TMIN-AVGNDS-LSTH032&units=standard&format=json'],
    ['ncei search daily', 'https://www.ncei.noaa.gov/access/services/search/v1/data?dataset=daily-summaries&bbox=42.45,-76.25,41.75,-75.55&startDate=2026-12-10&endDate=2026-12-24&dataTypes=TMAX&limit=8&offset=0'],
    ['ncei daily', 'https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=USW00004725&startDate=2026-12-10&endDate=2026-12-25&dataTypes=TMAX,TMIN,PRCP,SNOW,SNWD,WSF5&units=standard&format=json'],
    ['epa hourly', 'https://data.epa.gov/dmapservice/getEnvirofactsUVHOURLY/ZIP/13901/JSON'], ['nhc', 'https://www.nhc.noaa.gov/CurrentStorms.json'],
    ['nifc', `https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query?where=${e("IncidentTypeCategory='WF'")}&outFields=IrwinID,IncidentName,IncidentSize,PercentContained,FireDiscoveryDateTime,POOCounty,POOState,ModifiedOnDateTime_dt&resultRecordCount=5&outSR=4326&f=json`],
    ['swpc', 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'], ['iss', 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json'],
    ['openfema', `https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?$filter=${e("fipsStateCode eq '36' and fipsCountyCode eq '007'")}&$orderby=${e('declarationDate desc')}&$top=3`],
    ['nri', `https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Counties/FeatureServer/0/query?where=${e("STCOFIPS='36007'")}&outFields=*&${arc}`],
    ['nrhp layers', 'https://mapservices.nps.gov/arcgis/rest/services/cultural_resources/nrhp_locations/MapServer?f=json'],
    ['nrhp near', `https://mapservices.nps.gov/arcgis/rest/services/cultural_resources/nrhp_locations/MapServer/0/query?geometry=-75.913,42.099&geometryType=esriGeometryPoint&inSR=4326&distance=3000&units=esriSRUnit_Meter&outFields=*&resultRecordCount=2&outSR=4326&f=json`],
    ['wiki near', 'https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=42.099%7C-75.913&ggsradius=5000&ggslimit=5&prop=extracts%7Ccoordinates%7Cinfo%7Cdescription&inprop=url&exintro=1&explaintext=1&exsentences=2&exlimit=max&format=json&formatversion=2'],
    ['wikidata named', sparql('SELECT ?x ?xLabel ?n ?nLabel ?nDescription WHERE { ?x rdfs:label "Court Street"@en; wdt:P17 wd:Q30. OPTIONAL { ?x wdt:P138 ?n. } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } LIMIT 5')],
    ['wiki title', `https://en.wikipedia.org/w/api.php?action=query&prop=extracts%7Cpageprops%7Cinfo&inprop=url&explaintext=1&redirects=1&titles=${e('Binghamton, New York')}&format=json&formatversion=2`],
    ['wikidata town', `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${e('Binghamton New York')}&language=en&format=json&limit=3`],
    ['loc papers', `https://www.loc.gov/collections/chronicling-america/?dl=page&qs=${e('Binghamton')}&ops=PHRASE&start_date=1910-01-01&end_date=1912-12-31&location_state=${e('new york')}&fo=json&c=3&at=results,pagination`],
    ['loc front', 'https://www.loc.gov/collections/chronicling-america/?dl=page&start_date=1912-12-25&end_date=1912-12-25&location_state=ohio&front_pages_only=true&fo=json&c=3&at=results,pagination'],
    ['loc photos', `https://www.loc.gov/photos/?q=${e('Binghamton New York')}&fo=json&c=3&at=results,pagination`],
    ['tnm', 'https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Historical%20Topographic%20Maps&bbox=-75.92,42.09,-75.90,42.11&max=3&outputFormat=JSON'],
    ['wzdx', `https://datahub.transportation.gov/resource/69qe-yiui.json?$limit=60`], ['cdc', 'https://wwwnc.cdc.gov/travel/rss/notices.xml'],
    ['advisories', '=/api/svc/travel/advisories'], ['bikes', '=/api/svc/bikes?lat=40.73&lon=-73.99'], ['flood', '=/api/svc/flood?lat=42.099&lon=-75.913'], ['osm search', `=/api/svc/places/search?q=${e('hardware store Binghamton')}`],
    ['nws points', 'https://api.weather.gov/points/42.1,-75.91'],
  ];
  const { default: w } = await import('../../../relay/src/index.js'); const env = { ASSETS: { fetch: async () => new Response('', { status: 404 }) } };
  for (const [n, u] of L) { const t = Date.now(); try { const r = await w.fetch(new Request(`https://seymourfeeds.com${u[0] === '=' ? u.slice(1) : `/api/fetch?url=${e(u)}`}`, { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' } }), env, { waitUntil() {} }); const x = await r.text(); const big = ['nrhp layers', 'nrhp near', 'ncei search normals', 'ncei search daily', 'loc papers', 'loc photos', 'nri', 'wzdx'].includes(n); console.log(`## ${n}: ${r.status}/${r.headers.get('x-seymour-status') ?? ''} ${Date.now() - t} ms, ${x.length}\n   ${(n === 'wzdx' ? JSON.stringify(JSON.parse(x).map((q) => [q.state, q.feedname, q.url?.url ?? q.url, q.needapikey, q.active, q.version])) : x).replace(/\s+/g, ' ').slice(0, big ? 5000 : 1300)}`); } catch (err) { console.log(`## ${n}: ${err.message}`); } }
}
