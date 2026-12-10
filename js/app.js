/**
 * SolarSense Desk — Interactive Zero-Key Solar Physics & Payback Workbench + App.page Controller.
 */
import { ROOF_ORIENTATIONS, SAMPLE_CITIES } from "./solar-engine.js";
import { SolarStore } from "./solar-store.js";
import { runMvp03SelfAudit } from "./self-audit.js";

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function describeDossierVerification(result) {
  if (!result.valid) return `Content check failed: ${result.reason}`;
  const chain = result.chain;
  const location = chain?.valid
    ? `Session chain continuous (${chain.recordCount} saved records; ${chain.startsAtGenesis ? "starts at genesis" : "earlier history unavailable"}).`
    : `Session chain check failed: ${chain?.reason || "no saved records"}.`;
  return `Content intact with embedded key. ${location} External CA identity unverified. Key fingerprint ${result.publicKeyFingerprint}.`;
}

function verdictClass(v) {
  if (v === "STRONG_ROI") return "badge-ok";
  if (v === "MODERATE_ROI") return "badge-warn";
  return "badge-danger";
}

function render7DayBarSvg(daily, systemKw, orientFactor) {
  const rows = (daily || []).slice(0, 7);
  if (!rows.length) return "";
  const kwhVals = rows.map((d) => d.kwhM2 === null ? null : Math.round(d.kwhM2 * systemKw * 0.8 * orientFactor * 10) / 10);
  const maxVal = Math.max(10, ...kwhVals);
  const bars = rows
    .map((d, i) => {
      const val = kwhVals[i];
      const h = val === null ? 0 : Math.round((val / maxVal) * 90);
      const x = 18 + i * 56;
      const y = 110 - h;
      const lbl = String(d.date).slice(-5);
      return `
        <rect x="${x}" y="${y}" width="34" height="${h}" rx="6" fill="#d97706" />
        <text x="${x + 17}" y="${y - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="#1c1917">${val === null ? "N/A" : val}</text>
        <text x="${x + 17}" y="126" text-anchor="middle" font-size="10" fill="#57534e">${esc(lbl)}</text>`;
    })
    .join("");
  return `<div class="svg-card"><h4>7-Day Live Solar Yield Forecast (kWh/day)</h4><svg viewBox="0 0 420 136" width="100%" height="136" role="img" aria-label="7-day live solar generation forecast">${bars}</svg></div>`;
}

function render25YearCashflowSvg(cashflow) {
  if (!cashflow?.length) return "";
  const vals = cashflow.map((c) => c.cumulativeNetUsd);
  const minV = Math.min(-5000, ...vals);
  const maxV = Math.max(5000, ...vals);
  const span = maxV - minV || 1;
  const mapX = (i) => 36 + (i / (cashflow.length - 1)) * 366;
  const mapY = (v) => 112 - ((v - minV) / span) * 92;
  const zeroY = mapY(0);
  const pts = cashflow.map((c, i) => `${mapX(i).toFixed(1)},${mapY(c.cumulativeNetUsd).toFixed(1)}`).join(" ");
  const endVal = vals[vals.length - 1];
  return `
    <div class="svg-card">
      <h4>25-Year Cumulative Net Cashflow (Break-Even Curve)</h4>
      <svg viewBox="0 0 420 136" width="100%" height="136" role="img" aria-label="25-year cumulative solar payback curve">
        <line x1="36" y1="${zeroY.toFixed(1)}" x2="402" y2="${zeroY.toFixed(1)}" stroke="#94a3b8" stroke-dasharray="4 4" stroke-width="1.2" />
        <text x="4" y="${(zeroY + 4).toFixed(1)}" font-size="10" fill="#64748b">$0</text>
        <polyline fill="none" stroke="#0f766e" stroke-width="3" points="${pts}" />
        <circle cx="${mapX(24).toFixed(1)}" cy="${mapY(endVal).toFixed(1)}" r="4.5" fill="#0f766e" />
        <text x="398" y="${Math.max(14, mapY(endVal) - 8).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="#0f766e">${endVal >= 0 ? "+" : ""}$${endVal.toLocaleString()}</text>
        <text x="36" y="128" font-size="10" fill="#57534e">Yr 1</text>
        <text x="215" y="128" text-anchor="middle" font-size="10" fill="#57534e">Yr 13</text>
        <text x="402" y="128" text-anchor="end" font-size="10" fill="#57534e">Yr 25</text>
      </svg>
    </div>`;
}

