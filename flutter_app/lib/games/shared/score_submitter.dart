import 'dart:async';

import '../../services/offline_queue.dart';
import 'game_result.dart';

/// サーバー送信のクライアント側ラッパー。
///
/// 本タスクはAPI実装対象外のため、`apiClient` が null の場合は常にキューイング、
/// 接続時のみ送信成功扱いとする。実APIが用意できたら `apiClient` を差し込むだけで動作する。
class ScoreSubmitter {
  ScoreSubmitter({this.apiClient});

  /// 上位レイヤーが API クライアントを差し込めるよう拡張ポイントを開けておく。
  final Future<bool> Function(Map<String, dynamic> payload)? apiClient;

  static final ScoreSubmitter instance = ScoreSubmitter();

  /// `play_start` 相当。API未実装なのでローカル UUID 風 ID を払い出す。
  Future<String> startSession(GameKind kind) async {
    final ts = DateTime.now().microsecondsSinceEpoch;
    return '${kind.id}-$ts';
  }

  /// `play_end` 相当。成功すれば true、失敗時はオフラインキューに積んで false。
  Future<bool> submit(GameResult result) async {
    final payload = result.toJson();
    final client = apiClient;
    if (client != null) {
      try {
        final ok = await client(payload);
        if (ok) return true;
      } catch (_) {/* fallthrough to queue */}
    }
    await OfflineQueue.instance.enqueue(payload);
    return false;
  }

  /// 接続復帰時に呼ぶ。キュー上の全件を再送し、成功した件数を返す。
  Future<int> flushQueue() async {
    final client = apiClient;
    if (client == null) return 0;
    final items = await OfflineQueue.instance.peekAll();
    if (items.isEmpty) return 0;
    var sent = 0;
    final remain = <Map<String, dynamic>>[];
    for (final entry in items) {
      final payload = entry['payload'];
      if (payload is! Map) {
        continue;
      }
      try {
        final ok = await client(Map<String, dynamic>.from(payload));
        if (ok) {
          sent++;
        } else {
          remain.add(entry);
        }
      } catch (_) {
        remain.add(entry);
      }
    }
    await OfflineQueue.instance.clear();
    for (final r in remain) {
      final p = r['payload'];
      if (p is Map) {
        await OfflineQueue.instance.enqueue(Map<String, dynamic>.from(p));
      }
    }
    return sent;
  }
}
