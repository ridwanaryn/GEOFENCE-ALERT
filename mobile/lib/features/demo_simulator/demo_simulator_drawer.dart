import 'package:flutter/material.dart';
import '../../core/models/hazard_models.dart';
import '../../core/storage/local_database.dart';

class DemoSimulatorDrawer extends StatefulWidget {
  final String locale;
  final bool demoModeEnabled;
  final ValueChanged<bool> onToggleDemoMode;
  final void Function(double lat, double lng, {bool highLandslide}) onTeleport;
  final ValueChanged<String> onLocaleChange;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode> onThemeModeChange;
  final LocalStorageService storage;

  const DemoSimulatorDrawer({
    super.key,
    required this.locale,
    required this.demoModeEnabled,
    required this.onToggleDemoMode,
    required this.onTeleport,
    required this.onLocaleChange,
    required this.themeMode,
    required this.onThemeModeChange,
    required this.storage,
  });

  @override
  State<DemoSimulatorDrawer> createState() => _DemoSimulatorDrawerState();
}

class _DemoSimulatorDrawerState extends State<DemoSimulatorDrawer> {
  final _latCtrl = TextEditingController(text: '-7.5680');
  final _lngCtrl = TextEditingController(text: '110.4457');
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _bloodCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    widget.storage.getSosProfile().then((p) {
      if (!mounted) return;
      _nameCtrl.text = p.name;
      _phoneCtrl.text = p.phone;
      _bloodCtrl.text = p.bloodType;
    });
  }

  @override
  void dispose() {
    _latCtrl.dispose();
    _lngCtrl.dispose();
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _bloodCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isId = widget.locale == 'id';
    final keyboardInset = MediaQuery.viewInsetsOf(context).bottom;
    final effectiveTheme = widget.themeMode == ThemeMode.system
        ? (Theme.of(context).brightness == Brightness.dark ? ThemeMode.dark : ThemeMode.light)
        : widget.themeMode;
    return Drawer(
      child: AnimatedPadding(
        padding: EdgeInsets.only(bottom: keyboardInset),
        duration: const Duration(milliseconds: 150),
        curve: Curves.easeOut,
        child: SafeArea(
          child: ListView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            children: [
            Text(
              isId ? 'Pengaturan & Simulator Demo' : 'Settings & Demo Simulator',
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(isId ? 'Bahasa' : 'Language'),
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
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(isId ? 'Tema' : 'Theme'),
                SegmentedButton<ThemeMode>(
                  showSelectedIcon: false,
                  segments: [
                    ButtonSegment(
                      value: ThemeMode.light,
                      icon: const Icon(Icons.light_mode, size: 16),
                      label: Text(isId ? 'Terang' : 'Light'),
                    ),
                    ButtonSegment(
                      value: ThemeMode.dark,
                      icon: const Icon(Icons.dark_mode, size: 16),
                      label: Text(isId ? 'Gelap' : 'Dark'),
                    ),
                  ],
                  selected: {effectiveTheme},
                  onSelectionChanged: (s) => widget.onThemeModeChange(s.first),
                ),
              ],
            ),
            const Divider(height: 24),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(isId ? '🧪 Gunakan Lokasi Simulasi' : '🧪 Enable Demo GPS Simulator'),
              value: widget.demoModeEnabled,
              onChanged: widget.onToggleDemoMode,
            ),
            const SizedBox(height: 8),
            _ScenarioBtn(
              label: '🌋 Merapi (3.2 km — Level IV Awas)',
              onTap: () => widget.onTeleport(-7.569, 110.4457),
            ),
            _ScenarioBtn(
              label: '🌋 Semeru (Aktif VEN Erupsi — 6 km)',
              onTap: () => widget.onTeleport(-8.162, 112.92),
            ),
            _ScenarioBtn(
              label: '📉 Gempa M 6.2 Bantul (20 km)',
              onTap: () => widget.onTeleport(-7.82, 110.35),
            ),
            _ScenarioBtn(
              label: '⛰️ Majalengka (Zona Longsor Tinggi)',
              onTap: () => widget.onTeleport(-6.836, 108.227, highLandslide: true),
            ),
            _ScenarioBtn(
              label: '🟢 Lokasi Aman (Bandung · Reset)',
              onTap: () => widget.onTeleport(-6.9175, 107.6191),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _latCtrl,
                    keyboardType: const TextInputType.numberWithOptions(signed: true, decimal: true),
                    textInputAction: TextInputAction.next,
                    scrollPadding: const EdgeInsets.only(bottom: 100),
                    decoration: const InputDecoration(labelText: 'Lat', border: OutlineInputBorder()),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _lngCtrl,
                    keyboardType: const TextInputType.numberWithOptions(signed: true, decimal: true),
                    textInputAction: TextInputAction.done,
                    scrollPadding: const EdgeInsets.only(bottom: 100),
                    decoration: const InputDecoration(labelText: 'Lng', border: OutlineInputBorder()),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: () {
                final lat = double.tryParse(_latCtrl.text);
                final lng = double.tryParse(_lngCtrl.text);
                if (lat != null && lng != null) widget.onTeleport(lat, lng);
              },
              child: Text(isId ? 'Teleport Koordinat Kustom' : 'Teleport Custom Coordinates'),
            ),
            const Divider(height: 28),
            Text(
              isId ? 'Profil SOS Opsional (Lokal)' : 'Optional SOS Profile (Local)',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _nameCtrl,
              textInputAction: TextInputAction.next,
              scrollPadding: const EdgeInsets.only(bottom: 120),
              decoration: InputDecoration(labelText: isId ? 'Nama' : 'Name'),
            ),
            TextField(
              controller: _phoneCtrl,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              scrollPadding: const EdgeInsets.only(bottom: 120),
              decoration: InputDecoration(labelText: isId ? 'No. HP' : 'Phone'),
            ),
            TextField(
              controller: _bloodCtrl,
              textInputAction: TextInputAction.done,
              scrollPadding: const EdgeInsets.only(bottom: 120),
              decoration: InputDecoration(labelText: isId ? 'Gol. Darah' : 'Blood Type'),
            ),
            const SizedBox(height: 10),
            OutlinedButton(
              onPressed: () async {
                FocusScope.of(context).unfocus();
                await widget.storage.saveSosProfile(
                  SosProfile(name: _nameCtrl.text, phone: _phoneCtrl.text, bloodType: _bloodCtrl.text),
                );
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(isId ? 'Profil SOS disimpan lokal' : 'SOS profile saved locally')),
                  );
                }
              },
              child: Text(isId ? 'Simpan Profil SOS' : 'Save SOS Profile'),
            ),
          ],
          ),
        ),
      ),
    );
  }
}

class _ScenarioBtn extends StatelessWidget {
  final String label;
  final VoidCallback onTap;
  const _ScenarioBtn({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: OutlinedButton(
        onPressed: onTap,
        style: OutlinedButton.styleFrom(alignment: Alignment.centerLeft),
        child: Text(label, style: const TextStyle(fontSize: 13)),
      ),
    );
  }
}
