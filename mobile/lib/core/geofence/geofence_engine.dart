import 'dart:math';
import '../models/hazard_models.dart';

class BreachEvalResult {
  final AlertTier highestTier;
  final HazardZone? primaryZone;
  final double? primaryDistanceMeters;
  final bool shouldSoundSiren;
  final List<HazardZone> activeBreaches;

  const BreachEvalResult({
    required this.highestTier,
    this.primaryZone,
    this.primaryDistanceMeters,
    required this.shouldSoundSiren,
    this.activeBreaches = const [],
  });
}

class _ActiveZoneMemory {
  final AlertTier tier;
  final int alertLevel;
  DateTime? silencedUntil;

  _ActiveZoneMemory({required this.tier, required this.alertLevel, this.silencedUntil});
}

class GeofenceEngine {
  static const double hysteresisMeters = 150.0;
  static const Duration silenceCooldown = Duration(minutes: 15);

  final Map<String, _ActiveZoneMemory> _activeState = {};

  /// Haversine surface distance in meters.
  static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
    const earthRadiusM = 6371000.0;
    final dLat = _degToRad(lat2 - lat1);
    final dLng = _degToRad(lng2 - lng1);
    final a = sin(dLat / 2) * sin(dLat / 2) +
        cos(_degToRad(lat1)) * cos(_degToRad(lat2)) * sin(dLng / 2) * sin(dLng / 2);
    final c = 2 * atan2(sqrt(a), sqrt(1 - a));
    return earthRadiusM * c;
  }

  static double _degToRad(double deg) => deg * (pi / 180.0);

  /// Ray-casting point-in-polygon test.
  static bool isPointInPolygon(GeoCoordinate pt, List<GeoCoordinate> polygon) {
    if (polygon.length < 3) return false;
    var inside = false;
    for (var i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      final xi = polygon[i].lng;
      final yi = polygon[i].lat;
      final xj = polygon[j].lng;
      final yj = polygon[j].lat;
      final intersect = ((yi > pt.lat) != (yj > pt.lat)) &&
          (pt.lng < (xj - xi) * (pt.lat - yi) / ((yj - yi) == 0 ? 1e-12 : (yj - yi)) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  void silenceZone(String zoneId, {DateTime? now}) {
    final mem = _activeState[zoneId];
    if (mem != null) {
      mem.silencedUntil = (now ?? DateTime.now()).add(silenceCooldown);
    }
  }

  DateTime? silencedUntilFor(String zoneId) => _activeState[zoneId]?.silencedUntil;

  BreachEvalResult evaluate(
    GeoCoordinate pos,
    List<HazardZone> zones, {
    bool staticHighLandslide = false,
    DateTime? now,
  }) {
    final ts = now ?? DateTime.now();
    final breached = <HazardZone>[];
    final distances = <String, double>{};
    var shouldSound = false;

    for (final z in zones) {
      if (z.alertTier == AlertTier.none) continue;
      final dist = haversineMeters(pos.lat, pos.lng, z.lat, z.lng);
      distances[z.id] = dist;

      final wasInside = _activeState.containsKey(z.id);
      bool insideNow;

      if (z.customPolygon != null && z.customPolygon!.isNotEmpty) {
        insideNow = isPointInPolygon(pos, z.customPolygon!);
      } else {
        final threshold = wasInside ? z.effectiveRadiusM + hysteresisMeters : z.effectiveRadiusM.toDouble();
        insideNow = dist <= threshold;
      }

      if (insideNow) {
        breached.add(z);
        final prev = _activeState[z.id];
        if (prev == null) {
          _activeState[z.id] = _ActiveZoneMemory(tier: z.alertTier, alertLevel: z.alertLevel);
          if (z.alertTier == AlertTier.critical) shouldSound = true;
        } else {
          final escalated = z.alertLevel > prev.alertLevel ||
              (prev.tier == AlertTier.advisory && z.alertTier == AlertTier.critical);
          final cooldownExpired = prev.silencedUntil == null || !ts.isBefore(prev.silencedUntil!);
          if (escalated) {
            _activeState[z.id] = _ActiveZoneMemory(tier: z.alertTier, alertLevel: z.alertLevel);
            if (z.alertTier == AlertTier.critical) shouldSound = true;
          } else if (z.alertTier == AlertTier.critical && cooldownExpired) {
            shouldSound = true;
          }
        }
      } else {
        _activeState.remove(z.id);
      }
    }

    if (staticHighLandslide && !breached.any((z) => z.alertTier == AlertTier.critical)) {
      breached.add(
        HazardZone(
          id: 'landslide:geohash',
          source: 'MAGMA_PUBLIC',
          hazardType: HazardType.landslide,
          name: 'Zona Gerakan Tanah Tinggi',
          alertLevel: 2,
          alertTier: AlertTier.advisory,
          lat: pos.lat,
          lng: pos.lng,
          effectiveRadiusM: 600,
          officialSummary: 'Kerentanan gerakan tanah tinggi (Badan Geologi).',
          rekomendasiId: 'Waspada lereng curam dan retakan tanah terutama saat hujan lebat.',
          rekomendasiEn: 'Watch for steep slopes and soil cracks especially during heavy rain.',
        ),
      );
      distances['landslide:geohash'] = 0;
    }

    if (breached.isEmpty) {
      return const BreachEvalResult(highestTier: AlertTier.none, shouldSoundSiren: false);
    }

    breached.sort((a, b) {
      if (a.alertTier != b.alertTier) {
        return a.alertTier == AlertTier.critical ? -1 : 1;
      }
      return b.alertLevel.compareTo(a.alertLevel);
    });

    final primary = breached.first;
    return BreachEvalResult(
      highestTier: primary.alertTier,
      primaryZone: primary,
      primaryDistanceMeters: distances[primary.id],
      shouldSoundSiren: shouldSound,
      activeBreaches: breached,
    );
  }
}
