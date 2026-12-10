/**
 * 12-Check Open Agentic Web MVP Profile 0.3 Conformance & Security Self-Auditor
 * for SolarSense Desk. Runs 100% deterministically in the browser with zero AI key.
 */
import { scanOutboundForPii } from "./solar-engine.js";
import { DossierSigner } from "./crypto-receipt.js";

export async function runMvp03SelfAudit(baseUrl = new URL("../", import.meta.url).href) {
  const checks = [];
  const push = (id, name, pass, detail) => checks.push({ id, name, pass: Boolean(pass), detail });

  let manifest = null;
  try {
    const r = await fetch(new URL("agent-manifest.json", baseUrl));
    manifest = r.ok ? await r.json() : null;
    push("OAW-01", "Published agent-manifest.json (HTTP 200)", manifest?.networks?.[0]?.name === "solarsense_desk", manifest ? `network=${manifest.networks[0].name}` : `HTTP ${r.status}`);
  } catch (e) { push("OAW-01", "Published agent-manifest.json", false, e.message); }

  try {
    const r = await fetch(new URL("solarsense_desk.network.json", baseUrl));
    const net = r.ok ? await r.json() : null;
    push("OAW-02", "Compiled portable Neuro SAN network JSON", net?.tools?.length === 2, net ? `${net.tools.length} agents (${net.tools.map((t) => t.name).join(", ")})` : `HTTP ${r.status}`);
  } catch (e) { push("OAW-02", "Compiled portable Neuro SAN network JSON", false, e.message); }

  try {
    const r = await fetch(new URL(".well-known/nsdeploy.json", baseUrl));
    push("OAW-03", ".well-known/nsdeploy.json discovery artifact", r.ok, `HTTP ${r.status}`);
  } catch (e) { push("OAW-03", ".well-known/nsdeploy.json", false, e.message); }

  try {
    const [bHtml, bMan] = await Promise.all([
      fetch(new URL("bridge/action-bridge.html", baseUrl)),
      fetch(new URL("bridge/agent-manifest.json", baseUrl)),
    ]);
    push("OAW-04", "Action Bridge artifacts (bridge HTML + manifest)", bHtml.ok && bMan.ok, `html=${bHtml.status}, manifest=${bMan.status}`);
  } catch (e) { push("OAW-04", "Action Bridge artifacts", false, e.message); }

  push(
    "OAW-05",
    "Closed peer_policy allowlist (2 distinct external origins)",
    manifest?.peer_policy?.mode === "closed" && (manifest?.allowed_peers || []).length >= 2,
    `allowed_peers=${(manifest?.allowed_peers || []).join(", ")}`
  );

  push(
    "OAW-06",
    "Visitor-controlled BYOK & Otari router declaration",
    Boolean(manifest?.deployment?.direct_byok && manifest?.llm_router?.base_url),
    `router=${manifest?.llm_router?.base_url}`
  );

  const piiAddr = scanOutboundForPii("Quote solar for 742 Evergreen Terrace and bob@example.com", ["Bob"]);
  const piiClean = scanOutboundForPii("Check grid carbon intensity for US-West region", ["Bob"]);
  push(
    "SEC-07",
    "Active Egress PII Firewall blocks street addresses, emails & names",
    !piiAddr.allowed && piiClean.allowed,
    `blocked=[${piiAddr.violations.join(", ")}], clean_allowed=${piiClean.allowed}`
  );

  const signer = new DossierSigner();
  const sealed = await signer.seal({ probe: "solarsense-audit", kw: 6 });
  const ok = await DossierSigner.verify(sealed);
  push("SEC-08", "Web Crypto ECDSA P-256 + SHA-256 RFP signature", ok.valid, `alg=${sealed.algorithm}, sha256=${sealed.contentHash.slice(0, 14)}…`);

  const tampered = structuredClone(sealed);
  tampered.payload.kw = 7;
  const fail = await DossierSigner.verify(tampered);
  push("SEC-09", "1-Byte Tamper Detection (fail-closed cryptographic check)", !fail.valid, fail.reason || "Tamper caught");

  try {
    const r = await fetch("https://carbonpulse-oracle-262249810904.us-central1.run.app/agent-manifest.json");
    push("PEER-10", "Live Cross-Origin Peer #1 (CarbonPulse Oracle .run.app)", r.ok, `HTTP ${r.status}`);
  } catch (e) { push("PEER-10", "Live Cross-Origin Peer #1 (CarbonPulse Oracle)", false, e.message); }

  try {
    const r = await fetch("https://webinstudio-plugins.github.io/recalldesk/agent-manifest.json");
    push("PEER-11", "Live Cross-Origin Peer #2 (RecallDesk)", r.ok, `HTTP ${r.status}`);
  } catch (e) { push("PEER-11", "Live Cross-Origin Peer #2 (RecallDesk)", false, e.message); }

  try {
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=37.8&longitude=-122.4&daily=shortwave_radiation_sum&timezone=auto");
    push("DATA-12", "Live Open-Meteo Solar Irradiance CORS API", r.ok, `HTTP ${r.status}`);
  } catch (e) { push("DATA-12", "Live Open-Meteo Solar Irradiance CORS API", false, e.message); }

  const passed = checks.filter((c) => c.pass).length;
  return { ok: passed === checks.length, passed, total: checks.length, checks };
}
