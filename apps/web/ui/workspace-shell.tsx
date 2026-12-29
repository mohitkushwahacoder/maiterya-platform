"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/* ── Workspace application shell (docs/16 §2, production-grade P0):
   persistent left sidebar (collapsible → icon rail), grouped nav, topbar with
   notifications + user menu, mobile: left drawer with backdrop. The sidebar
   never overlays content on desktop — the main column resizes with it. ── */

export interface ShellNavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
}

export interface ShellNavGroups {
  workspace: ShellNavItem[];
  operations: ShellNavItem[];
  content: ShellNavItem[];
  finance: ShellNavItem[];
  admin: ShellNavItem[];
}

export type IconName =
  | "dashboard" | "clipboard" | "calendar-check" | "receipt"
  | "certificate" | "leaf" | "megaphone" | "users"
  | "child" | "building" | "inbox" | "alert"
  | "article" | "translate" | "chart" | "wallet"
  | "key" | "shield" | "gear" | "message";

const ICONS: Record<IconName, string> = {
  dashboard: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z",
  clipboard: "M9 5h6v2H9V5zm-4 3h14v13H5V8zm3 3v2h8v-2H8zm0 4v2h5v-2H8z",
  "calendar-check": "M5 5h14v16H5V5zm3 7l2 2 4-4-6 2zM5 5V3h4v2h6V3h4v2",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zm2 5h8v2H8V8zm0 4h8v2H8v-2z",
  certificate: "M4 4h16v12H4V4zm4 14l2 1 2-1 2 1 2-1v-2H4v2l2 1 2-1zM8 8l2 1 2-1 2 1 2-1",
  leaf: "M5 21c0-9 5-14 14-15 0 9-5 14-14 15zm0 0c0-4 2-8 6-10",
  megaphone: "M4 10v4l12 6V4L4 10zm0 4h3v6H4v-6zm14-6l3 2-3 2V8z",
  users: "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-6 2-6 4v2h12v-2c0-2-2-4-6-4zm8-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c3 0 6 1 6 4v2h-5v-2c0-2-1-3-3-4h2z",
  child: "M12 4a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm-5 6l3-1 2 2 2-2 3 1-1 3h-2v9h-2v-9h-2v9H7v-9H5l2-3z",
  building: "M6 3h8v18H6V3zm2 3h1v2H8V6zm3 0h1v2h-1V6zM8 10h1v2H8v-2zm3 0h1v2h-1v-2zM8 14h1v2H8v-2zm3 0h1v2h-1v-2zM16 8h2v13h-2V8zM3 21h18v2H3v-2z",
  inbox: "M4 4h16v16H4V4zm0 6h5v3h6v-3h5",
  alert: "M12 2L1 21h22L12 2zm0 5v9v-9zm0 11h.01",
  article: "M5 3h14v18H5V3zm3 4h8v2H8V7zm0 4h8v2H8v-2zm0 4h5v2H8v-2z",
  translate: "M3 5h9v2H3V5zm2 3h7v2H5V8zm-2 6h13v2H3v-2zm11-9l4 7 4-7h-8zm4 3l-2 4h4l-2-4z",
  chart: "M4 20V4h2v16H4zm4 0V9h2v11H8zm4 0V6h2v14h-2zm4 0v-8h2v8h-2z",
  wallet: "M3 6h18v14H3V6zm14 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3 6V3h18v3H3z",
  key: "M14 3a7 7 0 1 0-6 10l1 1h2v-2h2V9h3l2-2a7 7 0 0 0-4-4zM6 14l-4 4v3h3l4-4-3-3z",
  shield: "M12 2l8 3v6c0 5-3 9-8 11-5-2-8-6-8-11V5l8-3zm0 4L7 8v5c0 3 2 6 5 7 3-1 5-4 5-7V8l-5-2z",
  gear: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4l-2-1-1-3 1-2-2-2-2 1-3-1-1-2h-4l-1 2-3 1-2-1-2 2 1 2-1 3 2 1v4l-2 1 1 3 3-1 2 2 2-2-1-2v-4z",
  message: "M4 4h16v12H8l-4 4V4zm4 3h8v2H8V7zm0 4h8v2H8v-2z",
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg className="ws-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d={ICONS[name]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const GROUP_LABELS: { key: keyof ShellNavGroups; label: string }[] = [
  { key: "workspace", label: "Workspace" },
  { key: "operations", label: "Operations" },
  { key: "content", label: "Content" },
  { key: "finance", label: "Finance" },
  { key: "admin", label: "Administration" },
];

