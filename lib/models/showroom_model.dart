class ShowroomModel {
  final String id;
  final String name;
  final String city;
  final String address;
  final String coverImage;
  final double rating;
  final int reviewsCount;
  final List<String> carIds;

  const ShowroomModel({
    required this.id,
    required this.name,
    required this.city,
    required this.address,
    required this.coverImage,
    required this.rating,
    required this.reviewsCount,
    this.carIds = const [],
  });
}
