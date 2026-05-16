import 'dart:math';

import 'package:flame/components.dart';
import 'package:flame/events.dart';
import 'package:flutter/material.dart';

import '../oshi_catch_game.dart';

/// 落下アイテムの種類。
enum FallingItemKind { normal, rare, anti }

/// 落下アイテム本体。
///
/// 仕様 4.1: SpriteComponent + 自前update で y座標を加算する。
/// 開発段階ではアセット未配備でも見栄え良くなるよう、Sprite無しでもCircle描画にフォールバックする。
class FallingItem extends PositionComponent
    with TapCallbacks, HasGameReference<OshiCatchGame> {
  FallingItem({
    required this.kind,
    required this.fallSpeed,
    required Vector2 startPosition,
  }) : super(
          position: startPosition,
          size: Vector2.all(64),
          anchor: Anchor.center,
        );

  final FallingItemKind kind;
  final double fallSpeed;

  /// 取得済みフラグ（多重判定防止）。
  bool _consumed = false;

  Color get _color {
    switch (kind) {
      case FallingItemKind.normal:
        return const Color(0xFFFF80AB);
      case FallingItemKind.rare:
        return const Color(0xFFFFD54F);
      case FallingItemKind.anti:
        return const Color(0xFF7E57C2);
    }
  }

  String get _label {
    switch (kind) {
      case FallingItemKind.normal:
        return '推';
      case FallingItemKind.rare:
        return '★';
      case FallingItemKind.anti:
        return 'A';
    }
  }

  @override
  void update(double dt) {
    super.update(dt);
    if (_consumed) return;
    position.y += fallSpeed * dt * game.speedMultiplier;
    // 画面外へ消えたら除去。
    if (position.y - size.y / 2 > game.size.y) {
      removeFromParent();
    }
  }

  @override
  void onTapDown(TapDownEvent event) {
    if (_consumed) return;
    _consumed = true;
    game.onItemTapped(this);
    removeFromParent();
  }

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    final r = size.x / 2;
    final paint = Paint()..color = _color;
    canvas.drawCircle(Offset(r, r), r, paint);
    // 縁取り。
    canvas.drawCircle(
      Offset(r, r),
      r,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = Colors.white.withOpacity(0.85),
    );

    final tp = TextPainter(
      text: TextSpan(
        text: _label,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 22,
          fontWeight: FontWeight.w800,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(r - tp.width / 2, r - tp.height / 2));
  }
}

/// アイテム種別の重み付け抽選。
class FallingItemSpawner {
  FallingItemSpawner({int? seed}) : _rng = Random(seed);

  final Random _rng;

  /// normal:rare:anti = 65:15:20 程度。
  FallingItemKind pickKind() {
    final r = _rng.nextInt(100);
    if (r < 65) return FallingItemKind.normal;
    if (r < 80) return FallingItemKind.rare;
    return FallingItemKind.anti;
  }

  double pickX(double screenWidth, double itemSize) {
    final usable = (screenWidth - itemSize).clamp(0.0, screenWidth);
    return itemSize / 2 + _rng.nextDouble() * usable;
  }

  double pickFallSpeed() {
    // 220〜380 px/s
    return 220 + _rng.nextDouble() * 160;
  }

  /// 次スポーン秒間隔 (0.33〜1.0)。秒間1〜3個に対応。
  double pickSpawnInterval() {
    return 0.33 + _rng.nextDouble() * 0.67;
  }
}
