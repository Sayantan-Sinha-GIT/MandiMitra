import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:mandimitra_app/core/domain_logic.dart';
import 'package:mandimitra_app/main.dart';
import 'package:mandimitra_app/services/api_client.dart';
import 'package:mandimitra_app/services/offline_queue.dart';

void main() {
  test('MandiApiClient defaults to live production endpoint', () {
    final client = MandiApiClient();
    expect(client.baseUrl, 'https://mandimitra.srimantasutapa123.workers.dev');
  });

  test('MobileDomainLogic computes minimum bid increments and pooling savings accurately', () {
    expect(
      MobileDomainLogic.minimumNextBid(
        saleMode: 'open_auction',
        reservePrice: 2400,
        minIncrement: 50,
        currentHighestBid: 2600,
      ),
      2650,
    );

    final sim = MobileDomainLogic.simulateNashikToMumbaiPool(myLoadQtl: 22, coLoadQtl: 26);
    expect(sim.pooledCostPerQtl < sim.soloCostPerQtl, true);
    expect(sim.savingsPct > 30, true);
  });

  test('OfflineActionQueue persists and replaces queued actions safely', () async {
    SharedPreferences.setMockInitialValues({});
    final q = OfflineActionQueue();
    await q.enqueue(
      const QueuedOfflineAction(
        id: 'q1',
        method: 'POST',
        path: '/api/v1/listings/lst-onion-live/bids',
        body: {'pricePerUnit': 2700, 'quantity': 20},
        createdAtIso: '2026-11-28T10:00:00Z',
      ),
    );
    final loaded = await q.loadAll();
    expect(loaded.length, 1);
    expect(loaded.first.id, 'q1');
  });

  testWidgets('MandiMitraApp renders navigation tabs and switches cleanly', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MandiMitraApp());
    await tester.pumpAndSettle();
    expect(find.text('MandiMitra'), findsOneWidget);
    expect(find.text('Auctions'), findsOneWidget);
    expect(find.text('Pooling'), findsOneWidget);
    await tester.tap(find.text('Pooling'));
    await tester.pumpAndSettle();
    expect(find.text('Load Pooling & Corridor Freight'), findsOneWidget);
  });
}
