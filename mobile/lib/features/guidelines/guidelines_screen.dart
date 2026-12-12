import 'package:flutter/material.dart';
import '../../core/models/hazard_models.dart';
import '../../core/storage/local_database.dart';
import '../../core/theme/app_theme.dart';

class GuidelinesScreen extends StatefulWidget {
  final String locale;
  final HazardZone? activeZone;

  const GuidelinesScreen({super.key, required this.locale, this.activeZone});

  @override
  State<GuidelinesScreen> createState() => _GuidelinesScreenState();
}

class _GuidelinesScreenState extends State<GuidelinesScreen> {
  final _guidelines = LocalStorageService.bundledGuidelines();
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final isId = widget.locale == 'id';
    final current = _guidelines[_tab];
    final dos = isId ? current.dosId : current.dosEn;
    final donts = isId ? current.dontsId : current.dontsEn;

    return Scaffold(
      appBar: AppBar(
        title: Text(isId ? 'Panduan Badan Geologi' : 'Badan Geologi Guidelines'),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: HazardColors.normal.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              isId
                  ? 'Sumber Resmi: ${current.sourceLabel} · Tersedia Offline'
                  : 'Official Source: ${current.sourceLabel} · Available Offline',
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
            ),
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: List.generate(_guidelines.length, (i) {
                final g = _guidelines[i];
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(isId ? g.titleId : g.titleEn),
                    selected: _tab == i,
                    onSelected: (_) => setState(() => _tab = i),
                  ),
                );
              }),
            ),
          ),
          if (widget.activeZone != null) ...[
            const SizedBox(height: 16),
            Card(
              color: HazardColors.critical.withValues(alpha: 0.12),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.activeZone!.name,
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      isId ? widget.activeZone!.rekomendasiId : widget.activeZone!.rekomendasiEn,
                      style: const TextStyle(height: 1.5),
                    ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 16),
          _BulletCard(
            title: isId ? 'YANG HARUS DILAKUKAN (DO)' : 'WHAT TO DO',
            color: HazardColors.normal,
            items: dos,
          ),
          const SizedBox(height: 12),
          _BulletCard(
            title: isId ? 'YANG DILARANG (DON\'T)' : 'WHAT TO AVOID',
            color: HazardColors.critical,
            items: donts,
          ),
        ],
      ),
    );
  }
}

class _BulletCard extends StatelessWidget {
  final String title;
  final Color color;
  final List<String> items;

  const _BulletCard({required this.title, required this.color, required this.items});

  @override
  Widget build(BuildContext context) {
    return Card(
      shape: RoundedRectangleBorder(
        side: BorderSide(color: color.withValues(alpha: 0.45)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 13)),
            const SizedBox(height: 8),
            ...items.map(
              (item) => Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('• ', style: TextStyle(color: color, fontWeight: FontWeight.bold)),
                    Expanded(child: Text(item, style: const TextStyle(fontSize: 14, height: 1.45))),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
