/**
 * Pure, zero-DOM Rooftop Solar Physics, 25-Year Payback Economics & Live Open-Meteo Client
 * for SolarSense Desk.
 *
 * Privacy guarantee: All coordinates sent to Open-Meteo are coarsened to 0.1-degree cells (~11 km).
 * Exact street addresses, utility account numbers, and budgets remain strictly in browser-local sly_data.
 */

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

export const ROOF_ORIENTATIONS = {
  north: { label: "North" },
  northeast_northwest: { label: "NE / NW Facing" },
  south: { label: "South" },
  southeast_southwest: { label: "SE / SW Facing" },
  east_west: { label: "East / West Split (0.85×)", factor: 0.85 },
  flat: { label: "Flat Roof 10° Tilt (0.91×)", factor: 0.91 },
  shaded_partial: { label: "Partial Tree Shade (0.76×)", factor: 0.76 },
};

export const PARTNER_SITES = [
  {
    name: "CarbonPulse Oracle",
    networkUrl: "https://carbonpulse-oracle-262249810904.us-central1.run.app/carbon_oracle",
    pageUrl: "https://carbonpulse-oracle-262249810904.us-central1.run.app/",
    scope: "Live regional grid carbon intensity (gCO2eq/kWh) and optimal clean-energy shift windows.",
  },
  {
    name: "RecallDesk",
    networkUrl: "https://webinstudio-plugins.github.io/recalldesk/recall_desk",
    pageUrl: "https://webinstudio-plugins.github.io/recalldesk/",
    scope: "U.S. federal consumer product safety recalls (CPSC) for solar inverters, home batteries, and electrical gear.",
  },
];

export const SAMPLE_CITIES = [
  {
    city: "Phoenix, US",
    lat: 33.4,
    lon: -112.1,
    country: "United States",
    avgKwhM2Day: 5.85,
    gridKgCo2PerKwh: 0.39,
    defaultTariffUsd: 0.16,
    daily: [
      { date: "Day 1", kwhM2: 5.9, sunshineHours: 9.8, tempMaxC: 21 },
      { date: "Day 2", kwhM2: 6.1, sunshineHours: 10.0, tempMaxC: 22 },
      { date: "Day 3", kwhM2: 5.7, sunshineHours: 9.4, tempMaxC: 20 },
      { date: "Day 4", kwhM2: 6.0, sunshineHours: 9.9, tempMaxC: 22 },
      { date: "Day 5", kwhM2: 5.6, sunshineHours: 9.1, tempMaxC: 19 },
      { date: "Day 6", kwhM2: 5.8, sunshineHours: 9.6, tempMaxC: 21 },
      { date: "Day 7", kwhM2: 5.9, sunshineHours: 9.8, tempMaxC: 21 },
    ],
  },
  {
    city: "San Francisco, US",
    lat: 37.8,
    lon: -122.4,
    country: "United States",
    avgKwhM2Day: 4.55,
    gridKgCo2PerKwh: 0.22,
    defaultTariffUsd: 0.34,
    daily: [
      { date: "Day 1", kwhM2: 4.6, sunshineHours: 7.4, tempMaxC: 15 },
      { date: "Day 2", kwhM2: 4.8, sunshineHours: 7.9, tempMaxC: 16 },
      { date: "Day 3", kwhM2: 4.1, sunshineHours: 6.5, tempMaxC: 14 },
      { date: "Day 4", kwhM2: 4.9, sunshineHours: 8.1, tempMaxC: 16 },
      { date: "Day 5", kwhM2: 4.4, sunshineHours: 7.1, tempMaxC: 15 },
      { date: "Day 6", kwhM2: 4.7, sunshineHours: 7.6, tempMaxC: 15 },
      { date: "Day 7", kwhM2: 4.4, sunshineHours: 7.2, tempMaxC: 14 },
    ],
  },
  {
    city: "Berlin, DE",
    lat: 52.5,
    lon: 13.4,
    country: "Germany",
    avgKwhM2Day: 2.95,
    gridKgCo2PerKwh: 0.35,
    defaultTariffUsd: 0.38,
    daily: [
      { date: "Day 1", kwhM2: 2.8, sunshineHours: 4.2, tempMaxC: 6 },
      { date: "Day 2", kwhM2: 3.1, sunshineHours: 4.9, tempMaxC: 7 },
      { date: "Day 3", kwhM2: 2.6, sunshineHours: 3.8, tempMaxC: 5 },
      { date: "Day 4", kwhM2: 3.2, sunshineHours: 5.1, tempMaxC: 7 },
      { date: "Day 5", kwhM2: 2.9, sunshineHours: 4.5, tempMaxC: 6 },
      { date: "Day 6", kwhM2: 3.0, sunshineHours: 4.7, tempMaxC: 6 },
      { date: "Day 7", kwhM2: 3.1, sunshineHours: 4.8, tempMaxC: 7 },
    ],
  },
  {
    city: "Sydney, AU",
    lat: -33.9,
    lon: 151.2,
    country: "Australia",
    avgKwhM2Day: 5.15,
    gridKgCo2PerKwh: 0.56,
    defaultTariffUsd: 0.28,
    daily: [
      { date: "Day 1", kwhM2: 5.3, sunshineHours: 8.6, tempMaxC: 26 },
      { date: "Day 2", kwhM2: 5.5, sunshineHours: 9.0, tempMaxC: 27 },
      { date: "Day 3", kwhM2: 4.7, sunshineHours: 7.4, tempMaxC: 24 },
      { date: "Day 4", kwhM2: 5.4, sunshineHours: 8.8, tempMaxC: 26 },
      { date: "Day 5", kwhM2: 5.1, sunshineHours: 8.2, tempMaxC: 25 },
      { date: "Day 6", kwhM2: 4.9, sunshineHours: 7.9, tempMaxC: 25 },
      { date: "Day 7", kwhM2: 5.2, sunshineHours: 8.5, tempMaxC: 26 },
    ],
  },
];