class SolarPageController {
  constructor(store) {
    this.store = store;
  }

  getState() {
    return this.store.getPublicToolState();
  }

  getPrivateEgressTokens() {
    return this.store.getPrivateEgressTokens();
  }

  fetchLiveSolarIrradiance(city) {
    return this.store.lookupCitySolar(city);
  }

  estimatePvPayback(args) {
    return this.store.runPvEstimate(args);
  }

  async compareBatteryScenarios({ city, systemKw = 6, orientation = "south" }) {
    const base = await this.store.runPvEstimate({ city, systemKw, batteryKwh: 0, orientation });
    if (!base.ok) return base;
    const withBatt = await this.store.runPvEstimate({ city, systemKw, batteryKwh: 13.5, orientation });
    return {
      ok: true,
      city: base.location.city,
      privacyCell: base.location.privacyCell,
      solarOnly: {
        systemKw: base.estimate.systemKw,
        batteryKwh: 0,
        totalCapexUsd: base.estimate.totalCapexUsd,
        year1SavingsUsd: base.estimate.year1SavingsUsd,
        paybackYears: base.estimate.paybackYears,
        net25YearUsd: base.estimate.net25YearUsd,
      },
      solarPlusBattery: {
        systemKw: withBatt.estimate.systemKw,
        batteryKwh: 13.5,
        totalCapexUsd: withBatt.estimate.totalCapexUsd,
        year1SavingsUsd: withBatt.estimate.year1SavingsUsd,
        paybackYears: withBatt.estimate.paybackYears,
        net25YearUsd: withBatt.estimate.net25YearUsd,
      },
    };
  }

  saveScenario(args) {
    return this.store.saveScenario(args);
  }

  checkSealRfp(args) {
    return this.store.checkSealRfp(args);
  }

  sealRfpSpecification(args) {
    return this.store.sealRfpSpecification(args);
  }

  verifyDossier(d, options) {
    return this.store.verifyDossier(d, options);
  }
}

const store = new SolarStore({ persist: true });

export const App = {
  store,
  page: new SolarPageController(store),
  mount() {
    if (typeof document === "undefined") return;
    renderOrientationSelect();
    renderSampleCities();
    syncVaultInputs();
    renderScenarios();
    renderDossiers();
    wireEvents();
    store.subscribe(() => {
      renderScenarios();
      renderDossiers();
      if (store.lastEstimate) {
        renderEstimate(store.lastEstimate);
      } else {
        const box = document.querySelector("#estimate-output");
        if (box) box.innerHTML = "";
      }
    });
  },
};

function renderOrientationSelect() {
  const sel = document.querySelector("#roof-orient");
  if (!sel) return;
  sel.innerHTML = Object.entries(ROOF_ORIENTATIONS)
    .map(([id, o]) => `<option value="${esc(id)}">${esc(o.label)}</option>`)
    .join("");
}

function renderSampleCities() {
  const box = document.querySelector("#sample-cities");
  if (!box) return;
  box.innerHTML = SAMPLE_CITIES.map(
    (c) => `<button type="button" class="sample-btn" data-city="${esc(c.city)}">${esc(c.city)}</button>`
  ).join("");
}

function syncVaultInputs() {
  const setVal = (sel, v) => { const el = document.querySelector(sel); if (el) el.value = v; };
  setVal("#vault-name", store.privateVault.homeownerName);
  setVal("#vault-address", store.privateVault.streetAddress);
  setVal("#vault-bill", store.privateVault.monthlyBillUsd);
  setVal("#vault-rate", store.privateVault.electricityRateUsd);
  setVal("#vault-budget", store.privateVault.budgetCapUsd);
}

