import 'driver_model.dart';
import 'enums.dart';

/// Booking (mirrors backend `Booking.js` for forward-compatibility).
class BookingModel {
  final String id;
  final String bookingNumber;
  final String customerId;
  final String vehicleId;
  final String? ownerId;

  // Embedded car snapshot (so the booking renders without a second fetch)
  final String carName;
  final String carImage;
  final String pickupLocation;
  final String returnLocation;

  final DateTime startDate;
  final DateTime endDate;

  final BookingStatus status;

  final num baseAmount;
  final num taxes;
  final num totalAmount;
  final String currency;

  final DateTime createdAt;
  final String? cancellationReason;

  /// 'self' (Self-Driver) or 'chauffeur' (With Driver). UI-only field for the
  /// Figma "with driver" experience; backend currently ignores this.
  final String rentalType;

  /// From populated `vehicle.acceptsCashSettlement` when listing bookings.
  final bool ownerAcceptsCash;

  /// From `GET /api/users/bookings` enrichment: pending Stripe Payment _id.
  final String? pendingStripePaymentId;

  /// Pending cash settlement (manual gateway); host must confirm receipt.
  final bool pendingCashSettlement;

  /// Populated chauffeur driver (only for `rentalType == 'chauffeur'`).
  final DriverModel? assignedDriver;

  /// True after the customer submitted a DriverReview for this booking.
  final bool driverReviewed;

  const BookingModel({
    required this.id,
    required this.bookingNumber,
    required this.customerId,
    required this.vehicleId,
    required this.carName,
    required this.carImage,
    required this.pickupLocation,
    required this.returnLocation,
    required this.startDate,
    required this.endDate,
    required this.status,
    required this.baseAmount,
    required this.taxes,
    required this.totalAmount,
    required this.currency,
    required this.createdAt,
    this.ownerId,
    this.cancellationReason,
    this.rentalType = 'self',
    this.ownerAcceptsCash = false,
    this.pendingStripePaymentId,
    this.pendingCashSettlement = false,
    this.assignedDriver,
    this.driverReviewed = false,
  });

  int get totalDays {
    final diff = endDate.difference(startDate).inHours;
    return (diff / 24).ceil().clamp(1, 365);
  }

  /// Chauffeur / with-driver bookings skip mandatory pre-rental AI inspection.
  bool get isChauffeurRental => rentalType == 'chauffeur';

  /// Customer can rate the driver: completed chauffeur with assignment, not yet rated.
  bool get canRateDriver =>
      isChauffeurRental && status == BookingStatus.completed && assignedDriver != null && !driverReviewed;

  bool get isUpcoming =>
      status == BookingStatus.pending || status == BookingStatus.confirmed;
  bool get isActive => status == BookingStatus.active;
  bool get isCompleted => status == BookingStatus.completed;
  bool get isCancelled =>
      status == BookingStatus.cancelled || status == BookingStatus.rejected;

  /// Completed trip with no outstanding post-ride payment (card or cash).
  bool get isRidePaymentSettled =>
      isCompleted && pendingStripePaymentId == null && !pendingCashSettlement;

  /// Matches backend `PUT .../bookings/:id/cancel` rules (cannot cancel active/completed/cancelled).
  bool get canCustomerCancel =>
      status != BookingStatus.active &&
      status != BookingStatus.completed &&
      status != BookingStatus.cancelled;

  static const String _kCancelDeniedActive =
      'You can’t cancel a ride after it has started. Contact support if you need help.';

  /// User-facing copy when [canCustomerCancel] is false.
  String get cancelDeniedReason => switch (status) {
        BookingStatus.active => _kCancelDeniedActive,
        BookingStatus.completed => 'This trip is already completed.',
        BookingStatus.cancelled => 'This booking is already cancelled.',
        _ => 'This booking can’t be cancelled.',
      };

  /// Maps backend cancel errors (e.g. stale list) to the same copy as [cancelDeniedReason].
  static String userMessageForCancelApiError(String message) {
    final m = message.toLowerCase();
    if (m.contains('cannot cancel') && m.contains('active')) {
      return _kCancelDeniedActive;
    }
    if (m.contains('cannot cancel') && m.contains('completed')) {
      return 'This trip is already completed.';
    }
    if (m.contains('cannot cancel') && m.contains('cancelled')) {
      return 'This booking is already cancelled.';
    }
    return message;
  }

