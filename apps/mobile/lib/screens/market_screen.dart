import 'package:material_ui/material_ui.dart';
import '../services/api_client.dart';
import 'auction_detail_screen.dart';

class MarketScreen extends StatefulWidget {
  final MandiApiClient api;
  const MarketScreen({super.key, required this.api});

  @override
  State<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends State<MarketScreen> {
  List<Map<String, dynamic>> _listings = [];
  bool _loading = true;
  bool _offlineFallback = false;
  String _selectedMode = 'all';
  String _search = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final data = await widget.api.getJson('/api/v1/listings?status=live');
      final list = (data['listings'] as List<dynamic>)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() {
        _listings = list;
        _offlineFallback = false;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _listings = MandiApiClient.offlineDemoListings();
        _offlineFallback = true;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _listings.where((item) {
      final modeOk = _selectedMode == 'all' || item['sale_mode'] == _selectedMode;
      final q = _search.trim().toLowerCase();
      final qOk = q.isEmpty ||
          item['crop_name'].toString().toLowerCase().contains(q) ||
          item['pickup_district'].toString().toLowerCase().contains(q) ||
          item['variety'].toString().toLowerCase().contains(q);
      return modeOk && qOk;
    }).toList();

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_offlineFallback)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.secondary.withValues(alpha: 0.16),
                borderRadius: BorderRadius.circular(14),
              ),
              child: const Text(
                'Offline Snapshot Mode — showing cached regional lots. Bids queue automatically until online.',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
              ),
            ),
          TextField(
            decoration: InputDecoration(
              hintText: 'Search crop, variety, or APMC district...',
              prefixIcon: const Icon(Icons.search),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
            ),
            onChanged: (v) => setState(() => _search = v),
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final pair in const [
                  ('all', 'All Lots'),
                  ('open_auction', 'Open Auctions'),
                  ('fixed_price', 'Fixed Price'),
                  ('make_offer', 'Make Offer'),
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(pair.$2),
                      selected: _selectedMode == pair.$1,
                      onSelected: (_) => setState(() => _selectedMode = pair.$1),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          if (_loading)
            const Center(
              child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator()),
            )
          else if (filtered.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text('No produce lots match your filter.'),
              ),
            )
          else
            for (final item in filtered)
              Card(
                margin: const EdgeInsets.only(bottom: 12),
                child: InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => AuctionDetailScreen(api: widget.api, listing: item),
                      ),
                    );
                  },
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${item['crop_name']} • ${item['variety']}',
                                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: Theme.of(context).colorScheme.primary.withValues(alpha: 0.16),
                                borderRadius: BorderRadius.circular(99),
                              ),
                              child: Text(
                                'Grade ${item['grade']}',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: Theme.of(context).colorScheme.primary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${item['available_qty']} ${item['unit']} • ${item['pickup_district']}, ${item['pickup_state']}',
                          style: TextStyle(fontSize: 13, color: Theme.of(context).textTheme.bodySmall?.color),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item['current_highest_bid'] != null ? 'Leading Bid' : 'Reserve / Price',
                                  style: const TextStyle(fontSize: 11),
                                ),
                                Text(
                                  '₹${item['current_highest_bid'] ?? item['reserve_price']}/${item['unit']}',
                                  style: TextStyle(
                                    fontSize: 19,
                                    fontWeight: FontWeight.w800,
                                    color: Theme.of(context).colorScheme.primary,
                                  ),
                                ),
                              ],
                            ),
                            FilledButton(
                              onPressed: () {
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) => AuctionDetailScreen(api: widget.api, listing: item),
                                  ),
                                );
                              },
                              child: const Padding(
                                padding: EdgeInsets.symmetric(horizontal: 14),
                                child: Text('Enter Room'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
