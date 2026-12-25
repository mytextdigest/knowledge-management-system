"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Book,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  CreditCard,
  FileCheck2,
  HelpCircle,
  Home,
  KeyRound,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  MessageSquare,
  Plus,
  Rss,
  Scale,
  Search as SearchIcon,
  Settings,
  Shield,
  SquareCheck,
  Tags,
  Trash2,
  Users,
  Workflow,
  X,
} from "lucide-react";
import CreateOrgModal from "@/components/org/CreateOrgModal";
import LogoutButton from "@/components/ui/LogoutButton";
import { cn } from "@/lib/utils";
import { DECISIONS_REVIEWED_EVENT } from "@/lib/decisionStatus";
import { TASKS_CHANGED_EVENT } from "@/lib/taskList.mjs";
import { BRANDING_CHANGED_EVENT } from "@/lib/branding/events";
import NotificationCenter from "@/components/governance/NotificationCenter";
import SidebarItem from "./SidebarItem";
import { GraphIcon, SparkleIcon } from "./NavIcons";

// Department markers, in list order.
const DEPT_COLORS = ["bg-primary-600", "bg-green-500", "bg-amber-500", "bg-violet-600", "bg-teal-700", "bg-red-600"];
const MENU = "absolute z-50 rounded-xl border border-gray-200 bg-white shadow-large dark:border-gray-700 dark:bg-gray-800";
const MENU_ITEM = "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700";

const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const roleLabel = (role) => { const text = role.replaceAll("_", " "); return text[0].toUpperCase() + text.slice(1); };

/**
 * collapsed / onCollapsedChange: icons only (desktop). toggleInside: pages that
 * run edge to edge have no margin for the collapse tab, so it goes in the sidebar.
 */
