import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:uuid/uuid.dart';
import '../../core/alarm/alarm_service.dart';
import '../../core/geofence/geofence_engine.dart';
import '../../core/location/location_provider.dart';
import '../../core/models/hazard_models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/fcm_handler.dart';
import '../../core/notifications/local_notification_service.dart';
import '../../core/storage/local_database.dart';
import '../../core/theme/app_theme.dart';
import '../../l10n/app_localizations.dart';
import '../demo_simulator/demo_simulator_drawer.dart';
import '../emergency_takeover/critical_takeover_screen.dart';
import '../guidelines/guidelines_screen.dart';
import '../sos/sos_screen.dart';

class MapHomeScreen extends StatefulWidget {
  final String locale;
  final ValueChanged<String> onLocaleChange;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChange;
  final LocalStorageService storage;
  final MobileApiClient apiClient;
  final AlarmService alarmService;

  const MapHomeScreen({
    super.key,
    required this.locale,
    required this.onLocaleChange,
    required this.themeMode,
    required this.onThemeModeChange,
    required this.storage,
    required this.apiClient,
    required this.alarmService,
  });

  @override
  State<MapHomeScreen> createState() => _MapHomeScreenState();
}

class _MapHomeScreenState extends State<MapHomeScreen> {
  static const ColorFilter _darkMapColorFilter = ColorFilter.matrix(<double>[
    -0.18, -0.56, -0.06, 0, 218,
    -0.19, -0.59, -0.06, 0, 228,
    -0.20, -0.62, -0.07, 0, 245,
    0,     0,     0,     1, 0,
  ]);

  static Widget _darkTileBuilder(BuildContext context, Widget tileWidget, TileImage tile) {
    return ColorFiltered(
      colorFilter: _darkMapColorFilter,
      child: tileWidget,
    );
  }
  final _mapController = MapController();
  final _engine = GeofenceEngine();
  final _mockGps = MockGpsLocationProvider();
  RealGpsLocationProvider? _realGps;

  List<HazardZone> _zones = LocalStorageService.defaultOfflineZones();
  GeoCoordinate _currentPos = const GeoCoordinate(-7.7956, 110.3695);
  BreachEvalResult _eval = const BreachEvalResult(highestTier: AlertTier.none, shouldSoundSiren: false);
  bool _demoMode = true;
  bool _showWms = false;
  bool _isOffline = false;
  bool _takeoverOpen = false;
  bool _highLandslide = false;
  GeoCoordinate? _lastGeohazardCheckPos;
  DateTime? _silencedUntil;
  String _silenceCountdown = '';
  Timer? _countdownTimer;
  Timer? _sosTrackerTimer;
  Timer? _broadcastPollTimer;
  bool _isPollingBroadcasts = false;
  final Set<String> _seenBroadcastIds = {};
  String? _activeSosId;
  String _activeSosStatus = 'OPEN';
  late final FcmHandler _fcmHandler;
  StreamSubscription<GeoCoordinate>? _posSub;
  StreamSubscription<List<ConnectivityResult>>? _connSub;

  @override
  void initState() {
    super.initState();
    _fcmHandler = FcmHandler(storage: widget.storage, apiClient: widget.apiClient);
    _initData();
  }

  Future<void> _initData() async {
    await LocalNotificationService.instance.initialize();
    _seenBroadcastIds.addAll(await widget.storage.getSeenBroadcastIds());

    final cached = await widget.storage.loadZonesSnapshot();
    if (mounted) setState(() => _zones = cached);

    try {
      final synced = await widget.apiClient.syncSnapshot();
      if (mounted) setState(() => _zones = synced);
      await widget.apiClient.flushOutbox();
    } catch (_) {
      if (mounted) setState(() => _isOffline = true);
    }

    _connSub = Connectivity().onConnectivityChanged.listen((results) {
      final online = results.any((r) => r != ConnectivityResult.none);
      if (mounted) setState(() => _isOffline = !online);
      if (online) {
        widget.apiClient.flushOutbox();
        unawaited(_pollBroadcasts());
      }
    });

    await _fcmHandler.initialize(
      locale: widget.locale,
      onZoneSync: () async {
        final synced = await widget.apiClient.syncSnapshot();
        if (mounted) setState(() => _zones = synced);
      },
      onManualBroadcast: (msg) {
        unawaited(
          _presentBroadcast(
            id: msg.id,
            titleId: msg.titleId,
            titleEn: msg.titleEn,
            bodyId: msg.bodyId,
            bodyEn: msg.bodyEn,
            alertTier: msg.alertTier,
          ),
        );
      },
      onSosStatusUpdate: (update) {
        unawaited(
          _applySosStatusUpdate(
            update.incidentId,
            update.status,
            update.assignedToName,
            update.volunteerNotes,
          ),
        );
      },
    );

    _startBroadcastPolling();
    await _restoreActiveSos();
    _bindLocationStream();
  }

