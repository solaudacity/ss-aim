import 'dart:math';

import 'package:flame/components.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../services/audio_service.dart';
import '../shared/base_mini_game.dart';
import '../shared/game_result.dart';
import '../shared/point_config.dart';
import 'components/block.dart';
import 'components/board.dart';
import 'components/hud.dart';

/// G03 コラボスケジュールパズル。
class PuzzleGame extends FlameMiniGame {
  PuzzleGame({required super.sessionId})
      : super(totalSeconds: PointConfig.puzzle.playSeconds.toDouble());

  late BoardComponent board;
  late PuzzleHud hud;

  final Random _rng = Random();

  /// 現在の手札。3つを下部から選んで配置する。
  final ValueNotifier<List<BlockTemplate>> hand =
      ValueNotifier<List<BlockTemplate>>(const <BlockTemplate>[]);

  /// 各手札に対応する回転状態。
  final ValueNotifier<List<int>> handRotation =
      ValueNotifier<List<int>>(const <int>[]);

  /// プレビュー（ドラッグ中の仮配置）情報。
  final ValueNotifier<PuzzlePreview?> preview =
      ValueNotifier<PuzzlePreview?>(null);

  @override
  GameKind get kind => GameKind.collabPuzzle;

  @override
  Color backgroundColor() => const Color(0xFF181425);

  int get cols => PointConfig.puzzle.boardCols;
  int get rows => PointConfig.puzzle.boardRows;

  @override
  Future<void> onInitialize() async {
    // 上半分: 盤面、下: 手札 (UIはFlutter側で重ねる)。
    board = BoardComponent(cols: cols, rows: rows);
    final boardSize = Vector2(size.x - 32, size.y * 0.70);
    board.position = Vector2(16, 60);
    board.size = boardSize;
    add(board);
    hud = PuzzleHud();
    add(hud);
    _refillHand();
  }

  void _refillHand() {
    final next = <BlockTemplate>[];
    for (var i = 0; i < 3; i++) {
      next.add(BlockTemplates.pickRandom(_rng));
    }
    hand.value = next;
    handRotation.value = List<int>.filled(next.length, 0);
  }

  void rotateHand(int index) {
    if (index < 0 || index >= hand.value.length) return;
    final rot = [...handRotation.value];
    final tpl = hand.value[index];
    rot[index] = (rot[index] + 1) % tpl.rotationCount;
    handRotation.value = rot;
    AudioService.instance.playSe('puzzle/rotate.wav');
  }

  /// 画面の global ローカル座標 → 盤面ローカル座標へ。
  Vector2 toBoardLocal(Offset globalLocal) {
    // PuzzleScreen がフルスクリーン GameWidget の上で `localPosition` を渡す。
    final v = Vector2(globalLocal.dx, globalLocal.dy);
    return v - board.position;
  }

  /// プレビューを更新（ドラッグ中）。
  void updatePreview(int handIndex, Offset localOnGame) {
    final tpl = hand.value[handIndex];
    final rot = handRotation.value[handIndex];
    final gridPos = board.localToGrid(toBoardLocal(localOnGame));
    if (gridPos == null) {
      preview.value = PuzzlePreview(
        handIndex: handIndex,
        rotation: rot,
        origin: null,
        valid: false,
      );
      return;
    }
    final placed = PlacedBlock(
      template: tpl,
      rotation: rot,
      origin: gridPos,
    );
    preview.value = PuzzlePreview(
      handIndex: handIndex,
      rotation: rot,
      origin: gridPos,
      valid: board.canPlace(placed),
    );
  }

  void cancelPreview() => preview.value = null;

  /// ドラッグ確定。配置成功なら true。
  bool tryPlace(int handIndex, Offset localOnGame) {
    final tpl = hand.value[handIndex];
    final rot = handRotation.value[handIndex];
    final gridPos = board.localToGrid(toBoardLocal(localOnGame));
    preview.value = null;
    if (gridPos == null) {
      AudioService.instance.playSe('puzzle/error.wav');
      return false;
    }
    final placed =
        PlacedBlock(template: tpl, rotation: rot, origin: gridPos);
    if (!board.canPlace(placed)) {
      AudioService.instance.playSe('puzzle/error.wav');
      return false;
    }
    board.place(placed);
    AudioService.instance.playSe('puzzle/place.wav');
    recordEvent('block_place', PointConfig.puzzle.blockPlace, extra: {
      'shape': tpl.shape.name,
      'rotation': rot,
      'col': gridPos[0],
      'row': gridPos[1],
    });

    // 手札から取り除く
    final newHand = [...hand.value]..removeAt(handIndex);
    final newRot = [...handRotation.value]..removeAt(handIndex);
    hand.value = newHand;
    handRotation.value = newRot;
    if (newHand.isEmpty) {
      _refillHand();
    }

    // ライン消滅
    final full = board.findFullRows();
    if (full.isNotEmpty) {
      AudioService.instance.playSe('puzzle/line.wav');
      board.clearRows(full);
      for (var i = 0; i < full.length; i++) {
        recordEvent('line_clear', PointConfig.puzzle.lineClear, extra: {
          'row': full[i],
        });
      }
    }
    if (board.isPerfectFill) {
      recordEvent('perfect_fill', PointConfig.puzzle.perfectFill);
    }
    return true;
  }

  /// 手札を盤面に置けるところが1つも無いか確認。
  bool get isAnyPlacementPossible {
    for (var hi = 0; hi < hand.value.length; hi++) {
      final tpl = hand.value[hi];
      final rot = handRotation.value[hi];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (board.canPlace(PlacedBlock(
            template: tpl,
            rotation: rot,
            origin: [c, r],
          ))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  @override
  void update(double dt) {
    super.update(dt);
    // どの手札も置けなくなったら手札を強制リフレッシュ（救済）。
    if (isRunning && hand.value.isNotEmpty && !isAnyPlacementPossible) {
      _refillHand();
    }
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

@immutable
class PuzzlePreview {
  const PuzzlePreview({
    required this.handIndex,
    required this.rotation,
    required this.origin,
    required this.valid,
  });
  final int handIndex;
  final int rotation;
  final List<int>? origin;
  final bool valid;
}
