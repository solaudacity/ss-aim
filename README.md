# Ss aim

タスク管理・習慣トラッキング・体重管理を統合した個人ツール。
Firebaseでクラウド保存、Googleカレンダーと双方向同期します。

公開URL（GitHub Pages設定後）: https://solaudacity.github.io/ss-aim/

---

## 🚀 セットアップ手順

### ステップ1: 依存関係のインストール

ターミナルで以下を実行:

```bash
cd ss-aim
npm install
```

### ステップ2: 環境変数の設定

`.env.example` を `.env` という名前でコピー:

```bash
cp .env.example .env
```

`.env` を VS Code で開き、各値を自分の Firebase / Google Cloud Console の値に書き換える。

```
VITE_FIREBASE_API_KEY=ここを書き換える
VITE_FIREBASE_AUTH_DOMAIN=ここを書き換える
... (全部書き換える)
```

⚠️ 値はクオート（"）で囲まない。`=` の後ろにそのまま貼る。

### ステップ3: ローカル起動

```bash
npm run dev
```

ブラウザで http://localhost:5173/ss-aim/ を開く。

---

## 🌐 GitHub Pages で公開

### 初回のみ: GitHub にリポジトリ作成

1. https://github.com/new でリポジトリ作成
   - Repository name: `ss-aim`
   - Public または Private（どちらでもOK）
   - 「Add a README」「Add .gitignore」「Add license」は **チェックしない**
2. 作成画面で表示されるコマンドの代わりに、以下を実行:

```bash
cd ss-aim
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/solaudacity/ss-aim.git
git push -u origin main
```

### 公開: ビルドとデプロイ

```bash
npm run deploy
```

これで `https://solaudacity.github.io/ss-aim/` に公開されます。

初回は GitHub の Settings → Pages で:
- Source: `gh-pages` ブランチ → Save

### 更新: コード変更後

変更したら:
```bash
git add .
git commit -m "更新内容のメモ"
git push
npm run deploy
```

---

## 🔧 トラブルシューティング

### ログインがpopup blockedで動かない
ブラウザのポップアップブロックを解除する。

### Googleカレンダー連携で401エラー
トークンの期限切れ。ログアウト→再ログインで治る。

### `.env`を書き換えても反映されない
Viteは`.env`変更時にdevサーバーの再起動が必要。`Ctrl+C` → `npm run dev` で再起動。

### GitHub Pagesで `Failed to load module script` エラー
`vite.config.js` の `base` がリポジトリ名と一致しているか確認（`/ss-aim/`）。

---

## 📁 ファイル構成

```
ss-aim/
├── .env                # 環境変数（gitignore対象）
├── .env.example        # 環境変数のテンプレート
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── main.jsx        # エントリーポイント
    ├── App.jsx         # メインコンポーネント
    ├── firebase.js     # Firebase接続
    └── gcal.js         # Googleカレンダー連携
```

---

## ✨ 主な機能

- ✅ Googleログイン（Firebase Authentication）
- ☁️ クラウド自動同期（Firestore）
- 🗓️ Googleカレンダー双方向同期（「Ss aim」専用カレンダーを自動作成）
- 📊 ダッシュボード / タスク管理 / 習慣 / 体重
- 📤 JSONエクスポート/インポート

---

## 🔒 セキュリティ

- `.env` は Git にコミットしない設定済み
- Firestore のセキュリティルールでログイン中のユーザーだけが自分のデータにアクセス可能
- リポジトリを Public にしても API キーは漏れない（環境変数）
- GitHub Pages の URL は推測されにくい構成（リポジトリ名次第）
