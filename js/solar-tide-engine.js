// TideMark Global Astronomical Solar Position, Harmonic Coastal Tide & Live Open-Meteo Engine.
// Pure deterministic physics in the browser (zero backend, zero API key) for ANY coordinate on Earth.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function formatIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatMinutesClock(totalMin) {
  if (!Number.isFinite(totalMin)) return "—";
  const wrapped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const m = String(wrapped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function formatUtcOffset(hours) {
  if (!Number.isFinite(hours)) return "UTC";
  const sign = hours >= 0 ? "+" : "−";
  const abs = Math.abs(hours);
  const whole = Math.floor(abs);
  const mins = Math.round((abs - whole) * 60);
  return mins ? `UTC${sign}${whole}:${String(mins).padStart(2, "0")}` : `UTC${sign}${whole}`;
}

function dayOfYear(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  const start = Date.UTC(y, 0, 1);
  const cur = Date.UTC(y, (m || 1) - 1, d || 1);
  return Math.floor((cur - start) / 86400000) + 1;
}

/**
 * NOAA simplified solar equations (Spencer 1971 / NOAA Solar Calculator).
 * Computes exact solar elevation (deg) and azimuth (deg) for any latitude/longitude on Earth.
 */
export function solarPositionAt({ lat, lon, isoDate, localMinutes, tzOffsetHours = 11 }) {
  const n = dayOfYear(isoDate);
  const gamma = ((2 * Math.PI) / 365) * (n - 1 + (localMinutes / 60 - 12) / 24);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const timeOffset = eqTime + 4 * lon - 60 * tzOffsetHours;
  const trueSolarTime = localMinutes + timeOffset;
  const haDeg = trueSolarTime / 4 - 180;
  const ha = haDeg * DEG;
  const phi = lat * DEG;

  const sinAlt = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const altitudeDeg = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * RAD;

  const cosAz = (Math.sin(decl) - Math.sin(phi) * sinAlt) / (Math.cos(phi) * Math.cos(altitudeDeg * DEG) + 1e-9);
  let azimuthDeg = Math.acos(Math.max(-1, Math.min(1, cosAz))) * RAD;
  if (haDeg > 0) azimuthDeg = (360 - azimuthDeg) % 360;

  return {
    localMinutes,
    altitudeDeg: Number(altitudeDeg.toFixed(2)),
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
  };
}

/**
 * Computes full-day solar curve, sunrise, sunset, civil twilight, solar noon,
 * and exact photography Golden Hour windows (-4 deg to +6 deg solar elevation).
 */
export function computeSolarAlmanac({ lat, lon, isoDate, tzOffsetHours = 11 }) {
  const curve = [];
  for (let min = 0; min <= 1440; min += 15) {
    curve.push(solarPositionAt({ lat, lon, isoDate, localMinutes: min, tzOffsetHours }));
  }

  const findCrossing = (targetDeg, startMin, endMin, rising) => {
    let prev = solarPositionAt({ lat, lon, isoDate, localMinutes: startMin, tzOffsetHours }).altitudeDeg;
    for (let m = startMin + 2; m <= endMin; m += 2) {
      const cur = solarPositionAt({ lat, lon, isoDate, localMinutes: m, tzOffsetHours }).altitudeDeg;
      const crossed = rising ? prev < targetDeg && cur >= targetDeg : prev > targetDeg && cur <= targetDeg;
      if (crossed) {
        const frac = (targetDeg - prev) / (cur - prev || 1);
        return m - 2 + frac * 2;
      }
      prev = cur;
    }
    return null;
  };

  let noonPoint = curve[0];
  for (const pt of curve) {
    if (pt.altitudeDeg > noonPoint.altitudeDeg) noonPoint = pt;
  }
  const noonMin = noonPoint.localMinutes;

  const civilDawnMin = findCrossing(-6, 60, noonMin, true);
  const dawnGoldenStartMin = findCrossing(-4, 60, noonMin, true);
  const sunriseMin = findCrossing(-0.833, 60, noonMin, true);
  const dawnGoldenEndMin = findCrossing(6, 60, noonMin, true);

  const duskGoldenStartMin = findCrossing(6, noonMin, 1410, false);
  const sunsetMin = findCrossing(-0.833, noonMin, 1410, false);
  const duskGoldenEndMin = findCrossing(-4, noonMin, 1410, false);
  const civilDuskMin = findCrossing(-6, noonMin, 1410, false);

  return {
    isoDate,
    lat,
    lon,
    tzOffsetHours,
    curve,
    sunriseMin,
    sunsetMin,
    civilDawn: formatMinutesClock(civilDawnMin),
    sunrise: formatMinutesClock(sunriseMin),
    solarNoon: formatMinutesClock(noonMin),
    maxAltitudeDeg: noonPoint.altitudeDeg,
    sunset: formatMinutesClock(sunsetMin),
    civilDusk: formatMinutesClock(civilDuskMin),
    dawnGolden: {
      startMin: dawnGoldenStartMin,
      endMin: dawnGoldenEndMin,
      label: `${formatMinutesClock(dawnGoldenStartMin)} – ${formatMinutesClock(dawnGoldenEndMin)}`,
    },
    duskGolden: {
      startMin: duskGoldenStartMin,
      endMin: duskGoldenEndMin,
      label: `${formatMinutesClock(duskGoldenStartMin)} – ${formatMinutesClock(duskGoldenEndMin)}`,
    },
  };
}

/**
 * Semi-diurnal harmonic coastal tide model (principal lunar M2 = 12.4206h + solar S2 = 12.0000h + K1).
 */
export function computeHarmonicTide({ isoDate, tidePhaseOffsetMin = 0, meanRangeM = 1.38, tzOffsetHours = 11, dawnMinutes = 390 }) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  const dayStartUtcMs = Date.UTC(y, (m || 1) - 1, d || 1) - tzOffsetHours * 3600000;
  const epochMs = Date.UTC(2025, 0, 29, 12, 36, 0);

  const M2_HOURS = 12.4206012;
  const S2_HOURS = 12.0;
  const SYNODIC_DAYS = 29.53058867;

  const heightAt = (localMin) => {
    const tMs = dayStartUtcMs + (localMin - tidePhaseOffsetMin) * 60000;
    const elapsedHours = (tMs - epochMs) / 3600000;
    const m2Amp = meanRangeM * 0.44;
    const s2Amp = meanRangeM * 0.14;
    const k1Amp = meanRangeM * 0.11;
    const h =
      0.98 +
      m2Amp * Math.cos((2 * Math.PI * elapsedHours) / M2_HOURS) +
      s2Amp * Math.cos((2 * Math.PI * elapsedHours) / S2_HOURS - 0.35) +
      k1Amp * Math.cos((2 * Math.PI * elapsedHours) / 23.9345 + 0.6);
    return Number(Math.max(0.12, h).toFixed(2));
  };

  const curve = [];
  for (let min = 0; min <= 1440; min += 15) {
    curve.push({ localMinutes: min, heightM: heightAt(min) });
  }

  const extrema = [];
  for (let i = 1; i < curve.length - 1; i++) {
    const prev = curve[i - 1].heightM;
    const cur = curve[i].heightM;
    const next = curve[i + 1].heightM;
    if (cur >= prev && cur > next) {
      extrema.push({ type: "HIGH", localMinutes: curve[i].localMinutes, time: formatMinutesClock(curve[i].localMinutes), heightM: cur });
    } else if (cur <= prev && cur < next) {
      extrema.push({ type: "LOW", localMinutes: curve[i].localMinutes, time: formatMinutesClock(curve[i].localMinutes), heightM: cur });
    }
  }

  const lunarAgeDays = (((dayStartUtcMs + 43200000 - epochMs) / 86400000) % SYNODIC_DAYS + SYNODIC_DAYS) % SYNODIC_DAYS;
  const phaseFrac = lunarAgeDays / SYNODIC_DAYS;
  const moonPhase =
    phaseFrac < 0.06 || phaseFrac > 0.94
      ? "New Moon (Spring tide)"
      : phaseFrac < 0.22
        ? "Waxing Crescent"
        : phaseFrac < 0.30
          ? "First Quarter (Neap tide)"
          : phaseFrac < 0.46
            ? "Waxing Gibbous"
            : phaseFrac < 0.54
              ? "Full Moon (Spring tide)"
              : phaseFrac < 0.72
                ? "Waning Gibbous"
                : phaseFrac < 0.80
                  ? "Last Quarter (Neap tide)"
                  : "Waning Crescent";

  const refMin = Number.isFinite(dawnMinutes) ? dawnMinutes : 390;
  const morningHeight = heightAt(refMin);
  const morningLater = heightAt(refMin + 60);
  const morningState = morningLater > morningHeight ? "Flooding (rising)" : "Ebbing (falling)";
  const mudflatsExposedAtDawn = morningHeight <= 0.85;

  return {
    isoDate,
    curve,
    extrema,
    moonPhase,
    dawnHeightM: morningHeight,
    dawnState: morningState,
    mudflatsExposedAtDawn,
    note: "Harmonic astronomical estimate (M2/S2/K1); check local hydrographic notices before coastal wading.",
  };
}

