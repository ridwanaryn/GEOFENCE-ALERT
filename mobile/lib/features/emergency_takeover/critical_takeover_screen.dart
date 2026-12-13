import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../core/models/hazard_models.dart';
import '../../core/theme/app_theme.dart';
import '../../l10n/app_localizations.dart';

class CriticalTakeoverScreen extends StatelessWidget {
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
  Widget build(BuildContext context) {
    final t = AppStrings(locale);
    final distKm = (distanceMeters / 1000).toStringAsFixed(2);
    final safeKm = (zone.effectiveRadiusM / 1000).toStringAsFixed(2);
    final advice = t.isId ? zone.rekomendasiId : zone.rekomendasiEn;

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
                      t.isId ? 'LEVEL ${zone.alertLevel} · SIRINE AKTIF' : 'LEVEL ${zone.alertLevel} · SIREN ACTIVE',
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  zone.name.toUpperCase(),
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
                            advice.isNotEmpty ? advice : zone.officialSummary,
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
                    onPressed: onOpenGuidelines,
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
                    onPressed: onTriggerSos,
                    style: FilledButton.styleFrom(backgroundColor: HazardColors.sosBeacon),
                    child: Text(
                      '🆘 ${t.sosButton}',
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                _SlideToSilenceBar(
                  label: t.slideToSilence,
                  confirmedLabel: t.isId ? 'Sirine dimatikan' : 'Siren silenced',
                  onConfirmed: onSlideToSilence,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SlideToSilenceBar extends StatefulWidget {
  final String label;
  final String confirmedLabel;
  final VoidCallback onConfirmed;

  const _SlideToSilenceBar({
    required this.label,
    required this.confirmedLabel,
    required this.onConfirmed,
  });

  @override
  State<_SlideToSilenceBar> createState() => _SlideToSilenceBarState();
}

class _SlideToSilenceBarState extends State<_SlideToSilenceBar> with TickerProviderStateMixin {
  static const double _trackHeight = 64.0;
  static const double _trackPadding = 6.0;
  static const double _thumbSize = 52.0;

  double _progress = 0.0;
  bool _confirmed = false;
  bool _passedMidpoint = false;

  late final AnimationController _resetCtrl;
  Animation<double>? _resetAnim;
  late final AnimationController _pulseCtrl;

  @override
  void initState() {
    super.initState();
    _resetCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 220))
      ..addListener(() {
        if (!mounted || _confirmed || _resetAnim == null) return;
        setState(() => _progress = _resetAnim!.value);
      });
    _pulseCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400))
      ..repeat(reverse: true);
  }

  @override
  void dispose() {
    _resetCtrl.dispose();
    _pulseCtrl.dispose();
    super.dispose();
  }

  void _confirm() {
    if (_confirmed) return;
    _resetCtrl.stop();
    _pulseCtrl.stop();
    setState(() {
      _confirmed = true;
      _progress = 1.0;
    });
    HapticFeedback.heavyImpact();
    widget.onConfirmed();
  }

