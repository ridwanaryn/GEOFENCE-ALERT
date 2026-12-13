import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';
import '../models/hazard_models.dart';

/// Local SQLite (drift) + SharedPreferences storage facade.
/// Keeps anonymous device_id, offline hazard snapshot, bundled Badan Geologi SOPs,
/// breach cooldown state, and the offline outbox_queue.
class LocalStorageService {
  static const _deviceIdKey = 'geofence_device_id';
  static const _onboardedKey = 'geofence_onboarded';
  static const _localeKey = 'geofence_locale';
  static const _themeModeKey = 'geofence_theme_mode';
  static const _sosProfileKey = 'geofence_sos_profile';
  static const _zonesKey = 'local_hazard_zones_json';
  static const _outboxKey = 'local_outbox_queue_json';
  static const _activeSosKey = 'local_active_sos_json';
  static const _seenBroadcastsKey = 'geofence_seen_broadcast_ids';

  final List<OutboxItem> _outbox = [];

  Future<String> getOrCreateDeviceId() async {
    final prefs = await SharedPreferences.getInstance();
    var id = prefs.getString(_deviceIdKey);
    if (id == null || id.isEmpty) {
      id = const Uuid().v4();
      await prefs.setString(_deviceIdKey, id);
    }
    return id;
  }

