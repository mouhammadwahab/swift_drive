class VehicleReviewModel {
  final String id;
  final String customerName;
  final double rating;
  final String title;
  final String comment;
  final DateTime createdAt;

  const VehicleReviewModel({
    required this.id,
    required this.customerName,
    required this.rating,
    required this.title,
    required this.comment,
    required this.createdAt,
  });

  factory VehicleReviewModel.fromBackend(Map<String, dynamic> map) {
    return VehicleReviewModel(
      id: (map['id'] as String?) ?? (map['_id'] as String?) ?? '',
      customerName: map['customerName'] as String? ?? 'Anonymous',
      rating: ((map['rating'] as num?) ?? 0).toDouble(),
      title: map['title'] as String? ?? '',
      comment: map['comment'] as String? ?? '',
      createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

