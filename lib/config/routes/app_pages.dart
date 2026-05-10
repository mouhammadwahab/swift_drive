import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/booking_controller.dart';
import '../../models/booking_model.dart';
import '../../models/car_model.dart';
import '../../models/damage_report_model.dart';
import '../../models/showroom_model.dart';
import '../../views/screens/auth/auth_wrapper_screen.dart';
import '../../views/screens/auth/forgot_password_screen.dart';
import '../../views/screens/auth/login_screen.dart';
import '../../views/screens/auth/onboarding_screen.dart';
import '../../views/screens/auth/signup_screen.dart';
import '../../views/screens/bookings/book_ride_screen.dart';
import '../../views/screens/bookings/booking_done_screen.dart';
import '../../views/screens/bookings/checkout_payment_screen.dart';
import '../../views/screens/bookings/e_receipt_screen.dart';
import '../../views/screens/bookings/my_bookings_screen.dart';
import '../../views/screens/bookings/rate_driver_screen.dart';
import '../../views/screens/chat/chat_conversation_screen.dart';
import '../../views/screens/chat/chats_screen.dart';
import '../../views/screens/damage/ai_inspection_intro_screen.dart';
import '../../views/screens/damage/damage_check_screen.dart';
import '../../views/screens/damage/damage_report_screen.dart';
import '../../views/screens/help/call_support_screen.dart';
import '../../views/screens/help/contact_us_screen.dart';
import '../../views/screens/help/faq_screen.dart';
import '../../views/screens/help/help_support_screen.dart';
import '../../views/screens/home/car_detail_screen.dart';
import '../../views/screens/home/explore_screen.dart';
import '../../views/screens/home/favorites_screen.dart';
import '../../views/screens/home/home_screen.dart';
import '../../views/screens/home/search_screen.dart';
import '../../views/screens/home/showroom_detail_screen.dart';
import '../../views/screens/legal/privacy_policy_screen.dart';
import '../../views/screens/legal/terms_of_service_screen.dart';
import '../../views/screens/notifications/notifications_screen.dart';
import '../../views/screens/profile/edit_profile_screen.dart';
import '../../views/screens/profile/profile_screen.dart';
import '../../views/screens/settings/api_endpoint_screen.dart';
import '../../views/screens/settings/change_password_screen.dart';
import '../../views/screens/settings/settings_screen.dart';
import '../../views/screens/shell/app_shell.dart';
import '../../views/screens/splash_screen.dart';
import 'app_routes.dart';

/// Lazy bindings ensure dependencies are created on first navigation.
class _BookingBinding extends Bindings {
  @override
  void dependencies() {
    if (!Get.isRegistered<BookingController>()) {
      Get.put(BookingController(), permanent: true);
    }
  }
}

class _AuthBinding extends Bindings {
  @override
  void dependencies() {
    if (!Get.isRegistered<AuthController>()) {
      Get.put(AuthController(), permanent: true);
    }
  }
}

class AppPages {
  AppPages._();