  BookingModel copyWith({
    BookingStatus? status,
    String? cancellationReason,
    DateTime? endDate,
    String? rentalType,
    bool? ownerAcceptsCash,
    String? pendingStripePaymentId,
    bool? pendingCashSettlement,
    DriverModel? assignedDriver,
    bool? driverReviewed,
  }) =>
      BookingModel(
        id: id,
        bookingNumber: bookingNumber,
        customerId: customerId,
        vehicleId: vehicleId,
        ownerId: ownerId,
        carName: carName,
        carImage: carImage,
        pickupLocation: pickupLocation,
        returnLocation: returnLocation,
        startDate: startDate,
        endDate: endDate ?? this.endDate,
        status: status ?? this.status,
        baseAmount: baseAmount,
        taxes: taxes,
        totalAmount: totalAmount,
        currency: currency,
        createdAt: createdAt,
        cancellationReason: cancellationReason ?? this.cancellationReason,
        rentalType: rentalType ?? this.rentalType,
        ownerAcceptsCash: ownerAcceptsCash ?? this.ownerAcceptsCash,
        pendingStripePaymentId:
            pendingStripePaymentId ?? this.pendingStripePaymentId,
        pendingCashSettlement:
            pendingCashSettlement ?? this.pendingCashSettlement,
        assignedDriver: assignedDriver ?? this.assignedDriver,
        driverReviewed: driverReviewed ?? this.driverReviewed,
      );

  factory BookingModel.fromMap(Map<String, dynamic> map) => BookingModel(
        id: map['id'] as String? ?? '',
        bookingNumber: map['bookingNumber'] as String? ?? '',
        customerId: map['customerId'] as String? ?? '',
        vehicleId: map['vehicleId'] as String? ?? '',
        ownerId: map['ownerId'] as String?,
        carName: map['carName'] as String? ?? '',
        carImage: map['carImage'] as String? ?? '',
        pickupLocation: map['pickupLocation'] as String? ?? '',
        returnLocation: map['returnLocation'] as String? ?? '',
        startDate: DateTime.parse(map['startDate'] as String),
        endDate: DateTime.parse(map['endDate'] as String),
        status: BookingStatusX.fromString(map['status'] as String?),
        baseAmount: (map['baseAmount'] as num?) ?? 0,
        taxes: (map['taxes'] as num?) ?? 0,
        totalAmount: (map['totalAmount'] as num?) ?? 0,
        currency: map['currency'] as String? ?? 'PKR',
        createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ?? DateTime.now(),
        cancellationReason: map['cancellationReason'] as String?,
        rentalType: (map['rentalType'] as String?) ?? 'self',
        ownerAcceptsCash: map['ownerAcceptsCash'] == true,
        pendingStripePaymentId: map['pendingStripePaymentId'] as String?,
        pendingCashSettlement: map['pendingCashSettlement'] == true,
      );

  Map<String, dynamic> toMap() => {
        'id': id,
        'bookingNumber': bookingNumber,
        'customerId': customerId,
        'vehicleId': vehicleId,
        if (ownerId != null) 'ownerId': ownerId,
        'carName': carName,
        'carImage': carImage,
        'pickupLocation': pickupLocation,
        'returnLocation': returnLocation,
        'startDate': startDate.toIso8601String(),
        'endDate': endDate.toIso8601String(),
        'status': status.name,
        'baseAmount': baseAmount,
        'taxes': taxes,
        'totalAmount': totalAmount,
        'currency': currency,
        'createdAt': createdAt.toIso8601String(),
        if (cancellationReason != null) 'cancellationReason': cancellationReason,
        'rentalType': rentalType,
        'ownerAcceptsCash': ownerAcceptsCash,
        if (pendingStripePaymentId != null)
          'pendingStripePaymentId': pendingStripePaymentId,
        'pendingCashSettlement': pendingCashSettlement,
      };

