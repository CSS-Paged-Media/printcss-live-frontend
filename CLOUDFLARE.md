# Testing the editor locally

Use Node.js 22.12+ or 24+. Check out the matching backend branch in a sibling directory named `printcss-live-backend`. Follow its local setup before testing PDF generation. The Vite preview alone does not run the Worker API.

## Local credentials

The browser tests use the loopback-only fixture `printcss` / `local-only`. The following command generates the value for the placeholder in `.dev.vars.example`. It creates an ignored `.dev.vars` file and refuses to overwrite an existing one. Never use this fixture on a deployed Worker.

```sh
node -e 'const fs = require("node:fs"), header = "Basic " + Buffer.from("printcss:local-only").toString("base64"), digest = require("node:crypto").createHash("sha256").update(header).digest("hex"); fs.writeFileSync(".dev.vars", fs.readFileSync(".dev.vars.example", "utf8").replace("REPLACE_WITH_LOCAL_AUTH_DIGEST", digest), {flag:"wx", mode:0o600})'
```

## Run the editor

```sh
npm ci
npm run build:staging
npx wrangler@4.166.0 dev -c wrangler.staging.jsonc -c ../printcss-live-backend/wrangler.staging.jsonc --local --ip 127.0.0.1 --port 8793
```

Open http://127.0.0.1:8793/editor. Leave `VITE_PRINTCSS_BACKEND_URL` unset for same-origin API requests. With playwright-core and the corresponding browsers installed, run `node tests/browser.cjs` and then `node tests/browser.cjs webkit`.

## Legal pages

Use sample HTML in local tests. The Worker reads the imprint and privacy fragments at runtime. Standalone builds use the two HTML variables in `.env.sample`. Visitors can read the rendered HTML. Never put credentials into these fragments or any Vite variable.