  void _springBack() {
    _passedMidpoint = false;
    _resetAnim = Tween<double>(begin: _progress, end: 0.0).animate(
      CurvedAnimation(parent: _resetCtrl, curve: Curves.easeOutCubic),
    );
    _resetCtrl.forward(from: 0.0);
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final maxDrag = (constraints.maxWidth - _thumbSize - _trackPadding * 2).clamp(1.0, double.infinity);
        final thumbLeft = _trackPadding + (_progress * maxDrag);
        final fillWidth = (thumbLeft + _thumbSize + _trackPadding).clamp(0.0, constraints.maxWidth);
        final labelFade = _confirmed ? 1.0 : (1.0 - _progress * 1.45).clamp(0.0, 1.0);

        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onHorizontalDragStart: (_) {
            if (_confirmed) return;
            _resetCtrl.stop();
          },
          onHorizontalDragUpdate: (details) {
            if (_confirmed) return;
            final next = (_progress + details.delta.dx / maxDrag).clamp(0.0, 1.0);
            if (!_passedMidpoint && next >= 0.5) {
              _passedMidpoint = true;
              HapticFeedback.selectionClick();
            }
            if (next >= 0.88) {
              _confirm();
              return;
            }
            setState(() => _progress = next);
          },
          onHorizontalDragEnd: (_) {
            if (_confirmed) return;
            if (_progress >= 0.82) {
              _confirm();
            } else {
              _springBack();
            }
          },
          onHorizontalDragCancel: () {
            if (!_confirmed) _springBack();
          },
          child: SizedBox(
            height: _trackHeight,
            child: Container(
              decoration: BoxDecoration(
                color: const Color(0xFF1A0709).withValues(alpha: 0.72),
                borderRadius: BorderRadius.circular(32),
                border: Border.all(
                  color: _confirmed ? HazardColors.normal : Colors.white.withValues(alpha: 0.30),
                  width: 1.5,
                ),
                boxShadow: const [
                  BoxShadow(
                    color: Colors.black38,
                    blurRadius: 12,
                    offset: Offset(0, 4),
                  ),
                ],
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(31),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    Positioned(
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: fillWidth,
                      child: Container(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(32),
                          gradient: LinearGradient(
                            colors: _confirmed
                                ? [
                                    HazardColors.normal.withValues(alpha: 0.55),
                                    HazardColors.normal.withValues(alpha: 0.85),
                                  ]
                                : [
                                    Colors.white.withValues(alpha: 0.24),
                                    HazardColors.critical.withValues(alpha: 0.55),
                                  ],
                          ),
                        ),
                      ),
                    ),
                    Positioned.fill(
                      child: Padding(
                        padding: EdgeInsets.only(
                          left: _confirmed ? 20 : _thumbSize + 14,
                          right: _confirmed ? _thumbSize + 14 : 18,
                        ),
                        child: AnimatedBuilder(
                          animation: _pulseCtrl,
                          builder: (context, _) {
                            final pulseOpacity = _confirmed ? 1.0 : (0.65 + 0.35 * _pulseCtrl.value);
                            return Opacity(
                              opacity: (labelFade * pulseOpacity).clamp(0.0, 1.0),
                              child: Center(
                                child: _confirmed
                                    ? Text(
                                        widget.confirmedLabel,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontWeight: FontWeight.w800,
                                          fontSize: 15,
                                          letterSpacing: 0.2,
                                        ),
                                      )
                                    : Row(
                                        mainAxisAlignment: MainAxisAlignment.center,
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Flexible(
                                            child: Text(
                                              widget.label,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                color: Colors.white,
                                                fontWeight: FontWeight.w700,
                                                fontSize: 14,
                                                letterSpacing: 0.2,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 4),
                                          Icon(
                                            Icons.chevron_right_rounded,
                                            size: 18,
                                            color: Colors.white.withValues(alpha: 0.75),
                                          ),
                                        ],
                                      ),
                              ),
                            );
                          },
                        ),
                      ),
                    ),
                    Positioned(
                      left: thumbLeft,
                      top: _trackPadding,
                      child: Container(
                        width: _thumbSize,
                        height: _thumbSize,
                        decoration: const BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black38,
                              blurRadius: 10,
                              offset: Offset(0, 3),
                            ),
                          ],
                        ),
                        child: Center(
                          child: AnimatedSwitcher(
                            duration: const Duration(milliseconds: 180),
                            child: _confirmed
                                ? const Icon(
                                    Icons.volume_off_rounded,
                                    key: ValueKey('silenced'),
                                    size: 24,
                                    color: HazardColors.normal,
                                  )
                                : const Icon(
                                    Icons.chevron_right_rounded,
                                    key: ValueKey('chevron'),
                                    size: 32,
                                    color: HazardColors.criticalDeep,
                                  ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
