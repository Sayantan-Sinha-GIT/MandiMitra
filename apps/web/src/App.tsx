import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { SmoothScrollController } from './components/SmoothScrollController';
import { AuthProvider } from './context/AuthContext';
import { LocaleProvider } from './context/LocaleContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { AuctionRoomPage } from './pages/AuctionRoomPage';
import { AuctionsPage } from './pages/AuctionsPage';
import { AuthPage } from './pages/AuthPage';
import { BuyerDashboardPage } from './pages/BuyerDashboardPage';
import {
  DeleteAccountPage,
  HelpSupportPage,
  PrivacyPolicyPage,
  RefundsPolicyPage,
  TermsPage,
} from './pages/CompliancePages';
import { DealDetailPage, DealsPage } from './pages/DealsPage';
import { DemoGuidePage } from './pages/DemoGuidePage';
import { FarmerDashboardPage } from './pages/FarmerDashboardPage';
import { HomePage } from './pages/HomePage';
import { LogisticsPage } from './pages/LogisticsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PricesPage } from './pages/PricesPage';
import { TransporterConsolePage } from './pages/TransporterConsolePage';

function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">Page Not Found</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">The requested MandiMitra view does not exist.</p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-[44px] items-center rounded-[2px] bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-ink)]"
      >
        Return Home
      </Link>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <LocaleProvider>
        <AuthProvider>
          <BrowserRouter>
            <SmoothScrollController />
            <div className="relative flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
              <div aria-hidden="true" className="surface-grain pointer-events-none fixed inset-0 z-0" />
              <Navbar />
              <main className="relative z-10 flex-1">
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/auctions" element={<AuctionsPage />} />
                  <Route path="/auctions/:id" element={<AuctionRoomPage />} />
                  <Route path="/prices" element={<PricesPage />} />
                  <Route path="/logistics" element={<LogisticsPage />} />
                  <Route path="/farmer" element={<FarmerDashboardPage />} />
                  <Route path="/buyer" element={<BuyerDashboardPage />} />
                  <Route path="/transporter" element={<TransporterConsolePage />} />
                  <Route path="/deals" element={<DealsPage />} />
                  <Route path="/deals/:id" element={<DealDetailPage />} />
                  <Route path="/admin" element={<AdminConsolePage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/mobile" element={<DemoGuidePage />} />
                  <Route path="/demo-guide" element={<DemoGuidePage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/refunds" element={<RefundsPolicyPage />} />
                  <Route path="/delete-account" element={<DeleteAccountPage />} />
                  <Route path="/help" element={<HelpSupportPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </BrowserRouter>
        </AuthProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}

export default App;
