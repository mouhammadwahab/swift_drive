import '../core/utils/json_numbers.dart';
import 'enums.dart';

class CarImage {
  final String url;
  final bool isPrimary;
  const CarImage({required this.url, this.isPrimary = false});

  factory CarImage.fromMap(Map<String, dynamic> map) => CarImage(
        url: map['url'] as String? ?? '',
        isPrimary: map['isPrimary'] as bool? ?? false,
      );

  Map<String, dynamic> toMap() => {'url': url, 'isPrimary': isPrimary};
}

class CarSpecifications {
  final int seats;
  final int doors;
  final String transmission; // automatic / manual
  final String fuelType; // petrol / diesel / electric / hybrid
  final num? engineCc;
  final num? mileageKmpl;
  final num? topSpeed;

  const CarSpecifications({
    required this.seats,
    required this.doors,
    required this.transmission,
    required this.fuelType,
    this.engineCc,
    this.mileageKmpl,
    this.topSpeed,
  });

  factory CarSpecifications.fromMap(Map<String, dynamic> map) => CarSpecifications(
        seats: parseIntLoose(map['seats'], 4),
        doors: parseIntLoose(map['doors'], 4),
        transmission: map['transmission'] as String? ?? 'automatic',
        fuelType: map['fuelType'] as String? ?? 'petrol',
        engineCc: parseNumLoose(map['engineCc']),
        mileageKmpl: parseNumLoose(map['mileageKmpl']),
        topSpeed: parseNumLoose(map['topSpeed']),
      );

  Map<String, dynamic> toMap() => {
        'seats': seats,
        'doors': doors,
        'transmission': transmission,
        'fuelType': fuelType,
        if (engineCc != null) 'engineCc': engineCc,
        if (mileageKmpl != null) 'mileageKmpl': mileageKmpl,
        if (topSpeed != null) 'topSpeed': topSpeed,
      };
}

class CarPricing {
  final num daily;
  final num weekly;
  final num monthly;
  final num deposit;
  final String currency;

  const CarPricing({
    required this.daily,
    required this.weekly,
    required this.monthly,
    required this.deposit,
    this.currency = 'PKR',
  });

  factory CarPricing.fromMap(Map<String, dynamic> map) => CarPricing(
        daily: parseNumLoose(map['daily']) ?? 0,
        weekly: parseNumLoose(map['weekly']) ?? 0,
        monthly: parseNumLoose(map['monthly']) ?? 0,
        deposit: parseNumLoose(map['deposit']) ?? 0,
        currency: map['currency'] as String? ?? 'PKR',
      );

  Map<String, dynamic> toMap() => {
        'daily': daily,
        'weekly': weekly,
        'monthly': monthly,
        'deposit': deposit,
        'currency': currency,
      };
}

class CarLocation {
  final String city;
  final String address;

  const CarLocation({required this.city, required this.address});

  factory CarLocation.fromMap(Map<String, dynamic> map) => CarLocation(
        city: map['city'] as String? ?? '',
        address: map['address'] as String? ?? '',
      );

  Map<String, dynamic> toMap() => {'city': city, 'address': address};
}

class CarRating {
  final double average;
  final int count;
  const CarRating({required this.average, required this.count});

  factory CarRating.fromMap(Map<String, dynamic> map) => CarRating(
        average: parseDoubleLoose(map['average']),
        count: parseIntLoose(map['count'], 0),
      );

  Map<String, dynamic> toMap() => {'average': average, 'count': count};
}

/// Car (mirrors backend `Vehicle.js` for forward-compatibility).
class CarModel {
  final String id;
  final String make;
  final String model;
  final int year;
  final CarCategory category;
  final String color;
  final String? registrationNumber;
  final CarSpecifications specifications;
  final List<String> features;
  final List<CarImage> images;
  final CarPricing pricing;
  final CarLocation location;
  final CarRating rating;
  final bool isAvailable;
  final String? description;
  final String? ownerName;
  final bool acceptsDriver;

  /// Service-provider id (Mongo `_id` from `owner._id`). Used to group
  /// vehicles into synthetic showrooms client-side.
  final String? ownerId;

  /// Service-provider business / company name (falls back to `ownerName`).
  final String? ownerCompany;

  /// Service-provider city (falls back to vehicle location city).
  final String? ownerCity;

