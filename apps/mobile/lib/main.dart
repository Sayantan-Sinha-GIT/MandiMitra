import 'package:material_ui/material_ui.dart';
import 'l10n/app_strings.dart';
import 'screens/deals_profile_screen.dart';
import 'screens/logistics_screen.dart';
import 'screens/market_screen.dart';
import 'screens/prices_screen.dart';
import 'services/api_client.dart';
import 'theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MandiMitraApp());
}

class MandiMitraApp extends StatefulWidget {
  const MandiMitraApp({super.key});

  @override
  State<MandiMitraApp> createState() => _MandiMitraAppState();
}

class _MandiMitraAppState extends State<MandiMitraApp> {
  final MandiApiClient _api = MandiApiClient();
  ThemeMode _themeMode = ThemeMode.dark;
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    _api.restoreSession();
  }

  void _toggleTheme() {
    setState(() {
      _themeMode = _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    });
  }

  @override
  Widget build(BuildContext context) {
    final screens = [
      MarketScreen(api: _api),
      PricesScreen(api: _api),
      LogisticsScreen(api: _api),
      DealsProfileScreen(api: _api, onToggleTheme: _toggleTheme),
    ];

    return MaterialApp(
      title: AppStrings.en.appTitle,
      debugShowCheckedModeBanner: false,
      theme: MandiTheme.lightTheme,
      darkTheme: MandiTheme.darkTheme,
      themeMode: _themeMode,
      home: Scaffold(
        appBar: AppBar(
          title: Row(
            children: [
              Container(
                width: 30,
                height: 30,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: MandiTheme.emerald,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Text(
                  'MM',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: Color(0xFF042316)),
                ),
              ),
              const SizedBox(width: 10),
              Text(AppStrings.en.appTitle, style: const TextStyle(fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        body: IndexedStack(index: _tabIndex, children: screens),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tabIndex,
          onDestinationSelected: (i) => setState(() => _tabIndex = i),
          destinations: [
            NavigationDestination(icon: const Icon(Icons.gavel), label: AppStrings.en.navMarket),
            NavigationDestination(icon: const Icon(Icons.show_chart), label: AppStrings.en.navPrices),
            NavigationDestination(icon: const Icon(Icons.local_shipping), label: AppStrings.en.navLogistics),
            NavigationDestination(icon: const Icon(Icons.person), label: AppStrings.en.navDeals),
          ],
        ),
      ),
    );
  }
}
