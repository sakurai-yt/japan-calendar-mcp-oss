# 貢献方法 / Contributing

- [導入手順](README.md)に従い、変更後に `npm run check` を実行します。テストには公開情報か架空のデータを使い、日英の応答と境界条件を確認してください。
- 祝日の変更には公表元URLと版を添え、原本・変換処理・検証値・辞書・対象年を一緒に確認してください。生成JSONだけを編集しないでください。
- PRには目的と検証結果を書き、自分が権利を持つコードを[MIT](LICENSE)で提供してください。第三者データは[出典と利用条件](NOTICE.md)を明示してください。

Follow the [setup guide](README.en.md) and run `npm run check`. Use public or fictional examples, cover both locales and test boundary cases. For data changes cite the original source and revision. Review the snapshot, importer, expected hash, translations and date ranges together. Regenerate JSON from source. Describe the change and tests in your pull request. Contribute code you can license under [MIT](LICENSE) and document [third-party terms](NOTICE.md).
