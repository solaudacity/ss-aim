import 'package:flame/components.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../shared/base_mini_game.dart';
import '../shared/game_result.dart';
import '../shared/point_config.dart';
import '../../services/audio_service.dart';
import 'components/falling_item.dart';
import 'components/score_hud.dart';

/// G01 推しキャッチ！ の FlameGame 実装。
class OshiCatchGame extends FlameMiniGame {
  OshiCatchGame({required super.sessionId})
      : super(totalSeconds: PointConfig.oshiCatch.playSeconds.toDouble());

  @override
  GameKind get kind => GameKind.oshiCatch;

  final FallingItemSpawner _spawner = FallingItemSpawner();
  double _spawnTimer = 0;

  /// 仕様 4.1: 30秒で1.3倍、45秒で1.5倍。
  double get speedMultiplier {
    final el = elapsedSeconds;
    if (el >= 45) return PointConfig.oshiCatch.speedMultAt45s;
    if (el >= 30) return PointConfig.oshiCatch.speedMultAt30s;
    return 1.0;
  }

  /// 被弾時の赤フラッシュ表現用。
  final ValueNotifier<double> hitFlash = ValueNotifier<double>(0);

  @override
  Color backgroundColor() => const Color(0xFF211C2E);

  @override
  Future<void> onInitialize() async {
    await add(OshiCatchHud());
  }

  @override
  void update(double dt) {
    super.update(dt);
    if (!isRunning) return;
    _spawnTimer -= dt;
    if (_spawnTimer <= 0) {
      _spawnTimer = _spawner.pickSpawnInterval();
      _spawnOne();
    }
    // フラッシュ減衰
    if (hitFlash.value > 0) {
      hitFlash.value = (hitFlash.value - dt * 2.5).clamp(0, 1);
    }
  }

  void _spawnOne() {
    const itemSize = 64.0;
    final kind = _spawner.pickKind();
    final x = _spawner.pickX(size.x, itemSize);
    final speed = _spawner.pickFallSpeed();
    add(FallingItem(
      kind: kind,
      fallSpeed: speed,
      startPosition: Vector2(x, -itemSize),
    ));
  }

  void onItemTapped(FallingItem item) {
    switch (item.kind) {
      case FallingItemKind.normal:
        recordEvent('catch_normal', PointConfig.oshiCatch.normal);
        AudioService.instance.playSe('oshi_catch/tap.wav');
      case FallingItemKind.rare:
        recordEvent('catch_rare', PointConfig.oshiCatch.rare);
        AudioService.instance.playSe('oshi_catch/rare.wav');
      case FallingItemKind.anti:
        recordEvent('hit_anti', PointConfig.oshiCatch.antiHit);
        HapticFeedback.mediumImpact();
        hitFlash.value = 1.0;
        AudioService.instance.playSe('oshi_catch/hit.wav');
    }
  }

  @override
  Map<String, dynamic> buildMetadata() {
    final normal =
        events.where((e) => e.type == 'catch_normal').length;
    final rare = events.where((e) => e.type == 'catch_rare').length;
    final anti = events.where((e) => e.type == 'hit_anti').length;
    return <String, dynamic>{
      'normalCount': normal,
      'rareCount': rare,
      'antiCount': anti,
    };
  }

  @override
  void onPause() {
    super.onPause();
    AudioService.instance.pauseBgm();
  }

  @override
  void onResume() {
    super.onResume();
    AudioService.instance.resumeBgm();
  }
}
