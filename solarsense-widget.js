/**
 * Zero-dependency embeddable Web Component: <solarsense-widget city="San Francisco" kw="6"></solarsense-widget>
 * Any real-estate, sustainability, or municipal site can embed live Open-Meteo solar yield & payback in 1 tag.
 */
import { fetchLiveSolarIrradiance, estimatePvPayback } from "./js/solar-engine.js";

class SolarSenseWidget extends HTMLElement {
  static get observedAttributes() { return ["city", "kw"]; }

  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        .ss-pill { display:inline-flex; align-items:center; gap:8px; font-family:system-ui,sans-serif; font-size:13px; padding:7px 13px; border-radius:999px; border:1px solid #fcd34d; background:#fffbeb; color:#92400e; }
        .ss-dot { width:8px; height:8px; border-radius:50%; background:#d97706; }
      </style>
      <span class="ss-pill"><span class="ss-dot"></span> SolarSense: Calculating live irradiance…</span>`;
    this.refresh();
  }

  async refresh() {
    const city = this.getAttribute("city") || "San Francisco";
    const kw = Number(this.getAttribute("kw")) || 6;
    const loc = await fetchLiveSolarIrradiance(city);
    const pill = this.shadowRoot.querySelector(".ss-pill");
    if (!loc.ok) { pill.textContent = `SolarSense: ${city} unavailable`; return; }
    const est = estimatePvPayback({ city: loc.city, lat: loc.coarseLat, annualKwhM2Day: loc.annualEstimatedKwhM2Day, live7DayAvgKwhM2Day: loc.live7DayAvgKwhM2Day, systemKw: kw });
    pill.replaceChildren();
    const dot = document.createElement("span");
    dot.className = "ss-dot";
    const cityStrong = document.createElement("strong");
    cityStrong.textContent = `${String(loc.city || city)} (${est.systemKw} kW)`;
    const stats = document.createTextNode(` · ${est.annualKwhYear1.toLocaleString()} kWh/yr · Payback ~${est.paybackYears}y · ${est.co2TonnesPerYear}t CO₂e/yr`);
    pill.append(dot, document.createTextNode(" "), cityStrong, stats);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("solarsense-widget")) {
  customElements.define("solarsense-widget", SolarSenseWidget);
}
export { SolarSenseWidget };
