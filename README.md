# TracePilot

TracePilot helps an operations lead review traffic, reliability and spend across eight services. The included **synthetic** October 2026 dataset has 30 days of observations. Select **search** to investigate the late-month error increase or **web-gateway** to see how a missing day appears.

## Run locally

Install Docker with Docker Compose and start the Docker engine. From the repository root run

```sh
docker compose up --build
```

Open [TracePilot](http://localhost:3000). The first build downloads dependencies. Express serves the React production build and API on the same origin. MongoDB stays on the Compose network. The Node.js importer validates and upserts a complete snapshot before enabling the data endpoints.

Run the tests in a second terminal with the built image.

```sh
docker compose run --rm app npm test
```

Stop with `docker compose down`. The named database volume persists across restarts.

## Reading the dashboard

- Total requests count service calls. One user action can make several calls.
- Error rate is 100 times total errors divided by total requests. Zero requests produce an unavailable rate.
- Spend uses integer cents. Negative amounts are excluded pending credit confirmation. Missing or provisional observations make the total partial.
- Latest P95 shows each service’s last available daily latency and its date. Missing latency leaves other metrics intact.

The importer assumes one region per service. It trims and lowercases names, counts identical duplicates once and flags conflicting rows. When exactly one conflicting name matches the canonical spelling, that row is provisional. Otherwise both are withheld. Missing days remain gaps. Expand **Details** for the affected dates.

The demo produces 239 of 240 service-days, 40,693,420 requests, 304,955 errors and $16,256.28 reported spend. Tests always use the demo fixture.

## Explore a service

Open **All services** and type part of a name. Search ignores case. Select a result or press Enter for a single match. Choose inclusive dates or use the 7, 14 or 30 day presets ending on the last recorded date. Reset restores all services and dates.

The weekly finding compares the final seven selected calendar days with the previous seven. It ranks increases in weighted error rate by percentage points, then current error count and service name. The link selects that service without changing dates. Missing days, unresolved service conflicts and weeks without traffic prevent comparisons. Missing spend or latency does not affect the error rate. Ranges shorter than 14 days show a prompt instead.

The dashboard endpoint accepts optional `service`, `from` and `to` parameters. [Example query](http://localhost:3000/api/dashboard?service=search&from=2026-10-17&to=2026-10-30). Dates use YYYY-MM-DD and are clipped to the dataset. Invalid dates and reversed ranges return HTTP 400.

## Verification

A clean clone of `f364c23` was built with `docker compose up --build -d` on an isolated host port using the bundled demo. All 13 Node tests passed, including duplicate removal, reversed input, missing latency, negative cost, zero requests and service filtering. The weighted-rate test combines 1 error in 10 requests with 0 in 990 and expects 0.1%.

Chrome checks at 1280 px and 390 px covered the following workflow.

1. Open the overview. Confirm eight rows and 40,693,420 requests.
2. Select **search**. Expect 3,660,648 requests, a 1.1860% error rate and $1,443.22 reported spend.
3. Try the 7-day preset to see why a comparison needs 14 days. The 14-day preset compares October 17–23 with October 24–30. Select **View search** to retain these dates. Reset before continuing.
4. Select **web-gateway** and expand **Details**. October 19 is missing.
5. Switch services quickly and reset. All eight rows return. At phone width, the table scrolls horizontally within its panel. A simulated API failure also recovered with **Retry**.

To check import stability, save the dashboard response, run `docker compose restart`, then wait for [health](http://localhost:3000/api/health) to return HTTP 200 and `dataReady: true`. During startup the API can briefly return 503. Fetch the dashboard again. In the clean-clone check, the complete JSON matched byte for byte, including all six quality issues.

## Theme and JSON import

TracePilot starts with your device’s color scheme. Use the moon or sun button to switch. The browser remembers the choice when local storage is available.

Choose **Import JSON** and select or drop a file. Check the dates, accepted records and issue count, then select **View insights**. The dashboard runs the same cleaning and comparison logic in the browser. The file stays in memory in the current tab. **Restore default** or reload to return to the server dataset. A failed import leaves your current view intact.

Use the [demo JSON](server/test/fixtures/demo.json) as a template. The browser accepts a nonempty array up to 5 MB and 10,000 service-days (service count times calendar span). Each row requires a date, service, region, requests, errors, p95_ms (nullable) and cost_usd. Use 14 consecutive days for weekly findings. With Node.js 22 or later, run `npm test --prefix client` from the repository root to test browser-side data handling.

## Using a local snapshot

Place your JSON array at `data/service-usage.json` and add `TRACEPILOT_INPUT=./data/service-usage.json` to a local `.env`. Both paths are ignored by Git. Run the startup command again. The file is mounted read-only. Importing a new snapshot replaces previous imported records. See [the demo](server/test/fixtures/demo.json) for field names and types.

## API and implementation

- [Health](http://localhost:3000/api/health) reports database and import readiness.
- [Services](http://localhost:3000/api/services) lists canonical names and reporting dates.
- [Dashboard](http://localhost:3000/api/dashboard) returns totals, daily series, service rows and quality issues. Use [a service filter](http://localhost:3000/api/dashboard?service=search) to narrow the response.

React, Vite and Recharts power the UI in `client/src`. The Express routes, MongoDB importer and aggregation functions live in `server/src`. Node’s test runner covers cleaning, weighted rates, gaps, filtering and readiness.

## Limitations and next improvement

The weekly comparison cannot establish an incident’s cause. The first improvement I would make is a reconciliation workflow so data owners can resolve conflicting observations without relying on naming conventions.
