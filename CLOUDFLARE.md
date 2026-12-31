# PrintCSS editor on Cloudflare

The static Vite build uses Workers Static Assets with SPA routing for /editor. All paths run the Worker first. It verifies HTTP Basic credentials before serving the assets or forwarding /api calls. The service binding PDF points to printcss-render-staging in the same Cloudflare account. The only configured domain is staging.printcss.live. The staging Worker is locked if its STAGING_AUTH_SHA256 secret is missing. It is the lowercase hexadecimal SHA-256 digest of the complete Basic Authorization header, including the Basic prefix and space. Never reuse the local test login on a deployed Worker.

## Local test

Start with the paired printcss-live-backend checkout next to this repository. Read its CLOUDFLARE.md, install the backend dependencies with `npm ci --ignore-scripts` there and confirm the local Docker base image first. Use Node 22.12+ or 24+ and Docker with amd64 support.

```sh
cp -n .dev.vars.example .dev.vars
npm ci
npm run build
node --test tests/worker.test.mjs
npx wrangler@4.166.0 deploy --dry-run
npx wrangler@4.166.0 dev -c wrangler.jsonc -c ../printcss-live-backend/wrangler.jsonc --local --ip 127.0.0.1 --port 8793
```

Open http://127.0.0.1:8793/editor with local credentials printcss / local-only. Local Vite alone does not supply the Worker API. To repeat the isolated browser checks, make playwright-core, Chrome and the matching Playwright WebKit available in a test environment, then run `node tests/browser.cjs` and `node tests/browser.cjs webkit`. Run checks sequentially to avoid a busy response. The browser test allows only the reviewed sample providers in addition to the editor. To test private staging set PRINTCSS_STAGING_LOGIN to the absolute path of the private login file. Use PREVIEW_ONLY=1 to skip rendering. Set PDF_TEST_OUTPUT to a PDF filename to save its linked stylesheet result. Run the paired backend’s tests/stack.mjs and tests/calendar.mjs from a second shell.

## Configuration

* Leave VITE_PRINTCSS_BACKEND_URL unset in Cloudflare builds. The editor uses /api. An explicit URL remains available for running the original standalone backend.
* Provide VITE_PRIVACY_HTML and VITE_IMPRINT_HTML as trusted HTML fragments through the build environment or ignored .env.local. For a standalone build, both values are required. The staging build omits these assets and serves the same layout using Worker secrets after authentication. Both values are visible on the resulting site. Keep credentials out of these variables. Only the shared layout and styles belong in Git. Cloudflare serves /privacy and /imprint. For the bilingual switch, supply the German article with id="de" first and English with id="en" second, and link each to the other via the URL fragment. Run node tests/legal.cjs and node tests/legal.cjs webkit with the same browser setup. Before release, review the operator address, applicable identifiers, providers, retention and any changes to authentication or rendering. Never put secrets into VITE variables.
* The existing local Monaco changes are included. They lazy-load the editor and its workers. The preview runs document scripts inside a sandboxed frame. Browser content can still request external assets. The private PDF container stays offline. The Worker fetches approved images, stylesheets and fonts. The editor warns when the Worker reports incomplete assets. See the backend guide for approved paths and limits.
* The list of engines is fetched the first time the PDF tab opens. This request is served by the backend Worker without a container. A valid render needs a same-origin POST. The Worker rate limit is six attempts per minute per IP at a Cloudflare location, supplemented by the separate backend daily limit.

## Release and rollback

1. Confirm the target account, paid plan, renderer rights, private service binding, current CloudFront target and current DNS. Keep the signed-in AWS console available.
2. Stage the backend first. Retain the password gate on all paths. The current staging setup uses the Worker instead of a separate Cloudflare Access application. Additional identity controls can be added later. Never reuse the staging configuration as a production route.
3. Test the catalog, direct /editor visits, imported JSON, preview, all eight renderers, real sample documents including external resources, small screens and error handling. Compare resource usage after idle. Review all legal links.
4. Only after approval, replace the apex CloudFront record with the tested custom domain using Cloudflare's dashboard. Check TLS, editor reload, PDFs and the certificate CNAME. Preserve the existing AWS components for rollback.
5. For rollback, detach the custom domain and restore the DNS-only apex CNAME to docsre2mg8yrz.cloudfront.net while the distribution and certificate still exist. Keep the AWS certificate-validation record in place. The domain registration transfer is independent of this release.

[Static SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) · [Service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/)

## Cloudflare Workers Builds

Connect the existing printcss-editor-staging Worker to the frontend repository. Set its deployment branch to staging, disable builds for other branches and set the build command to `npm run build:staging` and deploy command to `npm run deploy:staging`. Require a trusted change to staging. Never use a pull request build with deployment credentials.

The Worker uses STAGING_AUTH_SHA256 and the encrypted runtime secrets VITE_IMPRINT_HTML and VITE_PRIVACY_HTML_1 through VITE_PRIVACY_HTML_3. The private fragments stay outside Git and the build output. Ordinary deployments retain the secrets. For an update, pipe the output of `node scripts/legal-secrets.mjs /path/to/private/folder` directly to `npx --yes wrangler@4.166.0 secret bulk --name printcss-editor-staging` from this checkout. Do not log the output. The folder contains VITE_IMPRINT_HTML.html and VITE_PRIVACY_HTML.html. Check the login gate and both pages after updates.
