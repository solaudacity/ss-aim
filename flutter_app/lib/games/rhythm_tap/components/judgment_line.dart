import 'package:flame/components.dart';
import 'package:flutter/material.dart';

import '../rhythm_game.dart';

class JudgmentLine extends PositionComponent
    with HasGameReference<RhythmGame> {
  JudgmentLine() : super(priority: 5);

  @override
  Future<void> onLoad() async {
    size = Vector2(game.size.x, 4);
    position = Vector2(0, game.judgmentLineY - 2);
  }

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    final paint = Paint()..color = Colors.white.withOpacity(0.85);
    canvas.drawRect(Offset.zero & Size(size.x, size.y), paint);
  }
}

class LaneDividers extends PositionComponent
    with HasGameReference<RhythmGame> {
  LaneDividers() : super(priority: 1);

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    final lanes = game.lanes;
    final w = game.size.x / lanes;
    final p = Paint()
      ..color = Colors.white.withOpacity(0.06)
      ..strokeWidth = 1;
    for (var i = 1; i < lanes; i++) {
      canvas.drawLine(
        Offset(w * i, 0),
        Offset(w * i, game.size.y),
        p,
      );
    }
  }
}
