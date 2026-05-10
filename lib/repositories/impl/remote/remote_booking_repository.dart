import 'dart:async';

import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/logger.dart';
import '../../../models/booking_model.dart';
import '../../../models/enums.dart';
import '../../booking_repository.dart';

SettlementKind _parseSettlementKind(String? s) {
  switch (s) {
    case 'cash_pending':
      return SettlementKind.cashPending;
    case 'already_settled':
      return SettlementKind.alreadySettled;
    default:
      return SettlementKind.stripe;
  }
}

class RemoteBookingRepository implements BookingRepository {
  final Dio _dio = ApiClient.instance.dio;

  /// In-memory cache of the most recent fetch per user, used to seed the
  /// polling stream and to expose [getLatest] without an extra request.
  final Map<String, List<BookingModel>> _cache = {};

  /// One broadcast controller per user so multiple screens can subscribe.
  final Map<String, _PollingSubject> _subjects = {};

  @override
  Future<List<BookingModel>> getBookings(String userId) async {
    try {
      final res = await _dio.get(
        ApiEndpoints.bookings,
        options: Options(
          receiveTimeout: const Duration(seconds: 45),
        ),
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final list = (data?['bookings'] as List?) ?? const [];
      final bookings = list
          .whereType<Map>()
          .map((m) => BookingModel.fromBackend(m.cast<String, dynamic>()))
          .toList();
      _cache[userId] = bookings;
      _subjects[userId]?.controller.add(List.unmodifiable(bookings));
      return bookings;
    } on DioException catch (e) {
      AppLogger.w('getBookings failed: ${e.message}', 'BOOKING_REPO');
      return _cache[userId] ?? const [];
    }
  }

  @override
  Future<BookingModel?> getById(String bookingId) async {
    try {
      final res = await _dio.get(ApiEndpoints.bookingById(bookingId));
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final booking = data?['booking'] as Map?;
      if (booking == null) return null;
      return BookingModel.fromBackend(booking.cast<String, dynamic>());
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      AppLogger.w('getById($bookingId) failed: ${e.message}', 'BOOKING_REPO');
      return null;
    }
  }

  @override
  Future<BookingModel?> getLatest(String userId) async {
    final list = _cache[userId] ?? await getBookings(userId);
    if (list.isEmpty) return null;
    final sorted = [...list]
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return sorted.first;
  }

  @override
  Future<BookingCreateResult> create(CreateBookingInput input) async {
    final pickupDate = input.startDate;
    final returnDate = input.endDate;
    final body = <String, dynamic>{
      'vehicleId': input.car.id,
      'startDate': input.startDate.toIso8601String(),
      'endDate': input.endDate.toIso8601String(),
      'rentalType': input.rentalType,
      'pickup': {
        'location': input.pickupLocation,
        'date': pickupDate.toIso8601String(),
        'time': _formatTime(pickupDate),
      },
      'return': {
        'location': input.returnLocation,
        'date': returnDate.toIso8601String(),
        'time': _formatTime(returnDate),
      },
      'paymentMethod': 'card',
      if (input.rentalType == 'chauffeur' &&
          input.driverId != null &&
          input.driverId!.isNotEmpty)
        'driverId': input.driverId,
    };
    try {
      final res = await _dio.post(ApiEndpoints.bookings, data: body);
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final booking = data?['booking'] as Map?;
      if (booking == null) {
        throw AppException('Backend did not return booking');
      }
      final created =
          BookingModel.fromBackend(booking.cast<String, dynamic>());
      String? paymentId;
      final payment = data?['payment'];
      if (payment is Map) {
        final id = payment['_id'] ?? payment['id'];
        if (id != null) paymentId = id.toString();
      }
      // Refresh cache for this customer.
      _refresh(input.customerId);
      return BookingCreateResult(booking: created, paymentId: paymentId);
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'booking_create');
    }
  }

