class AppStrings {
  final String locale;
  const AppStrings(this.locale);

  bool get isId => locale == 'id';

  String get safeStatusPill => isId ? 'AMAN · Pemantauan Aktif' : 'SAFE · Monitoring Active';
  String get offlineModeBadge =>
      isId ? 'Mode Offline · Geofence Lokal Aktif' : 'Offline Mode · Local Geofence Active';
  String get advisoryBanner =>
      isId ? 'WASPADA · Anda berada di zona rawan' : 'ADVISORY · You are in a hazard-prone zone';
  String get criticalTakeoverTitle =>
      isId ? 'BAHAYA KRITIS · SEGERA MENJAUH' : 'CRITICAL DANGER · EVACUATE ZONE';
  String get slideToSilence => isId ? 'Geser untuk matikan sirine' : 'Slide to silence siren';
  String get guidelinesCta =>
      isId ? 'Panduan Keselamatan Badan Geologi' : 'Badan Geologi Safety Guidelines';
  String get sosButton => isId ? 'KIRIM SOS DARURAT' : 'SEND EMERGENCY SOS';
  String get sosCountdown => isId
      ? 'Mengirim SOS dalam 3 detik... Ketuk untuk batal'
      : 'Sending SOS in 3s... Tap to cancel';
  String get offlineOutboxNotice => isId
      ? 'Tersimpan Offline · Akan dikirim saat sinyal kembali'
      : 'Saved Offline · Will send when signal returns';
  String get backgroundGpsPrompt => isId
      ? 'Izinkan lokasi "Selalu Izinkan" agar peringatan berbunyi meski layar mati.'
      : 'Allow "Always" location so alarms trigger even when screen is off.';
  String get silentModeBypassPrompt => isId
      ? 'Izinkan alarm darurat berbunyi meski ponsel dalam mode Senyap / Jangan Ganggu.'
      : 'Allow emergency alarms to sound even in Silent / Do Not Disturb mode.';
  String get testAlarmButton =>
      isId ? '🔊 Uji Suara Alarm (Cek Mode Senyap)' : '🔊 Test Alarm Sound (Silent-Mode Check)';
}
