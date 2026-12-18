package com.qisi.qisi_app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * MainActivity —— 原生能力接入点。
 *
 * 通过 MethodChannel "qisi/native" 暴露两项系统能力：
 *   - notify(title, body)：延迟/复习提醒通知，用 NotificationManager 直接实现
 *   - vibrate()：提交答案时的触觉反馈
 * 不依赖第三方插件，仍属于原生能力（platform channel）。
 */
class MainActivity : FlutterActivity() {
    private val channelName = "qisi/native"

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "notify" -> {
                        val title = call.argument<String>("title") ?: "启思"
                        val body = call.argument<String>("body") ?: ""
                        sendNotification(title, body)
                        result.success(true)
                    }
                    "requestNotifyPermission" -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 7)
                        }
                        result.success(true)
                    }
                    "vibrate" -> {
                        val v = getSystemService(Context.VIBRATOR_SERVICE) as android.os.Vibrator
                        @Suppress("DEPRECATION")
                        v.vibrate(40)
                        result.success(true)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun sendNotification(title: String, body: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "qisi_reminder"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId, "复习提醒", NotificationManager.IMPORTANCE_DEFAULT
            )
            nm.createNotificationChannel(channel)
        }
        val intent = Intent(this, MainActivity::class.java)
        val pending = PendingIntent.getActivity(
            this, 0, intent,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, channelId)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val notification = builder
            .setContentTitle(title)
            .setContentText(body)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build()
        nm.notify(1001, notification)
    }
}
