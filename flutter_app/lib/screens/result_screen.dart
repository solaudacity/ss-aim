import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../games/shared/game_result.dart';
import '../state/providers.dart';

class ResultScreen extends ConsumerWidget {
  const ResultScreen({
    super.key,
    required this.result,
    required this.onRetry,
    required this.onBackToHub,
  });

  final GameResult result;
  final VoidCallback onRetry;
  final VoidCallback onBackToHub;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final earned = ref.watch(earnedTodayProvider(result.kind.id));
    final hs = ref.watch(highScoreProvider(result.kind.id));
    return Scaffold(
      appBar: AppBar(
        title: const Text('リザルト'),
        automaticallyImplyLeading: false,
      ),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            const SizedBox(height: 12),
            Text(
              '${result.kind.id}  ${result.kind.displayName}',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            Center(
              child: Column(
                children: <Widget>[
                  const Text('獲得ポイント'),
                  const SizedBox(height: 6),
                  Text(
                    '${result.finalScore} pt',
                    style: Theme.of(context)
                        .textTheme
                        .displayMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                  if (result.isNewHighScore)
                    Container(
                      margin: const EdgeInsets.only(top: 8),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFD54F),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        'ハイスコア更新！',
                        style: TextStyle(
                          color: Colors.black,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 18),
            _Stat(
                label: 'ベストスコア',
                value: hs.maybeWhen(data: (v) => '$v', orElse: () => '-')),
            _Stat(
                label: '本日の獲得合計',
                value:
                    earned.maybeWhen(data: (v) => '$v pt', orElse: () => '-')),
            _Stat(
                label: 'プレイ時間',
                value: '${(result.playDurationMs / 1000).toStringAsFixed(1)} 秒'),
            const Spacer(),
            Row(
              children: <Widget>[
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _share(context),
                    icon: const Icon(Icons.share),
                    label: const Text('シェア'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: OutlinedButton(
                    onPressed: onBackToHub,
                    child: const Text('一覧へ'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            FilledButton(
              onPressed: onRetry,
              child: const Text('もう一度プレイ'),
            ),
          ],
        ),
      ),
    );
  }

  void _share(BuildContext context) {
    final text =
        '${result.kind.displayName} で ${result.finalScore}pt 獲得！ #VTuber事務所ミニゲーム';
    Share.share(text);
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: <Widget>[
          Text(label),
          const Spacer(),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
        ],
      ),
    );
  }
}
