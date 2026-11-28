/// Externalized string catalog ready for regional Indian locales (en ships in v1; hi/mr/ta hooks ready).
class AppStrings {
  final String localeCode;
  const AppStrings(this.localeCode);

  static const AppStrings en = AppStrings('en');

  String get appTitle => 'MandiMitra';
  String get subtitle => 'Direct auctions, fair mandi prices & pooled freight';
  String get navMarket => 'Auctions';
  String get navPrices => 'Prices';
  String get navLogistics => 'Pooling';
  String get navDeals => 'Deals';
  String get nonEscrowDisclosure =>
      'Payments settle directly off-platform via UPI, bank transfer, or cash on delivery. MandiMitra does not hold escrow.';
  String get offlineQueueTitle => 'Offline Actions Queued';
  String get antiSnipeHint =>
      'Bids inside the closing window extend the auction clock automatically.';
}