  @override
  Future<BookingModel> updateStatus(
    String bookingId,
    BookingStatus status, {
    String? reason,
  }) async {
    if (status != BookingStatus.cancelled) {
      throw AppException(
        'Use confirmPickupAfterPreRental or finishReturnInspection for status changes',
        code: 'booking_status',
      );
    }
    try {
      final res = await _dio.put(
        ApiEndpoints.cancelBooking(bookingId),
        data: {
          'cancellationReason':
              reason ?? 'Customer requested cancellation',
        },
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final booking = data?['booking'] as Map?;
      final cancelled = booking != null
          ? BookingModel.fromBackend(booking.cast<String, dynamic>())
          : null;
      // Push update through any active stream.
      for (final entry in _subjects.entries) {
        _refresh(entry.key);
      }
      if (cancelled != null) return cancelled;
      final fallback = await getById(bookingId);
      if (fallback == null) throw AppException.notFound('Booking not found');
      return fallback;
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'booking_cancel');
    }
  }

  @override
  Future<BookingModel> confirmPickupAfterPreRental(String bookingId) async {
    try {
      final res =
          await _dio.patch(ApiEndpoints.confirmPickup(bookingId));
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final booking = data?['booking'] as Map?;
      if (booking == null) {
        throw AppException('Backend did not return booking');
      }
      final updated =
          BookingModel.fromBackend(booking.cast<String, dynamic>());
      for (final entry in _subjects.entries) {
        _refresh(entry.key);
      }
      return updated;
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'booking_pickup');
    }
  }

  @override
  Future<FinishReturnResult> finishReturnInspection(
    String bookingId, {
    String settlementMethod = 'card',
  }) async {
    try {
      final res = await _dio.patch(
        ApiEndpoints.finishReturnInspection(bookingId),
        data: {'settlementMethod': settlementMethod},
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final booking = data?['booking'] as Map?;
      if (booking == null) {
        throw AppException('Backend did not return booking');
      }
      final updated =
          BookingModel.fromBackend(booking.cast<String, dynamic>());
      String? paymentId;
      final payment = data?['payment'];
      if (payment is Map) {
        final id = payment['_id'] ?? payment['id'];
        if (id != null) paymentId = id.toString();
      }
      final settlement = data?['settlement'];
      final kindStr = settlement is Map ? settlement['kind']?.toString() : null;
      final settlementKind = _parseSettlementKind(kindStr);
      for (final entry in _subjects.entries) {
        _refresh(entry.key);
      }
      return FinishReturnResult(
        booking: updated,
        paymentId: paymentId,
        settlementKind: settlementKind,
      );
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'booking_finish_return');
    }
  }

  @override
  Stream<List<BookingModel>> watchBookings(String userId) {
    final subject = _subjects.putIfAbsent(
      userId,
      () => _PollingSubject(
        onListen: () => _refresh(userId),
        onPoll: () => _refresh(userId),
        pollEvery: const Duration(seconds: 3),
      ),
    );
    final cached = _cache[userId];
    if (cached != null) {
      Future.microtask(
        () => subject.controller.add(List.unmodifiable(cached)),
      );
    }
    return subject.controller.stream;
  }

  Future<void> _refresh(String userId) async {
    try {
      await getBookings(userId);
    } catch (_) {/* listeners stay subscribed */}
  }

  String _formatTime(DateTime dt) {
    final h = dt.hour % 12 == 0 ? 12 : dt.hour % 12;
    final m = dt.minute.toString().padLeft(2, '0');
    final period = dt.hour >= 12 ? 'PM' : 'AM';
    return '$h:$m $period';
  }
}

class _PollingSubject {
  _PollingSubject({
    required this.onListen,
    required this.onPoll,
    required this.pollEvery,
  }) {
    controller = StreamController<List<BookingModel>>.broadcast(
      onListen: () {
        onListen();
        _timer ??= Timer.periodic(pollEvery, (_) => onPoll());
      },
      onCancel: () {
        if (!controller.hasListener) {
          _timer?.cancel();
          _timer = null;
        }
      },
    );
  }

  final void Function() onListen;
  final void Function() onPoll;
  final Duration pollEvery;
  late final StreamController<List<BookingModel>> controller;
  Timer? _timer;
}
