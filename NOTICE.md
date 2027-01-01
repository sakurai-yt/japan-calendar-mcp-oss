# 出典と再配布 / Attribution and redistribution

## 祝日データ / Holiday data

出典は内閣府「[国民の祝日について](https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html)」の[配布CSV](https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv)（2026年12月22日取得）です。[内閣府の利用規約](https://www.cao.go.jp/notice/rule.html)および[公共データ利用規約第1.0版（PDL1.0）](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)を参照してください。

- [同梱CSV](data/syukujitsu.csv)は取得時のままです。Japan Calendar MCPが文字コードと日付形式を変換し、休日の区分を付けて[JSON](src/holidays/official.json)を作成しました。曜日と日英の表示名も本プロジェクトが付加します。[法務省の祝日法英訳](https://www.japaneselawtranslation.go.jp/ja/laws/download/4846/09/s23Aa001780204en16.0_h30A57.pdf)を参考にした英語表示は案内用です。
- PDL1.0に従って商用利用・再配布する際は提供元と出典を示し、加工時はその内容と加工者も示してください。加工物を政府の原本として扱わず、第三者の権利も確認してください。再利用時の記載例は「内閣府『国民の祝日について』のCSV（PDL1.0）をJapan Calendar MCPが加工」です。上記の出典・規約リンクを添えてください。
- 予測は[国立天文台暦計算室](https://eco.mtk.nao.ac.jp/koyomi/site/)の暦日を使ってJapan Calendar MCPが算出しました。データの利用に届出は不要です。[年別出典・計算範囲・ハッシュ](data/README.md)を参照してください。予測、区分、翻訳、営業日計算は本プロジェクトの責任で提供します。政府や国立天文台による公認を意味しません。

The [Cabinet Office CSV](https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv) is an unmodified snapshot retrieved on December 22, 2026. See the [source page](https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html), [Cabinet Office terms](https://www.cao.go.jp/notice/rule.html) and [Public Data License 1.0](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0). Commercial reuse and redistribution under PDL 1.0 require attribution. Identify the editor and changes for adaptations, respect third-party rights and label derived work clearly.

Japan Calendar MCP converted the encoding and dates, classified holidays for JSON and added weekday and bilingual display labels. English names draw on the Ministry of Justice reference translation linked above. Forecasts are project calculations using equinox dates from the [Calendar and Ephemeris Office, NAOJ](https://eco.mtk.nao.ac.jp/koyomi/site/). Its data may be used without notification. See the [snapshot and sources by year](data/README.md). No government or NAOJ endorsement is implied.

## ソフトウェア / Software

自作コードは[MIT](LICENSE)です。複製・再配布時には著作権表示と許諾文を残してください。外部データは上記の条件で扱います。[依存一覧](DEPENDENCIES.md)の第三者ソフトウェアは同梱していません。別途取得して組み込む場合は個別のライセンスと通知義務を確認してください。

Retain the copyright and permission notice for the project's original code under [MIT](LICENSE). External data retains its own terms. This source archive includes a [dependency inventory](DEPENDENCIES.md). Packages are installed separately. Check their individual licenses and notices before redistributing a bundled build.