  static final List<GetPage> pages = [
    GetPage(name: AppRoutes.splash, page: () => const SplashScreen()),
    GetPage(
      name: AppRoutes.authWrapper,
      page: () => const AuthWrapperScreen(),
      binding: _AuthBinding(),
    ),
    GetPage(name: AppRoutes.onboarding, page: () => const OnboardingScreen()),
    GetPage(
      name: AppRoutes.login,
      page: () => const LoginScreen(),
      binding: _AuthBinding(),
    ),
    GetPage(
      name: AppRoutes.signup,
      page: () => const SignupScreen(),
      binding: _AuthBinding(),
    ),
    GetPage(
      name: AppRoutes.forgotPassword,
      page: () => const ForgotPasswordScreen(),
      binding: _AuthBinding(),
    ),
    GetPage(
      name: AppRoutes.shell,
      page: () {
        final args = Get.arguments;
        return AppShell(initialIndex: args is int ? args : 0);
      },
      bindings: [_AuthBinding(), _BookingBinding()],
    ),
    GetPage(name: AppRoutes.home, page: () => const HomeScreen()),
    GetPage(name: AppRoutes.search, page: () => const SearchScreen()),
    GetPage(name: AppRoutes.favorites, page: () => const FavoritesScreen()),
    GetPage(
      name: AppRoutes.carDetail,
      page: () => CarDetailScreen(car: Get.arguments as CarModel),
    ),
    GetPage(
      name: AppRoutes.showroomDetail,
      page: () =>
          ShowroomDetailScreen(showroom: Get.arguments as ShowroomModel),
    ),
    GetPage(
      name: AppRoutes.bookRide,
      page: () => BookRideScreen(car: Get.arguments as CarModel),
      binding: _BookingBinding(),
    ),
    GetPage(
      name: AppRoutes.checkoutPayment,
      page: () {
        final a = Get.arguments as Map;
        return CheckoutPaymentScreen(
          booking: a['booking'] as BookingModel,
          paymentId: a['paymentId'] as String,
        );
      },
      binding: _BookingBinding(),
    ),
    GetPage(
      name: AppRoutes.bookingDone,
      page: () => BookingDoneScreen(booking: Get.arguments as BookingModel),
    ),
    GetPage(
      name: AppRoutes.myBookings,
      page: () => const MyBookingsScreen(),
      binding: _BookingBinding(),
    ),
    GetPage(
      name: AppRoutes.eReceipt,
      page: () => EReceiptScreen(booking: Get.arguments as BookingModel),
    ),
    GetPage(
      name: AppRoutes.rateDriver,
      page: () => RateDriverScreen(booking: Get.arguments as BookingModel),
      binding: _BookingBinding(),
    ),
    GetPage(
      name: AppRoutes.aiInspectionIntro,
      page: () {
        final args = Get.arguments;
        if (args is Map) {
          return AiInspectionIntroScreen(
            mode: args['mode'] as String? ?? 'pre_rental',
            bookingId: args['bookingId'] as String?,
          );
        }
        return const AiInspectionIntroScreen();
      },
    ),
    GetPage(
      name: AppRoutes.damageCheck,
      page: () {
        final args = Get.arguments;
        if (args is Map) {
          return DamageCheckScreen(
            mode: args['mode'] as String? ?? 'post_rental',
            bookingId: args['bookingId'] as String?,
          );
        }
        return const DamageCheckScreen();
      },
    ),
    GetPage(
      name: AppRoutes.damageReport,
      binding: _BookingBinding(),
      page: () {
        final a = Get.arguments;
        if (a is DamageReportModel) {
          return DamageReportScreen(
            report: a,
            bookingId: a.bookingId,
          );
        }
        if (a is Map) {
          final r = a['report'];
          if (r is DamageReportModel) {
            return DamageReportScreen(
              report: r,
              bookingId: a['bookingId'] as String?,
              showAcknowledgeReturn: a['showAcknowledgeReturn'] == true,
            );
          }
        }
        return const Scaffold(
          body: Center(child: Text('Missing damage report')),
        );
      },
    ),
    GetPage(name: AppRoutes.explore, page: () => const ExploreScreen()),
    GetPage(name: AppRoutes.chats, page: () => const ChatsScreen()),
    GetPage(
      name: AppRoutes.chatConversation,
      page: () {
        final args = Get.arguments as Map;
        return ChatConversationScreen(
          conversationId: args['conversationId'] as String,
          name: args['name'] as String,
          initialMessage: args['initialMessage'] as String?,
          contactPhone: args['contactPhone'] as String?,
        );
      },
    ),
    GetPage(
      name: AppRoutes.notifications,
      page: () => const NotificationsScreen(),
    ),
    GetPage(name: AppRoutes.profile, page: () => const ProfileScreen()),
    GetPage(
      name: AppRoutes.editProfile,
      page: () => const EditProfileScreen(),
      binding: _AuthBinding(),
    ),
    GetPage(name: AppRoutes.settings, page: () => const SettingsScreen()),
    GetPage(
      name: AppRoutes.changePassword,
      page: () => const ChangePasswordScreen(),
      binding: _AuthBinding(),
    ),
    GetPage(
      name: AppRoutes.apiEndpoint,
      page: () => const ApiEndpointScreen(),
    ),
    GetPage(
      name: AppRoutes.helpSupport,
      page: () => const HelpSupportScreen(),
    ),
    GetPage(name: AppRoutes.faq, page: () => const FaqScreen()),
    GetPage(name: AppRoutes.contactUs, page: () => const ContactUsScreen()),
    GetPage(name: AppRoutes.callSupport, page: () => const CallSupportScreen()),
    GetPage(
      name: AppRoutes.privacyPolicy,
      page: () => const PrivacyPolicyScreen(),
    ),
    GetPage(
      name: AppRoutes.termsOfService,
      page: () => const TermsOfServiceScreen(),
    ),
  ];
}
