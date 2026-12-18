// lib/main.dart —— 启思学习助手（Flutter 原生版）
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:connectivity_plus/connectivity_plus.dart';

import 'api.dart';
import 'native.dart';
import 'offline_queue.dart';

void main() => runApp(const QisiApp());

const _nodes = [
  ['harmonic_series', '调和级数为什么发散'],
  ['geometric_series', '几何级数的收敛条件'],
  ['ratio_test', '比值判别法'],
];

class QisiApp extends StatelessWidget {
  const QisiApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: '启思',
        theme: ThemeData(colorSchemeSeed: const Color(0xFF162C46), useMaterial3: true),
        home: const HomePage(),
      );
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final _api = ApiClient();
  int _pending = 0;
  String _node = _nodes.first[0];
  Quiz? _quiz;
  int? _chosen;
  String _message = '';
  StreamSubscription<List<ConnectivityResult>>? _sub;

  @override
  void initState() {
    super.initState();
    requestNotifyPermission();
    _refreshPending();
    OfflineQueue.flush(_api).then((r) async {
      await _refreshPending();
      if (r.ok > 0) {
        notify('离线答案已同步', '成功 ${r.ok} 条');
      }
    });
    _sub = Connectivity().onConnectivityChanged.listen((res) {
      if (!res.contains(ConnectivityResult.none)) {
        OfflineQueue.flush(_api).then((_) => _refreshPending());
      }
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  Future<void> _refreshPending() async {
    final n = await OfflineQueue.pendingCount();
    if (mounted) setState(() => _pending = n);
  }

  Future<void> _loadQuiz() async {
    try {
      final j = await _api.quiz(_node);
      setState(() {
        _quiz = Quiz.fromJson(j);
        _chosen = null;
        _message = '';
      });
    } catch (e) {
      setState(() => _message = '取题失败：$e');
    }
  }

  Future<void> _submit() async {
    final quiz = _quiz;
    final chosen = _chosen;
    if (quiz == null || chosen == null) return;
    try {
      final r = await _api.answer(
        learnerId: 'u_1001',
        nodeId: quiz.nodeId,
        index: quiz.index,
        answer: chosen,
        clientId: OfflineQueue.newClientId('u_1001'),
      );
      vibrate();
      notify('答题已记录', '掌握度 ${r['mastery']}');
      setState(() => _message = (r['correct'] == true)
          ? '回答正确，掌握度 ${r['mastery']}'
          : '回答错误，正确答案 ${r['answer_index']}');
    } on ApiException catch (e) {
      if (e.network) {
        final cid = await OfflineQueue.enqueue(
          learnerId: 'u_1001',
          nodeId: quiz.nodeId,
          index: quiz.index,
          answer: chosen,
        );
        await _refreshPending();
        setState(() => _message = '已离线保存，联网后自动同步（$cid）');
      } else {
        setState(() => _message = '提交失败：$e');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('启思 · 个人学习智能体'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: Center(
              child: Text('待同步 $_pending 条',
                  style: const TextStyle(fontSize: 13)),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(children: [
            const Text('知识点：'),
            const SizedBox(width: 8),
            DropdownButton<String>(
              value: _node,
              items: _nodes
                  .map((n) => DropdownMenuItem(value: n[0], child: Text(n[1])))
                  .toList(),
              onChanged: (v) => setState(() => _node = v ?? _node),
            ),
            const SizedBox(width: 12),
            FilledButton(onPressed: _loadQuiz, child: const Text('取题')),
          ]),
          if (_message.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Text(_message, style: const TextStyle(color: Color(0xFF8A2F2F))),
            ),
          if (_quiz != null) ...[
            const SizedBox(height: 12),
            Text('${_quiz!.nodeName}　${_quiz!.q}',
                style: const TextStyle(fontWeight: FontWeight.w600)),
            ...List.generate(_quiz!.options.length, (i) {
              return RadioListTile<int>(
                value: i,
                groupValue: _chosen,
                onChanged: (v) => setState(() => _chosen = v),
                title: Text('${String.fromCharCode(65 + i)}. ${_quiz!.options[i]}'),
              );
            }),
            FilledButton(
              onPressed: _chosen == null ? null : _submit,
              child: const Text('提交'),
            ),
          ],
        ],
      ),
    );
  }
}
