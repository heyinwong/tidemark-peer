// Site actions for TideMark (Origin B — Global Coastal & Astronomical Observatory).
import { App } from "./script.js";
import { COASTAL_STATIONS, findStation } from "./js/stations.js";
import {
  computeHarmonicTide,
  computeSolarAlmanac,
  evaluatePhotographyConditions,
  fetchOpenMeteoForecast,
  formatIsoDate,
  geocodeGlobalPlace,
} from "./js/solar-tide-engine.js";

export async function computeSkyWindowForArgs(args = {}) {
  let station = findStation(args.stationId);
  if (typeof args.lat === "number" && typeof args.lon === "number") {
    station = {
      ...station,
      id: args.stationId || "custom-coords",
      name: args.placeQuery || args.stationId || "Custom Coordinates",
      lat: args.lat,
      lon: args.lon,
      tzOffsetHours: Math.round(args.lon / 15),
    };
  } else if (args.placeQuery && !COASTAL_STATIONS.some((s) => s.id === args.stationId)) {
    try {
      const geo = await geocodeGlobalPlace(args.placeQuery);
      if (geo) station = geo;
    } catch {}
  }

  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.isoDate || "")) ? args.isoDate : formatIsoDate();
  const weather = await fetchOpenMeteoForecast({ lat: station.lat, lon: station.lon, isoDate });
  const tz = Number.isFinite(weather.utcOffsetHours) ? weather.utcOffsetHours : station.tzOffsetHours;
  const solar = computeSolarAlmanac({ lat: station.lat, lon: station.lon, isoDate, tzOffsetHours: tz });
  const tide = computeHarmonicTide({
    isoDate,
    tidePhaseOffsetMin: station.tidePhaseOffsetMin,
    meanRangeM: station.meanRangeM,
    tzOffsetHours: tz,
    dawnMinutes: solar.sunriseMin || 390,
  });
  const evaluation = evaluatePhotographyConditions({ solar, tide, weather });

  return {
    station: {
      id: station.id,
      name: station.name,
      lat: station.lat,
      lon: station.lon,
      exposure: station.exposure,
      timezone: weather.timezone || `UTC${tz >= 0 ? "+" : ""}${tz}`,
    },
    date: isoDate,
    solar: {
      civilDawn: solar.civilDawn,
      sunrise: solar.sunrise,
      dawnGolden: solar.dawnGolden.label,
      solarNoon: solar.solarNoon,
      maxAltitudeDeg: solar.maxAltitudeDeg,
      duskGolden: solar.duskGolden.label,
      sunset: solar.sunset,
      civilDusk: solar.civilDusk,
    },
    tide: {
      moonPhase: tide.moonPhase,
      dawnHeightM: tide.dawnHeightM,
      dawnState: tide.dawnState,
      mudflatsExposedAtDawn: tide.mudflatsExposedAtDawn,
      extrema: tide.extrema,
      note: tide.note,
    },
    weather,
    evaluation,
  };
}

export function registerActions(registry) {
  registry.register({
    name: "get_sky_window",
    description:
      "Compute exact NOAA golden-hour windows, sunrise/sunset, harmonic coastal tide height and mudflat exposure, plus live Open-Meteo cloud cover and wind speed for any NSW preset station, global city name (placeQuery), or lat/lon coordinates and ISO date.",
    effect: "read",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        stationId: { type: "string", description: "NSW preset station ID (e.g. fort-denison, bicentennial-mangroves, kurnell-headland, manly-cove, narrabeen-lagoon, royal-national-park, hunter-wetlands, jervis-bay)." },
        placeQuery: { type: "string", description: "Optional global city or place name (e.g. Boston, Davos, London, San Francisco)." },
        isoDate: { type: "string", description: "Target date YYYY-MM-DD (defaults to today)." },
        lat: { type: "number", description: "Optional custom latitude." },
        lon: { type: "number", description: "Optional custom longitude." },
      },
    },
    execute: async (args = {}) => computeSkyWindowForArgs(args),
  });

  registry.register({
    name: "list_stations",
    description: "List all 8 preset NSW coastal observatory stations tracked by TideMark (custom global cities and lat/lon are also supported by get_sky_window).",
    effect: "read",
    availability: "local-only",
    inputSchema: { type: "object", properties: {} },
    execute: async () => ({ stations: COASTAL_STATIONS, supportsGlobalCoordinates: true }),
  });

  registry.register({
    name: "get_observatory_state",
    description: "Read the active TideMark station or global location, date, version, computed almanac summary, and sealed SHA-256 certificates.",
    effect: "read",
    availability: "local-only",
    inputSchema: { type: "object", properties: {} },
    execute: async () => App.page.getState(),
  });

  registry.register({
    name: "select_station_date",
    description: "Switch the active coastal station (or global city via placeQuery) and/or ISO date displayed on the TideMark solar and tide chart.",
    effect: "write",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        stationId: { type: "string", description: "Preset NSW station ID." },
        placeQuery: { type: "string", description: "Optional global city name (e.g. Boston, Davos)." },
        isoDate: { type: "string", description: "Optional YYYY-MM-DD date." },
      },
    },
    execute: async (args = {}) => {
      if (args.placeQuery) return App.page.selectGlobalPlace(args.placeQuery, args.isoDate);
      return App.page.selectStationDate(args?.stationId, args?.isoDate);
    },
  });

  registry.register({
    name: "seal_sky_almanac",
    description:
      "Irreversibly seal a Web Crypto SHA-256 sky & tide observation certificate. Call website_get_observatory_state in the same turn for expectedVersion. The browser asks the visitor to confirm first.",
    effect: "irreversible",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        note: { type: "string", description: "Short field observation note (1-140 chars)." },
        expectedVersion: { type: "integer", description: "Current version from website_get_observatory_state." },
      },
      required: ["note", "expectedVersion"],
    },
    execute: async (args) => App.page.sealCertificate(args),
  });
}
