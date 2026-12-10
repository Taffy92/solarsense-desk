/**
 * Shared SolarSense Desk State Store.
 * - Browser-local deny-by-default `sly_data` homeowner vault (exact street address,
 *   monthly bill, utility rate, private budget cap — personal address & budget cap
 *   are NEVER leaked to cross-origin peers).
 * - Ephemeral in-memory Demo Sandbox (`enterDemoSandbox` / `exitDemoSandbox`) so
 *   1-Click Judge Demo NEVER overwrites visitor localStorage.
 * - Optimistic `version` counter + Web Crypto ECDSA P-256 + SHA-256 RFP Dossier sealer.
 */
import { fetchLiveSolarIrradiance, estimatePvPayback, PARTNER_SITES, SAMPLE_CITIES, ROOF_ORIENTATIONS, coarsenCoord, scanOutboundForPii } from "./solar-engine.js";
import { DossierSigner } from "./crypto-receipt.js";

const STORAGE_KEY = "solarsense_desk_state_v1";
const RFP_TITLE = "Home Solar Blind-Bid RFP";
const finite = value => Number.isFinite(value) ? value : null;

function anonymousScenario({ location, estimate }) {
  const lat = finite(location?.coarseLat);
  const lon = finite(location?.coarseLon);
  const privacyCell = lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
    ? `${coarsenCoord(lat).toFixed(1)}°, ${coarsenCoord(lon).toFixed(1)}°` : null;
  const systemKw = finite(estimate?.systemKw);
  const batteryKwh = finite(estimate?.batteryKwh);
  return {
    label: `${systemKw ?? "Unspecified"} kW Solar${batteryKwh ? ` + ${batteryKwh} kWh Battery` : ""}`,
    privacyCell,
    systemKw,
    batteryKwh,
    orientation: Object.hasOwn(ROOF_ORIENTATIONS, estimate?.orientation) ? ROOF_ORIENTATIONS[estimate.orientation].label : null,
    annualKwhYear1: finite(estimate?.annualKwhYear1),
    estimatedCapexUsd: finite(estimate?.totalCapexUsd),
    paybackYears: estimate?.paybackYears === ">25" ? ">25" : finite(estimate?.paybackYears),
    net25YearUsd: finite(estimate?.net25YearUsd),
    co2TonnesPerYear: finite(estimate?.co2TonnesPerYear),
    verdict: ["STRONG_ROI", "MODERATE_ROI", "LONG_PAYBACK", "OVER_BUDGET_CAP"].includes(estimate?.verdict) ? estimate.verdict : null,
  };
}

