import 'dart:async';
import 'dart:collection';

import 'package:flame/components.dart';
import 'package:flame_audio/flame_audio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../services/audio_service.dart';
import '../shared/base_mini_game.dart';
import '../shared/game_result.dart';
import '../shared/point_config.dart';
import 'chart.dart';
import 'components/hud.dart';
import 'components/judgment_line.dart';
import 'components/note.dart';

enum Judgment { perfect, good, miss }

/// G02 リズム配信タップ。
class RhythmGame extends FlameMiniGame {
  RhythmGame({
    required super.sessionId,
    required this.chart,
  }) : super(totalSeconds: (chart.durationMs / 1000.0) + 1.0);

  final Chart chart;

  /// アプローチタイム[ms]: ノーツが画面に出現してから判定ラインに到達するまで。
  static const int approachTimeMs = 1500;

  /// 残ノーツ（time順）。
  final Queue<Note> _pending = Queue<Note>();

  /// アクティブな表示中ノーツ。
  final List<NoteComponent> _active = <NoteComponent>[];

  late RhythmHud _hud;

  int _combo = 0;
  int _maxCombo = 0;
  int _perfectCount = 0;
  int _goodCount = 0;
  int _missCount = 0;
  double _audioStartedAtSec = 0;

  @override
  GameKind get kind => GameKind.rhythmTap;

  @override
  Color backgroundColor() => const Color(0xFF181C2E);

  int get combo => _combo;
  int get lanes => chart.lanes;
  int get totalNotes => chart.notes.length;

  double get spawnY => -32;
  double get judgmentLineY => size.y * 0.82;

  /// 現在の音源経過時刻[ms]（音源未再生時は経過時間ベース）。
  int get audioElapsedMs {
    final cur = DateTime.now().millisecondsSinceEpoch / 1000.0;
    return ((cur - _audioStartedAtSec) * 1000).clamp(0, 1 << 30).toInt();
  }

  @override
  Future<void> onInitialize() async {
    add(LaneDividers());
    add(JudgmentLine());
    _hud = RhythmHud();
    add(_hud);
    _pending.addAll(chart.notes);
  }

  @override
  void onStart() {
    super.onStart();
    _audioStartedAtSec = DateTime.now().millisecondsSinceEpoch / 1000.0;
    _playAudio();
  }

  Future<void> _playAudio() async {
    try {
      await FlameAudio.bgm.play(chart.audio);
    } catch (e) {
      if (kDebugMode) {
        debugPrint('RhythmGame: failed to play ${chart.audio} ($e). '
            'タイミング基準は仮想クロックでフォールバックします。');
      }
    }
  }

  @override
  void update(double dt) {
    super.update(dt);
    if (!isRunning) return;
    final t = audioElapsedMs;

    // スポーン
    while (_pending.isNotEmpty &&
        _pending.first.timeMs - approachTimeMs <= t) {
      final n = _pending.removeFirst();
      final laneW = size.x / lanes;
      final cx = laneW * (n.lane + 0.5);
      final comp = NoteComponent(
        note: n,
        laneCenterX: cx,
        laneWidth: laneW,
      );
      _active.add(comp);
      add(comp);
    }

    // Miss判定とクリーンアップ
    final goodWin = PointConfig.rhythm.goodWindowMs;
    final toRemove = <NoteComponent>[];
    for (final c in _active) {
      if (c.consumed) {
        if (c.position.y > size.y + 64) toRemove.add(c);
        continue;
      }
      final lateBy = t - c.note.timeMs;
      if (lateBy > goodWin) {
        // Miss
        _registerJudgment(Judgment.miss, c.note);
        c.markConsumed();
      }
    }
    _active.removeWhere((c) {
      final dead = c.consumed && c.position.y > size.y + 64;
      if (dead) c.removeFromParent();
      return dead;
    });
    _active.removeWhere(toRemove.contains);

    // 全ノーツ消化後、自動終了
    if (_pending.isEmpty && _active.every((c) => c.consumed)) {
      if (!isPaused) {
        // 短い余韻ののち、基底クラスの timer で endGame が走る。
      }
    }
  }

