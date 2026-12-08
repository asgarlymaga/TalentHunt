import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/role_select_screen.dart';

void main() {
  // ProviderScope holds every Riverpod provider; without it the first
  // ConsumerWidget (profile wizard, discover, CV manager) throws at runtime.
  runApp(const ProviderScope(child: StacktApp()));
}

class StacktApp extends StatelessWidget {
  const StacktApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Stackt',
      debugShowCheckedModeBanner: false,
      // Mockup typography (Fraunces + IBM Plex Sans) and ticket styling.
      theme: AppTheme.lightTheme,
      home: const RoleSelectScreen(),
    );
  }
}
