import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;

@immutable
class Note {
  const Note({
    required this.timeMs,
    required this.lane,
    required this.type,
  });

  final int timeMs;
  final int lane;
  final String type;

  bool get isHold => type == 'hold';

  factory Note.fromJson(Map<String, dynamic> j) => Note(
        timeMs: (j['time'] as num).toInt(),
        lane: (j['lane'] as num).toInt(),
        type: (j['type'] as String?) ?? 'tap',
      );
}

@immutable
class Chart {
  const Chart({
    required this.id,
    required this.title,
    required this.difficulty,
    required this.bpm,
    required this.audio,
    required this.lanes,
    required this.notes,
  });

  final String id;
  final String title;
  final String difficulty;
  final int bpm;
  final String audio;
  final int lanes;
  final List<Note> notes;

  int get durationMs =>
      notes.isEmpty ? 0 : notes.last.timeMs + 2000;

  static Future<Chart> loadFromAsset(String assetPath) async {
    final raw = await rootBundle.loadString(assetPath);
    final j = jsonDecode(raw) as Map<String, dynamic>;
    final notesJson = (j['notes'] as List).cast<Map<String, dynamic>>();
    final notes = notesJson.map(Note.fromJson).toList(growable: false)
      ..sort((a, b) => a.timeMs.compareTo(b.timeMs));
    return Chart(
      id: j['id'] as String,
      title: j['title'] as String,
      difficulty: j['difficulty'] as String,
      bpm: (j['bpm'] as num).toInt(),
      audio: j['audio'] as String,
      lanes: (j['lanes'] as num).toInt(),
      notes: notes,
    );
  }
}
