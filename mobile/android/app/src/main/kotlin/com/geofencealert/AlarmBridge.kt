package com.geofencealert

/**
 * Android Native Alarm Bridge (MethodChannel: com.geofencealert/alarm).
 * TODO (EXECUTION.md Phase 5):
 * - Play bundled siren via AudioAttributes.USAGE_ALARM (STREAM_ALARM) bypassing Silent/DND.
 * - Save/restore original alarm volume via AudioManager.
 * - Launch FullScreenIntent wakeup notification on channel `critical_hazard_alarm`.
 */
class AlarmBridge {
    companion object {
        const val CHANNEL_NAME = "com.geofencealert/alarm"
    }
}
