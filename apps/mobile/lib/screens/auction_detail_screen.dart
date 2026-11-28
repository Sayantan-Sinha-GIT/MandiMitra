import 'package:material_ui/material_ui.dart';
import '../core/domain_logic.dart';
import '../l10n/app_strings.dart';
import '../services/api_client.dart';

class AuctionDetailScreen extends StatefulWidget {
  final MandiApiClient api;
  final Map<String, dynamic> listing;

  const AuctionDetailScreen({super.key, required this.api, required this.listing});

  @override
  State<AuctionDetailScreen> createState() => _AuctionDetailScreenState();
}

class _AuctionDetailScreenState extends State<AuctionDetailScreen> {
  late final TextEditingController _priceCtrl;
  late final TextEditingController _qtyCtrl;
  String _statusMsg = '';
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    final minBid = MobileDomainLogic.minimumNextBid(
      saleMode: widget.listing['sale_mode'].toString(),
      reservePrice: (widget.listing['reserve_price'] as num).toDouble(),
      minIncrement: ((widget.listing['min_increment'] ?? 25) as num).toDouble(),
      currentHighestBid: (widget.listing['current_highest_bid'] as num?)?.toDouble(),
    );
    _priceCtrl = TextEditingController(text: minBid.toStringAsFixed(0));
    _qtyCtrl = TextEditingController(
      text: ((widget.listing['available_qty'] as num).toDouble().clamp(1, 25)).toStringAsFixed(0),
    );
  }

  @override
  void dispose() {
    _priceCtrl.dispose();
    _qtyCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitBid() async {
    setState(() {
      _submitting = true;
      _statusMsg = '';
    });
    try {
      if (widget.api.accessToken == null) {
        if (!mounted) return;
        setState(() {
          _statusMsg = 'Sign in on the Account tab with your Email OTP before placing a live bid.';
        });
        return;
      }
      final res = await widget.api.postJson(
        '/api/v1/listings/${widget.listing['id']}/bids',
        {
          'pricePerUnit': double.tryParse(_priceCtrl.text) ?? 0,
          'quantity': double.tryParse(_qtyCtrl.text) ?? 1,
          'pickupTerms': 'Mobile app farm gate pickup',
          'idempotencyKey': 'mob-${widget.listing['id']}-${DateTime.now().millisecondsSinceEpoch}',
        },
        queueIfOffline: true,
      );
      if (!mounted) return;
      setState(() {
        _statusMsg = res['queuedOffline'] == true
            ? 'Network unavailable: Bid saved to offline queue and will auto-sync!'
            : (res['evaluation']?['message']?.toString() ?? 'Bid placed cleanly!');
      });
    } catch (err) {
      if (!mounted) return;
      setState(() => _statusMsg = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = widget.listing;
    return Scaffold(
      appBar: AppBar(title: Text('${l['crop_name']} Auction')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${l['crop_name']} — ${l['variety']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  Text('Seller: ${l['farmer_name'] ?? 'Verified Grower'} • ${l['pickup_district']}'),
                  const SizedBox(height: 12),
                  Text(
                    'Current High: ₹${l['current_highest_bid'] ?? l['reserve_price']}/${l['unit']}',
                    style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Theme.of(context).colorScheme.primary),
                  ),
                  const SizedBox(height: 6),
                  Text(AppStrings.en.antiSnipeHint, style: const TextStyle(fontSize: 12)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Place Competitive Bid', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _priceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: 'Price per ${l['unit']} (₹)',
                      border: const OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _qtyCtrl,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: 'Quantity (${l['unit']})',
                      border: const OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: _submitting ? null : _submitBid,
                    child: Text(_submitting ? 'Submitting...' : 'Submit Bid'),
                  ),
                  if (_statusMsg.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Text(_statusMsg, style: TextStyle(fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.primary)),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
