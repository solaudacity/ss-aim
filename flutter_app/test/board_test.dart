import 'package:flame/components.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vtuber_minigames/games/collab_puzzle/components/block.dart';
import 'package:vtuber_minigames/games/collab_puzzle/components/board.dart';
import 'package:vtuber_minigames/games/collab_puzzle/puzzle_game.dart';

void main() {
  test('Board place / line clear', () {
    final game = PuzzleGame(sessionId: 't');
    final board = BoardComponent(cols: 4, rows: 4);
    board.size = Vector2(200, 200);
    // 親付けせずにロジックのみテスト
    // 1×4 ブロックを最下段に置けばライン消滅。
    final tpl = BlockTemplates.all.firstWhere(
      (e) => e.shape == BlockShape.i,
    );
    final placed = PlacedBlock(template: tpl, rotation: 0, origin: [0, 3]);
    expect(board.canPlace(placed), isTrue);
    expect(board.place(placed), isTrue);
    final full = board.findFullRows();
    expect(full, [3]);
    board.clearRows(full);
    // クリア後はすべて空。
    expect(board.findFullRows(), isEmpty);
    expect(game, isNotNull);
  });

  test('Out of bounds rejected', () {
    final board = BoardComponent(cols: 4, rows: 4);
    final tpl = BlockTemplates.all.firstWhere(
      (e) => e.shape == BlockShape.i,
    );
    final placed = PlacedBlock(template: tpl, rotation: 0, origin: [2, 3]);
    expect(board.canPlace(placed), isFalse);
  });
}
