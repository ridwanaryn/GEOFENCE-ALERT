import 'dart:async';
import 'package:battery_plus/battery_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:uuid/uuid.dart';
import '../../core/models/hazard_models.dart';
import '../../core/network/api_client.dart';
import '../../core/notifications/local_notification_service.dart';
import '../../core/storage/local_database.dart';
import '../../core/theme/app_theme.dart';
import '../../l10n/app_localizations.dart';

class SosScreen extends StatefulWidget {
  final String locale;
  final GeoCoordinate currentPos;
  final HazardZone? nearestZone;
  final LocalStorageService storage;
  final MobileApiClient apiClient;
  final String? existingIncidentId;
  final String? existingStatus;

  const SosScreen({
    super.key,
    required this.locale,
    required this.currentPos,
    required this.nearestZone,
    required this.storage,
    required this.apiClient,
    this.existingIncidentId,
    this.existingStatus,
  });

  @override
  State<SosScreen> createState() => _SosScreenState();
}

class _SosScreenState extends State<SosScreen> {
  static const List<String> _steps = ['OPEN', 'ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED'];

  int _countdown = 3;
  Timer? _timer;
  Timer? _pollTimer;
  bool _sent = false;
  bool _savedOffline = false;
  String? _incidentId;
  String? _deviceId;
  String _sosStatus = 'OPEN';
  String? _assignedToName;
  String _volunteerNotes = '';

