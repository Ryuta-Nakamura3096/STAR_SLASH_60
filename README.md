# STAR SLASH 60（スター・スラッシュ 60）

誰でも手軽に**マウス操作だけ**で遊べる60秒スコアアタックのWebゲームです。ランキング機能つき（Node.jsローカルサーバーで保存）。

## あそびかた
- **マウスをうごかす**：スターシップを操作してスターを集める（コンボ＆倍率アップ）
- **左クリック**：無敵の**ダッシュスラッシュ**！敵（メテオドローン・金色UFO）を倒すとダッシュがすぐ回復して連続ダッシュ可能！
- **フィーバー**：ゲージが100%になると7秒間レインボー無敵＆スコア2倍＆スター自動回収
- **名前ガチャボタン**：キーボードを使わずに、マウスだけでかっこいいパイロット名を決められます

## ローカルホストでの起動方法

```bash
cd /Users/ryuta/workspace/homepage1/cosmic_dash_game
npm start
```

または

```bash
node server.js
```

起動したら、ブラウザで表示されたURL（デフォルト：`http://localhost:3000`）を開いてください。  
※ポート3000が使用中の場合は自動で3001〜3010の空きポートに切り替わります。

## ファイル構成
- `server.js`：ローカル用静的配信＆ランキングAPIサーバー（依存パッケージ不要）
- `src/worker.js`：Cloudflare Workers バックエンド（`/api/rankings` → D1永続化 + 静的配信）
- `wrangler.jsonc`：Cloudflare Workers / Static Assets / D1 設定
- `schema.sql`：Cloudflare D1 ランキングテーブル作成＆初期シードSQL
- `data/rankings.json`：ローカルランキングデータ保存ファイル（初回起動時にライバル8名を自動生成）
- `public/index.html`：ゲーム画面・タイトル・リザルトUI
- `public/style.css`：ネオン宇宙デザイン＆レスポンシブスタイル
- `public/game.js`：ゲームエンジン・サウンド（Web Audio API）・ランキング通信

## Cloudflare Workers へのデプロイ
本プロジェクトは **Cloudflare Workers + Workers Static Assets + D1** 構成で本番運用し、GitHub の `main` ブランチへの push で自動デプロイ（Workers Builds）されます。

- **公開URL（`my_homepage` 経由）**: `https://rum-nakamura.pages.dev/star_slash_60`
- **Workers 直接URL**: `https://star-slash-60.ryukfunly4097.workers.dev`
- **D1 データベース**: `star-slash-60-db`（バインディング名：`DB`）
- **ビルドコマンド**: 空欄
- **デプロイコマンド**: `npx wrangler deploy`
- **ルートディレクトリ**: `/`