  /// Dealer primary phone when `owner.phone` is populated on the vehicle API.
  final String? ownerPhone;

  const CarModel({
    required this.id,
    required this.make,
    required this.model,
    required this.year,
    required this.category,
    required this.color,
    required this.specifications,
    required this.features,
    required this.images,
    required this.pricing,
    required this.location,
    required this.rating,
    this.isAvailable = true,
    this.registrationNumber,
    this.description,
    this.ownerName,
    this.acceptsDriver = true,
    this.ownerId,
    this.ownerCompany,
    this.ownerCity,
    this.ownerPhone,
  });

  String get displayName => '$make $model';
  String get primaryImage =>
      images.firstWhere((i) => i.isPrimary, orElse: () => images.isNotEmpty ? images.first : const CarImage(url: '')).url;

  /// Provider label aligned with [ShowroomRepository.fromCars].
  String get providerDisplayName {
    if (ownerCompany?.isNotEmpty ?? false) return ownerCompany!;
    if (ownerName?.isNotEmpty ?? false) return ownerName!;
    return 'Independent owner';
  }

  /// City for showroom/meta lines: owner city when set, otherwise vehicle location.
  String get providerCity {
    if (ownerCity?.isNotEmpty ?? false) return ownerCity!;
    return location.city;
  }

  factory CarModel.fromMap(Map<String, dynamic> map) => CarModel(
        id: parseIdLoose(map['id'] ?? map['_id']) ?? '',
        make: map['make'] as String? ?? '',
        model: map['model'] as String? ?? '',
        year: parseIntLoose(map['year'], DateTime.now().year),
        category: CarCategoryX.fromString(map['category'] as String?),
        color: map['color'] as String? ?? '',
        registrationNumber: map['registrationNumber'] as String?,
        specifications: CarSpecifications.fromMap(
          (map['specifications'] as Map?)?.cast<String, dynamic>() ?? {},
        ),
        features: ((map['features'] as List?) ?? const [])
            .map((e) => e is String ? e : e?.toString() ?? '')
            .where((s) => s.isNotEmpty)
            .toList(),
        images: ((map['images'] as List?) ?? const [])
            .map((e) => CarImage.fromMap((e as Map).cast<String, dynamic>()))
            .toList(),
        pricing: CarPricing.fromMap(
          (map['pricing'] as Map?)?.cast<String, dynamic>() ?? {},
        ),
        location: CarLocation.fromMap(
          (map['location'] as Map?)?.cast<String, dynamic>() ?? {},
        ),
        rating: CarRating.fromMap(
          (map['rating'] as Map?)?.cast<String, dynamic>() ?? {},
        ),
        isAvailable: map['isAvailable'] as bool? ?? true,
        description: map['description'] as String?,
        ownerName: map['ownerName'] as String?,
        acceptsDriver: map['acceptsDriver'] as bool? ?? true,
      );

  Map<String, dynamic> toMap() => {
        'id': id,
        'make': make,
        'model': model,
        'year': year,
        'category': category.name,
        'color': color,
        if (registrationNumber != null) 'registrationNumber': registrationNumber,
        'specifications': specifications.toMap(),
        'features': features,
        'images': images.map((e) => e.toMap()).toList(),
        'pricing': pricing.toMap(),
        'location': location.toMap(),
        'rating': rating.toMap(),
        'isAvailable': isAvailable,
        if (description != null) 'description': description,
        if (ownerName != null) 'ownerName': ownerName,
        'acceptsDriver': acceptsDriver,
      };

