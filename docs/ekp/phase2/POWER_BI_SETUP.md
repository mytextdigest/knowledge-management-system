# Power BI reporting setup (D-11, A5)

KMS exposes a read-only reporting API that Power BI pulls from. It returns usage metrics, search counts, document metadata and document health flags for one organization. It never returns document content, query text or user identity.

> **Status (2026-12-03):** API, keys and this guide are implemented and unit-tested. A connection from Power BI Desktop and a scheduled refresh in Power BI Service have **not** been run yet. Record the result in the WS-D tracker when they are.

## 1. Create a reporting key

1. Sign in as a **super admin** and open **Settings → Integrations**. The **Power BI reporting** card is below the connectors.
2. Enter a name that says which report uses it (e.g. `Power BI — Operations dashboard`) and select **Create key**.
3. Copy the key (`kms_` followed by 64 hex characters). It is shown once; KMS stores only a hash.
4. To stop access, select **Revoke**. Reports using that key fail their next refresh with `401`.

A key reads its own organization only, with super-admin metadata scope (all departments). Treat it like a password: keep it in a Power BI parameter or an approved secret store, and never publish a `.pbix` that contains it.

## 2. Endpoint

```
GET https://<kms-host>/api/reporting/v1/<dataset>?from=YYYY-MM-DD&to=YYYY-MM-DD&page=1&pageSize=500&format=json
Authorization: Bearer <reporting key>
```

| Parameter | Default | Notes |
| --- | --- | --- |
| `from`, `to` | last 30 days | Inclusive UTC dates; at most 366 days per request. |
| `page`, `pageSize` | `1`, `100` | `pageSize` at most 500. |
| `format` | `json` | `json` is a flat array of rows; `csv` is spreadsheet-safe CSV. |

The `X-Next-Page` response header holds the next page number, or is empty on the last page. A page with fewer than `pageSize` rows is also the last.

| Dataset | One row per | Columns |
| --- | --- | --- |
| `metrics` | day × metric × department × source | `date`, `metric`, `departmentKey`, `sourceSystem`, `value` |
| `searches` | day × kind (`search`, `repository`, `chat`) | `date`, `kind`, `count` |
| `documents` | document created in the window | `id`, `filename`, `departmentId`, `sourceProvider`, `createdAt`, `contentUpdatedAt`, `lifecycle` |
| `health` | document created in the window | `id`, `departmentId`, `sourceProvider`, `ageDays`, `brokenLinks`, `stale`, `unowned`, `reviewOverdue`, `incomplete`, `duplicate` |

`metrics` comes from the daily rollup job (`analytics.rollup`), so today's figures can lag until it runs.

## 3. Power BI Desktop

1. **Home → Transform data → Manage Parameters → New**, and create four text parameters:
   - `KmsHost`: e.g. `https://kms.example.org` (no trailing slash)
   - `ReportingKey`: the key from step 1
   - `FromDate`, `ToDate`: e.g. `2026-11-01`, `2026-11-30`
2. **New Source → Blank Query → Advanced Editor**, paste the query below and name it `KmsMetrics`. Change `"metrics"` to load another dataset.

```powerquery
let
  Dataset = "metrics",
  PageSize = 500,
  GetPage = (page as number) as list =>
    Json.Document(Web.Contents(KmsHost, [
      RelativePath = "api/reporting/v1/" & Dataset,
      Query = [from = FromDate, to = ToDate, page = Number.ToText(page), pageSize = Number.ToText(PageSize)],
      Headers = [Authorization = "Bearer " & ReportingKey]
    ])),
  Pages = List.Generate(
    () => [p = 1, rows = GetPage(1)],
    each List.Count([rows]) > 0,
    each [p = [p] + 1, rows = if List.Count([rows]) < PageSize then {} else GetPage([p] + 1)],
    each [rows]
  ),
  Rows = List.Combine(Pages),
  Table = if List.IsEmpty(Rows) then #table({}, {}) else Table.FromRecords(Rows)
in
  Table
```

3. When Power BI asks how to connect to `KmsHost`, choose **Anonymous**. The key travels in the `Authorization` header, not as a Power BI credential.
4. Set column types (`date` as Date, `value`/`count` as number) and build visuals. A starter report: daily searches by kind (line), a metrics table by department, and a health flag summary (stacked bar).

`Web.Contents` keeps the host static and puts the dataset in `RelativePath`, which Power BI Service needs to refresh the query.

## 4. Power BI Service refresh

Publish the report, then under **Dataset → Settings → Data source credentials** set `KmsHost` to **Anonymous** and turn on **Skip test connection**. Configure scheduled refresh. Rotate the key by creating a new one, updating the `ReportingKey` parameter, and revoking the old key.

## 5. Troubleshooting

| Response | Cause |
| --- | --- |
| `401 Unauthorized` | Missing or malformed `Bearer` header, or the key was revoked. |
| `400 Invalid parameters` | Bad date (must be `YYYY-MM-DD`), window over 366 days, `pageSize` over 500, or unknown `format`. |
| `403 Forbidden` | An `orgId` query parameter that is not the key's organization. Leave `orgId` out. |
| `404 Not found` | Unknown dataset name. |
