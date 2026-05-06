class UserModel {
  /// Firebase UID. Kept as the canonical app-side id so all controllers and
  /// existing screens continue to work without changes.
  final String id;

  /// Mongo `_id` of the corresponding backend user document. Needed to map
  /// chat participants and bookings whose `customer` ref is a Mongo id.
  final String? backendId;

  final String email;
  final String firstName;
  final String lastName;
  final String? phone;
  final String? photoUrl;
  final String? country;
  final DateTime? dateOfBirth;
  /// Street line (maps to `address.street` on backend).
  final String? address;
  final String? city;
  final String? state;
  final String? zipCode;
  final String? driverLicenseNumber;
  final DateTime? driverLicenseExpiry;
  final String? driverLicenseIssuingCountry;
  /// CNIC / national ID (required on backend for self-drive bookings).
  final String? cnic;
  final bool isProfileComplete;
  final List<String> missingProfileFields;

  const UserModel({
    required this.id,
    required this.email,
    required this.firstName,
    required this.lastName,
    this.backendId,
    this.phone,
    this.photoUrl,
    this.country,
    this.dateOfBirth,
    this.address,
    this.city,
    this.state,
    this.zipCode,
    this.driverLicenseNumber,
    this.driverLicenseExpiry,
    this.driverLicenseIssuingCountry,
    this.cnic,
    this.isProfileComplete = false,
    this.missingProfileFields = const [],
  });

  String get fullName => '$firstName $lastName'.trim();
  String get initials {
    final f = firstName.isNotEmpty ? firstName[0] : '';
    final l = lastName.isNotEmpty ? lastName[0] : '';
    final v = '$f$l'.toUpperCase();
    return v.isEmpty ? 'U' : v;
  }

  UserModel copyWith({
    String? id,
    String? backendId,
    String? email,
    String? firstName,
    String? lastName,
    String? phone,
    String? photoUrl,
    String? country,
    DateTime? dateOfBirth,
    String? address,
    String? city,
    String? state,
    String? zipCode,
    String? driverLicenseNumber,
    DateTime? driverLicenseExpiry,
    String? driverLicenseIssuingCountry,
    String? cnic,
    bool? isProfileComplete,
    List<String>? missingProfileFields,
  }) =>
      UserModel(
        id: id ?? this.id,
        backendId: backendId ?? this.backendId,
        email: email ?? this.email,
        firstName: firstName ?? this.firstName,
        lastName: lastName ?? this.lastName,
        phone: phone ?? this.phone,
        photoUrl: photoUrl ?? this.photoUrl,
        country: country ?? this.country,
        dateOfBirth: dateOfBirth ?? this.dateOfBirth,
        address: address ?? this.address,
        city: city ?? this.city,
        state: state ?? this.state,
        zipCode: zipCode ?? this.zipCode,
        driverLicenseNumber: driverLicenseNumber ?? this.driverLicenseNumber,
        driverLicenseExpiry: driverLicenseExpiry ?? this.driverLicenseExpiry,
        driverLicenseIssuingCountry:
            driverLicenseIssuingCountry ?? this.driverLicenseIssuingCountry,
        cnic: cnic ?? this.cnic,
        isProfileComplete: isProfileComplete ?? this.isProfileComplete,
        missingProfileFields: missingProfileFields ?? this.missingProfileFields,
      );

  factory UserModel.fromMap(Map<String, dynamic> map) => UserModel(
        id: map['id'] as String? ?? '',
        backendId: map['backendId'] as String?,
        email: map['email'] as String? ?? '',
        firstName: map['firstName'] as String? ?? '',
        lastName: map['lastName'] as String? ?? '',
        phone: map['phone'] as String?,
        photoUrl: map['photoUrl'] as String?,
        country: map['country'] as String?,
        dateOfBirth: DateTime.tryParse(map['dateOfBirth'] as String? ?? ''),
        address: map['address'] as String?,
        city: map['city'] as String?,
        state: map['state'] as String?,
        zipCode: map['zipCode'] as String?,
        driverLicenseNumber: map['driverLicenseNumber'] as String?,
        driverLicenseExpiry:
            DateTime.tryParse(map['driverLicenseExpiry'] as String? ?? ''),
        driverLicenseIssuingCountry:
            map['driverLicenseIssuingCountry'] as String?,
        cnic: map['cnic'] as String?,
        isProfileComplete: map['isProfileComplete'] as bool? ?? false,
        missingProfileFields: (map['missingProfileFields'] as List?)
                ?.map((e) => e.toString())
                .toList() ??
            const [],
      );

  Map<String, dynamic> toMap() => {
        'id': id,
        if (backendId != null) 'backendId': backendId,
        'email': email,
        'firstName': firstName,
        'lastName': lastName,
        if (phone != null) 'phone': phone,
        if (photoUrl != null) 'photoUrl': photoUrl,
        if (country != null) 'country': country,
        if (dateOfBirth != null) 'dateOfBirth': dateOfBirth!.toIso8601String(),
        if (address != null) 'address': address,
        if (city != null) 'city': city,
        if (state != null) 'state': state,
        if (zipCode != null) 'zipCode': zipCode,
        if (driverLicenseNumber != null) 'driverLicenseNumber': driverLicenseNumber,
        if (driverLicenseExpiry != null)
          'driverLicenseExpiry': driverLicenseExpiry!.toIso8601String(),
        if (driverLicenseIssuingCountry != null)
          'driverLicenseIssuingCountry': driverLicenseIssuingCountry,
        if (cnic != null) 'cnic': cnic,
        'isProfileComplete': isProfileComplete,
        'missingProfileFields': missingProfileFields,
      };

  static List<String> _parseMissing(dynamic raw) {
    if (raw is! List) return const [];
    return raw.map((e) => e.toString()).toList();
  }

  /// Parses the user shape returned by the Node backend (`User.js`). Keeps
  /// the firebase uid as [id] (canonical key the rest of the app uses) and
  /// stores the Mongo `_id` in [backendId] for chat / participant matching.
  factory UserModel.fromBackend(Map<String, dynamic> map) {
    final addr = (map['address'] as Map?)?.cast<String, dynamic>();
    final dl = (map['driverLicense'] as Map?)?.cast<String, dynamic>();
    final mongoId = map['_id']?.toString();
    final firebaseUid = map['firebaseUid'] as String?;
    final missing = _parseMissing(map['missingProfileFields']);
    return UserModel(
      id: (firebaseUid != null && firebaseUid.isNotEmpty)
          ? firebaseUid
          : (mongoId ?? ''),
      backendId: mongoId,
      email: map['email'] as String? ?? '',
      firstName: map['firstName'] as String? ?? '',
      lastName: map['lastName'] as String? ?? '',
      phone: map['phone'] as String?,
      photoUrl: map['profilePicture'] as String?,
      country: addr?['country'] as String?,
      dateOfBirth: map['dateOfBirth'] != null
          ? DateTime.tryParse(map['dateOfBirth'].toString())
          : null,
      address: addr?['street'] as String?,
      city: addr?['city'] as String?,
      state: addr?['state'] as String?,
      zipCode: addr?['zipCode'] as String?,
      driverLicenseNumber: dl?['number'] as String?,
      driverLicenseExpiry: dl?['expiryDate'] != null
          ? DateTime.tryParse(dl!['expiryDate'].toString())
          : null,
      driverLicenseIssuingCountry: dl?['issuingCountry'] as String?,
      cnic: map['cnic'] as String?,
      isProfileComplete: map['isProfileComplete'] as bool? ?? false,
      missingProfileFields: missing,
    );
  }
}
