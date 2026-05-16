import 'package:flame/game.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../shared/game_result.dart';
import '../shared/score_submitter.dart';
import '../../screens/game_hub_screen.dart';
import '../../widgets/game_shell.dart';
import 'components/block.dart';
import 'components/board.dart';
import 'puzzle_game.dart';

class PuzzleScreen extends StatelessWidget {
  const PuzzleScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return GameShell<PuzzleGame>(
      title: GameKind.collabPuzzle.displayName,
      gameBuilder: () async {
        final sid =
            await ScoreSubmitter.instance.startSession(GameKind.collabPuzzle);
        return PuzzleGame(sessionId: sid);
      },
      buildGameWidget: (ctx, g) => _PuzzleGameView(game: g),
      onRetry: () {
        Navigator.of(context).pushReplacement<void, void>(
          MaterialPageRoute<void>(builder: (_) => const PuzzleScreen()),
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

class _PuzzleGameView extends StatefulWidget {
  const _PuzzleGameView({required this.game});
  final PuzzleGame game;
  @override
  State<_PuzzleGameView> createState() => _PuzzleGameViewState();
}

class _PuzzleGameViewState extends State<_PuzzleGameView> {
  int? _draggingIndex;
  final GlobalKey _stackKey = GlobalKey();

  Offset _toLocal(Offset global) {
    final ro = _stackKey.currentContext?.findRenderObject() as RenderBox?;
    if (ro == null) return global;
    return ro.globalToLocal(global);
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      key: _stackKey,
      children: <Widget>[
        Positioned.fill(child: GameWidget(game: widget.game)),
        // プレビュー描画
        Positioned.fill(
          child: IgnorePointer(
            child: ValueListenableBuilder<PuzzlePreview?>(
              valueListenable: widget.game.preview,
              builder: (_, p, __) {
                if (p == null) return const SizedBox.shrink();
                return CustomPaint(
                  painter: _PreviewPainter(game: widget.game, preview: p),
                );
              },
            ),
          ),
        ),
        // 手札 UI
        Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          child: _HandBar(
            game: widget.game,
            draggingIndex: _draggingIndex,
            onDragStart: (i) => setState(() => _draggingIndex = i),
            onDragUpdate: (i, pos) =>
                widget.game.updatePreview(i, _toLocal(pos)),
            onDragEnd: (i, pos) {
              final ok = widget.game.tryPlace(i, _toLocal(pos));
              if (ok) HapticFeedback.lightImpact();
              setState(() => _draggingIndex = null);
              widget.game.cancelPreview();
            },
            onDragCancel: () {
              setState(() => _draggingIndex = null);
              widget.game.cancelPreview();
            },
          ),
        ),
      ],
    );
  }
}

class _PreviewPainter extends CustomPainter {
  _PreviewPainter({required this.game, required this.preview});
  final PuzzleGame game;
  final PuzzlePreview preview;

  @override
  void paint(Canvas canvas, Size size) {
    final origin = preview.origin;
    if (origin == null) return;
    final tpl = game.hand.value[preview.handIndex];
    final cells = tpl.cells[preview.rotation];
    final c = game.board.cellSize;
    final paint = Paint()
      ..color = (preview.valid
              ? BoardComponent.palette[tpl.colorIndex % BoardComponent.palette.length]
              : const Color(0xFFFF1744))
          .withOpacity(0.55);
    for (final cell in cells) {
      final col = cell[0] + origin[0];
      final row = cell[1] + origin[1];
      if (col < 0 || col >= game.cols || row < 0 || row >= game.rows) continue;
      final tl = game.board.cellTopLeft(col, row) + game.board.position;
      canvas.drawRRect(
        RRect.fromLTRBR(
          tl.x + 1,
          tl.y + 1,
          tl.x + c - 1,
          tl.y + c - 1,
          const Radius.circular(6),
        ),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _PreviewPainter old) =>
      old.preview != preview;
}

class _HandBar extends StatelessWidget {
  const _HandBar({
    required this.game,
    required this.draggingIndex,
    required this.onDragStart,
    required this.onDragUpdate,
    required this.onDragEnd,
    required this.onDragCancel,
  });

  final PuzzleGame game;
  final int? draggingIndex;
  final void Function(int) onDragStart;
  final void Function(int, Offset) onDragUpdate;
  final void Function(int, Offset) onDragEnd;
  final VoidCallback onDragCancel;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.only(left: 12, right: 12, bottom: 12, top: 6),
      decoration: BoxDecoration(
        color: Colors.black.withOpacity(0.55),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
      ),
      child: ValueListenableBuilder<List<BlockTemplate>>(
        valueListenable: game.hand,
        builder: (_, hand, __) {
          return ValueListenableBuilder<List<int>>(
            valueListenable: game.handRotation,
            builder: (_, rot, __) {
              return Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: List<Widget>.generate(hand.length, (i) {
                  return _HandTile(
                    template: hand[i],
                    rotation: rot[i],
                    onTapRotate: () => game.rotateHand(i),
                    onDragStart: (pos) {
                      onDragStart(i);
                      onDragUpdate(i, pos);
                    },
                    onDragUpdate: (pos) => onDragUpdate(i, pos),
                    onDragEnd: (pos) => onDragEnd(i, pos),
                    onDragCancel: onDragCancel,
                  );
                }),
              );
            },
          );
        },
      ),
    );
  }
}

class _HandTile extends StatefulWidget {
  const _HandTile({
    required this.template,
    required this.rotation,
    required this.onTapRotate,
    required this.onDragStart,
    required this.onDragUpdate,
    required this.onDragEnd,
    required this.onDragCancel,
  });