  @override
  void initState() {
    super.initState();
    if (widget.existingIncidentId != null && widget.existingIncidentId!.isNotEmpty) {
      _sent = true;
      _incidentId = widget.existingIncidentId;
      _sosStatus = widget.existingStatus ?? 'OPEN';
      _resumeTracking();
    } else {
      _timer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (_countdown <= 1) {
          t.cancel();
          _dispatchSos();
        } else {
          setState(() => _countdown--);
        }
      });
    }
  }

  Future<void> _resumeTracking() async {
    _deviceId = await widget.storage.getOrCreateDeviceId();
    await _pollOnce();
    if (_sosStatus != 'RESOLVED') {
      _startStatusPolling();
    }
  }

  Future<void> _dispatchSos() async {
    final deviceId = await widget.storage.getOrCreateDeviceId();
    final profile = await widget.storage.getSosProfile();
    int? batteryPct;
    try {
      batteryPct = await Battery().batteryLevel;
    } catch (_) {
      batteryPct = null;
    }
    final payload = {
      'device_id': deviceId,
      'lat': widget.currentPos.lat,
      'lng': widget.currentPos.lng,
      'battery_pct': batteryPct,
      'hazard_zone_id': widget.nearestZone?.id,
      'sos_profile': profile.isNotEmpty ? profile.toJson() : null,
      'is_simulated': false,
      'triggered_at': DateTime.now().toUtc().toIso8601String(),
    };

    final res = await widget.apiClient.submitSos(payload, const Uuid().v4());
    if (res.delivered && res.incidentId != null) {
      await widget.storage.saveActiveSos(res.incidentId!, res.status);
    }
    if (!mounted) return;
    setState(() {
      _sent = true;
      _savedOffline = !res.delivered;
      _incidentId = res.incidentId;
      _deviceId = deviceId;
      _sosStatus = res.status;
    });

    if (res.delivered && res.incidentId != null) {
      _startStatusPolling();
    }
  }

  Future<void> _pollOnce() async {
    if (_incidentId == null || _deviceId == null) return;
    try {
      final update = await widget.apiClient.fetchSosStatus(_incidentId!, _deviceId!);
      if (update == null || !mounted) return;
      final changed = update.status != _sosStatus || update.volunteerNotes != _volunteerNotes;
      setState(() {
        _sosStatus = update.status;
        _assignedToName = update.assignedToName;
        _volunteerNotes = update.volunteerNotes;
      });
      await widget.storage.saveActiveSos(_incidentId!, update.status);

      if (changed && update.status != 'OPEN') {
        HapticFeedback.heavyImpact();
        final t = AppStrings(widget.locale);
        final headline = _statusHeadline(t);
        final notifTitle = update.status == 'RESOLVED'
            ? (t.isId ? '✅ Insiden SOS Selesai' : '✅ SOS Incident Resolved')
            : update.status == 'DISPATCHED'
                ? (t.isId ? '🚑 Tim Relawan Dikirim!' : '🚑 Volunteers Dispatched!')
                : (t.isId ? '📋 SOS Dikonfirmasi Petugas' : '📋 SOS Acknowledged');
        final notifBodyParts = <String>[
          headline,
          if (update.assignedToName != null && update.assignedToName!.isNotEmpty)
            '${t.isId ? "Petugas" : "Responder"}: ${update.assignedToName}',
          if (update.volunteerNotes.isNotEmpty) update.volunteerNotes,
        ];
        unawaited(
          LocalNotificationService.instance.showSosStatusNotification(
            incidentId: _incidentId!,
            status: update.status,
            title: notifTitle,
            body: notifBodyParts.join(' · '),
          ),
        );
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: _statusColor(),
            content: Text(
              update.volunteerNotes.isNotEmpty ? '$headline · ${update.volunteerNotes}' : headline,
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            duration: const Duration(seconds: 4),
          ),
        );
      }

      if (update.status == 'RESOLVED') {
        _pollTimer?.cancel();
      }
    } catch (_) {}
  }

  void _startStatusPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 3), (_) => _pollOnce());
  }

  String _statusHeadline(AppStrings t) {
    if (_savedOffline) return t.offlineOutboxNotice;
    switch (_sosStatus) {
      case 'ACKNOWLEDGED':
        return t.isId ? 'DIKONFIRMASI PETUGAS (ACKNOWLEDGED)' : 'ACKNOWLEDGED BY TEAM';
      case 'DISPATCHED':
        return t.isId ? 'RELAWAN MENUJU LOKASI (DISPATCHED)' : 'VOLUNTEERS DISPATCHED';
      case 'RESOLVED':
        return t.isId ? 'SELESAI / TERATASI (RESOLVED)' : 'INCIDENT RESOLVED';
      default:
        return t.isId ? 'DITERIMA BPBD (OPEN)' : 'RECEIVED BY BPBD (OPEN)';
    }
  }

  String _stepLabel(String step, bool isId) {
    switch (step) {
      case 'OPEN':
        return isId ? 'Diterima BPBD' : 'Received';
      case 'ACKNOWLEDGED':
        return isId ? 'Dikonfirmasi' : 'Acknowledged';
      case 'DISPATCHED':
        return isId ? 'Tim Dikirim' : 'Dispatched';
      case 'RESOLVED':
        return isId ? 'Selesai' : 'Resolved';
      default:
        return step;
    }
  }

  IconData _statusIcon() {
    if (_savedOffline) return Icons.cloud_off;
    switch (_sosStatus) {
      case 'ACKNOWLEDGED':
        return Icons.mark_chat_read;
      case 'DISPATCHED':
        return Icons.local_shipping;
      case 'RESOLVED':
        return Icons.verified;
      default:
        return Icons.check_circle;
    }
  }

  Color _statusColor() {
    if (_savedOffline) return HazardColors.advisory;
    switch (_sosStatus) {
      case 'ACKNOWLEDGED':
        return HazardColors.advisory;
      case 'DISPATCHED':
        return const Color(0xFF38BDF8);
      case 'RESOLVED':
        return HazardColors.normal;
      default:
        return HazardColors.sosBeacon;
    }
  }

  Future<void> _launchSmsFallback() async {
    final uri = Uri(
      scheme: 'sms',
      path: '112',
      queryParameters: {
        'body':
            'SOS GEOFENCE-ALERT! Lat:${widget.currentPos.lat.toStringAsFixed(5)}, Lng:${widget.currentPos.lng.toStringAsFixed(5)} (${widget.nearestZone?.name ?? "Darurat"})',
      },
    );
    await launchUrl(uri);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pollTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = AppStrings(widget.locale);
    final statusColor = _statusColor();
    final currentIdx = _steps.indexOf(_sosStatus).clamp(0, _steps.length - 1);

    return Scaffold(
      backgroundColor: const Color(0xFF090D16),
      appBar: AppBar(title: Text(t.sosButton), backgroundColor: Colors.transparent),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: !_sent
              ? Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    CircleAvatar(
                      radius: 60,
                      backgroundColor: HazardColors.sosBeacon.withValues(alpha: 0.2),
                      child: Text(
                        '$_countdown',
                        style: const TextStyle(color: HazardColors.sosBeacon, fontSize: 48, fontWeight: FontWeight.w900),
                      ),
                    ),
                    const SizedBox(height: 24),
                    Text(t.sosCountdown, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 16)),
                    const SizedBox(height: 24),
                    SizedBox(
                      height: 56,
                      width: 220,
                      child: OutlinedButton(
                        onPressed: () {
                          _timer?.cancel();
                          Navigator.pop(context);
                        },
                        child: Text(t.isId ? 'BATALKAN SOS' : 'CANCEL SOS'),
                      ),
                    ),
                  ],
                )
              : Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(_statusIcon(), size: 68, color: statusColor),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                      decoration: BoxDecoration(
                        color: statusColor.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: statusColor.withValues(alpha: 0.6)),
                      ),
                      child: Text(
                        _statusHeadline(t),
                        textAlign: TextAlign.center,
                        style: TextStyle(color: statusColor, fontSize: 14, fontWeight: FontWeight.w800),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '${widget.currentPos.lat.toStringAsFixed(5)}, ${widget.currentPos.lng.toStringAsFixed(5)}',
                      style: const TextStyle(color: Colors.white70, fontFamily: 'JetBrains Mono', fontSize: 12),
                    ),
                    if (!_savedOffline) ...[
                      const SizedBox(height: 20),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: const Color(0xFF111827),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFF263248)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: List.generate(_steps.length, (i) {
                            final step = _steps[i];
                            final reached = i <= currentIdx;
                            final isCurrent = i == currentIdx;
                            return Padding(
                              padding: EdgeInsets.only(bottom: i == _steps.length - 1 ? 0 : 10),
                              child: Row(
                                children: [
                                  Icon(
                                    reached ? Icons.check_circle : Icons.radio_button_unchecked,
                                    size: 18,
                                    color: reached ? statusColor : Colors.white24,
                                  ),
                                  const SizedBox(width: 10),
                                  Text(
                                    '${i + 1}. ${_stepLabel(step, t.isId)}',
                                    style: TextStyle(
                                      color: reached ? Colors.white : Colors.white38,
                                      fontWeight: isCurrent ? FontWeight.w800 : FontWeight.w500,
                                      fontSize: 13,
                                    ),
                                  ),
                                ],
                              ),
                            );
                          }),
                        ),
                      ),
                    ],
                    if (_assignedToName != null || _volunteerNotes.isNotEmpty) ...[
                      const SizedBox(height: 14),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: const Color(0xFF111827),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: statusColor.withValues(alpha: 0.45)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (_assignedToName != null)
                              Text(
                                '${t.isId ? "Petugas" : "Responder"}: $_assignedToName',
                                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
                              ),
                            if (_volunteerNotes.isNotEmpty) ...[
                              const SizedBox(height: 6),
                              Text(
                                _volunteerNotes,
                                style: const TextStyle(color: Colors.white70, fontSize: 13, height: 1.4),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                    if (_savedOffline) ...[
                      const SizedBox(height: 20),
                      SizedBox(
                        height: 56,
                        child: FilledButton.icon(
                          onPressed: _launchSmsFallback,
                          icon: const Icon(Icons.sms),
                          label: Text(t.isId ? 'Kirim via SMS Darurat (112)' : 'Send via Emergency SMS'),
                        ),
                      ),
                    ],
                    const SizedBox(height: 24),
                    SizedBox(
                      height: 52,
                      width: 260,
                      child: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: _sosStatus == 'RESOLVED' ? HazardColors.normal : const Color(0xFF1E293B),
                        ),
                        onPressed: () async {
                          _pollTimer?.cancel();
                          if (_sosStatus == 'RESOLVED') {
                            await widget.storage.clearActiveSos();
                          }
                          if (context.mounted) Navigator.pop(context);
                        },
                        child: Text(
                          _sosStatus == 'RESOLVED'
                              ? (t.isId ? 'Tutup & Selesai (Kembali ke Peta)' : 'Done · Back to Map')
                              : (t.isId ? 'Kembali ke Peta (Pantau di Latar)' : 'Back to Map (Keep Tracking)'),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
