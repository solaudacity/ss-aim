import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:shared_preferences/shared_preferences.dart';

/// 仕様 2.3「方式A: リモートコンフィグ」のクライアント側ファサード。
///
/// API実装は本タスクの対象外なので、現状は
///   1. shared_preferences の最終キャッシュ
///   2. assets/config/<key>.json
/// の順で解決する。サーバー連携時は `fetchRemote` をオーバーライドする想定。
class RemoteConfigService {
  RemoteConfigService();

  static final RemoteConfigService instance = RemoteConfigService();

  static const _prefsPrefix = 'remote_config:';

  /// 上書き可能なフェッチ実装。null を返した場合はキャッシュ→bundleでフォールバック。
  Future<Map<String, dynamic>?> Function(String key)? remoteFetcher;

  Future<Map<String, dynamic>> fetch(String key) async {
    // 1) リモート
    try {
      final remote = await remoteFetcher?.call(key);
      if (remote != null) {
        await _writeCache(key, remote);
        return remote;
      }
    } catch (_) {
      // ネットワーク不調時はキャッシュへフォールバック。
    }
    // 2) キャッシュ
    final cached = await _readCache(key);
    if (cached != null) return cached;
    // 3) bundle
    return _readBundle(key);
  }

  Future<Map<String, dynamic>?> _readCache(String key) async {
    try {
      final p = await SharedPreferences.getInstance();
      final s = p.getString('$_prefsPrefix$key');
      if (s == null) return null;
      final v = jsonDecode(s);
      return v is Map ? Map<String, dynamic>.from(v) : null;
    } catch (_) {
      return null;
    }
  }

  Future<void> _writeCache(String key, Map<String, dynamic> v) async {
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString('$_prefsPrefix$key', jsonEncode(v));
    } catch (_) {/* noop */}
  }

  Future<Map<String, dynamic>> _readBundle(String key) async {
    final raw = await rootBundle.loadString('assets/config/$key.json');
    final v = jsonDecode(raw);
    if (v is Map) return Map<String, dynamic>.from(v);
    throw StateError('Invalid config bundle for $key');
  }
}