  /// レーンタップ時の判定処理。
  void onLaneTap(int lane) {
    if (!isRunning) return;
    final t = audioElapsedMs;
    final perfectWin = PointConfig.rhythm.perfectWindowMs;
    final goodWin = PointConfig.rhythm.goodWindowMs;

    // 最も近い、未消化・該当レーンのノーツを探す。
    NoteComponent? target;
    int bestAbs = 1 << 30;
    for (final c in _active) {
      if (c.consumed || c.note.lane != lane) continue;
      final d = (c.note.timeMs - t).abs();
      if (d < bestAbs) {
        bestAbs = d;
        target = c;
      }
    }
    if (target == null) return;
    if (bestAbs > goodWin) return; // 判定窓外は完全に無視

    final j = bestAbs <= perfectWin ? Judgment.perfect : Judgment.good;
    _registerJudgment(j, target.note);
    target.markConsumed();
  }

  void _registerJudgment(Judgment j, Note n) {
    final p = PointConfig.rhythm;
    int gained;
    switch (j) {
      case Judgment.perfect:
        gained = p.perfect;
        _perfectCount++;
        _combo++;
        AudioService.instance.playSe('rhythm/perfect.wav');
        _hud.showJudgment('PERFECT', const Color(0xFFFFD54F));
      case Judgment.good:
        gained = p.good;
        _goodCount++;
        _combo++;
        AudioService.instance.playSe('rhythm/good.wav');
        _hud.showJudgment('GOOD', const Color(0xFF80DEEA));
      case Judgment.miss:
        gained = p.miss;
        _missCount++;
        _combo = 0;
        AudioService.instance.playSe('rhythm/miss.wav');
        _hud.showJudgment('MISS', const Color(0xFFFF8A80));
    }
    _maxCombo = _maxCombo < _combo ? _combo : _maxCombo;
    if (gained != 0) {
      recordEvent('judge_${j.name}', gained, extra: {
        'lane': n.lane,
        'noteTimeMs': n.timeMs,
      });
    } else {
      // miss でも 0pt イベントとしてログに残す（サーバー再計算用）。
      recordEvent('judge_${j.name}', 0, extra: {
        'lane': n.lane,
        'noteTimeMs': n.timeMs,
      });
    }
  }

  @override
  Map<String, dynamic> buildMetadata() {
    final raw = score;
    final mult = PointConfig.rhythm.multiplierFor(chart.difficulty);
    final fullCombo = _missCount == 0 && chart.notes.isNotEmpty;
    final bonus = fullCombo ? PointConfig.rhythm.fullCombo : 0;
    return <String, dynamic>{
      'perfect': _perfectCount,
      'good': _goodCount,
      'miss': _missCount,
      'maxCombo': _maxCombo,
      'multiplier': mult,
      'rawBase': raw,
      'fullComboBonus': bonus,
      'difficulty': chart.difficulty,
    };
  }

  @override
  GameResult endGame() {
    final r = super.endGame();
    // 倍率・フルコンボボーナスは finalScore に反映済みになるよう再構築
    final meta = r.metadata;
    final base = (meta['rawBase'] as int?) ?? r.rawScore;
    final mult = (meta['multiplier'] as num?)?.toDouble() ?? 1.0;
    final bonus = (meta['fullComboBonus'] as int?) ?? 0;
    final scaled = (base * mult).round() + bonus;
    final fin = scaled < 0 ? 0 : scaled;
    return GameResult(
      kind: r.kind,
      sessionId: r.sessionId,
      rawScore: scaled,
      finalScore: fin,
      playedAt: r.playedAt,
      playDurationMs: r.playDurationMs,
      events: r.events,
      isNewHighScore: r.isNewHighScore,
      metadata: meta,
    );
  }

  @override
  void onPause() {
    super.onPause();
    AudioService.instance.pauseBgm();
  }

  @override
  void onResume() {
    super.onResume();
    AudioService.instance.resumeBgm();
  }

  @override
  void onRemove() {
    unawaited(FlameAudio.bgm.stop());
    super.onRemove();
  }
}
