/// Centralized route names. Use these constants instead of string literals.
class AppRoutes {
  AppRoutes._();

  static const String splash = '/splash';
  static const String authWrapper = '/';
  static const String onboarding = '/onboarding';
  static const String login = '/login';
  static const String signup = '/signup';
  static const String forgotPassword = '/forgot-password';

  static const String shell = '/shell';
  static const String home = '/home';
  static const String search = '/search';
  static const String favorites = '/favorites';
  static const String carDetail = '/car-detail';
  static const String showroomDetail = '/showroom-detail';

  static const String bookRide = '/book-ride';
  static const String checkoutPayment = '/checkout-payment';

  /// Popped from [CheckoutPaymentScreen] when the user backs out to choose cash vs card again.
  static const String checkoutRepickSettlement = 'repick_settlement';
  static const String bookingDone = '/booking-done';
  static const String myBookings = '/my-bookings';
  static const String eReceipt = '/e-receipt';
  static const String rateDriver = '/rate-driver';

  static const String aiInspectionIntro = '/ai-inspection-intro';
  static const String damageCheck = '/damage-check';
  static const String damageReport = '/damage-report';

  static const String chats = '/chats';
  static const String chatConversation = '/chat-conversation';

  static const String explore = '/explore';

  static const String notifications = '/notifications';

  static const String profile = '/profile';
  static const String editProfile = '/edit-profile';

  static const String settings = '/settings';
  static const String changePassword = '/settings/change-password';
  static const String apiEndpoint = '/settings/api-endpoint';

  static const String helpSupport = '/help-support';
  static const String faq = '/help/faq';
  static const String contactUs = '/help/contact';
  static const String callSupport = '/help/call';

  static const String privacyPolicy = '/privacy-policy';
  static const String termsOfService = '/terms';
}
