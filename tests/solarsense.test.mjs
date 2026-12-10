import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { coarsenCoord, estimatePvPayback, scanOutboundForPii, fetchLiveSolarIrradiance } from "../js/solar-engine.js";
import { SolarStore } from "../js/solar-store.js";
import { DossierSigner } from "../js/crypto-receipt.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("session chain verifies concurrent seals and rejects gaps, reorder and mixed public keys", async () => {
  const signer = new DossierSigner();
  const [first, middle, last] = await Promise.all([
    signer.seal({ index: 1 }), signer.seal({ index: 2 }), signer.seal({ index: 3 }),
  ]);
  const chain = await DossierSigner.verifyChain([first, middle, last]);
  assert.equal(chain.valid, true);
  assert.equal(chain.startsAtGenesis, true);
  assert.equal(chain.identityVerified, false);
  assert.match(chain.publicKeyFingerprint, /^[0-9a-f]{64}$/);
  assert.equal((await DossierSigner.verifyChain([middle, last])).startsAtGenesis, false);
  assert.equal((await DossierSigner.verifyChain([first, last])).valid, false);
  assert.equal((await DossierSigner.verifyChain([last, first])).valid, false);
  const other = new DossierSigner();
  other.chainHead = last.contentHash;
  const foreign = await other.seal({ index: 4 });
  assert.match((await DossierSigner.verifyChain([first, middle, last, foreign])).reason, /public key/);
});

test("coarsenCoord rounds exact home coordinates to 0.1-degree privacy cells", () => {
  assert.equal(coarsenCoord(37.774929), 37.8);
  assert.equal(coarsenCoord(-122.419416), -122.4);
});

test("deterministic PV payback engine computes yield, capex, payback years, and budget verdict", () => {
  const sf = estimatePvPayback({
    city: "San Francisco, US",
    annualKwhM2Day: 4.55,
    systemKw: 6,
    batteryKwh: 0,
    electricityRateUsd: 0.34,
    monthlyBillUsd: 240,
    budgetCapUsd: 25000,
  });
  assert.equal(sf.ok, true);
  assert.ok(sf.annualKwhYear1 > 7000 && sf.annualKwhYear1 < 9000);
  assert.equal(sf.yearlyCashflow.length, 25);
  assert.equal(sf.withinBudget, true);
  assert.ok(sf.net25YearUsd > 15000);

  const overCap = estimatePvPayback({ city: "San Francisco, US", systemKw: 12, batteryKwh: 13.5, budgetCapUsd: 15000 });
  assert.equal(overCap.verdict, "OVER_BUDGET_CAP");
  assert.equal(overCap.withinBudget, false);
});

test("Active Egress PII Firewall blocks street addresses, emails, phones, and homeowner names", () => {
  assert.equal(scanOutboundForPii("Check grid carbon for US-West", ["Alex Rivera"]).allowed, true);
  assert.equal(scanOutboundForPii("Check solar for 742 Evergreen Street", []).allowed, false);
  assert.equal(scanOutboundForPii("Email quote to alex@example.com", []).allowed, false);
  assert.equal(scanOutboundForPii("Call 415-555-0199 for site visit", []).allowed, false);
  assert.equal(scanOutboundForPii("Battery recall for Alex Rivera", ["Alex Rivera"]).allowed, false);
});

test("SolarStore isolates sly_data vault, preserves localStorage in Demo Sandbox, and seals tamper-evident ECDSA P-256 RFPs", async () => {
  const offline = async () => { throw new Error("offline"); };
  const store = new SolarStore({ persist: false, fetchFn: offline });
  let saveCalls = 0;
  store.persist = true;
  store._save = () => { saveCalls += 1; };

  store.setPrivateVault({ homeownerName: "RealOwner", streetAddress: "99 Main Street", budgetCapUsd: 22000 });
  assert.equal(saveCalls, 1);

  const pub = JSON.stringify(store.getPublicToolState());
  assert.equal(pub.includes("RealOwner"), false);
  assert.equal(pub.includes("99 Main Street"), false);

  // Demo sandbox must NOT write to storage
  store.enterDemoSandbox();
  store.setPrivateVault({ homeownerName: "DemoName", streetAddress: "742 Evergreen Terrace" });
  await store.saveScenario({ label: "6kW SF", city: "San Francisco", systemKw: 6, batteryKwh: 0 });
  assert.equal(saveCalls, 1);

  const sealed = await store.sealRfpSpecification({ title: "Blind RFP", expectedVersion: store.version });
  assert.equal(sealed.ok, true);
  assert.equal(sealed.algorithm, "ECDSA-P256-SHA256");

  const d = store.dossiers[0];
  assert.equal((await DossierSigner.verify(d)).valid, true);
  const tampered = structuredClone(d);
  tampered.payload.title += " ";
  assert.equal((await DossierSigner.verify(tampered)).valid, false);

  // Exit demo restores real state untouched
  store.exitDemoSandbox();
  assert.equal(store.privateVault.homeownerName, "RealOwner");
  assert.equal(store.scenarios.length, 0);
  assert.equal(saveCalls, 1);
});

test("rooftop factors use the correct hemisphere and preserve the real direction", () => {
  const sf = estimatePvPayback({ lat: 37.8, orientation: "south" });
  const sydney = estimatePvPayback({ lat: -33.9, orientation: "south" });
  const northSydney = estimatePvPayback({ lat: -33.9, orientation: "north" });
  assert.equal(sf.optimalOrientation, "south");
  assert.equal(sydney.optimalOrientation, "north");
  assert.equal(sydney.orientation, "south");
  assert.equal(sydney.orientationFactor, 0.65);
  assert.equal(northSydney.orientationFactor, 1);
  assert.ok(northSydney.annualKwhYear1 > sydney.annualKwhYear1);
});

