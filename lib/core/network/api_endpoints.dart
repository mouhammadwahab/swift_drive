/// Mirrors the existing Node backend at `swiftdrivebackend/backend/app.js`.
/// Centralized so that swapping mock repositories for remote ones touches one file.
class ApiEndpoints {
  ApiEndpoints._();

  // Customer auth (Firebase UID -> backend JWT via register exchange)
  static const String userAuthRegister = '/api/users/auth/register';
  static const String userProfile = '/api/users/profile';
  static const String userMe = '/api/users/me';
  static String userByFirebase(String uid) => '/api/users/profile/firebase/$uid';

  /// Notification channel preferences (not the inbox list).
  static const String notificationPreferences =
      '/api/users/notification-preferences';

  static const String favorites = '/api/users/favorites';
  static String favoriteVehicle(String vehicleId) =>
      '/api/users/favorites/$vehicleId';

  static const String notifications = '/api/users/notifications';
  static String notificationRead(String id) =>
      '/api/users/notifications/$id/read';
  static const String notificationsReadAll = '/api/users/notifications/read-all';
  static String notificationById(String id) => '/api/users/notifications/$id';

  // Vehicles (cars) — public marketplace catalogue (verified showrooms + approved listings)
  static const String marketplaceVehicles = '/api/marketplace/vehicles';
  static String marketplaceVehicleById(String id) =>
      '/api/marketplace/vehicles/$id';
  static String marketplaceVehicleReviews(String id) =>
      '/api/marketplace/vehicles/$id/reviews';

  /// Service-provider fleet (owner portal / debugging only).
  static const String vehicles = '/api/service-providers/vehicles';
  static String vehicleById(String id) => '/api/service-providers/vehicles/$id';

  // Bookings
  static const String bookings = '/api/users/bookings';
  static String bookingById(String id) => '/api/users/bookings/$id';
  static String cancelBooking(String id) => '/api/users/bookings/$id/cancel';
  static String confirmPickup(String id) =>
      '/api/users/bookings/$id/confirm-pickup';
  static String bookingPreInspection(String id) =>
      '/api/users/bookings/$id/pre-inspection';
  static String finishReturnInspection(String id) =>
      '/api/users/bookings/$id/finish-return';
  static String submitDriverReview(String id) =>
      '/api/users/bookings/$id/driver-review';
  static const String checkAvailability = '/api/bookings/check-availability';

  // Showroom (public marketplace) — drivers, analytics, reviews
  static String showroomDrivers(String ownerId) =>
      '/api/marketplace/showrooms/$ownerId/drivers';
  static String showroomAnalytics(String ownerId) =>
      '/api/marketplace/showrooms/$ownerId/analytics';
  static String showroomReviews(String ownerId) =>
      '/api/marketplace/showrooms/$ownerId/reviews';

  /// Stripe PaymentIntent — server creates intent; client confirms via Payment Sheet.
  static String paymentCreateIntent(String paymentId) =>
      '/api/payments/$paymentId/create-intent';

  /// After Payment Sheet succeeds — updates Payment to completed if Stripe says succeeded.
  static String paymentSyncIntent(String paymentId) =>
      '/api/payments/$paymentId/sync-intent';

  // Chat
  static const String conversations = '/api/chat/conversations';
  static String conversationById(String id) => '/api/chat/conversations/$id';
  static String conversationMessages(String id) =>
      '/api/chat/conversations/$id/messages';
  static String conversationMarkRead(String id) =>
      '/api/chat/conversations/$id/mark-read';
  static const String chatUpload = '/api/chat/upload';

  // Damage detection
  static const String damageDetect = '/api/damage/detect';
  static String preRental(String bookingId) => '/api/damage/pre-rental/$bookingId';
  static String postRental(String bookingId) => '/api/damage/post-rental/$bookingId';
  static String damageComparison(String bookingId) =>
      '/api/damage/comparison/$bookingId';
  static String damageReportPdf(String bookingId) =>
      '/api/damage/report/$bookingId';
}