  /// Adapts the backend `Vehicle.js` shape to the app's [CarModel].
  /// Notable shape differences: `pricing.perDay/perWeek/perMonth` (backend) vs
  /// `pricing.daily/weekly/monthly` (app), `rating.average/totalReviews`,
  /// `specifications.seatingCapacity` -> `seats`, `mileage` -> `mileageKmpl`.
  factory CarModel.fromBackend(Map<String, dynamic> map) {
    final pricing = (map['pricing'] as Map?)?.cast<String, dynamic>() ?? const {};
    final specs = (map['specifications'] as Map?)?.cast<String, dynamic>() ?? const {};
    final loc = (map['location'] as Map?)?.cast<String, dynamic>() ?? const {};
    final rating = (map['rating'] as Map?)?.cast<String, dynamic>() ?? const {};
    final imgs = (map['images'] as List?) ?? const [];
    final owner = map['owner'];
    String? ownerName;
    String? ownerId;
    String? ownerCompany;
    String? ownerCity;
    String? ownerPhone;
    if (owner is Map) {
      ownerCompany = owner['companyName'] as String?;
      final on = owner['ownerName'];
      String? nameFromOwner;
      if (on is Map) {
        final fn = on['firstName'] as String? ?? '';
        final ln = on['lastName'] as String? ?? '';
        nameFromOwner = '$fn $ln'.trim();
      } else if (on is String) {
        nameFromOwner = on;
      }
      ownerName = ownerCompany ??
          nameFromOwner ??
          owner['name'] as String? ??
          owner['fullName'] as String?;
      ownerId = parseIdLoose(owner['_id'] ?? owner['id']);
      Map<String, dynamic>? ownerAddr =
          (owner['address'] as Map?)?.cast<String, dynamic>();
      ownerAddr ??= (owner['businessAddress'] as Map?)?.cast<String, dynamic>();
      if (ownerAddr != null) {
        ownerCity = ownerAddr['city'] as String?;
      }
      final ph = owner['phone'];
      if (ph is Map) {
        ownerPhone = ph['primary'] as String?;
      } else if (ph is String) {
        ownerPhone = ph;
      }
    }
    return CarModel(
      id: parseIdLoose(map['_id'] ?? map['id']) ?? '',
      make: map['make'] as String? ?? '',
      model: map['model'] as String? ?? '',
      year: parseIntLoose(map['year'], DateTime.now().year),
      category: CarCategoryX.fromString(map['category'] as String?),
      color: map['color'] as String? ?? '',
      registrationNumber: map['registrationNumber'] as String?,
      specifications: CarSpecifications(
        seats: parseIntLoose(
          specs['seatingCapacity'] ?? specs['seats'],
          4,
        ),
        doors: parseIntLoose(specs['doors'], 4),
        transmission: specs['transmission'] as String? ?? 'automatic',
        fuelType: specs['fuelType'] as String? ?? 'petrol',
        engineCc:
            parseNumLoose(specs['engineCapacity']) ?? parseNumLoose(specs['engineCc']),
        mileageKmpl:
            parseNumLoose(specs['mileage']) ?? parseNumLoose(specs['mileageKmpl']),
        topSpeed: parseNumLoose(specs['topSpeed']),
      ),
      features: ((map['features'] as List?) ?? const [])
          .map((e) => e is String ? e : e?.toString() ?? '')
          .where((s) => s.isNotEmpty)
          .toList(),
      images: imgs
          .whereType<Map>()
          .map((m) => CarImage(
                url: m['url'] as String? ?? '',
                isPrimary: m['isPrimary'] as bool? ?? false,
              ))
          .toList(),
      pricing: CarPricing(
        daily: parseNumLoose(pricing['perDay']) ??
            parseNumLoose(pricing['daily']) ??
            0,
        weekly: parseNumLoose(pricing['perWeek']) ??
            parseNumLoose(pricing['weekly']) ??
            0,
        monthly: parseNumLoose(pricing['perMonth']) ??
            parseNumLoose(pricing['monthly']) ??
            0,
        deposit: parseNumLoose(pricing['securityDeposit']) ??
            parseNumLoose(pricing['deposit']) ??
            0,
        currency: pricing['currency'] as String? ?? 'PKR',
      ),
      location: CarLocation(
        city: loc['city'] as String? ?? '',
        address: loc['address'] as String? ?? '',
      ),
      rating: CarRating(
        average: parseDoubleLoose(rating['average']),
        count: parseIntLoose(
          rating['count'] ?? rating['totalReviews'],
          0,
        ),
      ),
      isAvailable: () {
        final av = map['availability'];
        if (av is Map) {
          final st = av['status'] as String?;
          if (st == null) return map['isAvailable'] as bool? ?? true;
          return st == 'available';
        }
        return map['isAvailable'] as bool? ?? true;
      }(),
      description: map['description'] as String?,
      ownerName: ownerName,
      acceptsDriver: map['acceptsDriver'] as bool? ?? true,
      ownerId: ownerId,
      ownerCompany: ownerCompany,
      ownerCity: ownerCity,
      ownerPhone: ownerPhone,
    );
  }
}
