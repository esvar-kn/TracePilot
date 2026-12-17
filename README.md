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

## Using a local snapshot

Place your JSON array at `data/service-usage.json` and add `TRACEPILOT_INPUT=./data/service-usage.json` to a local `.env`. Both paths are ignored by Git. Run the startup command again. The file is mounted read-only. Importing a new snapshot replaces previous imported records. See [the demo](server/test/fixtures/demo.json) for field names and types.

## API and implementation

- [Health](http://localhost:3000/api/health) reports database and import readiness.
- [Services](http://localhost:3000/api/services) lists canonical names and reporting dates.
- [Dashboard](http://localhost:3000/api/dashboard) returns totals, daily series, service rows and quality issues. Use [a service filter](http://localhost:3000/api/dashboard?service=search) to narrow the response.

React, Vite and Recharts power the UI in `client/src`. The Express routes, MongoDB importer and aggregation functions live in `server/src`. Node’s test runner covers cleaning, weighted rates, gaps, filtering and readiness.

The dashboard currently covers the full reporting period. Date filtering, text search and automatic findings remain future work. The first improvement I would make is a reconciliation workflow so data owners can resolve conflicting observations without relying on naming conventions.
