# RAINBOW-CLIMBERS Supabase 接続セットアップ

この手順は、既存のAevOmikuji Supabaseプロジェクトにゲーム専用のバックエンドを追加するものです。おみくじの既存テーブル・認証API・プレゼンス集計は変更しません。

## 対象プロジェクト

- Supabase project ref: `urlkupivhliwzdgdkygr`
- ゲームAPI名: `rainbow-climbers-api`
- API URL: `https://urlkupivhliwzdgdkygr.supabase.co/functions/v1/rainbow-climbers-api`

## 追加したソース

- SQL migration: [20261212_rainbow_climbers_multiplayer.sql](https://github.com/mylifereading6666-oss/AevOmikuji/blob/main/supabase/migrations/20261212_rainbow_climbers_multiplayer.sql)
- Edge Function: [rainbow-climbers-api/index.ts](https://github.com/mylifereading6666-oss/AevOmikuji/blob/main/supabase/functions/rainbow-climbers-api/index.ts)

## 1. SQLを適用

1. [Supabase SQL Editor](https://supabase.com/dashboard/project/urlkupivhliwzdgdkygr/sql/new) を開く。
2. 上記SQL migrationのGitHubページを開き、ファイル全体をコピーする。
3. SQL Editorの新しいクエリに貼り付ける。
4. 実行する。
5. 成功メッセージを確認する。エラーが出た場合は、同じSQLを何度も実行せず、エラー全文を確認する。

追加されるのは `rainbow_climbers_*` のテーブルと関数だけです。RLSを有効にし、一般ユーザーからの直接アクセスを拒否して、Edge Functionのサーバー側からだけ操作できるようにします。

## 2. Edge Functionをデプロイ

1. [Supabase Edge Functions](https://supabase.com/dashboard/project/urlkupivhliwzdgdkygr/functions) を開く。
2. **Deploy a new function** → **Via Editor** を選択する。
3. Function nameを `rainbow-climbers-api` にする。
4. GitHubの `rainbow-climbers-api/index.ts` の内容をエディターへ貼り付ける。
5. **Deploy function** を押し、デプロイ完了を確認する。

Supabase Dashboardから関数を作成・編集・デプロイできます。Dashboardエディターの編集にはGitのバージョン管理・ロールバックがないため、正本はこのGitHubリポジトリに置いています。

## セキュリティ上の注意

- `SUPABASE_SERVICE_ROLE_KEY` はEdge Function内でのみ使います。
- service role key、secret key、管理者パスワードをブラウザーやGitHubの公開ファイルに貼り付けないでください。
- このゲームAPIはAevOmikujiが発行した署名付きセッションをサーバー側で検証します。
- 管理者名「管理者」はサーバーが管理者セッションを確認した場合だけ設定します。

## 現在の実装範囲

このバックエンド初期段階では、認証検証、ゲーム専用オンライン人数、待機ルーム作成、人数・難易度別のマッチング、30秒後のBOT枠補充、3秒後開始のルーム状態を用意しています。

**まだプレイヤー移動・ジャンプ・着地・脱落・BOTの試合状態同期は実装完了していません。** SQL適用とEdge Functionデプロイだけでオンライン対戦が完成するわけではありません。ゲーム側の通信実装と動作確認を別途完了させます。
