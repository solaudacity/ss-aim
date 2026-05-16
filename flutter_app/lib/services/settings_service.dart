import 'package:shared_preferences/shared_preferences.dart';

/// アプリ全体の永続設定（BGM/SE/チュートリアル既読/ハイスコア/プレイ回数）。
class SettingsService {
  SettingsService._();
  static final SettingsService instance = SettingsService._();

  static const _kBgm = 'settings:bgm';
  static const _kSe = 'settings:se';
  static const _kTutorialSeen = 'settings:tutorial_seen:';
  static const _kHighScore = 'settings:high_score:';
  static const _kPlayCount = 'settings:play_count:';
  static const _kEarnedToday = 'settings:earned_today:';
  static const _kPlayCountDate = 'settings:play_count_date:';

  Future<bool> getBgmEnabled() async =>
      (await SharedPreferences.getInstance()).getBool(_kBgm) ?? true;
  Future<bool> getSeEnabled() async =>
      (await SharedPreferences.getInstance()).getBool(_kSe) ?? true;

  Future<void> setBgmEnabled(bool v) async =>
      (await SharedPreferences.getInstance()).setBool(_kBgm, v);
  Future<void> setSeEnabled(bool v) async =>
      (await SharedPreferences.getInstance()).setBool(_kSe, v);

  Future<bool> hasSeenTutorial(String gameId) async =>
      (await SharedPreferences.getInstance())
          .getBool('$_kTutorialSeen$gameId') ??
      false;

  Future<void> markTutorialSeen(String gameId) async =>
      (await SharedPreferences.getInstance())
          .setBool('$_kTutorialSeen$gameId', true);

  Future<int> getHighScore(String gameId) async =>
      (await SharedPreferences.getInstance()).getInt('$_kHighScore$gameId') ??
      0;

  /// 既存値を超えた場合のみ更新し、更新したかを返す。
  Future<bool> tryUpdateHighScore(String gameId, int score) async {
    final p = await SharedPreferences.getInstance();
    final cur = p.getInt('$_kHighScore$gameId') ?? 0;
    if (score > cur) {
      await p.setInt('$_kHighScore$gameId', score);
      return true;
    }
    return false;
  }

  /// 当日プレイ回数（日付が変わったら自動でリセット）。
  Future<int> getPlayCountToday(String gameId) async {
    final p = await SharedPreferences.getInstance();
    final today = _today();
    final storedDate = p.getString('$_kPlayCountDate$gameId');
    if (storedDate != today) {
      await p.setString('$_kPlayCountDate$gameId', today);
      await p.setInt('$_kPlayCount$gameId', 0);
      await p.setInt('$_kEarnedToday$gameId', 0);
      return 0;
    }
    return p.getInt('$_kPlayCount$gameId') ?? 0;
  }

  Future<int> getEarnedToday(String gameId) async {
    final p = await SharedPreferences.getInstance();
    await getPlayCountToday(gameId); // 日付ロールオーバを反映
    return p.getInt('$_kEarnedToday$gameId') ?? 0;
  }

  Future<void> incrementPlayCount(String gameId) async {
    final p = await SharedPreferences.getInstance();
    final cur = await getPlayCountToday(gameId);
    await p.setInt('$_kPlayCount$gameId', cur + 1);
  }

  Future<void> addEarned(String gameId, int points) async {
    final p = await SharedPreferences.getInstance();
    final cur = await getEarnedToday(gameId);
    await p.setInt('$_kEarnedToday$gameId', cur + points);
  }

  String _today() {
    final n = DateTime.now();
    final y = n.year.toString().padLeft(4, '0');
    final m = n.month.toString().padLeft(2, '0');
    final d = n.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }
}
