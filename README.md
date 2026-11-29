<div align="center">

<img src="icons/icon-128.png" width="88" height="88" alt="T&C Clarity shield icon">

# T&C Clarity

**An open-source Chrome extension for understanding the terms before you agree.**

Short risk takeaways, original source passages, and your choice of browser, local, or cloud AI.

[Website](https://tandc-landing-page-dsbs.vercel.app/) · [Chrome Web Store](https://chromewebstore.google.com/detail/acdlbippapdgkeddmaabbgfgegahaopo) · [Privacy policy](https://tandc-landing-page-dsbs.vercel.app/privacy) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)

</div>

T&C Clarity helps you find and review website Terms of Service and Privacy Policies. Start with a compact takeaway, inspect potential concerns and useful protections, and open the original clauses for context. It is designed to help people understand agreements without presenting another wall of text.

**Current source and packaged release: 1.3.3.** Chrome Web Store availability can differ while a submission is under review. The repository and screenshots describe the source build; they do not imply that Google has approved that version.

This project is open source under the MIT License. You can inspect, run, modify, and contribute to the extension and website. Bundled runtimes and downloaded model weights have separate licenses, described below. Open-source availability does not make third-party API usage free.

## Contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Install and get started](#install-and-get-started)
- [Use the reader](#use-the-reader)
- [Choose and configure an AI engine](#choose-and-configure-an-ai-engine)
- [How it works](#how-it-works)
- [Privacy, permissions, and storage](#privacy-permissions-and-storage)
- [Run and develop locally](#run-and-develop-locally)
- [Tests and validation](#tests-and-validation)
- [Build the extension package](#build-the-extension-package)
- [Website and Vercel deployment](#website-and-vercel-deployment)
- [Troubleshooting](#troubleshooting)
- [Contribute](#contribute)
- [Project structure](#project-structure)
- [License and support](#license-and-support)

## What it does

- **Find actual agreements.** Recognize supported legal documents and visible acceptance steps. Follow a separate Terms or Privacy link when the agreement is not on the current page.
- **Keep prompts contextual.** Ordinary footer links are discovered silently. Search results, legal templates, and explainers are excluded from document assessment.
- **Start with a quick review.** Select key passages and use one model call for a short first takeaway. A full review is an optional, slower action.
- **Make findings easy to explore.** Show concern topics, useful protections when identified, finding counts, topic filters, and source-linked evidence.
- **Choose where inference runs.** Use browser WebLLM, local Ollama, Gemini, OpenRouter, or another supported chat-completions-compatible endpoint.
- **Test before activation.** Require a real legal-text response test before using a selected model. Display errors and recovery actions when assessment cannot finish.
- **Keep results useful outside the reader.** Copy a summary or export it as text from the side panel.

AI findings can be incomplete or incorrect. A low-risk indicator is not a guarantee of safety, and a quick review does not cover every clause. T&C Clarity does not provide legal advice.

## Screenshots

These are actual extension captures, with sample agreements clearly labeled. The example assessment was produced by a real browser model.

![Quick takeaway with concern and protection topics](store-assets/chrome-store-v1.3.3/01-understand-before-you-agree.jpg)

<details>
<summary>See the agreement prompt, evidence filters, and AI setup</summary>

![Contextual agreement prompt](store-assets/chrome-store-v1.3.3/02-find-the-agreement.jpg)

![Finding counts and filtered source passages](store-assets/chrome-store-v1.3.3/03-follow-the-evidence.jpg)

![Browser, local, and cloud AI choices](store-assets/chrome-store-v1.3.3/04-choose-your-ai.jpg)

</details>

## Install and get started

### Chrome Web Store

1. Open the [T&C Clarity listing](https://chromewebstore.google.com/detail/acdlbippapdgkeddmaabbgfgegahaopo) and install the available version.
2. Pin the extension to your browser toolbar if you want easy access.
3. Open its AI settings, choose an engine, and complete **Test & use this model**.
4. Open a website's actual Terms or Privacy page, or use the reader from a page linking to those documents.

### Try the latest source package

No Node.js installation is needed just to load the existing package.

1. Download [tc-clarity-v1.3.3.zip](https://github.com/Jeethula/tandc/raw/refs/heads/main/tc-clarity-v1.3.3.zip).
2. Extract the ZIP into a folder you intend to keep.
3. Open `chrome://extensions`, enable **Developer mode**, and select **Load unpacked**.
4. Select the extracted folder containing `manifest.json`.
5. Open AI settings and configure an engine.

The extension declares Chrome 116 as its minimum version. Browser-model execution additionally needs compatible WebGPU hardware and driver support; meeting the Chrome minimum alone does not guarantee that a model can run. A current Chrome or compatible Chromium-based browser is recommended. Firefox and Safari are not supported by this Manifest V3/Chrome side-panel build.

## Use the reader

### Read a policy or follow its link

- On a supported legal page or visible acceptance step, a contextual banner can offer **Read terms**.
- On an ordinary website, footer legal links stay quiet. Open the toolbar popup or side panel to ask the reader to find an agreement.
- If the agreement is a separate page, the reader can open it in a temporary inactive tab. The originating page stays open, and reader-created tabs close after the attempt.
- After setup, opening the reader can automatically begin analysis. A separate summarize click is not required every time.

### Understand the result

| Result element | Meaning |
| --- | --- |
| Quick takeaway | AI review of selected passages; not a full assessment of the agreement |
| High / Medium / Low risk | Model-derived indicator based on the passages supplied to it; not a legal verdict |
| Worth checking | Potential concerns found by the model; the heading is a UI label, not a fixed list of findings |
| Useful protections | Recognizable user protections, when identified in the text |
| Topic badge and count | Click to open findings related to that topic |
| Show details & sources | Review quoted passages, topic filters, source links, and coverage information |
| Needs review / Not assessed | The available output does not support a rating; inspect the explanation and recovery action |

Compact descriptions use shortening rules based on the findings. The underlying passages remain available for context. A topic count counts findings, not independently established legal violations.

Use **Review all clauses (slower)** for the optional full review. It can take minutes, particularly with a small local model or long documents. Check warnings for unreadable or additional documents. Refresh the reader after changing pages or when you want to retry. In the side panel, **Copy Summary** and **Export Text** let you save a review; exported files are under your control and are not deleted by clearing extension storage.

## Choose and configure an AI engine

| Engine | What you need | Where document inference runs |
| --- | --- | --- |
| Browser WebLLM | Supported WebGPU device, initial model download, passing test | In the browser |
| Local Ollama | Running localhost server and an installed model | Your configured local server |
| Gemini | Your API key and an available generation model | Google Gemini API |
| OpenRouter / compatible API | A provider endpoint, model ID, and credentials where required | Selected endpoint and any upstream model providers |

### Browser WebLLM: no API key

1. Select **In your browser** in AI settings.
2. Check the device and cache status.
3. Choose a supported model and select **Download & cache**.
4. Wait for the download and model initialization to finish.
5. Run **Test model**, inspect the result, and select **Use this model**. **Test & use this model** can perform the test as part of activation.

The packaged catalog currently includes these models:

| Model | Approximate download | Catalog GPU memory estimate |
| --- | ---: | ---: |
| SmolLM2 360M, 4-bit | 208 MB | 376 MB |
| Qwen 2.5 0.5B, 4-bit | 290 MB | 945 MB |
| Llama 3.2 1B, 4-bit | 705 MB | 879 MB |
| Qwen 2.5 1.5B, 4-bit | 881 MB | 1,630 MB |

Sizes are rounded from [runtime/catalog.json](runtime/catalog.json). Download figures include weights, tokenizer, and configuration; GPU memory estimates are a separate requirement and actual usage varies. Extension runtime files are bundled in the ZIP and are not included in those model-download figures. The compact-only filter shows options below 300 decimal MB.

Models remain cached until removed or cleared by browser storage management. Retry an interrupted download to reuse completed files. **Remove** deletes cached model files; **Release GPU memory** unloads a model while keeping its downloads. Small models can miss legal meaning or exceptions, even after passing the setup test.

### Local Ollama

1. Install and start [Ollama](https://ollama.com/).
2. Select **Local Ollama** and enter your server address, usually `http://localhost:11434`.
3. Select **Connect & refresh** to list installed models.
4. Select an installed model, download a registry model through the UI, or enter an exact installed model name manually if discovery fails.
5. Complete the real response test, then activate the model.

Only localhost addresses are accepted by the Ollama integration. If Ollama blocks the extension, set `OLLAMA_ORIGINS` to the exact extension origin displayed in settings and restart the server. Your installed extension ID can differ from the development ID. Follow [Ollama's environment configuration instructions](https://docs.ollama.com/faq) for your operating system.

**Remove from Ollama** deletes a model from that server and affects other apps using it. A localhost endpoint can still use separately configured cloud-backed software; check the server's own behavior if you require fully local processing.

### Gemini

1. Select **Gemini API** and enter your own API key.
2. Select **Load available models** to retrieve the model catalog, then choose a generation model from the visible picker.
3. If discovery fails, enter the exact model ID manually and run the test.
4. Activate only after the real assessment test succeeds.

Catalog visibility does not guarantee that your key has generation access, quota, or billing enabled for every model. Gemini receives extracted legal text when selected. Provider account terms and charges apply.

### OpenRouter, other providers, and LM Studio

Select **OpenRouter & other APIs**, choose a preset, and supply its connection details. Supported presets include OpenRouter, OpenAI, Groq, DeepSeek, Mistral, Together AI, and local LM Studio. You can also configure a custom compatible endpoint.

- Enter the **API base URL**, including its API version path where applicable. Do not paste the complete `/chat/completions` route into the base field.
- Hosted endpoints must use HTTPS. HTTP is supported for localhost servers.
- Enter the provider's API key where required. Local servers may not need a key.
- Load the model catalog or type an exact model ID. A listed model may not be available to your account or suitable for text assessment.
- Run the legal-text response test before activation. Unsupported, truncated, or incomplete responses are rejected.

The adapter uses the chat-completions protocol. It is not a native implementation of every provider API: Anthropic Messages and Azure-specific APIs require a compatible gateway. OpenRouter may route legal text to the upstream provider serving your chosen model. Retention, training-related controls, quotas, and usage costs depend on your provider and account configuration.

## How it works

```mermaid
flowchart TD
    A[Current page] --> B[Local legal-page and acceptance detection]
    B --> C[Open the configured reader]
    C --> D[Extract current agreement or follow policy links]
    D --> E{Review mode}
    E -->|Quick| F[Select bounded key passages]
    E -->|Full| G[Split available documents into sections]
    F --> H[Selected AI engine]
    G --> H
    H --> I[Validate and combine findings]
    I --> J[Short takeaway, topic filters, and sources]
    H -->|Failure| K[Explain failure and label unassessed preview]
```

### Detection and source discovery

[lib/detect.js](lib/detect.js) distinguishes legal documents from pages merely mentioning terms. It examines visible headings, document prose, URLs, legal links, and acceptance context. Search queries and snippets are not treated as agreements. Detection is re-evaluated as supported dynamic pages, dialogs, and acceptance controls change.

[lib/extract.js](lib/extract.js) extracts readable text and removes common navigation, hidden elements, and extension UI. The worker can follow relative links, external policy domains, and one additional level of legal-directory links. It does not crawl the whole site or guess every possible policy URL.

### Quick and full reviews

- **Quick:** [lib/quick-review.js](lib/quick-review.js) ranks passages locally, selects at most six passages within an approximately 1,800-character budget, and uses one provider call. Selection itself is not an AI risk assessment. Quick mode reads one agreement and attempts at most three links if necessary to find it.
- **Full:** the reader attempts at most five links and reads at most three documents, prioritizing distinct policy kinds. The text is split into bounded sections for the selected provider; section results are combined. This can require many model calls and be substantially slower.
- **Browser model:** the compact inference path classifies source sentences into topics and effects, validates the labels, and retains original source passages. Explicit clause guards help avoid known small-model reversals around negations, refunds, cancellation, and arbitration. This does not eliminate model errors.
- **Cloud/Ollama:** the selected provider generates structured assessment JSON, which must pass validation before use.

### Jobs, caching, and UI

[background.js](background.js) coordinates per-tab work so closing the popup does not immediately abandon a requested job. Identical concurrent requests share work. Cached results are associated with the page identity, analysis version, mode, and provider revision; they are treated as fresh for one hour. Freshness expiry does not physically delete the stored record.

[lib/ui.js](lib/ui.js) renders compact findings, counts, topic filters, sources, and recovery actions. If AI fails, a keyword scan may be shown with an explicit unassessed label. It is not presented as a successful AI assessment.

## Privacy, permissions, and storage

Read the public [Privacy Policy for T&C Clarity](https://tandc-landing-page-dsbs.vercel.app/privacy) for the complete disclosure.

| Data or action | Handling |
| --- | --- |
| Detection | Page content, current URLs/titles, legal links, and acceptance labels are processed locally |
| Browser inference | Document text is processed in the browser; model downloads contact Hugging Face/model-delivery infrastructure |
| Local inference | Extracted text is sent to the configured localhost server; separately installed software has its own data practices |
| Cloud inference | Extracted legal text goes to the selected provider; full-review prompts can include source titles and URLs |
| Linked documents | Temporary tabs make normal website requests and can use existing browser cookies or sessions |
| Local storage | API keys, settings, review records, source metadata, model-operation state, and browser model caches remain in browser-managed storage |
| Support | The developer receives information you deliberately send in a support message |

There is no developer-operated advertising, behavioral analytics, or inference relay in this code. Keys use `chrome.storage.local`; the extension does not add custom encryption at rest. Providers and hosting platforms may retain their own normal request logs under their policies.

The manifest requests broad HTTP/HTTPS access so automatic detection and linked-policy reading can work across unrelated sites. It also uses storage, active-tab/script execution, side-panel, offscreen-worker, and model-cache-related permissions. Broad host access may increase Chrome Web Store review time. The extension does not use Chrome's browser-history API, but it does handle current page URLs and cached source URLs.

To manage data, use **Clear saved summaries**, **Disconnect active engine**, and the model library's **Remove** controls. Disconnecting the active engine does not necessarily remove credentials retained from previous engine choices. For a complete reset, clear browser-managed extension data or uninstall the extension. External Ollama model files, provider-side records, and copied/exported summaries must be managed separately.

## Run and develop locally

### Prerequisites

- Git and Node.js **22 or newer**; npm is used with the committed lockfile.
- A current Chromium-based browser for extension and UI checks.
- A suitable engine for live inference: compatible WebGPU plus downloads, a local server, or your own cloud credentials.

### Clone and install

```sh
git clone https://github.com/Jeethula/tandc.git
cd tandc
npm ci
npm test
npm run build
```

Open `chrome://extensions`, enable Developer mode, and load the repository root as an unpacked extension. A fresh clone includes bundled runtime files, so loading the checked-in source does not require downloading model weights in advance.

After changing extension code, reload it in `chrome://extensions` and refresh the page being tested. Content scripts already loaded into open tabs may otherwise keep old code. Rebuild after changes to the browser-model worker or its bundled dependencies.

### Common commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install exact dependencies from the lockfile |
| `npm test` | Run automated extension regression tests |
| `npm run build` | Bundle WebLLM and prepare/verify packaged WASM libraries and model catalog |
| `npm run build:site` | Generate the static website in `landing-page/dist/` |
| `npm run preview:site` | Serve the built website at `http://127.0.0.1:8787`, including `/privacy` |
| `npm run test:browser` | Run extension browser integration checks with a configured browser executable |
| `npm run test:site` | Build and run responsive website/browser interaction checks |
| `npm run test:webllm` | Download and test actual browser-model inference and management |
| `npm run bench:quick` | Benchmark actual quick-review execution on the benchmark document |
| `bash package-extension.sh` | Build and replace the current extension ZIP |

## Tests and validation

### Automated regressions

```sh
npm test
```

Tests cover detection, linked policies, extraction, notification context, cache identities, provider transports and errors, response validation, review bounds, and filtered evidence. They do not require production API credentials.

### Browser checks

The browser scripts use `playwright-core`; it does not automatically install a browser. Set `TC_BROWSER_PATH` to your installed Brave or Chromium executable. The extension check needs a browser that supports loading unpacked extensions through its launch flags.

For example, on macOS with Brave:

```sh
TC_BROWSER_PATH='/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' npm run test:browser
TC_BROWSER_PATH='/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' npm run test:site
```

On Linux or Windows, use the corresponding executable path and your shell's environment-variable syntax. The website check has a macOS Brave fallback, but setting the path explicitly makes the requirement clear.

The extension browser regression uses disposable local HTTP fixtures to check integration, linked reading, settings activation, and genuine failure handling. The website check covers desktop/mobile widths, menu behavior, keyboard-accessible screenshot tabs, FAQ expansion, local links, and the policy route. These fixtures are test infrastructure, not production assessment results.

### Live browser-model tests

```sh
TC_BROWSER_PATH='/path/to/compatible-browser' npm run test:webllm
TC_BROWSER_PATH='/path/to/compatible-browser' npm run bench:quick
```

These commands can download hundreds of MB and require working WebGPU. The live test exercises real inference, setup, page analysis, and model removal. The benchmark also fetches an external policy. Use disposable test browser profiles; never point test tooling at your personal profile.

A configured test-profile path must satisfy the dedicated-profile marker checks in the live test. Cloud inference must be tested separately with your own credentials; transport fixtures do not establish that a paid API or every provider model works live.

CI runs the automated regressions, runtime build, website build, and release/deployment metadata checks. Browser and live GPU tests have additional local requirements and are not the default CI checks.

## Build the extension package

```sh
bash package-extension.sh
```

The script rebuilds the browser runtime and creates `tc-clarity-v1.3.3.zip` using the manifest version. It packages extension files only, excluding the website, tests, dependencies, and store artwork. Model weights are downloaded separately on user request.

Only the current extension submission ZIP is retained in the repository. When preparing a new release:

1. Keep `manifest.json`, `package.json`, and the root package-lock version aligned.
2. Keep the manifest description within Chrome's **132-character** limit.
3. Update release-specific documentation, versioned references, store artwork where necessary, and the current ZIP exception in `.gitignore`.
4. Rebuild and test the source, then regenerate the package and check the files inside it.
5. Remove the superseded release ZIP from the current tree; earlier versions remain recoverable from Git history.
6. Keep the public policy, website, listing text, and dashboard data declarations aligned with the implementation.

Packaging or pushing Git does not submit or approve a Chrome Web Store release. See [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md) for submission guidance and [CHANGELOG.md](CHANGELOG.md) for source history.

## Website and Vercel deployment

**Live site:** https://tandc-landing-page-dsbs.vercel.app/

**Direct privacy policy:** https://tandc-landing-page-dsbs.vercel.app/privacy

The correct path is **`/privacy`**. The misspelling `/privayc` is not a route in this project.

The website is static HTML/CSS/JavaScript. `landing-page/index.html` is the product page and `landing-page/privacy.html` is the dedicated policy. Local navigation and screenshot tabs use a small script; the policy works without JavaScript. There are no website analytics, external fonts, remote scripts, or third-party embeds in the source.

### Local website preview

```sh
npm run build:site
npm run preview:site
```

Open `http://127.0.0.1:8787` and `http://127.0.0.1:8787/privacy`. Stop the preview with Ctrl+C. Current store images and icons are copied into generated output during the build; they have one canonical source location in Git.

### Deploy from GitHub

1. Import [Jeethula/tandc](https://github.com/Jeethula/tandc) into Vercel.
2. Keep **Root Directory at the repository root**; do not set it to `landing-page`.
3. Use the root [vercel.json](vercel.json): Framework Other, dependency installation skipped, build command `node scripts/build-site.mjs`, output directory `landing-page/dist`.
4. Deploy publicly and verify both `/` and `/privacy` in a private/incognito window without deployment protection.
5. Use the full production **`/privacy` URL** in Chrome Developer Dashboard → Privacy practices → Privacy policy URL.

Only `landing-page/dist` is website output. Do not serve the repository root as the public output directory. If you change the production domain or data practices, update the README, policy, and dashboard URL as appropriate. Vercel can process normal hosting-request metadata under its policies; the policy explains that separately from extension inference.

See [landing-page/README.md](landing-page/README.md) for website source details.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| No prompt on a normal browsing page | Footer-only links intentionally stay quiet. Open the toolbar reader to discover linked agreements. |
| A real policy is not detected | Open the actual document, wait for rendering, check site permissions, and retry. Report a public example URL and expected behavior. |
| A search result looks like an agreement | Search pages should be excluded. Confirm the installed version, reload the extension and webpage, and report a reproducible case. |
| Old UI or behavior after a code change | Reload the unpacked extension and refresh the existing webpage. Rebuild the worker if its source changed. |
| WebGPU unavailable | Check browser/hardware support and hardware acceleration; restart the browser or choose a local/server API engine. |
| Model download interrupted | Retry to reuse completed files. Check network and disk space; clear a partial download if needed. |
| Ollama connection refused or blocked | Start the server, verify its localhost port, and follow the exact-origin `OLLAMA_ORIGINS` guidance shown in settings. |
| Model list fails or is empty | Verify credentials and endpoint. Enter an exact model ID manually and test actual inference. |
| API authentication, quota, credits, or model errors | Read the provider's returned message and check your key's access, billing, and limits. |
| Needs review / Not assessed | Read the explanation. Repair the AI connection or choose another model and retry; no completed risk rating is implied. |
| Long review takes minutes | Use Quick review first. Full review may process many sections; first browser-model use also needs download and initialization. |
| Policy URL rejected or unavailable | Use the dedicated `/privacy` URL, verify public access, and ensure the policy accurately describes T&C Clarity. |

English legal labels and URL patterns are the primary discovery signals. Regional agreements, authentication, PDFs, image-only content, inaccessible frames, and closed shadow roots can limit coverage. The reader reports available coverage; it does not guarantee every linked document or clause was reviewed.

## Contribute

Contributions are welcome: reproducible bug reports, detection cases, accessibility improvements, clearer UX/copy, documentation, tests, and provider compatibility fixes.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
2. Fork the repository or create an appropriately scoped branch.
3. Reproduce the problem or describe the proposed behavior before making the change.
4. Keep changes focused and run the checks relevant to the behavior you changed.
5. Update documentation, product text, and privacy disclosures when behavior or data handling changes.
6. Open a pull request explaining the problem, resulting behavior, validation, and limitations.

For bug reports, include your browser/OS, extension version, engine/model, steps to reproduce, expected result, and a public example URL when possible. Redact API keys, private documents, and personal details. Report vulnerabilities privately using [SECURITY.md](SECURITY.md).

Useful areas for contributions include reducing false detections without hiding real agreements, improving source fidelity and negation handling, accessible topic filtering, and reproducible device/provider compatibility results. Avoid fabricated risk outputs, unverified performance claims, and testimonials presented as real users.

## Project structure

```text
.github/workflows/ci.yml             Automated build and validation
background.js                       Per-tab analysis, linked-document reading, jobs
content-script.js                   Live detection, agreement prompts, page inspection
manifest.json                       Chrome permissions and extension metadata
lib/
  detect.js / extract.js             Detection and readable source extraction
  quick-review.js                    Bounded passage selection
  model-manager.js / providers.js    Provider operations, tests, setup, and inference
  gemini.js                         API helpers, parsing, and keyword preview
  analysis.js / ui.js / surface.css  Cache identity and shared reader UI
popup/ / sidepanel/ / options/       Extension interfaces
icons/                              Manifest icons
runtime/                            Browser worker, bundle, WASM, catalog, licenses
scripts/
  build-webllm.mjs                   Reproducible browser runtime build
  build-site.mjs                     Dependency-free static site build
  preview-site.mjs                   Local website server
landing-page/                       Product site and dedicated privacy policy
  dist/                             Generated website output; ignored by Git
store-assets/chrome-store-v1.3.3/     Current screenshots, store icon, listing copy
tests/                              Unit, integration, website, GPU, benchmark checks
package-extension.sh                Current extension ZIP packaging
vercel.json                         Website build/output and headers
tc-clarity-v1.3.3.zip                Latest extension submission package
```

Dependencies, local secrets, browser profiles, downloaded model weights, and temporary render files do not belong in Git. Generated browser runtime files are intentionally checked in so a fresh clone can be loaded as an unpacked extension. Git attributes mark bundled/vendor output to keep reviews readable.

## License and support

The extension and website source are available under the [MIT License](LICENSE). Preserve the applicable copyright and permission notices when redistributing. WebLLM, other bundled runtime components, and downloaded model weights have separate terms; review [THIRD_PARTY_NOTICES.txt](runtime/THIRD_PARTY_NOTICES.txt) and each model's license. In particular, do not assume the extension's MIT License also licenses every model's weights.

- **Source and pull requests:** [github.com/Jeethula/tandc](https://github.com/Jeethula/tandc)
- **Bug reports and feature requests:** [GitHub Issues](https://github.com/Jeethula/tandc/issues)
- **Private security reports:** [SECURITY.md](SECURITY.md)
- **Privacy and support:** [jeeththenthar@gmail.com](mailto:jeeththenthar@gmail.com)
- **Live website:** [tandc-landing-page-dsbs.vercel.app](https://tandc-landing-page-dsbs.vercel.app/)
- **Privacy policy:** [tandc-landing-page-dsbs.vercel.app/privacy](https://tandc-landing-page-dsbs.vercel.app/privacy)