/**
 * Global zero-key CORS geocoder via Open-Meteo Geocoding API (any city worldwide).
 */
export async function geocodeGlobalPlace(query) {
  const q = String(query || "").trim();
  if (!q) return null;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
  if (!res.ok) throw new Error(`Geocoder HTTP ${res.status}`);
  const data = await res.json();
  const hit = data.results?.[0];
  if (!hit) return null;
  const parts = [hit.admin1, hit.country].filter(Boolean);
  const elev = Number.isFinite(hit.elevation) ? `${Math.round(hit.elevation)} m elev.` : "";
  return {
    id: `global-${hit.id}`,
    name: hit.name,
    sublabel: `${parts.join(", ")} · ${Math.abs(hit.latitude).toFixed(2)}° ${hit.latitude >= 0 ? "N" : "S"}, ${Math.abs(hit.longitude).toFixed(2)}° ${hit.longitude >= 0 ? "E" : "W"}`,
    region: parts.join(", ") || "Global",
    lat: hit.latitude,
    lon: hit.longitude,
    tzOffsetHours: Math.round(hit.longitude / 15),
    timezoneName: hit.timezone || "auto",
    tidePhaseOffsetMin: 0,
    meanRangeM: 1.35,
    elevationM: hit.elevation ?? null,
    exposure: [parts.join(", "), elev].filter(Boolean).join(" · ") || "Global coordinate observatory",
    isCustom: true,
  };
}

