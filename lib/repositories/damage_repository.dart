import 'dart:io';

import '../models/damage_report_model.dart';
import '../models/enums.dart';

class DamageDetectionInput {
  final String? bookingId;
  final String reportType; // pre_rental | post_rental
  final Map<InspectionAngle, File> images;

  const DamageDetectionInput({
    required this.reportType,
    required this.images,
    this.bookingId,
  });
}

abstract class DamageRepository {
  Future<DamageReportModel> analyze(DamageDetectionInput input);

  /// Persists self-drive pre-rental photos + AI on the booking (customer JWT).
  Future<DamageReportModel> submitCustomerPreInspection(
    String bookingId,
    Map<InspectionAngle, File> images,
  );

  Future<DamageReportModel?> getById(String id);
  Future<List<DamageReportModel>> getForBooking(String bookingId);
}