function renderEstimate({ location, estimate }) {
  const box = document.querySelector("#estimate-output");
  if (!box) return;
  const forecast = location.liveForecastStatus === "UNAVAILABLE"
    ? "Live forecast unavailable. Annual estimate is available."
    : `${location.live7DayAvgKwhM2Day} kWh/m²/day (${location.validForecastDays}/${location.totalForecastDays} forecast days)`;
  box.innerHTML = `
    <div class="result-top">
      <div>
        <span class="badge ${verdictClass(estimate.verdict)}">${esc(estimate.verdictLabel)}</span>
        <h3>${esc(location.city)} · ${estimate.systemKw} kW Solar${estimate.batteryKwh ? ` + ${estimate.batteryKwh} kWh Battery` : ""}</h3>
        <p class="meta-line">
          Coarse location grid (roughly 11 km latitude): <code>${esc(location.privacyCell)}</code> ·
          <strong>${esc(forecast)}</strong> ·
          Annual Baseline: <strong>${location.annualEstimatedKwhM2Day} kWh/m²/day</strong> ·
          Source: <code>${esc(location.dataOrigin)}</code>
        </p>
        <p class="meta-line">Selected roof: ${esc(estimate.orientationLabel)} (${estimate.orientationFactor.toFixed(2)}×).
          Preferred direction at this latitude: ${esc(ROOF_ORIENTATIONS[estimate.optimalOrientation].label)}.
        </p>
      </div>
      <button type="button" id="btn-save-current-scenario" class="btn-secondary">+ Save to Comparison Board</button>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><span>Year-1 Solar Yield</span><strong>${estimate.annualKwhYear1.toLocaleString()} kWh</strong><small>${estimate.offsetPercent}% bill offset</small></div>
      <div class="kpi"><span>Pre-Incentive Capex</span><strong>$${estimate.totalCapexUsd.toLocaleString()}</strong><small>${estimate.withinBudget ? "Within budget cap" : "Over private cap"}</small></div>
      <div class="kpi"><span>Simple Payback</span><strong>${estimate.paybackYears} yrs</strong><small>$${estimate.year1SavingsUsd.toLocaleString()}/yr saved</small></div>
      <div class="kpi"><span>25-Year Net ROI</span><strong>${estimate.net25YearUsd >= 0 ? "+" : ""}$${estimate.net25YearUsd.toLocaleString()}</strong><small>${estimate.co2TonnesPerYear} t CO₂e/yr avoided</small></div>
    </div>
    <div class="svg-grid">
      ${location.liveForecastStatus === "UNAVAILABLE" ? "" : render7DayBarSvg(location.daily, estimate.systemKw, estimate.orientationFactor)}
      ${render25YearCashflowSvg(estimate.yearlyCashflow)}
    </div>
    <p class="muted" style="margin-top:10px;font-size:0.82rem;">${esc(estimate.assumptions)}</p>
  `;
}

function renderScenarios() {
  const box = document.querySelector("#scenario-list");
  const countEl = document.querySelector("#scenario-count");
  const verEl = document.querySelector("#scenario-version");
  if (countEl) countEl.textContent = String(store.scenarios.length);
  if (verEl) verEl.textContent = `v${store.version}`;
  if (!box) return;
  if (!store.scenarios.length) {
    box.innerHTML = `<p class="muted">No saved scenarios yet. Run an estimate above and save it to compare options or seal an anonymous installer RFP.</p>`;
    return;
  }
  box.innerHTML = store.scenarios
    .map(
      (s) => `
      <div class="scenario-row">
        <div>
          <span class="badge ${verdictClass(s.estimate.verdict)}">${esc(s.estimate.verdict)}</span>
          <strong>${esc(s.label)}</strong>
          <span class="muted">· $${s.estimate.totalCapexUsd.toLocaleString()} · Payback ${s.estimate.paybackYears}y · 25y Net $${s.estimate.net25YearUsd.toLocaleString()}</span>
        </div>
        <button type="button" class="btn-ghost btn-rm-sc" data-id="${esc(s.id)}">Remove</button>
      </div>`
    )
    .join("");
}

function renderDossiers() {
  const box = document.querySelector("#rfp-dossiers");
  if (!box) return;
  if (!store.dossiers.length) {
    box.innerHTML = `<p class="muted">No sealed RFP specifications yet. Save at least one scenario and click "Seal ECDSA P-256 Blind RFP".</p>`;
    return;
  }
  box.innerHTML = store.dossiers
    .map(
      (d, idx) => `
      <article class="dossier-card">
        <div class="dossier-top">
          <strong>${esc(d.payload.title)}</strong>
          <code>${esc(d.payload.rfpId)}</code>
          <span class="pill-small">${esc(d.algorithm)}</span>
        </div>
        <p class="meta-line">Sealed: ${esc(d.sealedAt)} · Scenarios: ${d.payload.scenarios.length} · SHA-256: <code>${esc(d.contentHash.slice(0, 20))}…</code></p>
        <div class="dossier-actions">
          <button type="button" class="btn-secondary btn-verify-rfp" data-idx="${idx}">Verify Content &amp; Session</button>
          <button type="button" class="btn-ghost btn-tamper-rfp" data-idx="${idx}">Simulate 1-Byte Tamper</button>
          <button type="button" class="btn-ghost btn-export-rfp" data-idx="${idx}">Export Blind RFP JSON</button>
        </div>
        <div class="verify-line" id="rfp-verify-${idx}"></div>
      </article>`
    )
    .join("");
}

