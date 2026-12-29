// Site actions for TideMark (Origin B — local observatory page).
import { App } from "./script.js";
import { COASTAL_STATIONS, findStation } from "./js/stations.js";
import {
  computeHarmonicTide,
  computeSolarAlmanac,
  evaluatePhotographyConditions,
  fetchOpenMeteoForecast,
  formatIsoDate,
} from "./js/solar-tide-engine.js";

export function registerActions(registry) {
  registry.register({
    name: "get_sky_window",
    description:
      "Compute exact NOAA golden-hour windows, sunrise/sunset, harmonic coastal tide height and mudflat exposure, plus live Open-Meteo cloud cover and wind speed for an NSW coastal station (or custom lat/lon) and ISO date.",
    effect: "read",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        stationId: { type: "string", description: "Station ID or name (e.g. fort-denison, bicentennial-mangroves, kurnell-headland, narrabeen-lagoon, royal-national-park, jervis-bay)." },
        isoDate: { type: "string", description: "Target date YYYY-MM-DD (defaults to today)." },
        lat: { type: "number", description: "Optional custom latitude." },
        lon: { type: "number", description: "Optional custom longitude." },
      },
    },
    execute: async (args = {}) => {
      const base = findStation(args.stationId);
      const station =
        typeof args.lat === "number" && typeof args.lon === "number"
          ? { ...base, name: args.stationId || "Custom Coordinates", lat: args.lat, lon: args.lon }
          : base;
      const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.isoDate || "")) ? args.isoDate : formatIsoDate();
      const solar = computeSolarAlmanac({ lat: station.lat, lon: station.lon, isoDate, tzOffsetHours: station.tzOffsetHours });
      const tide = computeHarmonicTide({ isoDate, tidePhaseOffsetMin: station.tidePhaseOffsetMin, meanRangeM: station.meanRangeM, tzOffsetHours: station.tzOffsetHours });
      const weather = await fetchOpenMeteoForecast({ lat: station.lat, lon: station.lon, isoDate });
      const evaluation = evaluatePhotographyConditions({ solar, tide, weather });
      return {
        station: { id: station.id, name: station.name, lat: station.lat, lon: station.lon, exposure: station.exposure },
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
    },
  });

  registry.register({
    name: "list_stations",
    description: "List all NSW coastal observatory stations tracked by TideMark with coordinates and exposure notes.",
    effect: "read",
    availability: "local-only",
    inputSchema: { type: "object", properties: {} },
    execute: async () => ({ stations: COASTAL_STATIONS }),
  });

  registry.register({
    name: "get_observatory_state",
    description: "Read the active TideMark station, date, version, computed almanac summary, and sealed SHA-256 certificates.",
    effect: "read",
    availability: "local-only",
    inputSchema: { type: "object", properties: {} },
    execute: async () => App.page.getState(),
  });

  registry.register({
    name: "select_station_date",
    description: "Switch the active coastal station and/or ISO date displayed on the TideMark solar and tide chart.",
    effect: "write",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        stationId: { type: "string", enum: COASTAL_STATIONS.map((s) => s.id) },
        isoDate: { type: "string", description: "Optional YYYY-MM-DD date." },
      },
      required: ["stationId"],
    },
    execute: async (args) => App.page.selectStationDate(args?.stationId, args?.isoDate),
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
