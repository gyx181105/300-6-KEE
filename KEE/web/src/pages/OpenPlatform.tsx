import { Copy } from "./PlatformCopy";
import { ToolCenter } from "./ToolCenter";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Code2, Play } from "lucide-react";
import { Tokens } from "./Tokens";
import { S } from "../i18n";
import { useKb } from "../kb";
import {
  Button,
  Checkbox,
  Dropdown,
  Input,
  PageHeader,
  Textarea,
} from "../ui";
import { curl, debugCall, modes, payload, type Mode } from "../openApi";

const t = S.platform;
const panel =
  "min-w-0 rounded-panel border border-line bg-surface p-4 sm:p-6 space-y-4";
const hint = "text-small text-ink-2";
const row = "flex items-center gap-2 flex-wrap";
const tabs = ["tokens", "tools", "debug"] as const;
type Tab = (typeof tabs)[number];

export function OpenPlatform() {
  const { kb, kbs } = useKb();
  const [tab, setTab] = useState<Tab>("tokens");
  const [kbId, setKbId] = useState(kb?.id ?? "");
  const [key, setKey] = useState("");
  const client = useQueryClient();
  useEffect(() => {
    if (!kbId && kb?.id) setKbId(kb.id);
  }, [kb?.id, kbId]);
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["tokens"] });
  };
  const selected = kbs.find((item) => item.id === kbId) ?? kbs[0];
  const activeKb = selected?.id ?? "";
  const props = { kb: activeKb, credential: key, setKey, refresh };
  return (
    <div className="px-4 py-6 text-body">
      <div className="w-full">
        <PageHeader title={t.title} sub={t.intro} />
        <div className={row + " mb-6"}>
          {tabs.map((id) => (
            <Button
              key={id}
              size="sm"
              aria-pressed={tab === id}
              variant={tab === id ? "primary" : "secondary"}
              onClick={() => setTab(id)}
            >
              {id === "tokens"
                ? t.tokens
                : id === "tools"
                  ? S.toolHub.hub
                  : t.debug}
            </Button>
          ))}
          {tab !== "tokens" && kbs.length > 0 && (
            <label className="ml-auto flex items-center gap-2 text-small text-ink-2">
              {t.debugKb}
              <Dropdown
                size="sm"
                className="w-48"
                value={activeKb}
                onChange={setKbId}
                options={kbs.map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
              />
            </label>
          )}
        </div>
        {tab === "tokens" && (
          <Tokens
            preferredKbId={activeKb || undefined}
            clearKey={() => setKey("")}
            useSecret={(secret, dest) => {
              setKey(secret);
              setTab(dest);
            }}
          />
        )}
        {tab !== "tokens" && !activeKb && (
          <p className="text-ink-2">{t.needKb}</p>
        )}
        {tab === "tools" && activeKb && (
          <ToolCenter
            key={activeKb}
            {...props}
            manage={() => setTab("tokens")}
          />
        )}
        {tab === "debug" && activeKb && (
          <ConsolePanel key={activeKb} {...props} />
        )}
      </div>
    </div>
  );
}

function ConsolePanel({
  kb,
  credential,
  setKey,
  refresh,
}: {
  kb: string;
  credential: string;
  setKey: (s: string) => void;
  refresh: () => void;
}) {
  const [mode, setMode] = useState<Mode>("search");
  const [query, setQuery] = useState("");
  const [k, setK] = useState("8");
  const [budget, setBudget] = useState("4096");
  const [cite, setCite] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState("");
  const path = "/api/v1/open/kbs/" + kb + "/" + mode;
  const body = payload(mode, query, Number(k), Number(budget), cite);
  const example = curl(location.origin + path, {
    ...body,
    query: body.query || t.prompt,
  });

  async function run() {
    setRunning(true);
    setResult("");
    const start = performance.now();
    try {
      const res = await debugCall(path, credential, body);
      const raw = await res.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = { error: raw.slice(0, 500) };
      }
      const message =
        res.status === 401
          ? t.denied
          : res.status === 403
            ? t.forbidden
            : res.status === 429
              ? t.quota
              : data?.code === "chat_not_configured"
                ? t.model
                : data?.empty
                  ? t.empty
                  : "";
      setResult(
        [
          "POST " +
            mode +
            " · HTTP " +
            res.status +
            " · " +
            Math.round(performance.now() - start) +
            " ms",
          message,
          JSON.stringify(data, null, 2),
        ]
          .filter(Boolean)
          .join("\n"),
      );
    } catch {
      setResult(t.error);
    } finally {
      setRunning(false);
      refresh();
    }
  }
  return (
    <section className={panel}>
      <h2 className={row + " font-semibold"}>
        <Code2 size={18} />
        {t.debug}
      </h2>
      <div className={row}>
        {modes.map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? "primary" : "secondary"}
            aria-pressed={m === mode}
            disabled={running}
            onClick={() => {
              setMode(m);
              setResult("");
            }}
          >
            {m.toUpperCase()}
          </Button>
        ))}
      </div>
      <p className={hint}>{t[mode]}</p>
      <code className="block text-small break-all">POST {path}</code>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label className="grid gap-1">
          {t.tokens}
          <Input
            type="password"
            autoComplete="off"
            value={credential}
            onChange={(e) => setKey(e.target.value)}
            placeholder={t.placeholder}
          />
        </label>
        <label className="grid gap-1">
          {t.query}
          <Textarea
            id="open-query"
            rows={3}
            required
            maxLength={4000}
            placeholder={t.prompt}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1">
            {t.k}
            <Input
              required
              type="number"
              min={1}
              max={30}
              value={k}
              onChange={(e) => setK(e.target.value)}
            />
          </label>
          {mode !== "search" && (
            <label className="grid gap-1">
              {t.budget}
              <Input
                required
                type="number"
                min={64}
                max={16384}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>
          )}
        </div>
        {mode !== "search" && (
          <Checkbox label={t.cite} checked={cite} onChange={setCite} />
        )}
        <p className={hint}>{t.hint}</p>
        <div className={row}>
          <Button
            type="submit"
            variant="primary"
            busy={running}
            disabled={!query.trim() || !credential.trim()}
          >
            <Play size={14} />
            {t.run}
          </Button>
          <Button
            variant="ghost"
            disabled={running}
            onClick={() => {
              setKey("");
              setQuery("");
              setResult("");
            }}
          >
            {t.clear}
          </Button>
        </div>
      </form>
      {result && (
        <div className="space-y-2" role="status">
          <div className={row + " justify-between"}>
            {t.result}
            <Copy text={result} />
          </div>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all text-small">
            {result}
          </pre>
        </div>
      )}
      <div className="border-t border-line pt-4 space-y-2">
        <div className={row + " justify-between"}>
          {t.guide} · cURL
          <Copy text={example} />
        </div>
        <pre className="text-small whitespace-pre-wrap break-all select-all">
          {example}
        </pre>
        <p className={hint}>{t.tip}</p>
      </div>
    </section>
  );
}
