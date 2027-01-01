# Japan Calendar MCP

[日本語](README.md) · [Data and attribution](NOTICE.md) · [Support](SUPPORT.md)

Look up Japanese holidays, count business days and adjust payment dates using seven read-only Model Context Protocol tools. Personal, organizational and commercial use is free. The server calculates dates from bundled data. It cannot schedule events or initiate payments.

## Connect to the hosted service

**v1.0.0** offers the same seven tools through the hosted service and the [source distribution](https://github.com/sakurai-yt/japan-calendar-mcp-oss).

Add these settings to a client that supports remote MCP servers.

| Setting | Value |
|---|---|
| Display name | Japan Calendar MCP |
| Transport | Streamable HTTP |
| URL | `https://calendar.mcp.skri.gr.jp/mcp` |
| Authentication | None. No registration or API key required. |

The service runs 24/7 in the AWS Tokyo Region. The initial traffic target is 10 requests per second across all users. If you receive HTTP 429, pause and space out retries. For offline work or bulk calculations, use the bundled local server.

We check for holiday updates daily at 03:00 JST. The response fields `data_version` and `as_of` identify the holiday snapshot used for the calculation. Both stay the same when a check finds no changes. See [support](SUPPORT.md) for questions, incident notices and data corrections, and [security](SECURITY.md) for private vulnerability reports.

Our AI assistant may reply to email inquiries from a different address. For new inquiries, use the [support email address](SUPPORT.md).

## Quick start

Use Node.js 26.8.1 (see .nvmrc), npm 11 and Python 3. Run these commands in the source directory. Once dependencies are installed, the server works offline.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
node examples/client.mjs en
```

The [example client](examples/client.mjs) starts a stdio server and calls all seven tools. Adding 15 bank business days to December 22, 2026, excluding the start date, gives January 15, 2027. Replace `en` with `ja` to try Japanese.

- **stdio** — Set the command to `node` and pass the absolute path to `dist/stdio.js` as a single argument. If a GUI cannot find Node, use the path returned by `command -v node`.
- **Streamable HTTP** — Run `node dist/http.js 3000` in another terminal. Connect your client on the same machine to `http://127.0.0.1:3000/mcp`. Press Ctrl+C to stop. The listener is restricted to loopback and has no user authentication. Keep it off the public internet.

No service account is required for this source distribution. See [hosted terms](TERMS.md) and [privacy](PRIVACY.md).

## Tools

| Tool | Example and result |
|---|---|
| `get_holidays` | `{"year":2026,"month":9}` lists three holidays and their types. |
| `is_business_day` | `{"date":"2026-05-06"}` identifies a substitute holiday. |
| `add_business_days` | `{"start_date":"2026-12-22","days":15,"calendar_type":"bank"}` moves forward. Negative offsets move back. |
| `count_business_days` | `{"start_date":"2026-12-30","end_date":"2027-01-04"}` counts both endpoints by default. |
| `adjust_payment_date` | `{"year":2027,"month":4,"day":25,"adjustment":"preceding"}` moves payment to April 23. |
| `get_bank_business_days` | `{"year":2026,"month":12,"ordinal":-1}` returns a count of 22 and the last banking day. |
| `get_fiscal_calendar` | `{"fiscal_year":2027}` covers the 12 months starting in April 2027. |

Use Japanese calendar dates (YYYY-MM-DD, JST). The default `standard` calendar excludes weekends and national holidays. The `bank` calendar also closes December 31–January 3, and `government` closes December 29–January 3. Payment adjustments default to bank days. The bank query always uses bank days. Choose `custom` to change the weekend. See the schemas in `tools/list` for supported fields.

## Interpret a response

- The snapshot covers published holidays in 1955–2027 and verified business-day rules in 2000–2027. Forecasts for 2028–2032 require explicit `allow_estimated: true`. Legislation and one-off holidays may change them. Set `locale` to `en` for English or `ja` for Japanese (default).
- Check `data_status`, `as_of`, `data_version`, `sources` and warnings in `structuredContent`. If `complete` is false, inspect `missing_months`. For fiscal 2027 the default subtotal is 186 days over nine months. The annual total is `null`. Missing months do not count as zero.
- For `isError: true`, inspect `code`, `field` and `message`. An impossible date yields `INVALID_ARGUMENT`. Missing required holiday data yields `DATA_UNAVAILABLE`.

## Develop and reuse

Run `npm run check` to verify the [source snapshot](data/README.md), type-check, test, build and exercise read-only behavior, stdio, HTTP and reconnection.

The [MIT license](LICENSE) covers original code. See [attribution and redistribution](NOTICE.md) for data and dependency terms. [Changes](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
