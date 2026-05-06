import 'package:dio/dio.dart';

/// Thrown when the backend rejects all inspection uploads (422) with structured
/// [error.type] == `INSPECTION_IMAGES_REJECTED`.
class InspectionImagesRejectedException implements Exception {
  InspectionImagesRejectedException({
    required this.title,
    required this.summary,
    required this.hints,
    required this.items,
  });

  final String title;
  final String summary;
  final List<String> hints;
  final List<RejectedInspectionItem> items;

  static InspectionImagesRejectedException? tryFromDio(DioException e) {
    if (e.response?.statusCode != 422) return null;
    final data = e.response?.data;
    if (data is! Map) return null;
    final map = Map<String, dynamic>.from(data);
    final err = map['error'];
    if (err is! Map) return null;
    final errMap = Map<String, dynamic>.from(err);
    if (errMap['type']?.toString() != 'INSPECTION_IMAGES_REJECTED') {
      return null;
    }
    return InspectionImagesRejectedException.fromResponse(map);
  }

  factory InspectionImagesRejectedException.fromResponse(
    Map<String, dynamic> json,
  ) {
    final err = json['error'];
    final errMap =
        err is Map ? Map<String, dynamic>.from(err) : <String, dynamic>{};
    final title =
        errMap['title']?.toString() ?? 'Photos couldn\'t be used';
    final summary = errMap['message']?.toString() ??
        json['message']?.toString() ??
        'Please retake your photos and try again.';
    final hints = (errMap['hints'] as List?)
            ?.map((e) => e.toString())
            .where((s) => s.isNotEmpty)
            .toList() ??
        const <String>[];
    final raw = json['rejectedImages'] as List? ?? const [];
    final items = <RejectedInspectionItem>[];
    for (final x in raw) {
      if (x is Map) {
        items.add(
          RejectedInspectionItem.fromJson(Map<String, dynamic>.from(x)),
        );
      }
    }
    return InspectionImagesRejectedException(
      title: title,
      summary: summary,
      hints: hints,
      items: items,
    );
  }

  @override
  String toString() => 'InspectionImagesRejectedException: $title';
}

class RejectedInspectionItem {
  RejectedInspectionItem({
    required this.filename,
    required this.code,
    required this.userTitle,
    required this.userMessage,
    this.userHint,
  });

  final String filename;
  final String code;
  final String userTitle;
  final String userMessage;
  final String? userHint;

  factory RejectedInspectionItem.fromJson(Map<String, dynamic> m) {
    final userMsg = m['userMessage']?.toString();
    final fallback = m['message']?.toString() ?? '';
    return RejectedInspectionItem(
      filename: m['filename']?.toString() ?? '',
      code: m['code']?.toString() ?? '',
      userTitle: m['userTitle']?.toString() ?? '',
      userMessage:
          (userMsg != null && userMsg.isNotEmpty) ? userMsg : fallback,
      userHint: m['userHint']?.toString(),
    );
  }
}
