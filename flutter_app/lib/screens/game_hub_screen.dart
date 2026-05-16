import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../games/collab_puzzle/puzzle_screen.dart';
import '../games/oshi_catch/oshi_catch_screen.dart';
import '../games/rhythm_tap/rhythm_screen.dart';
import '../games/shared/game_result.dart';
import '../games/shared/point_config.dart';
import '../state/providers.dart';
import 'settings_screen.dart';
import 'tutorial_screen.dart';

class GameHubScreen extends ConsumerWidget {
  const GameHubScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('ミニゲーム'),
        actions: <Widget>[
          IconButton(
            tooltip: '設定',
            icon: const Icon(Icons.settings),
            onPressed: () => Navigator.of(context).push<void>(
              MaterialPageRoute<void>(
                builder: (_) => const SettingsScreen(),
              ),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          _GameCard(
            kind: GameKind.oshiCatch,
            tagline: '60秒の落ちものアクション',
            color: const Color(0xFFFF4D8D),
            icon: Icons.favorite,
            playLimit: PointConfig.oshiCatch.playLimit,
            launch: (ctx) => _launch(ctx, GameKind.oshiCatch),
          ),
          const SizedBox(height: 12),
          _GameCard(
            kind: GameKind.rhythmTap,
            tagline: 'タップでリズムを刻め',
            color: const Color(0xFF6CB6FF),
            icon: Icons.music_note,
            playLimit: 1,
            launch: (ctx) => _launch(ctx, GameKind.rhythmTap),
          ),
          const SizedBox(height: 12),
          _GameCard(
            kind: GameKind.collabPuzzle,
            tagline: '配信ブロックを並べてラインを揃えよう',
            color: const Color(0xFFFFCB6B),
            icon: Icons.grid_view,
            playLimit: PointConfig.puzzle.playLimit,
            launch: (ctx) => _launch(ctx, GameKind.collabPuzzle),
          ),
        ],
      ),
    );
  }

  void _launch(BuildContext context, GameKind kind) {
    Navigator.of(context).push<void>(MaterialPageRoute<void>(
      builder: (_) => TutorialScreen(
        kind: kind,
        onProceed: (ctx) {
          Navigator.of(ctx).pushReplacement<void, void>(MaterialPageRoute<void>(
            builder: (_) => switch (kind) {
              GameKind.oshiCatch => const OshiCatchScreen(),
              GameKind.rhythmTap => const RhythmScreen(),
              GameKind.collabPuzzle => const PuzzleScreen(),
            },
          ));
        },
      ),
    ));
  }
}

class _GameCard extends ConsumerWidget {
  const _GameCard({
    required this.kind,
    required this.tagline,
    required this.color,
    required this.icon,
    required this.playLimit,
    required this.launch,
  });

  final GameKind kind;
  final String tagline;
  final Color color;
  final IconData icon;
  final int playLimit;
  final void Function(BuildContext) launch;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final playCount = ref.watch(playCountProvider(kind.id));
    final highScore = ref.watch(highScoreProvider(kind.id));
    final earned = ref.watch(earnedTodayProvider(kind.id));
    final count = playCount.maybeWhen(data: (v) => v, orElse: () => 0);
    final hs = highScore.maybeWhen(data: (v) => v, orElse: () => 0);
    final eToday = earned.maybeWhen(data: (v) => v, orElse: () => 0);
    final remaining = (playLimit - count).clamp(0, playLimit);
    final canPlay = remaining > 0;

    return Material(
      color: const Color(0xFF1B1828),
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: canPlay ? () => launch(context) : null,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: <Widget>[
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  color: color.withOpacity(0.18),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(icon, color: color, size: 32),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      '${kind.id}  ${kind.displayName}',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      tagline,
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.white.withOpacity(0.7),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: <Widget>[
                        _Tag(label: '本日 $remaining / $playLimit'),
                        const SizedBox(width: 6),
                        _Tag(label: 'HS $hs'),
                        const SizedBox(width: 6),
                        _Tag(label: '本日獲得 $eToday pt'),
                      ],
                    ),
                  ],
                ),
              ),
              Icon(
                canPlay ? Icons.chevron_right : Icons.lock,
                color: Colors.white.withOpacity(0.6),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag({required this.label});
  final String label;
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: Colors.white.withOpacity(0.08),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(label, style: const TextStyle(fontSize: 11)),
    );
  }
}
