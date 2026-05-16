import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../services/audio_service.dart';
import '../services/settings_service.dart';

final audioServiceProvider =
    Provider<AudioService>((_) => AudioService.instance);
final settingsServiceProvider =
    Provider<SettingsService>((_) => SettingsService.instance);

class BgmEnabledNotifier extends StateNotifier<bool> {
  BgmEnabledNotifier(this._settings, this._audio) : super(true) {
    _init();
  }
  final SettingsService _settings;
  final AudioService _audio;

  Future<void> _init() async {
    final v = await _settings.getBgmEnabled();
    state = v;
    _audio.setBgmEnabled(v);
  }

  Future<void> setEnabled(bool v) async {
    state = v;
    _audio.setBgmEnabled(v);
    await _settings.setBgmEnabled(v);
  }
}

class SeEnabledNotifier extends StateNotifier<bool> {
  SeEnabledNotifier(this._settings, this._audio) : super(true) {
    _init();
  }
  final SettingsService _settings;
  final AudioService _audio;

  Future<void> _init() async {
    final v = await _settings.getSeEnabled();
    state = v;
    _audio.setSeEnabled(v);
  }

  Future<void> setEnabled(bool v) async {
    state = v;
    _audio.setSeEnabled(v);
    await _settings.setSeEnabled(v);
  }
}

final bgmEnabledProvider =
    StateNotifierProvider<BgmEnabledNotifier, bool>((ref) {
  return BgmEnabledNotifier(
    ref.read(settingsServiceProvider),
    ref.read(audioServiceProvider),
  );
});

final seEnabledProvider = StateNotifierProvider<SeEnabledNotifier, bool>((ref) {
  return SeEnabledNotifier(
    ref.read(settingsServiceProvider),
    ref.read(audioServiceProvider),
  );
});

final playCountProvider =
    FutureProvider.family<int, String>((ref, gameId) async {
  return ref.read(settingsServiceProvider).getPlayCountToday(gameId);
});

final highScoreProvider =
    FutureProvider.family<int, String>((ref, gameId) async {
  return ref.read(settingsServiceProvider).getHighScore(gameId);
});

final earnedTodayProvider =
    FutureProvider.family<int, String>((ref, gameId) async {
  return ref.read(settingsServiceProvider).getEarnedToday(gameId);
});
