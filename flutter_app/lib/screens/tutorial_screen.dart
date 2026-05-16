import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../games/shared/game_result.dart';
import '../state/providers.dart';

class TutorialScreen extends ConsumerStatefulWidget {
  const TutorialScreen({super.key, required this.kind, required this.onProceed});

  final GameKind kind;
  final void Function(BuildContext) onProceed;

  @override
  ConsumerState<TutorialScreen> createState() => _TutorialScreenState();
}

class _TutorialScreenState extends ConsumerState<TutorialScreen> {
  bool _seen = false;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final seen = await ref
        .read(settingsServiceProvider)
        .hasSeenTutorial(widget.kind.id);
    if (mounted) setState(() {
      _seen = seen;
      _loading = false;
    });
  }

  Future<void> _proceed() async {
    await ref.read(settingsServiceProvider).markTutorialSeen(widget.kind.id);
    if (!mounted) return;
    widget.onProceed(context);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final body = _tutorialBody(widget.kind);

    return Scaffold(
      appBar: AppBar(
        title: const Text('遊び方'),
        actions: <Widget>[
          if (_seen)
            TextButton(
              onPressed: _proceed,
              child: const Text('スキップ'),
            ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                '${widget.kind.id}  ${widget.kind.displayName}',
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 16),
              Expanded(
                child: ListView.separated(
                  itemCount: body.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) => Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      const Text('•  '),
                      Expanded(child: Text(body[i])),
                    ],
                  ),
                ),
              ),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _proceed,
                  child: const Text('スタート'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  List<String> _tutorialBody(GameKind k) {
    switch (k) {
      case GameKind.oshiCatch:
        return const <String>[
          '画面上から落ちてくる推しアイコンをタップして取得しよう。',
          'レアアイテムは高得点、アンチコメントを誤タップすると減点になる。',
          '制限時間60秒、終了時の合計が獲得ポイント（0未満は0pt扱い）。',
          '30秒経過で落下速度が1.3倍、45秒で1.5倍にアップ！',
        ];
      case GameKind.rhythmTap:
        return const <String>[
          'ノーツが判定ラインに重なる瞬間にタップ。',
          '判定は Perfect / Good / Miss の3段階。',
          '難易度倍率と曲全体ノーツのフルコンボでボーナス。',
          'ヘッドフォンの装着とBGMオン推奨。',
        ];
      case GameKind.collabPuzzle:
        return const <String>[
          '盤面に「配信ブロック」をドラッグ＆ドロップで配置。',
          'ダブルタップで90°回転。配置できない場所は赤くハイライト。',
          '1列揃うと消滅してボーナス、隙間なし完成で更にボーナス。',
          '60秒で終了。スコアが獲得ポイントに。',
        ];
    }
  }
}
