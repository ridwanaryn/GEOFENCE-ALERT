import 'dart:async';
import 'dart:convert';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../network/api_client.dart';
import '../storage/local_database.dart';

class ManualBroadcastMessage {
  final String id;
  final String titleId;
  final String titleEn;
  final String bodyId;
  final String bodyEn;
  final String alertTier;

  const ManualBroadcastMessage({
    required this.id,
    required this.titleId,
    required this.titleEn,
    required this.bodyId,
    required this.bodyEn,
    required this.alertTier,
  });
}

class SosPushUpdate {
  final String incidentId;
  final String status;
  final String? assignedToName;
  final String volunteerNotes;

  const SosPushUpdate({
    required this.incidentId,
    required this.status,
    this.assignedToName,
    this.volunteerNotes = '',
  });
}

class FcmHandler {
  final LocalStorageService storage;
  final MobileApiClient apiClient;
  StreamSubscription<RemoteMessage>? _sub;

  FcmHandler({required this.storage, required this.apiClient});

  Future<void> initialize({
    required String locale,
    required Future<void> Function() onZoneSync,
    required void Function(ManualBroadcastMessage msg) onManualBroadcast,
    void Function(SosPushUpdate update)? onSosStatusUpdate,
  }) async {
    if (kIsWeb) return;
    try {
      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(alert: true, sound: true, criticalAlert: true);
      final token = await messaging.getToken();
      if (token != null && token.isNotEmpty) {
        final deviceId = await storage.getOrCreateDeviceId();
        await http
            .post(
              Uri.parse('${apiClient.baseUrl}/api/v1/devices/register'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({
                'device_id': deviceId,
                'fcm_token': token,
                'platform': defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android',
                'locale': locale,
              }),
            )
            .timeout(const Duration(seconds: 5));
      }

      _sub = FirebaseMessaging.onMessage.listen((message) async {
        final type = message.data['type'];
        if (type == 'ZONE_SYNC') {
          await onZoneSync();
        } else if (type == 'MANUAL_BROADCAST') {
          final titleId = (message.data['title_id'] as String?) ?? message.notification?.title ?? 'Peringatan BPBD';
          final bodyId = (message.data['body_id'] as String?) ?? message.notification?.body ?? '';
          final broadcastId = (message.data['broadcast_id'] as String?) ?? '$titleId:$bodyId';
          onManualBroadcast(
            ManualBroadcastMessage(
              id: broadcastId,
              titleId: titleId,
              titleEn: (message.data['title_en'] as String?) ?? message.notification?.title ?? 'BPBD Warning',
              bodyId: bodyId,
              bodyEn: (message.data['body_en'] as String?) ?? message.notification?.body ?? '',
              alertTier: (message.data['alert_tier'] as String?) ?? 'ADVISORY',
            ),
          );
        } else if (type == 'SOS_STATUS_UPDATE' && onSosStatusUpdate != null) {
          final incidentId = (message.data['incident_id'] as String?) ?? '';
          final status = (message.data['status'] as String?) ?? 'OPEN';
          final responder = message.data['assigned_to_name'] as String?;
          final notes = (message.data['volunteer_notes'] as String?) ?? '';
          if (incidentId.isNotEmpty) {
            onSosStatusUpdate(
              SosPushUpdate(
                incidentId: incidentId,
                status: status,
                assignedToName: (responder != null && responder.isNotEmpty) ? responder : null,
                volunteerNotes: notes,
              ),
            );
          }
        }
      });
    } catch (_) {
      // Safe no-op when Firebase is not configured for local offline prototype runs
    }
  }

  void dispose() {
    _sub?.cancel();
  }
}
