import { MedicalExtension } from "../extensions/medical/MedicalExtension";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight, Blocks, FileText, Hash, MessagesSquare, Network,
  RefreshCw, Shapes, Sparkles,
} from "lucide-react";
import { api, conversationsApi } from "../api";
import { prepareQuestion, suggestions, type HomeData } from "../brief";
import { S, lang } from "../i18n";
import { useKbId } from "../kb";
import { Button, LinkButton } from "../ui";

const t = S.home;
const panel = "rounded-panel border border-line bg-surface p-4 sm:p-6 min-w-0";
const date = (value: string) => new Date(value).toLocaleDateString(lang, { month: "short", day: "numeric" });

function Generate({ kbId, docId }: { kbId: string; docId?: string }) {
  const client = useQueryClient();
  const job = useMutation({
    mutationFn: () => api.queueBriefs(kbId, docId),
    onSuccess: () => client.invalidateQueries({ queryKey: ["briefs", kbId] }),
  });
  return (
    <div className="flex flex-wrap gap-2 items-center mt-3">
      <Button size="sm" busy={job.isPending} onClick={() => job.mutate()}>
        {docId ? t.generate : t.queue}
      </Button>
      <span role="status" className="text-small text-ink-2">
        {job.isError ? t.load : job.data?.queued === 0 ? t.wait : t.cost}
      </span>
    </div>
  );
}

function Questions({ kbId, items }: { kbId: string; items: string[] }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const count = Math.ceil(items.length / 3);
  const start = (page % Math.max(count, 1)) * 3;
  if (!count) return null;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body font-semibold">{t.suggest}</h2>
        {count > 1 && (
          <Button size="sm" variant="ghost" icon={<RefreshCw />} onClick={() => setPage((v) => v + 1)}>
            {t.more}
          </Button>
        )}
      </div>
      <p className="mt-1 text-small text-ink-2">{t.review}</p>
      <div className="mt-3 space-y-2">
        {items.slice(start, start + 3).map((q) => (
          <Button
            key={q}
            className="w-full h-auto min-h-12 justify-between text-left whitespace-normal py-3"
            onClick={() => {
              prepareQuestion(kbId, q);
              void navigate({ to: "/kb/$kbId/chat", params: { kbId } });
            }}
          >
            <span className="min-w-0 break-words">{q}</span><ArrowUpRight />
          </Button>
        ))}
      </div>
    </div>
  );
}

export function DocumentSummary({ kbId, docId }: { kbId: string; docId: string }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["briefs", kbId, docId],
    queryFn: () => api.brief(kbId, docId),
    refetchInterval: (q) => q.state.data?.document.state === "queued" ? 6000 : false,
    retry: false,
  });
  if (isError) return <Button size="sm" onClick={() => refetch()}>{t.summary} · {t.retry}</Button>;
  if (!data?.supported || data.document.state === "unavailable") return null;
  const { state, brief } = data.document;
  const busy = state === "queued";
  return (
    <section className={panel + " mb-4"}>
      <h2 className="text-body font-semibold flex gap-2 items-center"><Sparkles size={16} />{t.summary}</h2>
      {brief ? (
        <>
          <p className="my-3 text-body leading-relaxed break-words">{brief.summary}</p>
          <p className="text-small text-ink-2 mb-4">{t.excerpt}</p>
          {data.configured && <Questions kbId={kbId} items={brief.questions} />}
        </>
      ) : (
        <div className="text-small mt-2 text-ink-2" role="status">
          {!data.configured ? t.noModel : busy ? t.queued : state === "failed" ? t.failed : t.noBrief}
          {data.editor && data.configured && !busy && <Generate kbId={kbId} docId={docId} />}
        </div>
      )}
    </section>
  );
}

function Digest({ kbId, data }: { kbId: string; data: HomeData }) {
  const { sources, digest, configured, supported, editor, failed, pending, missing } = data;
  const latest = sources[0];
  const summary = digest ?? latest?.brief;
  const items = suggestions(sources, digest);
  return (
    <section className={panel}>
      <div className="flex gap-2 items-center">
        <Sparkles size={18} />
        <h2 className="font-semibold text-title">{digest || !latest ? t.digest : t.latest}</h2>
      </div>
      {summary && (
        <>
          <p className="mt-4 text-body leading-relaxed whitespace-pre-line break-words">{summary.summary}</p>
          <div className="mt-4 text-small text-ink-2">
            {digest ? t.sample + " · " + sources.length : t.excerpt}
          </div>
          <div className="flex flex-wrap gap-2 mt-2 text-small">
            {(digest ? sources : [latest]).map((s) => (
              <Link key={s.id} className="u-link truncate max-w-full" title={s.name}
                to="/kb/$kbId/doc/$docId" params={{ kbId, docId: s.id }}>
                {s.name}
              </Link>
            ))}
          </div>
        </>
      )}
      <div className="text-small text-ink-2 mt-3 space-y-1" role="status">
        {!supported ? <p>{t.memory}</p> : !configured ? <p>{t.noModel}</p> : (
          <>
            {pending > 0 && <p>{t.queued} · {pending}</p>}
            {missing > 0 && <p>{t.missing} · {missing}</p>}
            {failed > 0 && <p>{t.failed} · {failed}</p>}
            {!summary && !pending && !failed && !missing && <p>{t.noBrief}</p>}
            {editor && missing + failed > 0 && <Generate kbId={kbId} />}
          </>
        )}
      </div>
      {configured && items.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <Questions kbId={kbId} items={items} />
        </div>
      )}
    </section>
  );
}

