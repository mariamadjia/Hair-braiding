"use client";

import { useEffect, useState, lazy, Suspense } from "react";
import { AdminEmptyState, AdminLoading, AdminPage, AdminPageHeader, confirmDiscard } from "@/components/admin/AdminUI";
import type { CategorySummary } from "@/lib/booking-types";
import { AdminFrame } from "./components/AdminFrame";
import { clearDashboardMemory } from "./dashboard-memory";
import { sectionTrail } from "./navigation";
import { authApi } from "@/lib/api/auth";
import type { CustomerListState } from "@/components/CustomerTable";
import { AdminSignIn } from "./components/AdminSignIn";

// Lazy load heavy components
const loadDashboardCode = () => import("./components/Dashboard");
const Dashboard = lazy(() =>
  loadDashboardCode().then((m) => ({ default: m.Dashboard })),
);
const ServicesPage = lazy(() =>
  import("./components/services/ServicesPage").then((m) => ({
    default: m.ServicesPage,
  })),
);
const GalleryAdminNew = lazy(() =>
  import("./components/GalleryAdminNew").then((m) => ({
    default: m.GalleryAdminNew,
  })),
);
const ProfileSection = lazy(() =>
  import("./components/ProfileSection").then((m) => ({
    default: m.ProfileSection,
  })),
);
const HomePageEditor = lazy(() =>
  import("./components/HomePageEditor").then((m) => ({
    default: m.HomePageEditor,
  })),
);
const AppointmentManagement = lazy(() =>
  import("@/components/AppointmentManagement").then((m) => ({
    default: m.default,
  })),
);
const NotificationsWorkspace = lazy(() =>
  import("@/components/NotificationsWorkspace").then((m) => ({
    default: m.default,
  })),
);
const AdminInbox = lazy(() =>
  import("@/components/AdminInbox").then((m) => ({ default: m.default })),
);
const AvailabilitySettings = lazy(() =>
  import("@/components/AvailabilitySettings").then((m) => ({
    default: m.default,
  })),
);
const CustomerTable = lazy(() =>
  import("@/components/CustomerTable").then((m) => ({ default: m.default })),
);
const CustomerDetails = lazy(() =>
  import("@/components/CustomerDetails").then((m) => ({ default: m.default })),
);
const PricingManagement = lazy(() =>
  import("./components/PricingManagement").then((m) => ({
    default: m.PricingManagement,
  })),
);
const BookingReports = lazy(() => import("@/components/BookingReports"));
const StaffManagement = lazy(() => import("@/components/StaffManagement"));
const AdministratorsSettings = lazy(() =>
  import("./components/AdministratorsSettings").then((m) => ({
    default: m.AdministratorsSettings,
  })),
);
const ServicesPageContentEditor = lazy(() =>
  import("./components/ServicesPageContentEditor").then((m) => ({
    default: m.ServicesPageContentEditor,
  })),
);