export class SolarStore {
  constructor({ persist = true, fetchFn = globalThis.fetch } = {}) {
    this.persist = persist && typeof localStorage !== "undefined";
    this.demoSandboxActive = false;
    this._preDemoSnapshot = null;
    this.fetchFn = fetchFn;
    this.signer = new DossierSigner();
    this.listeners = new Set();

    // Private browser-local homeowner vault (sly_data)
    this.privateVault = {
      homeownerName: "",
      streetAddress: "",
      monthlyBillUsd: 210,
      electricityRateUsd: 0.30,
      budgetCapUsd: 25000,
    };

    this.version = 1;
    this.lastLocation = null;
    this.lastEstimate = null;
    this.scenarios = [];
    this.dossiers = [];

    if (this.persist) this._load();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  enterDemoSandbox() {
    if (!this.demoSandboxActive) {
      this._preDemoSnapshot = {
        privateVault: structuredClone(this.privateVault),
        version: this.version,
        lastLocation: structuredClone(this.lastLocation),
        lastEstimate: structuredClone(this.lastEstimate),
        scenarios: structuredClone(this.scenarios),
        dossiers: structuredClone(this.dossiers),
        signer: this.signer,
      };
      this.signer = new DossierSigner();
      this.demoSandboxActive = true;
    }
  }

  exitDemoSandbox() {
    if (!this.demoSandboxActive) return false;
    if (this._preDemoSnapshot) {
      Object.assign(this, this._preDemoSnapshot);
      this._preDemoSnapshot = null;
    }
    this.demoSandboxActive = false;
    for (const fn of this.listeners) {
      try { fn(this); } catch { /* ignore */ }
    }
    return true;
  }

  _emit() {
    if (this.persist && !this.demoSandboxActive) this._save();
    for (const fn of this.listeners) {
      try { fn(this); } catch (e) { console.error(e); }
    }
  }

  _save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          privateVault: this.privateVault,
          version: this.version,
          scenarios: this.scenarios,
          dossiers: this.dossiers.slice(0, 10),
        })
      );
    } catch { /* ignore */ }
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p?.privateVault) this.privateVault = { ...this.privateVault, ...p.privateVault };
      if (Number.isInteger(p?.version) && p.version >= 1) this.version = p.version;
      if (Array.isArray(p?.scenarios)) this.scenarios = p.scenarios;
      if (Array.isArray(p?.dossiers)) this.dossiers = p.dossiers;
    } catch { /* ignore */ }
  }

  setPrivateVault(patch) {
    this.privateVault = { ...this.privateVault, ...patch };
    this.version += 1;
    this._emit();
  }

  getPrivateEgressTokens() {
    return [this.privateVault.homeownerName, this.privateVault.streetAddress].filter(Boolean);
  }

  /**
   * Privacy-safe snapshot for AI tools. Strictly omits homeownerName, streetAddress, and budgetCapUsd.
   */
  getPublicToolState() {
    return {
      version: this.version,
      currentCity: this.lastLocation?.city || null,
      privacyCell: this.lastLocation?.privacyCell || null,
      sampleCities: SAMPLE_CITIES.map((c) => c.city),
      savedScenarios: this.scenarios.map((s) => ({
        id: s.id,
        label: s.label,
        city: s.estimate.city,
        systemKw: s.estimate.systemKw,
        batteryKwh: s.estimate.batteryKwh,
        annualKwhYear1: s.estimate.annualKwhYear1,
        paybackYears: s.estimate.paybackYears,
        net25YearUsd: s.estimate.net25YearUsd,
        co2TonnesPerYear: s.estimate.co2TonnesPerYear,
        verdict: s.estimate.verdict,
      })),
      latestDossier: this.dossiers[0]
        ? {
            rfpId: this.dossiers[0].payload.rfpId,
            sealedAt: this.dossiers[0].sealedAt,
            scenarioCount: this.dossiers[0].payload.scenarios.length,
            contentHash: this.dossiers[0].contentHash,
          }
        : null,
      partnerSites: PARTNER_SITES,
      privacyBoundary: "Homeowner name, exact street address, and budget cap stay strictly inside browser-local sly_data and never leave this tab.",
    };
  }

  async lookupCitySolar(city) {
    const res = await fetchLiveSolarIrradiance(city, this.fetchFn, this.getPrivateEgressTokens());
    if (res.ok) {
      this.lastLocation = res;
      this._emit();
    }
    return res;
  }

  async runPvEstimate({ city, systemKw = 6, batteryKwh = 0, orientation = "south", electricityRateUsd = null, monthlyBillUsd = null }) {
    const loc = city ? await this.lookupCitySolar(city) : this.lastLocation || (await this.lookupCitySolar("San Francisco"));
    if (!loc.ok) return loc;
    const est = estimatePvPayback({
      city: loc.city,
      lat: loc.coarseLat,
      annualKwhM2Day: loc.annualEstimatedKwhM2Day,
      live7DayAvgKwhM2Day: loc.live7DayAvgKwhM2Day,
      systemKw,
      batteryKwh,
      orientation,
      electricityRateUsd: electricityRateUsd ?? this.privateVault.electricityRateUsd,
      monthlyBillUsd: monthlyBillUsd ?? this.privateVault.monthlyBillUsd,
      budgetCapUsd: this.privateVault.budgetCapUsd,
    });
    this.lastEstimate = { location: loc, estimate: est };
    this._emit();
    return { ok: true, location: loc, estimate: est };
  }

  async saveScenario({ label, city, systemKw = 6, batteryKwh = 0, orientation = "south", action = "add" }) {
    if (action === "remove") {
      const clean = String(label || "").trim().toLowerCase();
      if (!clean) {
        return { ok: false, reason: "Provide a specific scenario id or label to remove." };
      }
      const before = this.scenarios.length;
      this.scenarios = this.scenarios.filter((s) => s.id !== label && !s.label.toLowerCase().includes(clean));
      if (this.scenarios.length === before) return { ok: false, reason: `No saved scenario matched "${label}".` };
      this.version += 1;
      this._emit();
      return { ok: true, action: "removed", version: this.version, scenarioCount: this.scenarios.length };
    }
    if (!scanOutboundForPii(label, this.getPrivateEgressTokens()).allowed) return { ok: false, reason: 'Remove personal information from the scenario label.' };
    const run = await this.runPvEstimate({ city, systemKw, batteryKwh, orientation });
    if (!run.ok) return run;
    const id = `sc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const entry = {
      id,
      label: String(label || `${run.estimate.systemKw}kW${run.estimate.batteryKwh ? ` + ${run.estimate.batteryKwh}kWh` : ""} (${run.location.city})`).trim(),
      location: run.location,
      estimate: run.estimate,
    };
    this.scenarios.unshift(entry);
    this.version += 1;
    this._emit();
    return {
      ok: true,
      action: "added",
      version: this.version,
      scenario: {
        id: entry.id,
        label: entry.label,
        verdict: entry.estimate.verdict,
        paybackYears: entry.estimate.paybackYears,
        net25YearUsd: entry.estimate.net25YearUsd,
      },
      scenarioCount: this.scenarios.length,
    };
  }

  checkSealRfp({ title, expectedVersion } = {}) {
    const clean = String(title || "").trim();
    if (!clean) return { ok: false, reason: "Provide a short title for the blind installer RFP specification." };
    if (!this.scenarios.length) return { ok: false, reason: "Save at least one solar scenario before sealing an RFP specification." };
    const tokens = this.getPrivateEgressTokens();
    if (![clean, ...this.scenarios.map(s => s.label)].every(value => scanOutboundForPii(value, tokens).allowed)) {
      return { ok: false, reason: "Remove personal information from the RFP title or saved labels before sealing." };
    }
    if (typeof expectedVersion !== "number" || expectedVersion !== this.version) {
      return { ok: false, reason: `Scenario board version mismatch (got ${expectedVersion}, current is ${this.version}). Read current state first.` };
    }
    const scenarios = this.scenarios.map(anonymousScenario);
    return {
      ok: true,
      title: RFP_TITLE,
      scenarioCount: this.scenarios.length,
      scenarios,
      summary: scenarios.map(s => `${s.label} · ${s.privacyCell || "location unavailable"} · ${s.orientation || "direction unavailable"}`).join(" | "),
      version: this.version,
    };
  }

  async sealRfpSpecification({ title, expectedVersion }) {
    const check = this.checkSealRfp({ title, expectedVersion });
    if (!check.ok) return check;
    const rfpId = `SS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const payload = {
      rfpId,
      title: check.title,
      privacyProfile: "COARSE_CELL_V2",
      scenarios: check.scenarios,
      privacyNotice: "Contains only coarse 0.1° location cells (roughly 11 km latitude) and modeled system metrics. The cell does not guarantee anonymity.",
    };
    const signer = this.signer;
    const sealed = await signer.seal(payload);
    if (signer !== this.signer) return { ok: false, reason: 'The active signing session changed.' };
    this.dossiers.unshift(sealed);
    this.version += 1;
    this._emit();
    return {
      ok: true,
      rfpId,
      version: this.version,
      sealedAt: sealed.sealedAt,
      contentHash: sealed.contentHash,
      algorithm: sealed.algorithm,
      scenarioCount: payload.scenarios.length,
    };
  }

  async verifyDossier(dossier, { includeSession = false } = {}) {
    const check = await DossierSigner.verify(dossier);
    if (!check.valid || !includeSession) return check;
    const { kty, crv, x, y } = dossier.publicKeyJwk;
    const sameSession = this.dossiers.filter(({ publicKeyJwk: key }) =>
      key?.kty === kty && key.crv === crv && key.x === x && key.y === y);
    return { ...check, chain: await DossierSigner.verifyChain(sameSession.reverse()) };
  }
}
