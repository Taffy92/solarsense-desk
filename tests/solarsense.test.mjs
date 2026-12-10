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
