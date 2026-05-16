import 'package:flame/game.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../shared/game_result.dart';
import '../shared/score_submitter.dart';
import '../../screens/game_hub_screen.dart';
import '../../widgets/game_shell.dart';
import 'chart.dart';
import 'rhythm_game.dart';

class RhythmScreen extends ConsumerStatefulWidget {
  const RhythmScreen({super.key, this.chartAsset = 'assets/charts/sample_normal.json'});
  final String chartAsset;

  @override
  ConsumerState<RhythmScreen> createState() => _RhythmScreenState();
}

class _RhythmScreenState extends ConsumerState<RhythmScreen> {
  String? _selectedAsset;

  @override
  Widget build(BuildContext context) {
    final asset = _selectedAsset;
    if (asset == null) {
      return _buildDifficultyPicker(context);
    }
    return GameShell<RhythmGame>(
      title: GameKind.rhythmTap.displayName,
      gameBuilder: () async {
        final sid =
            await ScoreSubmitter.instance.startSession(GameKind.rhythmTap);
        final chart = await Chart.loadFromAsset(asset);
        return RhythmGame(sessionId: sid, chart: chart);
      },
      buildGameWidget: (ctx, g) => _RhythmGameView(game: g),
      onRetry: () {
        Navigator.of(context).pushReplacement<void, void>(
          MaterialPageRoute<void>(
            builder: (_) => RhythmScreen(chartAsset: asset),
          ),
        );
      },
      onBackToHub: () {
        Navigator.of(context).pushAndRemoveUntil<void>(
          MaterialPageRoute<void>(builder: (_) => const GameHubScreen()),
          (_) => false,
        );
      },
    );
  }

  Widget _buildDifficultyPicker(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('難易度選択')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          _diffTile(context, 'Easy', '×1.0', 'assets/charts/sample_easy.json'),
          _diffTile(
              context, 'Normal', '×1.5', 'assets/charts/sample_normal.json'),
          _diffTile(context, 'Hard', '×2.0', 'assets/charts/sample_hard.json'),
        ],
      ),
    );
  }

  Widget _diffTile(
    BuildContext context,
    String name,
    String mult,
    String asset,
  ) {
    return Card(
      child: ListTile(
        title: Text(name),
        subtitle: Text('倍率 $mult'),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => setState(() => _selectedAsset = asset),
      ),
    );
  }
}

class _RhythmGameView extends StatelessWidget {
  const _RhythmGameView({required this.game});
  final RhythmGame game;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (ctx, c) {
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (d) {
          final laneW = c.maxWidth / game.lanes;
          final lane = (d.localPosition.dx / laneW)
              .floor()
              .clamp(0, game.lanes - 1);
          game.onLaneTap(lane);
        },
        child: Stack(
          children: <Widget>[
            Positioned.fill(child: GameWidget(game: game)),
          ],
        ),
      );
    });
  }
}
