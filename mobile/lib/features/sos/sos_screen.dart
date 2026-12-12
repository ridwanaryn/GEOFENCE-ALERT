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
  bool _sent = false;
  bool _savedOffline = false;
  String _statusLabel = '';

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_countdown <= 1) {
        t.cancel();
        void _send();
        _dispatchSos();
      } else {
        setState(() => _countdown--);
      }
    });
  }

  Future<void> _dispatchSos() async {
    final t = AppStrings(widget.locale);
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

    final delivered = await widget.apiClient.postOrQueue('/api/v1/sos', payload, const Uuid().v4());
    if (!mounted) return;
    setState(() {
      _sent = true;
      _savedOffline = !delivered;
      _statusLabel = delivered ? (t.isId ? 'DITERIMA BPBD (OPEN)' : 'RECEIVED BY BPBD (OPEN)') : t.offlineOutboxNotice;
    });
  }

  Future<void> _launchSmsFallback() async {
    final uri = Uri(
      scheme: 'sms',
      path: '112',
      queryParameters: {
        'body': 'SOS GEOFENCE-ALERT! Lat:${widget.currentPos.lat.toStringAsFixed(5)}, Lng:${widget.currentPos.lng.toStringAsFixed(5)} (${widget.nearestZone?.name ?? "Darurat"})',
      },
    );
    await launchUrl(uri);
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = AppStrings(widget.locale);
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
                    Icon(
                      _savedOffline ? Icons.cloud_off : Icons.check_circle,
                      size: 72,
                      color: _savedOffline ? HazardColors.advisory : HazardColors.normal,
                    ),
                    const SizedBox(height: 16),
                    Text(_statusLabel, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 8),
                    Text(
                      '${widget.currentPos.lat.toStringAsFixed(5)}, ${widget.currentPos.lng.toStringAsFixed(5)}',
                      style: const TextStyle(color: Colors.white70, fontFamily: 'JetBrains Mono'),
                    ),
                    if (_savedOffline) ...[
                      const SizedBox(height: 24),
                      SizedBox(
                        height: 56,
                        child: FilledButton.icon(
                          onPressed: _launchSmsFallback,
                          icon: const Icon(Icons.sms),
                          label: Text(t.isId ? 'Kirim via SMS Darurat (112)' : 'Send via Emergency SMS'),
                        ),
                      ),
                    ],
                  ],
                ),
        ),
      ),
    );
  }
}