export default function AdminHome() {
  const [token, setToken] = useState("");
  const [adminUser, setAdminUser] = useState<{
    firstName: string;
    lastName: string;
    email: string;
    createdAt?: string | null;
    lastLogin?: string | null;
  } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  // Each visit to Services starts fresh, sometimes with one category ready to edit.
  const [servicesVisit, setServicesVisit] = useState<{
    id: number;
    category?: string;
  }>({ id: 0 });
  const [currentSection, setCurrentSection] = useState("dashboard");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    null,
  );
  // The appointment to show when Appointments is opened from another page.
  const [appointmentToOpen, setAppointmentToOpen] = useState<number | null>(null);
  const [customerListState, setCustomerListState] = useState<CustomerListState>(
    {
      query: "",
      segment: "ALL",
      sort: "NAME_ASC",
      page: 0,
    },
  );

  const [unreadInboxCount, setUnreadInboxCount] = useState(0);

  // New state for lazy loading
  const [categorySummaries, setCategorySummaries] = useState<CategorySummary[]>(
    [],
  );
  const [isLoadingSummaries, setIsLoadingSummaries] = useState(false);

  // Warm up the backend on page load (prevents cold start delay)
  const pingBackend = () => {
    const apiUrl =
      process.env.NEXT_PUBLIC_API_URL ||
      "https://backend-hairbraiding.onrender.com";
    fetch(`${apiUrl}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    }).catch(() => {});
  };

  // New optimized loading functions
  const loadCategorySummaries = async (jwtToken: string) => {
    try {
      if (!jwtToken) {
        setToken("");
        setError("You have been signed out. Sign in again.");
        return;
      }

      setIsLoadingSummaries(true);
      const res = await fetch("/api/admin/categories/summaries", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });

      console.log("[ADMIN PAGE] Summaries response status:", res.status);

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          console.error("[ADMIN PAGE] Unauthorized access to summaries");
          localStorage.removeItem("auth_token");
          sessionStorage.removeItem("auth_token");
          setToken("");
          setError("You have been signed out. Sign in again.");
          throw new Error("Unauthorized");
        }
        throw new Error(`Failed to load category summaries: ${res.status}`);
      }

      const summaries: CategorySummary[] = await res.json();
      console.log("[ADMIN PAGE] Loaded summaries:", summaries.length);
      setCategorySummaries(summaries);
      setError("");
    } catch (err: any) {
      if (err.message !== "Unauthorized") {
        console.error("Failed to load category summaries:", err);
        setError(
          "The services could not be loaded. Try again.",
        );
      }
    } finally {
      setIsLoadingSummaries(false);
    }
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      setError("Enter your email and password.");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const response = await authApi.login({
        email,
        password,
        rememberDevice: rememberMe,
      });
      setAdminUser(response.admin);
      setToken("cookie-session");
      setIsAuthChecking(false);
      // Only load category summaries initially, full data loaded on-demand
      void loadCategorySummaries("cookie-session");
    } catch (err: any) {
      setError(err.message || "That email or password is not right.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async (credential: string) => {
    setIsLoading(true);
    setError("");
    try {
      const response = await authApi.loginWithGoogle(credential, rememberMe);
      setAdminUser(response.admin);
      setToken("cookie-session");
      setIsAuthChecking(false);
      void loadCategorySummaries("cookie-session");
    } catch (err: any) {
      setError(
        err.message || "This Google account is not approved for admin access.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const checkAuthAndLoad = async () => {
      const section = new URLSearchParams(window.location.search).get("section");
      // Get the dashboard ready while the sign-in is being checked.
      if (!section || section === "dashboard") void loadDashboardCode().then((m) => m.startDashboardEarly()).catch(() => undefined);
      try {
        const session = await authApi.session();
        setAdminUser(session.admin);
        if (section) setCurrentSection(section);
        setToken("cookie-session");
        // The page opens now; the list of services arrives on its own.
        void loadCategorySummaries("cookie-session");
      } catch {
        setToken("");
        setAdminUser(null);
        pingBackend();
      } finally {
        setIsAuthChecking(false);
      }

      if (section) setCurrentSection(section);

      // Note: do NOT auto-select a category from URL params; let the user click it.
      // Doing so before summaries load shows a broken loading state.
    };

    checkAuthAndLoad();
  }, []);

  // Nothing from the dashboard is kept once nobody is signed in.
  useEffect(() => {
    if (!token && !isAuthChecking) clearDashboardMemory();
  }, [token, isAuthChecking]);

  useEffect(() => {
    if (!token) return;

    const renewSession = () => {
      if (document.visibilityState !== "visible") return;
      void authApi.session().catch(() => {
        // A temporary network failure should not interrupt active admin work.
        // Protected requests will still require a valid session.
      });
    };
    const interval = window.setInterval(renewSession, 10 * 60 * 1000);
    window.addEventListener("focus", renewSession);
    document.addEventListener("visibilitychange", renewSession);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", renewSession);
      document.removeEventListener("visibilitychange", renewSession);
    };
  }, [token]);

  const refreshCategorySummaries = async () => {
    setCategorySummaries([]);
    return loadCategorySummaries(token);
  };

  const handleLogout = async () => {
    await authApi.logout();
    setToken("");
    setAdminUser(null);
  };

  const handleSectionChange = async (section: string, category?: string, appointmentId?: number) => {
    const unsaved = document.documentElement.dataset;
    if (section !== currentSection && unsaved.pricingDirty === "true" && !(await confirmDiscard("your price changes"))) return;
    if (section !== currentSection && unsaved.servicesContentDirty === "true" && !(await confirmDiscard("your Services page changes"))) return;
    if (section !== currentSection && unsaved.homepageDirty === "true" && !(await confirmDiscard("the braid book"))) return;
    if (unsaved.servicesDirty === "true" && !(await confirmDiscard("your changes to this style"))) return;
    if (section !== currentSection && unsaved.messagesDirty === "true" && !(await confirmDiscard("your changes to the message wording"))) return;
    setAppointmentToOpen(appointmentId ?? null);
    setCurrentSection(section);
    const url = new URL(window.location.href);
    url.searchParams.set("section", section);
    window.history.pushState({}, "", url);
    if (section !== "customers") setSelectedCustomerId(null);
    if (section === "categories") setServicesVisit((visit) => ({ id: visit.id + 1, category }));
    if (section === "categories" || section === "services-content") {
      // Gallery and Services share category/subcategory displayOrder.
      // Refresh instead of reusing a cache that may predate a Gallery edit.
      void refreshCategorySummaries();
    }
  };

  if (!token && !isAuthChecking) {
    return (
      <AdminSignIn
        email={email}
        password={password}
        rememberDevice={rememberMe}
        error={error}
        loading={isLoading}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onRememberChange={setRememberMe}
        onPasswordSignIn={handleSignIn}
        onGoogleSignIn={handleGoogleSignIn}
        onForgotPassword={async () => {
          if (!email.trim()) {
            setError("Enter your administrator email first.");
            return;
          }
          try {
            const response = await authApi.forgotPassword({ email });
            setError(response.message);
          } catch (e: any) {
            setError(e.message);
          }
        }}
      />
    );
  }

  if (isAuthChecking) return <AdminLoading className="min-h-dvh" />;

  const adminName = adminUser ? `${adminUser.firstName} ${adminUser.lastName}` : "Admin";
  const pages: Record<string, () => React.ReactNode> = {
    dashboard: () => <Dashboard token={token} categorySummaries={categorySummaries} servicesLoading={isLoadingSummaries} onNavigate={(section) => handleSectionChange(section)} />,
    categories: () => (
      <ServicesPage
        key={servicesVisit.id}
        token={token}
        categorySummaries={categorySummaries}
        openCategory={servicesVisit.category}
        onChanged={() => void loadCategorySummaries(token)}
        onSignedOut={() => {
          setToken("");
          setError("You have been signed out. Sign in again.");
        }}
      />
    ),
    "services-content": () => (
      <ServicesPageContentEditor
        categorySummaries={categorySummaries}
        token={token}
        onCategoriesRefresh={refreshCategorySummaries}
        loading={isLoadingSummaries}
        loadError={error}
        onEditCategory={(slug) => handleSectionChange("categories", slug)}
      />
    ),
    gallery: () => <GalleryAdminNew />,
    homepage: () => <HomePageEditor />,
    profile: () => (
      <ProfileSection
        adminName={adminName}
        adminEmail={adminUser?.email}
        memberSince={adminUser?.createdAt}
        lastLogin={adminUser?.lastLogin}
      />
    ),
    bookings: () => <AppointmentManagement openAppointmentId={appointmentToOpen} />,
    inbox: () => <AdminInbox onUnreadCountChange={setUnreadInboxCount} />,
    availability: () => <AvailabilitySettings />,
    customers: () => (
      <>
        <CustomerTable onViewDetails={setSelectedCustomerId} state={customerListState} onStateChange={setCustomerListState} />
        {selectedCustomerId && <CustomerDetails key={selectedCustomerId} customerId={selectedCustomerId} onClose={() => setSelectedCustomerId(null)} />}
      </>
    ),
    staff: () => <StaffManagement />,
    pricing: () => <PricingManagement token={token} />,
    reports: () => <BookingReports />,
    administrators: () => <AdministratorsSettings />,
    notifications: () => <NotificationsWorkspace onOpenAppointment={(id) => void handleSectionChange("bookings", undefined, id)} />,
  };

  const comingSoon = () => (
    <AdminPage>
      <AdminPageHeader title={sectionTrail(currentSection).at(-1)} />
      <section className="admin-card">
        <AdminEmptyState title="Coming soon" description="This page is not ready yet. There is nothing you need to do here." />
      </section>
    </AdminPage>
  );

  return (
    <AdminFrame section={currentSection} token={token} adminName={adminName} unreadInboxCount={unreadInboxCount} onUnreadInboxCount={setUnreadInboxCount} onNavigate={(section) => handleSectionChange(section)} onLogout={handleLogout}>
      <Suspense fallback={<AdminLoading />}>{(pages[currentSection] ?? comingSoon)()}</Suspense>
    </AdminFrame>
  );
}
