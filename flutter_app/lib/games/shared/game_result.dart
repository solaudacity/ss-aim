import 'package:flutter/foundation.dart';

/// ゲーム種別。
enum GameKind { oshiCatch, rhythmTap, collabPuzzle }

extension GameKindX on GameKind {
  String get id {
    switch (this) {
      case GameKind.oshiCatch:
        return 'G01';
      case GameKind.rhythmTap:
        return 'G02';
      case GameKind.collabPuzzle:
        return 'G03';
    }
  }

  String get displayName {
    switch (this) {
      case GameKind.oshiCatch:
        return '推しキャッチ！';
      case GameKind.rhythmTap:
        return 'リズム配信タップ';
      case GameKind.collabPuzzle:
        return 'コラボスケジュールパズル';
    }
  }
}

/// サーバー側で再計算検証する為のイベントログ1件。
@immutable
class GameEvent {
  const GameEvent({
    required this.timeMs,
    required this.type,
    required this.points,
    this.extra,
  });

  final int timeMs;
  final String type;
  final int points;
  final Map<String, dynamic>? extra;

  Map<String, dynamic> toJson() => {
        'timeMs': timeMs,
        'type': type,
        'points': points,
        if (extra != null) 'extra': extra,
      };
}

/// ゲーム終了時のリザルト。
@immutable
class GameResult {
  const GameResult({
    required this.kind,
    required this.sessionId,
    required this.rawScore,
    required this.finalScore,
    required this.playedAt,
    required this.playDurationMs,
    required this.events,
    this.isNewHighScore = false,
    this.metadata = const <String, dynamic>{},
  });

  final GameKind kind;
  final String sessionId;

  /// 集計上のスコア（マイナスも有り得る）。
  final int rawScore;

  /// 仕様 4.1: 0未満は0にクランプした値。リワード加算はこちらを使う。
  final int finalScore;

  final DateTime playedAt;
  final int playDurationMs;
  final List<GameEvent> events;
  final bool isNewHighScore;
  final Map<String, dynamic> metadata;

  GameResult copyWith({bool? isNewHighScore}) => GameResult(
        kind: kind,
        sessionId: sessionId,
        rawScore: rawScore,
        finalScore: finalScore,
        playedAt: playedAt,
        playDurationMs: playDurationMs,
        events: events,
        isNewHighScore: isNewHighScore ?? this.isNewHighScore,
        metadata: metadata,
      );

  Map<String, dynamic> toJson() => {
        'gameId': kind.id,
        'sessionId': sessionId,
        'rawScore': rawScore,
        'finalScore': finalScore,
        'playedAt': playedAt.toUtc().toIso8601String(),
        'playDurationMs': playDurationMs,
        'events': events.map((e) => e.toJson()).toList(),
        'metadata': metadata,
      };
}
