import 'package:flutter/material.dart';

import 'screens/game_hub_screen.dart';

class VtuberMinigamesApp extends StatelessWidget {
  const VtuberMinigamesApp({super.key});

  @override
  Widget build(BuildContext context) {
    final base = ThemeData(
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xFFFF4D8D),
        brightness: Brightness.dark,
      ),
      useMaterial3: true,
      fontFamily: 'Noto Sans JP',
    );
    return MaterialApp(
      title: 'VTuber事務所ミニゲーム',
      debugShowCheckedModeBanner: false,
      theme: base.copyWith(
        scaffoldBackgroundColor: const Color(0xFF14121C),
        appBarTheme: const AppBarTheme(
          centerTitle: true,
          backgroundColor: Color(0xFF1B1828),
          elevation: 0,
        ),
      ),
      home: const GameHubScreen(),
    );
  }
}
