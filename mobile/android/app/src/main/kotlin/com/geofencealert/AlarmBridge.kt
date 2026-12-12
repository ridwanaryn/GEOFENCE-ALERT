package com.geofencealert

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.core.app.NotificationCompat
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Android Native Alarm Bridge (MethodChannel: com.geofencealert/alarm).
 * Routes critical sirens through STREAM_ALARM (AudioAttributes.USAGE_ALARM)
 * to bypass Silent/DND mode and raises FullScreenIntent wakeup notifications.
 */
class AlarmBridge(private val context: Context) {
    companion object {
        const val CHANNEL_NAME = "com.geofencealert/alarm"
        const val ALARM_NOTIFICATION_CHANNEL = "critical_hazard_alarm"
        const val ALARM_NOTIFICATION_ID = 9110
    }

    private var mediaPlayer: MediaPlayer? = null
    private var previousAlarmVolume: Int? = null

    fun registerWith(flutterEngine: FlutterEngine) {
        ensureNotificationChannel()
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL_NAME)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "triggerCriticalSiren" -> {
                        val hazardName = call.argument<String>("hazardName") ?: "Bahaya Kritis"
                        val levelLabel = call.argument<String>("levelLabel") ?: "AWAS"
                        startSiren(loop = true)
                        showFullScreenAlarmNotification(hazardName, levelLabel)
                        result.success(true)
                    }
                    "testAlarmSound" -> {
                        startSiren(loop = false)
                        result.success(true)
                    }
                    "stopSiren" -> {
                        stopSiren()
                        result.success(true)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun startSiren(loop: Boolean) {
        stopSiren()
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        previousAlarmVolume = audioManager.getStreamVolume(AudioManager.STREAM_ALARM)
        val maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
        audioManager.setStreamVolume(AudioManager.STREAM_ALARM, (maxVol * 0.9).toInt().coerceAtLeast(1), 0)

        val alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        mediaPlayer = MediaPlayer().apply {
            setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            setDataSource(context, alarmUri)
            isLooping = loop
            prepare()
            start()
        }

        val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 600, 300, 600), if (loop) 0 else -1))
        }
    }

    private fun stopSiren() {
        mediaPlayer?.run {
            if (isPlaying) stop()
            release()
        }
        mediaPlayer = null

        previousAlarmVolume?.let { prev ->
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            audioManager.setStreamVolume(AudioManager.STREAM_ALARM, prev, 0)
            previousAlarmVolume = null
        }

        val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        vibrator.cancel()

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(ALARM_NOTIFICATION_ID)
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                ALARM_NOTIFICATION_CHANNEL,
                "Peringatan Bahaya Kritis",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                setBypassDnd(true)
                enableVibration(true)
                description = "Sirine darurat otomatis saat memasuki radius bahaya."
            }
            nm.createNotificationChannel(channel)
        }
    }

    private fun showFullScreenAlarmNotification(hazardName: String, levelLabel: String) {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        } ?: return

        val pendingIntent = PendingIntent.getActivity(
            context,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, ALARM_NOTIFICATION_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("🚨 $levelLabel: $hazardName")
            .setContentText("Segera menjauh dari radius bahaya dan ikuti panduan Badan Geologi.")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(pendingIntent, true)
            .setOngoing(true)
            .build()

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(ALARM_NOTIFICATION_ID, notification)
    }
}