test("Open-Meteo missing days and true zero stay distinct in chart and estimate inputs", async () => {
  const forecast = async (radiation) => fetchLiveSolarIrradiance("Sydney", async url => Response.json(
    url.includes("geocoding")
      ? { results: [{ name: "Sydney", latitude: -33.87, longitude: 151.2, country_code: "AU" }] }
      : { daily: { time: ["2026-12-10", "2026-12-11", "2026-12-12"], shortwave_radiation_sum: radiation } }
  ));
  const partial = await forecast([null, 0, 7.2]);
  assert.deepEqual(partial.daily.map(d => d.kwhM2), [null, 0, 2]);
  assert.equal(partial.liveForecastStatus, "PARTIAL");
  assert.equal(partial.validForecastDays, 2);
  assert.equal(partial.totalForecastDays, 3);
  assert.equal(partial.live7DayAvgKwhM2Day, 1);
  const missing = await forecast([null, null, null]);
  assert.equal(missing.liveForecastStatus, "UNAVAILABLE");
  assert.equal(missing.live7DayAvgKwhM2Day, null);
  assert.equal(estimatePvPayback({ live7DayAvgKwhM2Day: missing.live7DayAvgKwhM2Day }).dailyLiveKwh, null);
  assert.equal(estimatePvPayback({ live7DayAvgKwhM2Day: 0 }).dailyLiveKwh, 0);
});

test("first-hop geocoding blocks private input and signed RFPs use an explicit anonymous schema", async () => {
  let calls = 0;
  const store = new SolarStore({ persist: false, fetchFn: async () => { calls++; throw new Error("offline"); } });
  store.setPrivateVault({ homeownerName: "Example Homeowner", streetAddress: "128 Sample Avenue" });
  for (const address of ["128 Sample Avenue", "Sample Town Apt #42", "Sample Town 90123", "Example Homeowner"]) {
    assert.equal((await store.lookupCitySolar(address)).ok, false);
  }
  assert.equal(calls, 0);
  await store.saveScenario({ label: "Locally customized label", city: "Sydney", orientation: "north" });
  assert.equal(calls, 1);
  assert.equal(store.checkSealRfp({ title: "Example Homeowner", expectedVersion: store.version }).ok, false);
  const check = store.checkSealRfp({ title: "Installer Region", expectedVersion: store.version });
  assert.equal(check.ok, true);
  assert.match(check.summary, /6 kW Solar/);
  await store.sealRfpSpecification({ title: "Installer Region", expectedVersion: store.version });
  const payload = store.dossiers[0].payload;
  assert.equal(payload.privacyProfile, "COARSE_CELL_V2");
  assert.deepEqual(payload.scenarios, check.scenarios);
  const encoded = JSON.stringify(payload);
  for (const value of ["Locally customized label", "Installer Region", "Example Homeowner", "Sydney"]) assert.equal(encoded.includes(value), false);
});

test("site-actions exposes 6 actions and bridge exposes 4 public reads with literal callerOrigins *", () => {
  const siteDefs = [];
  registerSiteActions({ register: (d) => siteDefs.push(d) });
  assert.equal(siteDefs.length, 6);
  assert.equal(siteDefs.find((d) => d.name === "seal_rfp_specification")?.effect, "irreversible");

  const bridgeDefs = [];
  registerBridgeActions({ register: (d) => bridgeDefs.push(d) });
  assert.equal(bridgeDefs.length, 4);
  for (const def of bridgeDefs) {
    assert.equal(def.effect, "read");
    assert.equal(def.availability, "bridge");
    assert.deepEqual(def.callerOrigins, ["*"]);
  }
});

test("offline city fallback and compiled MVP 0.3 artifacts exist", async () => {
  const res = await fetchLiveSolarIrradiance("Phoenix", async () => { throw new Error("offline"); });
  assert.equal(res.ok, true);
  assert.equal(res.coarseLat, 33.4);
  assert.ok(fs.existsSync(path.join(ROOT, "solarsense_desk.network.json")));
  assert.ok(fs.existsSync(path.join(ROOT, "bridge", "action-bridge.html")));
});

test("removing a scenario with empty label is refused and never wipes saved scenarios", async () => {
  const offline = async () => { throw new Error("offline"); };
  const store = new SolarStore({ persist: false, fetchFn: offline });
  await store.saveScenario({ label: "6kW Phoenix", city: "Phoenix", systemKw: 6, batteryKwh: 0 });
  assert.equal(store.scenarios.length, 1);

  const badRemove = await store.saveScenario({ label: "", action: "remove" });
  assert.equal(badRemove.ok, false);
  assert.equal(store.scenarios.length, 1, "Empty remove label must never wipe saved scenarios");
});

test("sealed SolarSense RFP uses solarsense-rfp/v1 schema and widget avoids innerHTML XSS", async () => {
  const signer = new DossierSigner();
  const sealed = await signer.seal({ rfpId: "SS-TEST", scenarios: [] });
  assert.equal(sealed.schema, "solarsense-rfp/v1");
  assert.equal(JSON.stringify(sealed).toLowerCase().includes("pantryguard"), false);

  const clamped = estimatePvPayback({ systemKw: -5, annualKwhM2Day: Number.NaN, live7DayAvgKwhM2Day: -1 });
  assert.equal(clamped.ok, true);
  assert.ok(clamped.annualKwhYear1 > 0);

  const widgetSrc = fs.readFileSync(path.join(ROOT, "solarsense-widget.js"), "utf8");
  assert.equal(widgetSrc.includes("pill.innerHTML"), false);
});