export default function AppSidebar({ orgId, isOpen, onClose, collapsed = false, onCollapsedChange, toggleInside = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();
  const { theme, setTheme } = useTheme();

  const [orgs, setOrgs] = useState([]);
  const [org, setOrg] = useState(null); // { name, role, hasApiKey }
  const [orgLoading, setOrgLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  const [deptsLoading, setDeptsLoading] = useState(true);
  const [logoUrl, setLogoUrl] = useState(null); // EKP E1.3: org logo, when set

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [showCreateOrgModal, setShowCreateOrgModal] = useState(false);
  const [showCreateDept, setShowCreateDept] = useState(false);
  const [deptName, setDeptName] = useState("");
  const [creatingDept, setCreatingDept] = useState(false);
  const [pendingDecisionCount, setPendingDecisionCount] = useState(0);
  const [taskCounts, setTaskCounts] = useState({
    approvals: 0,
    reviews: 0,
    needsReview: 0,
  });
  // Governance group: collapsed by default, remembered per browser.
  const [governanceOpen, setGovernanceOpen] = useState(false);

  const switcherRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    fetch("/api/org")
      .then((r) => r.json())
      .then((data) => Array.isArray(data) && setOrgs(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!orgId) return;
    setOrgLoading(true);
    setDeptsLoading(true);
    fetch(`/api/org/${orgId}/settings`)
      .then((r) => r.json())
      .then((data) => !data.error && setOrg(data))
      .catch(() => {})
      .finally(() => setOrgLoading(false));
    fetch(`/api/org/${orgId}/department`)
      .then((r) => r.json())
      .then((data) => Array.isArray(data) && setDepartments(data))
      .catch(() => {})
      .finally(() => setDeptsLoading(false));
  }, [orgId]);

  // EKP E1.3: the org logo. Reloaded when Org Settings → Organization changes
  // the branding (mode switch, logo upload or removal), not only on page load.
  useEffect(() => {
    if (!orgId) return undefined;
    let live = true;
    const load = () =>
      fetch(`/api/org/${orgId}/branding`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (live) setLogoUrl(data?.logoUrl || null);
        })
        .catch(() => {
          if (live) setLogoUrl(null);
        });
    load();
    window.addEventListener(BRANDING_CHANGED_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(BRANDING_CHANGED_EVENT, load);
    };
  }, [orgId]);

  // Decision Extraction v2, FR-6: pending-review badge — only ever
  // meaningful for dept_admin/super_admin, and the endpoint itself returns 0
  // for anyone else, so this is safe to fetch unconditionally.
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    const load = () =>
      fetch(`/api/org/${orgId}/decisions/pending-count`)
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled) setPendingDecisionCount(Number(data?.count) || 0);
        })
        .catch(() => {
          if (!cancelled) setPendingDecisionCount(0);
        });
    load();
    window.addEventListener(DECISIONS_REVIEWED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(DECISIONS_REVIEWED_EVENT, load);
    };
  }, [orgId]);

  // Sidebar badges for My Tasks and Governance; refreshed on every navigation
  // so they follow approvals and reviews done elsewhere in the app.
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    const load = () =>
      fetch(`/api/org/${orgId}/task-counts`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data) setTaskCounts(data);
        })
        .catch(() => {});
    load();
    window.addEventListener(TASKS_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(TASKS_CHANGED_EVENT, load);
    };
  }, [orgId, pathname]);

  useEffect(() => {
    try {
      setGovernanceOpen(
        localStorage.getItem("kms:sidebar:governance") === "open",
      );
    } catch {}
  }, []);
  const toggleGovernance = () =>
    setGovernanceOpen((open) => {
      try {
        localStorage.setItem(
          "kms:sidebar:governance",
          open ? "closed" : "open",
        );
      } catch {}
      return !open;
    });

  useEffect(() => {
    function handleOrgUpdated(e) {
      if (e.detail?.orgId === orgId && e.detail?.name) {
        setOrg((prev) => (prev ? { ...prev, name: e.detail.name } : prev));
      }
    }
    window.addEventListener("kms:org-updated", handleOrgUpdated);
    return () =>
      window.removeEventListener("kms:org-updated", handleOrgUpdated);
  }, [orgId]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (switcherRef.current && !switcherRef.current.contains(e.target)) {
        setSwitcherOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isOrgAdmin = org?.role === "super_admin" || org?.role === "dept_admin";
  const isSuperAdmin = org?.role === "super_admin";

  const createDepartment = async () => {
    if (!deptName.trim()) return;
    setCreatingDept(true);
    try {
      const res = await fetch(`/api/org/${orgId}/department`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: deptName.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setDepartments((prev) =>
          [...prev, data].sort((a, b) => a.name.localeCompare(b.name)),
        );
        setDeptName("");
        setShowCreateDept(false);
        onClose?.();
        router.push(`/org/${orgId}/department/${data.id}?new=1`);
      }
    } finally {
      setCreatingDept(false);
    }
  };

  const navTo = (href) => {
    router.push(href);
    onClose?.();
  };

  const isActive = (href) => pathname === href;

  const primaryNav = orgId
    ? [
        ...(isOrgAdmin ? [{ label: "Dashboard", href: `/org/${orgId}/dashboard`, icon: LayoutGrid }] : []),
        { label: "Knowledge Repository", href: `/org/${orgId}/repository`, icon: Book },
        { label: "Knowledge Search", href: `/org/${orgId}/search`, icon: SearchIcon },
        { label: "Personal Discovery", href: `/org/${orgId}/discovery`, icon: Compass },
        { label: "My Feed", href: `/org/${orgId}/home`, icon: Rss },
        { label: "Experts", href: `/org/${orgId}/experts`, icon: Users },
        { label: "Recommendations", href: `/org/${orgId}/recommendations`, icon: SparkleIcon },
        { label: "Decisions", href: `/org/${orgId}/decisions`, icon: Scale, badge: pendingDecisionCount },
        { label: "Knowledge Graph", href: `/org/${orgId}/knowledge-graph`, icon: GraphIcon },
        // Approvals + periodic reviews. Submitting for approval is on the
        // document page (Workflow tab), so it has no entry here.
        { label: "My Tasks", href: `/org/${orgId}/workflow-tasks`, icon: SquareCheck, badge: taskCounts.approvals + taskCounts.reviews },
      ]
    : [];

  // Admin pages, grouped so the department list keeps its room. Each entry
  // is shown only to roles its page allows.
  const governanceNav = orgId
    ? [
        ...(isSuperAdmin ? [{ label: "Needs Review", href: `/org/${orgId}/needs-review`, icon: ClipboardList, badge: taskCounts.needsReview }] : []),
        ...(isOrgAdmin ? [
          { label: "Summary Reviews", href: `/org/${orgId}/summary-reviews`, icon: FileCheck2 },
          { label: "Recently Deleted", href: `/org/${orgId}/deleted`, icon: Trash2 },
          { label: "Taxonomy", href: `/org/${orgId}/taxonomy`, icon: Tags },
        ] : []),
        ...(isOrgAdmin ? [{ label: "Analytics", href: `/org/${orgId}/analytics`, icon: BarChart3 }] : []),
        ...(isSuperAdmin ? [
          { label: "Approval Workflows", href: `/org/${orgId}/workflows`, icon: Workflow },
          { label: "Review Policies", href: `/org/${orgId}/review-policies`, icon: CalendarClock },
          { label: "Asset Templates", href: `/org/${orgId}/templates`, icon: LayoutTemplate }, // E14
          { label: "Governance Metrics", href: `/org/${orgId}/governance-metrics`, icon: BarChart3 },
        ] : []),
      ]
    : [];
  const onGovernancePage = governanceNav.some((item) => isActive(item.href));
  const showGovernance = !collapsed && (governanceOpen || onGovernancePage);
  const governanceBadge = governanceNav.reduce(
    (sum, item) => sum + (item.badge || 0),
    0,
  );

  const renderNavItem = (item, nested = false) => (
    <SidebarItem key={item.href} {...item} nested={nested} collapsed={collapsed} active={isActive(item.href)} onClick={onClose} />
  );
  // Collapsed, the group has nowhere to open: expand the sidebar and show it.
  const onGovernanceClick = () => {
    if (!collapsed) { toggleGovernance(); return; }
    onCollapsedChange?.(false);
    if (!governanceOpen) toggleGovernance();
  };
  const gap = "flex flex-col gap-0.5 [@media(min-height:1000px)]:gap-3";

  return (
    <>
      {isOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} />}

      <aside
        className={cn(
          "fixed left-0 top-0 z-40 flex h-screen flex-col bg-white pt-[22px] text-gray-800 shadow-[0_4px_10px_rgb(222_225_242/0.3)] dark:border-r dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:shadow-none",
          "transition-[transform,translate,width] duration-200 lg:translate-x-0",
          collapsed ? "w-[68px] pl-2.5" : "w-[284px] pl-3.5",
          isOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Collapse / expand (desktop) */}
        <button
          type="button"
          onClick={() => { setSwitcherOpen(false); setUserMenuOpen(false); onCollapsedChange?.(!collapsed); }}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "absolute top-0 hidden w-[31px] items-center justify-center bg-white text-primary-600 hover:bg-primary-50 lg:flex dark:bg-gray-900 dark:text-primary-300 dark:hover:bg-gray-800",
            toggleInside ? "right-0 h-[21px] rounded-bl-md" : "left-full h-[27px] rounded-br-md",
          )}
        >
          {collapsed ? <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} /> : <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.5} />}
        </button>

        {/* Close (mobile drawer) */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-3 top-3 rounded-md p-1 text-gray-500 hover:bg-gray-100 lg:hidden dark:hover:bg-gray-800"
        >
          <X className="h-5 w-5" />
        </button>

        {/* App branding: the org's logo when it has one */}
        <div className={cn("flex flex-shrink-0 items-center gap-3", collapsed && "pl-1")}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-[34px] w-[34px] rounded-[9px] object-contain" />
          ) : (
            <span className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-[9px] bg-primary-600 text-section font-bold text-white">K</span>
          )}
          {!collapsed && (
            <span className="text-section font-bold leading-[18px] text-gray-900 dark:text-white">Knowledge<br />Management System</span>
          )}
        </div>

        {/* Workspace switcher */}
        <div className={cn("relative mt-[18px] flex-shrink-0", collapsed ? "pr-[11px]" : "pr-3.5")} ref={switcherRef}>
          <button
            type="button"
            onClick={() => setSwitcherOpen((o) => !o)}
            aria-expanded={switcherOpen}
            aria-label={collapsed ? `Workspace: ${org?.name || "Untitled workspace"}` : undefined}
            title={collapsed ? org?.name || undefined : undefined}
            className={cn(
              "flex h-[55px] w-full items-center gap-2 rounded-lg border border-gray-300 text-left hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800",
              collapsed ? "justify-center" : "px-3",
            )}
          >
            {collapsed ? (
              <span className="text-nav font-semibold text-gray-900 dark:text-white">{initials(org?.name)}</span>
            ) : (
              <>
                <span className="min-w-0 flex-1">
                  {orgLoading && !org?.name ? (
                    <span className="block h-4 w-28 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                  ) : (
                    <span className="block truncate text-nav font-semibold leading-[17px] text-gray-900 dark:text-white">{org?.name || "Untitled workspace"}</span>
                  )}
                  <span className="block text-xs text-gray-500 dark:text-gray-400">Workspace</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-gray-500" strokeWidth={2.5} />
              </>
            )}
          </button>

          <AnimatePresence>
            {switcherOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.12 }}
                className={cn(MENU, "left-0 top-full mt-1 max-h-[60vh] overflow-y-auto py-1", collapsed ? "w-64" : "right-3.5")}
              >
                {orgs.map((o) => (
                  <button
                    type="button"
                    key={o.id}
                    onClick={() => { window.location.href = `/api/org/enter/${o.id}`; }}
                    className={cn(MENU_ITEM, o.id === orgId && "font-semibold text-primary-600 dark:text-primary-300")}
                  >
                    <Building2 className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate">{o.name}</span>
                  </button>
                ))}
                <div className="my-1 border-t border-gray-200 dark:border-gray-700" />
                <button type="button" onClick={() => { setShowCreateOrgModal(true); setSwitcherOpen(false); }} className={MENU_ITEM}>
                  <Plus className="h-4 w-4" />
                  Create Organization
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Always in view: Home (EKP E1.1), notifications and chat */}
        {orgId && (
          <div className="mt-[18px] flex flex-shrink-0 flex-col gap-0.5">
            {renderNavItem({ label: "Home", href: `/org/${orgId}`, icon: Home })}
            <NotificationCenter orgId={orgId} collapsed={collapsed} active={isActive(`/org/${orgId}/notifications`)} />
            {renderNavItem({ label: "Org Chat", href: `/org/${orgId}/chat`, icon: MessageSquare })}
          </div>
        )}

        {/* Links, the Governance group and departments scroll together as one
            region, so no section can be squeezed to nothing on a short screen;
            Org Settings and the user menu stay pinned below. */}
        <nav aria-label="Main" className="mt-3 min-h-0 flex-1 overflow-y-auto pb-2 [scrollbar-width:thin]">
          <div className={gap}>
            {primaryNav.map((item) => renderNavItem(item))}

            {governanceNav.length > 0 && (
              <div>
                <SidebarItem
                  icon={Shield}
                  label="Governance"
                  collapsed={collapsed}
                  active={collapsed && onGovernancePage}
                  badge={showGovernance ? 0 : governanceBadge}
                  onClick={onGovernanceClick}
                  aria-expanded={showGovernance}
                  trailing={<ChevronRight className={cn("h-4 w-4 flex-shrink-0 text-gray-400 transition-transform", showGovernance && "rotate-90")} />}
                />
                {showGovernance && (
                  <div className="mt-0.5 flex flex-col gap-0.5">{governanceNav.map((item) => renderNavItem(item, true))}</div>
                )}
              </div>
            )}
          </div>

          {/* The heading stays visible while the list scrolls under it. */}
          {orgId && (
            <div className="mt-4">
              <div className="sticky top-0 z-10 flex items-center justify-between bg-white py-1 pl-2 pr-[22px] dark:bg-gray-900">
                <span className="text-nav font-semibold uppercase leading-[17px] tracking-[0.8px] text-(--overline)" title={collapsed ? "Departments" : undefined}>
                  {collapsed ? "Dep" : "Departments"}
                </span>
                {isOrgAdmin && !collapsed && (
                  <button
                    type="button"
                    onClick={() => setShowCreateDept((v) => !v)}
                    className="rounded p-0.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-white"
                    title="Create department"
                    aria-label="Create department"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </button>
                )}
              </div>

              {showCreateDept && !collapsed && (
                <div className="mb-2 mt-1 flex gap-1.5 pl-2 pr-[22px]">
                  <input
                    autoFocus
                    type="text"
                    placeholder="Department name"
                    aria-label="Department name"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && createDepartment()}
                    className="w-full min-w-0 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-label text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={createDepartment}
                    disabled={creatingDept || !deptName.trim()}
                    className="rounded-md bg-primary-600 px-2.5 text-label font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                  >
                    {creatingDept ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
                  </button>
                </div>
              )}

              <div className="mt-1 flex flex-col gap-1">
                {deptsLoading ? (
                  [0, 1, 2].map((i) => (
                    <div key={i} className="flex items-center gap-2.5 px-2.5 py-2">
                      <div className="h-2 w-2 flex-shrink-0 animate-pulse rounded-xs bg-gray-200 dark:bg-gray-800" />
                      <div className="h-3 flex-1 animate-pulse rounded bg-gray-200 dark:bg-gray-800" style={{ maxWidth: `${70 - i * 15}%` }} />
                    </div>
                  ))
                ) : departments.length === 0 ? (
                  !collapsed && <p className="px-2 py-1 text-xs text-gray-500">No departments yet.</p>
                ) : (
                  departments.map((dept, i) => {
                    const href = `/org/${orgId}/department/${dept.id}`;
                    const active = isActive(href);
                    const count = dept._count?.documents ?? 0;
                    return (
                      <Link
                        key={dept.id}
                        href={href}
                        prefetch={false}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? dept.name : undefined}
                        aria-label={`${dept.name}, ${count} ${count === 1 ? "document" : "documents"}`}
                        className={cn(
                          "flex items-center gap-2.5 rounded-md py-2 pl-2.5 text-nav font-medium leading-[17px] transition-colors",
                          collapsed ? "mr-[11px]" : "mr-3.5 pr-2.5",
                          active
                            ? "bg-primary-50 font-semibold text-primary-600 dark:bg-primary-950/40 dark:text-primary-300"
                            : "text-gray-800 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
                        )}
                      >
                        <span className={cn("h-2 w-2 flex-shrink-0 rounded-xs", DEPT_COLORS[i % DEPT_COLORS.length])} />
                        {!collapsed && <span className="min-w-0 flex-1 truncate">{dept.name}</span>}
                        <span className="text-xs font-semibold">{count}</span>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </nav>

        {orgId && (
          <div className="flex-shrink-0 pt-2">
            {renderNavItem({ label: "Org Settings", href: `/org/${orgId}/settings`, icon: Settings })}
          </div>
        )}

        {/* User menu */}
        <div className={cn("relative mb-4 mt-3 flex-shrink-0", collapsed ? "pr-3" : "pr-3.5")} ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((o) => !o)}
            aria-expanded={userMenuOpen}
            aria-label={collapsed ? `Account: ${session?.user?.email || ""}` : undefined}
            title={collapsed ? session?.user?.email || undefined : undefined}
            className={cn(
              "flex h-[52px] w-full items-center gap-2.5 rounded-lg border border-gray-200 text-left hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800",
              collapsed ? "justify-center" : "px-3",
            )}
          >
            <span className="flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-full bg-primary-600 text-[13px] font-bold text-white">
              {session?.user?.email?.[0]?.toUpperCase() || "?"}
            </span>
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-medium text-gray-900 dark:text-gray-100">{session?.user?.email}</span>
                {org?.role && <span className="block text-[11px] font-medium leading-[13px] text-primary-600 dark:text-primary-300">{roleLabel(org.role)}</span>}
              </span>
            )}
          </button>

          <AnimatePresence>
            {userMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.12 }}
                className={cn(MENU, "bottom-full left-0 mb-2 space-y-3 p-3", collapsed ? "w-64" : "right-3.5")}
              >
                <div>
                  <p className="mb-2 text-overline uppercase text-(--overline)">Theme</p>
                  <div className="flex gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-900">
                    {[["light", "Light"], ["dark", "Dark"]].map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        onClick={() => setTheme(value)}
                        aria-pressed={theme === value}
                        className={cn(
                          "flex-1 rounded-md px-3 py-1.5 text-sm",
                          theme === value
                            ? "bg-white font-semibold text-primary-600 shadow-soft dark:bg-gray-700 dark:text-white"
                            : "font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-2 dark:border-gray-700">
                  {isSuperAdmin && (
                    <button type="button" onClick={() => navTo(`/org/${orgId}/billing`)} className={cn(MENU_ITEM, "rounded-md px-2")}>
                      <CreditCard className="h-4 w-4" />
                      Billing
                    </button>
                  )}
                  <button type="button" onClick={() => navTo("/settings/change-password")} className={cn(MENU_ITEM, "rounded-md px-2")}>
                    <KeyRound className="h-4 w-4" />
                    Change password
                  </button>
                  <button type="button" onClick={() => window.open("https://www.mytextdigest.com/help", "_blank")} className={cn(MENU_ITEM, "rounded-md px-2")}>
                    <HelpCircle className="h-4 w-4" />
                    Help & Support
                  </button>
                </div>

                <div className="border-t border-gray-200 dark:border-gray-700">
                  <LogoutButton />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </aside>

      {showCreateOrgModal && (
        <CreateOrgModal
          onClose={() => setShowCreateOrgModal(false)}
          onCreate={(newOrg) => {
            router.push(`/onboarding/${newOrg.id}/billing`);
          }}
        />
      )}
    </>
  );
}
