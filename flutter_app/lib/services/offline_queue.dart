import 'dart:async';
import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// 仕様 2.1「通信不安定時はオフラインプレイ可能、結果はキューイング」を
/// 担うローカルキュー。SharedPreferences をストレージにする。
class OfflineQueue {
  OfflineQueue._();
  static final OfflineQueue instance = OfflineQueue._();

  static const _key = 'offline_queue:score_submissions';

  Future<void> enqueue(Map<String, dynamic> payload) async {
    final p = await SharedPreferences.getInstance();
    final list = p.getStringList(_key) ?? <String>[];
    list.add(jsonEncode({
      'enqueuedAt': DateTime.now().toUtc().toIso8601String(),
      'payload': payload,
    }));
    await p.setStringList(_key, list);
  }

  Future<List<Map<String, dynamic>>> peekAll() async {
    final p = await SharedPreferences.getInstance();
    final list = p.getStringList(_key) ?? const <String>[];
    return list.map((s) {
      final v = jsonDecode(s);
      return v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
    }).toList(growable: false);
  }

  Future<void> clear() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(_key);
  }

  Future<int> get length async {
    final p = await SharedPreferences.getInstance();
    return (p.getStringList(_key) ?? const []).length;
  }
}
