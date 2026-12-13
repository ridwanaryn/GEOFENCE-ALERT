import 'dart:async';
import 'package:battery_plus/battery_plus.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:uuid/uuid.dart';
import '../../core/models/hazard_models.dart';
import '../../core/network/api_client.dart';
import '../../core/storage/local_database.dart';
import '../../core/theme/app_theme.dart';
import '../../l10n/app_localizations.dart';

class SosScreen extends StatefulWidget {
  final String locale;
  final GeoCoordinate currentPos;
  final HazardZone? nearestZone;
  final LocalStorageService storage;
  final MobileApiClient apiClient;

  const SosScreen({
    super.key,
    required this.locale,
    required this.currentPos,
    required this.nearestZone,
    required this.storage,
    required this.apiClient,
  });

  @override
  State<SosScreen> createState() => _SosScreenState();
}

class _SosScreenState extends State<SosScreen> {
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
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_countdown <= 1) {
        t.cancel();
        _dispatchSos();
      } else {
        setState(() => _countdown--);
      }
    });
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

  void _startStatusPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 3), (_) async {
      if (_incidentId == null || _deviceId == null) return;
      try {
        final update = await widget.apiClient.fetchSosStatus(_incidentId!, _deviceId!);
        if (update == null || !mounted) return;
        setState(() {
          _sosStatus = update.status;
          _assignedToName = update.assignedToName;
          _volunteerNotes = update.volunteerNotes;
        });
        if (update.status == 'RESOLVED') {
          _pollTimer?.cancel();
        }
      } catch (_) {}
    });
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

    return Scaffold(
      backgroundColor: const Color(0xFF090D16),
      appBar: AppBar(title: Text(t.sosButton), backgroundColor: Colors.transparent),
      body: Center(
        child: Padding(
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
                    Icon(_statusIcon(), size: 72, color: statusColor),
                    const SizedBox(height: 16),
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
                        style: TextStyle(color: statusColor, fontSize: 15, fontWeight: FontWeight.w800),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      '${widget.currentPos.lat.toStringAsFixed(5)}, ${widget.currentPos.lng.toStringAsFixed(5)}',
                      style: const TextStyle(color: Colors.white70, fontFamily: 'JetBrains Mono'),
                    ),
                    if (_assignedToName != null || _volunteerNotes.isNotEmpty) ...[
                      const SizedBox(height: 16),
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
                      width: 240,
                      child: OutlinedButton(
                        onPressed: () {
                          _pollTimer?.cancel();
                          Navigator.pop(context);
                        },
                        child: Text(t.isId ? 'Kembali ke Peta' : 'Back to Map'),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
