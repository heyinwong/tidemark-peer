// TideMark observatory controller (Origin B).
import { COASTAL_STATIONS, findStation } from "./js/stations.js";
import {
  buildAlmanacCertificate,
  computeHarmonicTide,
  computeSolarAlmanac,
  evaluatePhotographyConditions,
  fetchOpenMeteoForecast,
  formatIsoDate,
  formatUtcOffset,
  geocodeGlobalPlace,
  sha256Hex,
} from "./js/solar-tide-engine.js";

function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildDualChartSvg({ solar, tide }) {
  const W = 940;
  const H = 286;
  const padL = 48;
  const padR = 46;
  const padT = 22;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xOf = (min) => padL + (min / 1440) * innerW;
  const ySun = (alt) => {
    // Map -20..+85 deg -> bottom..top
    const clamped = Math.max(-20, Math.min(85, alt));
    return padT + innerH - ((clamped + 20) / 105) * innerH;
  };
  const yTide = (m) => {
    // Map 0..2.1 m -> lower 46% band
    const clamped = Math.max(0, Math.min(2.1, m));
    const bandTop = padT + innerH * 0.50;
    const bandH = innerH * 0.48;
    return bandTop + bandH - (clamped / 2.1) * bandH;
  };

  const horizonY = ySun(0);

  // Golden hour bands
  const bandRect = (win) => {
    if (!Number.isFinite(win?.startMin) || !Number.isFinite(win?.endMin)) return "";
    const x1 = xOf(win.startMin);
    const x2 = xOf(win.endMin);
    return `<rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(4, x2 - x1).toFixed(1)}" height="${innerH}" fill="rgba(194,106,34,0.14)"/>`;
  };

  // Hour ticks (00, 03, 06, 09, 12, 15, 18, 21, 24)
  let gridLines = "";
  for (let h = 0; h <= 24; h += 3) {
    const x = xOf(h * 60).toFixed(1);
    gridLines += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + innerH}" stroke="#e2eaf0" stroke-width="1"/>`;
    gridLines += `<text x="${x}" y="${H - 11}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#768897">${String(h).padStart(2, "0")}:00</text>`;
  }

  // Degree ticks on left
  for (const deg of [0, 30, 60]) {
    const y = ySun(deg).toFixed(1);
    gridLines += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${deg === 0 ? "#b6c6d4" : "#e8eff4"}" stroke-width="1" ${deg === 0 ? 'stroke-dasharray="4 3"' : ""}/>`;
    gridLines += `<text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#768897">${deg}°</text>`;
  }

  // Tide height scale on right
  for (const m of [0.5, 1.5]) {
    const y = yTide(m).toFixed(1);
    gridLines += `<text x="${W - padR + 8}" y="${Number(y) + 3}" text-anchor="start" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#1c6b72">${m.toFixed(1)}m</text>`;
  }

  // Sun path polyline
  const sunPts = solar.curve.map((p) => `${xOf(p.localMinutes).toFixed(1)},${ySun(p.altitudeDeg).toFixed(1)}`).join(" ");
  const sunArea = `M ${xOf(0).toFixed(1)} ${horizonY.toFixed(1)} ` +
    solar.curve.map((p) => `L ${xOf(p.localMinutes).toFixed(1)} ${Math.min(horizonY, ySun(p.altitudeDeg)).toFixed(1)}`).join(" ") +
    ` L ${xOf(1440).toFixed(1)} ${horizonY.toFixed(1)} Z`;

  // Tide polyline + soft area
  const tidePts = tide.curve.map((p) => `${xOf(p.localMinutes).toFixed(1)},${yTide(p.heightM).toFixed(1)}`).join(" ");
  const tideArea = `M ${xOf(0).toFixed(1)} ${(padT + innerH).toFixed(1)} ` +
    tide.curve.map((p) => `L ${xOf(p.localMinutes).toFixed(1)} ${yTide(p.heightM).toFixed(1)}`).join(" ") +
    ` L ${xOf(1440).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  // Extrema labels on tide curve
  const extremaMarks = tide.extrema
    .map((ex) => {
      const cx = xOf(ex.localMinutes).toFixed(1);
      const cy = yTide(ex.heightM).toFixed(1);
      const dy = ex.type === "HIGH" ? -8 : 14;
      return `<circle cx="${cx}" cy="${cy}" r="3.2" fill="#1c6b72"/>
        <text x="${cx}" y="${(Number(cy) + dy).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="9.5" fill="#1c6b72">${ex.type === "HIGH" ? "H" : "L"} ${ex.heightM.toFixed(1)}m · ${ex.time}</text>`;
    })
    .join("");

  // Solar noon peak dot
  const noonPt = solar.curve.reduce((a, b) => (b.altitudeDeg > a.altitudeDeg ? b : a), solar.curve[0]);
  const noonX = xOf(noonPt.localMinutes).toFixed(1);
  const noonY = ySun(noonPt.altitudeDeg).toFixed(1);

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sunFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#c26a22" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#c26a22" stop-opacity="0.01"/>
      </linearGradient>
      <linearGradient id="tideFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1c6b72" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#1c6b72" stop-opacity="0.02"/>
      </linearGradient>
    </defs>
    ${gridLines}
    ${bandRect(solar.dawnGolden)}
    ${bandRect(solar.duskGolden)}
    <path d="${tideArea}" fill="url(#tideFill)"/>
    <polyline points="${tidePts}" fill="none" stroke="#1c6b72" stroke-width="1.8" stroke-dasharray="5 3"/>
    <path d="${sunArea}" fill="url(#sunFill)"/>
    <polyline points="${sunPts}" fill="none" stroke="#c26a22" stroke-width="2.2"/>
    <circle cx="${noonX}" cy="${noonY}" r="4.5" fill="#c26a22"/>
    <text x="${noonX}" y="${(Number(noonY) - 9).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10" fill="#0f2233">Noon ${noonPt.altitudeDeg.toFixed(0)}° (${solar.solarNoon})</text>
    ${extremaMarks}
    <text x="${padL + 6}" y="${horizonY - 5}" font-family="JetBrains Mono, ui-monospace, monospace" font-size="9.5" fill="#768897">HORIZON 0°</text>
  </svg>`;
}

class TideMarkPage {
  constructor() {
    this.version = 1;
    this.station = COASTAL_STATIONS[0];
    this.isoDate = formatIsoDate(new Date());
    this.solar = computeSolarAlmanac({ lat: this.station.lat, lon: this.station.lon, isoDate: this.isoDate, tzOffsetHours: this.station.tzOffsetHours });
    this.tide = computeHarmonicTide({ isoDate: this.isoDate, tidePhaseOffsetMin: this.station.tidePhaseOffsetMin, meanRangeM: this.station.meanRangeM, tzOffsetHours: this.station.tzOffsetHours });
    this.weather = {
      source: "Loading Open-Meteo…",
      live: false,
      currentTempC: null,
      currentCloudPct: null,
      currentWindKmh: null,
      dawn: { tempC: null, cloudPct: null, windKmh: null, rainProbPct: null },
      dusk: { tempC: null, cloudPct: null, windKmh: null, rainProbPct: null },
    };
    this.evaluation = evaluatePhotographyConditions({ solar: this.solar, tide: this.tide, weather: this.weather });
    this.certificates = [];
    this.lastDialogClosedAt = 0;
    this.bound = false;
  }

  initDom() {
    if (typeof document === "undefined" || this.bound) return;
    if (!document.querySelector("#chart-mount")) return;
    this.bound = true;

    const netEl = document.querySelector("#network-url-display");
    if (netEl && typeof window !== "undefined") {
      netEl.textContent = new URL("tidemark", window.location.href).href;
    }

    document.querySelector("#btn-open-guide")?.addEventListener("click", () => {
      const drawer = document.querySelector("#agent-drawer");
      if (drawer?.hidden) this.openDrawer(false);
      else this.closeDrawer();
    });
    document.querySelector("#btn-close-drawer")?.addEventListener("click", () => this.closeDrawer());
    document.querySelector("#drawer-backdrop")?.addEventListener("click", () => this.closeDrawer());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (document.querySelector("dialog[open]") || e.target?.closest?.("dialog")) return;
        if (Date.now() - this.lastDialogClosedAt < 400) return;
        const drawer = document.querySelector("#agent-drawer");
        if (drawer && !drawer.hidden) this.closeDrawer();
      }
    });

    document.querySelector("#btn-seal-inline")?.addEventListener("click", () => {
      const f = document.querySelector("#inline-seal-form");
      if (f) {
        f.hidden = !f.hidden;
        if (!f.hidden) document.querySelector("#inline-seal-note")?.focus();
      }
    });
    document.querySelector("#btn-cancel-seal")?.addEventListener("click", () => {
      const f = document.querySelector("#inline-seal-form");
      if (f) f.hidden = true;
    });
    document.querySelector("#inline-seal-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = document.querySelector("#inline-seal-note");
      const note = inp?.value?.trim();
      if (!note) return;
      const res = await this.sealCertificate({ note, expectedVersion: this.version });
      if (res.ok) {
        if (inp) inp.value = "";
        const f = document.querySelector("#inline-seal-form");
        if (f) f.hidden = true;
        document.querySelector("#certs-wrap")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });

    const dp = document.querySelector("#date-picker");
    if (dp) {
      dp.value = this.isoDate;
      dp.addEventListener("change", () => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dp.value)) {
          this.selectStationDate(this.station.id, dp.value);
        }
      });
    }

    document.querySelector("#btn-tomorrow")?.addEventListener("click", () => {
      const t = new Date();
      t.setDate(t.getDate() + 1);
      this.selectStationDate(this.station.id, formatIsoDate(t));
    });

    document.querySelector("#global-place-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = document.querySelector("#global-place-input");
      const btn = document.querySelector("#btn-global-locate");
      const q = inp?.value?.trim();
      if (!q) return;
      if (btn) { btn.disabled = true; btn.textContent = "…"; }
      try {
        const res = await this.selectGlobalPlace(q, this.isoDate);
        if (!res.ok && inp) {
          inp.setCustomValidity(res.reason || "Place not found");
          inp.reportValidity();
          setTimeout(() => inp.setCustomValidity(""), 2000);
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Locate"; }
      }
    });

    document.querySelector("#peer-embed-panel")?.addEventListener("toggle", (e) => {
      if (e.target.open) this.loadPeerSnippet();
    });
    document.querySelector("#btn-copy-peer")?.addEventListener("click", async () => {
      const code = document.querySelector("#peer-snippet-code")?.textContent || "";
      if (!code || typeof navigator === "undefined" || !navigator.clipboard) return;
      await navigator.clipboard.writeText(code);
      const btn = document.querySelector("#btn-copy-peer");
      if (btn) {
        btn.textContent = "Copied";
        setTimeout(() => { btn.textContent = "Copy peer config"; }, 1600);
      }
    });

    this.renderAll();
    this.refreshLiveWeather();
  }

  async loadPeerSnippet() {
    const el = document.querySelector("#peer-snippet-code");
    if (!el || el.dataset.loaded) return;
    let hash = "pending";
    try {
      const res = await fetch("./tidemark.network.json", { cache: "no-store" });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", buf);
        hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch {}
    const origin = typeof window !== "undefined" ? window.location.origin : "https://tidemark-sky.vercel.app";
    const snippet = JSON.stringify(
      {
        agent_manifest: { allowed_peers: [origin] },
        hocon_tools: [`${origin}/tidemark`],
        bridge_actions_shared: ["get_sky_window", "list_stations"],
        pinned_network_sha256: hash,
      },
      null,
      2
    );
    el.textContent = snippet;
    el.dataset.loaded = "1";
  }

  async selectGlobalPlace(placeQuery, isoDate) {
    try {
      const geo = await geocodeGlobalPlace(placeQuery);
      if (!geo) return { ok: false, reason: `Could not locate "${placeQuery}".` };
      this.station = geo;
      this.weather = { ...this.weather, timezoneAbbr: null, utcOffsetHours: null };
      if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) this.isoDate = isoDate;
      this.solar = computeSolarAlmanac({ lat: geo.lat, lon: geo.lon, isoDate: this.isoDate, tzOffsetHours: geo.tzOffsetHours });
      this.tide = computeHarmonicTide({ isoDate: this.isoDate, tidePhaseOffsetMin: 0, meanRangeM: 1.35, tzOffsetHours: geo.tzOffsetHours, dawnMinutes: this.solar.sunriseMin || 390 });
      this.version += 1;
      if (typeof document !== "undefined") {
        const dp = document.querySelector("#date-picker");
        if (dp) dp.value = this.isoDate;
        this.renderAll();
        await this.refreshLiveWeather();
      }
      return {
        ok: true,
        version: this.version,
        stationId: geo.id,
        stationName: geo.name,
        isoDate: this.isoDate,
        dawnGolden: this.solar.dawnGolden.label,
        duskGolden: this.solar.duskGolden.label,
      };
    } catch (err) {
      return { ok: false, reason: String(err?.message || err) };
    }
  }

  noteDialogClosed() {
    this.lastDialogClosedAt = Date.now();
  }

  openDrawer(openSettings = false) {
    if (typeof document === "undefined") return;
    const drawer = document.querySelector("#agent-drawer");
    const backdrop = document.querySelector("#drawer-backdrop");
    if (drawer) drawer.hidden = false;
    if (backdrop) backdrop.hidden = false;
    document.querySelector("#btn-open-guide")?.setAttribute("aria-expanded", "true");
    document.querySelector("#btn-connect-ai")?.setAttribute("aria-expanded", "true");
    if (openSettings) {
      const d = document.querySelector("#ai-settings-drawer");
      if (d) d.open = true;
      const inner = document.querySelector("#agent-app .ns-settings");
      if (inner) inner.open = true;
    }
  }

  closeDrawer() {
    if (typeof document === "undefined") return;
    const drawer = document.querySelector("#agent-drawer");
    const backdrop = document.querySelector("#drawer-backdrop");
    if (drawer) drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    document.querySelector("#btn-open-guide")?.setAttribute("aria-expanded", "false");
    document.querySelector("#btn-connect-ai")?.setAttribute("aria-expanded", "false");
  }

  selectStationDate(stationId, isoDate) {
    const st = findStation(stationId);
    this.station = st;
    this.weather = { ...this.weather, timezoneAbbr: null, utcOffsetHours: null };
    if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      this.isoDate = isoDate;
    }
    this.solar = computeSolarAlmanac({ lat: st.lat, lon: st.lon, isoDate: this.isoDate, tzOffsetHours: st.tzOffsetHours });
    this.tide = computeHarmonicTide({ isoDate: this.isoDate, tidePhaseOffsetMin: st.tidePhaseOffsetMin, meanRangeM: st.meanRangeM, tzOffsetHours: st.tzOffsetHours });
    this.evaluation = evaluatePhotographyConditions({ solar: this.solar, tide: this.tide, weather: this.weather });
    this.version += 1;

    if (typeof document !== "undefined") {
      const dp = document.querySelector("#date-picker");
      if (dp) dp.value = this.isoDate;
      this.renderAll();
      this.refreshLiveWeather();
    }
    return {
      ok: true,
      version: this.version,
      stationId: this.station.id,
      stationName: this.station.name,
      isoDate: this.isoDate,
      dawnGolden: this.solar.dawnGolden.label,
      duskGolden: this.solar.duskGolden.label,
    };
  }

  async refreshLiveWeather() {
    const targetStationId = this.station.id;
    const targetDate = this.isoDate;
    const dawnHour = Number.isFinite(this.solar.sunriseMin) ? Math.round(this.solar.sunriseMin / 60) : 6;
    const duskHour = Number.isFinite(this.solar.sunsetMin) ? Math.round(this.solar.sunsetMin / 60) : 19;
    const w = await fetchOpenMeteoForecast({ lat: this.station.lat, lon: this.station.lon, isoDate: targetDate, dawnHour, duskHour });
    if (this.station.id !== targetStationId || this.isoDate !== targetDate) return;
    this.weather = w;
    // If Open-Meteo returned exact local UTC offset (crucial for global cities!), recompute solar & tide in exact local timezone
    if (Number.isFinite(w.utcOffsetHours) && w.utcOffsetHours !== this.station.tzOffsetHours) {
      this.station = { ...this.station, tzOffsetHours: w.utcOffsetHours, timezoneAbbr: w.timezoneAbbr };
      this.solar = computeSolarAlmanac({ lat: this.station.lat, lon: this.station.lon, isoDate: targetDate, tzOffsetHours: w.utcOffsetHours });
      this.tide = computeHarmonicTide({
        isoDate: targetDate,
        tidePhaseOffsetMin: this.station.tidePhaseOffsetMin,
        meanRangeM: this.station.meanRangeM,
        tzOffsetHours: w.utcOffsetHours,
        dawnMinutes: this.solar.sunriseMin || 390,
      });
      this.evaluation = evaluatePhotographyConditions({ solar: this.solar, tide: this.tide, weather: this.weather });
      this.renderAll();
      return;
    }
    this.evaluation = evaluatePhotographyConditions({ solar: this.solar, tide: this.tide, weather: this.weather });
    this.renderLedger();
  }

  getState() {
    return {
      version: this.version,
      station: this.station,
      isoDate: this.isoDate,
      dawnGolden: this.solar.dawnGolden.label,
      duskGolden: this.solar.duskGolden.label,
      sunrise: this.solar.sunrise,
      sunset: this.solar.sunset,
      tide: {
        moonPhase: this.tide.moonPhase,
        dawnHeightM: this.tide.dawnHeightM,
        dawnState: this.tide.dawnState,
        mudflatsExposedAtDawn: this.tide.mudflatsExposedAtDawn,
      },
      weather: this.weather,
      evaluation: this.evaluation,
      certificates: this.certificates.map((c) => ({ ...c })),
    };
  }

  checkSealCertificate(args = {}) {
    const note = String(args.note || "").trim();
    if (!note || note.length > 140) return { ok: false, field: "note", reason: "Provide a field observation note (1–140 chars)." };
    if (args.expectedVersion !== this.version) {
      return { ok: false, field: "expectedVersion", reason: `Stale version: expected ${this.version}, got ${args.expectedVersion}.` };
    }
    return {
      ok: true,
      note,
      stationName: this.station.name,
      isoDate: this.isoDate,
      dawnGolden: this.solar.dawnGolden.label,
      verdict: this.evaluation.verdict,
      expectedVersion: this.version,
    };
  }

  async sealCertificate(args = {}) {
    const check = this.checkSealCertificate(args);
    if (!check.ok) return check;
    const certificate = await buildAlmanacCertificate({
      station: this.station,
      solar: this.solar,
      tide: this.tide,
      weather: this.weather,
      evaluation: this.evaluation,
      note: check.note,
    });
    this.certificates.unshift(certificate);
    this.renderCertificates();
    return { ok: true, certificate };
  }

  renderAll() {
    if (typeof document === "undefined") return;
    const set = (sel, txt) => {
      const el = document.querySelector(sel);
      if (el) el.textContent = txt;
    };

    const latHem = this.station.lat >= 0 ? "N" : "S";
    const lonHem = this.station.lon >= 0 ? "E" : "W";
    const tzLabel = this.weather?.timezoneAbbr || formatUtcOffset(this.station.tzOffsetHours);
    set("#station-coords", `${Math.abs(this.station.lat).toFixed(4)}° ${latHem} · ${Math.abs(this.station.lon).toFixed(4)}° ${lonHem} · ${tzLabel}`);
    set("#station-title", this.station.name);
    set("#station-exposure", this.station.exposure);
    set("#state-ver", `v${this.version}`);

    const strip = document.querySelector("#station-strip");
    if (strip) {
      strip.replaceChildren();
      for (const s of COASTAL_STATIONS) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `station-tab${s.id === this.station.id ? " active" : ""}`;
        b.textContent = s.name;
        b.addEventListener("click", () => this.selectStationDate(s.id, this.isoDate));
        strip.append(b);
      }
    }

    const mount = document.querySelector("#chart-mount");
    if (mount) mount.innerHTML = buildDualChartSvg({ solar: this.solar, tide: this.tide });

    this.renderLedger();
    this.renderCertificates();
  }

  renderLedger() {
    if (typeof document === "undefined") return;
    const set = (sel, txt) => {
      const el = document.querySelector(sel);
      if (el) el.textContent = txt;
    };

    const latHem = this.station.lat >= 0 ? "N" : "S";
    const lonHem = this.station.lon >= 0 ? "E" : "W";
    const tzLabel = this.weather?.timezoneAbbr || formatUtcOffset(this.station.tzOffsetHours);
    set("#station-coords", `${Math.abs(this.station.lat).toFixed(4)}° ${latHem} · ${Math.abs(this.station.lon).toFixed(4)}° ${lonHem} · ${tzLabel}`);

    set("#val-dawn-gold", this.solar.dawnGolden.label);
    set("#sub-sunrise", `Sunrise ${this.solar.sunrise} · Dawn ${this.solar.civilDawn}`);
    set("#val-dusk-gold", this.solar.duskGolden.label);
    set("#sub-sunset", `Sunset ${this.solar.sunset} · Dusk ${this.solar.civilDusk}`);
    set("#val-tide", `${this.tide.dawnHeightM.toFixed(2)} m · ${this.tide.mudflatsExposedAtDawn ? "Low flats" : "Mid-high"}`);
    set("#sub-moon", `${this.tide.dawnState} · ${this.tide.moonPhase}`);

    const badge = document.querySelector("#weather-badge");
    if (badge) badge.textContent = this.weather.source;

    if (this.weather.live && this.weather.dawn.windKmh != null) {
      set("#val-sky", `${this.weather.dawn.cloudPct}% cloud · ${Math.round(this.weather.dawn.windKmh)} km/h`);
      set("#sub-verdict", `${this.evaluation.verdict} · ${this.weather.dawn.tempC}°C at dawn`);
    } else {
      set("#val-sky", this.evaluation.verdict);
      set("#sub-verdict", this.evaluation.lightQuality);
    }

    set("#field-note-line", this.evaluation.cautions.join(" "));
  }

  renderCertificates() {
    if (typeof document === "undefined") return;
    const wrap = document.querySelector("#certs-wrap");
    const list = document.querySelector("#certs-list");
    if (!list) return;
    list.replaceChildren();
    if (wrap) wrap.hidden = this.certificates.length === 0;
    for (const c of this.certificates) {
      const div = document.createElement("div");
      div.className = "cert-item";
      div.innerHTML = `<strong>${escapeHtml(c.certificateId)}</strong> · ${escapeHtml(c.stationName)} (${escapeHtml(c.date)}) · ${escapeHtml(c.note)}<div class="cert-hash">${escapeHtml(c.sha256)}</div>`;
      list.append(div);
    }
  }
}

export class App {
  static page = new TideMarkPage();
}

if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.initDom());
  } else {
    App.page.initDom();
  }
}
