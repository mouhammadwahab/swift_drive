import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:get/get.dart';

import '../core/config/runtime_config.dart';
import '../core/errors/app_exception.dart';
import '../core/utils/logger.dart';
import '../models/booking_model.dart';
import '../models/enums.dart';
import '../repositories/booking_repository.dart';
import 'auth_controller.dart';

class BookingController extends GetxController {
  static BookingController get to => Get.find();

  final BookingRepository _repo = Get.find<BookingRepository>();
  final AuthController _auth = Get.find<AuthController>();

  final RxList<BookingModel> bookings = <BookingModel>[].obs;
  final RxBool isLoading = false.obs;
  final RxnString lastError = RxnString();

  StreamSubscription<List<BookingModel>>? _sub;

  String? get _userId => _auth.firebaseUser.value?.uid;

  @override
  void onInit() {
    super.onInit();
    _maybeSubscribe();
    // Re-subscribe whenever any of the gating conditions flips.
    ever<User?>(_auth.firebaseUser, (_) => _maybeSubscribe());
    ever(_auth.hasBackendSession, (_) => _maybeSubscribe());
    ever(RuntimeConfig.instance.backendReachable, (_) => _maybeSubscribe());
  }

  @override
  void onClose() {
    _sub?.cancel();
    super.onClose();
  }

  void _resetBookings() {
    // Stream/cache layers often hand back `List.unmodifiable`; never store that
    // reference inside [RxList] or `.clear()` / tab updates will throw.
    bookings.value = <BookingModel>[];
  }

  void _maybeSubscribe() {
    final uid = _userId;
    if (uid == null) {
      _sub?.cancel();
      _sub = null;
      _resetBookings();
      return;
    }
    if (!_auth.hasBackendSession.value) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    if (_sub != null) return; // already subscribed
    _subscribe(uid);
  }

  void _subscribe(String uid) {
    _sub?.cancel();
    _sub = _repo.watchBookings(uid).listen(
      (list) {
        bookings.value = List<BookingModel>.from(list);
      },
      onError: (e, st) {
        AppLogger.w('watchBookings error: $e', 'BOOKING');
      },
    );
  }

  List<BookingModel> get upcoming =>
      bookings.where((b) => b.isUpcoming).toList();
  List<BookingModel> get active =>
      bookings.where((b) => b.isActive).toList();

  /// Folded list used by the redesigned 3-tab "My Bookings" screen
  /// (Upcoming + Active are merged into a single "Upcoming" tab in Figma).
  List<BookingModel> get upcomingAndActive => bookings
      .where((b) =>
          b.isUpcoming ||
          b.isActive ||
          b.status == BookingStatus.awaitingReturnInspection)
      .toList();
  List<BookingModel> get completed =>
      bookings.where((b) => b.isCompleted).toList();
  List<BookingModel> get cancelled =>
      bookings.where((b) => b.isCancelled).toList();

  Future<BookingCreateResult> create(CreateBookingInput input) async {
    isLoading.value = true;
    lastError.value = null;
    try {
      return await _repo.create(input);
    } on AppException catch (e) {
      lastError.value = e.message;
      rethrow;
    } finally {
      isLoading.value = false;
    }
  }

  Future<BookingModel> cancel(String id, {String? reason}) async {
    isLoading.value = true;
    lastError.value = null;
    try {
      final result = await _repo.updateStatus(
        id,
        BookingStatus.cancelled,
        reason: reason,
      );
      // Optimistic local update so UI flips status without waiting for poll.
      final idx = bookings.indexWhere((b) => b.id == id);
      if (idx >= 0) {
        bookings[idx] = result;
        bookings.refresh();
      }
      return result;
    } on AppException catch (e) {
      lastError.value = e.message;
      rethrow;
    } finally {
      isLoading.value = false;
    }
  }

  Future<BookingModel> startRide(String id) =>
      _repo.confirmPickupAfterPreRental(id);

  Future<FinishReturnResult> finishReturnInspection(
    String id, {
    String settlementMethod = 'card',
  }) =>
      _repo.finishReturnInspection(id, settlementMethod: settlementMethod);

  Future<BookingModel?> getLatest() async {
    final uid = _userId;
    if (uid == null) return null;
    return _repo.getLatest(uid);
  }

  /// Force-refresh bookings (used by My Bookings pull-to-refresh).
  @override
  Future<void> refresh() async {
    final uid = _userId;
    if (uid == null) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    isLoading.value = true;
    try {
      final list = await _repo.getBookings(uid);
      bookings.value = List<BookingModel>.from(list);
    } finally {
      isLoading.value = false;
    }
  }
}
