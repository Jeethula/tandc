# Contributing to T&C Clarity

Thank you for helping improve this open-source project. Contributions can include bug reports, source-discovery cases, accessibility improvements, provider fixes, tests, documentation, and product design.

Read the [Code of Conduct](CODE_OF_CONDUCT.md) before participating. Report security vulnerabilities privately using [SECURITY.md](SECURITY.md), rather than posting credentials or exploit details in a public issue.

## Set up a development copy

Use Git, Node.js 22 or newer, and a current Chromium-based browser. Fork the repository if you do not have write access.

```sh
git clone https://github.com/YOUR-USERNAME/tandc.git
cd tandc
npm ci
git switch -c fix/describe-the-problem
npm test
npm run build
```

Replace `YOUR-USERNAME` with your fork owner. In `chrome://extensions`, enable Developer mode and load the repository root through **Load unpacked**. Reload the extension and refresh existing test pages after code changes. Rebuild the browser worker after editing its source or dependencies.

For live inference, configure an engine in settings and complete its real legal-text response test. Browser models need compatible WebGPU and a download; cloud engines need your credentials; local engines need a running server. Never commit your key or personal browser profile.

## Pick the right area

| Area | Source | Useful validation |
| --- | --- | --- |
| Detection and notifications | `lib/detect.js`, `content-script.js` | Positive legal documents, negative ordinary/search pages, dynamic acceptance contexts |
| Extraction and linked reading | `lib/extract.js`, `background.js` | Real source text, separate policies, temporary-tab cleanup, coverage warnings |
| AI and model setup | `lib/providers.js`, `lib/model-manager.js`, `runtime/` | Actual request shape, errors, response validation, setup activation |
| Reader and settings UX | `lib/ui.js`, `popup/`, `sidepanel/`, `options/` | Accessible controls, counts/filters, narrow viewports, actionable failures |
| Product website and policy | `landing-page/` | Site build, local links, responsive layout, accurate product/data claims |
| Store assets and release docs | `store-assets/`, `CHROMEWEBSTORE.md` | Current UI, correct sizes, accurate disclosure, no unsupported claims |

## Report a bug

Include the extension version, browser/OS, engine and model, steps to reproduce, expected behavior, actual behavior, and relevant error text. For detection issues, include a publicly accessible example URL and explain whether you expected a prompt, silent link discovery, or document assessment.

Remove API keys, signed-in URLs containing tokens, private agreements, and personal information from logs or screenshots. A small sanitized fixture is often more useful than a private document. Do not claim that a provider works live if only a transport fixture was tested.

For a feature request, describe the user problem, an example scenario, and the expected behavior. Keep the change aligned with the extension's agreement-reading purpose.

## Implementation expectations

- Keep extension code in the existing vanilla JavaScript modules and website code in the static HTML/CSS/JavaScript setup.
- Preserve source fidelity and make coverage limits visible. Handle negations and exceptions carefully.
- Keep quick review bounded and distinguish it from full review. Avoid increasing latency or prompting on ordinary pages without a clear reason.
- Treat webpage text as untrusted data, not model or extension instructions.
- Keep setup tests real. Explain failures instead of inventing scores or substituting an unlabeled mock result.
- Make controls keyboard accessible and provide clear focus states and useful small-screen layouts.
- Do not introduce tracking, an inference relay, new data destinations, or changed retention without corresponding product decisions and accurate privacy disclosures.
- Add focused regression tests for meaningful behavior changes. Documentation-only changes generally need link, command, and source-accuracy checks rather than new tests.

## Run the relevant checks

```sh
npm test
npm run build
npm run build:site
```

For browser integration and website interactions, configure the executable path:

```sh
TC_BROWSER_PATH='/path/to/compatible-browser' npm run test:browser
TC_BROWSER_PATH='/path/to/compatible-browser' npm run test:site
```

`playwright-core` uses an existing browser; it does not install one. The extension integration test needs unpacked-extension support. Live WebLLM tests and benchmarks also require WebGPU and can download hundreds of MB:

```sh
TC_BROWSER_PATH='/path/to/compatible-browser' npm run test:webllm
TC_BROWSER_PATH='/path/to/compatible-browser' npm run bench:quick
```

Use disposable test profiles. Test-only fixtures validate integration behavior; document actual device/provider inference results separately and state any unavailable credentials or hardware. See the [README testing guide](README.md#tests-and-validation) for details.

## Website and privacy policy

The product page is `landing-page/index.html`; the dedicated policy is `landing-page/privacy.html`. Build and preview from the repository root:

```sh
npm run build:site
npm run preview:site
```

Visit `http://127.0.0.1:8787` and `/privacy`. Generated `landing-page/dist/` stays out of Git. Store images are copied into that output by the build script; update their canonical source in `store-assets/` rather than maintaining duplicate source images.

Vercel uses the repository root and the root `vercel.json`, serving only `landing-page/dist`. Do not deploy the repository root as static output or set Vercel's Root Directory to `landing-page`.

The production policy is [tandc-landing-page-dsbs.vercel.app/privacy](https://tandc-landing-page-dsbs.vercel.app/privacy). Update policy text and store guidance whenever data processing, providers, retention, or deletion behavior changes. Keep features shown in the landing page accurate for the source version and distinguish that version from store approval status.

## Submit a pull request

1. Keep the branch and diff focused on one coherent problem.
2. Describe the trigger/problem and the resulting behavior for a reviewer who has not read your chat or issue history.
3. Explain how you validated the change, including browser/device/provider details where relevant.
4. Add screenshots for meaningful UI changes and disclose limitations or untested live providers.
5. Update relevant documentation and the changelog for user-visible behavior changes.
6. Exclude dependencies, local secrets, browser profiles, downloaded weights, temporary render files, and generated website output.

Use descriptive commit subjects such as `fix: exclude search snippets from legal detection` or `docs: clarify local model setup`. GitHub's review and CI results should be resolved before merging. Maintainers may request narrower scope or additional reproduction details.

## Release maintenance

Run `bash package-extension.sh` when extension source or runtime packaging changes. Keep the manifest/package versions aligned, verify the manifest description is at most 132 characters, and inspect the archive contents. Retain only the latest extension ZIP in the current tree; update `.gitignore`'s version exception and release-specific documentation when bumping versions.

Preserve bundled runtime and model license notices. Website-only and documentation-only changes do not require a new extension ZIP unless extension files also change. Committing or pushing a package does not publish it to the Chrome Web Store or update dashboard privacy fields.

## License

The project source is [MIT licensed](LICENSE). Submitted changes should be compatible with that license. Do not add code, imagery, or model files unless their redistribution terms permit the intended use; third-party runtime and model terms remain separate.
