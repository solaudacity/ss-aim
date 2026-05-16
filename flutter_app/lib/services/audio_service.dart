import 'dart:async';

import 'package:flame_audio/flame_audio.dart';
import 'package:flutter/foundation.dart';

/// BGM / SE の再生制御。
///
/// アセットが揃っていない開発初期でもクラッシュしないよう、
/// 全 try-catch で握りつぶす（ログ出力のみ）。
class AudioService {
  AudioService._();
  static final AudioService instance = AudioService._();

  final ValueNotifier<bool> bgmEnabled = ValueNotifier<bool>(true);
  final ValueNotifier<bool> seEnabled = ValueNotifier<bool>(true);

  bool _initialized = false;

  Future<void> ensureInitialized() async {
    if (_initialized) return;
    _initialized = true;
    try {
      await FlameAudio.audioCache.loadAll(<String>[]);
    } catch (_) {/* assets未配備でも続行 */}
  }

  Future<void> playSe(String filename) async {
    if (!seEnabled.value) return;
    try {
      await FlameAudio.play(filename);
    } catch (e) {
      if (kDebugMode) debugPrint('AudioService.playSe failed: $filename ($e)');
    }
  }

  Future<void> playBgm(String filename, {double volume = 0.6}) async {
    if (!bgmEnabled.value) {
      await stopBgm();
      return;
    }
    try {
      await FlameAudio.bgm.play(filename, volume: volume);
    } catch (e) {
      if (kDebugMode) debugPrint('AudioService.playBgm failed: $filename ($e)');
    }
  }

  Future<void> pauseBgm() async {
    try {
      await FlameAudio.bgm.pause();
    } catch (_) {}
  }

  Future<void> resumeBgm() async {
    if (!bgmEnabled.value) return;
    try {
      await FlameAudio.bgm.resume();
    } catch (_) {}
  }

  Future<void> stopBgm() async {
    try {
      await FlameAudio.bgm.stop();
    } catch (_) {}
  }

  void setBgmEnabled(bool v) {
    bgmEnabled.value = v;
    if (!v) stopBgm();
  }

  void setSeEnabled(bool v) => seEnabled.value = v;
}
