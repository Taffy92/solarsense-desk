// Registers SolarSense Desk's operations with the Open Agentic Web browser runtime.
import { App } from "./js/app.js";
import { ROOF_ORIENTATIONS } from "./js/solar-engine.js";

const ORIENT_IDS = Object.keys(ROOF_ORIENTATIONS);

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_solar_desk_state",
      description:
        "Read the current coarse privacy cell, saved solar scenarios, current board version, latest sealed RFP dossier summary, sample cities, and partner site links. Omits private street address and homeowner name. Always call this before website_seal_rfp_specification.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });

    actions.register({
      name: "fetch_live_solar_irradiance",
      description:
        "Geocode a city to a privacy-coarsened 0.1-degree cell (~11 km) and fetch live 7-day solar shortwave radiation (kWh/m²/day) and sunshine hours from Open-Meteo.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["city"],
        properties: {
          city: { type: "string", minLength: 2, maxLength: 80, description: "City name (never a street address)." },
        },
      },
      execute: (args) => App.page.fetchLiveSolarIrradiance(args.city),
    });

    actions.register({
      name: "estimate_pv_payback",
      description:
        "Run deterministic rooftop solar PV physics and 25-year financial payback economics (kWh/yr, capex, payback years, 25-year net ROI, CO2e avoided) for a city, array size (kW), battery capacity (kWh), and roof orientation.",
      effect: "read",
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
      execute: (args) => App.page.estimatePvPayback(args),
    });

    actions.register({
      name: "compare_battery_scenarios",
      description:
        "Deterministically compare a Solar-Only array against the same array paired with a 13.5 kWh home battery for a given city.",
      effect: "read",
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
      execute: (args) => App.page.compareBatteryScenarios(args),
    });

    actions.register({
      name: "save_solar_scenario",
      description:
        "Add a rooftop solar scenario to the visible comparison board, or remove an existing one. Reversible write that increments the board version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["action"],
        properties: {
          action: { type: "string", enum: ["add", "remove"] },
          label: { type: "string", minLength: 1, maxLength: 80 },
          city: { type: "string", minLength: 2, maxLength: 80 },
          systemKw: { type: "number", minimum: 1, maximum: 30 },
          batteryKwh: { type: "number", minimum: 0, maximum: 40 },
          orientation: { type: "string", enum: ORIENT_IDS },
        },
      },
      execute: (args) => App.page.saveScenario(args),
    });

    actions.register({
      name: "seal_rfp_specification",
      description:
        "Cryptographically sign (ECDSA P-256 + SHA-256) and seal an anonymous blind-bid solar installer RFP specification for the current comparison board. Call website_get_solar_desk_state in the same turn first to get expectedVersion. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title", "expectedVersion"],
        properties: {
          title: { type: "string", minLength: 2, maxLength: 80 },
          expectedVersion: { type: "integer", minimum: 1 },
        },
      },
      execute: (args) => App.page.sealRfpSpecification(args),
    });
  }
}

export const registerActions = SiteActions.registerActions;
