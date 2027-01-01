# データの取り扱い / Privacy

正式サービスの説明はv1.0.0の一般提供開始時から適用します。The hosted policy applies from the public launch of v1.0.0.

## ローカル版

同梱版は日付や独自の営業日条件をメモリ上で計算します。計算のために開発者へ送信したり、利用者の予定や設定を保存したりしません。接続するAIサービスやクライアントは会話や結果を別途扱う場合があります。依存パッケージの取得や更新は別の通信です。

## 正式サービスと問い合わせ

- AWS東京リージョンで、入力された日付、営業日条件、言語などを応答の生成に使います。氏名、口座番号、実際の取引・給与予定、秘密情報は送らないでください。
- 障害調査、利用状況の把握、不正利用防止のため、要求時刻、要求・実行ID、経路、メソッド、ツール名、応答コード、処理時間などを扱います。アプリのログに要求本文・計算対象日・独自条件・生のIPアドレスを記録しない設計です。IDにも機微情報を含めないでください。ネットワークやクラウド事業者は通信・保護のためIPアドレスなどを処理します。
- 運用ログは最長30日、個人を識別しない日次・月次の集計は13か月保持します。公表データの原本・更新履歴は別に保管します。
- GitHub Issuesは公開されます。プライバシーに関する質問は [calendar-mcp@skri.gr.jp](mailto:calendar-mcp@skri.gr.jp) にお寄せください。担当のAIアシスタントが送信元メールアドレスと問い合わせ内容を使って対応し、受付用とは別のアドレスから返信することがあります。メールとGitHub上のやり取りは上記の運用ログ保持期間の対象外です。入力本文や機密情報は含めないでください。

## English

**Local use.** The bundled server processes dates and calendar rules in memory. It does not send calculations to the maintainers or save schedules or preferences. Your AI service or client may separately handle conversations and results. Installing or updating dependencies involves separate network traffic.

**Hosted service.** The service processes dates, rules and language preferences in the AWS Tokyo Region to answer requests. Omit names, account numbers, actual transactions, payroll schedules and secrets. Operational diagnostics may include timestamps, request and execution IDs, routes, methods, tool names, response codes and latency for reliability, statistics and abuse prevention. Application logs are designed to exclude bodies, calculation dates, custom rules and raw IP addresses. Keep IDs free of sensitive data. Network and cloud providers process connection data such as IP addresses.

We retain operational logs for up to 30 days and non-identifying daily and monthly aggregates for 13 months. Public data snapshots and update records are kept separately.

**Contact.** GitHub Issues are public. Email [calendar-mcp@skri.gr.jp](mailto:calendar-mcp@skri.gr.jp) for privacy questions. Our AI assistant uses your email address and message to handle your inquiry and may reply from a different address. The operational log retention periods above do not cover email or GitHub correspondence. Omit actual request bodies and confidential data.
