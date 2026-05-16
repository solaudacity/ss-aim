import 'package:flutter_test/flutter_test.dart';
import 'package:vtuber_minigames/games/shared/game_result.dart';

void main() {
  test('GameResult serializes', () {
    final r = GameResult(
      kind: GameKind.oshiCatch,
      sessionId: 'S',
      rawScore: -10,
      finalScore: 0,
      playedAt: DateTime.utc(2026, 1, 1),
      playDurationMs: 60000,
      events: const [
        GameEvent(timeMs: 100, type: 'catch_normal', points: 10),
      ],
    );
    final j = r.toJson();
    expect(j['gameId'], 'G01');
    expect(j['finalScore'], 0);
    expect(j['rawScore'], -10);
    expect((j['events'] as List).length, 1);
  });
}
