enum AlertTier { none, advisory, critical }

enum HazardType { volcano, volcanoVen, earthquake, landslide, custom }

class GeoCoordinate {
  final double lat;
  final double lng;

  const GeoCoordinate(this.lat, this.lng);

  Map<String, dynamic> toJson() => {'lat': lat, 'lng': lng};
}

class HazardZone {
  final String id;
  final String source;
  final HazardType hazardType;
  final String name;
  final int alertLevel;
  final AlertTier alertTier;
  final double lat;
  final double lng;
  final int effectiveRadiusM;
  final List<GeoCoordinate>? customPolygon;
  final double? magnitude;
  final String officialSummary;
  final String rekomendasiId;
  final String rekomendasiEn;
  final DateTime? updatedAt;

  const HazardZone({
    required this.id,
    required this.source,
    required this.hazardType,
    required this.name,
    required this.alertLevel,
    required this.alertTier,
    required this.lat,
    required this.lng,
    required this.effectiveRadiusM,
    this.customPolygon,
    this.magnitude,
    this.officialSummary = '',
    this.rekomendasiId = '',
    this.rekomendasiEn = '',
    this.updatedAt,
  });

  factory HazardZone.fromJson(Map<String, dynamic> json) {
    List<GeoCoordinate>? poly;
    final rawPoly = json['custom_polygon'] as Map<String, dynamic>?;
    if (rawPoly != null && rawPoly['coordinates'] is List) {
      final rings = rawPoly['coordinates'] as List;
      if (rings.isNotEmpty && rings.first is List) {
        poly = (rings.first as List)
            .map((pt) => GeoCoordinate((pt[1] as num).toDouble(), (pt[0] as num).toDouble()))
            .toList();
      }
    }

    return HazardZone(
      id: json['id'] as String,
      source: (json['source'] as String?) ?? 'DEMO_MOCK',
      hazardType: _parseHazardType(json['hazard_type'] as String?),
      name: json['name'] as String,
      alertLevel: (json['alert_level'] as num?)?.toInt() ?? 1,
      alertTier: _parseAlertTier(json['alert_tier'] as String?),
      lat: (json['lat'] as num).toDouble(),
      lng: (json['lng'] as num).toDouble(),
      effectiveRadiusM: (json['effective_radius_m'] as num?)?.toInt() ?? 0,
      customPolygon: poly,
      magnitude: (json['magnitude'] as num?)?.toDouble(),
      officialSummary: (json['official_summary'] as String?) ?? '',
      rekomendasiId: (json['rekomendasi_id'] as String?) ?? '',
      rekomendasiEn: (json['rekomendasi_en'] as String?) ?? '',
      updatedAt: json['updated_at'] != null ? DateTime.tryParse(json['updated_at'] as String) : null,
    );
  }

  static HazardType _parseHazardType(String? raw) {
    switch (raw) {
      case 'VOLCANO_VEN':
        return HazardType.volcanoVen;
      case 'EARTHQUAKE':
        return HazardType.earthquake;
      case 'LANDSLIDE':
        return HazardType.landslide;
      case 'CUSTOM':
        return HazardType.custom;
      default:
        return HazardType.volcano;
    }
  }

  static AlertTier _parseAlertTier(String? raw) {
    switch (raw) {
      case 'CRITICAL':
        return AlertTier.critical;
      case 'ADVISORY':
        return AlertTier.advisory;
      default:
        return AlertTier.none;
    }
  }
}

class SafetyGuideline {
  final String hazardType;
  final String titleId;
  final String titleEn;
  final List<String> dosId;
  final List<String> dontsId;
  final List<String> dosEn;
  final List<String> dontsEn;
  final String sourceLabel;

  const SafetyGuideline({
    required this.hazardType,
    required this.titleId,
    required this.titleEn,
    required this.dosId,
    required this.dontsId,
    required this.dosEn,
    required this.dontsEn,
    required this.sourceLabel,
  });

  factory SafetyGuideline.fromJson(Map<String, dynamic> json) {
    return SafetyGuideline(
      hazardType: (json['hazard_type'] as String?) ?? 'VOLCANO',
      titleId: (json['title_id'] as String?) ?? '',
      titleEn: (json['title_en'] as String?) ?? '',
      dosId: List<String>.from((json['dos_id'] as List?) ?? const []),
      dontsId: List<String>.from((json['donts_id'] as List?) ?? const []),
      dosEn: List<String>.from((json['dos_en'] as List?) ?? const []),
      dontsEn: List<String>.from((json['donts_en'] as List?) ?? const []),
      sourceLabel: (json['source_label'] as String?) ?? 'Badan Geologi (PVMBG)',
    );
  }
}

class SosProfile {
  final String name;
  final String phone;
  final String bloodType;
  final String medicalNote;
  final String emergencyContact;

  const SosProfile({
    this.name = '',
    this.phone = '',
    this.bloodType = '',
    this.medicalNote = '',
    this.emergencyContact = '',
  });

  bool get isNotEmpty =>
      name.isNotEmpty || phone.isNotEmpty || bloodType.isNotEmpty || medicalNote.isNotEmpty;

  Map<String, dynamic> toJson() => {
        'name': name,
        'phone': phone,
        'blood_type': bloodType,
        'medical_note': medicalNote,
        'emergency_contact': emergencyContact,
      };
}

class OutboxItem {
  final String id;
  final String endpoint;
  final Map<String, dynamic> payload;
  final int retryCount;
  final DateTime createdAt;

  const OutboxItem({
    required this.id,
    required this.endpoint,
    required this.payload,
    this.retryCount = 0,
    required this.createdAt,
  });
}
