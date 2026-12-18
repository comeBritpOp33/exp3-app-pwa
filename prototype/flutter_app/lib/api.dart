// lib/api.dart —— 后端接口封装（对照 Web 版 src/api.js）
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

const String apiBase =
    String.fromEnvironment('API_BASE', defaultValue: 'http://127.0.0.1:8000');

class ApiException implements Exception {
  ApiException(this.message, {this.status, this.network = false});
  final String message;
  final int? status;
  final bool network;
  @override
  String toString() => message;
}

class Quiz {
  Quiz({required this.nodeId, required this.nodeName, required this.index,
        required this.q, required this.options});
  final String nodeId;
  final String nodeName;
  final int index;
  final String q;
  final List<String> options;

  factory Quiz.fromJson(Map<String, dynamic> j) => Quiz(
        nodeId: j['node_id'] as String,
        nodeName: j['node_name'] as String? ?? '',
        index: j['index'] as int? ?? 0,
        q: j['q'] as String,
        options: (j['options'] as List).map((e) => e.toString()).toList(),
      );
}

class ApiClient {
  ApiClient({this.base = apiBase});
  final String base;

  Future<Map<String, dynamic>> quiz(String nodeId) async {
    final r = await http
        .post(Uri.parse('$base/api/quiz'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'node_id': nodeId}))
        .timeout(const Duration(seconds: 15));
    if (r.statusCode >= 400) {
      throw ApiException('HTTP ${r.statusCode}', status: r.statusCode);
    }
    return jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> answer({
    required String learnerId,
    required String nodeId,
    required int index,
    required int answer,
    String? clientId,
  }) async {
    final body = {
      'learner_id': learnerId,
      'node_id': nodeId,
      'index': index,
      'answer': answer,
      'client_id': clientId ?? '',
    };
    try {
      final r = await http
          .post(Uri.parse('$base/api/answer'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode(body))
          .timeout(const Duration(seconds: 15));
      if (r.statusCode >= 400) {
        throw ApiException('HTTP ${r.statusCode}', status: r.statusCode);
      }
      return jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
    } on SocketException catch (e) {
      throw ApiException('网络不可达：$e', network: true);
    } on HttpException {
      throw ApiException('网络不可达', network: true);
    }
  }
}
