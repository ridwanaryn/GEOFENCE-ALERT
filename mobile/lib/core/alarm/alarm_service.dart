import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class AlarmService {
  static const MethodChannel _channel = MethodChannel('com.geofencealert/alarm');

  Future<void> triggerCriticalSiren({
    required String hazardName,
    required String levelLabel,
  }) async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('triggerCriticalSiren', {
        'hazardName': hazardName,
        'levelLabel': levelLabel,
      });
    } on MissingPluginException {
      // Safe no-op in widget/unit test or unsupported desktop host
    } on PlatformException {
      // Safe no-op on platforms without native bridge
    }
  }

  Future<void> stopSiren() async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('stopSiren');
    } on MissingPluginException {
    } on PlatformException {}
  }

  Future<void> testAlarmSound() async {
    if (kIsWeb) return;
    try {
      await _channel.invokeMethod('testAlarmSound');
    } on MissingPluginException {
    } on PlatformException {}
  }
}
