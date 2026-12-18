# Weather and My places

Added December 11, 2026, as the first step of the "See More" expansion (the plan is the
Claude Doc "Seymour: See More expansion plan"). Weather is a section that starts off
(`OPT_IN` in [app/sections.js](../../app/sections.js); the synced `sections.on` setting
holds it once turned on) and is offered in Getting started's last step.

## My places

- Stored in the synced `SavedPlaces` table ([data-model.md](../data-model.md)), sync kind
  Settings: a name you choose, the label the search found, coordinates to two decimals
  (about a kilometer) and the country. `PlaceKeys` keeps its key in commons' places data
  (locality:gn…, postal:US-…), from the search, or filled in the first time Weather shows an
  older place (December 15; [commons.md](../commons.md)).
- Found by city, town or five-digit US ZIP code, or the town at "Use my location", through
  the relay's `/api/svc/places/find` (commons' places data at data.adamdemont.com first,
  OpenStreetMap Nominatim when it can't answer; cached a month). The device
  rounds its location before sending it; the browser is asked only when the button is tapped.
- The first place is the `weather.place` setting, else the first by position.
- Jobs (distance), Places (local news and events) and the daily briefing will read the
  same table.

## Weather

- Forecast: MET Norway Locationforecast through `/api/svc/weather` (the same route as an
  event's weather line), trimmed to temperature, sky, rain, wind, gusts, wind direction and
  humidity. Open-Meteo is not used: its free tier is for non-commercial use only.
- Warnings: the US National Weather Service's active alerts for the point, through
  `/api/svc/weather/alerts` (cached five minutes), asked only for places whose country is US.
- The page: warnings first (worst first, with the Weather Service's instructions), now, the
  next 24 hours, and the next nine days (high, low, rain, the worst daytime sky; the
  arithmetic is in [app/weather-math.js](../../app/weather-math.js)). Times are the place's
  own: the device's zone when the place is within two hours of it by the sun, else sun time.
- Units: `weather.units`, `us` (°F, mph, inches, the default) or `metric`.
- Plans (`/weather/plans`, December 16; [app/weather-plans.js](../../app/weather-plans.js)): the
  nine days against open tasks due in them (query `weather.tasks`). An outdoor task (its title
  matches `OUTDOOR`) due on a wet day (2.5 mm or more, or thunder or snow) at the first place gets
  Move to the next dry day (under 0.5 mm), keeping its time of day; the first day at or below
  freezing at each place (hard at 28°F) gets Add a task, due the day before; dry days with highs
  of 55°F to 85°F and no freeze are good days. Same cached forecasts, nothing new sent.

## Later

Radar (a lazy map, RainViewer or NOAA tiles), a Home card for the first place, warnings
outside the US (MeteoAlarm), and warnings as watches once the Watches engine exists.