  void _startBroadcastPolling() {
    _broadcastPollTimer?.cancel();
    unawaited(_pollBroadcasts());
    _broadcastPollTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      unawaited(_pollBroadcasts());
    });
  }

  Future<void> _pollBroadcasts() async {
    if (_isPollingBroadcasts) return;
    _isPollingBroadcasts = true;
    try {
      final items = await widget.apiClient.fetchBroadcasts();
      final now = DateTime.now();
      for (final b in items.reversed) {
        if (_seenBroadcastIds.contains(b.id)) continue;
        if (b.sentAt != null && now.difference(b.sentAt!).inMinutes > 15) {
          _seenBroadcastIds.add(b.id);
          await widget.storage.markBroadcastSeen(b.id);
          continue;
        }
        await _presentBroadcast(
          id: b.id,
          titleId: b.titleId,
          titleEn: b.titleEn,
          bodyId: b.bodyId,
          bodyEn: b.bodyEn,
          alertTier: b.alertTier,
        );
      }
    } catch (_) {
      // Safe no-op when offline or unreachable
    } finally {
      _isPollingBroadcasts = false;
    }
  }

  Future<void> _presentBroadcast({
    required String id,
    required String titleId,
    required String titleEn,
    required String bodyId,
    required String bodyEn,
    required String alertTier,
  }) async {
    if (_seenBroadcastIds.contains(id)) return;
    _seenBroadcastIds.add(id);
    await widget.storage.markBroadcastSeen(id);

    final isId = widget.locale == 'id';
    final title = isId ? titleId : titleEn;
    final body = isId ? bodyId : bodyEn;
    final isCritical = alertTier == 'CRITICAL';

    HapticFeedback.heavyImpact();
    unawaited(
      LocalNotificationService.instance.showEmergencyBroadcast(
        id: id,
        title: '${isCritical ? "🚨" : "📢"} $title',
        body: body,
        isCritical: isCritical,
      ),
    );

    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            Icon(
              isCritical ? Icons.campaign : Icons.notifications_active,
              color: isCritical ? HazardColors.critical : HazardColors.advisory,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                title,
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: (isCritical ? HazardColors.critical : HazardColors.advisory).withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(
                  color: (isCritical ? HazardColors.critical : HazardColors.advisory).withValues(alpha: 0.6),
                ),
              ),
              child: Text(
                isId ? 'SIARAN DARURAT BPBD · $alertTier' : 'BPBD EMERGENCY BROADCAST · $alertTier',
                style: TextStyle(
                  color: isCritical ? HazardColors.critical : HazardColors.advisory,
                  fontWeight: FontWeight.w800,
                  fontSize: 11,
                ),
              ),
            ),
            const SizedBox(height: 12),
            Text(body, style: const TextStyle(fontSize: 14, height: 1.45)),
          ],
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            style: FilledButton.styleFrom(
              backgroundColor: isCritical ? HazardColors.critical : HazardColors.advisory,
            ),
            child: const Text('OK'),
          ),
        ],
      ),
    );
  }

  Future<void> _restoreActiveSos() async {
    final active = await widget.storage.getActiveSos();
    if (!mounted) return;
    if (active == null) {
      _sosTrackerTimer?.cancel();
      setState(() {
        _activeSosId = null;
        _activeSosStatus = 'OPEN';
      });
      return;
    }
    setState(() {
      _activeSosId = active['incidentId'];
      _activeSosStatus = active['lastStatus'] ?? 'OPEN';
    });
    _startSosTrackerPolling();
  }

  void _startSosTrackerPolling() {
    _sosTrackerTimer?.cancel();
    if (_activeSosId == null) return;
    _sosTrackerTimer = Timer.periodic(const Duration(seconds: 3), (_) async {
      if (_activeSosId == null) {
        _sosTrackerTimer?.cancel();
        return;
      }
      try {
        final deviceId = await widget.storage.getOrCreateDeviceId();
        final update = await widget.apiClient.fetchSosStatus(_activeSosId!, deviceId);
        if (update == null || !mounted) return;
        await _applySosStatusUpdate(
          _activeSosId!,
          update.status,
          update.assignedToName,
          update.volunteerNotes,
        );
      } catch (_) {}
    });
  }

  Future<void> _applySosStatusUpdate(
    String incidentId,
    String newStatus,
    String? assignedToName,
    String volunteerNotes,
  ) async {
    if (incidentId != _activeSosId) return;
    final changed = newStatus != _activeSosStatus;
    if (!changed) return;

    setState(() => _activeSosStatus = newStatus);
    await widget.storage.saveActiveSos(incidentId, newStatus);

    if (newStatus == 'RESOLVED') {
      _sosTrackerTimer?.cancel();
    }

    if (!mounted) return;
    if (newStatus == 'ACKNOWLEDGED' || newStatus == 'DISPATCHED' || newStatus == 'RESOLVED') {
      HapticFeedback.heavyImpact();
      final isId = widget.locale == 'id';
      final title = newStatus == 'RESOLVED'
          ? (isId ? '✅ Insiden SOS Selesai' : '✅ SOS Incident Resolved')
          : newStatus == 'DISPATCHED'
              ? (isId ? '🚑 Tim Relawan Dikirim!' : '🚑 Volunteers Dispatched!')
              : (isId ? '📋 SOS Dikonfirmasi Petugas' : '📋 SOS Acknowledged');
      final notifBodyParts = <String>[
        isId ? 'Status laporan SOS Anda: $newStatus' : 'Latest status for your SOS: $newStatus',
        if (assignedToName != null && assignedToName.isNotEmpty)
          '${isId ? "Petugas" : "Responder"}: $assignedToName',
        if (volunteerNotes.isNotEmpty) volunteerNotes,
      ];
      unawaited(
        LocalNotificationService.instance.showSosStatusNotification(
          incidentId: incidentId,
          status: newStatus,
          title: title,
          body: notifBodyParts.join(' · '),
        ),
      );

      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(title),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                isId
                    ? 'Status terbaru laporan SOS Anda: $newStatus'
                    : 'Latest status for your SOS report: $newStatus',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              if (assignedToName != null && assignedToName.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text('${isId ? "Petugas" : "Responder"}: $assignedToName'),
              ],
              if (volunteerNotes.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text('${isId ? "Catatan" : "Notes"}: $volunteerNotes'),
              ],
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('OK'),
            ),
          ],
        ),
      );

      if (newStatus == 'RESOLVED') {
        await widget.storage.clearActiveSos();
        if (mounted) {
          setState(() {
            _activeSosId = null;
            _activeSosStatus = 'OPEN';
          });
        }
      }
    }
  }

  void _startSilenceCountdown(DateTime until) {
    _countdownTimer?.cancel();
    setState(() => _silencedUntil = until);
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      final remaining = until.difference(DateTime.now());
      if (remaining.isNegative) {
        _countdownTimer?.cancel();
        if (mounted) {
          setState(() {
            _silencedUntil = null;
            _silenceCountdown = '';
          });
        }
        return;
      }
      final mins = remaining.inMinutes.toString().padLeft(2, '0');
      final secs = (remaining.inSeconds % 60).toString().padLeft(2, '0');
      if (mounted) setState(() => _silenceCountdown = '$mins:$secs');
    });
  }

  void _bindLocationStream() {
    _posSub?.cancel();
    final provider = _demoMode ? _mockGps : (_realGps ??= RealGpsLocationProvider());
    _posSub = provider.positionStream.listen((pt) {
      _handlePosition(pt);
    });
  }

  Future<void> _handlePosition(GeoCoordinate pt, {bool highLandslide = false}) async {
    var landslideFlag = highLandslide || _highLandslide;
    if (!highLandslide &&
        !_demoMode &&
        (_lastGeohazardCheckPos == null ||
            GeofenceEngine.haversineMeters(
                  _lastGeohazardCheckPos!.lat,
                  _lastGeohazardCheckPos!.lng,
                  pt.lat,
                  pt.lng,
                ) >
                500)) {
      _lastGeohazardCheckPos = pt;
      try {
        final cell = await widget.apiClient.checkGeohazardCell(pt.lat, pt.lng);
        landslideFlag = cell?['landslide_level'] == 'Tinggi';
        _highLandslide = landslideFlag;
      } catch (_) {}
    } else if (highLandslide) {
      _highLandslide = true;
    }

    final result = _engine.evaluate(pt, _zones, staticHighLandslide: landslideFlag);
    setState(() {
      _currentPos = pt;
      _eval = result;
    });
    _mapController.move(LatLng(pt.lat, pt.lng), 11);

    if (result.primaryZone != null && result.highestTier != AlertTier.none) {
      final deviceId = await widget.storage.getOrCreateDeviceId();
      await widget.apiClient.postOrQueue(
        '/api/v1/events/breach',
        {
          'device_id': deviceId,
          'hazard_zone_id': result.primaryZone!.id,
          'alert_tier': result.highestTier == AlertTier.critical ? 'CRITICAL' : 'ADVISORY',
          'lat': pt.lat,
          'lng': pt.lng,
          'is_simulated': _demoMode,
          'occurred_at': DateTime.now().toUtc().toIso8601String(),
        },
        const Uuid().v4(),
      );
    }

    if (result.shouldSoundSiren && result.primaryZone != null && !_takeoverOpen && mounted) {
      _takeoverOpen = true;
      await widget.alarmService.triggerCriticalSiren(
        hazardName: result.primaryZone!.name,
        levelLabel: 'LEVEL ${result.primaryZone!.alertLevel}',
      );
      if (!mounted) return;
      var silenced = false;
      await Navigator.push(
        context,
        MaterialPageRoute(
          fullscreenDialog: true,
          builder: (routeCtx) => CriticalTakeoverScreen(
            locale: widget.locale,
            zone: result.primaryZone!,
            distanceMeters: result.primaryDistanceMeters ?? 0,
            onSlideToSilence: () async {
              if (silenced) return;
              silenced = true;
              _engine.silenceZone(result.primaryZone!.id);
              final until = _engine.silencedUntilFor(result.primaryZone!.id);
              if (until != null) _startSilenceCountdown(until);
              await widget.alarmService.stopSiren();
              if (routeCtx.mounted && Navigator.of(routeCtx).canPop()) {
                Navigator.of(routeCtx).pop();
              }
            },
            onOpenGuidelines: () => _openGuidelines(result.primaryZone),
            onTriggerSos: () => _openSos(result.primaryZone),
          ),
        ),
      );
      _takeoverOpen = false;
    }
  }

  IconData _hazardIcon(HazardType type) {
    switch (type) {
      case HazardType.volcano:
      case HazardType.volcanoVen:
        return Icons.volcano;
      case HazardType.earthquake:
        return Icons.crisis_alert;
      case HazardType.landslide:
        return Icons.landslide;
      case HazardType.custom:
        return Icons.warning_amber;
    }
  }

  String _hazardSubtitle(HazardZone z, double distMeters, bool isId) {
    final distKm = (distMeters / 1000).toStringAsFixed(1);
    if (z.hazardType == HazardType.earthquake) {
      final mag = (z.magnitude ?? z.alertLevel / 10).toStringAsFixed(1);
      return 'M $mag · $distKm km';
    }
    if (z.hazardType == HazardType.landslide) {
      return '${isId ? "Longsor" : "Landslide"} · $distKm km';
    }
    return 'Level ${z.alertLevel} · $distKm km';
  }

  void _openGuidelines(HazardZone? zone) {
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => GuidelinesScreen(locale: widget.locale, activeZone: zone)),
    );
  }

  Future<void> _openSos(HazardZone? zone, {String? existingId, String? existingStatus}) async {
    _sosTrackerTimer?.cancel();
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => SosScreen(
          locale: widget.locale,
          currentPos: _currentPos,
          nearestZone: zone,
          storage: widget.storage,
          apiClient: widget.apiClient,
          existingIncidentId: existingId,
          existingStatus: existingStatus,
        ),
      ),
    );
    await _restoreActiveSos();
    if (_activeSosId == null) {
      _sosTrackerTimer?.cancel();
    }
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    _sosTrackerTimer?.cancel();
    _broadcastPollTimer?.cancel();
    _fcmHandler.dispose();
    _posSub?.cancel();
    _connSub?.cancel();
    _mockGps.dispose();
    _realGps?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = AppStrings(widget.locale);
    final isCritical = _eval.highestTier == AlertTier.critical;
    final isAdvisory = _eval.highestTier == AlertTier.advisory;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      endDrawer: DemoSimulatorDrawer(
        locale: widget.locale,
        demoModeEnabled: _demoMode,
        storage: widget.storage,
        onLocaleChange: widget.onLocaleChange,
        themeMode: widget.themeMode,
        onThemeModeChange: widget.onThemeModeChange,
        onToggleDemoMode: (v) {
          setState(() => _demoMode = v);
          _bindLocationStream();
        },
        onTeleport: (lat, lng, {highLandslide = false}) {
          Navigator.pop(context);
          setState(() => _demoMode = true);
          _handlePosition(GeoCoordinate(lat, lng), highLandslide: highLandslide);
        },
      ),
      body: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: LatLng(_currentPos.lat, _currentPos.lng),
              initialZoom: 9.5,
              interactionOptions: const InteractionOptions(
                flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
              ),
              onLongPress: (_, latLng) {
                if (_demoMode) {
                  _handlePosition(GeoCoordinate(latLng.latitude, latLng.longitude));
                }
              },
            ),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.geofencealert.app',
                tileBuilder: isDark ? _darkTileBuilder : null,
              ),
              if (_showWms)
                TileLayer(
                  wmsOptions: WMSTileLayerOptions(
                    baseUrl: 'https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms?',
                    layers: const ['stakeholder_pvmbg:Jabar_Zonasi'],
                    version: '1.1.1',
                    format: 'image/png',
                    transparent: true,
                    otherParameters: const {'tiled': 'true'},
                  ),
                ),
              CircleLayer(
                circles: _zones.where((z) => z.effectiveRadiusM > 0).map((z) {
                  final color = z.alertTier == AlertTier.critical ? HazardColors.critical : HazardColors.advisory;
                  return CircleMarker(
                    point: LatLng(z.lat, z.lng),
                    radius: z.effectiveRadiusM.toDouble(),
                    useRadiusInMeter: true,
                    color: color.withValues(alpha: 0.18),
                    borderColor: color,
                    borderStrokeWidth: 2,
                  );
                }).toList(),
              ),
              MarkerLayer(
                markers: [
                  Marker(
                    point: LatLng(_currentPos.lat, _currentPos.lng),
                    width: 36,
                    height: 36,
                    child: const Icon(Icons.my_location, color: Colors.blueAccent, size: 30),
                  ),
                ],
              ),
            ],
          ),

          // Top Safe / Advisory / Locked Critical Banner
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: isCritical
                                ? HazardColors.critical
                                : (isAdvisory ? HazardColors.advisory : HazardColors.normal),
                            borderRadius: BorderRadius.circular(24),
                            boxShadow: const [BoxShadow(blurRadius: 8, color: Colors.black26)],
                          ),
                          child: Text(
                            isCritical
                                ? (_silenceCountdown.isNotEmpty
                                    ? '⚠️ MASIH DI ZONA BAHAYA · Sirine dijeda $_silenceCountdown'
                                    : '⚠️ ${_eval.primaryZone?.name ?? "CRITICAL"}')
                                : (isAdvisory ? t.advisoryBanner : '🟢 ${t.safeStatusPill}'),
                            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FloatingActionButton.small(
                        heroTag: 'wms_toggle',
                        onPressed: () {
                          final next = !_showWms;
                          setState(() => _showWms = next);
                          if (next) {
                            _mapController.move(const LatLng(-6.9, 107.6), 9.5);
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  t.isId
                                      ? 'Layer WMS PVMBG Jabar_Zonasi aktif (fokus Jawa Barat)'
                                      : 'PVMBG Jabar_Zonasi WMS layer active (West Java)',
                                ),
                                duration: const Duration(seconds: 3),
                              ),
                            );
                          }
                        },
                        child: const Icon(Icons.layers),
                      ),
                      const SizedBox(width: 6),
                      Builder(
                        builder: (ctx) => FloatingActionButton.small(
                          heroTag: 'demo_drawer',
                          onPressed: () => Scaffold.of(ctx).openEndDrawer(),
                          child: const Icon(Icons.science),
                        ),
                      ),
                    ],
                  ),
                  if (isCritical && _silencedUntil != null && _eval.primaryZone != null)
                    Container(
                      margin: const EdgeInsets.only(top: 6),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: HazardColors.criticalDeep,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          TextButton(
                            onPressed: () => widget.alarmService.triggerCriticalSiren(
                              hazardName: _eval.primaryZone!.name,
                              levelLabel: 'LEVEL ${_eval.primaryZone!.alertLevel}',
                            ),
                            child: Text(
                              t.isId ? 'Bunyikan Lagi' : 'Sound Again',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12),
                            ),
                          ),
                          TextButton(
                            onPressed: () => _openGuidelines(_eval.primaryZone),
                            child: Text(
                              t.isId ? 'Panduan' : 'Guidelines',
                              style: const TextStyle(color: Colors.amberAccent, fontWeight: FontWeight.bold, fontSize: 12),
                            ),
                          ),
                        ],
                      ),
                    ),
                  if (_isOffline)
                    Container(
                      margin: const EdgeInsets.only(top: 6),
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(12)),
                      child: Text(t.offlineModeBadge, style: const TextStyle(color: Colors.amber, fontSize: 11)),
                    ),
                  if (_activeSosId != null)
                    GestureDetector(
                      onTap: () => _openSos(
                        _eval.primaryZone,
                        existingId: _activeSosId,
                        existingStatus: _activeSosStatus,
                      ),
                      child: Container(
                        margin: const EdgeInsets.only(top: 6),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                        decoration: BoxDecoration(
                          color: const Color(0xFF0F172A),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: HazardColors.sosBeacon),
                        ),
                        child: Text(
                          t.isId
                              ? '🆘 SOS Aktif · $_activeSosStatus (Ketuk untuk detail)'
                              : '🆘 Active SOS · $_activeSosStatus (Tap for details)',
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),

          // Bottom Nearest Hazards Sheet
          DraggableScrollableSheet(
            initialChildSize: 0.25,
            minChildSize: 0.16,
            maxChildSize: 0.55,
            builder: (_, scrollController) {
              final sortedZones = _zones
                  .map(
                    (z) => (
                      zone: z,
                      distMeters: GeofenceEngine.haversineMeters(_currentPos.lat, _currentPos.lng, z.lat, z.lng),
                    ),
                  )
                  .toList()
                ..sort((a, b) => a.distMeters.compareTo(b.distMeters));

              return Container(
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surface,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
                  boxShadow: const [BoxShadow(blurRadius: 12, color: Colors.black26)],
                ),
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          t.isId ? 'Bahaya Aktif Terdekat' : 'Nearest Active Hazards',
                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                        ),
                        TextButton.icon(
                          onPressed: () => _openGuidelines(_eval.primaryZone),
                          icon: const Icon(Icons.menu_book, size: 18),
                          label: Text(t.isId ? 'Panduan' : 'Guidelines'),
                        ),
                      ],
                    ),
                    ...sortedZones.map((entry) {
                      final z = entry.zone;
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          _hazardIcon(z.hazardType),
                          color: z.alertTier == AlertTier.critical ? HazardColors.critical : HazardColors.advisory,
                        ),
                        title: Text(
                          z.name,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                        ),
                        subtitle: Text(_hazardSubtitle(z, entry.distMeters, t.isId)),
                        onTap: () => _openGuidelines(z),
                      );
                    }),
                  ],
                ),
              );
            },
          ),
        ],
      ),
      floatingActionButton: SizedBox(
        height: 56,
        child: FloatingActionButton.extended(
          heroTag: 'sos_fab',
          backgroundColor: HazardColors.sosBeacon,
          foregroundColor: Colors.white,
          onPressed: () => _openSos(_eval.primaryZone),
          icon: const Icon(Icons.sos),
          label: Text(t.isId ? 'KIRIM SOS' : 'SEND SOS', style: const TextStyle(fontWeight: FontWeight.w900)),
        ),
      ),
    );
  }
}
