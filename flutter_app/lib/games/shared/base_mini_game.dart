import 'dart:async';

import 'package:flame/game.dart';

import 'game_result.dart';

/// 仕様 5.2 で要求される共通インターフェース。
///
/// 各ミニゲームの FlameGame サブクラスが mixin として実装する。
abstract class BaseMiniGame {
  GameKind get kind;
  String get sessionId;

  /// ロード済みかどうか。
  bool get isInitialized;

  /// アセットロード・設定取得など。
  Future<void> initialize();

  /// ゲーム開始。
  void startGame();

  /// 一時停止 / 再開。
  void pauseGame();
  void resumeGame();
  bool get isPaused;

  /// スコア確定。複数回呼ばれても同一結果を返す。
  GameResult endGame();

  /// 現在スコア（リアクティブ参照）。
  Stream<int> get currentScore;

  /// 残り時間 [秒]（タイムリミット系ゲーム向け）。
  Stream<double> get remainingSeconds;
}

/// FlameGame ベースの BaseMiniGame 共通実装。
abstract class FlameMiniGame extends FlameGame implements BaseMiniGame {
  FlameMiniGame({required this.sessionId, required this.totalSeconds});

  @override
  final String sessionId;

  final double totalSeconds;

  final StreamController<int> _scoreCtrl = StreamController<int>.broadcast();
  final StreamController<double> _timeCtrl =
      StreamController<double>.broadcast();
  final List<GameEvent> _events = <GameEvent>[];

  int _score = 0;
  double _elapsed = 0;
  bool _initialized = false;
  bool _running = false;
  bool _paused = false;
  bool _ended = false;
  GameResult? _finalResult;
  DateTime? _startedAt;

  @override
  bool get isInitialized => _initialized;

  @override
  bool get isPaused => _paused;

  bool get isRunning => _running && !_paused && !_ended;
  int get score => _score;
  double get elapsedSeconds => _elapsed;
  double get remaining => (totalSeconds - _elapsed).clamp(0, totalSeconds);
  List<GameEvent> get events => List<GameEvent>.unmodifiable(_events);

  @override
  Stream<int> get currentScore => _scoreCtrl.stream;
  @override
  Stream<double> get remainingSeconds => _timeCtrl.stream;

  @override
  Future<void> initialize() async {
    if (_initialized) return;
    await onInitialize();
    _initialized = true;
  }

  /// サブクラスがアセット読み込み等を行う。
  Future<void> onInitialize() async {}

  @override
  void startGame() {
    if (_running || _ended) return;
    _running = true;
    _startedAt = DateTime.now();
    _scoreCtrl.add(_score);
    _timeCtrl.add(remaining);
    onStart();
  }

  void onStart() {}

  @override
  void pauseGame() {
    if (!_running || _ended) return;
    _paused = true;
    pauseEngine();
    onPause();
  }

  @override
  void resumeGame() {
    if (!_running || _ended || !_paused) return;
    _paused = false;
    resumeEngine();
    onResume();
  }

  void onPause() {}
  void onResume() {}

  /// 任意イベントの登録（スコア差分・イベント名）。
  void recordEvent(String type, int delta, {Map<String, dynamic>? extra}) {
    if (!isRunning) return;
    _score += delta;
    _events.add(GameEvent(
      timeMs: (_elapsed * 1000).round(),
      type: type,
      points: delta,
      extra: extra,
    ));
    _scoreCtrl.add(_score);
  }

  @override
  void update(double dt) {
    super.update(dt);
    if (isRunning) {
      _elapsed += dt;
      _timeCtrl.add(remaining);
      if (totalSeconds > 0 && _elapsed >= totalSeconds) {
        _autoEnd();
      }
    }
  }

  void _autoEnd() {
    if (_ended) return;
    onTimeUp();
    endGame();
  }

  void onTimeUp() {}

  @override
  GameResult endGame() {
    if (_finalResult != null) return _finalResult!;
    _ended = true;
    _running = false;
    final raw = _score;
    final fin = raw < 0 ? 0 : raw;
    final startedAt = _startedAt ?? DateTime.now();
    final durationMs = DateTime.now().difference(startedAt).inMilliseconds;
    final result = GameResult(
      kind: kind,
      sessionId: sessionId,
      rawScore: raw,
      finalScore: fin,
      playedAt: startedAt,
      playDurationMs: durationMs,
      events: List<GameEvent>.unmodifiable(_events),
      metadata: buildMetadata(),
    );
    _finalResult = result;
    onEnd(result);
    return result;
  }

  /// サブクラスがリザルトに含めたい補足情報を返す。
  Map<String, dynamic> buildMetadata() => const <String, dynamic>{};

  void onEnd(GameResult result) {}

  @override
  void onRemove() {
    _scoreCtrl.close();
    _timeCtrl.close();
    super.onRemove();
  }
}
