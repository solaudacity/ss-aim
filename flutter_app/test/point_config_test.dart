import 'package:flutter_test/flutter_test.dart';
import 'package:vtuber_minigames/games/shared/point_config.dart';
import 'package:vtuber_minigames/services/remote_config_service.dart';

void main() {
  test('PointConfig loads bundle defaults', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final svc = RemoteConfigService();
    svc.remoteFetcher = (_) async => null; // バンドルへフォールバック
    await PointConfig.load(service: svc);
    expect(PointConfig.oshiCatch.normal, 10);
    expect(PointConfig.oshiCatch.rare, 30);
    expect(PointConfig.oshiCatch.antiHit, -20);
    expect(PointConfig.rhythm.perfect, 5);
    expect(PointConfig.rhythm.multiplierFor('Hard'), 2.0);
    expect(PointConfig.puzzle.boardCols, 6);
    expect(PointConfig.puzzle.boardRows, 8);
  });
}
