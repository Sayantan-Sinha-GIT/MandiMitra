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
              defaultValue: 'http://10.0.2.2:8787',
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

  Future<Map<String, dynamic>> demoLogin(String role) async {
    final res = await postJson('/api/v1/auth/demo-login', {'role': role});
    final user = Map<String, dynamic>.from(res['user'] as Map);
    await saveSession(res['accessToken'] as String, user);
    return user;
  }

  static List<Map<String, dynamic>> offlineDemoListings() => [
        {
          'id': 'lst-onion-live',
          'crop_name': 'Red Onion',
          'variety': 'Bhima Super Nashik Red',
          'grade': 'A',
          'available_qty': 85,
          'unit': 'quintal',
          'pickup_district': 'Nashik',
          'pickup_state': 'Maharashtra',
          'sale_mode': 'open_auction',
          'reserve_price': 2450,
          'min_increment': 50,
          'current_highest_bid': 2600,
          'status': 'live',
          'farmer_name': 'Rameshwar Patil (Sahyadri FPO)',
          'bid_count': 2,
        },
        {
          'id': 'lst-tomato-snipe',
          'crop_name': 'Vine Tomato',
          'variety': 'Abhinav Hybrid Vine',
          'grade': 'A',
          'available_qty': 48,
          'unit': 'quintal',
          'pickup_district': 'Nashik',
          'pickup_state': 'Maharashtra',
          'sale_mode': 'open_auction',
          'reserve_price': 2900,
          'min_increment': 50,
          'current_highest_bid': 3050,
          'status': 'live',
          'farmer_name': 'Kavita Shinde',
          'bid_count': 2,
        },
        {
          'id': 'lst-mango-fixed',
          'crop_name': 'Alphonso Mango',
          'variety': 'Devgad Alphonso',
          'grade': 'GI-A1',
          'available_qty': 30,
          'unit': 'quintal',
          'pickup_district': 'Ratnagiri',
          'pickup_state': 'Maharashtra',
          'sale_mode': 'fixed_price',
          'reserve_price': 6800,
          'min_increment': 0,
          'current_highest_bid': null,
          'status': 'live',
          'farmer_name': 'Rameshwar Patil',
          'bid_count': 0,
        },
      ];
}
