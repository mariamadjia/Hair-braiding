"use client";

import { useEffect, useState, lazy, Suspense } from "react";
import { Scissors } from "lucide-react";
import { AdminButton, AdminCard, AdminEmptyState, AdminLoadError, AdminLoading, AdminPage, AdminPageHeader, confirmDiscard } from "@/components/admin/AdminUI";
import type {
  CategoriesData,
  CategorySummary,
  SubcategorySummary,
} from "@/lib/booking-types";
import { EditorPanel } from "./components/EditorPanel";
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

type Selection =
  | { type: "root" }
  | { type: "category"; catSlug: string }
  | { type: "subcategory"; catSlug: string; subSlug: string };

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
  const [data, setData] = useState<CategoriesData | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [selection, setSelection] = useState<Selection>({ type: "root" });
  const [currentSection, setCurrentSection] = useState("dashboard");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    null,
  );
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

  // New state for subcategory lazy loading
  const [subcategorySummariesCache, setSubcategorySummariesCache] = useState<
    Map<string, SubcategorySummary[]>
  >(new Map());
  const [subcategoryDetailsCache, setSubcategoryDetailsCache] = useState<
    Map<string, any>
  >(new Map());
  const [categoryDetailsCache, setCategoryDetailsCache] = useState<
    Map<string, any>
  >(new Map());
  const [isLoadingSubcategorySummaries, setIsLoadingSubcategorySummaries] =
    useState(false);
  const [isLoadingSubcategoryDetail, setIsLoadingSubcategoryDetail] =
    useState(false);
  const [loadingSubcategorySlug, setLoadingSubcategorySlug] = useState<
    string | null
  >(null);
  const [cacheVersion, setCacheVersion] = useState(0); // For cache invalidation

  const loadCategories = async (jwtToken: string) => {
    try {
      if (!jwtToken) {
        setToken("");
        setError("You have been signed out. Sign in again.");
        return;
      }

      const res = await fetch("/api/admin/categories", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("auth_token");
          sessionStorage.removeItem("auth_token");
          setToken("");
          setError("You have been signed out. Sign in again.");
          throw new Error("Unauthorized");
        }
        throw new Error(`Failed to load categories: ${res.status}`);
      }

      const json = await res.json();
      setData(json);
      setError("");
    } catch (err: any) {
      if (err.message !== "Unauthorized") {
        console.error("Failed to load categories:", err);
        setError("The services could not be loaded. Try again.");
      }
    }
  };

  // Consolidated cache invalidation
  const invalidateCaches = (
    scope?: "all" | "category" | "subcategory",
    slug?: string,
  ) => {
    if (scope === "all" || !scope) {
      setCategorySummaries([]);
      setSubcategorySummariesCache(new Map());
      setSubcategoryDetailsCache(new Map());
      setCategoryDetailsCache(new Map());
      setCacheVersion((prev) => prev + 1);
    } else if (scope === "category" && slug) {
      setCategorySummaries((prev) => prev.filter((cat) => cat.slug !== slug));
      setCategoryDetailsCache((prev) => {
        const next = new Map(prev);
        next.delete(slug);
        return next;
      });
      setSubcategorySummariesCache((prev) => {
        const next = new Map(prev);
        next.delete(slug);
        return next;
      });
      setCacheVersion((prev) => prev + 1);
    } else if (scope === "subcategory" && slug) {
      setSubcategoryDetailsCache((prev) => {
        const next = new Map(prev);
        next.delete(slug);
        return next;
      });
      setCacheVersion((prev) => prev + 1);
    }
  };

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
      console.log(
        "[ADMIN PAGE] Loading category summaries with token:",
        jwtToken.substring(0, 20) + "...",
      );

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

  // New subcategory loading functions
  const loadSubcategorySummaries = async (
    categorySlug: string,
    jwtToken: string,
    forceRefresh = false,
  ) => {
    try {
      if (!jwtToken) {
        setToken("");
        setError("You have been signed out. Sign in again.");
        return [];
      }

      // Check cache first
      if (!forceRefresh && subcategorySummariesCache.has(categorySlug)) {
        return subcategorySummariesCache.get(categorySlug)!;
      }

      setIsLoadingSubcategorySummaries(true);
      console.log(
        "[ADMIN PAGE] Loading subcategory summaries for category:",
        categorySlug,
      );

      const res = await fetch(
        `/api/admin/categories/${categorySlug}/subcategories`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${jwtToken}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        },
      );

      console.log(
        "[ADMIN PAGE] Subcategory summaries response status:",
        res.status,
      );

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("auth_token");
          sessionStorage.removeItem("auth_token");
          setToken("");
          setError("You have been signed out. Sign in again.");
          throw new Error("Unauthorized");
        }
        throw new Error(`Failed to load subcategory summaries: ${res.status}`);
      }

      const summaries: SubcategorySummary[] = await res.json();
      console.log(
        "[ADMIN PAGE] Loaded subcategory summaries:",
        summaries.length,
      );

      // Cache the result
      setSubcategorySummariesCache((prev) =>
        new Map(prev).set(categorySlug, summaries),
      );

      setError("");
      return summaries;
    } catch (err: any) {
      if (err.message !== "Unauthorized") {
        console.error("Failed to load subcategory summaries:", err);
        setError(
          "The styles could not be loaded. Try again.",
        );
      }
      return [];
    } finally {
      setIsLoadingSubcategorySummaries(false);
    }
  };

  const loadSubcategoryDetail = async (slug: string, jwtToken: string) => {
    try {
      if (!jwtToken) {
        setToken("");
        setError("You have been signed out. Sign in again.");
        return null;
      }

      // Check cache first
      if (subcategoryDetailsCache.has(slug)) {
        return subcategoryDetailsCache.get(slug)!;
      }

      setIsLoadingSubcategoryDetail(true);
      setLoadingSubcategorySlug(slug);
      console.log("[ADMIN PAGE] Loading subcategory detail:", slug);

      const res = await fetch(`/api/admin/subcategories/${slug}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });

      console.log(
        "[ADMIN PAGE] Subcategory detail response status:",
        res.status,
      );

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("auth_token");
          sessionStorage.removeItem("auth_token");
          setToken("");
          setError("You have been signed out. Sign in again.");
          throw new Error("Unauthorized");
        }
        throw new Error(`Failed to load subcategory detail: ${res.status}`);
      }

      const subcategoryDetail: any = await res.json();
      console.log("[ADMIN PAGE] Loaded subcategory detail:", slug);

      // Cache the result
      setSubcategoryDetailsCache((prev) =>
        new Map(prev).set(slug, subcategoryDetail),
      );

      setError("");
      return subcategoryDetail;
    } catch (err: any) {
      if (err.message !== "Unauthorized") {
        console.error("Failed to load subcategory detail:", err);
        setError(
          "The style could not be loaded. Try again.",
        );
      }
      return null;
    } finally {
      setIsLoadingSubcategoryDetail(false);
      setLoadingSubcategorySlug(null);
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

  useEffect(() => {
    if (token && currentSection === "categories" && !data)
      void loadCategories(token);
  }, [token, currentSection, data]);

  const handleUpdate = (updated: CategoriesData | any) => {
    // Some optimized mutation routes return { success: true } or a single saved item.
    // Only replace the old full data state when a real category tree is returned.
    if (updated && Array.isArray(updated.categories)) {
      setData(updated as CategoriesData);
    }
  };

  const upsertCategorySummary = (summary: CategorySummary) => {
    setCategorySummaries((prev) => {
      const existingIndex = prev.findIndex(
        (cat) =>
          cat.slug === summary.slug || (summary.id && cat.id === summary.id),
      );
      if (existingIndex === -1) {
        return [...prev, summary].sort(
          (a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999),
        );
      }

      const next = [...prev];
      next[existingIndex] = { ...next[existingIndex], ...summary };
      return next.sort(
        (a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999),
      );
    });
  };

  const removeCategorySummary = (slug: string) => {
    setCategorySummaries((prev) => prev.filter((cat) => cat.slug !== slug));
    setCategoryDetailsCache((prev) => {
      const next = new Map(prev);
      next.delete(slug);
      return next;
    });
    setSubcategorySummariesCache((prev) => {
      const next = new Map(prev);
      next.delete(slug);
      return next;
    });
    if (selection.type !== "root" && selection.catSlug === slug) {
      setSelection({ type: "root" });
    }
  };

  const upsertSubcategorySummary = (
    categorySlug: string,
    summary: SubcategorySummary,
  ) => {
    setSubcategorySummariesCache((prev) => {
      const next = new Map(prev);
      const current = next.get(categorySlug) ?? [];
      const existingIndex = current.findIndex(
        (sub) =>
          sub.slug === summary.slug || (summary.id && sub.id === summary.id),
      );

      if (existingIndex === -1) {
        next.set(
          categorySlug,
          [...current, summary].sort(
            (a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999),
          ),
        );
      } else {
        const updated = [...current];
        updated[existingIndex] = { ...updated[existingIndex], ...summary };
        next.set(
          categorySlug,
          updated.sort(
            (a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999),
          ),
        );
      }

      return next;
    });

    setCategoryDetailsCache((prev) => {
      const cat = prev.get(categorySlug);
      if (!cat) return prev;

      const currentSubs = cat.subcategories ?? [];
      const existingIndex = currentSubs.findIndex(
        (sub: any) =>
          sub.slug === summary.slug || (summary.id && sub.id === summary.id),
      );
      const nextSubs = [...currentSubs];

      if (existingIndex === -1) {
        nextSubs.push({ ...summary, items: [] } as any);
      } else {
        nextSubs[existingIndex] = { ...nextSubs[existingIndex], ...summary };
      }

      const next = new Map(prev);
      next.set(categorySlug, { ...cat, subcategories: nextSubs });
      return next;
    });
  };

  const removeSubcategorySummary = (categorySlug: string, subSlug: string) => {
    setSubcategorySummariesCache((prev) => {
      const next = new Map(prev);
      next.set(
        categorySlug,
        (next.get(categorySlug) ?? []).filter((sub) => sub.slug !== subSlug),
      );
      return next;
    });

    setSubcategoryDetailsCache((prev) => {
      const next = new Map(prev);
      next.delete(subSlug);
      return next;
    });

    setCategoryDetailsCache((prev) => {
      const cat = prev.get(categorySlug);
      if (!cat) return prev;

      const next = new Map(prev);
      next.set(categorySlug, {
        ...cat,
        subcategories: (cat.subcategories ?? []).filter(
          (sub: any) => sub.slug !== subSlug,
        ),
      });
      return next;
    });

    if (
      selection.type === "subcategory" &&
      selection.catSlug === categorySlug &&
      selection.subSlug === subSlug
    ) {
      setSelection({ type: "category", catSlug: categorySlug });
    }
  };

  const refreshSubcategorySummaries = async (categorySlug: string) => {
    setSubcategorySummariesCache((prev) => {
      const next = new Map(prev);
      next.delete(categorySlug);
      return next;
    });
    setCategoryDetailsCache((prev) => {
      const next = new Map(prev);
      next.delete(categorySlug);
      return next;
    });
    return loadSubcategorySummaries(categorySlug, token, true);
  };

  const refreshCategorySummaries = async () => {
    invalidateCaches("all");
    return loadCategorySummaries(token);
  };

  const refreshSubcategoryDetail = async (slug: string) => {
    invalidateCaches("subcategory", slug);
    try {
      const res = await fetch(`/api/admin/subcategories/${slug}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const fresh = await res.json();
        setSubcategoryDetailsCache((prev) => new Map(prev).set(slug, fresh));
        return fresh;
      }
    } catch (err) {
      console.error("Failed to refresh subcategory detail:", err);
    }
    return null;
  };

  const handleSelectionChange = async (newSelection: Selection) => {
    setSelection(newSelection);
  };

  const handleLogout = async () => {
    await authApi.logout();
    setToken("");
    setAdminUser(null);
  };

  const handleSectionChange = async (section: string) => {
    const unsaved = document.documentElement.dataset;
    if (section !== currentSection && unsaved.pricingDirty === "true" && !(await confirmDiscard("your price changes"))) return;
    if (section !== currentSection && unsaved.servicesContentDirty === "true" && !(await confirmDiscard("your Services page changes"))) return;
    if (section !== currentSection && unsaved.homepageDirty === "true" && !(await confirmDiscard("the braid book"))) return;
    if (unsaved.servicesDirty === "true" && !(await confirmDiscard("your changes to this service"))) return;
    setCurrentSection(section);
    const url = new URL(window.location.href);
    url.searchParams.set("section", section);
    if (section !== "pricing") url.searchParams.delete("pricingTab");
    window.history.pushState({}, "", url);
    if (section !== "customers") setSelectedCustomerId(null);
    // Reset selection when changing sections
    if (section === "categories" || section === "services-content") {
      setSelection({ type: "root" });
      // Gallery and Services share category/subcategory displayOrder.
      // Refresh instead of reusing a cache that may predate a Gallery edit.
      void refreshCategorySummaries();
    }
  };

  const handleGalleryCategoryEdit = (item: {
    slug?: string;
    link?: string;
  }) => {
    const categorySlug = item.slug || item.link?.replace(/^\/+/, "");
    if (!categorySlug) return;

    setCurrentSection("categories");
    setSelection({ type: "category", catSlug: categorySlug });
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
  const openCategory = selection.type === "root" ? null : categorySummaries.find((category) => category.slug === selection.catSlug);
  const openStyle = selection.type === "subcategory" ? subcategoryDetailsCache.get(selection.subSlug)?.name : undefined;
  const crumb = currentSection === "categories" && openCategory ? [openCategory.name, openStyle].filter(Boolean).join(" › ") : undefined;

  const servicesPage = isLoadingSummaries ? (
    <AdminLoading label="Loading services…" />
  ) : categorySummaries.length === 0 ? (
    <AdminPage>
      <AdminPageHeader title="Services" />
      {error ? <AdminLoadError onRetry={() => void loadCategorySummaries(token)}>{error}</AdminLoadError> : <AdminCard>
        <AdminEmptyState
          icon={<Scissors />}
          title="No services found"
          description="Nothing came back from the server. Try again in a moment."
          action={<AdminButton onClick={() => loadCategorySummaries(token)}>Try again</AdminButton>}
        />
      </AdminCard>}
    </AdminPage>
  ) : (
    <EditorPanel
      data={data ?? { defaultBookingUrl: "", categories: [] }}
      selection={selection}
      setSelection={handleSelectionChange}
      token={token}
      onUpdate={handleUpdate}
      categorySummaries={categorySummaries}
      subcategoryDetailsCache={subcategoryDetailsCache}
      onLoadSubcategorySummaries={loadSubcategorySummaries}
      onLoadSubcategoryDetail={loadSubcategoryDetail}
      isLoadingSubcategorySummaries={isLoadingSubcategorySummaries}
      isLoadingSubcategoryDetail={isLoadingSubcategoryDetail}
      loadingSubcategorySlug={loadingSubcategorySlug}
      onCategoryCreated={upsertCategorySummary}
      onCategoryDeleted={removeCategorySummary}
      onCategoryUpdated={upsertCategorySummary}
      onCategorySummariesRefresh={refreshCategorySummaries}
      onSubcategoryCreated={upsertSubcategorySummary}
      onSubcategoryDeleted={removeSubcategorySummary}
      onSubcategoryUpdated={upsertSubcategorySummary}
      onSubcategorySummariesRefresh={refreshSubcategorySummaries}
      onSubcategoryUpdate={refreshSubcategoryDetail}
    />
  );

  const pages: Record<string, () => React.ReactNode> = {
    dashboard: () => <Dashboard token={token} categorySummaries={categorySummaries} servicesLoading={isLoadingSummaries} onNavigate={handleSectionChange} />,
    categories: () => servicesPage,
    "services-content": () => (
      <ServicesPageContentEditor
        categorySummaries={categorySummaries}
        token={token}
        onCategoriesRefresh={refreshCategorySummaries}
        loading={isLoadingSummaries}
        loadError={error}
        onEditCategory={async (slug) => {
          await handleSectionChange("categories");
          setSelection({ type: "category", catSlug: slug });
        }}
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
    bookings: () => <AppointmentManagement />,
    inbox: () => <AdminInbox onUnreadCountChange={setUnreadInboxCount} />,
    availability: () => <AvailabilitySettings />,
    customers: () =>
      selectedCustomerId ? (
        <CustomerDetails customerId={selectedCustomerId} onBack={() => setSelectedCustomerId(null)} />
      ) : (
        <CustomerTable onViewDetails={setSelectedCustomerId} state={customerListState} onStateChange={setCustomerListState} />
      ),
    staff: () => <StaffManagement />,
    pricing: () => <PricingManagement token={token} />,
    reports: () => <BookingReports />,
    administrators: () => <AdministratorsSettings />,
    notifications: () => <NotificationsWorkspace />,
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
    <AdminFrame section={currentSection} crumb={crumb} token={token} adminName={adminName} unreadInboxCount={unreadInboxCount} onUnreadInboxCount={setUnreadInboxCount} onNavigate={handleSectionChange} onLogout={handleLogout}>
      <Suspense fallback={<AdminLoading />}>{(pages[currentSection] ?? comingSoon)()}</Suspense>
    </AdminFrame>
  );
}
