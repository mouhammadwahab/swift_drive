import 'dart:io';

import 'package:dio/dio.dart';

import '../../../core/errors/inspection_rejected_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/logger.dart';
import '../../../models/damage_report_model.dart';
import '../../../models/enums.dart';
import '../../damage_repository.dart';

/// Build image rows for [DamageReportModel.fromBackend] from comparison API root.
List<Map<String, dynamic>> _comparisonInspectionImageRows(
  Object? direct,
  Object? rental,
) {
  if (direct is List && direct.isNotEmpty) {
    return direct
        .whereType<Map>()
        .map((m) => Map<String, dynamic>.from(m))
        .where((m) => (m['url'] as String?)?.isNotEmpty == true)
        .toList();
  }
  if (rental is Map) {
    final imgs = rental['images'];
    if (imgs is List && imgs.isNotEmpty) {
      return imgs
          .whereType<Map>()
          .map((m) => Map<String, dynamic>.from(m))
          .where((m) => (m['url'] as String?)?.isNotEmpty == true)
          .toList();
    }
  }
  return const [];
}

class RemoteDamageRepository implements DamageRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<DamageReportModel> submitCustomerPreInspection(
    String bookingId,
    Map<InspectionAngle, File> images,
  ) async {
    if (images.isEmpty) {
      throw StateError('submitCustomerPreInspection: no images');
    }
    final entries = <MapEntry<String, MultipartFile>>[];
    for (final angle in InspectionAngle.values) {
      final file = images[angle];
      if (file == null) continue;
      entries.add(
        MapEntry(
          'images',
          await MultipartFile.fromFile(
            file.path,
            filename: '${angle.name}.jpg',
          ),
        ),
      );
    }
    if (entries.isEmpty) {
      throw StateError('submitCustomerPreInspection: no valid files');
    }
    final form = FormData();
    for (final e in entries) {
      form.files.add(e);
    }
    Response<Map<String, dynamic>> res;
    try {
      res = await _dio.post<Map<String, dynamic>>(
        ApiEndpoints.bookingPreInspection(bookingId),
        data: form,
        options: Options(
          // This endpoint uploads 4 photos and runs AI + persistence server-side.
          // Keep global client timeouts short, but allow this heavy call longer.
          sendTimeout: const Duration(minutes: 2),
          receiveTimeout: const Duration(minutes: 2),
        ),
      );
    } on DioException catch (e) {
      final isTimeout = e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.sendTimeout ||
          e.type == DioExceptionType.receiveTimeout;
      if (isTimeout) {
        throw Exception(
          'Upload is taking longer than expected. Please retry on stable network.',
        );
      }
      final inspectionRejected = InspectionImagesRejectedException.tryFromDio(e);
      if (inspectionRejected != null) {
        throw inspectionRejected;
      }
      rethrow;
    }
    final data = res.data?['data'] as Map<String, dynamic>?;
    if (data == null) {
      throw StateError('Invalid pre-inspection response');
    }
    final rawDamages = (data['damages'] as List?) ?? const [];
    final damageItems = rawDamages
        .whereType<Map>()
        .map((m) => _mapDetection(m.cast<String, dynamic>(), InspectionAngle.front))
        .toList();
    return DamageReportModel(
      id: bookingId,
      bookingId: bookingId,
      reportType: 'pre_rental',
      damages: damageItems,
      totalEstimatedCost:
          damageItems.fold<num>(0, (s, d) => s + (d.estimatedCost ?? 0)),
      humanReadableSummary: 'Pre-rental inspection saved successfully.',
      preInspectionImages: const [],
      postInspectionImages: const [],
      createdAt: DateTime.now(),
    );
  }

  @override
  Future<DamageReportModel> analyze(DamageDetectionInput input) async {
    if (input.images.isEmpty) {
      return DamageReportModel(
        id: DateTime.now().millisecondsSinceEpoch.toString(),
        bookingId: input.bookingId,
        reportType: input.reportType,
        damages: const [],
        totalEstimatedCost: 0,
        humanReadableDamages: const [],
        preInspectionImages: const [],
        postInspectionImages: const [],
        createdAt: DateTime.now(),
      );
    }

    final futures = input.images.entries
        .map((e) => _detectOne(e.key, e.value))
        .toList();
    final perAngle = await Future.wait(futures);

    final aggregated = <DamageItem>[];
    for (final list in perAngle) {
      for (final item in list) {
        final existingIndex = aggregated.indexWhere(
          (d) => d.type == item.type && d.location == item.location,
        );
        if (existingIndex == -1) {
          aggregated.add(item);
        } else {
          final existing = aggregated[existingIndex];
          aggregated[existingIndex] = DamageItem(
            type: existing.type,
            severity: _maxSeverity(existing.severity, item.severity),
            location: existing.location,
            confidence: existing.confidence > item.confidence
                ? existing.confidence
                : item.confidence,
            estimatedCost:
                (existing.estimatedCost ?? 0) + (item.estimatedCost ?? 0),
          );
        }
      }
    }

    return DamageReportModel(
      id: DateTime.now().millisecondsSinceEpoch.toString(),
      bookingId: input.bookingId,
      reportType: input.reportType,
      damages: aggregated,
      totalEstimatedCost:
          aggregated.fold<num>(0, (sum, d) => sum + (d.estimatedCost ?? 0)),
      humanReadableDamages: aggregated
          .map((d) => '${d.severity.label} ${d.type.label} on ${d.location}')
          .toList(),
      preInspectionImages: const [],
      postInspectionImages: const [],
      createdAt: DateTime.now(),
    );
  }

  Future<List<DamageItem>> _detectOne(InspectionAngle angle, File file) async {
    try {
      final form = FormData.fromMap({
        'image': await MultipartFile.fromFile(
          file.path,
          filename: '${angle.name}.jpg',
        ),
      });
      final res = await _dio.post(ApiEndpoints.damageDetect, data: form);
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      // Backend can return either `detections` (raw) or `damages` (normalized).
      final raw = (data?['detections'] as List?) ??
          (data?['damages'] as List?) ??
          const [];
      return raw
          .whereType<Map>()
          .map((m) => _mapDetection(m.cast<String, dynamic>(), angle))
          .toList();
    } on DioException catch (e) {
      AppLogger.w(
        'damage detect (${angle.name}) failed: '
        '${e.response?.statusCode} ${e.message}',
        'DAMAGE_REPO',
      );
      return const [];
    } catch (e) {
      AppLogger.w('damage detect (${angle.name}) error: $e', 'DAMAGE_REPO');
      return const [];
    }
  }

  /// Maps either the AI service raw shape (class, confidence, bbox) or the
  /// normalized `DamageReport.js` shape (type, severity, location, ...).
  DamageItem _mapDetection(Map<String, dynamic> m, InspectionAngle angle) {
    final type = DamageTypeX.fromString(
      (m['type'] as String?) ?? _classToType(m['class'] as String?),
    );
    final severity = DamageSeverityX.fromString(
      (m['severity'] as String?) ?? 'minor',
    );
    String location;
    final loc = m['location'];
    if (loc is Map) {
      location = (loc['part'] ?? loc['side'] ?? angle.label) as String;
    } else if (loc is String && loc.isNotEmpty) {
      location = loc;
    } else {
      location = angle.label;
    }
    final cost = m['estimatedCost'];
    num? estCost;
    if (cost is num) {
      estCost = cost;
    } else if (cost is Map) {
      final min = cost['min'] as num?;
      final max = cost['max'] as num?;
      if (min != null && max != null) {
        estCost = (min + max) / 2;
      } else {
        estCost = cost['amount'] as num?;
      }
    }
    return DamageItem(
      type: type,
      severity: severity,
      location: location,
      confidence: (m['confidence'] as num?)?.toDouble() ?? 0,
      estimatedCost: estCost,
    );
  }

  String? _classToType(String? cls) {
    if (cls == null) return null;
    final lower = cls.toLowerCase();
    if (lower.contains('scratch')) return 'scratch';
    if (lower.contains('dent')) return 'dent';
    if (lower.contains('crack')) return 'crack';
    if (lower.contains('paint')) return 'paint';
    if (lower.contains('glass') || lower.contains('window')) return 'glass';
    if (lower.contains('tire') || lower.contains('tyre') || lower.contains('wheel')) {
      return 'tire';
    }
    return 'other';
  }

  DamageSeverity _maxSeverity(DamageSeverity a, DamageSeverity b) {
    return a.index >= b.index ? a : b;
  }

  @override
  Future<DamageReportModel?> getById(String id) => _fetchReport(id);

  @override
  Future<List<DamageReportModel>> getForBooking(String bookingId) async {
    final report = await _fetchReport(bookingId);
    return report == null ? const [] : [report];
  }

  Future<DamageReportModel?> _fetchReport(String bookingId) async {
    try {
      final res = await _dio.get(ApiEndpoints.damageComparison(bookingId));
      return _parseComparisonReport(res, bookingId);
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      AppLogger.w('damage report fetch failed: ${e.message}', 'DAMAGE_REPO');
      return null;
    }
  }

  DamageReportModel? _parseComparisonReport(Response res, String bookingId) {
    final root = (res.data is Map) ? res.data['data'] as Map? : null;
    if (root == null) return null;
    final r = Map<String, dynamic>.from(root);
    var preImgRows = _comparisonInspectionImageRows(
      r['preInspectionImages'],
      r['preRentalInspection'],
    );
    var postImgRows = _comparisonInspectionImageRows(
      r['postInspectionImages'],
      r['postRentalInspection'],
    );
    if (preImgRows.isEmpty && r['preImageUrls'] is List) {
      preImgRows = (r['preImageUrls'] as List)
          .whereType<String>()
          .map((u) => <String, dynamic>{'url': u})
          .toList();
    }
    if (postImgRows.isEmpty && r['postImageUrls'] is List) {
      postImgRows = (r['postImageUrls'] as List)
          .whereType<String>()
          .map((u) => <String, dynamic>{'url': u})
          .toList();
    }

    final dd = r['damageDetection'];
    if (dd is Map) {
      final list = (dd['damages'] as List?) ?? const [];
      if (list.isNotEmpty) {
        return DamageReportModel.fromBackend({
          '_id': bookingId,
          'booking': bookingId,
          'reportType': 'comparison',
          'damages': list,
          'humanReadableSummary': r['humanReadableSummary'],
          'humanReadableDamages': r['humanReadableDamages'] ?? const [],
          'preInspectionImages': preImgRows,
          'postInspectionImages': postImgRows,
          'preImageUrls': r['preImageUrls'] ?? const [],
          'postImageUrls': r['postImageUrls'] ?? const [],
          'createdAt': DateTime.now().toIso8601String(),
        });
      }
    }

    final comp = r['comparison'] ?? (dd is Map ? dd['comparison'] : null);
    if (comp is Map) {
      final newDamages = (comp['newDamages'] as List?) ?? const [];
      final existing = (comp['existingDamages'] as List?) ??
          (comp['matchedDamages'] as List?) ??
          const [];
      final flattened = <Map<String, dynamic>>[];
      for (final item in newDamages.whereType<Map>()) {
        flattened.add(item.cast<String, dynamic>());
      }
      for (final item in existing.whereType<Map>()) {
        final cur = item['current'];
        if (cur is Map) {
          flattened.add(cur.cast<String, dynamic>());
        } else {
          flattened.add(item.cast<String, dynamic>());
        }
      }
      if (flattened.isEmpty) {
        final summary = comp['summary'] as Map?;
        if (summary != null) {
          return DamageReportModel.fromBackend({
            '_id': bookingId,
            'booking': bookingId,
            'reportType': 'comparison',
            'damages': const [],
            'humanReadableSummary': r['humanReadableSummary'],
            'humanReadableDamages':
                ((r['humanReadableDamages'] as List?) ?? const [])
                    .whereType<String>()
                    .toList(),
            'preInspectionImages': preImgRows,
            'postInspectionImages': postImgRows,
            'preImageUrls': r['preImageUrls'] ?? const [],
            'postImageUrls': r['postImageUrls'] ?? const [],
            'createdAt': DateTime.now().toIso8601String(),
          });
        }
        return null;
      }
      return DamageReportModel.fromBackend({
        '_id': bookingId,
        'booking': bookingId,
        'reportType': 'comparison',
        'damages': flattened,
        'humanReadableSummary': r['humanReadableSummary'],
        'humanReadableDamages': r['humanReadableDamages'] ?? const [],
        'preInspectionImages': preImgRows,
        'postInspectionImages': postImgRows,
        'preImageUrls': r['preImageUrls'] ?? const [],
        'postImageUrls': r['postImageUrls'] ?? const [],
        'createdAt': DateTime.now().toIso8601String(),
      });
    }

    final inspection = (r['postRentalInspection'] as Map?) ??
        (r['preRentalInspection'] as Map?) ??
        (r['inspection'] as Map?);
    if (inspection == null) return null;
    final map = inspection.cast<String, dynamic>();
    if (!map.containsKey('damages') && !map.containsKey('reportType')) {
      return null;
    }
    return DamageReportModel.fromBackend(map);
  }
}
