import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import 'config/routes/app_pages.dart';
import 'config/routes/app_routes.dart';
import 'config/theme/app_theme.dart';
import 'controllers/auth_controller.dart';
import 'controllers/booking_controller.dart';
import 'controllers/favorites_controller.dart';
import 'controllers/notifications_controller.dart';
import 'core/config/runtime_config.dart';
import 'core/di/injection.dart';
import 'core/network/network_rebase.dart';
import 'core/lifecycle/app_lifecycle_observer.dart';
import 'core/network/token_storage.dart';
import 'core/push/fcm_background.dart';
import 'core/push/fcm_chat_setup.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  FirebaseMessaging.onBackgroundMessage(fcmBackgroundHandler);
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  await FcmChatSetup.instance.configure();
  await RuntimeConfig.instance.load();
  rebaseAllClients();
  await TokenStorage.instance.load();
  Injection.register();
  Get.put(AuthController(), permanent: true);
  Get.put(FavoritesController(), permanent: true);
  Get.put(BookingController(), permanent: true);
  Get.put(NotificationsController(), permanent: true);
  AppLifecycleObserver.instance.start();
  runApp(const SwiftDriveApp());
}

class SwiftDriveApp extends StatelessWidget {
  const SwiftDriveApp({super.key});

  @override
  Widget build(BuildContext context) {
    return GetMaterialApp(
      title: 'Swift Drive',
      theme: AppTheme.light,
      darkTheme: AppTheme.light,
      themeMode: ThemeMode.light,
      initialRoute: AppRoutes.splash,
      getPages: AppPages.pages,
      defaultTransition: Transition.cupertino,
      transitionDuration: const Duration(milliseconds: 280),
      debugShowCheckedModeBanner: false,
    );
  }
}
