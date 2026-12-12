# RAINBOW-CLIMBERS Supabase 接続・実装状況

## 対象プロジェクト
- Supabase project ref: `urlkupivhliwzdgdkygr`
- Edge Function: `rainbow-climbers-api`
- API URL: `https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/rainbow-climbers-api`

## 反映済み
- [x] 管理者ログイン時の全実績・全カテゴリートロフィー解除表示（全難易度100%、一般プレイヤーの実績データは変更しない）
- [x] 管理者ログインでのキャラクター作成・保存・選択・削除
- [x] 管理者キャラクターと一般プレイヤーキャラクターの保存先分離
- [x] 管理者キャラクターのオンライン対戦外見同期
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
- [x] Edge Function version 17をACTIVEとしてデプロイ
- [x] マッチ再接続時の参加者・直近状態取得
- [x] 切断参加者の最終通信時刻による表示制御
- [x] 再接続時の脱落・ゴール済み状態の復元

## テーブル
- `aev_omikuji_admin_characters`：管理者専用の保存キャラクター（RLS有効、anon/authenticatedからの直接アクセス拒否、service_roleのみ）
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
- `matchmaking-resume`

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

## BOTホスト引継ぎ・最終順位
- `rainbow_climbers_matches.host_actor_key` と `host_lease_until` を使用し、活動中の人間プレイヤーからサーバー側でBOTシミュレーション担当を選出。
- 担当者の最終通信が8秒以上途絶えた場合、次の活動中プレイヤーへ引継ぎ。
- `state-update` は進行度の異常な急増、完了後の状態変更、ホスト以外のBOT状態送信を拒否。
- `rainbow_climbers_finalize_match` が全人間プレイヤーとBOTの完了後に最終順位をサーバーで集約し、試合状態へ保存。
- BOTの物理演算は引き続き選出されたクライアント上で実行。サーバー権威型の物理演算・接触判定ではない。

## 同期方式・残る検証事項
現在はHTTP APIを約200ms間隔で呼び出すポーリング方式です。専用WebSocket／Supabase Realtimeではありません。

実装済みの接続復帰処理：
- `last_seen_at` を状態更新ごとに保存し、最終通信から8秒を超えた参加者モデルを一時的に非表示にする。
- 接続が戻り状態更新が届くと、参加者モデルを再表示する。
- ページ再読み込み後は `matchmaking-resume` で進行中マッチと自身の状態を取得する。
- 再接続時に脱落・ゴール済み状態を復元し、操作可能状態へ誤って戻さず観戦を継続する。

残る未完了・未検証事項：
- 複数端末での同期品質・遅延・負荷検証
- プレイヤー同士の接触ノックバックの完全なサーバー権威型同期
- WebSocket／Supabase Realtimeへの移行
- BOTホスト引継ぎ・サーバー最終順位の実戦確認
- 通信競合・不正座標・連打等への追加対策と負荷試験

したがって、接続復帰の基本処理は実装済みですが、オンライン対戦全体を実機検証済み・完全完成とは扱いません。

## SQL migration
以下の変更はSupabaseプロジェクトへ適用済みです。SQLファイルはAevOmikujiリポジトリの`supabase/migrations/`で管理しています。
- オンラインマッチング・参加者・状態同期
- ゲーム専用プロフィール・プレゼンス
- トロフィー・キャラクター外見の同期
- ゲーム専用お問い合わせ

## セキュリティ
- Service role keyはEdge Functionのサーバー環境だけで使用。ブラウザーへ配置しない。
- プロフィール・マッチ参加者・試合状態テーブルはRLSを有効化し、anon/authenticatedの直接アクセスを拒否。
- ニックネーム、参加者名、管理者表示名はEdge Functionで制御する。
- 管理者名「管理者」はサーバーが管理者セッションと有効状態を確認した場合だけ付与。


## ゲーム専用お問い合わせ

- Migration: Supabaseプロジェクトへ適用済み（SQLファイルはこのリポジトリには含めていません）。
- Tables: `rainbow_climbers_support_requests`, `rainbow_climbers_support_messages`
- Edge actions: `support-create`, `support-list`, `support-thread`, `support-additional`, `support-admin-list`, `support-admin-reply`, `support-admin-resolve`
- ゲーム用の問い合わせデータはAevOmikuji既存問い合わせテーブルに書き込まない。
- 問い合わせ送信・スレッド照会・追加情報送信はログイン不要。受付IDとランダム照会キーで所有確認し、DBには照会キーのSHA-256ハッシュだけを保存する。
- Edge Function `rainbow-climbers-api` は共通署名セッションを検証し、管理者操作はDB上の有効な管理者情報を再確認する。
- 再接続用 action: `matchmaking-resume`。ページ再読み込み後にアクティブな参加マッチと自身の直近状態を取得する。
