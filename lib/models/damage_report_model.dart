import 'enums.dart';

/// One inspection photo: original Cloudinary URL plus optional AI overlay URL.
class InspectionImageModel {
  final String url;
  final String? annotatedUrl;

  const InspectionImageModel({required this.url, this.annotatedUrl});

  bool get hasAnnotatedOverlay =>
      annotatedUrl != null && annotatedUrl!.isNotEmpty;

  String displayUrl({required bool preferAnnotated}) {
    if (preferAnnotated && hasAnnotatedOverlay) return annotatedUrl!;
    return url;
  }

  factory InspectionImageModel.fromMap(Map<String, dynamic> map) =>
      InspectionImageModel(
        url: map['url'] as String? ?? '',
        annotatedUrl: map['annotatedUrl'] as String?,
      );
}

class DamageItem {
  final DamageType type;
  final DamageSeverity severity;
  final String location;
  final double confidence; // 0-1
  final num? estimatedCost;

  const DamageItem({
    required this.type,
    required this.severity,
    required this.location,
    required this.confidence,
    this.estimatedCost,
  });

  Map<String, dynamic> toMap() => {
        'type': type.name,
        'severity': severity.name,
        'location': location,
        'confidence': confidence,
        if (estimatedCost != null) 'estimatedCost': estimatedCost,
      };

  factory DamageItem.fromMap(Map<String, dynamic> map) => DamageItem(
        type: DamageTypeX.fromString(map['type'] as String?),
        severity: DamageSeverityX.fromString(map['severity'] as String?),
        location: map['location'] as String? ?? '',
        confidence: (map['confidence'] as num?)?.toDouble() ?? 0,
        estimatedCost: map['estimatedCost'] as num?,
      );
}

class DamageReportModel {
  final String id;
  final String? bookingId;
  final String reportType; // pre_rental | post_rental | comparison
  final List<DamageItem> damages;
  final num totalEstimatedCost;
  final String? humanReadableSummary;
  final List<String> humanReadableDamages;
  final List<String> preImageUrls;
  final List<String> postImageUrls;
  /// Parsed from API `preInspectionImages` / `preRentalInspection.images` (annotatedUrl when present).
  final List<InspectionImageModel> preInspectionImages;
  final List<InspectionImageModel> postInspectionImages;
  final DateTime createdAt;

  const DamageReportModel({
    required this.id,
    required this.reportType,
    required this.damages,
    required this.totalEstimatedCost,
    this.humanReadableSummary,
    this.humanReadableDamages = const [],
    this.preImageUrls = const [],
    this.postImageUrls = const [],
    this.preInspectionImages = const [],
    this.postInspectionImages = const [],
    required this.createdAt,
    this.bookingId,
  });

  bool get hasDamage => damages.any((d) => d.severity != DamageSeverity.none);

  Map<String, dynamic> toMap() => {
        'id': id,
        if (bookingId != null) 'bookingId': bookingId,
        'reportType': reportType,
        'damages': damages.map((e) => e.toMap()).toList(),
        'totalEstimatedCost': totalEstimatedCost,
        if (humanReadableSummary != null) 'humanReadableSummary': humanReadableSummary,
        'humanReadableDamages': humanReadableDamages,
        'preImageUrls': preImageUrls,
        'postImageUrls': postImageUrls,
        'preInspectionImages': preInspectionImages.map((e) => {
              'url': e.url,
              if (e.annotatedUrl != null) 'annotatedUrl': e.annotatedUrl,
            }).toList(),
        'postInspectionImages': postInspectionImages.map((e) => {
              'url': e.url,
              if (e.annotatedUrl != null) 'annotatedUrl': e.annotatedUrl,
            }).toList(),
        'createdAt': createdAt.toIso8601String(),
      };

  static List<InspectionImageModel> _parseInspectionImageList(dynamic raw) {
    if (raw is! List) return const [];
    return raw
        .whereType<Map>()
        .map((m) => InspectionImageModel.fromMap(Map<String, dynamic>.from(m)))
        .where((e) => e.url.isNotEmpty)
        .toList();
  }

  /// Adapts the response of `POST /api/damage/detect` (and the report endpoints)
  /// to the app-side [DamageReportModel].
  factory DamageReportModel.fromBackend(Map<String, dynamic> map) {
    final damagesRaw = (map['damages'] as List?) ?? const [];
    final damages = damagesRaw
        .whereType<Map>()
        .map((m) {
          final rawConf = (m['confidence'] as num?)?.toDouble() ??
              (((m['aiDetection'] as Map?)?['confidence']) as num?)?.toDouble();
          final aiPct = (m['aiConfidence'] as num?)?.toDouble();
          final confidence = rawConf != null
              ? (rawConf > 1 ? rawConf / 100 : rawConf)
              : (aiPct != null ? aiPct / 100 : 0.0);
          return DamageItem(
              type: DamageTypeX.fromString(m['type'] as String?),
              severity: DamageSeverityX.fromString(m['severity'] as String?),
              location: (m['location'] is Map)
                  ? ((m['location'] as Map)['part'] as String? ??
                      (m['location'] as Map)['side'] as String? ??
                      '')
                  : (m['location'] as String? ?? ''),
              confidence: confidence,
              estimatedCost: ((m['estimatedCost'] is Map)
                      ? (m['estimatedCost'] as Map)['amount']
                      : m['estimatedCost']) as num?,
            );
        })
        .toList();
    var preInspectionImages = _parseInspectionImageList(map['preInspectionImages']);
    var postInspectionImages = _parseInspectionImageList(map['postInspectionImages']);
    if (preInspectionImages.isEmpty) {
      preInspectionImages = _parseInspectionImageList(
        (map['preRentalInspection'] is Map)
            ? (map['preRentalInspection'] as Map)['images']
            : null,
      );
    }
    if (postInspectionImages.isEmpty) {
      postInspectionImages = _parseInspectionImageList(
        (map['postRentalInspection'] is Map)
            ? (map['postRentalInspection'] as Map)['images']
            : null,
      );
    }
    final flatPreUrls = ((map['preImageUrls'] as List?) ?? const [])
        .whereType<String>()
        .toList();
    final flatPostUrls = ((map['postImageUrls'] as List?) ?? const [])
        .whereType<String>()
        .toList();
    if (preInspectionImages.isEmpty && flatPreUrls.isNotEmpty) {
      preInspectionImages =
          flatPreUrls.map((u) => InspectionImageModel(url: u)).toList();
    }
    if (postInspectionImages.isEmpty && flatPostUrls.isNotEmpty) {
      postInspectionImages =
          flatPostUrls.map((u) => InspectionImageModel(url: u)).toList();
    }
    return DamageReportModel(
      id: (map['_id'] as String?) ??
          (map['id'] as String?) ??
          (map['reportNumber'] as String?) ??
          DateTime.now().millisecondsSinceEpoch.toString(),
      bookingId: ((map['booking'] is Map)
              ? (map['booking'] as Map)['_id']
              : map['booking']) as String?,
      reportType: map['reportType'] as String? ?? 'post_rental',
      damages: damages,
      totalEstimatedCost: damages.fold<num>(
          0, (sum, d) => sum + (d.estimatedCost ?? 0)),
      humanReadableSummary: map['humanReadableSummary'] as String?,
      humanReadableDamages:
          ((map['humanReadableDamages'] as List?) ?? const [])
              .whereType<String>()
              .toList(),
      preImageUrls: preInspectionImages.map((e) => e.url).toList(),
      postImageUrls: postInspectionImages.map((e) => e.url).toList(),
      preInspectionImages: preInspectionImages,
      postInspectionImages: postInspectionImages,
      createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}
