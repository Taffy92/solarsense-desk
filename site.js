// Mounts the Open Agentic Web browser runtime inside SolarSense Desk.
// Enforces Active Egress PII Firewall on peer consent & custom dialog for sealing blind RFPs.
import { App } from "./js/app.js";
import { scanOutboundForPii } from "./js/solar-engine.js";

export class AssistantMount {
  static GREETING =
    "I can calculate live rooftop solar yield and 25-year payback for any city using coarse 0.1° privacy cells, compare battery scenarios, seal anonymous ECDSA P-256 installer RFP specs, and consult CarbonPulse Oracle or RecallDesk across origins after you approve.";

  static DIALOGS = {
    seal_rfp_specification: {
      title: "Seal this anonymous ECDSA P-256 Solar RFP?",
      sentence:
        "This signs a tamper-evident blind-bid specification of your saved scenarios in this browser. Your street address, homeowner name, and private budget cap are strictly excluded.",
      confirm: "Seal & sign blind RFP",
      decline: "Don't seal yet",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;

      const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (status) {
        status.textContent = needsKey
          ? "Zero-key Solar Workbench above is live now. Add an Otari / OpenRouter / LLM key below to chat with the 2-agent assistant."
          : "SolarSense 2-agent assistant connected.";
      }
      if (!needsKey) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = AssistantMount.GREETING;
      }
      return booted.engine;
    } catch (error) {
      if (status) status.textContent = "The AI assistant could not load. The zero-key solar workbench above still works.";
      console.error("SolarSense runtime boot failed", error);
      return null;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const details = AssistantMount.reviewDetails(items[0].action, items[0].arguments);
      if (details.refusal) throw new Error(details.refusal);
      const content = {
        ...AssistantMount.DIALOGS[items[0].action],
        details,
        exact: `${items[0].action} on ${items[0].origin} (${items[0].effect})\n${JSON.stringify(items[0].arguments, null, 2)}`,
      };
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    document.querySelector("#ns-in")?.focus();
    return confirmed;
  }

  static async consent(info) {
    const outbound = `${info?.request || ""} ${info?.message || ""}`;
    const scan = scanOutboundForPii(outbound, App.page.getPrivateEgressTokens());
    if (!scan.allowed) {
      console.warn("SolarSense Egress PII Firewall blocked outbound peer request:", scan.violations);
      return "decline";
    }
    return AssistantMount.defaultConsent(info);
  }

  static reviewDetails(action, args) {
    if (action === "seal_rfp_specification") {
      const check = App.page.checkSealRfp(args);
      if (!check.ok) return { refusal: check.reason };
      return {
        "RFP Title": check.title,
        "Saved Scenarios": `${check.scenarioCount} scenario(s)`,
        "Summary": check.summary,
        "Board Version": `v${check.version}`,
        "Privacy Mode": "Anonymous blind-bid (address & budget cap excluded)",
      };
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    const h = document.createElement("h2");
    h.textContent = content.title;
    const p = document.createElement("p");
    p.textContent = content.sentence;
    dialog.append(h, p);
    const dl = document.createElement("dl");
    for (const [k, v] of Object.entries(content.details || {})) {
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd"); dd.textContent = String(v);
      dl.append(dt, dd);
    }
    dialog.append(dl);
    const btns = document.createElement("div");
    btns.className = "assistant-review-buttons";
    const no = document.createElement("button"); no.type = "button"; no.textContent = content.decline;
    const yes = document.createElement("button"); yes.type = "button"; yes.className = "primary"; yes.textContent = content.confirm;
    btns.append(no, yes);
    dialog.append(btns);
    let done = false;
    const finish = (ok) => { if (done) return; done = true; dialog.close(); dialog.remove(); resolve(ok); };
    yes.addEventListener("click", () => finish(true));
    no.addEventListener("click", () => finish(false));
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); finish(false); });
    document.body.append(dialog);
    dialog.showModal();
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => AssistantMount.start());
  } else {
    AssistantMount.start();
  }
}
