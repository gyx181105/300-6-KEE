"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  Bell,
  Building2,
  ChartNoAxesCombined,
  ChevronsUpDown,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings2,
  Sparkles,
  X,
} from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { hrefFor, pageTitle } from "@/lib/nav";
import { KeeLogo } from "./KeeLogo";
import { ThemeSwitch } from "./ThemeSwitch";
import { applyTheme } from "./theme";

const GROUPS = [
  {
    title: "运营中心",
    items: [
      { href: "/overview", label: "运营概览", icon: LayoutDashboard },
      { href: "/tenants", label: "用户管理", icon: Building2 },
    ],
  },
  {
    title: "数据分析",
    items: [
      { href: "/assets", label: "知识资产", icon: Layers },
      { href: "/usage", label: "使用分析", icon: ChartNoAxesCombined },
      { href: "/context", label: "增强检索", icon: Sparkles },
    ],
  },
  {
    title: "平台管理",
    items: [
      { href: "/resources", label: "套餐与配额", icon: Settings2 },
      { href: "/system", label: "系统状态", icon: Settings2 },
    ],
  },
] as const;

function current(pathname: string, href: string) {
  if (href === "/tenants") return pathname.startsWith("/tenants");
  return pathname === href;
}

function ShellInner({
  displayName,
  email,
  demo = false,
  children,
}: {
  displayName: string;
  email: string;
  demo?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const accountBtn = useRef<HTMLButtonElement>(null);
  const accountMenu = useRef<HTMLDivElement>(null);
  const title = pageTitle(pathname);
  const initial = displayName.slice(0, 1) || "运";
  const role = "超级管理员";

  useEffect(() => {
    const key = `kee-ops-scroll:${pathname}?${params.toString()}`;
    const saved = sessionStorage.getItem(key);
    if (saved) window.scrollTo(0, Number(saved));
    return () => {
      sessionStorage.setItem(key, String(window.scrollY));
    };
  }, [pathname, params]);

  useEffect(() => {
    if (!open) return;
    const node = drawer.current;
    const focusable = () => [...(node?.querySelectorAll<HTMLElement>("a,button") ?? [])];
    focusable()[0]?.focus();
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Tab") {
        const items = focusable();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
        return;
      }
      if (event.key !== "Escape") return;
      if (accountOpen) {
        setAccountOpen(false);
        accountBtn.current?.focus();
        return;
      }
      setOpen(false);
      menuBtn.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, accountOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    accountMenu.current?.querySelector<HTMLElement>("a,button")?.focus();
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (accountBtn.current?.contains(target) || accountMenu.current?.contains(target)) return;
      setAccountOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !open) {
        setAccountOpen(false);
        accountBtn.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [accountOpen, open]);

  async function logout() {
    await fetch("/api/ops/v1/session/logout", { method: "POST", credentials: "include" });
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith("kee-ops-") && key !== "kee-ops-theme") sessionStorage.removeItem(key);
    }
    router.push("/login");
    router.refresh();
  }

  function openTenantTable() {
    if (pathname === "/tenants") {
      document.getElementById("ops-tenant-q")?.focus();
      return;
    }
    const next = new URLSearchParams(hrefFor("/tenants", params).split("?")[1] ?? "");
    next.set("focus", "search");
    router.push(`/tenants?${next.toString()}`);
  }

  const parent = pathname.startsWith("/tenants/") && pathname.includes("/kbs/")
    ? `/tenants/${pathname.split("/")[2]}?${params.toString()}`
    : pathname.startsWith("/tenants/")
      ? hrefFor("/tenants", params)
      : null;

  return (
    <div className={`ops-app${open ? " open" : ""}`}>
      <div
        className="ops-shade"
        onClick={() => {
          setOpen(false);
          menuBtn.current?.focus();
        }}
      />
      <aside className="ops-sidebar" ref={drawer} aria-label="主导航">
        <div className="ops-logo">
          <KeeLogo />
          <button
            type="button"
            className="ops-icon-btn ops-drawer-close"
            aria-label="关闭菜单"
            onClick={() => {
              setOpen(false);
              menuBtn.current?.focus();
            }}
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <nav className="ops-nav">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <small>{group.title}</small>
              {group.items.map((item) => {
                const Icon = item.icon;
                const on = current(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={hrefFor(item.href, params)}
                    aria-current={on ? "page" : undefined}
                    onClick={() => {
                      setOpen(false);
                      setAccountOpen(false);
                    }}
                  >
                    <Icon size={17} strokeWidth={1.75} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="ops-side-foot">
          {accountOpen ? (
            <div className="ops-account-menu" ref={accountMenu} role="menu" aria-label="账户菜单">
              <div className="ops-account-head">
                <div className="ops-avatar">{initial}</div>
                <div className="ops-side-who">
                  <div>{displayName}</div>
                  <div className="ops-muted">{email || role}</div>
                </div>
              </div>
              <Link
                href={hrefFor("/system", params)}
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  setOpen(false);
                }}
              >
                <Activity size={16} strokeWidth={1.75} />
                系统状态
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  applyTheme("system");
                  setAccountOpen(false);
                }}
              >
                跟随系统
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  void logout();
                }}
              >
                <LogOut size={16} strokeWidth={1.75} />
                退出
              </button>
            </div>
          ) : null}
          <button
            ref={accountBtn}
            type="button"
            className="ops-account-btn"
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            onClick={() => setAccountOpen((value) => !value)}
          >
            <div className="ops-avatar">{initial}</div>
            <div className="ops-side-who">
              <div>{displayName}</div>
              <div className="ops-muted">{role}</div>
            </div>
            <ChevronsUpDown size={14} strokeWidth={1.75} />
          </button>
        </div>
      </aside>
      <div className={demo ? "ops-main ops-demo" : "ops-main"}>
        <header className="ops-header">
          <button
            ref={menuBtn}
            type="button"
            className="ops-icon-btn ops-menu-btn"
            aria-label={open ? "关闭菜单" : "菜单"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={16} strokeWidth={1.75} /> : <Menu size={16} strokeWidth={1.75} />}
          </button>
          <span className="ops-hide-sm ops-muted">运营管理中心</span>
          <span className="ops-hide-sm" style={{ color: "var(--gray)" }}>
            /
          </span>
          {parent ? (
            <Link href={parent} className="ops-muted">
              返回
            </Link>
          ) : null}
          <span>{title}</span>
          <span className="ops-sp" />
          <button type="button" className="ops-icon-btn" aria-label="搜索用户" onClick={openTenantTable}>
            <Search size={16} strokeWidth={1.75} />
          </button>
          <Link href={hrefFor("/resources", params)} className="ops-icon-btn" aria-label="配额提醒">
            <Bell size={16} strokeWidth={1.75} />
          </Link>
          <ThemeSwitch />
        </header>
        <main className="ops-wrap">{children}</main>
      </div>
    </div>
  );
}

export function ConsoleShell({
  displayName,
  email,
  demo = false,
  children,
}: {
  displayName: string;
  email: string;
  demo?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="p-6">加载中</div>}>
      <ShellInner displayName={displayName} email={email} demo={demo}>
        {children}
      </ShellInner>
    </Suspense>
  );
}
