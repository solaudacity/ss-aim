import 'package:flame/components.dart';
import 'package:flutter/material.dart';

import '../rhythm_game.dart';

class RhythmHud extends PositionComponent with HasGameReference<RhythmGame> {
  RhythmHud() : super(priority: 100);

  late final TextComponent _score;
  late final TextComponent _combo;
  late final TextComponent _judge;
  int _judgeShownAt = -1;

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
    _combo = TextComponent(
      text: '',
      anchor: Anchor.topRight,
      position: Vector2(size.x - 16, 16),
      textRenderer: TextPaint(
        style: const TextStyle(
          fontSize: 18,
          color: Colors.white70,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
    _judge = TextComponent(
      text: '',
      anchor: Anchor.center,
      position: Vector2(size.x / 2, size.y * 0.4),
      textRenderer: TextPaint(
        style: const TextStyle(
          fontSize: 36,
          color: Colors.white,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
    add(_score);
    add(_combo);
    add(_judge);
  }

  void showJudgment(String label, Color color) {
    _judge.text = label;
    _judge.textRenderer = TextPaint(
      style: TextStyle(
        fontSize: 36,
        color: color,
        fontWeight: FontWeight.w900,
      ),
    );
    _judgeShownAt = DateTime.now().millisecondsSinceEpoch;
  }

  @override
  void update(double dt) {
    super.update(dt);
    _score.text = 'SCORE ${game.score}';
    _combo.text = game.combo > 0 ? 'COMBO ${game.combo}' : '';
    if (_judgeShownAt > 0 &&
        DateTime.now().millisecondsSinceEpoch - _judgeShownAt > 500) {
      _judge.text = '';
      _judgeShownAt = -1;
    }
  }
}
