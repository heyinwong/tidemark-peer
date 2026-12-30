// Real NSW coastal & estuarine observatory stations for TideMark (Origin B).
// Coordinates are WGS84 decimal degrees; tide offsets are minutes relative to Fort Denison (Sydney Harbour).

export const COASTAL_STATIONS = [
  {
    id: "fort-denison",
    name: "Sydney Harbour",
    sublabel: "Fort Denison · 33.86° S, 151.23° E",
    region: "Sydney Basin",
    lat: -33.8554,
    lon: 151.2256,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: 0,
    meanRangeM: 1.38,
    exposure: "Sheltered harbour & sandstone headlands",
  },
  {
    id: "bicentennial-mangroves",
    name: "Homebush Mangroves",
    sublabel: "Parramatta River · 33.84° S, 151.08° E",
    region: "Sydney Wetlands",
    lat: -33.8428,
    lon: 151.0778,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: 26,
    meanRangeM: 1.44,
    exposure: "Intertidal mudflats & Badu boardwalk",
  },
  {
    id: "kurnell-headland",
    name: "Kurnell Headland",
    sublabel: "Botany Bay · 34.00° S, 151.22° E",
    region: "Southern Coast",
    lat: -34.0022,
    lon: 151.2248,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: -8,
    meanRangeM: 1.36,
    exposure: "Open ocean cliffs & rocky reef shelves",
  },
  {
    id: "manly-cove",
    name: "Manly Cove",
    sublabel: "North Head · 33.80° S, 151.28° E",
    region: "Sydney Harbour North",
    lat: -33.8007,
    lon: 151.2845,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: -4,
    meanRangeM: 1.36,
    exposure: "Protected harbour cove & rocky penguin shoreline",
  },
  {
    id: "narrabeen-lagoon",
    name: "Narrabeen Lagoon",
    sublabel: "Northern Beaches · 33.71° S, 151.29° E",
    region: "Northern Coast",
    lat: -33.7145,
    lon: 151.2912,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: 18,
    meanRangeM: 1.12,
    exposure: "Brackish estuary & reed shallows",
  },
  {
    id: "royal-national-park",
    name: "Wattamolla & Bundeena",
    sublabel: "Royal National Park · 34.14° S, 151.12° E",
    region: "Illawarra Escarpment",
    lat: -34.1375,
    lon: 151.1165,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: -12,
    meanRangeM: 1.35,
    exposure: "Coastal heath, rainforest gullies & cove",
  },
  {
    id: "hunter-wetlands",
    name: "Hunter Wetlands",
    sublabel: "Newcastle Estuary · 32.87° S, 151.72° E",
    region: "Hunter Coast",
    lat: -32.8732,
    lon: 151.7204,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: 14,
    meanRangeM: 1.34,
    exposure: "Estuarine reedbeds, tidal channels & floodplains",
  },
  {
    id: "jervis-bay",
    name: "Jervis Bay",
    sublabel: "NSW South Coast · 35.06° S, 150.74° E",
    region: "South Coast",
    lat: -35.0622,
    lon: 150.7418,
    tzOffsetHours: 11,
    tidePhaseOffsetMin: -16,
    meanRangeM: 1.32,
    exposure: "Clear coastal bay, headlands & sandbars",
  },
];

export const STATION_MAP = Object.fromEntries(COASTAL_STATIONS.map((s) => [s.id, s]));

export function findStation(queryOrId) {
  const q = String(queryOrId || "").trim().toLowerCase();
  if (!q) return COASTAL_STATIONS[0];
  if (STATION_MAP[q]) return STATION_MAP[q];
  return (
    COASTAL_STATIONS.find(
      (s) =>
        s.id.includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.sublabel.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q)
    ) || COASTAL_STATIONS[0]
  );
}
