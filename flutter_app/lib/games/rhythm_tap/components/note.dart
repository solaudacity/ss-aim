import 'package:flame/components.dart';
import 'package:flutter/material.dart';

import '../chart.dart';
import '../rhythm_game.dart';

/// 画面上を流れるノーツ。
///
/// 仕様 4.2: 譜面の `time` は音源開始からのオフセットで、
/// 実時間 (`game.audioElapsedMs`) と同期させる。
class NoteComponent extends PositionComponent
    with HasGameReference<RhythmGame> {
  NoteComponent({required this.note, required this.laneCenterX, required this.laneWidth})
      : super(
          size: Vector2(laneWidth * 0.7, laneWidth * 0.7),
          anchor: Anchor.center,
        );

  final Note note;
  final double laneCenterX;
  final double laneWidth;

  bool _consumed = false;

  /// 既にタップ判定で消化された／Miss扱いになったか。
  bool get consumed => _consumed;
  void markConsumed() => _consumed = true;

  @override
  void update(double dt) {
    super.update(dt);
    final approachMs = game.approachTimeMs;
    final hitY = game.judgmentLineY;
    final startY = game.spawnY;
    final t = note.timeMs;
    final cur = game.audioElapsedMs;
    // ノーツ位置: -approach 〜 +0 で startY → hitY、超過は下に流れる。
    final progress = (cur - (t - approachMs)) / approachMs;
    final y = startY + (hitY - startY) * progress;
    position = Vector2(laneCenterX, y);
  }

  Color get _color {
    switch (note.lane % 4) {
      case 0:
        return const Color(0xFFFF80AB);
      case 1:
        return const Color(0xFF6CB6FF);
      case 2:
        return const Color(0xFFFFD54F);
      case 3:
      default:
        return const Color(0xFFB39DDB);
    }
  }

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    if (_consumed) return;
    final r = size.x / 2;
    final paint = Paint()..color = _color;
    canvas.drawCircle(Offset(r, r), r, paint);
    canvas.drawCircle(
      Offset(r, r),
      r,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = Colors.white.withOpacity(0.9),
    );
  }
}
