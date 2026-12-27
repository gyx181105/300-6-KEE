import { useState } from "react";

import { Blocks, Code2, Play } from "lucide-react";
import { S } from "../i18n";
import { Button, Input, Textarea } from "../ui";
import { debugCall, payload } from "../openApi";
import {
  agentExample,
  discover,
  mcpExample,
  providers,
  validateCatalog,
  type Catalog,
  type Provider,
} from "../toolCatalog";
import { Copy } from "./PlatformCopy";

const t = S.toolHub;
const p = S.platform;
const row = "flex flex-wrap items-center gap-2";
const panel =
  "min-w-0 rounded-panel border border-line bg-surface p-4 sm:p-6 space-y-4";
const hint = "text-small text-ink-2";
const pretty = (v: unknown) => JSON.stringify(v, null, 2);

function Code({ title, text }: { title: string; text: string }) {
  return (
    <div className="min-w-0 space-y-2">
      <div className={row + " justify-between"}>
        <strong>{title}</strong>
        <Copy text={text} />
      </div>
      <pre className="max-h-80 overflow-auto u-scroll text-small whitespace-pre-wrap break-all rounded-panel border border-line p-3">
        {text}
      </pre>
    </div>
  );
}

type Props = {
  manage: () => void;
  kb: string;
  credential: string;
  setKey: (v: string) => void;
  refresh: () => void;
};
export function ToolCenter({ kb, credential, setKey, refresh, manage }: Props) {
  const [data, setData] = useState<Catalog>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  const [running, setRunning] = useState(false);
  const path = "/api/v1/open/kbs/" + encodeURIComponent(kb) + "/tools";
  async function load() {
    setBusy(true);
    setData(undefined);
    setError("");
    setSelected(0);
    try {
      const r = await discover(kb, credential);
      if (!r.ok) {
        setError(
          "HTTP " +
            r.status +
            " · " +
            (r.status === 401
              ? p.denied
              : r.status === 403
                ? p.forbidden
                : r.status === 429
                  ? p.quota
                  : p.error),
        );
        return;
      }
      setData(validateCatalog(await r.json(), kb));
    } catch {
      setError(p.error);
    } finally {
      setBusy(false);
    }
  }
  const tool = data?.tools[selected];
  return (
    <div className="space-y-6">
      <section className={panel}>
        <div className={row + " justify-between"}>
          <h2 className={row + " font-semibold"}>
            <Blocks size={18} />
            {t.discover}
          </h2>
          <code className="text-small break-all">GET {path}</code>
        </div>
        <p className={hint}>{t.read}</p>
        <form
          className={row}
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <div className="min-w-0 w-full sm:flex-1">
            <Input
              type="password"
              aria-label={S.nav.tokens}
              autoComplete="off"
              disabled={busy || running}
              value={credential}
              placeholder={p.placeholder}
              onChange={(e) => {
                setKey(e.target.value);
                setData(undefined);
                setError("");
              }}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={!credential.trim() || running}
            busy={busy}
          >
            {data ? p.refresh : t.discover}
          </Button>
          <Button
            disabled={busy || running}
            variant="ghost"
            onClick={() => {
              setKey("");
              setData(undefined);
              setError("");
            }}
          >
            {p.clear}
          </Button>
        </form>
        {error && <p role="alert">{error}</p>}
        {data && (
          <div className="space-y-3">
            <p className={hint} role="status">
              {t.authorized} · {data.total}
            </p>
            {!data.total && <p>{t.empty}</p>}
            <div className="grid gap-3 sm:grid-cols-3">
              {data.tools.map((entry, i) => {
                const mode = data.bindings[entry.name].scope;
                return (
                  <div key={entry.name} className="min-w-0 space-y-2">
                    <Button
                      disabled={running}
                      className="w-full"
                      variant={selected === i ? "primary" : "secondary"}
                      aria-pressed={selected === i}
                      onClick={() => setSelected(i)}
                    >
                      {entry.name}
                    </Button>
                    <p className={hint}>{p[mode]}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
      <div className="grid gap-6 lg:grid-cols-2 items-start">
        {tool && data ? (
          <Simulation
            key={tool.name}
            catalog={data}
            selected={selected}
            credential={credential}
            refresh={refresh}
            running={running}
            setRunning={setRunning}
          />
        ) : (
          <section className={panel}>
            <h2 className="font-semibold">{t.simulate}</h2>
            <p className={hint}>{t.placeholder}</p>
            <Code
              title="cURL"
              text={
                'curl -H "Authorization: Bearer $KEE_API_KEY" "' +
                location.origin +
                path +
                '"'
              }
            />
          </section>
        )}
        <Examples manage={manage} kb={kb} data={data} />
      </div>
    </div>
  );
}

function Simulation({
  catalog,
  selected,
  credential,
  refresh,
  running,
  setRunning,
}: {
  catalog: Catalog;
  selected: number;
  credential: string;
  refresh: () => void;
  running: boolean;
  setRunning: (v: boolean) => void;
}) {
  const tool = catalog.tools[selected];
  const { path, scope } = catalog.bindings[tool.name];
  const [args, setArgs] = useState(() =>
    pretty(payload(scope, t.sample, 5, 4096, true)),
  );
  const [result, setResult] = useState("");
  const [status, setStatus] = useState("");
  const call = {
    id: "call_demo",
    type: "function",
    function: { name: tool.name, arguments: args },
  };
  async function run() {
    setStatus("");
    setResult("");
    let parsed;
    try {
      parsed = JSON.parse(args);
    } catch {
      setStatus(t.invalid);
      return;
    }
    if (typeof parsed?.query !== "string" || !parsed.query.trim()) {
      setStatus(t.invalid);
      return;
    }
    setRunning(true);
    const start = performance.now();
    try {
      const res = await debugCall(path, credential, parsed);
      const body = await res.json();
      const msg =
        res.status === 401
          ? p.denied
          : res.status === 403
            ? p.forbidden
            : res.status === 429
              ? p.quota
              : body?.code === "chat_not_configured"
                ? p.model
                : body?.empty
                  ? p.empty
                  : "";
      setStatus(
        [
          "HTTP " + res.status,
          Math.round(performance.now() - start) + " ms",
          msg,
        ]
          .filter(Boolean)
          .join(" · "),
      );
      if (res.ok)
        setResult(
          pretty({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify(body),
          }),
        );
      else
        setStatus(
          "HTTP " + res.status + " · " + (msg || body?.error || p.error),
        );
    } catch {
      setStatus(p.error);
    } finally {
      setRunning(false);
      refresh();
    }
  }
  return (
    <section className={panel}>
      <h2 className={row + " font-semibold"}>
        <Play size={16} />
        {t.simulate}
      </h2>
      <p className={hint}>{t.explain}</p>
      <code className="block break-all text-small">POST {path}</code>
      <details>
        <summary className="cursor-pointer">
          {t.schema} · {tool.name}
        </summary>
        <Code title="JSON Schema" text={pretty(tool.parameters)} />
      </details>
      <label className="grid gap-2">
        {t.args}
        <Textarea
          rows={scope === "search" ? 4 : 6}
          className="font-mono"
          disabled={running}
          value={args}
          onChange={(e) => {
            setArgs(e.target.value);
            setStatus("");
            setResult("");
          }}
        />
      </label>
      <details>
        <summary className="cursor-pointer">{t.preview}</summary>
        <Code title="tool_calls" text={pretty([call])} />
      </details>
      {scope === "ask" && <p className={hint}>{t.warning}</p>}
      <div className={row}>
        <Button variant="primary" busy={running} onClick={run}>
          {t.run}
        </Button>
        <span role="status" className={hint}>
          {status}
        </span>
      </div>
      {result && <Code title={t.reply} text={result} />}
    </section>
  );
}

const tabs = ["Tools", "Python", "JavaScript", "MCP"] as const;
function Examples({
  kb,
  data,
  manage,
}: {
  kb: string;
  data?: Catalog;
  manage: () => void;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Tools");
  const [provider, setProvider] = useState<Provider>("OpenAI");
  const endpoint =
    location.origin +
    "/api/v1/open/kbs/" +
    encodeURIComponent(kb) +
    "/tools?format=" +
    provider.toLowerCase();
  return (
    <section className={panel}>
      <h2 className={row + " font-semibold"}>
        <Code2 size={18} />
        {t.integration}
      </h2>
      <div className={row}>
        {tabs.map((v) => (
          <Button
            key={v}
            size="sm"
            variant={tab === v ? "primary" : "secondary"}
            aria-pressed={tab === v}
            onClick={() => setTab(v)}
          >
            {v}
          </Button>
        ))}
      </div>
      {tab === "MCP" ? (
        <>
          <p className={hint}>{t.mcp}</p>
          <Button onClick={manage} size="sm">
            {t.pat}
          </Button>
          <Code
            title="Streamable HTTP"
            text={mcpExample(location.origin, kb)}
          />
        </>
      ) : (
        <>
          <div className={row}>
            {providers.map((v) => (
              <Button
                key={v}
                size="sm"
                aria-pressed={provider === v}
                variant={provider === v ? "secondary" : "ghost"}
                onClick={() => setProvider(v)}
              >
                {v}
              </Button>
            ))}
          </div>
          <p className={hint}>{t.compat}</p>
          <code className="block text-small break-all">GET {endpoint}</code>
          {tab === "Tools" ? (
            data ? (
              <>
                <Code
                  title="tools"
                  text={pretty(
                    data.tools.map((fn) => ({
                      type: "function",
                      function: fn,
                    })),
                  )}
                />
                <details>
                  <summary className="cursor-pointer">bindings</summary>
                  <Code title="REST" text={pretty(data.bindings)} />
                </details>
              </>
            ) : (
              <p className={hint}>{t.placeholder}</p>
            )
          ) : (
            <>
              <p className={hint}>{t.instructions}</p>
              <Code
                title={
                  tab === "Python"
                    ? "Python 3 · requests"
                    : "Node.js 18+ · .mjs"
                }
                text={agentExample(tab, provider, location.origin, kb)}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