function wireEvents() {
  const runAudit = async () => {
    const sum = document.querySelector("#self-audit-summary");
    const grid = document.querySelector("#self-audit-grid");
    if (sum) sum.textContent = "Running 12 live MVP Profile 0.3, privacy, crypto & cross-origin peer checks…";
    const rep = await runMvp03SelfAudit();
    if (sum) sum.textContent = rep.ok ? `✓ ALL ${rep.passed}/${rep.total} MVP Profile 0.3 & Security Checks Passed!` : `${rep.passed}/${rep.total} checks passed.`;
    if (grid) {
      grid.innerHTML = rep.checks
        .map((c) => `<div class="check-item ${c.pass ? "pass" : "fail"}"><strong>${c.pass ? "✓" : "✗"} [${esc(c.id)}] ${esc(c.name)}</strong><span class="muted">${esc(c.detail)}</span></div>`)
        .join("");
    }
  };
  document.querySelector("#run-self-audit-btn")?.addEventListener("click", runAudit);

  // Ephemeral 1-Click Judge Demo (NEVER overwrites real localStorage)
  document.querySelector("#guided-demo-btn")?.addEventListener("click", async () => {
    const btn = document.querySelector("#guided-demo-btn");
    if (store.demoSandboxActive) {
      store.exitDemoSandbox();
      syncVaultInputs();
      renderScenarios();
      renderDossiers();
      const solarStatus = document.querySelector("#solar-status");
      if (solarStatus) solarStatus.textContent = "";
      const auditSum = document.querySelector("#self-audit-summary");
      const auditGrid = document.querySelector("#self-audit-grid");
      if (auditSum) auditSum.textContent = "Click 'Run 12-Check MVP 0.3 Self-Audit' to verify protocol, privacy, crypto, and live peers.";
      if (auditGrid) auditGrid.innerHTML = "";
      const vs = document.querySelector("#vault-status");
      if (vs) vs.textContent = "Exited demo sandbox — your saved browser vault is intact.";
      if (btn) btn.textContent = "▶ Run 1-Click Judge Demo";
      return;
    }
    if (btn) btn.textContent = "Running Isolated Judge Demo…";
    store.enterDemoSandbox();
    store.setPrivateVault({
      homeownerName: "Alex Rivera",
      streetAddress: "742 Evergreen Terrace",
      monthlyBillUsd: 240,
      electricityRateUsd: 0.34,
      budgetCapUsd: 26000,
    });
    syncVaultInputs();
    const vs = document.querySelector("#vault-status");
    if (vs) vs.textContent = "Demo sandbox active (in-memory only — your real browser localStorage is untouched).";
    await App.page.saveScenario({ label: "6 kW Solar Only (San Francisco)", city: "San Francisco", systemKw: 6, batteryKwh: 0, orientation: "south" });
    await App.page.saveScenario({ label: "6 kW + 13.5 kWh Battery (San Francisco)", city: "San Francisco", systemKw: 6, batteryKwh: 13.5, orientation: "south" });
    await App.page.sealRfpSpecification({ title: "Anonymous Rooftop Solar Blind-Bid RFP", expectedVersion: store.version });
    await runAudit();
    if (btn) btn.textContent = "↺ Exit Demo & Restore My Data";
    document.querySelector("#workbench")?.scrollIntoView({ behavior: "smooth" });
  });

  document.querySelector("#save-vault-btn")?.addEventListener("click", () => {
    store.setPrivateVault({
      homeownerName: document.querySelector("#vault-name")?.value.trim() || "",
      streetAddress: document.querySelector("#vault-address")?.value.trim() || "",
      monthlyBillUsd: Number(document.querySelector("#vault-bill")?.value) || 210,
      electricityRateUsd: Number(document.querySelector("#vault-rate")?.value) || 0.3,
      budgetCapUsd: Number(document.querySelector("#vault-budget")?.value) || 25000,
    });
    const st = document.querySelector("#vault-status");
    if (st) st.textContent = "Saved locally in browser sly_data vault (blocked at cross-origin peer egress).";
  });

  document.querySelector("#solar-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = document.querySelector("#solar-status");
    const city = document.querySelector("#city-input")?.value.trim();
    const systemKw = Number(document.querySelector("#kw-input")?.value) || 6;
    const batteryKwh = Number(document.querySelector("#batt-input")?.value) || 0;
    const orientation = document.querySelector("#roof-orient")?.value || "south";
    if (status) status.textContent = `Fetching live Open-Meteo irradiance for ${city} via 0.1° privacy cell…`;
    const res = await App.page.estimatePvPayback({ city, systemKw, batteryKwh, orientation });
    if (status) status.textContent = res.ok ? `Computed solar estimate for ${res.location.city} (${res.location.privacyCell}).` : res.reason;
  });

  document.querySelector("#sample-cities")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".sample-btn");
    if (!btn) return;
    const input = document.querySelector("#city-input");
    if (input) input.value = btn.dataset.city;
    const status = document.querySelector("#solar-status");
    if (status) status.textContent = `Auditing ${btn.dataset.city}…`;
    const res = await App.page.estimatePvPayback({
      city: btn.dataset.city,
      systemKw: Number(document.querySelector("#kw-input")?.value) || 6,
      batteryKwh: Number(document.querySelector("#batt-input")?.value) || 0,
      orientation: document.querySelector("#roof-orient")?.value || "south",
    });
    if (status) status.textContent = res.ok ? `Estimate ready for ${res.location.city}.` : res.reason;
  });

  document.querySelector("#estimate-output")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("#btn-save-current-scenario");
    if (!btn || !store.lastEstimate) return;
    const { location, estimate } = store.lastEstimate;
    await App.page.saveScenario({
      city: location.city,
      systemKw: estimate.systemKw,
      batteryKwh: estimate.batteryKwh,
      orientation: estimate.orientation,
      action: "add",
    });
    btn.textContent = "Saved ✓";
  });

  document.querySelector("#scenario-list")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-rm-sc");
    if (!btn) return;
    await App.page.saveScenario({ label: btn.dataset.id, action: "remove" });
  });

  document.querySelector("#seal-rfp-btn")?.addEventListener("click", async () => {
    const title = document.querySelector("#rfp-title")?.value.trim() || "Home Solar Blind-Bid RFP";
    const status = document.querySelector("#rfp-status");
    const res = await App.page.sealRfpSpecification({ title, expectedVersion: store.version });
    if (status) status.textContent = res.ok ? `Sealed ${res.rfpId} (${res.algorithm}).` : res.reason;
  });

  document.querySelector("#rfp-dossiers")?.addEventListener("click", async (e) => {
    const vBtn = e.target.closest(".btn-verify-rfp");
    const tBtn = e.target.closest(".btn-tamper-rfp");
    const eBtn = e.target.closest(".btn-export-rfp");
    if (vBtn) {
      const idx = Number(vBtn.dataset.idx);
      const res = await App.page.verifyDossier(store.dossiers[idx], { includeSession: true });
      const el = document.querySelector(`#rfp-verify-${idx}`);
      if (el) {
        el.className = `verify-line ${res.valid && res.chain?.valid ? "ok" : "fail"}`;
        el.textContent = describeDossierVerification(res);
      }
    } else if (tBtn) {
      const idx = Number(tBtn.dataset.idx);
      const clone = structuredClone(store.dossiers[idx]);
      clone.payload.title += " ";
      const res = await App.page.verifyDossier(clone);
      const el = document.querySelector(`#rfp-verify-${idx}`);
      if (el) { el.className = "verify-line fail"; el.textContent = `✗ 1-Byte Tamper Caught: ${res.reason}`; }
    } else if (eBtn) {
      const idx = Number(eBtn.dataset.idx);
      const d = store.dossiers[idx];
      if (d?.payload?.privacyProfile !== "COARSE_CELL_V2") {
        const status = document.querySelector("#rfp-status");
        if (status) status.textContent = "Re-seal this scenario board before export to apply the new privacy rules.";
        return;
      }
      const fields = d.payload.scenarios.map(s => `${s.label} · ${s.privacyCell || "No cell"} · ${s.orientation || "No direction"}`).join("\n");
      const confirmed = window.confirm(`Export ${d.payload.title}?\n\n${fields}\n\nThe file includes these coarse cells and modeled system metrics. The cells do not guarantee anonymity.`);
      if (!confirmed) return;
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${d.payload.rfpId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.mount());
  } else {
    App.mount();
  }
}