  /// Adapts the backend `Booking.js` populated shape into the flat app model.
  /// Handles both the case where `vehicle`/`customer`/`owner` are populated
  /// objects and where they are bare ObjectIds.
  factory BookingModel.fromBackend(Map<String, dynamic> map) {
    String idOf(dynamic v) {
      if (v == null) return '';
      if (v is String) return v;
      if (v is Map) return (v['_id'] ?? v['id'] ?? '') as String;
      return '';
    }

    final vehicle = map['vehicle'];
    String carName = '';
    String carImage = '';
    var ownerAcceptsCash = false;
    if (vehicle is Map) {
      ownerAcceptsCash = vehicle['acceptsCashSettlement'] == true;
      final make = vehicle['make'] as String? ?? '';
      final model = vehicle['model'] as String? ?? '';
      carName = '$make $model'.trim();
      final imgs = vehicle['images'];
      if (imgs is List && imgs.isNotEmpty) {
        Map<String, dynamic>? primary;
        for (final i in imgs) {
          if (i is Map && i['isPrimary'] == true) {
            primary = i.cast<String, dynamic>();
            break;
          }
        }
        primary ??= (imgs.first as Map).cast<String, dynamic>();
        carImage = primary['url'] as String? ?? '';
      }
    }

    final pricing = (map['pricing'] as Map?)?.cast<String, dynamic>() ?? const {};
    final pickup = (map['pickup'] as Map?)?.cast<String, dynamic>();
    final ret = (map['return'] as Map?)?.cast<String, dynamic>();

    final baseAmount = (pricing['baseAmount'] as num?) ??
        (pricing['subtotal'] as num?) ??
        0;
    final taxes = (pricing['taxes'] as num?) ??
        (pricing['tax'] as num?) ??
        (pricing['serviceFee'] as num?) ??
        0;

    DriverModel? assignedDriver;
    final ad = map['assignedDriver'];
    if (ad is Map) {
      final adMap = Map<String, dynamic>.from(ad);
      if ((adMap['firstName'] as String?)?.trim().isNotEmpty == true) {
        assignedDriver = DriverModel.fromBackend(adMap);
      }
    }

    String? pendingStripePaymentId;
    var pendingCashSettlement = false;
    final psp = map['pendingStripePayment'];
    if (psp is Map) {
      final pspMap = Map<String, dynamic>.from(psp);
      final gw = pspMap['paymentGateway'] as String?;
      final pmType = pspMap['paymentMethodType'] as String?;
      final raw = pspMap['_id'] ?? pspMap['id'];
      if (gw == 'stripe' && raw != null) {
        pendingStripePaymentId = raw.toString();
      } else if (gw == 'manual') {
        pendingCashSettlement = pmType == null || pmType == 'cash';
      }
    }

    return BookingModel(
      id: idOf(map['_id'] ?? map['id']),
      bookingNumber: map['bookingNumber'] as String? ?? '',
      customerId: idOf(map['customer']),
      vehicleId: idOf(map['vehicle']),
      ownerId: idOf(map['owner']).isEmpty ? null : idOf(map['owner']),
      carName: carName,
      carImage: carImage,
      pickupLocation:
          (pickup?['location'] as String?) ?? (pickup?['address'] as String?) ?? '',
      returnLocation:
          (ret?['location'] as String?) ?? (ret?['address'] as String?) ?? '',
      startDate: DateTime.tryParse(map['startDate'] as String? ?? '') ??
          DateTime.now(),
      endDate: DateTime.tryParse(map['endDate'] as String? ?? '') ??
          DateTime.now().add(const Duration(days: 1)),
      status: BookingStatusX.fromString(map['status'] as String?),
      baseAmount: baseAmount,
      taxes: taxes,
      totalAmount: (pricing['totalAmount'] as num?) ??
          (pricing['total'] as num?) ??
          0,
      currency: pricing['currency'] as String? ?? 'PKR',
      createdAt:
          DateTime.tryParse(map['createdAt'] as String? ?? '') ?? DateTime.now(),
      cancellationReason:
          ((map['cancellation'] as Map?)?.cast<String, dynamic>())?['reason']
              as String?,
      rentalType: (map['rentalType'] as String?) ?? 'self',
      ownerAcceptsCash: ownerAcceptsCash,
      pendingStripePaymentId: pendingStripePaymentId,
      pendingCashSettlement: pendingCashSettlement,
      assignedDriver: assignedDriver,
      driverReviewed: map['driverReviewed'] == true,
    );
  }
}