export function Home() {
  const kbId = useKbId();
  return <Overview key={kbId} kbId={kbId} />;
}

function Overview({ kbId }: { kbId: string }) {
  const kb = useQuery({ queryKey: ["kbOne", kbId], queryFn: () => api.kbDetail(kbId) });
  const home = useQuery({
    queryKey: ["briefs", kbId, "home"],
    queryFn: () => api.home(kbId),
    refetchInterval: (query) => {
      const d = query.state.data;
      if (!d) return false;
      if (d.pending || d.stats.total > d.stats.ready + d.stats.failed) return 6000;
      return d.rolling ? 6000 : false;
    },
    retry: false,
  });
  const graph = useQuery({
    queryKey: ["graph", kbId, "overview", 10],
    queryFn: () => api.graphOverview(kbId, 10),
  });
  const chats = useQuery({
    queryKey: ["homeChats", kbId],
    queryFn: () => conversationsApi.list(kbId, "", 4),
    staleTime: 0,
  });
  if (home.isError) return (
    <div className="p-8 text-body">{t.load} <Button onClick={() => home.refetch()}>{t.retry}</Button></div>
  );
  if (!home.data) return <div className="p-8 text-body text-ink-2">{S.nav.loading}</div>;
  const { stats, recent } = home.data;
  const metrics = [
    { label: t.docs, value: stats.total, icon: FileText },
    { label: "Tokens", value: stats.tokens, icon: Hash },
    { label: "Chunks", value: stats.chunks, icon: Blocks },
    { label: t.entities, value: graph.data?.total_nodes, icon: Shapes },
    { label: t.edges, value: graph.data?.total_edges, icon: Network },
  ];
  return (
    <div className="h-full overflow-y-auto u-scroll">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <header className="flex flex-wrap gap-4 items-center justify-between">
          <div className="min-w-0">
            <h1 className="text-display font-semibold truncate">{kb.data?.name}</h1>
            <p className="text-small text-ink-2 mt-1">
              {t.meter} {stats.ready} / {stats.total}
              {stats.total > stats.ready + stats.failed && ` · ${t.processing} ${stats.total-stats.ready-stats.failed}`}
              {stats.failed > 0 && ` · ${t.error} ${stats.failed}`}
              {stats.unmeasured > 0 && ` · ${t.unmeasured}`}
            </p>
          </div>
          <div className="flex gap-4 items-center text-body">
            <Link className="u-link" to="/kb/$kbId/library" params={{ kbId }}>{t.upload}</Link>
            <Link className="u-tab is-active" to="/kb/$kbId/chat" params={{ kbId }}>
              <MessagesSquare size={16} />{t.ask}
            </Link>
          </div>
        </header>
        <MedicalExtension kbId={kbId}/>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {metrics.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-panel border border-line px-4 py-4 min-w-0">
              <div className="flex gap-2 items-center text-small text-ink-2"><Icon size={15} />{label}</div>
              <div className="mt-2 font-semibold text-title tabular-nums break-words">
                {label === "Tokens" && stats.unmeasured > 0 && "≥ "}
                {value?.toLocaleString(lang) ?? "—"}
              </div>
            </div>
          ))}
        </div>
        <div className="grid lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 min-w-0">
            {!stats.total ? (
              <section className={panel + " text-center py-12"}>
                <FileText size={28} className="mx-auto text-ink-2" />
                <h2 className="text-title mt-4 font-semibold">{t.intro}</h2>
                <p className="my-3 text-ink-2 text-body">{t.welcome}</p>
                <Link to="/kb/$kbId/library" params={{ kbId }} className="u-link text-body">{t.upload} →</Link>
              </section>
            ) : <Digest data={home.data} kbId={kbId} />}
          </div>
          <aside className="space-y-4 min-w-0">
            <section className={panel}>
              <div className="flex justify-between gap-2 items-center mb-3">
                <h2 className="text-body font-semibold">{t.recent}</h2>
                <Link className="u-link text-small" to="/kb/$kbId/library" params={{ kbId }}>{t.all}</Link>
              </div>
              {recent.length === 0 && <p className="text-small text-ink-2">{t.empty}</p>}
              {recent.map((d) => (
                <Link key={d.id} className="flex gap-2 items-center py-2 text-body u-link"
                  to="/kb/$kbId/doc/$docId" params={{ kbId, docId: d.id }}>
                  <FileText size={15} className="shrink-0" />
                  <span title={d.name} className="truncate flex-1">{d.name}</span>
                  <span className="text-small text-ink-2 shrink-0">
                    {d.status === "ready" ? date(d.created) : d.status === "failed" ? t.error : t.processing}
                  </span>
                </Link>
              ))}
            </section>
            <section className={panel}>
              <h2 className="text-body font-semibold mb-3">{t.chats}</h2>
              {chats.isError ? <LinkButton onClick={() => chats.refetch()}>{t.retry}</LinkButton>
                : !chats.data ? S.nav.loading : chats.data.conversations.length === 0 ?
                  <p className="text-small text-ink-2">{t.empty}</p> :
                  chats.data.conversations.map((c) => (
                    <Link key={c.id} className="flex min-w-0 items-center gap-2 py-2 text-body u-link"
                      to="/kb/$kbId/chat/$conversationId" params={{ kbId, conversationId: c.id }}>
                      <MessagesSquare size={15} className="shrink-0" />
                      <span className="truncate">{c.title}</span>
                    </Link>
                  ))}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
