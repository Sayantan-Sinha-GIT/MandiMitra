import 'package:material_ui/material_ui.dart';
import '../l10n/app_strings.dart';
import '../services/api_client.dart';
import '../services/offline_queue.dart';

class DealsProfileScreen extends StatefulWidget {
  final MandiApiClient api;
  final VoidCallback onToggleTheme;

  const DealsProfileScreen({super.key, required this.api, required this.onToggleTheme});

  @override
  State<DealsProfileScreen> createState() => _DealsProfileScreenState();
}

class _DealsProfileScreenState extends State<DealsProfileScreen> {
  List<QueuedOfflineAction> _queued = [];
  String _status = '';

  @override
  void initState() {
    super.initState();
    _loadQueue();
  }

  Future<void> _loadQueue() async {
    final items = await widget.api.queue.loadAll();
    if (mounted) setState(() => _queued = items);
  }

  Future<void> _syncQueue() async {
    final count = await widget.api.flushOfflineQueue();
    await _loadQueue();
    if (mounted) setState(() => _status = 'Synced $count queued action(s) to server.');
  }

  Future<void> _switchRole(String role) async {
    setState(() => _status = 'Signing in as $role...');
    try {
      final user = await widget.api.demoLogin(role);
      if (mounted) setState(() => _status = 'Signed in as ${user['full_name']} (${user['role']})');
    } catch (err) {
      if (mounted) setState(() => _status = 'Offline or unreachable API: ${err.toString()}');
    }
  }

  @override
  Widget build(BuildContext context) {
    final u = widget.api.currentUser;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text('Account, Deals & Offline Sync', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            IconButton(
              tooltip: 'Toggle Theme',
              onPressed: widget.onToggleTheme,
              icon: const Icon(Icons.brightness_6),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  u != null ? '${u['full_name']} (${u['role']})' : 'Not Signed In (Guest)',
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                Text(AppStrings.en.nonEscrowDisclosure, style: const TextStyle(fontSize: 12)),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final r in const ['farmer', 'buyer', 'transporter'])
                      ActionChip(
                        label: Text('Demo $r'),
                        onPressed: () => _switchRole(r),
                      ),
                  ],
                ),
                if (_status.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(_status, style: TextStyle(color: Theme.of(context).colorScheme.primary, fontWeight: FontWeight.w600)),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${AppStrings.en.offlineQueueTitle} (${_queued.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                const Text('Low-network bids and listings are queued with idempotency keys and replayed safely when signal returns.', style: TextStyle(fontSize: 12)),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _syncQueue,
                  child: const Text('Sync Queued Actions Now'),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
