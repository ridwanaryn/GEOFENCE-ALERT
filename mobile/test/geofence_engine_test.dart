import 'package:flutter_test/flutter_test.dart';
import 'package:geofence_alert/core/geofence/geofence_engine.dart';
import 'package:geofence_alert/core/models/hazard_models.dart';

void main() {
  const merapiCritical = HazardZone(
    id: 'volcano:MER',
    source: 'DEMO_MOCK',
    hazardType: HazardType.volcano,
    name: 'Gunung Merapi',
    alertLevel: 4,
    alertTier: AlertTier.critical,
    lat: -7.5407,
    lng: 110.4457,
    effectiveRadiusM: 5000,
  );

  const bromoAdvisory = HazardZone(
    id: 'volcano:BRO',
    source: 'DEMO_MOCK',
    hazardType: HazardType.volcano,
    name: 'Gunung Bromo',
    alertLevel: 2,
    alertTier: AlertTier.advisory,
    lat: -7.5407,
    lng: 110.4457,
    effectiveRadiusM: 6000,
  );

  test('Haversine distance and 150m exit hysteresis behave accurately', () {
    final engine = GeofenceEngine();

    // ~3.1 km south of Merapi summit -> inside 5km radius -> triggers CRITICAL siren
    final inside = engine.evaluate(const GeoCoordinate(-7.569, 110.4457), [merapiCritical]);
    expect(inside.highestTier, AlertTier.critical);
    expect(inside.shouldSoundSiren, true);

    // ~5.08 km away (inside 5000 + 150m hysteresis buffer) -> remains breached, no repeat siren
    final withinHysteresis = engine.evaluate(const GeoCoordinate(-7.5864, 110.4457), [merapiCritical]);
    expect(withinHysteresis.highestTier, AlertTier.critical);
    expect(withinHysteresis.shouldSoundSiren, false);

    // ~5.30 km away (> 5150m) -> exits breach state cleanly
    final outside = engine.evaluate(const GeoCoordinate(-7.5884, 110.4457), [merapiCritical]);
    expect(outside.highestTier, AlertTier.none);
  });

  test('Ray-casting point-in-polygon detects custom BPBD polygon containment', () {
    const poly = [
      GeoCoordinate(-7.50, 110.40),
      GeoCoordinate(-7.50, 110.50),
      GeoCoordinate(-7.60, 110.50),
      GeoCoordinate(-7.60, 110.40),
    ];
    expect(GeofenceEngine.isPointInPolygon(const GeoCoordinate(-7.55, 110.45), poly), true);
    expect(GeofenceEngine.isPointInPolygon(const GeoCoordinate(-7.65, 110.45), poly), false);
  });

  test('Overlapping hazard zones prioritize Tier 1 Critical over Tier 2 Advisory', () {
    final engine = GeofenceEngine();
    final res = engine.evaluate(
      const GeoCoordinate(-7.56, 110.4457),
      [bromoAdvisory, merapiCritical],
    );
    expect(res.highestTier, AlertTier.critical);
    expect(res.primaryZone?.id, 'volcano:MER');
  });

  test('Silencing enforces 15-minute cooldown but escalation immediately re-triggers siren', () {
    final engine = GeofenceEngine();
    final t0 = DateTime(2026, 12, 12, 12, 0);

    final first = engine.evaluate(const GeoCoordinate(-7.56, 110.4457), [merapiCritical], now: t0);
    expect(first.shouldSoundSiren, true);
    engine.silenceZone('volcano:MER', now: t0);

    final duringCooldown = engine.evaluate(
      const GeoCoordinate(-7.561, 110.4457),
      [merapiCritical],
      now: t0.add(const Duration(minutes: 5)),
    );
    expect(duringCooldown.shouldSoundSiren, false);

    // Escalation to level 5 / VEN immediately overrides silence cooldown
    final escalatedZone = HazardZone(
      id: merapiCritical.id,
      source: merapiCritical.source,
      hazardType: HazardType.volcanoVen,
      name: 'Merapi VEN',
      alertLevel: 5,
      alertTier: AlertTier.critical,
      lat: merapiCritical.lat,
      lng: merapiCritical.lng,
      effectiveRadiusM: 10000,
    );
    final escalated = engine.evaluate(
      const GeoCoordinate(-7.561, 110.4457),
      [escalatedZone],
      now: t0.add(const Duration(minutes: 6)),
    );
    expect(escalated.shouldSoundSiren, true);
  });
}
