import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'offline_queue.dart';

class MandiApiClient {
  final String baseUrl;
  final OfflineActionQueue queue;
  String? accessToken;
  Map<String, dynamic>? currentUser;

  MandiApiClient({
    String? baseUrl,
    OfflineActionQueue? queue,
  })  : baseUrl = baseUrl ??
            const String.fromEnvironment(
              'API_BASE_URL',
              defaultValue: 'https://mandimitra.srimantasutapa123.workers.dev',
            ),
        queue = queue ?? OfflineActionQueue();

  Future<void> restoreSession() async {
    final prefs = await SharedPreferences.getInstance();
    accessToken = prefs.getString('mm_access_token');
    final uRaw = prefs.getString('mm_user_json');
    if (uRaw != null) {
      currentUser = Map<String, dynamic>.from(jsonDecode(uRaw) as Map);
    }
  }

  Future<void> saveSession(String token, Map<String, dynamic> user) async {
    accessToken = token;
    currentUser = user;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('mm_access_token', token);
    await prefs.setString('mm_user_json', jsonEncode(user));
  }

  Future<void> clearSession() async {
    accessToken = null;
    currentUser = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('mm_access_token');
    await prefs.remove('mm_user_json');
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Future<Map<String, dynamic>> getJson(String path) async {
    final res = await http.get(Uri.parse('$baseUrl$path'), headers: _headers()).timeout(const Duration(seconds: 8));
    if (res.statusCode >= 400) {
      throw Exception('HTTP ${res.statusCode}: ${res.body}');
    }
    return Map<String, dynamic>.from(jsonDecode(res.body) as Map);
  }

  Future<Map<String, dynamic>> postJson(
    String path,
    Map<String, dynamic> body, {
    bool queueIfOffline = false,
  }) async {
    try {
      final res = await http
          .post(Uri.parse('$baseUrl$path'), headers: _headers(), body: jsonEncode(body))
          .timeout(const Duration(seconds: 8));
      final parsed = Map<String, dynamic>.from(jsonDecode(res.body) as Map);
      if (res.statusCode >= 400) {
        throw Exception(parsed['error'] ?? 'Request failed (${res.statusCode})');
      }
      return parsed;
    } catch (err) {
      if (queueIfOffline && !err.toString().contains('Exception:')) {
        await queue.enqueue(
          QueuedOfflineAction(
            id: 'off-${DateTime.now().millisecondsSinceEpoch}',
            method: 'POST',
            path: path,
            body: body,
            createdAtIso: DateTime.now().toIso8601String(),
          ),
        );
        return {'queuedOffline': true};
      }
      rethrow;
    }
  }

  Future<int> flushOfflineQueue() async {
    final items = await queue.loadAll();
    if (items.isEmpty) return 0;
    final remaining = <QueuedOfflineAction>[];
    var synced = 0;
    for (final item in items) {
      try {
        await postJson(item.path, item.body, queueIfOffline: false);
        synced++;
      } catch (_) {
        remaining.add(item);
      }
    }
    await queue.replaceAll(remaining);
    return synced;
  }

  Future<Map<String, dynamic>> requestEmailOtp({
    required String email,
    String role = 'buyer',
  }) async {
    return postJson('/api/v1/auth/otp/request', {
      'email': email.trim(),
      'role': role,
    });
  }

  Future<Map<String, dynamic>> verifyEmailOtp({
    required String email,
    required String code,
    String role = 'buyer',
  }) async {
    final res = await postJson('/api/v1/auth/otp/verify', {
      'email': email.trim(),
      'code': code.trim(),
      'role': role,
      'deviceLabel': 'MandiMitra Android APK',
    });
    final user = Map<String, dynamic>.from(res['user'] as Map);
    await saveSession(res['accessToken'] as String, user);
    return user;
  }

  Future<Map<String, dynamic>> switchRole(String role) async {
    final res = await postJson('/api/v1/auth/role', {'role': role});
    final user = Map<String, dynamic>.from(res['user'] as Map);
    await saveSession(res['accessToken'] as String, user);
    return user;
  }

  Future<void> signOut() async {
    try {
      if (accessToken != null) {
        await postJson('/api/v1/auth/logout', {});
      }
    } catch (_) {
      // Clear local credentials even if offline
    }
    await clearSession();
  }
}
