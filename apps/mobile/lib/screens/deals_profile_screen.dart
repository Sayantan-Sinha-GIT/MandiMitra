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
  final _emailCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  List<QueuedOfflineAction> _queued = [];
  String _selectedRole = 'buyer';
  bool _otpSent = false;
  bool _busy = false;
  String _status = '';

  @override
  void initState() {
    super.initState();
    _loadQueue();
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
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

  Future<void> _sendOtp() async {
    if (_emailCtrl.text.trim().isEmpty) {
      setState(() => _status = 'Enter your email address first.');
      return;
    }
    setState(() {
      _busy = true;
      _status = 'Sending verification code via Brevo...';
    });
    try {
      await widget.api.requestEmailOtp(email: _emailCtrl.text, role: _selectedRole);
      if (mounted) {
        setState(() {
          _otpSent = true;
          _status = 'Verification code emailed to ${_emailCtrl.text.trim()}.';
        });
      }
    } catch (err) {
      if (mounted) setState(() => _status = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyOtp() async {
    setState(() {
      _busy = true;
      _status = 'Verifying code...';
    });
    try {
      final user = await widget.api.verifyEmailOtp(
        email: _emailCtrl.text,
        code: _otpCtrl.text,
        role: _selectedRole,
      );
      if (mounted) {
        setState(() {
          _otpSent = false;
          _otpCtrl.clear();
          _status = 'Signed in as ${user['full_name']} (${user['role']}).';
        });
      }
    } catch (err) {
      if (mounted) setState(() => _status = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _switchRole(String role) async {
    setState(() {
      _busy = true;
      _status = 'Switching active role to $role...';
    });
    try {
      final user = await widget.api.switchRole(role);
      if (mounted) setState(() => _status = 'Active role updated to ${user['role']}.');
    } catch (err) {
      if (mounted) setState(() => _status = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _signOut() async {
    await widget.api.signOut();
    if (mounted) setState(() => _status = 'Signed out cleanly.');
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
                  u != null ? '${u['full_name']} (${u['role']})' : 'Sign In via Email OTP',
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                Text(AppStrings.en.nonEscrowDisclosure, style: const TextStyle(fontSize: 12)),
                const SizedBox(height: 12),
                if (u == null) ...[
                  TextField(
                    controller: _emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Email Address',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final r in const ['farmer', 'buyer', 'transporter'])
                        ChoiceChip(
                          label: Text(r[0].toUpperCase() + r.substring(1)),
                          selected: _selectedRole == r,
                          onSelected: (_) => setState(() => _selectedRole = r),
                        ),
                    ],
                  ),
                  if (_otpSent) ...[
                    const SizedBox(height: 10),
                    TextField(
                      controller: _otpCtrl,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      decoration: const InputDecoration(
                        labelText: '6-Digit Email Code',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _busy ? null : (_otpSent ? _verifyOtp : _sendOtp),
                    child: Text(_otpSent ? 'Verify Code & Sign In' : 'Send Email Verification Code'),
                  ),
                ] else ...[
                  Text('${u['email'] ?? ''}', style: const TextStyle(fontSize: 13)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final r in const ['farmer', 'buyer', 'transporter'])
                        ChoiceChip(
                          label: Text(r[0].toUpperCase() + r.substring(1)),
                          selected: u['role'] == r,
                          onSelected: _busy ? null : (_) => _switchRole(r),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: _busy ? null : _signOut,
                    child: const Text('Sign Out'),
                  ),
                ],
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
