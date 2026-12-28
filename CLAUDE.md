# CLAUDE.md

## 目的

GitHub プロフィール用の公開リポジトリです。`README.md` はそのままプロフィールページに表示されるため、開発者向けの説明はこのファイルに書きます。

## 構成

- `src/index.js`: ビルドの入口。`src/config.js` に設定があります
- `src/updaters/`: 公開アクティビティとコントリビューションの取得
- `src/svg/`: `profile/skyline.svg` の描画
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

`pnpm run build` には `GITHUB_TOKEN` が必要です（`.env.example` を参照）。

## 注意

- `pnpm run build` は `README.md` と `profile/skyline.svg` を書き換えます。意図しない差分はコミットしないでください。
- `README.md` の `<!--START_SECTION:activity-->` と `<!--END_SECTION:activity-->` の間は自動生成です。手で編集せず、この2つのコメントも変更しないでください。
