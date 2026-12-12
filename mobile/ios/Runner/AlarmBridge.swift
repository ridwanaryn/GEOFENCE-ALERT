import Foundation

/// iOS Native Alarm Bridge (MethodChannel: com.geofencealert/alarm).
/// TODO (EXECUTION.md Phase 5):
/// - Use Apple Critical Alerts (`com.apple.developer.usernotifications.critical-alerts`) when entitled.
/// - Fallback to `.timeSensitive` + foreground `AVAudioSession` `.playback` category for dev/hackathon builds.
final class AlarmBridge {
    static let channelName = "com.geofencealert/alarm"
}
