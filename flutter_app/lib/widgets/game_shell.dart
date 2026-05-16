import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../games/shared/base_mini_game.dart';
import '../games/shared/game_result.dart';
import '../games/shared/score_submitter.dart';
import '../screens/result_screen.dart';
import '../services/audio_service.dart';
import '../services/settings_service.dart';
import '../state/providers.dart';

/// 各ミニゲーム共通の画面シェル。
///
/// - WidgetsBindingObserver でフォアグラウンド復帰/離脱時の自動一時停止
/// - 一時停止ダイアログ
/// - カウントダウン演出
/// - ゲーム終了 → スコアサブミット → リザルト遷移
class GameShell<G extends FlameMiniGame> extends ConsumerStatefulWidget {
  const GameShell({
    super.key,
    required this.title,
    required this.gameBuilder,
    required this.buildGameWidget,
    required this.onRetry,
    required this.onBackToHub,
  });

  final String title;
  final Future<G> Function() gameBuilder;
  final Widget Function(BuildContext, G) buildGameWidget;
  final VoidCallback onRetry;
  final VoidCallback onBackToHub;

  @override
  ConsumerState<GameShell<G>> createState() => _GameShellState<G>();
}

class _GameShellState<G extends FlameMiniGame>
    extends ConsumerState<GameShell<G>> with WidgetsBindingObserver {
  G? _game;
  bool _starting = true;
  int _countdown = 3;
  bool _gameEnded = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _boot();
  }

  Future<void> _boot() async {
    final g = await widget.gameBuilder();
    await g.initialize();
    if (!mounted) return;
    setState(() => _game = g);
    _runCountdown();
  }

  Future<void> _runCountdown() async {
    for (var i = 3; i >= 1; i--) {
      if (!mounted) return;
      setState(() => _countdown = i);
      AudioService.instance.playSe('common/countdown.wav');
      await Future<void>.delayed(const Duration(milliseconds: 700));
    }
    if (!mounted) return;
    setState(() => _starting = false);
    _game?.startGame();
    AudioService.instance.playBgm('common/play_loop.mp3');
    _watchEnd();
  }

  void _watchEnd() {
    _game?.remainingSeconds.listen((rem) {
      if (rem <= 0 && !_gameEnded) {
        _onEnd();
      }
    });
  }

  Future<void> _onEnd() async {
    if (_gameEnded) return;
    _gameEnded = true;
    final game = _game;
    if (game == null) return;
    final result = game.endGame();
    final settings = ref.read(settingsServiceProvider);
    final updated = await settings.tryUpdateHighScore(
      result.kind.id,
      result.finalScore,
    );
    await settings.incrementPlayCount(result.kind.id);
    await settings.addEarned(result.kind.id, result.finalScore);
    final withFlag = result.copyWith(isNewHighScore: updated);
    // API未実装なので submit は内部でオフラインキューへ。
    await ScoreSubmitter.instance.submit(withFlag);
    ref.invalidate(playCountProvider(result.kind.id));
    ref.invalidate(highScoreProvider(result.kind.id));
    ref.invalidate(earnedTodayProvider(result.kind.id));

    await AudioService.instance.stopBgm();

    if (!mounted) return;
    await Navigator.of(context).pushReplacement<void, void>(
      MaterialPageRoute<void>(
        builder: (_) => ResultScreen(
          result: withFlag,
          onRetry: widget.onRetry,
          onBackToHub: widget.onBackToHub,
        ),
      ),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final g = _game;
    if (g == null) return;
    if (state != AppLifecycleState.resumed) {
      if (!g.isPaused && g.isRunning) g.pauseGame();
    }
  }

  void _togglePause() {
    final g = _game;
    if (g == null) return;
    if (g.isPaused) {
      g.resumeGame();
    } else {
      g.pauseGame();
      showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (_) => AlertDialog(
          title: const Text('一時停止'),
          actions: <Widget>[
            TextButton(
              onPressed: () {
                Navigator.of(context).pop();
                widget.onBackToHub();
              },
              child: const Text('終了'),
            ),
            FilledButton(
              onPressed: () {
                Navigator.of(context).pop();
                g.resumeGame();
              },
              child: const Text('再開'),
            ),
          ],
        ),
      );
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    AudioService.instance.stopBgm();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final g = _game;
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title),
        leading: IconButton(
          icon: const Icon(Icons.close),
          onPressed: () {
            if (g != null && g.isRunning) g.pauseGame();
            widget.onBackToHub();
          },
        ),
        actions: <Widget>[
          IconButton(
            icon: const Icon(Icons.pause),
            onPressed: g == null ? null : _togglePause,
          ),
        ],
      ),
      body: g == null
          ? const Center(child: CircularProgressIndicator())
          : Stack(
              children: <Widget>[
                Positioned.fill(child: widget.buildGameWidget(context, g)),
                if (_starting)
                  Positioned.fill(
                    child: ColoredBox(
                      color: Colors.black.withOpacity(0.55),
                      child: Center(
                        child: Text(
                          '$_countdown',
                          style: const TextStyle(
                            fontSize: 120,
                            color: Colors.white,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}
