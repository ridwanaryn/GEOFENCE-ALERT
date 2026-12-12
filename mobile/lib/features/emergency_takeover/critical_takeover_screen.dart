import 'package:flutter/material.dart';
import '../../core/models/hazard_models.dart';
import '../../core/theme/app_theme.dart';
import '../../l10n/app_localizations.dart';

class CriticalTakeoverScreen extends StatefulWidget {
  final String locale;
  final HazardZone zone;
  final double distanceMeters;
  final VoidCallback onSlideToSilence;
  final VoidCallback onOpenGuidelines;
  final VoidCallback onTriggerSos;

  const CriticalTakeoverScreen({
    super.key,
    required this.locale,
    required this.zone,
    required this.distanceMeters,
    required this.onSlideToSilence,
    required this.onOpenGuidelines,
    required this.onTriggerSos,
  });

  @override
  State<CriticalTakeoverScreen> createState() => _CriticalTakeoverScreenState();
}

class _CriticalTakeoverScreenState extends State<CriticalTakeoverScreen> {
  double _sliderValue = 0.0;

  @override
  Widget build(BuildContext context) {
    final t = AppStrings(widget.locale);
    final distKm = (widget.distanceMeters / 1000).toStringAsFixed(2);
    final safeKm = (widget.zone.effectiveRadiusM / 1000).toStringAsFixed(2);
    final advice = t.isId ? widget.zone.rekomendasiId : widget.zone.rekomendasiEn;

    return Scaffold(
      backgroundColor: HazardColors.criticalDeep,
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [HazardColors.critical, HazardColors.criticalDeep],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '🚨 ${t.criticalTakeoverTitle}',
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 12),
                Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                    decoration: BoxDecoration(
                      color: Colors.black38,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: Colors.white70),
                    ),
                    child: Text(
                      'LEVEL ${widget.zone.alertLevel} · SIREN ACTIVE',
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  widget.zone.name.toUpperCase(),
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: Colors.white54),
                  ),
                  child: Column(
                    children: [
                      Text(
                        '${t.isId ? "JARAK ANDA" : "YOUR DISTANCE"}: $distKm km',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          fontFamily: 'JetBrains Mono',
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${t.isId ? "BATAS AMAN" : "SAFE THRESHOLD"}: > $safeKm km',
                        style: const TextStyle(
                          color: Colors.white70,
                          fontSize: 14,
                          fontFamily: 'JetBrains Mono',
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.black26,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: SingleChildScrollView(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            t.isId ? 'INSTRUKSI RESMI BADAN GEOLOGI:' : 'OFFICIAL BADAN GEOLOGI GUIDANCE:',
                            style: const TextStyle(color: Colors.white70, fontSize: 12, fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            advice.isNotEmpty ? advice : widget.zone.officialSummary,
                            style: const TextStyle(color: Colors.white, fontSize: 15, height: 1.5),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                SizedBox(
                  height: 56,
                  child: OutlinedButton(
                    onPressed: widget.onOpenGuidelines,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.white,
                      side: const BorderSide(color: Colors.white, width: 2),
                    ),
                    child: Text(t.guidelinesCta, style: const TextStyle(fontWeight: FontWeight.w700)),
                  ),
                ),
                const SizedBox(height: 10),
                SizedBox(
                  height: 56,
                  child: FilledButton(
                    onPressed: widget.onTriggerSos,
                    style: FilledButton.styleFrom(backgroundColor: HazardColors.sosBeacon),
                    child: Text(
                      '🆘 ${t.sosButton}',
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  height: 60,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  decoration: BoxDecoration(
                    color: Colors.black45,
                    borderRadius: BorderRadius.circular(30),
                    border: Border.all(color: Colors.white70),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Slider(
                          value: _sliderValue,
                          activeColor: Colors.white,
                          inactiveColor: Colors.white30,
                          onChanged: (v) {
                            setState(() => _sliderValue = v);
                            if (v >= 0.92) {
                              widget.onSlideToSilence();
                            }
                          },
                        ),
                      ),
                      Text(
                        t.slideToSilence,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
