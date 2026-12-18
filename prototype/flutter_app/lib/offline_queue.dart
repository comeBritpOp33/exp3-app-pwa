// lib/offline_queue.dart —— 离线答题队列（与 Web 版字段一致，用 shared_preferences 存）
import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';

const _queueKey = 'qisi_offline_answers_v1';
const _doneKey = 'qisi_offline_done_v1';
const _maxDone = 200;

class QueueItem {
  QueueItem({
    required this.clientId,
    required this.learnerId,
    required this.nodeId,
    required this.index,
    required this.answer,
    required this.ts,
    this.status = 'pending',
    this.attempts = 0,
    this.error,
  });

  final String clientId;
  final String learnerId;
  final String nodeId;
  final int index;
  final int answer;
  final int ts;
  String status;
  int attempts;
  String? error;

  Map<String, dynamic> toJson() => {
        'client_id': clientId,
        'learner_id': learnerId,
        'node_id': nodeId,
        'index': index,
        'answer': answer,
        'ts': ts,
        'status': status,
        'attempts': attempts,
        if (error != null) 'error': error,
      };

  factory QueueItem.fromJson(Map<String, dynamic> j) => QueueItem(
        clientId: j['client_id'] as String,
        learnerId: j['learner_id'] as String,
        nodeId: j['node_id'] as String,
        index: j['index'] as int,
        answer: j['answer'] as int,
        ts: j['ts'] as int,
        status: j['status'] as String? ?? 'pending',
        attempts: j['attempts'] as int? ?? 0,
        error: j['error'] as String?,
      );
}

class OfflineQueue {
  static String newClientId(String learnerId) {
    final rand = Random().nextInt(1 << 30).toRadixString(36);
    return '${learnerId}_${DateTime.now().millisecondsSinceEpoch}_$rand';
  }

  static Future<List<QueueItem>> load() async {
    final sp = await SharedPreferences.getInstance();
    final raw = sp.getString(_queueKey);
    if (raw == null || raw.isEmpty) return [];
    final list = (jsonDecode(raw) as List)
        .map((e) => QueueItem.fromJson(e as Map<String, dynamic>))
        .toList();
    list.sort((a, b) => a.ts.compareTo(b.ts));
    return list;
  }

  static Future<int> pendingCount() async {
    final q = await load();
    return q.where((e) => e.status == 'pending').length;
  }

  static Future<String> enqueue({
    required String learnerId,
    required String nodeId,
    required int index,
    required int answer,
  }) async {
    final sp = await SharedPreferences.getInstance();
    final done = sp.getStringList(_doneKey) ?? [];
    final clientId = newClientId(learnerId);
    if (done.contains(clientId)) return clientId;
    final q = await load();
    q.add(QueueItem(
      clientId: clientId,
      learnerId: learnerId,
      nodeId: nodeId,
      index: index,
      answer: answer,
      ts: DateTime.now().millisecondsSinceEpoch,
    ));
    await sp.setString(_queueKey, jsonEncode(q.map((e) => e.toJson()).toList()));
    return clientId;
  }

  /// 串行重放：2xx 出队并记 done；4xx（非 429）标 failed；网络/5xx 保留 pending。
  static Future<SyncResult> flush(ApiClient api) async {
    final sp = await SharedPreferences.getInstance();
    final q = await load();
    final done = sp.getStringList(_doneKey) ?? [];
    final remaining = <QueueItem>[];
    var ok = 0, failed = 0, retry = 0;

    for (final item in q) {
      if (item.status == 'failed') {
        remaining.add(item);
        failed++;
        continue;
      }
      try {
        await api.answer(
          learnerId: item.learnerId,
          nodeId: item.nodeId,
          index: item.index,
          answer: item.answer,
          clientId: item.clientId,
        );
        done.add(item.clientId);
        ok++;
      } catch (e) {
        final status = e is ApiException ? e.status : null;
        if (status != null && status >= 400 && status < 500 && status != 429) {
          item.status = 'failed';
          item.attempts++;
          item.error = '$e';
          remaining.add(item);
          failed++;
        } else {
          item.attempts++;
          remaining.add(item);
          retry++;
        }
      }
    }
    await sp.setString(_queueKey,
        jsonEncode(remaining.map((e) => e.toJson()).toList()));
    await sp.setStringList(
        _doneKey, done.length > _maxDone ? done.sublist(done.length - _maxDone) : done);
    return SyncResult(ok: ok, failed: failed, retry: retry);
  }
}

class SyncResult {
  SyncResult({required this.ok, required this.failed, required this.retry});
  final int ok;
  final int failed;
  final int retry;
}