  Future<bool> isOnboarded() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_onboardedKey) ?? false;
  }

  Future<void> setOnboarded(bool value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_onboardedKey, value);
  }

  Future<String> getLocale() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_localeKey) ?? 'id';
  }

  Future<void> setLocale(String locale) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_localeKey, locale);
  }

  Future<String> getThemeMode() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_themeModeKey) ?? 'dark';
  }

  Future<void> setThemeMode(String mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_themeModeKey, mode);
  }

  Future<SosProfile> getSosProfile() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_sosProfileKey);
    if (raw == null) return const SosProfile();
    final map = jsonDecode(raw) as Map<String, dynamic>;
    return SosProfile(
      name: (map['name'] as String?) ?? '',
      phone: (map['phone'] as String?) ?? '',
      bloodType: (map['blood_type'] as String?) ?? '',
      medicalNote: (map['medical_note'] as String?) ?? '',
      emergencyContact: (map['emergency_contact'] as String?) ?? '',
    );
  }

  Future<void> saveSosProfile(SosProfile profile) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_sosProfileKey, jsonEncode(profile.toJson()));
  }

  Future<void> saveZonesSnapshot(List<Map<String, dynamic>> rawZones) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_zonesKey, jsonEncode(rawZones));
  }

  Future<List<HazardZone>> loadZonesSnapshot() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_zonesKey);
    if (raw == null) return defaultOfflineZones();
    final decoded = jsonDecode(raw) as List;
    return decoded.map((e) => HazardZone.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> enqueueOutbox(OutboxItem item) async {
    _outbox.add(item);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _outboxKey,
      jsonEncode(_outbox
          .map((o) => {
                'id': o.id,
                'endpoint': o.endpoint,
                'payload': o.payload,
                'retryCount': o.retryCount,
                'createdAt': o.createdAt.toIso8601String(),
              })
          .toList()),
    );
  }

  Future<void> saveActiveSos(String incidentId, String lastStatus) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _activeSosKey,
      jsonEncode({'incidentId': incidentId, 'lastStatus': lastStatus}),
    );
  }

  Future<Map<String, String>?> getActiveSos() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_activeSosKey);
    if (raw == null) return null;
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final id = decoded['incidentId'] as String?;
      final status = decoded['lastStatus'] as String?;
      if (id == null || id.isEmpty) return null;
      return {'incidentId': id, 'lastStatus': status ?? 'OPEN'};
    } catch (_) {
      return null;
    }
  }

  Future<void> clearActiveSos() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_activeSosKey);
  }

  Future<Set<String>> getSeenBroadcastIds() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_seenBroadcastsKey);
    if (raw == null) return {};
    try {
      final list = jsonDecode(raw) as List;
      return list.whereType<String>().toSet();
    } catch (_) {
      return {};
    }
  }

  Future<void> markBroadcastSeen(String id) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_seenBroadcastsKey);
    final ordered = <String>[];
    if (raw != null) {
      try {
        ordered.addAll((jsonDecode(raw) as List).whereType<String>());
      } catch (_) {}
    }
    ordered.remove(id);
    ordered.insert(0, id);
    if (ordered.length > 50) {
      ordered.removeRange(50, ordered.length);
    }
    await prefs.setString(_seenBroadcastsKey, jsonEncode(ordered));
  }

  Future<List<OutboxItem>> loadOutbox() async {
    if (_outbox.isNotEmpty) return List.unmodifiable(_outbox);
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_outboxKey);
    if (raw == null) return [];
    final list = jsonDecode(raw) as List;
    _outbox
      ..clear()
      ..addAll(list.map((e) {
        final m = e as Map<String, dynamic>;
        return OutboxItem(
          id: m['id'] as String,
          endpoint: m['endpoint'] as String,
          payload: m['payload'] as Map<String, dynamic>,
          retryCount: (m['retryCount'] as num?)?.toInt() ?? 0,
          createdAt: DateTime.parse(m['createdAt'] as String),
        );
      }));
    return List.unmodifiable(_outbox);
  }

  Future<void> removeOutboxItem(String id) async {
    _outbox.removeWhere((item) => item.id == id);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _outboxKey,
      jsonEncode(_outbox
          .map((o) => {
                'id': o.id,
                'endpoint': o.endpoint,
                'payload': o.payload,
                'retryCount': o.retryCount,
                'createdAt': o.createdAt.toIso8601String(),
              })
          .toList()),
    );
  }

  static List<HazardZone> defaultOfflineZones() {
    return const [
      HazardZone(
        id: 'volcano:MER',
        source: 'DEMO_MOCK',
        hazardType: HazardType.volcano,
        name: 'Gunung Merapi',
        alertLevel: 4,
        alertTier: AlertTier.critical,
        lat: -7.5407,
        lng: 110.4457,
        effectiveRadiusM: 7000,
        officialSummary: 'Level IV (Awas) — Potensi awan panas guguran.',
        rekomendasiId:
            'Segera menjauh dari radius 7 km dari puncak Gunung Merapi dan hindari sungai berhulu puncak.',
        rekomendasiEn:
            'Evacuate outside the 7 km radius from Mount Merapi summit and avoid summit-fed rivers.',
      ),
      HazardZone(
        id: 'volcano:SMR',
        source: 'DEMO_MOCK',
        hazardType: HazardType.volcanoVen,
        name: 'Gunung Semeru (VEN)',
        alertLevel: 3,
        alertTier: AlertTier.critical,
        lat: -8.108,
        lng: 112.92,
        effectiveRadiusM: 10000,
        officialSummary: 'Level III (Siaga) · Erupsi aktif.',
        rekomendasiId: 'Tidak beraktivitas di radius 5-10 km kawah dan sektor Besuk Kobokan.',
        rekomendasiEn: 'Stay clear of 5-10 km crater radius and Besuk Kobokan sector.',
      ),
      HazardZone(
        id: 'volcano:BRO',
        source: 'DEMO_MOCK',
        hazardType: HazardType.volcano,
        name: 'Gunung Bromo',
        alertLevel: 2,
        alertTier: AlertTier.advisory,
        lat: -7.942,
        lng: 112.953,
        effectiveRadiusM: 3000,
        officialSummary: 'Level II (Waspada).',
        rekomendasiId: 'Hindari radius 3 km dari kawah aktif Gunung Bromo.',
        rekomendasiEn: 'Avoid entering within 3 km of the active Mount Bromo crater.',
      ),
    ];
  }

  static List<SafetyGuideline> bundledGuidelines() {
    return const [
      SafetyGuideline(
        hazardType: 'VOLCANO',
        titleId: 'Gunung Api & Hujan Abu',
        titleEn: 'Volcano & Ashfall',
        dosId: [
          'Menjauh ke luar radius bahaya resmi Badan Geologi (PVMBG).',
          'Gunakan masker atau kain basah serta kacamata pelindung.',
          'Ikuti arahan evakuasi resmi BPBD.',
        ],
        dontsId: [
          'Jangan mendekati lembah sungai berhulu kawah saat hujan (bahaya lahar).',
          'Jangan kembali sebelum status dinyatakan aman.',
        ],
        dosEn: [
          'Evacuate beyond the official Badan Geologi exclusion radius.',
          'Wear a mask or damp cloth and protective eyewear.',
          'Follow official BPBD instructions.',
        ],
        dontsEn: [
          'Do not enter river valleys originating at the crater during rain (lahar hazard).',
          'Do not return until officially cleared.',
        ],
        sourceLabel: 'Badan Geologi (PVMBG)',
      ),
      SafetyGuideline(
        hazardType: 'EARTHQUAKE',
        titleId: 'Gempa Bumi',
        titleEn: 'Earthquake',
        dosId: [
          'DROP, COVER, HOLD ON di bawah meja kokoh hingga guncangan berhenti.',
          'Keluar ke area terbuka jauh dari bangunan dan tiang listrik.',
        ],
        dontsId: [
          'Jangan gunakan lift atau berdiri di dekat kaca/tebing curam.',
        ],
        dosEn: [
          'DROP, COVER, and HOLD ON under sturdy shelter until shaking stops.',
          'Move to an open area away from buildings and power lines.',
        ],
        dontsEn: [
          'Do not use elevators or stand near glass facades or steep cliffs.',
        ],
        sourceLabel: 'Badan Geologi / BMKG',
      ),
      SafetyGuideline(
        hazardType: 'TSUNAMI',
        titleId: 'Potensi Tsunami',
        titleEn: 'Tsunami Potential',
        dosId: [
          'Segera menuju dataran tinggi (> 10-20 m) setelah gempa kuat di pantai.',
        ],
        dontsId: [
          'Jangan mendekati pantai untuk melihat air laut surut.',
        ],
        dosEn: [
          'Move immediately to high ground (> 10-20 m) after strong coastal shaking.',
        ],
        dontsEn: [
          'Do not go to the shore to watch receding ocean water.',
        ],
        sourceLabel: 'Badan Geologi / BMKG',
      ),
      SafetyGuideline(
        hazardType: 'LANDSLIDE',
        titleId: 'Gerakan Tanah / Longsor',
        titleEn: 'Landslide / Ground Movement',
        dosId: [
          'Segera mengungsi bila muncul retakan tanah baru atau mata air keruh saat hujan deras.',
        ],
        dontsId: [
          'Jangan bertahan di kaki tebing atau alur sungai saat hujan lebat.',
        ],
        dosEn: [
          'Evacuate immediately if new ground cracks or muddy springs appear in heavy rain.',
        ],
        dontsEn: [
          'Do not remain at the base of steep slopes during heavy rainfall.',
        ],
        sourceLabel: 'Badan Geologi (PVMBG)',
      ),
    ];
  }
}
