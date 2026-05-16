import 'dart:math';

import 'package:flutter/foundation.dart';

/// テトロミノ風ブロック種別。
enum BlockShape { i, o, t, s, z, l, j }

/// 1形状の事前計算済み回転パターン集合。
/// `cells[rotation][i]` が各セルの相対座標 (col, row)。
@immutable
class BlockTemplate {
  const BlockTemplate({required this.shape, required this.cells, required this.colorIndex});
  final BlockShape shape;
  final List<List<List<int>>> cells; // rotation -> cells -> [c, r]
  final int colorIndex;

  int get rotationCount => cells.length;
}

class BlockTemplates {
  static const List<List<List<int>>> _i = <List<List<int>>>[
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [0, 1], [0, 2], [0, 3]],
  ];
  static const List<List<List<int>>> _o = <List<List<int>>>[
    [[0, 0], [1, 0], [0, 1], [1, 1]],
  ];
  static const List<List<List<int>>> _t = <List<List<int>>>[
    [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [0, 1], [1, 1], [0, 2]],
  ];
  static const List<List<List<int>>> _s = <List<List<int>>>[
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ];
  static const List<List<List<int>>> _z = <List<List<int>>>[
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ];
  static const List<List<List<int>>> _l = <List<List<int>>>[
    [[0, 0], [0, 1], [0, 2], [1, 2]],
    [[0, 0], [1, 0], [2, 0], [0, 1]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
    [[2, 0], [0, 1], [1, 1], [2, 1]],
  ];
  static const List<List<List<int>>> _j = <List<List<int>>>[
    [[1, 0], [1, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [2, 0], [2, 1]],
  ];

  static const List<BlockTemplate> all = <BlockTemplate>[
    BlockTemplate(shape: BlockShape.i, cells: _i, colorIndex: 0),
    BlockTemplate(shape: BlockShape.o, cells: _o, colorIndex: 1),
    BlockTemplate(shape: BlockShape.t, cells: _t, colorIndex: 2),
    BlockTemplate(shape: BlockShape.s, cells: _s, colorIndex: 3),
    BlockTemplate(shape: BlockShape.z, cells: _z, colorIndex: 4),
    BlockTemplate(shape: BlockShape.l, cells: _l, colorIndex: 5),
    BlockTemplate(shape: BlockShape.j, cells: _j, colorIndex: 6),
  ];

  static BlockTemplate pickRandom(Random rng) => all[rng.nextInt(all.length)];
}

@immutable
class PlacedBlock {
  const PlacedBlock({
    required this.template,
    required this.rotation,
    required this.origin,
  });

  final BlockTemplate template;
  final int rotation;
  final List<int> origin; // [col, row]

  List<List<int>> cellsAtOrigin() {
    return template.cells[rotation]
        .map<List<int>>((c) => [c[0] + origin[0], c[1] + origin[1]])
        .toList();
  }
}