/**
 * Fetches REAL live weather & hourly dawn/dusk conditions from Open-Meteo (free, zero key, CORS *, auto global timezone).
 */
export async function fetchOpenMeteoForecast({ lat, lon, isoDate, dawnHour = 6, duskHour = 19 }) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m` +
    `&hourly=temperature_2m,cloud_cover,wind_speed_10m,precipitation_probability` +
    `&timezone=auto&start_date=${isoDate}&end_date=${isoDate}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const h = data.hourly || {};
    const dIdx = Math.max(0, Math.min(23, Math.round(dawnHour)));
    const eIdx = Math.max(0, Math.min(23, Math.round(duskHour)));
    const utcOffsetHours = Number.isFinite(data.utc_offset_seconds) ? data.utc_offset_seconds / 3600 : null;
    return {
      source: "Live Open-Meteo",
      live: true,
      timezone: data.timezone || null,
      timezoneAbbr: data.timezone_abbreviation || null,
      utcOffsetHours,
      currentTempC: data.current?.temperature_2m ?? h.temperature_2m?.[dIdx] ?? null,
      currentCloudPct: data.current?.cloud_cover ?? h.cloud_cover?.[dIdx] ?? null,
      currentWindKmh: data.current?.wind_speed_10m ?? h.wind_speed_10m?.[dIdx] ?? null,
      dawn: {
        tempC: h.temperature_2m?.[dIdx] ?? null,
        cloudPct: h.cloud_cover?.[dIdx] ?? null,
        windKmh: h.wind_speed_10m?.[dIdx] ?? null,
        rainProbPct: h.precipitation_probability?.[dIdx] ?? 0,
      },
      dusk: {
        tempC: h.temperature_2m?.[eIdx] ?? null,
        cloudPct: h.cloud_cover?.[eIdx] ?? null,
        windKmh: h.wind_speed_10m?.[eIdx] ?? null,
        rainProbPct: h.precipitation_probability?.[eIdx] ?? 0,
      },
    };
  } catch {
    return {
      source: "Astronomical fallback (offline)",
      live: false,
      timezone: null,
      timezoneAbbr: null,
      utcOffsetHours: null,
      currentTempC: null,
      currentCloudPct: null,
      currentWindKmh: null,
      dawn: { tempC: null, cloudPct: null, windKmh: null, rainProbPct: null },
      dusk: { tempC: null, cloudPct: null, windKmh: null, rainProbPct: null },
    };
  }
}

