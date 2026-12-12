import AVFoundation
import Flutter
import Foundation
import UserNotifications

/// iOS Native Alarm Bridge (MethodChannel: com.geofencealert/alarm).
/// Uses Apple Critical Alerts (`com.apple.developer.usernotifications.critical-alerts`) when entitled,
/// with automatic `.timeSensitive` + foreground `AVAudioSession.Category.playback` fallback for prototype builds.
final class AlarmBridge {
    static let channelName = "com.geofencealert/alarm"
    private var audioPlayer: AVAudioPlayer?

    func register(with messenger: FlutterBinaryMessenger) {
        let channel = FlutterMethodChannel(name: AlarmBridge.channelName, binaryMessenger: messenger)
        channel.setMethodCallHandler { [weak self] call, result in
            switch call.method {
            case "triggerCriticalSiren":
                let args = call.arguments as? [String: Any]
                let hazardName = (args?["hazardName"] as? String) ?? "Bahaya Kritis"
                let levelLabel = (args?["levelLabel"] as? String) ?? "AWAS"
                self?.startForegroundPlaybackFallback(loop: true)
                self?.scheduleCriticalOrTimeSensitiveNotification(hazardName: hazardName, levelLabel: levelLabel)
                result(true)
            case "testAlarmSound":
                self?.startForegroundPlaybackFallback(loop: false)
                result(true)
            case "stopSiren":
                self?.stopSiren()
                result(true)
            default:
                result(FlutterMethodNotImplemented)
            }
        }
    }

    private func startForegroundPlaybackFallback(loop: Bool) {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.duckOthers])
            try session.setActive(true)
            if let url = Bundle.main.url(forResource: "siren_critical", withExtension: "caf") {
                audioPlayer = try AVAudioPlayer(contentsOf: url)
                audioPlayer?.numberOfLoops = loop ? -1 : 0
                audioPlayer?.volume = 1.0
                audioPlayer?.play()
            } else {
                AudioServicesPlaySystemSound(1005)
            }
        } catch {
            AudioServicesPlaySystemSound(1005)
        }
    }

    private func scheduleCriticalOrTimeSensitiveNotification(hazardName: String, levelLabel: String) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            let content = UNMutableNotificationContent()
            content.title = "🚨 \(levelLabel): \(hazardName)"
            content.body = "Segera menjauh dari radius bahaya dan ikuti panduan Badan Geologi."

            if #available(iOS 15.0, *) {
                content.interruptionLevel = settings.criticalAlertSetting == .enabled ? .critical : .timeSensitive
            }
            if settings.criticalAlertSetting == .enabled {
                content.sound = UNNotificationSound.defaultCriticalSound(withAudioVolume: 1.0)
            } else {
                content.sound = .default
            }

            let req = UNNotificationRequest(identifier: "critical_hazard_alarm", content: content, trigger: nil)
            center.add(req, withCompletionHandler: nil)
        }
    }

    private func stopSiren() {
        audioPlayer?.stop()
        audioPlayer = nil
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["critical_hazard_alarm"])
    }
}