export function coarsenCoord(deg) {
  return Math.round(Number(deg) * 10) / 10;
}

/**
 * Geocode a city name to a privacy-coarsened 0.1-degree cell and fetch live 7-day
 * Open-Meteo solar shortwave radiation (MJ/m² converted to kWh/m²/day: 1 kWh = 3.6 MJ).
 */
export async function fetchLiveSolarIrradiance(cityQuery, fetchFn = globalThis.fetch, privateTokens = []) {
  const cleaned = String(cityQuery || "").trim();
  if (!cleaned) {
    return { ok: false, reason: "Provide a city name (for example: San Francisco, Phoenix, Berlin, Tokyo, Sydney)." };
  }

  if (!/^[\p{L}\p{M}][\p{L}\p{M} ,'’.-]{1,79}$/u.test(cleaned) || !scanOutboundForPii(cleaned, privateTokens).allowed) {
    return { ok: false, reason: "Enter only a city name and optional region or country. Street addresses and personal details stay local." };
  }
  if (typeof fetchFn === "function") {
    try {
      const [cityName, ...region] = cleaned.split(",").map(part => part.trim());
      const country = region.at(-1)?.toUpperCase();
      const countryFilter = /^[A-Z]{2}$/.test(country || "") ? `&countryCode=${country}` : "";
      const geoRes = await fetchFn(`${GEO_URL}?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json${countryFilter}`, {
        headers: { Accept: "application/json" },
      });
      if (geoRes.ok) {
        const geo = await geoRes.json();
        const hit = geo?.results?.[0];
        if (hit && Number.isFinite(hit.latitude) && Number.isFinite(hit.longitude)) {
          const coarseLat = coarsenCoord(hit.latitude);
          const coarseLon = coarsenCoord(hit.longitude);
          const solarUrl = `${FORECAST_URL}?latitude=${coarseLat}&longitude=${coarseLon}&daily=shortwave_radiation_sum,sunshine_duration,temperature_2m_max&timezone=auto`;
          const sRes = await fetchFn(solarUrl, { headers: { Accept: "application/json" } });
          if (sRes.ok) {
            const sData = await sRes.json();
            const dates = sData?.daily?.time || [];
            const radMj = sData?.daily?.shortwave_radiation_sum || [];
            const sunSec = sData?.daily?.sunshine_duration || [];
            const tempMax = sData?.daily?.temperature_2m_max || [];
            const daily = dates.map((d, i) => ({
              date: d,
              kwhM2: Number.isFinite(radMj[i]) && radMj[i] >= 0 ? Math.round((radMj[i] / 3.6) * 100) / 100 : null,
              sunshineHours: Math.round(((Number(sunSec[i]) || 0) / 3600) * 10) / 10,
              tempMaxC: Math.round((Number(tempMax[i]) || 0) * 10) / 10,
            }));
            const observations = daily.filter(day => day.kwhM2 !== null);
            const validForecastDays = observations.length;
            const live7DayAvg = validForecastDays
              ? Math.round((observations.reduce((sum, day) => sum + day.kwhM2, 0) / validForecastDays) * 100) / 100
              : null;
            // Latitude-only annual climatology heuristic so winter 7-day snapshots do not skew 25-year payback.
            const absLat = Math.abs(coarseLat);
            const annualClimatologyKwhM2Day = Math.round(Math.max(2.3, Math.min(6.4, 6.2 - absLat * 0.055)) * 100) / 100;
            return {
              ok: true,
              city: `${hit.name}${hit.admin1 ? `, ${hit.admin1}` : ""}${hit.country_code ? `, ${hit.country_code}` : ""}`,
              country: hit.country || "",
              coarseLat,
              coarseLon,
              privacyCell: `${coarseLat.toFixed(1)}°, ${coarseLon.toFixed(1)}° (~11 km privacy cell)`,
              live7DayAvgKwhM2Day: live7DayAvg,
              validForecastDays,
              totalForecastDays: daily.length,
              liveForecastStatus: validForecastDays === 0 ? "UNAVAILABLE" : validForecastDays < daily.length ? "PARTIAL" : "AVAILABLE",
              annualEstimatedKwhM2Day: annualClimatologyKwhM2Day,
              annualModelBasis: "latitude_climatology_heuristic (live 7-day Open-Meteo forecast shown separately)",
              daily,
              dataOrigin: "open_meteo_live",
              sourceUrl: "https://open-meteo.com/en/docs",
            };
          }
        }
      }
    } catch {
      // Fall through to offline curated fixture check
    }
  }

  const lower = cleaned.toLowerCase();
  const sample = SAMPLE_CITIES.find((c) => c.city.toLowerCase().includes(lower) || c.country.toLowerCase().includes(lower));
  if (sample) {
    return {
      ok: true,
      city: sample.city,
      country: sample.country,
      coarseLat: sample.lat,
      coarseLon: sample.lon,
      privacyCell: `${sample.lat.toFixed(1)}°, ${sample.lon.toFixed(1)}° (~11 km privacy cell)`,
      live7DayAvgKwhM2Day: null,
      validForecastDays: 0,
      totalForecastDays: 0,
      liveForecastStatus: "UNAVAILABLE",
      annualEstimatedKwhM2Day: sample.avgKwhM2Day,
      daily: [],
      dataOrigin: "verified_offline_fixture",
      sourceUrl: "https://open-meteo.com/en/docs",
    };
  }

  return { ok: false, reason: `Could not locate solar data for "${cleaned}". Try a major city name such as Phoenix, San Francisco, Berlin, or Sydney.` };
}

/**
 * Pure deterministic PV Physics & 25-Year Financial Payback Calculator.
 * Code decides every kWh, dollar, payback year, and CO2e figure; models only explain.
 */
export function estimatePvPayback({
  city = "San Francisco, US",
  annualKwhM2Day = 4.55,
  live7DayAvgKwhM2Day = null,
  lat = 0,
  systemKw = 6,
  batteryKwh = 0,
  orientation = "south",
  electricityRateUsd = 0.28,
  monthlyBillUsd = 180,
  installCostPerWattUsd = 2.85,
  batteryCostPerKwhUsd = 650,
  gridKgCo2PerKwh = 0.38,
  budgetCapUsd = null,
} = {}) {
  const kw = Math.max(1, Math.min(30, Number.isFinite(Number(systemKw)) && Number(systemKw) > 0 ? Number(systemKw) : 6));
  const batt = Math.max(0, Math.min(40, Number.isFinite(Number(batteryKwh)) && Number(batteryKwh) >= 0 ? Number(batteryKwh) : 0));
  const rate = Math.max(0.05, Math.min(1.5, Number.isFinite(Number(electricityRateUsd)) && Number(electricityRateUsd) > 0 ? Number(electricityRateUsd) : 0.28));
  const bill = Math.max(20, Math.min(3000, Number.isFinite(Number(monthlyBillUsd)) && Number(monthlyBillUsd) > 0 ? Number(monthlyBillUsd) : 180));
  const safeAnnualIrr = Math.max(1.0, Math.min(8.0, Number.isFinite(Number(annualKwhM2Day)) && Number(annualKwhM2Day) > 0 ? Number(annualKwhM2Day) : 4.55));
  const liveIrr = Number.isFinite(live7DayAvgKwhM2Day) && live7DayAvgKwhM2Day >= 0 ? Math.min(10, live7DayAvgKwhM2Day) : null;
  const southern = Number(lat) < 0;
  const optimalOrientation = southern ? "north" : "south";
  const actualOrientation = Object.hasOwn(ROOF_ORIENTATIONS, orientation) ? orientation : optimalOrientation;
  const orient = ROOF_ORIENTATIONS[actualOrientation];
  const orientationFactor = orient.factor ?? (actualOrientation === optimalOrientation ? 1
    : actualOrientation === (southern ? "northeast_northwest" : "southeast_southwest") ? 0.94
    : actualOrientation === "north" || actualOrientation === "south" ? 0.65 : 0.72);

  const performanceRatio = 0.80; // inverter + wiring + thermal + soiling standard PVWatts derate
  const annualDegradation = 0.005; // 0.5%/yr silicon panel degradation
  const annualKwhYear1 = Math.round(kw * safeAnnualIrr * 365 * performanceRatio * orientationFactor);
  const dailyLiveKwh = liveIrr === null ? null : Math.round(kw * liveIrr * performanceRatio * orientationFactor * 10) / 10;

  const annualUsageKwh = Math.round((bill * 12) / rate);
  // Self-consumption fraction rises with battery storage; excess exported at conservative 35% net-billing credit
  const selfConsumeRatio = batt > 0 ? Math.min(0.92, 0.55 + (batt / Math.max(kw * 3, 1)) * 0.35) : 0.48;
  const exportCreditRatio = 0.35;

  const solarCapexUsd = Math.round(kw * 1000 * installCostPerWattUsd);
  const batteryCapexUsd = Math.round(batt * batteryCostPerKwhUsd);
  const totalCapexUsd = solarCapexUsd + batteryCapexUsd;

  const yearlyCashflow = [];
  let cumulative = -totalCapexUsd;
  let paybackYears = null;

  for (let yr = 1; yr <= 25; yr += 1) {
    const gen = annualKwhYear1 * Math.pow(1 - annualDegradation, yr - 1);
    const selfUsed = Math.min(annualUsageKwh, gen * selfConsumeRatio);
    const exported = Math.max(0, gen - selfUsed);
    const yrSavings = Math.round(selfUsed * rate + exported * rate * exportCreditRatio);
    const prevCum = cumulative;
    cumulative += yrSavings;
    if (paybackYears === null && cumulative >= 0) {
      const frac = yrSavings > 0 ? Math.abs(prevCum) / yrSavings : 0;
      paybackYears = Math.round((yr - 1 + frac) * 10) / 10;
    }
    yearlyCashflow.push({ year: yr, annualSavingsUsd: yrSavings, cumulativeNetUsd: Math.round(cumulative) });
  }

  const year1SavingsUsd = yearlyCashflow[0].annualSavingsUsd;
  const net25YearUsd = yearlyCashflow[24].cumulativeNetUsd;
  const co2TonnesPerYear = Math.round((annualKwhYear1 * gridKgCo2PerKwh) / 10) / 100;
  const offsetPercent = Math.min(100, Math.round((annualKwhYear1 / Math.max(1, annualUsageKwh)) * 100));
  const withinBudget = budgetCapUsd ? totalCapexUsd <= Number(budgetCapUsd) : true;

  let verdict = "STRONG_ROI";
  let verdictLabel = "Strong Solar Payback (< 8 yrs)";
  if (!withinBudget) {
    verdict = "OVER_BUDGET_CAP";
    verdictLabel = "Exceeds Private Browser Budget Cap";
  } else if (paybackYears === null || paybackYears > 14) {
    verdict = "LONG_PAYBACK";
    verdictLabel = "Long Payback (> 14 yrs — Evaluate Smaller Array or Tariff)";
  } else if (paybackYears > 8) {
    verdict = "MODERATE_ROI";
    verdictLabel = "Moderate Payback (8–14 yrs)";
  }

  return {
    ok: true,
    city,
    verdict,
    verdictLabel,
    systemKw: kw,
    batteryKwh: batt,
    orientation: actualOrientation,
    orientationLabel: orient.label,
    orientationFactor,
    optimalOrientation,
    dailyLiveKwh,
    annualKwhYear1,
    annualUsageKwh,
    offsetPercent,
    totalCapexUsd,
    solarCapexUsd,
    batteryCapexUsd,
    year1SavingsUsd,
    paybackYears: paybackYears ?? ">25",
    net25YearUsd,
    co2TonnesPerYear,
    withinBudget,
    yearlyCashflow,
    assumptions: "PR=0.80, 0.5%/yr degradation, conservative 35% export credit, latitude annual climatology baseline (7-day Open-Meteo live forecast shown separately), pre-incentive capex (no fabricated tax credits).",
  };
}

/**
 * Active Egress PII Firewall: blocks emails, phone numbers, street addresses, and saved
 * homeowner names before any cross-origin peer request.
 */
export function scanOutboundForPii(text, privateTokens = []) {
  const val = String(text || "");
  const violations = [];
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(val)) violations.push("email_address");
  if (/\b(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(val)) violations.push("phone_number");
  if (/\b\d{1,5}\s+[A-Za-z0-9.\s]{2,25}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Ln|Lane|Dr|Drive|Ct|Way)\b/i.test(val)) {
    violations.push("street_address");
  }
  if (/\b(?:apt\.?\s*#?\s*\d|(?:unit|suite)\s*#?\s*\d|\d{5}(?:-\d{4})?\b|\d+\s*(?:号|號))/iu.test(val)) {
    violations.push("address_component");
  }
  for (const tok of privateTokens || []) {
    const clean = String(tok || "").trim();
    if (clean.length >= 3 && val.toLowerCase().includes(clean.toLowerCase())) {
      violations.push('private_vault_token');
    }
  }
  return { allowed: violations.length === 0, violations };
}
