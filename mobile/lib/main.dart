import 'package:flutter/material.dart';
import 'core/alarm/alarm_service.dart';
import 'core/network/api_client.dart';
import 'core/storage/local_database.dart';
import 'core/theme/app_theme.dart';
import 'features/map_home/map_home_screen.dart';
import 'features/onboarding/onboarding_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const GeofenceAlertApp());
}

class GeofenceAlertApp extends StatefulWidget {
  const GeofenceAlertApp({super.key});

  @override
  State<GeofenceAlertApp> createState() => _GeofenceAlertAppState();
}

class _GeofenceAlertAppState extends State<GeofenceAlertApp> {
  final _storage = LocalStorageService();
  late final _apiClient = MobileApiClient(storage: _storage);
  final _alarmService = AlarmService();

  bool _loading = true;
  bool _onboarded = false;
  String _locale = 'id';
  ThemeMode _themeMode = ThemeMode.dark;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _storage.getOrCreateDeviceId();
    final onboarded = await _storage.isOnboarded();
    final locale = await _storage.getLocale();
    final themeStr = await _storage.getThemeMode();
    if (!mounted) return;
    setState(() {
      _onboarded = onboarded;
      _locale = locale;
      _themeMode = themeStr == 'light'
          ? ThemeMode.light
          : (themeStr == 'system' ? ThemeMode.system : ThemeMode.dark);
      _loading = false;
    });
  }

  Future<void> _updateThemeMode(ThemeMode mode) async {
    final modeStr = mode == ThemeMode.light ? 'light' : (mode == ThemeMode.system ? 'system' : 'dark');
    await _storage.setThemeMode(modeStr);
    if (mounted) {
      setState(() => _themeMode = mode);
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'GEOFENCE-ALERT',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: _themeMode,
      home: _loading
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : (_onboarded
              ? MapHomeScreen(
                  locale: _locale,
                  onLocaleChange: (l) async {
                    await _storage.setLocale(l);
                    setState(() => _locale = l);
                  },
                  themeMode: _themeMode,
                  onThemeModeChange: _updateThemeMode,
                  storage: _storage,
                  apiClient: _apiClient,
                  alarmService: _alarmService,
                )
              : OnboardingScreen(
                  locale: _locale,
                  onLocaleChange: (l) async {
                    await _storage.setLocale(l);
                    setState(() => _locale = l);
                  },
                  themeMode: _themeMode,
                  onThemeModeChange: _updateThemeMode,
                  alarmService: _alarmService,
                  onComplete: () async {
                    await _storage.setOnboarded(true);
                    setState(() => _onboarded = true);
                  },
                )),
    );
  }
}
