import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

class QueuedOfflineAction {
  final String id;
  final String method;
  final String path;
  final Map<String, dynamic> body;
  final String createdAtIso;

  const QueuedOfflineAction({
    required this.id,
    required this.method,
    required this.path,
    required this.body,
    required this.createdAtIso,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'method': method,
        'path': path,
        'body': body,
        'createdAtIso': createdAtIso,
      };

  factory QueuedOfflineAction.fromJson(Map<String, dynamic> j) => QueuedOfflineAction(
        id: j['id'] as String,
        method: j['method'] as String,
        path: j['path'] as String,
        body: Map<String, dynamic>.from(j['body'] as Map),
        createdAtIso: j['createdAtIso'] as String,
      );
}

class OfflineActionQueue {
  static const _storageKey = 'mandimitra_offline_queue_v1';

  Future<List<QueuedOfflineAction>> loadAll() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_storageKey);
    if (raw == null || raw.isEmpty) return [];
    final list = jsonDecode(raw) as List<dynamic>;
    return list.map((e) => QueuedOfflineAction.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<void> enqueue(QueuedOfflineAction action) async {
    final items = await loadAll();
    items.add(action);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_storageKey, jsonEncode(items.map((e) => e.toJson()).toList()));
  }

  Future<void> replaceAll(List<QueuedOfflineAction> items) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_storageKey, jsonEncode(items.map((e) => e.toJson()).toList()));
  }
}
