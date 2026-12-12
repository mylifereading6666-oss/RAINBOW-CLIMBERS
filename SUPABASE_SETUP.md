# RAINBOW-CLIMBERS Supabase 接続状況

この文書は、既存のAevOmikuji Supabaseプロジェクトに追加したゲーム専用バックエンドの構成と現在の反映状況を記録します。

## 対象プロジェクト

- Supabase project ref: `urlkupivhliwzdgdkygr`
- ゲームAPI名: `rainbow-climbers-api`
- API URL: `https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/rainbow-climbers-api`

## 反映状況

- [x] ゲーム専用SQL migrationを適用
- [x] ゲーム専用テーブル3個を作成
- [x] 全テーブルでRLSを有効化
- [x] anon / authenticated の直接アクセスを拒否
- [x] Edge Functionをデプロイ（version 3）
- [x] 難易度別オンライン人数APIを追加
- [x] 自動マッチメイキング用テーブル・RPCを追加
- [x] ルーム式ロビーを自動マッチメイキング式に変更
- [x] SQLでルーム作成・参加者登録・退出をテスト
- [ ] GitHub Pagesの最新コミットのデプロイ・実機確認（未確認）

### 追加されたテーブル

- `rainbow_climbers_presence`
- `rainbow_climbers_rooms`
- `rainbow_climbers_room_players`（旧ルーム方式・互換用）
- `rainbow_climbers_matches`
- `rainbow_climbers_match_players`

### Edge Functionの主な処理

- AevOmikuji署名付きセッションの検証
- サーバー側での管理者権限確認
- EASY／NORMAL／HARD別オンライン人数の集計
- 難易度・定員別の自動マッチメイキング
- マッチング待機・状態取得・退出
- 同じ人数・難易度のマッチへの自動参加
- 30秒経過時の不足枠BOT補充
- 定員到達または待機終了後の3秒カウントダウン状態

- [x] SQL内でマッチング参加・状態取得・退出RPCを実行するテスト（ロールバック付き）

## ソースコード

- SQL migration: [20261212_rainbow_climbers_multiplayer.sql](https://github.com/mylifereading6666-oss/AevOmikuji/blob/main/supabase/migrations/20261212_rainbow_climbers_multiplayer.sql) および [20261212_rainbow_climbers_matchmaking.sql](https://github.com/mylifereading6666-oss/AevOmikuji/blob/main/supabase/migrations/20261212_rainbow_climbers_matchmaking.sql)
- Edge Function: [rainbow-climbers-api/index.ts](https://github.com/mylifereading6666-oss/AevOmikuji/blob/main/supabase/functions/rainbow-climbers-api/index.ts)

## セキュリティ

- `SUPABASE_SERVICE_ROLE_KEY` はEdge Functionのサーバー環境でのみ使用します。
- service role key、secret key、管理者パスワードをブラウザーや公開GitHubファイルに配置しません。
- Edge FunctionはAevOmikujiが発行した署名付きセッションを検証します。
- 管理者名「管理者」は、サーバーが管理者セッションと有効状態を確認した場合だけ付与します。
- ゲーム専用オンライン人数はAevOmikujiのプレゼンス集計に混ぜません。

## 現在の未完了機能

**オンラインレースの試合中同期は未実装です。** 以下は今後の開発対象です。

- プレイヤーの移動・ジャンプ・着地・落下・ゴールの同期
- 接触・ノックバックの同期
- BOTの共通試合状態と動作同期
- 観戦中の試合状態・順位同期
- 切断・再接続時の復帰処理
- 複数端末を使った実際のオンライン対戦テスト

そのため、現在はオンライン接続基盤・難易度別人数集計・自動マッチメイキングまでの実装であり、オンラインレースが完成した状態ではありません。

## Dashboard

- [Supabase SQL Editor](https://supabase.com/dashboard/project/urlkupivhliwzdgdkygr/sql/new)
- [Supabase Edge Functions](https://supabase.com/dashboard/project/urlkupivhliwzdgdkygr/functions)
