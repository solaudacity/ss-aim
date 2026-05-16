import 'package:flame/game.dart';
import 'package:flutter/material.dart';

import '../shared/game_result.dart';
import '../shared/score_submitter.dart';
import '../../screens/game_hub_screen.dart';
import '../../widgets/game_shell.dart';
import 'oshi_catch_game.dart';

class OshiCatchScreen extends StatelessWidget {
  const OshiCatchScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return GameShell<OshiCatchGame>(
      title: GameKind.oshiCatch.displayName,
      gameBuilder: () async {
        final sid = await ScoreSubmitter.instance.startSession(GameKind.oshiCatch);
        return OshiCatchGame(sessionId: sid);
      },
      buildGameWidget: (ctx, g) => _GameView(game: g),
      onRetry: () {
        Navigator.of(context).pushReplacement<void, void>(
          MaterialPageRoute<void>(
            builder: (_) => const OshiCatchScreen(),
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
}

class _GameView extends StatelessWidget {
  const _GameView({required this.game});
  final OshiCatchGame game;
  @override
  Widget build(BuildContext context) {
    return Stack(
      children: <Widget>[
        Positioned.fill(child: GameWidget(game: game)),
        Positioned.fill(
          child: ValueListenableBuilder<double>(
            valueListenable: game.hitFlash,
            builder: (_, v, __) => IgnorePointer(
              child: AnimatedOpacity(
                duration: const Duration(milliseconds: 80),
                opacity: v.clamp(0, 1),
                child: Container(color: const Color(0x55FF1744)),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
