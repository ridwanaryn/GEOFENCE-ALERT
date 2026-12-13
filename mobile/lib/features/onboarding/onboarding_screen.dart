import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../../core/alarm/alarm_service.dart';
import '../../l10n/app_localizations.dart';

class OnboardingScreen extends StatefulWidget {
  final String locale;
  final ValueChanged<String> onLocaleChange;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChange;
  final VoidCallback onComplete;
  final AlarmService alarmService;

  const OnboardingScreen({
    super.key,
    required this.locale,
    required this.onLocaleChange,
    required this.themeMode,
    required this.onThemeModeChange,
    required this.onComplete,
    required this.alarmService,
  });

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _controller = PageController();
  int _page = 0;

  @override
  Widget build(BuildContext context) {
    final t = AppStrings(widget.locale);
    final isDark = widget.themeMode == ThemeMode.system
        ? Theme.of(context).brightness == Brightness.dark
        : widget.themeMode == ThemeMode.dark;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'GEOFENCE-ALERT',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        tooltip: t.isId ? 'Ubah Tema' : 'Toggle Theme',
                        onPressed: () => widget.onThemeModeChange(isDark ? ThemeMode.light : ThemeMode.dark),
                        icon: Icon(isDark ? Icons.light_mode : Icons.dark_mode),
                      ),
                      const SizedBox(width: 4),
                      SegmentedButton<String>(
                        segments: const [
                          ButtonSegment(value: 'id', label: Text('ID')),
                          ButtonSegment(value: 'en', label: Text('EN')),
                        ],
                        selected: {widget.locale},
                        onSelectionChanged: (s) => widget.onLocaleChange(s.first),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Expanded(
              child: PageView(
                controller: _controller,
                onPageChanged: (i) => setState(() => _page = i),
                children: [
                  _StepCard(
                    icon: Icons.shield_outlined,
                    title: t.isId ? 'Perlindungan Tanpa Login' : 'Zero-Login Protection',
                    body: t.isId
                        ? 'Aplikasi mengevaluasi zona bahaya MAGMA & BMKG secara lokal di ponsel Anda (bekerja offline). Lokasi tidak dikirim ke server kecuali Anda memasuki zona bahaya atau menekan SOS.'
                        : 'Hazard zones from MAGMA & BMKG are evaluated locally on your device (works offline). Your GPS stays private unless you enter a danger zone or press SOS.',
                  ),
                  _StepCard(
                    icon: Icons.my_location,
                    title: t.isId ? 'Izin Lokasi Latar Belakang' : 'Background Location Access',
                    body: t.backgroundGpsPrompt,
                    actionLabel: t.isId ? 'Minta Izin Lokasi' : 'Grant Location Permission',
                    onAction: () async {
                      await Geolocator.requestPermission();
                    },
                  ),
                  _StepCard(
                    icon: Icons.notifications_active,
                    title: t.isId ? 'Sirine Mode Senyap' : 'Silent-Mode Bypass Alarm',
                    body: t.silentModeBypassPrompt,
                    actionLabel: t.testAlarmButton,
                    onAction: () => widget.alarmService.testAlarmSound(),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(20),
              child: SizedBox(
                width: double.infinity,
                height: 56,
                child: FilledButton(
                  onPressed: () {
                    if (_page < 2) {
                      _controller.nextPage(
                        duration: const Duration(milliseconds: 250),
                        curve: Curves.easeOut,
                      );
                    } else {
                      widget.onComplete();
                    }
                  },
                  child: Text(
                    _page < 2
                        ? (t.isId ? 'Lanjutkan' : 'Continue')
                        : (t.isId ? 'Mulai Pemantauan' : 'Start Monitoring'),
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StepCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String body;
  final String? actionLabel;
  final VoidCallback? onAction;

  const _StepCard({
    required this.icon,
    required this.title,
    required this.body,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          CircleAvatar(
            radius: 44,
            backgroundColor: Colors.red.withValues(alpha: 0.14),
            child: Icon(icon, size: 42, color: Colors.red),
          ),
          const SizedBox(height: 24),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          const SizedBox(height: 12),
          Text(body, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, height: 1.5)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 24),
            OutlinedButton(
              onPressed: onAction,
              style: OutlinedButton.styleFrom(minimumSize: const Size(220, 48)),
              child: Text(actionLabel!),
            ),
          ],
        ],
      ),
    );
  }
}
