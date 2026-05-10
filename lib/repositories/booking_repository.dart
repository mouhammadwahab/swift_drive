import '../models/booking_model.dart';
import '../models/car_model.dart';
import '../models/enums.dart';

/// Post-ride settlement from `PATCH .../finish-return` (`data.settlement.kind`).
enum SettlementKind {
  stripe,
  cashPending,
  alreadySettled,
}

class FinishReturnResult {
  final BookingModel booking;
  final String? paymentId;
  final SettlementKind settlementKind;

  const FinishReturnResult({
    required this.booking,
    this.paymentId,
    required this.settlementKind,
  });
}

class BookingCreateResult {
  final BookingModel booking;
  final String? paymentId;

  const BookingCreateResult({
    required this.booking,
    this.paymentId,
  });
}

class CreateBookingInput {
  final CarModel car;
  final String customerId;
  final DateTime startDate;
  final DateTime endDate;
  final String pickupLocation;
  final String returnLocation;
  final num baseAmount;
  final num taxes;
  final num totalAmount;
  final String rentalType;

  /// Selected driver for chauffeur rentals. Required by the backend for
  /// `rentalType == 'chauffeur'` bookings; ignored otherwise.
  final String? driverId;

  const CreateBookingInput({
    required this.car,
    required this.customerId,
    required this.startDate,
    required this.endDate,
    required this.pickupLocation,
    required this.returnLocation,
    required this.baseAmount,
    required this.taxes,
    required this.totalAmount,
    this.rentalType = 'self',
    this.driverId,
  });
}

abstract class BookingRepository {
  Stream<List<BookingModel>> watchBookings(String userId);
  Future<List<BookingModel>> getBookings(String userId);
  Future<BookingModel?> getById(String bookingId);
  Future<BookingModel?> getLatest(String userId);
  Future<BookingCreateResult> create(CreateBookingInput input);
  Future<BookingModel> updateStatus(String bookingId, BookingStatus status, {String? reason});

  /// After pre-rental inspection — customer activates the ride (`confirmed` → `active`).
  Future<BookingModel> confirmPickupAfterPreRental(String bookingId);

  /// After owner return handoff — customer completes post-rental flow in the app.
  Future<FinishReturnResult> finishReturnInspection(
    String bookingId, {
    String settlementMethod = 'card',
  });
}
