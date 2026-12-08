import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:stackt_mobile/features/auth/role_select_screen.dart';
import 'package:stackt_mobile/features/cv/cv_manager_screen.dart';
import 'package:stackt_mobile/features/discover/discover_screen.dart';

/// Walks the first-time seeker flow (mobile.md "Flow 1"):
/// role select -> 3-step profile wizard -> CV manager -> discover.
void main() {
  testWidgets(
    'first-time seeker reaches Discover through wizard and CV manager',
    (tester) async {
      tester.view.physicalSize = const Size(412, 860);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(
        const ProviderScope(child: MaterialApp(home: RoleSelectScreen())),
      );

      await tester.tap(find.text('I am a Job Seeker'));
      await tester.pumpAndSettle();

      final continueBtn = find.byKey(const Key('wizard_continue_btn'));
      await tester.tap(continueBtn); // skills -> salary
      await tester.pumpAndSettle();
      await tester.tap(continueBtn); // salary -> work style
      await tester.pumpAndSettle();
      expect(find.text('Finish & Select CV'), findsOneWidget);

      await tester.tap(continueBtn); // finish -> CV manager
      await tester.pumpAndSettle();
      expect(find.byType(CvManagerScreen), findsOneWidget);

      await tester.tap(find.byKey(const Key('start_swiping_btn')));
      await tester.pumpAndSettle();
      expect(find.byType(DiscoverScreen), findsOneWidget);
    },
  );
}
