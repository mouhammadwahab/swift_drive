enum BookingStatus {
  pending,
  confirmed,
  active,
  awaitingReturnInspection,
  completed,
  cancelled,
  rejected,
}

extension BookingStatusX on BookingStatus {
  String get apiValue => switch (this) {
        BookingStatus.awaitingReturnInspection => 'awaiting_return_inspection',
        _ => name,
      };
  String get label => switch (this) {
        BookingStatus.pending => 'Pending',
        BookingStatus.confirmed => 'Confirmed',
        BookingStatus.active => 'Active',
        BookingStatus.awaitingReturnInspection => 'Return inspection due',
        BookingStatus.completed => 'Completed',
        BookingStatus.cancelled => 'Cancelled',
        BookingStatus.rejected => 'Rejected',
      };

  static BookingStatus fromString(String? raw) {
    if (raw == null || raw.isEmpty) return BookingStatus.pending;
    if (raw == 'awaiting_return_inspection') {
      return BookingStatus.awaitingReturnInspection;
    }
    if (raw == 'overdue') return BookingStatus.active;
    return BookingStatus.values.firstWhere(
      (s) => s.apiValue == raw || s.name == raw,
      orElse: () => BookingStatus.pending,
    );
  }
}

enum CarCategory { economy, sedan, suv, luxury, sports, electric, hatchback, convertible }

extension CarCategoryX on CarCategory {
  String get label => switch (this) {
        CarCategory.economy => 'Economy',
        CarCategory.sedan => 'Sedan',
        CarCategory.suv => 'SUV',
        CarCategory.luxury => 'Luxury',
        CarCategory.sports => 'Sports',
        CarCategory.electric => 'Electric',
        CarCategory.hatchback => 'Hatchback',
        CarCategory.convertible => 'Convertible',
      };

  static CarCategory fromString(String? raw) => CarCategory.values.firstWhere(
        (c) => c.name == raw,
        orElse: () => CarCategory.sedan,
      );
}

enum DamageSeverity { none, minor, moderate, severe }

extension DamageSeverityX on DamageSeverity {
  String get label => switch (this) {
        DamageSeverity.none => 'No damage',
        DamageSeverity.minor => 'Minor',
        DamageSeverity.moderate => 'Moderate',
        DamageSeverity.severe => 'Severe',
      };

  static DamageSeverity fromString(String? raw) => DamageSeverity.values.firstWhere(
        (s) => s.name == raw,
        orElse: () => DamageSeverity.minor,
      );
}

enum DamageType { scratch, dent, crack, paint, glass, tire, other }

extension DamageTypeX on DamageType {
  String get label => switch (this) {
        DamageType.scratch => 'Scratch',
        DamageType.dent => 'Dent',
        DamageType.crack => 'Crack',
        DamageType.paint => 'Paint chip',
        DamageType.glass => 'Glass damage',
        DamageType.tire => 'Tire damage',
        DamageType.other => 'Other',
      };

  static DamageType fromString(String? raw) => DamageType.values.firstWhere(
        (s) => s.name == raw,
        orElse: () => DamageType.other,
      );
}

enum InspectionAngle { front, back, left, right }

extension InspectionAngleX on InspectionAngle {
  String get label => switch (this) {
        InspectionAngle.front => 'Front',
        InspectionAngle.back => 'Back',
        InspectionAngle.left => 'Left side',
        InspectionAngle.right => 'Right side',
      };
}
