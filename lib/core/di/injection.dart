import 'package:get/get.dart';

import '../../repositories/booking_repository.dart';
import '../../repositories/car_repository.dart';
import '../../repositories/chat_repository.dart';
import '../../repositories/damage_repository.dart';
import '../../repositories/driver_repository.dart';
import '../../repositories/favorite_repository.dart';
import '../../repositories/impl/remote/remote_booking_repository.dart';
import '../../repositories/impl/remote/remote_car_repository.dart';
import '../../repositories/impl/remote/remote_chat_repository.dart';
import '../../repositories/impl/remote/remote_damage_repository.dart';
import '../../repositories/impl/remote/remote_driver_repository.dart';
import '../../repositories/impl/remote/remote_favorite_repository.dart';
import '../../repositories/impl/remote/remote_marketplace_showroom_repository.dart';
import '../../repositories/impl/remote/remote_notification_repository.dart';
import '../../repositories/impl/remote/remote_payment_repository.dart';
import '../../repositories/impl/remote/remote_review_repository.dart';
import '../../repositories/impl/remote/remote_user_repository.dart';
import '../../repositories/marketplace_showroom_repository.dart';
import '../../repositories/notification_repository.dart';
import '../../repositories/payment_repository.dart';
import '../../repositories/review_repository.dart';
import '../../repositories/user_repository.dart';

/// Centralized DI registration. Registers backend-backed repositories only.
class Injection {
  Injection._();

  static void register() {
    Get.put<UserRepository>(RemoteUserRepository(), permanent: true);
    Get.put<CarRepository>(RemoteCarRepository(), permanent: true);
    Get.put<BookingRepository>(RemoteBookingRepository(), permanent: true);
    Get.put<PaymentRepository>(RemotePaymentRepository(), permanent: true);
    Get.put<ChatRepository>(RemoteChatRepository(), permanent: true);
    Get.put<DamageRepository>(RemoteDamageRepository(), permanent: true);
    Get.put<FavoriteRepository>(RemoteFavoriteRepository(), permanent: true);
    Get.put<ReviewRepository>(RemoteReviewRepository(), permanent: true);
    Get.put<NotificationRepository>(
      RemoteNotificationRepository(),
      permanent: true,
    );
    Get.put<DriverRepository>(RemoteDriverRepository(), permanent: true);
    Get.put<MarketplaceShowroomRepository>(
      RemoteMarketplaceShowroomRepository(),
      permanent: true,
    );
  }
}
