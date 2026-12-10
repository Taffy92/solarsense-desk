// Public read-only solar physics & payback actions shared by SolarSense Desk with
// EVERY Open Agentic Website via its cross-origin Action Bridge (literal callerOrigins: ["*"]).
// Zero access to any visitor's private address, bill, or saved scenarios.
import { fetchLiveSolarIrradiance, estimatePvPayback, ROOF_ORIENTATIONS, SAMPLE_CITIES, PARTNER_SITES } from "../js/solar-engine.js";

const ORIENT_IDS = Object.keys(ROOF_ORIENTATIONS);

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_solar_desk_state",
      description:
        "Read SolarSense Desk's public capabilities, supported roof orientations, verified sample cities, and partner links. Returns public reference data only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        service: "SolarSense Desk",
        sampleCities: SAMPLE_CITIES.map((c) => c.city),
        orientations: ROOF_ORIENTATIONS,
        partnerSites: PARTNER_SITES,
        note: "Bridge mode exposes public solar physics & payback lookups only; personal homeowner vaults stay on SolarSense Desk's own page.",
      }),
    });

    actions.register({
      name: "fetch_live_solar_irradiance",
      description:
        "Geocode a city to a coarse 0.1-degree privacy cell and fetch live 7-day solar shortwave radiation (kWh/m²/day) from Open-Meteo.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["city"],
        properties: { city: { type: "string", minLength: 2, maxLength: 80 } },
      },
      execute: (args) => fetchLiveSolarIrradiance(args.city),
    });

    actions.register({
      name: "estimate_pv_payback",
      description:
        "Compute deterministic rooftop solar PV yield (kWh/yr), capex, payback years, 25-year net ROI, and CO2e avoided for any city.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["city"],
        properties: {
          city: { type: "string", minLength: 2, maxLength: 80 },
          systemKw: { type: "number", minimum: 1, maximum: 30 },
          batteryKwh: { type: "number", minimum: 0, maximum: 40 },
          orientation: { type: "string", enum: ORIENT_IDS },
          electricityRateUsd: { type: "number", minimum: 0.05, maximum: 1.5 },
          monthlyBillUsd: { type: "number", minimum: 20, maximum: 3000 },
        },
      },
      execute: async (args) => {
        const loc = await fetchLiveSolarIrradiance(args.city);
        if (!loc.ok) return loc;
        return {
          ok: true,
          location: loc,
          estimate: estimatePvPayback({
            city: loc.city,
            lat: loc.coarseLat,
            annualKwhM2Day: loc.annualEstimatedKwhM2Day,
            live7DayAvgKwhM2Day: loc.live7DayAvgKwhM2Day,
            systemKw: args.systemKw,
            batteryKwh: args.batteryKwh,
            orientation: args.orientation,
            electricityRateUsd: args.electricityRateUsd,
            monthlyBillUsd: args.monthlyBillUsd,
          }),
        };
      },
    });

    actions.register({
      name: "compare_battery_scenarios",
      description: "Compare Solar-Only vs. Solar + 13.5 kWh Battery payback for a given city and array size.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["city"],
        properties: {
          city: { type: "string", minLength: 2, maxLength: 80 },
          systemKw: { type: "number", minimum: 1, maximum: 30 },
          orientation: { type: "string", enum: ORIENT_IDS },
        },
      },
      execute: async (args) => {
        const loc = await fetchLiveSolarIrradiance(args.city);
        if (!loc.ok) return loc;
        const base = estimatePvPayback({ city: loc.city, lat: loc.coarseLat, annualKwhM2Day: loc.annualEstimatedKwhM2Day, live7DayAvgKwhM2Day: loc.live7DayAvgKwhM2Day, systemKw: args.systemKw, batteryKwh: 0, orientation: args.orientation });
        const batt = estimatePvPayback({ city: loc.city, lat: loc.coarseLat, annualKwhM2Day: loc.annualEstimatedKwhM2Day, live7DayAvgKwhM2Day: loc.live7DayAvgKwhM2Day, systemKw: args.systemKw, batteryKwh: 13.5, orientation: args.orientation });
        return { ok: true, city: loc.city, privacyCell: loc.privacyCell, solarOnly: base, solarPlusBattery: batt };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