export function WorkspaceShell({
  nav,
  user,
  unread,
  children,
}: {
  nav: ShellNavGroups;
  user: { name: string; email: string; roles: string[] };
  unread: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // persistence: remember the rail state across reloads (desktop only)
  useEffect(() => {
    const saved = window.localStorage.getItem("ws-collapsed");
    if (saved === "1") setCollapsed(true);
  }, []);
  useEffect(() => {
    window.localStorage.setItem("ws-collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  // close the mobile drawer on navigation
  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  // Escape closes overlays
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isActive = (href: string) =>
    href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(href + "/");

  const navList = (items: ShellNavItem[]) => (
    <ul className="ws-nav-list">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            className={"ws-nav-item" + (isActive(item.href) ? " active" : "")}
            title={collapsed ? item.label : undefined}
            aria-current={isActive(item.href) ? "page" : undefined}
          >
            <Icon name={item.icon} />
            <span className="ws-nav-label">{item.label}</span>
            {item.badge ? <span className="ws-nav-badge">{item.badge}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );

  const groups = GROUP_LABELS.filter((g) => nav[g.key].length > 0);

  return (
    <div className={"ws-shell" + (collapsed ? " ws-collapsed" : "")}>
      {/* Mobile top bar */}
      <div className="ws-mobile-bar">
        <button
          type="button" className="ws-burger" aria-label="Open navigation"
          aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <span className="ws-mobile-brand">म MAITERYA</span>
        <Link href="/app/communications" className="ws-bell" aria-label={`Notifications (${unread} unread)`}>
          <Icon name="message" />
          {unread > 0 ? <span className="ws-nav-badge">{unread}</span> : null}
        </Link>
      </div>

      {/* Sidebar (desktop persistent / mobile drawer) */}
      {drawerOpen ? (
        <button type="button" className="ws-backdrop" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
      ) : null}
      <aside className="ws-side" data-open={drawerOpen} aria-label="Workspace navigation">
        <div className="ws-brand">
          <Link href="/app" className="ws-brand-link" title="Workspace home">
            <span className="ws-brand-mark" aria-hidden="true">म</span>
            <span className="ws-brand-text">MAITERYA</span>
          </Link>
          <button
            type="button" className="ws-collapse" onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M14 6l-6 6 6 6" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <nav className="ws-nav">
          {groups.map((g, i) => (
            <div key={g.key} className="ws-nav-group">
              {i > 0 ? <div className="ws-sep" role="presentation" /> : null}
              <p className="ws-group-label" title={collapsed ? g.label : undefined}>{g.label}</p>
              {navList(nav[g.key])}
            </div>
          ))}
        </nav>
        <div className="ws-side-foot">
          <Link href="/" className="ws-public-link" title={collapsed ? "Public website" : undefined}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M14 3h7v7h-2V6.5l-9 9-1.5-1.5 9-9H14V3zM3 5h8v2H5v12h12v-6h2v8H3V5z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
            <span className="ws-nav-label">Public site</span>
          </Link>
        </div>
      </aside>

      {/* Main column: topbar + content */}
      <div className="ws-main">
        <header className="ws-topbar">
          <p className="ws-context">
            <span className="ws-context-org">MAITERYA Workspace</span>
            <span className="ws-context-sub">NGO management platform</span>
          </p>
          <div className="ws-topbar-actions">
            <Link href="/app/communications" className="ws-bell ws-desktop-bell" aria-label={`Notifications (${unread} unread)`}>
              <Icon name="message" />
              {unread > 0 ? <span className="ws-nav-badge">{unread}</span> : null}
            </Link>
            <div className="ws-user-wrap">
              <button
                type="button" className="ws-user"
                aria-expanded={menuOpen} aria-haspopup="menu"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="ws-avatar" aria-hidden="true">
                  {user.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="ws-user-name">{user.name}</span>
              </button>
              {menuOpen ? (
                <div className="ws-user-menu" role="menu">
                  <p className="ws-user-meta">
                    <span className="ws-user-email">{user.email}</span>
                    <span className="ws-user-roles">{user.roles.join(" · ")}</span>
                  </p>
                  <Link href="/app/settings" role="menuitem">Settings</Link>
                  <Link href="/app/communications" role="menuitem">Communications</Link>
                  <form action="/api/v1/auth/logout?redirect=1" method="post">
                    <button type="submit" className="ws-logout" role="menuitem">Sign out</button>
                  </form>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main id="main" className="ws-content">{children}</main>
      </div>
    </div>
  );
}
