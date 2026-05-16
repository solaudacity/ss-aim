import 'package:flame/components.dart';
import 'package:flutter/material.dart';

import '../oshi_catch_game.dart';

class OshiCatchHud extends PositionComponent
    with HasGameReference<OshiCatchGame> {
  OshiCatchHud()
      : super(priority: 100, position: Vector2.zero(), size: Vector2.zero());

  late final TextComponent _score;
  late final TextComponent _time;

  @override
  Future<void> onLoad() async {
    size = game.size;
    _score = TextComponent(
      text: 'SCORE 0',
      position: Vector2(16, 16),
      textRenderer: TextPaint(
        style: const TextStyle(
          fontSize: 22,
          color: Colors.white,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
    _time = TextComponent(
      text: '60.0',
      anchor: Anchor.topRight,
      position: Vector2(size.x - 16, 16),
      textRenderer: TextPaint(
        style: const TextStyle(
          fontSize: 22,
          color: Colors.white,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
    add(_score);
    add(_time);
  }

  @override
  void update(double dt) {
    super.update(dt);
    _score.text = 'SCORE ${game.score}';
    _time.text = game.remaining.toStringAsFixed(1);
  }
}
