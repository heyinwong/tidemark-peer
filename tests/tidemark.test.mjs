import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { COASTAL_STATIONS } from "../js/stations.js";
import { computeHarmonicTide, computeSolarAlmanac, evaluatePhotographyConditions } from "../js/solar-tide-engine.js";
import { App } from "../script.js";
import { ActionRegistry } from "../runtime/actions.js";
import { registerActions as regSite } from "../site-actions.js";
import { registerActions as regBridge } from "../bridge/bridge-actions.js";
import { AssistantMount } from "../site.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("NOAA solar math and harmonic tide model produce realistic Sydney summer golden hours and extrema", () => {
  const sydney = COASTAL_STATIONS[0];
  const solar = computeSolarAlmanac({ lat: sydney.lat, lon: sydney.lon, isoDate: "2026-12-29", tzOffsetHours: 11 });
  assert.match(solar.sunrise, /^05:\d\d$/);
  assert.match(solar.sunset, /^20:\d\d$/);
  assert.ok(solar.maxAltitudeDeg > 75 && solar.maxAltitudeDeg < 85);

  const tide = computeHarmonicTide({ isoDate: "2026-12-29", tidePhaseOffsetMin: 0, meanRangeM: 1.38, tzOffsetHours: 11 });
  assert.ok(tide.extrema.length >= 3);
  assert.ok(tide.dawnHeightM > 0.1 && tide.dawnHeightM < 2.2);

  const ev = evaluatePhotographyConditions({
    solar,
    tide,
    weather: { source: "test", live: true, dawn: { cloudPct: 30, windKmh: 12, rainProbPct: 5, tempC: 21 } },
  });
  assert.equal(ev.verdict, "Favourable");
});

test("manifest, site actions, read-only bridge, and SHA-256 certificate confirmation align", async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "agent-manifest.json"), "utf8"));
  const realReg = new ActionRegistry();
  const scope = { origin: "https://tidemark-sky.vercel.app", base: "https://tidemark-sky.vercel.app", network: "tidemark" };
  regSite({ register: (d) => realReg.register(scope, d) });
  const siteReg = [...realReg.entries.values()];
  assert.deepEqual(siteReg.map((d) => d.name).sort(), [...manifest.actions.agentTools].sort());

  const bridgeReal = new ActionRegistry();
  regBridge({ register: (d) => bridgeReal.register(scope, d) });
  const bridgeReg = [...bridgeReal.entries.values()];
  assert.equal(bridgeReg.length, 2);
  for (const d of bridgeReg) {
    assert.equal(typeof d.execute, "function");
    assert.equal(d.effect, "read");
    assert.equal(d.availability, "bridge");
    assert.deepEqual(d.callerOrigins, ["*"]);
  }

  const st = App.page.getState();
  const dlg = AssistantMount.dialogContent({
    action: "seal_sky_almanac",
    origin: "https://tidemark-sky.vercel.app",
    effect: "irreversible",
    arguments: { note: "Clear dawn reflection at Fort Denison", expectedVersion: st.version },
  });
  assert.equal(dlg.refusal, undefined);

  const res = await App.page.sealCertificate({ note: "Clear dawn reflection at Fort Denison", expectedVersion: st.version });
  assert.equal(res.ok, true);
  assert.match(res.certificate.sha256, /^[0-9a-f]{64}$/);
});
