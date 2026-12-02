import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation } from "react-router-dom";
import { Suspense, useEffect } from "react";
import { useAuth } from "./hooks/useAuth";
import { AuthProvider } from "./providers/AuthProvider";
import { ThemeProvider } from "./providers/ThemeProvider";
import AppLayout from "./layouts/AppLayout";
import { DevErrorBoundary } from "@/components/diagnostics/DevErrorBoundary";
import { RouteErrorBoundary } from "@/components/diagnostics/RouteErrorBoundary";
import { RenderProfiler } from "@/components/diagnostics/RenderProfiler";
import { lazyWithRetry } from "./lib/lazyWithRetry";
import { isCapacitorNative } from "./services/otaUpdateService";
import { MobileAppRedirectBanner } from "@/components/shared/MobileAppRedirectBanner";
import { checkAndAutoRedirectMobile } from "@/lib/mobileAppRedirect";
import { FirstLaunchState } from "@/components/dashboard/FirstLaunchState";
import { DashboardDataProvider } from "@/providers/DashboardDataProvider";

// Protected app pages — wrapped with retry and chunk recovery
const Dashboard = lazyWithRetry(() => import("./pages/Dashboard"));
const Journey = lazyWithRetry(() => import("./pages/Journey"));
const Quests = lazyWithRetry(() => import("./pages/Quests"));
const Mentor = lazyWithRetry(() => import("./pages/Mentor"));
const Profile = lazyWithRetry(() => import("./pages/Profile"));
const Settings = lazyWithRetry(() => import("./pages/Settings"));
const QuestHistory = lazyWithRetry(() => import("./pages/QuestHistory"));
const Subscription = lazyWithRetry(() => import("./pages/Subscription"));

// Auth and standalone pages — wrapped with retry and chunk recovery
const Auth = lazyWithRetry(() => import("./pages/Auth"));
const Landing = lazyWithRetry(() => import("./pages/Landing"));
const Paywall = lazyWithRetry(() => import("./pages/Paywall"));
const NotFound = lazyWithRetry(() => import("./pages/NotFound"));
const PrivacyPolicy = lazyWithRetry(() => import("./pages/legal/PrivacyPolicy"));
const TermsAndConditions = lazyWithRetry(() => import("./pages/legal/TermsAndConditions"));
const CookiePolicy = lazyWithRetry(() => import("./pages/legal/CookiePolicy"));
const RefundPolicy = lazyWithRetry(() => import("./pages/legal/RefundPolicy"));
const AccountDeletion = lazyWithRetry(() => import("./pages/legal/AccountDeletion"));

const queryClient = new QueryClient();

import { AtomDemo, CockpitRouteSkeleton } from "@/components/ui/loading-screen";

// Atom-based loading indicator — sleek, responsive, and aligned with Kinetic precision aesthetic (frameless)
function CenteredSpinner() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 text-foreground select-none">
      <div className="flex items-center justify-center">
        <AtomDemo />
      </div>
    </div>
  );
}

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <CenteredSpinner />;
  }

  if (!user) {
    if (isCapacitorNative()) {
      return <Navigate to="/auth" replace />;
    }
    return (
      <Suspense fallback={<CenteredSpinner />}>
        <Landing />
      </Suspense>
    );
  }

  return <>{children}</>;
};

// Root layout for every authenticated /… route. AppLayout (and the SystemBar nav inside it)
// mounts ONCE here and stays mounted across every in-app navigation.
// Suspense wraps only <Outlet /> (the page content), scoped to the content area.
// RouteErrorBoundary isolates page-level render crashes so that navigation remains fully functional.
const ProtectedLayout = () => {
  const { profile, loading } = useAuth();
  const location = useLocation();

  // If user hasn't completed onboarding, restrict navigation strictly to "/" or "/subscription"
  if (!loading && profile && !profile.has_completed_first_launch && location.pathname !== "/" && location.pathname !== "/subscription") {
    return <Navigate to="/" replace />;
  }

  return (
    <ProtectedRoute>
      <AppLayout>
        <RouteErrorBoundary>
          <Suspense fallback={<CockpitRouteSkeleton />}>
            <Outlet />
          </Suspense>
        </RouteErrorBoundary>
      </AppLayout>
    </ProtectedRoute>
  );
};

