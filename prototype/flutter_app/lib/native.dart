// lib/native.dart —— 调用原生能力的薄封装（MethodChannel "qisi/native"）
import 'package:flutter/services.dart';

const _ch = MethodChannel('qisi/native');

Future<void> requestNotifyPermission() async {
  try {
    await _ch.invokeMethod('requestNotifyPermission');
  } catch (_) {}
}

Future<void> notify(String title, String body) async {
  try {
    await _ch.invokeMethod('notify', {'title': title, 'body': body});
  } catch (_) {}
}

Future<void> vibrate() async {
  try {
    await _ch.invokeMethod('vibrate');
  } catch (_) {}
}
