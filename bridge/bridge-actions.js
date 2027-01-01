// Read-only cross-origin bridge actions shared globally by TideMark (callerOrigins: ["*"]).
// Any Open Agentic Website worldwide (including Glasswing) can call these behind a visitor Consent Card.
import { COASTAL_STATIONS, findStation } from "../js/stations.js";
import {
  computeHarmonicTide,
  computeSolarAlmanac,
  evaluatePhotographyConditions,
  fetchOpenMeteoForecast,
  formatIsoDate,
  geocodeGlobalPlace,
} from "../js/solar-tide-engine.js";

export function registerActions(registry) {
  registry.register({
    name: "get_sky_window",
    description:
      "Compute NOAA solar golden-hour windows, harmonic coastal tides, and live Open-Meteo wind/cloud forecast for any NSW preset station, global city (placeQuery), or lat/lon coordinates and ISO date.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      properties: {
        stationId: { type: "string" },
        placeQuery: { type: "string" },
        isoDate: { type: "string" },
        lat: { type: "number" },
        lon: { type: "number" },
      },
    },
    execute: async (args = {}) => {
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
          timezone: weather.timezone || `UTC${tz >= 0 ? "+" : ""}${tz}`,
        },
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
    description: "List all 8 preset NSW coastal observatory stations tracked by TideMark (global coordinates and city names also supported via get_sky_window).",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {} },
    execute: async () => ({ stations: COASTAL_STATIONS, supportsGlobalCoordinates: true }),
  });
}