const OnboardingRoute = () => {
  const { user, profile } = useAuth();
  return (
    <DashboardDataProvider userId={user?.id} timezone={profile?.timezone}>
      <FirstLaunchState name={profile?.username || "Operator"} />
    </DashboardDataProvider>
  );
};

const App = () => {
  useEffect(() => {
    checkAndAutoRedirectMobile();
  }, []);

  return (
    <DevErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="Monarch" defaultMode="system">
          <TooltipProvider delayDuration={260} skipDelayDuration={450}>
            <Toaster />
            <Sonner />
            <MobileAppRedirectBanner />
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                {/* Auth/landing/404 — no persistent shell, each gets
                    its own small Suspense boundary rather than sharing
                    one root-level boundary with the protected routes. */}
                <Route path="/auth" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary>
                      <RenderProfiler id="Auth"><Auth /></RenderProfiler>
                    </RouteErrorBoundary>
                  </Suspense>
                } />

                <Route path="/onboarding" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary>
                      <OnboardingRoute />
                    </RouteErrorBoundary>
                  </Suspense>
                } />

                <Route path="/paywall" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary>
                      <RenderProfiler id="Paywall"><Paywall /></RenderProfiler>
                    </RouteErrorBoundary>
                  </Suspense>
                } />

                <Route path="/privacy" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary><PrivacyPolicy /></RouteErrorBoundary>
                  </Suspense>
                } />
                <Route path="/terms" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary><TermsAndConditions /></RouteErrorBoundary>
                  </Suspense>
                } />
                <Route path="/cookies" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary><CookiePolicy /></RouteErrorBoundary>
                  </Suspense>
                } />
                <Route path="/refund-policy" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary><RefundPolicy /></RouteErrorBoundary>
                  </Suspense>
                } />
                <Route path="/account-deletion" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <RouteErrorBoundary><AccountDeletion /></RouteErrorBoundary>
                  </Suspense>
                } />

                {/* Protected app routes — AppLayout is a persistent layout route.
                    Children render inside ProtectedLayout via Outlet with RouteErrorBoundary protection. */}
                <Route element={<ProtectedLayout />}>
                  <Route path="/" element={<RenderProfiler id="Dashboard"><Dashboard /></RenderProfiler>} />
                  <Route path="/journey" element={<RenderProfiler id="Journey"><Journey /></RenderProfiler>} />
                  <Route path="/quests" element={<RenderProfiler id="Quests"><Quests /></RenderProfiler>} />
                  <Route path="/tasks" element={<Navigate to="/quests" replace />} />
                  <Route path="/mentor" element={<RenderProfiler id="Mentor"><Mentor /></RenderProfiler>} />
                  <Route path="/profile" element={<RenderProfiler id="Profile"><Profile /></RenderProfiler>} />
                  <Route path="/profile/history" element={<RenderProfiler id="QuestHistory"><QuestHistory /></RenderProfiler>} />
                  <Route path="/history" element={<Navigate to="/profile/history" replace />} />
                  <Route path="/quests/history" element={<Navigate to="/profile/history" replace />} />
                  <Route path="/tasks/history" element={<Navigate to="/profile/history" replace />} />
                  <Route path="/profile/settings" element={<RenderProfiler id="Settings"><Settings /></RenderProfiler>} />
                  <Route path="/settings" element={<Navigate to="/profile/settings" replace />} />
                  <Route path="/subscription" element={<RenderProfiler id="Subscription"><Subscription /></RenderProfiler>} />
                  <Route path="/plan" element={<Navigate to="/subscription" replace />} />
                  <Route path="/pricing" element={<Navigate to="/subscription" replace />} />
                </Route>

                <Route path="*" element={
                  <Suspense fallback={<CenteredSpinner />}>
                    <NotFound />
                  </Suspense>
                } />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </DevErrorBoundary>
  );
};

export default App;
