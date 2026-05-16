import 'package:flame/components.dart';
import 'package:flutter/material.dart';

import '../puzzle_game.dart';
import 'block.dart';

/// 6×8等のグリッドを描画 + 内部状態管理する盤面。
class BoardComponent extends PositionComponent
    with HasGameReference<PuzzleGame> {
  BoardComponent({required this.cols, required this.rows})
      : grid = List<List<int?>>.generate(
          rows,
          (_) => List<int?>.filled(cols, null),
        ),
        super(priority: 0);

  final int cols;
  final int rows;

  /// null=空、それ以外は colorIndex を格納。
  final List<List<int?>> grid;

  double get cellSize {
    final aw = size.x / cols;
    final ah = size.y / rows;
    return aw < ah ? aw : ah;
  }

  Vector2 cellCenter(int col, int row) {
    final c = cellSize;
    final w = c * cols;
    final h = c * rows;
    final ox = (size.x - w) / 2;
    final oy = (size.y - h) / 2;
    return Vector2(ox + c * (col + 0.5), oy + c * (row + 0.5));
  }

  Vector2 cellTopLeft(int col, int row) {
    final c = cellSize;
    final w = c * cols;
    final h = c * rows;
    final ox = (size.x - w) / 2;
    final oy = (size.y - h) / 2;
    return Vector2(ox + c * col, oy + c * row);
  }

  /// 画面座標→グリッド座標。範囲外は null。
  List<int>? localToGrid(Vector2 local) {
    final c = cellSize;
    final w = c * cols;
    final h = c * rows;
    final ox = (size.x - w) / 2;
    final oy = (size.y - h) / 2;
    final gx = ((local.x - ox) / c).floor();
    final gy = ((local.y - oy) / c).floor();
    if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return null;
    return <int>[gx, gy];
  }

  /// 指定位置に配置可能か。
  bool canPlace(PlacedBlock b) {
    for (final cell in b.cellsAtOrigin()) {
      final c = cell[0], r = cell[1];
      if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
      if (grid[r][c] != null) return false;
    }
    return true;
  }

  /// 配置。canPlace が true なら反映、戻り値は配置に成功したか。
  bool place(PlacedBlock b) {
    if (!canPlace(b)) return false;
    for (final cell in b.cellsAtOrigin()) {
      grid[cell[1]][cell[0]] = b.template.colorIndex;
    }
    return true;
  }

  /// 揃った行のインデックス。
  List<int> findFullRows() {
    final out = <int>[];
    for (var r = 0; r < rows; r++) {
      var full = true;
      for (var c = 0; c < cols; c++) {
        if (grid[r][c] == null) {
          full = false;
          break;
        }
      }
      if (full) out.add(r);
    }
    return out;
  }

  /// 行を消し、上のセルを下へ詰める。
  void clearRows(List<int> rowsIndex) {
    final sorted = [...rowsIndex]..sort();
    for (final r in sorted) {
      grid.removeAt(r);
      grid.insert(0, List<int?>.filled(cols, null));
    }
  }

  bool get isPerfectFill {
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (grid[r][c] == null) return false;
      }
    }
    return true;
  }

  static const List<Color> palette = <Color>[
    Color(0xFFFF80AB),
    Color(0xFFFFD54F),
    Color(0xFFB39DDB),
    Color(0xFF80DEEA),
    Color(0xFFA5D6A7),
    Color(0xFFFFAB91),
    Color(0xFF90CAF9),
  ];

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    final c = cellSize;
    final gridPaint = Paint()..color = Colors.white.withOpacity(0.06);
    final framePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..color = Colors.white.withOpacity(0.2);

    // 背景
    final tl = cellTopLeft(0, 0);
    final br = cellTopLeft(cols - 1, rows - 1) + Vector2.all(c);
    final rect = Rect.fromLTWH(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect, const Radius.circular(8)),
      Paint()..color = const Color(0xFF24213A),
    );

    // セル
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        final cell = cellTopLeft(col, r);
        final rr = Rect.fromLTWH(cell.x + 1, cell.y + 1, c - 2, c - 2);
        final v = grid[r][col];
        if (v != null) {
          final color = palette[v % palette.length];
          canvas.drawRRect(
            RRect.fromRectAndRadius(rr, const Radius.circular(6)),
            Paint()..color = color,
          );
        } else {
          canvas.drawRRect(
            RRect.fromRectAndRadius(rr, const Radius.circular(6)),
            gridPaint,
          );
        }
      }
    }
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect, const Radius.circular(8)),
      framePaint,
    );
  }
}
