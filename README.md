# Japan Calendar MCP

[English](README.en.md) · [データと出典](NOTICE.md) · [サポート](SUPPORT.md)

日本の祝日、銀行の最終営業日や年度内の営業日数を調べる、日英対応の読み取り専用MCPサーバーです。個人・法人・商用とも無料です。付属のデータで計算でき、予定の登録や送金は行いません。

## 正式サービスへの接続

**v1.0.0**　日本の暦を計算する7ツールを、ホスト版または[ソース版](https://github.com/sakurai-yt/japan-calendar-mcp-oss)で利用できます。

リモートMCP対応のクライアントに次の内容を設定します。

| 設定 | 値 |
|---|---|
| 表示名 | Japan Calendar MCP |
| 接続方式 | Streamable HTTP |
| URL | `https://calendar.mcp.skri.gr.jp/mcp` |
| 認証 | なし。登録・APIキー不要 |

AWS東京で24時間365日提供します。初期の流量目標はサービス全体で毎秒10リクエストです。混雑時にHTTP 429を受けたら、連続実行を止めて間隔を空けてください。閉域で使う場合や大量に計算する場合は、同梱データで動くローカル版も利用できます。

祝日データの更新確認は毎日03:00（日本時間）です。応答の `data_version` は計算に使用した祝日データの版です。更新確認で内容に変更がなければ、版と基準日 `as_of` は変わりません。質問・障害情報・データの訂正は[サポート](SUPPORT.md)、脆弱性は[非公開報告](SECURITY.md)をご覧ください。

メールでのお問い合わせには、担当のAIアシスタントが受付用とは別のアドレスから返信することがあります。新しいお問い合わせには[サポートのメール窓口](SUPPORT.md)をご利用ください。

## まず試す

Node.js 26.8.1（.nvmrc）、npm 11、Python 3を用意し、展開したソースのルートで実行します。依存の取得後はオフラインで利用できます。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
node examples/client.mjs ja
```

[サンプル](examples/client.mjs)がstdioで起動し、7ツールを順に呼びます。2026年12月22日を数えずに銀行の15営業日後を求めると、2027年1月15日です。英語で試すには末尾の `ja` を `en` に変えてください。

- **stdio**　MCPクライアントのコマンドに `node`、引数に `dist/stdio.js` の絶対パスを1個指定します。GUIで実行できない場合は `command -v node` の結果をコマンドに使います。
- **Streamable HTTP**　別のターミナルで `node dist/http.js 3000` を起動し、同じ端末のクライアントから `http://127.0.0.1:3000/mcp` に接続します。終了は Ctrl+C です。待受はループバック限定で、個人認証はありません。インターネットへの転送は避けてください。

このソース版の利用に外部サービスの登録は不要です。[サービス利用条件](TERMS.md)・[プライバシー](PRIVACY.md)もご確認ください。

## できること

| ツール | 入力例・用途 |
|---|---|
| `get_holidays` | `{"year":2026,"month":9}` で3件の祝日・休日と区分を取得 |
| `is_business_day` | `{"date":"2026-05-06"}` で振替休日による休業を確認 |
| `add_business_days` | `{"start_date":"2026-12-22","days":15,"calendar_type":"bank"}` で営業日を加算。負数は過去に移動 |
| `count_business_days` | `{"start_date":"2026-12-30","end_date":"2027-01-04"}` で両端を含めて集計 |
| `adjust_payment_date` | `{"year":2027,"month":4,"day":25,"adjustment":"preceding"}` で前営業日の4月23日に補正 |
| `get_bank_business_days` | `{"year":2026,"month":12,"ordinal":-1}` で月内の22営業日と最終営業日を確認 |
| `get_fiscal_calendar` | `{"fiscal_year":2027}` で2027年4月からの12か月を集計 |

日付は日本時間の暦日（YYYY-MM-DD）です。通常の `standard` は土日・祝休日を除きます。`bank` は12月31日〜1月3日、`government` は12月29日〜1月3日も休みです。支払補正は銀行が既定、銀行営業日照会は銀行専用です。`custom` では休業曜日等を指定できます。各ツールで使える項目は `tools/list` のスキーマを参照してください。

## 結果の読み方

- 同梱版の公表祝日は1955〜2027年、営業日の制度照合済み期間は2000〜2027年です。2028〜2032年の予測は `allow_estimated: true` を明示した場合だけ使います。法改正や臨時休日で変わることがあります。表示言語は `locale` で日本語（ja、既定）と英語（en）を選べます。
- `structuredContent` の `data_status`、`as_of`、`data_version`、`sources` と警告を確認してください。`complete: false` の場合は `missing_months` を確認します。既定の2027年度は9か月分の小計が186日、年度合計は `null` です。未取得の月を0日と扱わないでください。
- `isError: true` のときは `code`、`field`、`message` を確認します。例として、存在しない日付のエラーは `INVALID_ARGUMENT`、必要な公表値がない場合は `DATA_UNAVAILABLE` です。

## 開発と再利用

`npm run check` は[原本](data/README.md)の照合、型検査、テスト、ビルド、読み取り専用の確認、stdioとHTTPの接続・再接続を実行します。

[MITライセンス](LICENSE)は自作コードに適用します。データと依存パッケージの利用条件は[出典と再配布](NOTICE.md)にまとめています。[変更履歴](CHANGELOG.md) · [貢献方法](CONTRIBUTING.md) · [脆弱性の報告](SECURITY.md)
