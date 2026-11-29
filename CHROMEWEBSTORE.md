# Chrome Web Store submission — T&C Clarity 1.3.3

Updated: 2026-11-29. This guide describes the current source and `tc-clarity-v1.3.3.zip`. It does not indicate that any dashboard fields have been changed or that Google has approved the package.

## The host-permission review warning

The manifest requests `http://*/*` and `https://*/*` and injects its detector using `<all_urls>`. These provide automatic legal-document/acceptance detection across websites and let the reader extract policies opened on other domains. This is broad access and can cause a longer review. Accurate justification does not guarantee a shorter review or approval.

Keep this scope only while providing these features. A click-only version could use narrower/optional site access, but that would require implementation changes; removing only `host_permissions` is not a complete redesign because the static content-script matches are also broad. Do not remove permissions solely to hide a warning while leaving features dependent on them.

Before a later permissions cleanup, assess whether `activeTab` is redundant with required broad host access. This guide does not change the manifest or the extension’s behavior.

## Single purpose — paste into the dashboard

Help users understand website Terms of Service and Privacy Policies through concise, source-linked clause reviews and risk indicators.

## Host permissions justification — paste into the dashboard

T&C Clarity checks webpage URLs, headings, legal links, and visible agreement controls locally to recognize Terms of Service, Privacy Policies, and acceptance contexts on websites chosen by the user. HTTP and HTTPS website access is required because these documents are hosted on many unrelated domains. When the reader is used, the extension extracts the current legal document or reads linked policies in temporary inactive tabs, including policies on other domains. This access also supports the contextual banner and extraction fallback. The extension does not use browsing data for advertising or analytics. Gemini receives extracted legal text only when the user selects that provider and uses the reader; browser WebLLM and localhost Ollama process that text on the user’s device.

## Individual permission justifications — paste into the matching fields

| Permission | Justification |
| --- | --- |
| `storage` | Stores the user’s selected AI engine, model settings, Gemini API key if supplied, and cached document summaries/source URLs locally. Session storage holds current-tab detection state. |
| `activeTab` | Supports user-initiated access to the active page when the user opens the reader to analyze legal text. |
| `scripting` | Runs bundled text-extraction scripts in the current webpage or a linked policy’s temporary tab when the normal content-script extraction is unavailable. Also removes a stale extension banner after an extension reload. |
| `sidePanel` | Displays concise findings, original source links, and optional details beside the webpage being reviewed. |
| `offscreen` | Hosts a dedicated WebGPU inference worker independently of the popup, allowing the browser model to continue a requested review when the popup closes. |
| `unlimitedStorage` | Supports caching user-selected browser-model weights and tokenizer/configuration files, which are hundreds of megabytes, for subsequent on-device inference. Users can remove model downloads in AI settings. |

## Remote code

For the current packaged execution paths, select **No, I am not using remote code**.

Reviewer explanation:

All executable JavaScript, the WebLLM worker, and supported model WebAssembly libraries are included in the extension package. The packaged catalog resolves model WASM URLs to extension-local files. Browser-model weights, tokenizer files, and configuration are downloaded as data from the original model repositories; downloaded data is not executed as JavaScript or WASM. Gemini and Ollama return inference responses, not code that the extension executes. No scripts are imported from a CDN at runtime.

Verify the uploaded ZIP is the current build with `runtime/webllm.bundle.js`, `runtime/catalog.json`, and `runtime/wasm/*.wasm`. Do not use an older package or change the catalog to remote WASM URLs while retaining this declaration. Model weights are not a reason to answer “Yes” by themselves; executable remote JS/WASM would be.

## Data usage disclosures

Do not select “no user data” for this build. Chrome’s disclosure requirements include local processing and storage.

Declare these categories based on the current implementation:

| Category | What this extension handles |
| --- | --- |
| Website content | Page text, legal links, headings, and agreement context for local detection. Extracted policy passages and summaries for the requested reader review. Gemini receives legal text when selected; WebLLM and localhost Ollama process it locally. |
| Web history | Current webpage URLs/titles used for detection and analyzed policy/source URLs retained in local caches. This is not a complete browser-history database and the extension does not use the `history` API. Do not claim that it never handles visited URLs. |
| Authentication information | The user-provided Gemini API key, stored in extension-local storage and supplied to Google to authenticate Gemini requests. It is not collected from website login forms. Do not claim custom encryption at rest; the implementation uses `chrome.storage.local`. |

The current extension does not intentionally collect user names, payment details, health records, location, personal messages, or behavioral analytics as separate product features. It does not read input values from website forms for legal analysis. Do not add unrelated categories solely because broad host permissions exist, but re-evaluate the disclosures if the implementation starts collecting those data types or sensitive personalized page content.

The three Limited Use certifications can be selected only if they accurately describe the publisher’s actual practices: no selling/transferring data outside permitted use, no unrelated uses, and no creditworthiness/lending uses. The code contains no advertising, data-sales, or credit-decision features; publisher/business practices must also match.

