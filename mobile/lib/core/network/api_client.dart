import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../models/hazard_models.dart';
import '../storage/local_database.dart';

class SosSubmissionResult {
  final bool delivered;
  final String? incidentId;
  final String status;

  const SosSubmissionResult({
    required this.delivered,
    this.incidentId,
    required this.status,
  });
}

class SosStatusUpdate {
  final String status;
  final String? assignedToName;
  final String volunteerNotes;

  const SosStatusUpdate({
    required this.status,
    this.assignedToName,
    this.volunteerNotes = '',
  });
}

class MobileApiClient {
  final String baseUrl;
  final LocalStorageService storage;

  static String get _defaultBaseUrl {
    const envUrl = String.fromEnvironment('API_URL');
    if (envUrl.isNotEmpty) return envUrl;
    return kIsWeb ? 'http://localhost:4000' : 'http://10.0.2.2:4000';
  }

  MobileApiClient({
    String? baseUrl,
    required this.storage,
  }) : baseUrl = baseUrl ?? _defaultBaseUrl;

  Future<List<HazardZone>> syncSnapshot() async {
    final res = await http.get(Uri.parse('$baseUrl/api/v1/sync/snapshot')).timeout(const Duration(seconds: 6));
    if (res.statusCode != 200) throw Exception('Snapshot sync HTTP ${res.statusCode}');
    final json = jsonDecode(res.body) as Map<String, dynamic>;
    final rawZones = (json['zones'] as List).cast<Map<String, dynamic>>();
    await storage.saveZonesSnapshot(rawZones);
    return rawZones.map(HazardZone.fromJson).toList();
  }

  Future<Map<String, dynamic>?> checkGeohazardCell(double lat, double lng) async {
    final res = await http
        .get(Uri.parse('$baseUrl/api/v1/geohazard/check?lat=$lat&lng=$lng'))
        .timeout(const Duration(seconds: 5));
    if (res.statusCode != 200) return null;
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<SosSubmissionResult> submitSos(Map<String, dynamic> payload, String outboxId) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/api/v1/sos'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final json = jsonDecode(res.body) as Map<String, dynamic>;
        return SosSubmissionResult(
          delivered: true,
          incidentId: json['incident_id'] as String?,
          status: (json['status'] as String?) ?? 'OPEN',
        );
      }
    } catch (_) {}

    await storage.enqueueOutbox(
      OutboxItem(
        id: outboxId,
        endpoint: '/api/v1/sos',
        payload: payload,
        createdAt: DateTime.now(),
      ),
    );
    return const SosSubmissionResult(delivered: false, status: 'OFFLINE');
  }

  Future<SosStatusUpdate?> fetchSosStatus(String incidentId, String deviceId) async {
    final res = await http
        .get(Uri.parse('$baseUrl/api/v1/sos/$incidentId?device_id=${Uri.encodeQueryComponent(deviceId)}'))
        .timeout(const Duration(seconds: 5));
    if (res.statusCode != 200) return null;
    final json = jsonDecode(res.body) as Map<String, dynamic>;
    return SosStatusUpdate(
      status: (json['status'] as String?) ?? 'OPEN',
      assignedToName: json['assigned_to_name'] as String?,
      volunteerNotes: (json['volunteer_notes'] as String?) ?? '',
    );
  }

  Future<bool> postOrQueue(String endpoint, Map<String, dynamic> payload, String outboxId) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl$endpoint'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 5));
      if (res.statusCode >= 200 && res.statusCode < 300) return true;
    } catch (_) {}

    await storage.enqueueOutbox(
      OutboxItem(
        id: outboxId,
        endpoint: endpoint,
        payload: payload,
        createdAt: DateTime.now(),
      ),
    );
    return false;
  }

  Future<int> flushOutbox() async {
    final pending = await storage.loadOutbox();
    var sent = 0;
    for (final item in pending) {
      try {
        final res = await http
            .post(
              Uri.parse('$baseUrl${item.endpoint}'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode(item.payload),
            )
            .timeout(const Duration(seconds: 5));
        if (res.statusCode >= 200 && res.statusCode < 300) {
          await storage.removeOutboxItem(item.id);
          sent++;
        }
      } catch (_) {}
    }
    return sent;
  }
}
