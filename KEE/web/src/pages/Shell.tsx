import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  Outlet,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import {
  House,
  ChevronDown,
  Layers,
  Database,
  Library as LibraryIcon,
  ListChecks,
  MessagesSquare,
  Search as SearchIcon,
  Shapes,
  Waypoints,
} from "lucide-react";
import { api, ApiError } from "../api";
import { S } from "../i18n";
import { useKb, useKbId } from "../kb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button, Wordmark } from "../ui";
import { KbSwitcher } from "./KbSwitcher";
import { HeaderActions } from "./HeaderActions";
import { ServerDown } from "./ServerDown";
import { useAlertEvents } from "../useAlertEvents";
import { useKbEvents } from "../useKbEvents";
import { usePageTitle } from "../useTitle";
import { fetchMe } from "../authSession";

const TABS = [
  { to: "/kb/$kbId/home", label: S.home.title, Icon: House },
  { to: "/kb/$kbId/library", label: S.nav.library, Icon: LibraryIcon },
  { to: "/kb/$kbId/graph", label: S.nav.graph, Icon: Waypoints },
  { to: "/kb/$kbId/search", label: S.nav.search, Icon: SearchIcon },
  { to: "/kb/$kbId/chat", label: S.nav.ask, Icon: MessagesSquare },
] as const;

const ENGINEERING = [
  { to: "/kb/$kbId/review", label: S.review.title, Icon: ListChecks },
  { to: "/kb/$kbId/ontology", label: S.ontology.title, Icon: Shapes },
  { to: "/kb/$kbId/mappings", label: S.mapping.title, Icon: Database },
] as const;

const PAGES = [
  ...TABS,
  ...ENGINEERING,
  { to: "/kb/$kbId/open", label: S.platform.title },
  { to: "/kb/$kbId/settings", label: S.nav.kbSettings },
  { to: "/kb/$kbId/usage", label: S.nav.usage },
] as const;

export function Shell() {
  const navigate = useNavigate();
  const kbId = useKbId();

  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const health = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
  });
  const { kb, kbs, setKb, settled } = useKb();
  // 标题跟随当前 tab：`Graph · KEE`；文档查看页归入 Library
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = (to: string) => {
    const path = to.replace("$kbId", kbId);
    return pathname === path || pathname.startsWith(path + "/");
  };
  const inDoc = active("/kb/$kbId/doc");
  const tabLabel = inDoc
    ? S.nav.library
    : PAGES.find(({ to }) => active(to))?.label;
  const engineering = ENGINEERING.some(({ to }) => active(to));
  usePageTitle(S.app.name, tabLabel);
  // 全局唯一的 KB 事件流连接：文档/审核状态实时刷新（替轮询）。告警也从它来
  useKbEvents(kb?.id);
  // 没有打开着的库时才单开告警流：一页只占一条通知用的连接（#1028）。
  // 等列表取回来再判断，否则每次加载都先连上、库一到又断开
  useAlertEvents(settled && !kb);

  // 未登录就去登录页。**副作用要在 effect 里**，理由见下面 401 那一支
  const unauthorized =
    me.isError && me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (unauthorized) navigate({ to: "/login" });
  }, [unauthorized, navigate]);

  if (me.isPending) {
    return (
      <div className="min-h-screen flex items-center justify-center text-ink-2 text-body">
        {S.nav.loading}
      </div>
    );
  }

  if (me.isError) {
    // **跳转在 effect 里做，不在渲染里。** 渲染期间调 `navigate` 是在别人渲染
    // 的过程中改路由器的状态，React 会常驻一条「Cannot update a component
    // while rendering a different component」的警告。今天不出错，但它是
    // 「渲染顺序依赖」的味道——改布局时最容易在这种地方变成真 bug
    if (me.error instanceof ApiError && me.error.status === 401) {
      return null;
    }
    return <ServerDown />;
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden u-arrive">
      <header className="glass-strong relative z-40 border-x-0 border-t-0 h-12 shrink-0 flex items-center gap-1 sm:gap-6 px-2">
        <Wordmark className="u-wordmark-top pl-3" />
        <KbSwitcher kb={kb} kbs={kbs} onChange={setKb} />
        {/* 右上那一组三个顶栏共用一份（HeaderActions）：换页时它不该动 */}
        <HeaderActions
          kbId={kbId}
          link={{ to: "/docs", label: S.nav.help }}
          version={health.data?.version}
          user={me.data}
        />
      </header>

      <nav
        aria-label={S.nav.primary}
        className="kb-nav overflow-x-auto whitespace-nowrap glass-strong border-x-0 border-t-0 shrink-0 flex items-center gap-1 px-2 py-1"
      >
        {TABS.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            params={{ kbId }}
            className={
              inDoc && to === "/kb/$kbId/library" ? "u-tab is-active" : "u-tab"
            }
            activeProps={{ className: "u-tab is-active" }}
          >
            <Icon size={15} strokeWidth={1.8} />
            {label}
          </Link>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={engineering ? "u-tab is-active" : "u-tab"}
            >
              <Layers size={15} strokeWidth={1.8} />
              {S.nav.engineering}
              <ChevronDown size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            {ENGINEERING.map(({ to, label, Icon }) => (
              <DropdownMenuItem key={to} asChild>
                <Link
                  to={to}
                  params={{ kbId }}
                  className="gap-3 px-3 py-2 text-body"
                  activeProps={{ className: "bg-surface-2 font-medium" }}
                >
                  <Icon size={15} />
                  {label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      <main className="flex-1 min-h-0">
        <Outlet />
      </main>
    </div>
  );
}