## Privacy policy URL

Provide a real, publicly accessible HTTPS privacy policy whose statements match these disclosures. The old example URL in earlier guides was not verified as a published policy. Do not submit a placeholder or claim that a policy has been published merely because a local draft exists.

The policy should explain:

- Local page inspection for legal detection and contextual prompts.
- The legal text, source URLs, summaries, model settings, and API key handled by the extension.
- Browser WebLLM inference and model downloads from Hugging Face/model CDN infrastructure. Model hosts receive normal download-request metadata, not document text from the extension’s inference flow.
- Optional Gemini transmission of legal text and the API key to Google, with a link to the applicable provider terms/privacy information. Do not claim that nothing ever leaves the device.
- Localhost Ollama processing. Ollama may separately download model files when the user requests a model download.
- Temporary linked-policy tabs, which make ordinary requests to the policy-hosting websites.
- Local retention and deletion controls. Cache freshness is one hour, but expiry is not automatic physical deletion: saved summaries remain until cleared/replaced or extension data is removed.
- No extension telemetry, advertising, or sale of browsing data in the current code.
- A publisher contact method and an accurate Chrome Web Store Limited Use statement.

## Updated store description

T&C Clarity helps you understand Terms of Service and Privacy Policies with a short, source-linked review.

- Quick takeaway with risk indicators, up to three concerns, and recognizable user protections.
- Original quotations and sources available under Show details & sources.
- Browser WebLLM, Google Gemini with your own API key, or a local Ollama server.
- Browser-model download, test, selection, and removal controls.
- Contextual prompts on legal documents and visible acceptance flows; ordinary footer links stay quiet.
- Optional full review for additional clauses and linked policies.

First choose an AI engine in settings and complete Test & use this model. Browser models require a compatible WebGPU device and an initial model download. Gemini requires an API key; Ollama requires a running local server.

Quick review examines selected clauses, not every clause. Full review is optional and may take longer. Risk indicators are not a guarantee that an agreement is safe.

Website content and URLs are processed for the reader features. Gemini sends extracted legal text directly to Google when selected. Browser WebLLM and localhost Ollama process inference locally. Settings, source URLs, and cached results are stored locally. There is no extension analytics backend.

## Reviewer testing instructions

1. Open AI settings and select Browser WebLLM, Gemini, or local Ollama.
2. For a key-free route, use a WebGPU-compatible Chrome device, download SmolLM2 360M (approximately 208 MB), then complete Test & use this model. GPU initialization/download times vary. If the review device does not support WebGPU, use a working Gemini key or local Ollama installation; no successful result is simulated.
3. Visit a real legal document and open the toolbar reader. A brief keyword preview appears while AI reviews selected clauses. Expand Show details & sources to inspect the original quotations and sources.
4. Use Review all clauses (slower) to review additional sections and linked policies. Temporary reader tabs close after extraction.
5. Confirm a video/feed page with only footer policy links does not show the floating banner. Visible legal acceptance and policy documents can show contextual prompts, with per-document suppression.
6. Clear saved summaries, remove a downloaded model, or disconnect an engine in AI settings to test the data controls.

Do not advertise sample/demo assessments, interactive Q&A, universal three-second full-document analysis, zero setup, or “no data collection”; those do not describe the current build.

## Official references

- Privacy fields: https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- Minimum permissions: https://developer.chrome.com/docs/webstore/program-policies/permissions
- Review process: https://developer.chrome.com/docs/webstore/review-process
- Local-data disclosures: https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- Remote executable code: https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code

## 1.3.3 privacy disclosure update

The extension also supports user-configured OpenRouter and other chat/completions-compatible APIs, including local LM Studio. Disclose these connections in the published privacy policy before submitting this release. For cloud connections, extracted legal text is transmitted to the selected endpoint and may be processed by its upstream model providers. OpenRouter routes requests to model providers. Provider-specific privacy policies and terms apply. Model catalogs are fetched from the selected provider. API keys for those endpoints are stored in extension-local storage and sent only to the configured endpoint using bearer authentication; redirects are rejected. Local inference is performed on the device when a localhost endpoint is selected. HTTPS API connections are permitted by the extension CSP. No analytics or developer-operated relay is introduced.

Update both Website content and Authentication information explanations to cover these user-selected endpoints and keys, alongside the existing Gemini disclosure. Do not describe every configured provider as local or claim every API has been live-tested: local transport/UI fixtures validate integration, while the user must complete a real inference test with their credentials.

## Git/Vercel deployment

The repository now has a static landing page and dedicated privacy page. Import the repository into Vercel with the repository root as Root Directory. The root configuration builds and serves only `landing-page/dist`. Use the production `/privacy` URL in the dashboard; do not use the product homepage or the unrelated PromptPilot policy. Verify public access before resubmitting.
