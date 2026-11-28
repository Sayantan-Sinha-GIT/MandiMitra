import 'package:material_ui/material_ui.dart';
import '../services/api_client.dart';

class PricesScreen extends StatefulWidget {
  final MandiApiClient api;
  const PricesScreen({super.key, required this.api});

  @override
  State<PricesScreen> createState() => _PricesScreenState();
}

class _PricesScreenState extends State<PricesScreen> {
  String _cropId = 'crop-onion';
  List<double> _modals = [2280, 2320, 2410, 2390, 2480, 2540, 2590, 2630];
  int _fairLow = 2350;
  int _fairMid = 2540;
  int _fairHigh = 2720;
  String _dataAsOf = 'Reference Snapshot';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await widget.api.getJson('/api/v1/prices/trends?cropId=$_cropId');
      final series = (d['series'] as List<dynamic>)
          .map((e) => ((e as Map)['modalPrice'] as num).toDouble())
          .toList();
      final sum = Map<String, dynamic>.from(d['summary'] as Map);
      final fair = Map<String, dynamic>.from(sum['fairPriceRange'] as Map);
      if (!mounted) return;
      setState(() {
        if (series.isNotEmpty) _modals = series.length > 30 ? series.sublist(series.length - 30) : series;
        _fairLow = (fair['low'] as num).round();
        _fairMid = (fair['mid'] as num).round();
        _fairHigh = (fair['high'] as num).round();
        _dataAsOf = '${sum['latestDate']} (${sum['sourceLabel']})';
      });
    } catch (_) {
      // Keep cached baseline when offline
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Mandi Price Intelligence', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text('Data as of $_dataAsOf', style: const TextStyle(fontSize: 12)),
        const SizedBox(height: 12),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final c in const [
                ('crop-onion', 'Red Onion'),
                ('crop-tomato', 'Vine Tomato'),
                ('crop-mango', 'Alphonso Mango'),
                ('crop-paddy', 'Basmati Paddy'),
              ])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(c.$2),
                    selected: _cropId == c.$1,
                    onSelected: (_) {
                      setState(() => _cropId = c.$1);
                      _load();
                    },
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Fair Price Range (30d P25–P75 + Deals)', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Low: ₹$_fairLow', style: const TextStyle(fontWeight: FontWeight.w600)),
                    Text('Mid: ₹$_fairMid', style: TextStyle(fontWeight: FontWeight.w800, color: Theme.of(context).colorScheme.primary)),
                    Text('High: ₹$_fairHigh', style: const TextStyle(fontWeight: FontWeight.w600)),
                  ],
                ),
                const SizedBox(height: 16),
                SizedBox(
                  height: 160,
                  width: double.infinity,
                  child: CustomPaint(
                    painter: _SparklinePainter(_modals, Theme.of(context).colorScheme.primary),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _SparklinePainter extends CustomPainter {
  final List<double> values;
  final Color color;
  _SparklinePainter(this.values, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    if (values.length < 2) return;
    final minV = values.reduce((a, b) => a < b ? a : b);
    final maxV = values.reduce((a, b) => a > b ? a : b);
    final span = (maxV - minV).abs() < 1 ? 1.0 : (maxV - minV);

    final path = Path();
    for (var i = 0; i < values.length; i++) {
      final x = (i / (values.length - 1)) * size.width;
      final y = size.height - ((values[i] - minV) / span) * (size.height - 20) - 10;
      if (i == 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }

    final stroke = Paint()
      ..color = color
      ..strokeWidth = 3
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawPath(path, stroke);
  }

  @override
  bool shouldRepaint(covariant _SparklinePainter oldDelegate) => oldDelegate.values != values;
}
