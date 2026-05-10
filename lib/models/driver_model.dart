/// Mirrors the backend `Driver.js` model. Owned by a service provider
/// (showroom). Drivers don't log in — they are managed records the
/// customer picks from when booking with-driver rentals.
class DriverModel {
  final String id;
  final String? ownerId;
  final String firstName;
  final String? lastName;
  final String phone;
  final String? email;
  final String? photoUrl;
  final String? bio;
  final num? dailyRate;
  final int? experienceYears;
  final List<String> languages;
  final String? licenseNumber;
  final DateTime? licenseExpiry;
  final String status;
  final double ratingAverage;
  final int ratingCount;

  /// Set by the public list endpoint when filtered by date range; `null` when
  /// the endpoint was called without a range (so the picker doesn't grey out
  /// drivers without good reason).
  final bool? available;

  const DriverModel({
    required this.id,
    required this.firstName,
    required this.phone,
    required this.status,
    this.ownerId,
    this.lastName,
    this.email,
    this.photoUrl,
    this.bio,
    this.dailyRate,
    this.experienceYears,
    this.languages = const [],
    this.licenseNumber,
    this.licenseExpiry,
    this.ratingAverage = 0,
    this.ratingCount = 0,
    this.available,
  });

  String get displayName {
    final last = lastName?.trim() ?? '';
    return last.isEmpty ? firstName.trim() : '${firstName.trim()} $last'.trim();
  }

  bool get isActive => status == 'active';

  factory DriverModel.fromBackend(Map<String, dynamic> map) {
    String idOf(dynamic v) {
      if (v == null) return '';
      if (v is String) return v;
      if (v is Map) return (v['_id'] ?? v['id'] ?? '').toString();
      return v.toString();
    }

    final photo = map['photo'];
    String? photoUrl;
    if (photo is Map && photo['url'] is String && (photo['url'] as String).isNotEmpty) {
      photoUrl = photo['url'] as String;
    }

    final rating = map['rating'];
    double avg = 0;
    int count = 0;
    if (rating is Map) {
      avg = (rating['average'] as num?)?.toDouble() ?? 0;
      count = (rating['count'] as num?)?.toInt() ?? 0;
    }

    final languagesRaw = map['languages'];
    final languages = languagesRaw is List
        ? languagesRaw
            .where((e) => e is String && (e).trim().isNotEmpty)
            .map((e) => (e as String).trim())
            .toList()
        : <String>[];

    DateTime? licenseExpiry;
    final lex = map['licenseExpiry'];
    if (lex is String && lex.isNotEmpty) {
      licenseExpiry = DateTime.tryParse(lex);
    }

    final available = map['available'];

    return DriverModel(
      id: idOf(map['_id'] ?? map['id']),
      ownerId: idOf(map['owner']).isEmpty ? null : idOf(map['owner']),
      firstName: (map['firstName'] as String?)?.trim() ?? '',
      lastName: (map['lastName'] as String?)?.trim(),
      phone: (map['phone'] as String?)?.trim() ?? '',
      email: (map['email'] as String?)?.trim(),
      photoUrl: photoUrl,
      bio: (map['bio'] as String?)?.trim(),
      dailyRate: map['dailyRate'] is num ? map['dailyRate'] as num : null,
      experienceYears: map['experienceYears'] is num
          ? (map['experienceYears'] as num).toInt()
          : null,
      languages: languages,
      licenseNumber: (map['licenseNumber'] as String?)?.trim(),
      licenseExpiry: licenseExpiry,
      status: (map['status'] as String?) ?? 'active',
      ratingAverage: avg,
      ratingCount: count,
      available: available is bool ? available : null,
    );
  }
}
