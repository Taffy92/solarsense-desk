# SolarSense Desk

**Privacy-first rooftop solar yield, 25-year battery payback, and anonymous blind-bid RFP Open Agentic Website** built to the **Worldwide Agentic Web MVP Profile 0.3** specification for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

Browser-generated dossier signatures check content integrity. The app also checks the saved chain segment for the browser signing session and reports whether the beginning is present. These keys are self-generated and provide no external CA identity attestation.

- **Live Open Agentic Website:** https://taffy92.github.io/solarsense-desk/
- **Published Network URL:** https://taffy92.github.io/solarsense-desk/solarsense_desk
- **Action Bridge:** 4 public read-only solar physics actions (`callerOrigins: ["*"]`)
- **License:** Apache-2.0

## Highlights
1. **Zero-Key Live Solar Physics + Interactive SVG Charts:** Queries live **Open-Meteo Geocoding & Solar Radiation CORS APIs** using coarse `0.1°` grids (roughly 11 km in latitude) and renders both a 7-Day Solar Yield Bar Chart and a 25-Year Cumulative Cashflow Break-Even Curve directly in the browser.
2. **Anti-Spam Homeowner `sly_data` Vault + Active Egress PII Firewall:** Street address, homeowner name, utility bill, and budget cap stay strictly inside browser-local `sly_data` and are blocked at cross-origin egress.
3. **Ephemeral 1-Click Judge Demo + 12-Check Live MVP Profile 0.3 Self-Auditor:** Runs end-to-end without overwriting real visitor `localStorage` and verifies all 12 protocol, privacy, cryptographic, and live cross-origin peer checks in one click.
4. **ECDSA P-256 + SHA-256 Anonymous Blind-Bid Installer RFPs:** Optimistically versioned confirmation dialog seals tamper-evident JSON RFPs with interactive **1-byte tamper detection**. The export contains a coarse location grid and modeled metrics. Grid rounding alone cannot guarantee anonymity.
5. **True Multi-Origin Cross-Site Federation:** Calls **CarbonPulse Oracle** (`.run.app`) for live grid carbon intensity and **RecallDesk** (`.github.io`) for home battery/inverter safety recalls after explicit Consent Cards, while exposing 4 public read-only solar actions to any site on the web.
6. **1-Line Embeddable `<solarsense-widget>` Web Component.**
