import { Copy } from "./PlatformCopy";
import { ToolCenter } from "./ToolCenter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Code2, KeyRound, Play } from "lucide-react";
import { request } from "../api";
import { S, lang } from "../i18n";
import { useKbId } from "../kb";
import { Button, Checkbox, DangerConfirm, Input, Textarea } from "../ui";
import {
  curl,
  debugCall,
  modes,
  payload,
  type KeyInfo,
  type Mode,
} from "../openApi";

const t = S.platform;
const panel =
  "min-w-0 rounded-panel border border-line bg-surface p-4 sm:p-6 space-y-4";
const hint = "text-small text-ink-2";
const row = "flex items-center gap-2 flex-wrap";
const date = (s: string) => new Date(s).toLocaleString(lang);
type Secret = { id: string; key: string };

export function OpenPlatform() {
  const kb = useKbId();
  return <Platform key={kb} kb={kb} />;
}

function Platform({ kb }: { kb: string }) {
  const path = "/api/v1/kbs/" + kb + "/api-keys";
  const keys = useQuery({
    queryKey: ["openKeys", kb],
    queryFn: () => request<{ keys: KeyInfo[] }>(path),
    retry: false,
  });
  const [hub, setHub] = useState(false);
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [days, setDays] = useState("90");
  const [limit, setLimit] = useState("");
  const [scopes, setScopes] = useState<Mode[]>(["search", "context"]);
  const [secret, setSecret] = useState<Secret>();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [pending, setPending] = useState<{
    action: "rotate" | "revoke";
    item: KeyInfo;
  }>();
  async function change(
    action: "create" | "rotate" | "revoke",
    item?: KeyInfo,
  ) {
    if (busy) return;
    setPending(undefined);
    setBusy(true);
    setError("");
    try {
      if (action === "create") {
        setSecret(
          await request<Secret>(path, {
            method: "POST",
            body: JSON.stringify({
              name: name.trim(),
              scopes,
              expires_in_days: Number(days),
              monthly_limit: limit ? Number(limit) : null,
            }),
          }),
        );
        setShow(false);
        setName("");
        setScopes(["search", "context"]);
      } else if (item) {
        const url = path + "/" + item.id;
        if (action === "rotate")
          setSecret(await request<Secret>(url + "/rotate", { method: "POST" }));
        else {
          await request(url, { method: "DELETE" });
          if (secret?.id === item.id) setSecret(undefined);
        }
        if (key.trim().startsWith(item.prefix)) setKey("");
      }
      await keys.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto u-scroll text-body">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {pending && (
          <DangerConfirm
            title={t[pending.action] + " · " + pending.item.name}
            hint={t.confirm}
            confirmLabel={t[pending.action]}
            cancelLabel={t.cancel}
            onConfirm={() => change(pending.action, pending.item)}
            onCancel={() => setPending(undefined)}
          />
        )}
        <header className="space-y-2">
          <h1 className="text-display font-semibold">{t.title}</h1>
          <p className="text-ink-2">{t.intro}</p>
          <p className={row}>
            <code className="break-all text-small">KB ID · {kb}</code>
            <Copy text={kb} />
          </p>
        </header>
        <div className={row}>
          <Button
            aria-pressed={!hub}
            variant={!hub ? "primary" : "secondary"}
            onClick={() => setHub(false)}
          >
            {S.toolHub.manage}
          </Button>
          <Button
            aria-pressed={hub}
            variant={hub ? "primary" : "secondary"}
            onClick={() => setHub(true)}
          >
            {S.toolHub.hub}
          </Button>
        </div>
        {hub ? (
          <ToolCenter
            kb={kb}
            credential={key}
            setKey={setKey}
            refresh={() => keys.refetch()}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2 items-start">
            <section className={panel}>
              <div className={row + " justify-between"}>
                <h2 className={row + " font-semibold"}>
                  <KeyRound size={17} /> API Keys
                </h2>
                <div className={row}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => keys.refetch()}
                  >
                    {t.refresh}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy || !!secret}
                    onClick={() => setShow(!show)}
                  >
                    {show ? t.cancel : t.create}
                  </Button>
                </div>
              </div>
              {show && (
                <form
                  className="space-y-4 border-y border-line py-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void change("create");
                  }}
                >
                  <label className="grid gap-1">
                    {t.name}
                    <Input
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t.example}
                    />
                  </label>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="grid gap-1">
                      {t.days}
                      <Input
                        required
                        type="number"
                        min={1}
                        max={365}
                        value={days}
                        onChange={(e) => setDays(e.target.value)}
                      />
                    </label>
                    <label className="grid gap-1">
                      {t.limit}
                      <Input
                        type="number"
                        min={1}
                        max={1000000000}
                        value={limit}
                        placeholder={t.unlimited}
                        onChange={(e) => setLimit(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <p>{t.scope}</p>
                    {modes.map((m) => (
                      <Checkbox
                        key={m}
                        label={m.toUpperCase()}
                        hint={t[m]}
                        checked={scopes.includes(m)}
                        onChange={(v) =>
                          setScopes(
                            v ? [...scopes, m] : scopes.filter((s) => s !== m),
                          )
                        }
                      />
                    ))}
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={!name.trim() || !scopes.length}
                    busy={busy}
                  >
                    {t.create}
                  </Button>
                </form>
              )}
              {secret && (
                <div
                  className="space-y-3 rounded-panel border border-line p-4"
                  role="status"
                >
                  <p>{t.once}</p>
                  <code className="block text-small break-all select-all">
                    {secret.key}
                  </code>
                  <div className={row}>
                    <Copy text={secret.key} />
                    <Button
                      size="sm"
                      onClick={() => {
                        setKey(secret.key);
                        document.getElementById("open-query")?.focus();
                      }}
                    >
                      {t.use}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setKey(secret.key);
                        setHub(true);
                      }}
                    >
                      {S.toolHub.use}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSecret(undefined)}
                    >
                      {t.close}
                    </Button>
                  </div>
                </div>
              )}
              {(error || keys.isError) && (
                <p role="alert">{error || keys.error?.message}</p>
              )}
              {keys.isPending && <p>{S.nav.loading}</p>}
              {keys.data?.keys.length === 0 && !show && (
                <p className={hint}>{t.none}</p>
              )}
              <div className="max-h-96 overflow-y-auto u-scroll divide-y divide-line">
                {keys.data?.keys.map((item) => {
                  const active = !item.revoked_at && !item.expired;
                  return (
                    <article key={item.id} className="py-3 space-y-2">
                      <div className={row + " justify-between"}>
                        <strong className="break-all">{item.name}</strong>
                        <span className={hint}>
                          {item.revoked_at
                            ? t.revoked
                            : item.expired
                              ? t.expired
                              : t.active}
                        </span>
                      </div>
                      <p className={hint}>
                        <code>{item.prefix}…</code> · {item.scopes.join(" / ")}
                      </p>
                      <p className={hint}>
                        {t.expires} {date(item.expires_at)}
                        <br />
                        {t.used}{" "}
                        {item.last_used_at ? date(item.last_used_at) : "—"}
                      </p>
                      <div className={row + " justify-between"}>
                        <span>
                          {t.month} {item.calls} / {item.monthly_limit ?? "∞"}
                        </span>
                        {active && (
                          <div className={row}>
                            <Button
                              size="sm"
                              disabled={busy || !!secret || show}
                              onClick={() =>
                                setPending({ action: "rotate", item })
                              }
                            >
                              {t.rotate}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                setPending({ action: "revoke", item })
                              }
                            >
                              {t.revoke}
                            </Button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              <p className={hint}>{t.usage}</p>
            </section>
            <ConsolePanel
              kb={kb}
              credential={key}
              setKey={setKey}
              refresh={() => keys.refetch()}
            />
          </div>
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
          API Key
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
