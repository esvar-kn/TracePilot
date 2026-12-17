# TracePilot

**[Open the live dashboard](https://tracepilot-production.up.railway.app/)**

TracePilot is a dashboard for reviewing service traffic, reliability and spending. Filter by service and date, investigate changes in error rates, and see which data quality issues affect the results.

## Quick start

Start Docker with Docker Compose installed. From the repository root, run

```sh
docker compose up --build
```

Open [TracePilot](http://localhost:3000). A synthetic dataset is included so you can explore the dashboard immediately. The first build downloads dependencies. Stop the stack with `docker compose down`.

## Explore the dashboard

- Open **All services** and type part of a name. Search ignores case. Select a result or press Enter when only one match remains.
- Choose an inclusive date range or use a 7, 14 or 30-day preset. Presets end on the latest date in the active dataset. **Reset** restores all services and dates.
- Switch the trend chart between error rate, requests and spend. Sort the service table by a column or select a service to investigate.
- Expand **Details** when a data quality warning appears to see the affected services and dates.
- Use the sun or moon button to switch themes. TracePilot starts with your device’s color scheme and remembers your choice when browser storage is available.

## Use your own data

### Preview a file in the browser

Choose **Import JSON**, select or drop a file, and review the date range, accepted records and quality issues. Select **View insights** to explore it. The file stays in memory in the current tab. **Restore default** or reload to return to the server dataset. A failed import leaves your current view intact.

Browser imports support files up to 5 MB and 10,000 service-days. Service-days equal the number of distinct services multiplied by the number of calendar days from the earliest through the latest date, including gaps.

### Configure the default dataset

To use a file across sessions, place it in the Git-ignored `data/` directory. Set `TRACEPILOT_INPUT` in a local `.env` file using your file’s path relative to the repository root.

```dotenv
TRACEPILOT_INPUT=./data/your-file.json
```

Run `docker compose up --build --force-recreate` to load the file. Docker mounts it read-only. **Each server import replaces the previously imported snapshot in MongoDB.** To return to the bundled demo, remove the override and recreate the containers.

### JSON format

Provide a nonempty JSON array with one object per service per calendar day. Each service must use a single region throughout the file. See the [synthetic fixture](server/test/fixtures/demo.json) for a complete example.

| Field | Required value |
| --- | --- |
| `date` | Valid calendar date in `YYYY-MM-DD` format |
| `service` | Name starting with a letter or digit, containing letters, digits, hyphens or underscores |
| `region` | Lowercase region code such as `us-east-1` |
| `requests` | Nonnegative integer |
| `errors` | Nonnegative integer no greater than requests |
| `p95_ms` | Nonnegative daily 95th-percentile latency in milliseconds, or `null` |
| `cost_usd` | Numeric USD amount with at most two decimal places |

## Interpret the results

| Metric | Calculation |
| --- | --- |
| Total requests | Sum of recorded service calls. A single user action can generate multiple calls. |
| Error rate | Total errors divided by total requests, expressed as a percentage. Unavailable when requests total zero. |
| Reported spend | Sum of eligible costs in integer cents. Negative amounts are withheld pending credit confirmation. Missing or provisional records can make the total partial. |
| Latest P95 | Most recent available daily P95 in the selected range, shown with its date. Missing latency leaves other metrics intact. |

TracePilot trims and lowercases service names and counts exact duplicates once. If records conflict, a single entry matching the normalized spelling is retained provisionally. Without a unique match, all conflicting entries are withheld. Missing days remain gaps.

### Weekly findings

TracePilot compares the last seven selected calendar days with the previous seven. A service needs 14 complete, conflict-free days and positive request totals in both weeks. Shorter ranges still show the available metrics and trends.

The finding highlights the largest increase in error rate in percentage points. Ties are resolved by current error count, then service name. Select the finding to inspect the service without changing the dates. The dashboard distinguishes insufficient coverage from a period with no increases.

## Architecture and API

React, Vite and Recharts power the interface in `client/src`. Node.js and Express serve the production build and API on the same origin. MongoDB stays on the Compose network. The browser preview and server share the cleaning, aggregation and comparison logic in `server/src`.

The following endpoints describe the server dataset. Browser previews do not modify their responses.

| Endpoint | Returns |
| --- | --- |
| [GET /api/health](http://localhost:3000/api/health) | Database connectivity and import readiness |
| [GET /api/services](http://localhost:3000/api/services) | Normalized service names and available date bounds |
| [GET /api/dashboard](http://localhost:3000/api/dashboard) | Summary, daily series, service breakdown, coverage, quality issues and weekly finding |

The dashboard accepts optional `service`, `from` and `to` parameters. Use a service from the catalog and inclusive `YYYY-MM-DD` dates. The API clips the range to available dates. Unknown services, invalid dates and reversed ranges return HTTP 400.

## Test and verify

With the application image built, run the server suite in a second terminal.

```sh
docker compose run --rm app npm test
```

With Node.js 22 or later, run the browser-side data tests from the repository root.

```sh
npm test --prefix client
```

The suites use synthetic inputs and cover validation, deduplication, conflicts, missing values, weighted rates, date and service filters, weekly comparisons and import limits.

For a manual check, select a service and confirm that the cards match its table row. Change the date range, then reset and confirm the full view returns. To verify restart stability, compare the dashboard API response before and after `docker compose restart` with the same input. Wait for the health endpoint to return HTTP 200 and `dataReady: true` before comparing.

## Future enhancements

- **Shareable views:** Keep the selected service and date range in the URL so a reload preserves the view and a link opens the same selection. The API already accepts the same `service`, `from` and `to` parameters.
- **CSV export:** Download the service breakdown for the current filters to use in spreadsheets and reports.
- **All weekly increases:** The weekly comparison already ranks every eligible service whose error rate rose. List the remaining increases below the top finding.
- **Latency and spend comparisons:** Apply the same two-week windows and eligibility rules to P95 latency and spend to flag regressions beyond error rate.
- **Quality markers on the trend chart:** Mark days with conflicts, missing records or withheld costs so unusual values can be traced to data quality issues without opening **Details**.
- **Alert thresholds:** Highlight services that exceed a configurable limit, such as an error rate above 2%. Notifications through a webhook or chat integration would follow once thresholds are stored on the server.
- **Reconciliation workflow:** The weekly finding identifies a change but cannot establish its cause. A reconciliation workflow would let data owners resolve disputed records and audit the resulting changes to the metrics. This requires authentication, write endpoints and change history.
