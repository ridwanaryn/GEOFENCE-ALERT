import 'package:flutter/services.dart';

class AlarmService {
  static const MethodChannel _channel = MethodChannel('com.geofencealert/alarm');

  Future<void> triggerCriticalSiren({
    required String hazardName,
    required String levelLabel,
  }) async {
    try {
      await _channel.invokeMethod('triggerCriticalSiren', {
        'hazardName': hazardName,
        'levelLabel': levelLabel,
      });
    } on MissingPluginException {
      // Safe no-op in widget/unit test or unsupported desktop host
    }
  }

  Future<void> stopSiren() async {
    try {
      await _channel.invokeMethod('stopSiren');
    } on MissingPluginException {}
  }

  Future<void> testAlarmSound() async {
    try {
      await _channel.invokeMethod('testAlarmSound');
    } on MissingPluginException {}
  }
}
