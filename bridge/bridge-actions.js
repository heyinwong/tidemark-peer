// Read-only cross-origin bridge actions shared by TideMark (callerOrigins: ["*"]).
// Any Open Agentic Website (including Glasswing) can call these behind a visitor Consent Card.
import { COASTAL_STATIONS, findStation } from "../js/stations.js";
import {
  computeHarmonicTide,
  computeSolarAlmanac,
  evaluatePhotographyConditions,
  fetchOpenMeteoForecast,
  formatIsoDate,
} from "../js/solar-tide-engine.js";

export function registerActions(registry) {
  registry.register({
    name: "get_sky_window",
    description:
      "Compute NOAA solar golden-hour windows, harmonic coastal tides, and live Open-Meteo wind/cloud forecast for an NSW coastal station (or lat/lon) and ISO date.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      properties: {
        stationId: { type: "string" },
        isoDate: { type: "string" },
        lat: { type: "number" },
        lon: { type: "number" },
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
        station: { id: station.id, name: station.name, lat: station.lat, lon: station.lon },
        date: isoDate,
        dawnGolden: solar.dawnGolden.label,
        duskGolden: solar.duskGolden.label,
        sunrise: solar.sunrise,
        sunset: solar.sunset,
        maxAltitudeDeg: solar.maxAltitudeDeg,
        tide: {
          moonPhase: tide.moonPhase,
          dawnHeightM: tide.dawnHeightM,
          dawnState: tide.dawnState,
          mudflatsExposedAtDawn: tide.mudflatsExposedAtDawn,
          extrema: tide.extrema,
        },
        weather,
        evaluation,
      };
    },
  });

  registry.register({
    name: "list_stations",
    description: "List all NSW coastal observatory stations tracked by TideMark.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {} },
    execute: async () => ({ stations: COASTAL_STATIONS }),
  });
}