export function evaluatePhotographyConditions({ solar, tide, weather }) {
  const wind = weather?.dawn?.windKmh ?? weather?.currentWindKmh;
  const cloud = weather?.dawn?.cloudPct ?? weather?.currentCloudPct;
  const rain = weather?.dawn?.rainProbPct ?? 0;

  let lightQuality = "Warm low-angle light";
  if (cloud != null) {
    if (cloud <= 25) lightQuality = "Crisp direct golden light";
    else if (cloud <= 65) lightQuality = "Soft diffused cloud light (ideal plumage detail)";
    else lightQuality = "Overcast flat light (raise ISO, shoot reflections)";
  }

  let verdict = "Favourable";
  const cautions = [];
  if (wind != null && wind >= 28) {
    verdict = "Windy — shelter advised";
    cautions.push(`Strong wind (${wind} km/h) reduces telephoto stability and songbird activity.`);
  } else if (wind != null && wind >= 18) {
    cautions.push(`Moderate breeze (${wind} km/h) — steady lens at 1/1600s+.`);
  }
  if (rain != null && rain >= 55) {
    verdict = "Rain likely";
    cautions.push(`Precipitation probability ${rain}%.`);
  }
  if (tide.mudflatsExposedAtDawn) {
    cautions.push(`Low dawn tide (${tide.dawnHeightM} m) exposes shoreline mudflats for wading birds.`);
  } else {
    cautions.push(`Higher dawn water (${tide.dawnHeightM} m, ${tide.dawnState}) pushes shorebirds to roost shelves.`);
  }

  return {
    verdict,
    lightQuality,
    bestWindow: `Dawn ${solar.dawnGolden.label} · Dusk ${solar.duskGolden.label}`,
    cautions,
  };
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildAlmanacCertificate({ station, solar, tide, weather, evaluation, note }) {
  const payload = {
    schema: "tidemark/sky-almanac/v1",
    stationId: station.id,
    stationName: station.name,
    coordinates: `${station.lat.toFixed(4)},${station.lon.toFixed(4)}`,
    date: solar.isoDate,
    dawnGolden: solar.dawnGolden.label,
    duskGolden: solar.duskGolden.label,
    moonPhase: tide.moonPhase,
    dawnTideM: tide.dawnHeightM,
    weatherSource: weather.source,
    verdict: evaluation.verdict,
    note: String(note || "").trim().slice(0, 140),
    sealedAt: new Date().toISOString(),
  };
  const sha256 = await sha256Hex(JSON.stringify(payload));
  return {
    certificateId: `TM-${sha256.slice(0, 8).toUpperCase()}`,
    ...payload,
    sha256,
  };
}
