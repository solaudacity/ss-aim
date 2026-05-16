import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../state/providers.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bgm = ref.watch(bgmEnabledProvider);
    final se = ref.watch(seEnabledProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('設定')),
      body: ListView(
        children: <Widget>[
          SwitchListTile(
            value: bgm,
            onChanged: (v) =>
                ref.read(bgmEnabledProvider.notifier).setEnabled(v),
            title: const Text('BGM'),
            subtitle: const Text('ゲーム中の音楽再生'),
          ),
          SwitchListTile(
            value: se,
            onChanged: (v) =>
                ref.read(seEnabledProvider.notifier).setEnabled(v),
            title: const Text('効果音 (SE)'),
            subtitle: const Text('タップやヒット時の効果音'),
          ),
        ],
      ),
    );
  }
}
