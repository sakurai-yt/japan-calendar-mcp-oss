# 変更履歴 / Changelog

## 1.0.0 — 2027-01-01

初回正式版では、登録不要の無料サービスと[MITのソース版](https://github.com/sakurai-yt/japan-calendar-mcp-oss)を同時に公開します。接続方法は[README](README.md)、お問い合わせ先は[サポート](SUPPORT.md)にまとめています。

The first release includes the free hosted service and the MIT-licensed source distribution. See the [connection guide](README.en.md) and [support channels](SUPPORT.md).

- 日英7ツールをstdioとループバックのStreamable HTTPで提供。祝休日、4種の営業日モデル、加減算、期間集計、支払日補正、銀行の月次照会、年度集計に対応。
- データ版 `2026-12-22.1` は公表祝日1955〜2027年、営業日の制度照合2000〜2027年を収録。2028〜2032年は明示許可時だけ予測。未取得月がある場合は小計と欠損月を返します。

Seven English and Japanese tools over stdio and loopback Streamable HTTP cover holidays, four business calendars, day offsets, ranges, payment adjustments, monthly bank days and fiscal years. Snapshot `2026-12-22.1` includes published holidays for 1955–2027 and verified business rules for 2000–2027. Forecasts for 2028–2032 are opt-in. Incomplete schedules report available subtotals and missing months.
