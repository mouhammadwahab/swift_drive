import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../controllers/auth_controller.dart';
import '../shell/app_shell.dart';
import 'complete_profile_screen.dart';
import 'onboarding_screen.dart';

class AuthWrapperScreen extends StatelessWidget {
  const AuthWrapperScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }
        if (!snapshot.hasData) {
          return const OnboardingScreen();
        }
        return Obx(() {
          final auth = Get.find<AuthController>();
          auth.hasBackendSession.value;
          auth.backendRequiresProfileForm.value;
          auth.profile.value;
          if (auth.needsCompleteProfile) {
            return const CompleteProfileScreen();
          }
          return const AppShell();
        });
      },
    );
  }

  // Convenience helper used by Logout to return to a clean root.
  static void backToRoot() {
    Get.offAll(() => const AuthWrapperScreen());
  }
}
