# RAINBOW-CLIMBERS Supabase 接続・実装状況

## 対象プロジェクト
- Supabase project ref: `urlkupivhliwzdgdkygr`
- Edge Function: `rainbow-climbers-api`
- API URL: `https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/rainbow-climbers-api`

## 反映済み
- [x] AevOmikuji既存セッションの検証
- [x] 管理者権限のサーバー側検証
- [x] ゲーム専用ニックネームの取得・保存・変更API
- [x] ゲーム専用ニックネーム用テーブル
- [x] オンラインマッチング用テーブルとRPC
- [x] BOT補充名をBOT1、BOT2…の連番に変更
- [x] マッチ参加者ごとの状態JSON保存
- [x] プレイヤー状態の更新・取得API
- [x] BOT状態を配信する処理
- [x] RLS有効化、anon/authenticatedからの直接アクセス拒否
- [x] Edge Function version 7をACTIVEとしてデプロイ

## テーブル
- `rainbow_climbers_presence`：ゲーム専用オンライン状態・難易度
- `rainbow_climbers_matches`：マッチ状態
- `rainbow_climbers_match_players`：参加者、表示名、トロフィー、同期状態
- `rainbow_climbers_profiles`：ゲーム専用ニックネーム
- `rainbow_climbers_rooms` と `rainbow_climbers_room_players`：旧ルーム方式の互換用

## APIアクション
- `session-check`
- `profile-get` / `profile-set`
- `presence-heartbeat` / `public-stats`
- `matchmaking-join` / `matchmaking-poll` / `matchmaking-leave`
- `state-update` / `state-poll`

## マッチング・BOT
- 難易度別（EASY／NORMAL／HARD）、定員別（7人／10人）に待機キューを分離。
- 満員時は3秒カウントダウン、最大30秒経過時は不足枠をBOT1から順に補充し、その後3秒カウントダウン。
- 7人戦の最大BOT数は6、10人戦の最大BOT数は9。
- BOTの試合中状態は、最初の人間プレイヤーをシミュレーション担当として配信する。

## ニックネーム
- 初回設定は2〜16文字。後からゲーム内ロビーで変更可能。
- AevOmikujiのユーザー名とは別管理。
- 管理者の表示名はサーバー検証後に「管理者」とする。
- 進行中マッチは参加時の表示名を維持し、変更は次回マッチから反映。

## 同期方式・未完了事項
現在はHTTP APIを約200ms間隔で呼び出す基本同期です。専用WebSocket／Supabase Realtimeではありません。
以下は未完了・未検証です。
- 実機複数端末での同期品質・遅延・負荷検証
- プレイヤー同士の接触ノックバックの完全なサーバー権威型同期
- 全参加者の最終順位集約
- 観戦中の全状態同期
- 切断・再接続時の復帰
- 競合更新・不正座標・連打等への追加対策

オンライン対戦の完全完成とはまだ扱いません。

## SQL migration
- `supabase/migrations/20261212_rainbow_climbers_multiplayer.sql`
- `supabase/migrations/20261212_rainbow_climbers_matchmaking.sql`
- `supabase/migrations/20261212_rainbow_climbers_match_player_trophies.sql`
- `supabase/migrations/20261212_rainbow_climbers_game_profiles_and_state_sync.sql`

## セキュリティ
- Service role keyはEdge Functionのサーバー環境だけで使用。ブラウザーへ配置しない。
- プロフィール・マッチ参加者・試合状態テーブルはRLSを有効化し、anon/authenticatedの直接アクセスを拒否。
- ニックネーム、参加者名、管理者表示名はEdge Functionで制御する。
- 管理者名「管理者」はサーバーが管理者セッションと有効状態を確認した場合だけ付与。


## ゲーム専用お問い合わせ

- Migration: `supabase/migrations/20261212_rainbow_climbers_dedicated_support.sql`
- Tables: `rainbow_climbers_support_requests`, `rainbow_climbers_support_messages`
- Edge actions: `support-create`, `support-list`, `support-thread`, `support-additional`, `support-admin-list`, `support-admin-reply`, `support-admin-resolve`
- ゲーム用の問い合わせデータはAevOmikuji既存問い合わせテーブルに書き込まない。
- 問い合わせ送信・スレッド照会・追加情報送信はログイン不要。受付IDとランダム照会キーで所有確認し、DBには照会キーのSHA-256ハッシュだけを保存する。
- Edge Function `rainbow-climbers-api` は共通署名セッションを検証し、管理者操作はDB上の有効な管理者情報を再確認する。
- 再接続用 action: `matchmaking-resume`。ページ再読み込み後にアクティブな参加マッチと自身の直近状態を取得する。