  final BlockTemplate template;
  final int rotation;
  final VoidCallback onTapRotate;
  final void Function(Offset) onDragStart;
  final void Function(Offset) onDragUpdate;
  final void Function(Offset) onDragEnd;
  final VoidCallback onDragCancel;

  @override
  State<_HandTile> createState() => _HandTileState();
}

class _HandTileState extends State<_HandTile> {
  Offset? _lastGlobal;

  @override
  Widget build(BuildContext context) {
    const size = 64.0;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onDoubleTap: widget.onTapRotate,
      onPanStart: (d) {
        _lastGlobal = d.globalPosition;
        widget.onDragStart(d.globalPosition);
      },
      onPanUpdate: (d) {
        _lastGlobal = d.globalPosition;
        widget.onDragUpdate(d.globalPosition);
      },
      onPanEnd: (_) {
        final p = _lastGlobal;
        _lastGlobal = null;
        if (p == null) {
          widget.onDragCancel();
        } else {
          widget.onDragEnd(p);
        }
      },
      onPanCancel: () {
        _lastGlobal = null;
        widget.onDragCancel();
      },
      child: SizedBox(
        width: size + 12,
        height: size + 12,
        child: Center(
          child: CustomPaint(
            size: const Size(size, size),
            painter: _MiniBlockPainter(
              template: widget.template,
              rotation: widget.rotation,
            ),
          ),
        ),
      ),
    );
  }
}

class _MiniBlockPainter extends CustomPainter {
  _MiniBlockPainter({required this.template, required this.rotation});
  final BlockTemplate template;
  final int rotation;

  @override
  void paint(Canvas canvas, Size size) {
    final cells = template.cells[rotation];
    // bounding box
    var maxC = 0, maxR = 0;
    for (final c in cells) {
      if (c[0] > maxC) maxC = c[0];
      if (c[1] > maxR) maxR = c[1];
    }
    final w = (maxC + 1).clamp(1, 4);
    final h = (maxR + 1).clamp(1, 4);
    final cellW = size.width / w;
    final cellH = size.height / h;
    final cell = cellW < cellH ? cellW : cellH;
    final offsetX = (size.width - cell * w) / 2;
    final offsetY = (size.height - cell * h) / 2;
    final paint = Paint()
      ..color = BoardComponent.palette[
          template.colorIndex % BoardComponent.palette.length];
    for (final c in cells) {
      final rect = Rect.fromLTWH(
        offsetX + cell * c[0] + 1,
        offsetY + cell * c[1] + 1,
        cell - 2,
        cell - 2,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, const Radius.circular(4)),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _MiniBlockPainter old) =>
      old.template != template || old.rotation != rotation;
}
