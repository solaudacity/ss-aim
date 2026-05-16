# VTuber事務所アプリ ミニゲーム機能

Flutter + Flame 実装版。 `要件定義書 v1.0` 準拠。

## クイックスタート

```bash
cd flutter_app
flutter pub get
flutter run            # 接続中のシミュレータ/実機で起動
flutter test           # 共通テスト
```

`flutter` SDK は 3.19 以降推奨。

## 構成

```
flutter_app/
├── pubspec.yaml
├── assets/
│   ├── config/point_config.json     # クライアント側フォールバック値
│   └── charts/                       # G02 リズム譜面 (easy/normal/hard)
└── lib/
    ├── main.dart                     # 起動エントリ
    ├── app.dart                      # MaterialApp
    ├── games/
    │   ├── shared/                   # PointConfig / BaseMiniGame / 結果モデル / 送信
    │   ├── oshi_catch/               # G01 推しキャッチ！
    │   ├── rhythm_tap/               # G02 リズム配信タップ
    │   └── collab_puzzle/            # G03 コラボスケジュールパズル
    ├── screens/                      # Hub / Tutorial / Result / Settings
    ├── services/                     # RemoteConfig / Audio / Offline / Settings
    ├── state/                        # Riverpod providers
    └── widgets/                      # GameShell (一時停止/カウントダウン/送信)
```

## API 周りの状態

要件 6 のサーバー連携 (`play_start` / `play_end`) は本タスクでは **未実装**。

- `RemoteConfigService.remoteFetcher` フックを差し込めば即サーバー駆動に切替可能
- `ScoreSubmitter.apiClient` フックで送信を有効化、未指定時はオフラインキューへ自動退避
- 復旧時に `ScoreSubmitter.instance.flushQueue()` を呼べばまとめて再送

それ以外 (チュートリアル / リザルト / シェア / 一時停止 / オフラインキュー /
BGM・SE切替 / ハイスコア・本日獲得・プレイ回数の集計 / 3ゲーム本体) は実装済み。

## ポイント設定

`assets/config/point_config.json` （バンドル）または
リモートコンフィグで一括管理。
ゲームロジックは `PointConfig.oshiCatch.normal` 等のキー参照のみ。
