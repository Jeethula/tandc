# Contributing to T&C Clarity

Use Node.js 22 or newer and a current Chromium-based browser (Chrome 116 minimum for the extension).

```sh
npm ci
npm test
npm run build
```

Load the repository root through `chrome://extensions` → Developer mode → Load unpacked. Configure an AI engine and complete its real legal-text response test. Browser models require compatible WebGPU and a download; cloud providers require credentials; Ollama requires a running local server.

Keep extension code in the existing vanilla JavaScript modules. The privacy-policy website is the standalone `landing-page/privacy.html`; it has no framework or build step. Deploy only that directory on Vercel.

Use branches such as `codex/describe-the-change`. Run checks relevant to your change. Browser/live-model test commands and their requirements are documented in README.md. Do not commit API keys, personal browser profiles, downloaded model weights, temporary captures, or dependency directories.

Maintain accurate source-linked findings, clear coverage limits, and explicit labeling of unassessed previews. Do not add tracking or an inference relay without corresponding product decisions and privacy disclosures. When changing data handling, update the privacy policy and Chrome Web Store notes.

Before a release, run `bash package-extension.sh`, validate the manifest description limit, and retain only the latest extension release ZIP. Keep current listing images and icons under `store-assets/`. Do not claim cloud inference was tested without using a real provider.

See CODE_OF_CONDUCT.md and SECURITY.md for conduct and private vulnerability reporting.

The static website lives in `landing-page/`. Build it with `npm run build:site`; generated `landing-page/dist/` stays out of Git. Keep product claims and privacy disclosures aligned with the current extension.
