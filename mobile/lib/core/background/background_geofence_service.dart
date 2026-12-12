import 'dart:async';
import 'package:flutter/widgets.dart';
import 'package:flutter_background_service/flutter_background_service.dart';
import 'package:geolocator/geolocator.dart';
import '../alarm/alarm_service.dart';
import '../geofence/geofence_engine.dart';
import '../models/hazard_models.dart';
import '../storage/local_database.dart';

/// Detached background isolate service evaluating local SQLite hazard zones
/// when the citizen mobile app is minimized or the screen is locked.
@pragma('vm:entry-point')
Future<void> onBackgroundStart(ServiceInstance service) async {
  WidgetsFlutterBinding.ensureInitialized();
  final storage = LocalStorageService();
  final engine = GeofenceEngine();
  final alarm = AlarmService();

  var zones = await storage.loadZonesSnapshot();

  service.on('reloadZones').listen((_) async {
    zones = await storage.loadZonesSnapshot();
  });

  service.on('stopService').listen((_) {
    service.stopSelf();
  });

  Timer.periodic(const Duration(seconds: 30), (_) async {
    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium),
      );
      final eval = engine.evaluate(GeoCoordinate(pos.latitude, pos.longitude), zones);
      if (eval.shouldSoundSiren && eval.primaryZone != null) {
        await alarm.triggerCriticalSiren(
          hazardName: eval.primaryZone!.name,
          levelLabel: 'LEVEL ${eval.primaryZone!.alertLevel}',
        );
      }
      service.invoke('geofenceTick', {
        'lat': pos.latitude,
        'lng': pos.longitude,
        'tier': eval.highestTier.name,
      });
    } catch (_) {
      // Background GPS may be temporarily unavailable indoors
    }
  });
}

class BackgroundGeofenceServiceManager {
  static Future<void> initialize() async {
    final service = FlutterBackgroundService();
    await service.configure(
      androidConfiguration: AndroidConfiguration(
        onStart: onBackgroundStart,
        autoStart: false,
        isForegroundMode: true,
        notificationChannelId: 'critical_hazard_alarm',
        initialNotificationTitle: 'GEOFENCE-ALERT Aktif',
        initialNotificationContent: 'Memantau radius bahaya geologi di latar belakang.',
      ),
      iosConfiguration: IosConfiguration(
        autoStart: false,
        onForeground: onBackgroundStart,
      ),
    );
  }
}
