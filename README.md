# T&C Clarity

Chrome extension for finding and reviewing website Terms of Service and Privacy Policies. The current source and packaged release are **1.3.3**.

## Latest extension package

Download [tc-clarity-v1.3.3.zip](tc-clarity-v1.3.3.zip) for the Chrome Web Store submission. This is the only extension release ZIP retained in the repository. It includes the corrected 117-character manifest description, matching green shield icons, and bundled WebLLM JavaScript and WASM runtimes. Model weights are downloaded separately when requested.

Publishing this repository does not publish the extension or change the Chrome Web Store privacy-policy URL.

## Deploy the website on Vercel

The current [landing page](landing-page/index.html) and [dedicated privacy policy](landing-page/privacy.html) deploy together. They replace the earlier React marketing page, which remains available in Git history.

1. Import this GitHub repository into Vercel.
2. Keep **Root Directory at the repository root**. Do not select `landing-page`.
3. The root `vercel.json` selects **Other**, skips dependency installation, runs `node scripts/build-site.mjs`, and publishes only `landing-page/dist`.
4. Deploy to a public production URL. Verify the home page and `/privacy` in an incognito window without deployment protection.
5. Paste `https://YOUR-PRODUCTION-DOMAIN/privacy` into **Chrome Developer Dashboard → Privacy practices → Privacy policy URL**, save, and resubmit. This is a format example, not an already published URL.

Build the website locally with `npm run build:site`. Source screenshots remain in `store-assets`; the build copies them into the generated output. No framework installation, analytics, external fonts, or backend is needed. JavaScript only handles the mobile menu and product screenshot tabs; the privacy policy works without JavaScript.

The website describes source release 1.3.3 and notes that the store version may differ during review. It does not claim the update is already approved.

## Run the extension locally

Use Node.js 22 or newer for development.

```sh
npm ci
npm test
npm run build
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select this repository's root directory. A fresh clone includes the bundled runtime files needed to load the extension. Rebuilding may download missing model runtime files and verify model download sizes from their original hosts.

In AI settings, choose an engine and complete its real response test before use:

| Engine | Setup | Document processing |
| --- | --- | --- |
| Browser WebLLM | Compatible WebGPU device; download and cache a supported model | Inference in the browser |
| Local Ollama | Running localhost server and an installed model | Configured local server |
| Gemini | Your API key and an available model | Google Gemini API |
| OpenRouter / compatible API | Provider preset or custom HTTPS/localhost endpoint; key where required | Configured endpoint and any upstream model providers |

Compatible API presets include OpenRouter, OpenAI, Groq, DeepSeek, Mistral, Together AI, and local LM Studio. Native proprietary APIs such as Anthropic Messages and Azure-specific endpoints require a compatible gateway. Catalog discovery does not guarantee model access or quality; activation requires a passing inference test.

## Reader behavior

- Recognizes legal documents and visible acceptance contexts. Ordinary footer links are discovered silently. Search results and policy templates/explainers are excluded from document assessment.
- Reads the current agreement or follows separate linked policies in temporary inactive tabs. It does not navigate away from the user's originating page.
- Quick review selects at most six short passages and uses one model call. It is a partial review, not a full assessment of every clause.
- Full review is optional and may take minutes. It attempts at most five links and reads at most three documents, prioritizing distinct policy kinds. Blocked, inaccessible, or additional documents are reported as coverage limitations.
- The compact card shows concern topics and useful protections when identified. Topic counts and clickable filters reveal related findings and source passages.
- Failed AI calls are labeled and explained. Any keyword preview is marked as unassessed and is not a fabricated AI result.

Automatic reading, source discovery, English detection patterns, browser permissions, regional pages, login requirements, PDF/image-only documents, and closed shadow DOM can limit coverage. AI findings can be incorrect. Check the original source; the extension does not provide legal advice or guarantee safety.

## Privacy and storage

Detection processes page content and URLs locally. Opening the configured reader can automatically start analysis. Cloud engines receive extracted legal text; full-review prompts can also contain source URLs and titles. Browser WebLLM and localhost engines run inference on the device, while model downloads and linked-policy visits still use the network.

API keys, engine settings, source metadata, summaries, and operation state are stored in browser-managed extension storage. No custom encryption at rest is provided. Cached summaries are fresh for one hour, but that does not automatically delete them. AI settings provide controls to clear summaries, disconnect the active engine, remove browser models, and manage Ollama models. For a complete reset, clear extension data or uninstall; external model files and exports are separate.

There is no developer-operated analytics, advertising, or inference relay in this code. Provider terms and data practices apply to configured endpoints. See the [privacy policy](landing-page/privacy.html) and [Chrome Web Store submission notes](CHROMEWEBSTORE.md).

## Build and checks

```sh
npm test
npm run build
bash package-extension.sh
```

`package-extension.sh` rebuilds the browser runtime and replaces the current version's ZIP. Keep only the latest version's ZIP when bumping releases.

Optional browser and live-model checks:

```sh
TC_BROWSER_PATH='/path/to/chromium' npm run test:browser
TC_BROWSER_PATH='/path/to/chromium' npm run test:webllm
TC_BROWSER_PATH='/path/to/chromium' npm run bench:quick
```

The browser regression uses local HTTP fixtures for deterministic integration and failure checks. Live WebLLM tests download actual model weights and run actual inference; cloud models require your own credentials. Automated fixtures are not production assessment results.

## Repository layout

```text
background.js / content-script.js    Extension orchestration and page detection
manifest.json                       Extension metadata and permissions
lib/                                Detection, extraction, providers, review, UI
popup/ / sidepanel/ / options/       Extension interfaces
icons/                              Manifest icons
runtime/                            Browser worker, bundled runtime, licenses, WASM
scripts/build-webllm.mjs             Reproducible browser-runtime build
landing-page/                       Static product site and dedicated privacy page
vercel.json                         Vercel build/output configuration
scripts/build-site.mjs              Dependency-free site build
store-assets/chrome-store-v1.3.3/     Latest store screenshots, icon, and listing copy
tests/                              Automated, browser, and live-model checks
tc-clarity-v1.3.3.zip                Latest extension submission package
```

See [CHANGELOG.md](CHANGELOG.md) for the source release history.

[MIT License](LICENSE). Browser runtimes and model weights have their own licenses; see [runtime/THIRD_PARTY_NOTICES.txt](runtime/THIRD_PARTY_NOTICES.txt).
