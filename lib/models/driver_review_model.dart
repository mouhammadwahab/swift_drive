/// Customer-authored review of a chauffeur driver after a completed
/// chauffeur booking. Mirrors backend `DriverReview.js`.
class DriverReviewModel {
  final String id;
  final String driverId;
  final String? customerId;
  final String? customerName;
  final String? customerPhotoUrl;
  final int rating;
  final String comment;
  final List<String> tags;
  final DateTime createdAt;

  const DriverReviewModel({
    required this.id,
    required this.driverId,
    required this.rating,
    required this.comment,
    required this.createdAt,
    this.customerId,
    this.customerName,
    this.customerPhotoUrl,
    this.tags = const [],
  });

  factory DriverReviewModel.fromBackend(Map<String, dynamic> map) {
    String idOf(dynamic v) {
      if (v == null) return '';
      if (v is String) return v;
      if (v is Map) return (v['_id'] ?? v['id'] ?? '').toString();
      return v.toString();
    }

    final customer = map['customer'];
    String? customerName;
    String? customerPhoto;
    if (customer is Map) {
      final first = (customer['firstName'] as String?)?.trim() ?? '';
      final last = (customer['lastName'] as String?)?.trim() ?? '';
      customerName = [first, last].where((e) => e.isNotEmpty).join(' ');
      if (customerName.isEmpty) customerName = null;
      final pic = customer['profilePicture'];
      if (pic is String && pic.trim().isNotEmpty) customerPhoto = pic.trim();
    }

    final tagsRaw = map['tags'];
    final tags = tagsRaw is List
        ? tagsRaw.whereType<String>().toList()
        : <String>[];

    return DriverReviewModel(
      id: idOf(map['_id'] ?? map['id']),
      driverId: idOf(map['driver']),
      customerId: idOf(map['customer']).isEmpty ? null : idOf(map['customer']),
      customerName: customerName,
      customerPhotoUrl: customerPhoto,
      rating: (map['rating'] as num?)?.toInt() ?? 0,
      comment: (map['comment'] as String?)?.trim() ?? '',
      tags: tags,
      createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ?? DateTime.now(),
    );
  }
}

/// Provider-level (showroom) review reused by the showroom detail screen.
/// Mirrors `ProviderReview.js`.
class ShowroomReviewModel {
  final String id;
  final String? customerName;
  final String? customerPhotoUrl;
  final int rating;
  final String? title;
  final String comment;
  final DateTime createdAt;

  const ShowroomReviewModel({
    required this.id,
    required this.rating,
    required this.comment,
    required this.createdAt,
    this.customerName,
    this.customerPhotoUrl,
    this.title,
  });

  factory ShowroomReviewModel.fromBackend(Map<String, dynamic> map) {
    String idOf(dynamic v) {
      if (v == null) return '';
      if (v is String) return v;
      if (v is Map) return (v['_id'] ?? v['id'] ?? '').toString();
      return v.toString();
    }

    final customer = map['customer'];
    String? customerName;
    String? customerPhoto;
    if (customer is Map) {
      final first = (customer['firstName'] as String?)?.trim() ?? '';
      final last = (customer['lastName'] as String?)?.trim() ?? '';
      customerName = [first, last].where((e) => e.isNotEmpty).join(' ');
      if (customerName.isEmpty) customerName = null;
      final pic = customer['profilePicture'];
      if (pic is String && pic.trim().isNotEmpty) customerPhoto = pic.trim();
    }

    final ratings = map['ratings'];
    int rating = 0;
    if (ratings is Map) {
      rating = ((ratings['overall'] as num?) ?? 0).toInt();
    } else if (map['rating'] is num) {
      rating = (map['rating'] as num).toInt();
    }

    return ShowroomReviewModel(
      id: idOf(map['_id'] ?? map['id']),
      customerName: customerName,
      customerPhotoUrl: customerPhoto,
      rating: rating,
      title: (map['title'] as String?)?.trim(),
      comment: (map['comment'] as String?)?.trim() ?? '',
      createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ?? DateTime.now(),
    );
  }
}
