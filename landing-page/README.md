# Product website

Production: [T&C Clarity](https://tandc-landing-page-dsbs.vercel.app/) · [Privacy policy](https://tandc-landing-page-dsbs.vercel.app/privacy)

Static T&C Clarity landing page and dedicated privacy policy. Product imagery comes from the current store assets; deployment copies those assets rather than maintaining duplicate source images.

From the repository root:

```sh
npm run build:site
```

Output: `landing-page/dist/`. The home page is `/`; the dedicated policy is `/privacy` (or `/privacy.html` on a basic static server).

For Vercel, import the repository with **Root Directory = repository root**, not `landing-page`. The root `vercel.json` builds this site without dependency installation and serves only `landing-page/dist`. Do not change the output directory to the repository root: extension source and package files are not website build output.

For local preview, run `npm run preview:site` after building. Open `http://127.0.0.1:8787`; the helper supports `/privacy`. Stop it with Ctrl+C.

The page uses no analytics, external fonts, remote scripts, or third-party embeds. `site.js` only handles mobile navigation and accessible product screenshot tabs. The policy page works without JavaScript.

For Chrome Web Store privacy settings, use the full production `/privacy` URL. `/privayc` is a misspelling and returns 404.
