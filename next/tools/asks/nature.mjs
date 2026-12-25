// Real questions for look-nature.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
export const TRY = {};
export const before = () => {};
// A first look at each candidate site, only when asked for by name.
if ((process.env.ONLY ?? '').includes('natraw')) {
  const B = 'http://x'; void B; const P = { lat: 41.7, lon: -81.3 }; const pt = 'geometry=-81.3,41.7&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&returnGeometry=false&f=json'; const box = 'geometry=-81.8,41.3,-80.8,42.0&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&f=json';
  const L = [
    ['macrostrat', `https://macrostrat.org/api/v2/geologic_units/map?lat=${P.lat}&lng=${P.lon}`],
    ['soil wfs ext', 'https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDMWGS84Geographic.wfs?SERVICE=WFS&VERSION=1.0.0&REQUEST=GetFeature&TYPENAME=MapunitPolyExtended&BBOX=-81.3001,41.6999,-81.2999,41.7001&MAXFEATURES=3'],
    ['soil wfs plain', 'https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDMWGS84Geographic.wfs?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=MapunitPoly&BBOX=-81.3001,41.6999,-81.2999,41.7001&MAXFEATURES=2'],
    ['soil wms info', 'https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDM.wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetFeatureInfo&LAYERS=mapunitpolyextended&QUERY_LAYERS=mapunitpolyextended&SRS=EPSG:4326&BBOX=-81.301,41.699,-81.299,41.701&WIDTH=100&HEIGHT=100&X=50&Y=50&INFO_FORMAT=text/plain&FORMAT=image/png&STYLES='],
    ['wbd', `https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/identify?geometry=-81.3,41.7&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=0&mapExtent=-81.4,41.6,-81.2,41.8&imageDisplay=400,400,96&returnGeometry=false&f=json`],
    ['attains huc12', 'https://attains.epa.gov/attains-public/api/huc12summary?huc=041100030503'],
    ['nri', "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Counties/FeatureServer/0/query?where=STCOFIPS%3D%2739085%27&outFields=COUNTY,STATE,LNDS_RISKR,LNDS_EVNTS,LNDS_AFREQ,ERQK_RISKR,DRGT_RISKR,NRI_VER&returnGeometry=false&f=json"],
    ['landslide v3', `https://services.arcgis.com/v01gqwM5QqNysAAi/ArcGIS/rest/services/US_Landslide_poly_v2/FeatureServer?f=json`],
    ['landslide near', `https://services.arcgis.com/v01gqwM5QqNysAAi/ArcGIS/rest/services/US_Landslide_poly_v2/FeatureServer/12/query?${pt}&distance=5&units=esriSRUnit_StatuteMile&outFields=Date_Min,Confidence,LS_Type,Inventory`],
    ['tnm topo', 'https://tnmaccess.nationalmap.gov/api/v1/products?datasets=US%20Topo&bbox=-81.31,41.69,-81.29,41.71&max=5&outputFormat=JSON'],
    ['tnm historic', 'https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Historical%20Topographic%20Maps&bbox=-81.31,41.69,-81.29,41.71&max=5&outputFormat=JSON'],
    ['trails', `https://partnerships.nationalmap.gov/arcgis/rest/services/USGSTrails/MapServer/0/query?${box}&where=hikerpedestrian%3D%27Y%27&outFields=name,lengthmiles,networklength,trailsurface,pets,seasonopen,primarytrailmaintainer,trailtype,bicycle,packsaddle&returnGeometry=false&resultRecordCount=5`],
    ['gnis', 'https://carto.nationalmap.gov/arcgis/rest/services/geonames/MapServer?f=json'],
    ['gnis fields', 'https://carto.nationalmap.gov/arcgis/rest/services/geonames/MapServer/layers?f=json'],
    ['usgs latest', 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?monitoring_location_id=USGS-04209000&f=json&limit=20'],
    ['usgs near', 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?bbox=-81.6,41.5,-81.0,41.9&f=json&limit=20'],
    ['usgs sites', 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/monitoring-locations/items?id=USGS-04209000&f=json'],
    ['usgs daily', 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/daily/items?monitoring_location_id=USGS-04209000&parameter_code=00060&statistic_id=00003&time=P10D&f=json&limit=20'],
    ['usgs normals', 'https://api.waterdata.usgs.gov/statistics/v0/observationNormals?monitoring_location_id=USGS-04209000&parameter_code=00060&start_date=12-25&end_date=12-25&computation_type=median'],
    ['nwps', 'https://api.water.noaa.gov/nwps/v1/gauges/04209000'],
    ['coops stations', 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions&units=english'],
    ['coops hilo', 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=Seymour&begin_date=20261225&range=240&datum=MLLW&station=8447930&time_zone=gmt&units=english&interval=hilo&format=json'],
    ['coops level', 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=water_level&application=Seymour&date=latest&datum=IGLD&station=9063053&time_zone=gmt&units=english&format=json'],
    ['coops temp', 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=water_temperature&application=Seymour&date=latest&station=8447930&time_zone=gmt&units=english&format=json'],
    ['ndbc latest', 'https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt'],
    ['ndbc one', 'https://www.ndbc.noaa.gov/data/realtime2/44025.txt'],
    ['drought', 'https://usdmdataservices.unl.edu/api/CountyStatistics/GetDroughtSeverityStatisticsByAreaPercent?aoi=39085&startdate=12/1/2026&enddate=12/25/2026&statisticsType=1'],
    ['quakes', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson'],
    ['volcano', 'https://volcanoes.usgs.gov/hans-public/api/volcano/getElevatedVolcanoes'],
    ['habsos', "https://gis.ncdc.noaa.gov/arcgis/rest/services/ms/HABSOS_CellCounts/MapServer/0/query?where=STATE_ID%3D%27FL%27&outFields=DESCRIPTION,SAMPLE_DATE,CATEGORY,CELLCOUNT&orderByFields=SAMPLE_DATE%20DESC&resultRecordCount=5&returnGeometry=false&f=json"],
    ['wqp', 'https://www.waterqualitydata.us/data/Result/search?within=10&lat=41.757&long=-81.288&characteristicName=Escherichia%20coli&startDateLo=01-01-2025&mimeType=csv&dataProfile=narrowResult'],
    ['fws range', `https://mapsd.ecosphere.fws.gov/server/rest/services/Datawarehouse/Species_Range/MapServer/0/query?${pt}&outFields=managedcommonname,managedscientificname,category,esa_status,esa_listingdate,isforeign&where=1%3D1`],
    ['plants search', 'https://plantsservices.sc.egov.usda.gov/api/PlantSearch?searchText=red%20maple'], ['plants profile', 'https://plantsservices.sc.egov.usda.gov/api/PlantProfile?symbol=ALPE4'], ['plants invasive', 'https://plantsservices.sc.egov.usda.gov/api/PlantInvasiveStatus/14921'],
    ['gbif near', 'https://api.gbif.org/v1/occurrence/search?geoDistance=41.7,-81.3,25km&lastInterpreted=*,*&eventDate=2026-11-25,2026-12-25&license=CC0_1_0&license=CC_BY_4_0&kingdomKey=1&limit=2'],
    ['gbif months', 'https://api.gbif.org/v1/occurrence/search?country=US&stateProvince=Ohio&taxonKey=2482468&license=CC0_1_0&license=CC_BY_4_0&facet=month&facetLimit=12&limit=0'], ['gbif match', 'https://api.gbif.org/v1/species/match?name=Alliaria%20petiolata'], ['gbif dist', 'https://api.gbif.org/v1/species/5376075/distributions?limit=100'], ['gbif vern', 'https://api.gbif.org/v1/species/search?q=garlic%20mustard&qField=VERNACULAR&datasetKey=d7dddbf4-2cf0-4f39-9b2a-bb099caae36c&limit=3'],
    ['nndss', "https://data.cdc.gov/resource/x9gk-5huj.json?states=OHIO&$where=label%20like%20%27Lyme%25%27&$order=year%20DESC,week%20DESC&$limit=3"], ['nndss labels', "https://data.cdc.gov/resource/x9gk-5huj.json?states=OHIO&year=2026&week=45&$select=label,m3&$limit=200"],
    ['nws alerts', 'https://api.weather.gov/alerts/active/count'], ['nws surf', 'https://api.weather.gov/points/41.757,-81.288'],
  ];
  const { default: w } = await import('../../../relay/src/index.js');
  await Promise.all(L.map(async ([n, u], i) => { await new Promise((r) => { setTimeout(r, i * 150); }); const t = Date.now(); try { const r = await w.fetch(new Request(`https://seymourfeeds.com/api/fetch?url=${encodeURIComponent(u)}`, { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' } }), { ASSETS: { fetch: async () => new Response('', { status: 404 }) } }, { waitUntil() {} }); const b = await r.text(); console.log(`RAW ${n} ${r.status}/${r.headers.get('x-seymour-status') ?? ''} ${b.length} bytes ${Date.now() - t} ms ${r.headers.get('content-type')}\n    ${b.replace(/\s+/g, ' ').slice(0, 1700)}`); } catch (e) { console.log(`RAW ${n} threw ${e.message}`); } }));
}
