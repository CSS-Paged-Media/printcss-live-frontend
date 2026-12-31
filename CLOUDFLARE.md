# PrintCSS editor on Cloudflare

The public editor Worker `printcss-editor` serves only the apex `printcss.live/*` and uses the private `printcss-render` service. Keep the existing CloudFront CNAME proxied. The public flag and exact hostname are both required. Other hosts require Basic authentication and stay locked without a matching secret. The private configuration uses its own staging service, rate limiter and hostname. All paths run the Worker before the SPA.

## Local test

Start with the paired printcss-live-backend checkout next to this repository. Read its CLOUDFLARE.md, install the backend dependencies with `npm ci --ignore-scripts` there and confirm the local Docker base image first. Use Node 22.12+ or 24+ and Docker with amd64 support.

```sh
cp -n .dev.vars.example .dev.vars
npm ci
npm run build:staging
node --test tests/worker.test.mjs
npx wrangler@4.166.0 deploy --config wrangler.staging.jsonc --dry-run
npx wrangler@4.166.0 dev -c wrangler.staging.jsonc -c ../printcss-live-backend/wrangler.staging.jsonc --local --ip 127.0.0.1 --port 8793
```

Open http://127.0.0.1:8793/editor with local credentials printcss / local-only. Local Vite alone does not supply the Worker API. To repeat the isolated browser checks, make playwright-core, Chrome and the matching Playwright WebKit available in a test environment, then run `node tests/browser.cjs` and `node tests/browser.cjs webkit`. Run checks sequentially to avoid a busy response. The browser test allows only the reviewed sample providers in addition to the editor. To test private staging set PRINTCSS_STAGING_LOGIN to the absolute path of the private login file. For public tests leave PRINTCSS_STAGING_LOGIN unset and set PRINTCSS_TEST_PRODUCTION=1. Use PREVIEW_ONLY=1 to skip rendering. Set PDF_TEST_OUTPUT to a PDF filename to save its linked stylesheet result. Run the paired backend’s tests/stack.mjs and tests/calendar.mjs from a second shell.

## Configuration

* Leave VITE_PRINTCSS_BACKEND_URL unset in Cloudflare builds. The editor uses /api. An explicit URL remains available for running the original standalone backend.
* Provide VITE_PRIVACY_HTML and VITE_IMPRINT_HTML as trusted HTML fragments through the build environment or ignored .env.local. For a standalone build, both values are required. Both Cloudflare builds omit these pages and serve the same layout using Worker secrets at runtime. Both values are visible on the resulting site. Keep credentials out of these variables. Only the shared layout and styles belong in Git. Cloudflare serves /privacy and /imprint. For the bilingual switch, supply the German article with id="de" first and English with id="en" second, and link each to the other via the URL fragment. Run node tests/legal.cjs and node tests/legal.cjs webkit with the same browser setup. Before release, review the operator address, applicable identifiers, providers, retention and any changes to authentication or rendering. Never put secrets into VITE variables.
* The existing local Monaco changes are included. They lazy-load the editor and its workers. The preview runs document scripts inside a sandboxed frame. Browser content can still request external assets. The private PDF container stays offline. The Worker fetches approved images, stylesheets and fonts. The editor warns when the Worker reports incomplete assets. See the backend guide for approved paths and limits.
* The list of engines is fetched the first time the PDF tab opens. This request is served by the backend Worker without a container. A valid render needs a same-origin POST. The Worker rate limit is six attempts per minute per IP at a Cloudflare location, supplemented by the separate backend daily limit.

## Release and rollback

1. Confirm the target account, paid plan, renderer rights, private service binding, current CloudFront target and current DNS. Keep the signed-in AWS console available.
2. Stage the backend first. Retain the password gate on all paths. The current staging setup uses the Worker instead of a separate Cloudflare Access application. Additional identity controls can be added later. Never reuse the staging configuration as a production route.
3. Test the catalog, direct /editor visits, imported JSON, preview, all eight renderers, real sample documents including external resources, small screens and error handling. Compare resource usage after idle. Review all legal links.
4. Deploy the production editor with the apex Worker route and ensure its runtime secrets are present. Enable proxying on the existing apex CloudFront CNAME. Check TLS, editor reload, PDFs and the certificate CNAME.
5. For rollback, pause production deployments, remove the printcss.live/* Worker route and switch the existing apex CNAME to DNS only. Keep the target docsre2mg8yrz.cloudfront.net and AWS certificate-validation record in place. Verify that CloudFront answers the apex.

[Static SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) · [Service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/)

## Cloudflare Workers Builds

Connect printcss-editor to main only, disable other branches and set `npm run build:production` followed by `npm run deploy:production`. Use the same legal upload command below with `--name printcss-editor` for production. Omit the staging login secret there.

Connect the existing printcss-editor-staging Worker to the frontend repository. Set its deployment branch to staging, disable builds for other branches and set the build command to `npm run build:staging` and deploy command to `npm run deploy:staging`. Require a trusted change to staging. Never use a pull request build with deployment credentials.

The Worker uses STAGING_AUTH_SHA256 and the encrypted runtime secrets VITE_IMPRINT_HTML and VITE_PRIVACY_HTML_1 through VITE_PRIVACY_HTML_3. The private fragments stay outside Git and the build output. Ordinary deployments retain the secrets. For an update, pipe the output of `node scripts/legal-secrets.mjs /path/to/private/folder` directly to `npx --yes wrangler@4.166.0 secret bulk --name printcss-editor-staging` from this checkout. Do not log the output. The folder contains VITE_IMPRINT_HTML.html and VITE_PRIVACY_HTML.html. Check the login gate and both pages after updates.

## Production PDF checks

Use a managed Turnstile widget for printcss.live, with encrypted runtime bindings TURNSTILE_SITE_KEY and TURNSTILE_SECRET on printcss-editor. The verification endpoint exposes only the public key. The editor loads the widget on demand. A fresh token is required for every PDF submission and the Worker validates the hostname and render_pdf action before forwarding a document. Keep preview and editing available without a challenge. The email link for a daily limit response uses the public operator address in the imprint fragment.

Run `node tests/limits.cjs chrome` and `node tests/limits.cjs webkit` after building to exercise the UI with local fixtures. Automated clients may be challenged on the real site. Keep real keys out of test fixtures and use PREVIEW_ONLY=1 for unattended production browser checks. The daily limits are shared across visitors and engines and reset at midnight UTC. A busy renderer or short per-IP throttle does not represent daily exhaustion.
