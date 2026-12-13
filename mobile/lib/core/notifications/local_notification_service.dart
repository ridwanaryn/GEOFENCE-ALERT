import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

/// Displays native Android/iOS heads-up system notifications for:
/// 1) Manual BPBD Emergency Broadcasts
/// 2) Citizen SOS triage updates (Acknowledged / Dispatched / Resolved)
class LocalNotificationService {
  LocalNotificationService._();
  static final LocalNotificationService instance = LocalNotificationService._();

  static const _broadcastChannelId = 'bpbd_emergency_broadcast';
  static const _sosChannelId = 'sos_status_updates';

  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  bool _initialized = false;

  Future<void> initialize() async {
    if (_initialized || kIsWeb) return;
    try {
      const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
      const darwinInit = DarwinInitializationSettings(
        requestAlertPermission: true,
        requestBadgePermission: true,
        requestSoundPermission: true,
      );
      const initSettings = InitializationSettings(
        android: androidInit,
        iOS: darwinInit,
      );

      await _plugin.initialize(initSettings);

      final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      if (android != null) {
        await android.requestNotificationsPermission();
        await android.createNotificationChannel(
          const AndroidNotificationChannel(
            _broadcastChannelId,
            'Siaran Darurat BPBD',
            description: 'Peringatan darurat langsung dari petugas BPBD',
            importance: Importance.max,
            playSound: true,
            enableVibration: true,
          ),
        );
        await android.createNotificationChannel(
          const AndroidNotificationChannel(
            _sosChannelId,
            'Status Penanganan SOS',
            description: 'Pembaruan status konfirmasi, pengiriman tim, dan penyelesaian SOS',
            importance: Importance.high,
            playSound: true,
            enableVibration: true,
          ),
        );
      }
      _initialized = true;
    } catch (_) {
      // Safe no-op in tests or unsupported environments
    }
  }

  Future<void> showEmergencyBroadcast({
    required String id,
    required String title,
    required String body,
    required bool isCritical,
  }) async {
    if (kIsWeb) return;
    await initialize();
    try {
      final details = NotificationDetails(
        android: AndroidNotificationDetails(
          _broadcastChannelId,
          'Siaran Darurat BPBD',
          channelDescription: 'Peringatan darurat langsung dari petugas BPBD',
          importance: Importance.max,
          priority: Priority.max,
          playSound: true,
          enableVibration: true,
          category: isCritical ? AndroidNotificationCategory.alarm : AndroidNotificationCategory.message,
          styleInformation: BigTextStyleInformation(body),
        ),
        iOS: const DarwinNotificationDetails(
          presentAlert: true,
          presentBadge: true,
          presentSound: true,
        ),
      );
      await _plugin.show(id.hashCode & 0x7FFFFFFF, title, body, details);
    } catch (_) {}
  }

  Future<void> showSosStatusNotification({
    required String incidentId,
    required String status,
    required String title,
    required String body,
  }) async {
    if (kIsWeb) return;
    await initialize();
    try {
      final details = NotificationDetails(
        android: AndroidNotificationDetails(
          _sosChannelId,
          'Status Penanganan SOS',
          channelDescription: 'Pembaruan status konfirmasi, pengiriman tim, dan penyelesaian SOS',
          importance: Importance.high,
          priority: Priority.high,
          playSound: true,
          enableVibration: true,
          category: AndroidNotificationCategory.status,
          styleInformation: BigTextStyleInformation(body),
        ),
        iOS: const DarwinNotificationDetails(
          presentAlert: true,
          presentBadge: true,
          presentSound: true,
        ),
      );
      await _plugin.show(('$incidentId:$status').hashCode & 0x7FFFFFFF, title, body, details);
    } catch (_) {}
  }
}
