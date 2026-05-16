import 'package:flutter/foundation.dart';

import '../../services/remote_config_service.dart';

/// 全ミニゲームのポイント設定を中央集権的に管理する。
///
/// 仕様 2.3 / 3 章を満たすため、ゲームロジックは数値リテラルを直接書かず
/// `PointConfig.oshiCatch.normal` のようにキー参照する。
class PointConfig {
  PointConfig._();

  static late OshiCatchPoints oshiCatch;
  static late RhythmPoints rhythm;
  static late PuzzlePoints puzzle;
  static bool _loaded = false;

  static bool get isLoaded => _loaded;

  static Future<void> load({RemoteConfigService? service}) async {
    final svc = service ?? RemoteConfigService.instance;
    final json = await svc.fetch('point_config');
    oshiCatch = OshiCatchPoints.fromJson(_asMap(json['oshiCatch']));
    rhythm = RhythmPoints.fromJson(_asMap(json['rhythm']));
    puzzle = PuzzlePoints.fromJson(_asMap(json['puzzle']));
    _loaded = true;
  }

  static Map<String, dynamic> _asMap(Object? v) {
    if (v is Map<String, dynamic>) return v;
    if (v is Map) return Map<String, dynamic>.from(v);
    return <String, dynamic>{};
  }
}

@immutable
class OshiCatchPoints {
  const OshiCatchPoints({
    required this.normal,
    required this.rare,
    required this.antiHit,
    required this.dailyCap,
    required this.playLimit,
    required this.playSeconds,
    required this.speedMultAt30s,
    required this.speedMultAt45s,
  });

  final int normal;
  final int rare;
  final int antiHit;
  final int dailyCap;
  final int playLimit;
  final int playSeconds;
  final double speedMultAt30s;
  final double speedMultAt45s;

  factory OshiCatchPoints.fromJson(Map<String, dynamic> json) {
    return OshiCatchPoints(
      normal: _i(json['normal'], 10),
      rare: _i(json['rare'], 30),
      antiHit: _i(json['antiHit'], -20),
      dailyCap: _i(json['dailyCap'], 500),
      playLimit: _i(json['playLimit'], 3),
      playSeconds: _i(json['playSeconds'], 60),
      speedMultAt30s: _d(json['speedMultAt30s'], 1.3),
      speedMultAt45s: _d(json['speedMultAt45s'], 1.5),
    );
  }
}

@immutable
class RhythmPoints {
  const RhythmPoints({
    required this.perfect,
    required this.good,
    required this.miss,
    required this.multEasy,
    required this.multNormal,
    required this.multHard,
    required this.fullCombo,
    required this.perfectWindowMs,
    required this.goodWindowMs,
  });

  final int perfect;
  final int good;
  final int miss;
  final double multEasy;
  final double multNormal;
  final double multHard;
  final int fullCombo;
  final int perfectWindowMs;
  final int goodWindowMs;

  double multiplierFor(String difficulty) {
    switch (difficulty.toLowerCase()) {
      case 'easy':
        return multEasy;
      case 'hard':
        return multHard;
      case 'normal':
      default:
        return multNormal;
    }
  }

  factory RhythmPoints.fromJson(Map<String, dynamic> json) {
    return RhythmPoints(
      perfect: _i(json['perfect'], 5),
      good: _i(json['good'], 2),
      miss: _i(json['miss'], 0),
      multEasy: _d(json['multEasy'], 1.0),
      multNormal: _d(json['multNormal'], 1.5),
      multHard: _d(json['multHard'], 2.0),
      fullCombo: _i(json['fullCombo'], 100),
      perfectWindowMs: _i(json['perfectWindowMs'], 50),
      goodWindowMs: _i(json['goodWindowMs'], 120),
    );
  }
}

@immutable
class PuzzlePoints {
  const PuzzlePoints({
    required this.blockPlace,
    required this.lineClear,
    required this.perfectFill,
    required this.dailyCap,
    required this.playSeconds,
    required this.playLimit,
    required this.boardCols,
    required this.boardRows,
  });

  final int blockPlace;
  final int lineClear;
  final int perfectFill;
  final int dailyCap; // 0 は未設定扱い
  final int playSeconds;
  final int playLimit;
  final int boardCols;
  final int boardRows;

  factory PuzzlePoints.fromJson(Map<String, dynamic> json) {
    return PuzzlePoints(
      blockPlace: _i(json['blockPlace'], 10),
      lineClear: _i(json['lineClear'], 50),
      perfectFill: _i(json['perfectFill'], 100),
      dailyCap: _i(json['dailyCap'], 0),
      playSeconds: _i(json['playSeconds'], 60),
      playLimit: _i(json['playLimit'], 3),
      boardCols: _i(json['boardCols'], 6),
      boardRows: _i(json['boardRows'], 8),
    );
  }
}

int _i(Object? v, int fallback) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

double _d(Object? v, double fallback) {
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v) ?? fallback;
  return fallback;
}
