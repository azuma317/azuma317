# CLAUDE.md

## 目的

GitHub プロフィール用の公開リポジトリです。`README.md` はそのままプロフィールページに表示されるため、開発者向けの説明はこのファイルに書きます。

## 構成

- `src/index.js`: ビルドの入口。`src/config.js` に設定があります
- `src/updaters/`: 公開アクティビティとコントリビューションの取得、README の区間置換（`replaceSection.js`）
- `src/svg/`: `profile/skyline.svg` の描画
- `preview/`: skyline の確認用ページ。`scenarios.js` のサンプルデータはテストでも使います
- `test/`: `pnpm test`（`node --test`）で実行するテスト
- `src/images/`: README と activity 区間が公開 URL で参照する画像。移動や改名をするとリンクが切れます（`icons/` は `actionIcon("<name>", ...)` から参照されます）
- `.github/workflows/autoupdate.yml`: 毎時ビルドし、差分を `main` に push します

## コマンド

```bash
pnpm install
```

```bash
pnpm test
```

```bash
pnpm run build
```

```bash
pnpm run preview
```

`pnpm run preview` は、サンプルデータごとの skyline をデスクトップ幅とスマホ幅で並べたページを `preview/dist/index.html` に書き出します（コミット対象外）。ネットワークには接続しません。

npm の依存パッケージはありません。Node と pnpm のバージョンは `.tool-versions` を参照してください。`GITHUB_TOKEN` は任意です（API のレート制限を緩めるため。`.env` に置けば読み込まれます）。

## 注意

- `pnpm run build` は `README.md` と `profile/skyline.svg` を書き換えます。意図しない差分はコミットしないでください。
- `README.md` の `<!--START_SECTION:activity-->` と `<!--END_SECTION:activity-->` の間は自動生成です。手で編集せず、この2つのコメントも変更しないでください。
