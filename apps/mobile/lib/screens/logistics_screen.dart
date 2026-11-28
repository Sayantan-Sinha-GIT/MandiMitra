import 'package:material_ui/material_ui.dart';
import '../core/domain_logic.dart';
import '../services/api_client.dart';

class LogisticsScreen extends StatefulWidget {
  final MandiApiClient api;
  const LogisticsScreen({super.key, required this.api});

  @override
  State<LogisticsScreen> createState() => _LogisticsScreenState();
}

class _LogisticsScreenState extends State<LogisticsScreen> {
  double _myQtl = 22;
  double _coQtl = 26;
  List<Map<String, dynamic>> _matches = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await widget.api.getJson('/api/v1/logistics/pool-matches');
      if (!mounted) return;
      setState(() {
        _matches = (d['matches'] as List<dynamic>)
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final sim = MobileDomainLogic.simulateNashikToMumbaiPool(myLoadQtl: _myQtl, coLoadQtl: _coQtl);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Load Pooling & Corridor Freight', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Nashik → Vashi Pooling Calculator', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                const SizedBox(height: 10),
                Text('Your Produce Load: ${_myQtl.round()} quintals'),
                Slider(
                  value: _myQtl,
                  min: 8,
                  max: 45,
                  onChanged: (v) => setState(() => _myQtl = v),
                ),
                Text('Co-Loader Harvest: ${_coQtl.round()} quintals'),
                Slider(
                  value: _coQtl,
                  min: 8,
                  max: 45,
                  onChanged: (v) => setState(() => _coQtl = v),
                ),
                const Divider(),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Solo: ₹${sim.soloCostPerQtl.toStringAsFixed(0)}/qtl'),
                    Text(
                      'Pooled: ₹${sim.pooledCostPerQtl.toStringAsFixed(0)}/qtl (-${sim.savingsPct}%)',
                      style: TextStyle(fontWeight: FontWeight.w800, color: Theme.of(context).colorScheme.primary),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text('Savings: ₹${sim.savingsInr.toStringAsFixed(0)} • Truck Fill: ${sim.utilizationPct}%'),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        const Text('Live Compatible Pools', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        if (_matches.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: Text('Connect to local/cloud API to inspect live corridor matches.'),
            ),
          )
        else
          for (final m in _matches)
            Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Saves ₹${m['totalSavingsInr']} (${m['averageSavingsPct']}%)',
                      style: TextStyle(fontWeight: FontWeight.w800, color: Theme.of(context).colorScheme.primary),
                    ),
                    const SizedBox(height: 4),
                    Text(m['explanation'].toString(), style: const TextStyle(fontSize: 13)),
                  ],
                ),
              ),
            ),
      ],
    );
  }
}
