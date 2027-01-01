# 祝日データ 2026-12-22.1

## 原本と変換

内閣府「国民の祝日について」のCSVを2026-12-22 21:34 JSTに取得。原本は [syukujitsu.csv](syukujitsu.csv)。1955〜2027年の73年、見出しを除く1,067行、原名23種類を収録する。原本のSHA-256は `cec37a743c96995cdb9cb52b685c9003634682a9b0e1a640a6b9b96881fe964a`。[内閣府の解説](https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html)・[配布CSV](https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv)

Japan Calendar MCPがCSVをCP932で読み、日付をISO形式に変換し、原名と休日区分を保存した。配列の順序は「原名、区分」。曜日、日英の表示名、予測はプロジェクトで付加する。英訳は法令英訳を参考にした表示用訳で、旧称と式典にも個別訳を用いる。内閣府コンテンツには原則として公共データ利用規約第1.0版が適用される。商用利用・加工・再配布時も出典と加工主体を明示し、第三者の権利を尊重する。[変換データ](../src/holidays/official.json)・[日英辞書](../src/holidays/names.ts)・[祝日法英訳](https://www.japaneselawtranslation.go.jp/ja/laws/download/4846/09/s23Aa001780204en16.0_h30A57.pdf)・[内閣府利用規約](https://www.cao.go.jp/notice/rule.html)・[公共データ利用規約](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)

## 制度と対象範囲

| 対象 | 本版の範囲と判定根拠 |
|---|---|
| 公表祝日 | 原本の全期間。通常の祝日945件、振替96件、挟まれた休日20件、皇室の特例6件。移動した海の日などは元の祝日の区分を維持する。 |
| 原名「休日」 | 1973年4月の振替導入から2006年末までは日曜の祝日の翌日、2007年以降は後続の祝日を飛ばした先を振替とする。1985年改正後の挟まれた休日は当時の規則を用い、旧制度の5月4日が振替にも当たる場合は振替に分類する。算出日集合と原本116件の集合の一致を変換時に検査する。 |
| 2019年 | 即位の日と即位礼正殿の儀を祝日扱いの特例として分類し、その前後の挟まれた休日を区別する。[国会での法案説明](https://www.shugiin.go.jp/Internet/itdb_kaigiroku.nsf/html/kaigiroku%2B/000219720181128007.htm) |
| 営業日モデルの制度範囲 | 2000〜2027年の全国標準をM3の基礎とする。土日と祝日法上の休日に、銀行は12/31〜1/3、国の行政機関は12/29〜1/3を追加する。個別店舗の届出・承認休日は範囲外。2000年より前は祝日照会のみ。[銀行法施行令第5条](https://laws.e-gov.go.jp/law/357CO0000000040)・[日本銀行の休日表](https://www.boj.or.jp/en/about/outline/holi.htm)・[行政機関の休日に関する法律第1条](https://laws.e-gov.go.jp/law/363AC0000000091) |
| 予測 | 現行法の固定日・第n月曜と下表の分点から算出。日曜の振替と祝日に挟まれた日を加える。2028〜2032年は明示許可時のみ利用でき、警告は日英に対応する。1954年以前・2033年以後は本版では取得不能。 |

## 予測の天文根拠

国立天文台暦計算室「二十四節気・雑節 長期版」の日本標準時による暦日を使用し、国立天文台FAQ表1と照合した。暦計算室のデータは届出不要で利用できる。予測表の作成者はJapan Calendar MCP。暦日が公表済みの祝日になるのは翌年の暦要項が官報に掲載された時点。[国立天文台FAQ・表1](https://www.nao.ac.jp/faq/a0301.html)・[暦計算室データの利用条件](https://www.nao.ac.jp/terms/faq.html)

| 年別出典 | 春分 | 秋分 |
|---|---|---|
| [2028](https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_sy.cgi?year=2028) | 3/20 | 9/22 |
| [2029](https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_sy.cgi?year=2029) | 3/20 | 9/23 |
| [2030](https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_sy.cgi?year=2030) | 3/20 | 9/23 |
| [2031](https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_sy.cgi?year=2031) | 3/21 | 9/23 |
| [2032](https://eco.mtk.nao.ac.jp/cgi-bin/koyomi/cande/phenomena_sy.cgi?year=2032) | 3/20 | 9/22 |

## 再現手順

リポジトリ直下で `npm run data:import` を実行すると固定原本から再生成できる。読み取りのみの `npm run data:check` はSHA-256と生成結果の全バイトを照合する。`npm run check` はこの照合、型検査、Vitest、ビルドを実行する。テストはNode側で独立して原本をデコードし、全行の日付と原名を逆照合する。
