import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Plus } from "lucide-react";
import { api, type Capability, type TokenDay, type TokenView } from "../api";
import { S } from "../i18n";
import { useKb } from "../kb";
import {
  Button,
  Dialog,
  Dropdown,
  Field,
  IconButton,
  Input,
  Checkbox,
  DangerConfirm,
  MultiSearchSelect,
  RadioGroup,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
  buttonLike,
  localDateTimeSec,
} from "../ui";

import { copyAndSay } from "../clipboard";
import { kbOptions } from "./kbGroups";

const EXPIRY_CHOICES = [30, 90, 365, 0] as const;

function CallCurve({ daily }: { daily?: TokenDay[] }) {
  const points = daily?.length
    ? daily
    : Array.from({ length: 14 }, (_, i) => ({ day: String(i), calls: 0 }));
  const max = Math.max(1, ...points.map((p) => p.calls));
  const w = 96;
  const h = 28;
  const path = points
    .map((p, i) => {
      const x = points.length === 1 ? 0 : (i / (points.length - 1)) * w;
      const y = h - (p.calls / max) * (h - 4) - 2;
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const total = points.reduce((n, p) => n + p.calls, 0);
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="text-ink-2"
      role="img"
      aria-label={`${t.curve} ${total}`}
    >
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Claude Code / Claude Desktop 一族的 Streamable HTTP 写法。每个库一个端点（0014：
 *  令牌限定到库，端点也按库分），所以片段里要把库选出来 */
function mcpSnippet(kbId: string, kbName: string, token: string): string {
  const slug =
    kbName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "kb";
  const cfg = {
    mcpServers: {
      [`kee-${slug}`]: {
        type: "http",
        url: `${window.location.origin}/api/v1/kbs/${kbId}/mcp`,
        headers: { Authorization: `Bearer ${token}` },
      },
    },
  };
  return JSON.stringify(cfg, null, 2);
}

function CopyButton({ text, small }: { text: string; small?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      className={buttonLike("ghost", small ? "sm" : "md")}
      onClick={async () => {
        // 复制成了才换成「已复制」。从前先换字再复制，在 http 打开的页面上什么也没
        // 复制，按钮也照样说已复制
        if (!(await copyAndSay(text, S.account.copied))) return;
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check size={12} /> : <Copy size={12} />}
      {done ? S.account.copied : S.account.copy}
    </Button>
  );
}

/** 刚发出来的那一枚：明文 + 配置片段，关掉就再也看不到。
    住在发令牌那个弹窗里——发放的下一秒就是"把它抄走"，中间不该有一次关窗 */
export function IssuedBody({
  token,
  info,
  kbs,
  preferredKbId,
}: {
  token: string;
  info: TokenView;
  kbs: { id: string; name: string }[];
  preferredKbId?: string;
}) {
  // 账户页仍记着上次打开的库；只在令牌允许的库里选，免得默认连到空的 General。
  const candidates = info.kb_ids?.length
    ? kbs.filter((k) => info.kb_ids!.includes(k.id))
    : kbs;
  const [pickedKbId, setPickedKbId] = useState<string>();
  const kb =
    candidates.find((k) => k.id === pickedKbId) ??
    candidates.find((k) => k.id === preferredKbId) ??
    candidates[0];
  const kbId = kb?.id ?? "";
  const snippet = kb ? mcpSnippet(kb.id, kb.name, token) : "";
  return (
    <div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-cell bg-well px-3 py-2 font-mono text-small text-ink">
          {token}
        </code>
        <CopyButton text={token} />
      </div>

      {info.capabilities.includes("mcp") && kb && (
        <>
          <div className="mt-6 flex items-baseline justify-between gap-3 flex-wrap">
            <div className="text-body font-medium text-ink">
              {S.account.mcpTitle}
            </div>
            {candidates.length > 1 && (
              <span className="flex items-center gap-2 text-small text-ink-2">
                {S.account.mcpBase}
                <Dropdown
                  size="sm"
                  className="w-40"
                  value={kbId}
                  onChange={setPickedKbId}
                  options={candidates.map((k) => ({
                    value: k.id,
                    label: k.name,
                  }))}
                />
              </span>
            )}
          </div>
          <p className="mt-1 text-small text-ink-2">{S.account.mcpHint}</p>
          <div className="mt-2 relative">
            <pre className="rounded-panel bg-well px-3 py-2 font-mono text-small text-ink-2 overflow-x-auto u-scroll">
              {snippet}
            </pre>
            <div className="absolute top-1.5 right-1.5">
              <CopyButton text={snippet} small />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const t = S.platform;
const a = S.account;

function KeyCopy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <IconButton
      size="sm"
      label={done ? t.copied : t.copyKey}
      onClick={async () => {
        if (!(await copyAndSay(value, t.copied))) return;
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check size={12} /> : <Copy size={12} />}
    </IconButton>
  );
}
const labels = {
  search: "Search",
  context: "Context",
  ask: "Ask",
  rest: "REST",
  mcp: "MCP",
};
const permissions: Capability[] = ["search", "context", "ask", "rest", "mcp"];
type Props = {
  preferredKbId?: string;
  useSecret?: (key: string, dest: "tools" | "debug") => void;
  clearKey?: () => void;
};
type Pending = { action: "rotate" | "revoke"; item: TokenView };

export function Tokens({ preferredKbId, useSecret, clearKey }: Props) {
  const client = useQueryClient();
  const { kb, kbs } = useKb();
  const list = useQuery({ queryKey: ["tokens"], queryFn: api.tokens });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending>();
  const [form, setForm] = useState<"new" | TokenView>();
  const [issued, setIssued] = useState<{ token: string; info: TokenView }>();
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "write">("read");
  const [days, setDays] = useState(90);
  const [ids, setIds] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [caps, setCaps] = useState<Capability[]>([]);
  const [limit, setLimit] = useState("");
  const preferred = preferredKbId ?? kb?.id;
  const edit = form && form !== "new" ? form : undefined;
  const available =
    issued &&
    preferred &&
    (!issued.info.kb_ids || issued.info.kb_ids.includes(preferred)) &&
    issued.info.capabilities.some((x) =>
      ["search", "context", "ask"].includes(x),
    );
  const canSave =
    caps.length > 0 &&
    (limit === "" ||
      (Number.isInteger(+limit) && +limit >= 1 && +limit <= 1e9)) &&
    (!!edit || (name.trim() && (all || ids.length > 0)));
  function start(item?: TokenView) {
    setError("");
    setName(item?.name ?? "");
    setDays(90);
    setScope(item?.scope ?? "read");
    setIds(item?.kb_ids ?? (preferred ? [preferred] : []));
    setAll(!!item && item.kb_ids === null);
    setCaps(item?.capabilities ?? ["search", "context"]);
    setLimit(item?.monthly_limit?.toString() ?? "");
    setForm(item ?? "new");
  }
  async function submit() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (pending) {
        const { action, item } = pending;
        setPending(undefined);
        if (action === "rotate") {
          const { token } = await api.rotateToken(item.id);
          setIssued({ token, info: item });
        } else await api.revokeToken(item.id);
        clearKey?.();
      } else if (form && canSave) {
        const policy = {
          capabilities: caps,
          monthly_limit: limit ? Number(limit) : null,
        };
        if (edit) {
          await api.changeToken(edit.id, policy);
          clearKey?.();
        } else {
          setIssued(
            await api.issueToken({
              ...policy,
              name: name.trim(),
              scope:
                caps.includes("rest") || caps.includes("mcp") ? scope : "read",
              kb_ids: all ? null : ids,
              expires_in_days: days,
            }),
          );
        }
        setForm(undefined);
      }
      await client.invalidateQueries({ queryKey: ["tokens"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }
  const rows = [...(list.data?.tokens ?? [])].sort(
    (x, y) => Number(!!x.revoked_at) - Number(!!y.revoked_at),
  );
  const bases = (item: TokenView) =>
    item.kb_ids === null
      ? a.allBases
      : item.kb_ids
          .map((id) => kbs.find((k) => k.id === id)?.name ?? id.slice(0, 8))
          .join(" · ");
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap gap-3 justify-between items-center">
        <p className="text-small text-ink-2">
          {S.pat.instructions} {S.pat.shared}
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            busy={list.isFetching}
            onClick={() => list.refetch()}
          >
            {t.refresh}
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => start()}
          >
            <Plus size={14} />
            {a.issueToken}
          </Button>
        </div>
      </header>
      {list.isPending && <p>{S.nav.loading}</p>}
      {list.isError && <p role="alert">{list.error.message}</p>}
      {!form && error && <p role="alert">{error}</p>}
      {list.data && !rows.length && (
        <p className="rounded-panel border border-line p-6 text-ink-2">
          {a.noTokens}
        </p>
      )}
      {!!rows.length && (
        <div className="glass rounded-panel overflow-hidden">
          <Table>
            <THead>
              <Tr>
                <Th>{t.name}</Th>
                <Th>{t.key}</Th>
                <Th>{a.tokenKbs}</Th>
                <Th>{t.scope}</Th>
                <Th className="text-right">{t.month}</Th>
                <Th className="text-right">{t.tokenVolume}</Th>
                <Th>{t.curve}</Th>
                <Th>{a.colLastUsed}</Th>
                <Th>{a.tokenExpires}</Th>
                <Th>{a.colCreated}</Th>
                <Th />
              </Tr>
            </THead>
            <TBody>
              {rows.map((item) => {
                const expired =
                  item.expires_at && Date.parse(item.expires_at) <= Date.now();
                const inactive = !!item.revoked_at || !!expired;
                return (
                  <Tr
                    key={item.id}
                    className={inactive ? "opacity-55" : undefined}
                  >
                    <Td>
                      <div className="min-w-0">
                        <div className="truncate text-body text-ink">
                          {item.name}
                        </div>
                        {item.compat_kb_id && (
                          <p className="text-fine text-ink-2">{S.pat.legacy}</p>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <code className="text-small text-ink-2">
                          {item.token_prefix}…
                        </code>
                        <KeyCopy value={item.token_prefix} />
                      </div>
                    </Td>
                    <Td className="text-small text-ink-2" title={bases(item)}>
                      {bases(item)}
                    </Td>
                    <Td className="text-small">
                      <div>
                        {item.capabilities.map((c) => labels[c]).join(" / ")}
                      </div>
                      <div className="text-ink-2">
                        {item.scope === "write" ? a.scopeWrite : a.scopeRead}
                      </div>
                    </Td>
                    <Td className="u-num text-right text-small">
                      {item.calls} / {item.monthly_limit ?? "∞"}
                    </Td>
                    <Td className="u-num text-right text-small">
                      {(item.tokens ?? 0).toLocaleString()}
                    </Td>
                    <Td>
                      <CallCurve daily={item.daily} />
                    </Td>
                    <Td className="u-num text-small text-ink-2">
                      {item.last_used_at
                        ? localDateTimeSec(item.last_used_at)
                        : a.neverUsed}
                    </Td>
                    <Td className="u-num text-small text-ink-2">
                      {item.expires_at
                        ? localDateTimeSec(item.expires_at)
                        : a.noExpiry}
                    </Td>
                    <Td className="u-num text-small text-ink-2">
                      {localDateTimeSec(item.created_at)}
                    </Td>
                    <Td className="text-right">
                      {item.revoked_at ? (
                        <span className="text-small text-ink-2">
                          {a.revokedOn(localDateTimeSec(item.revoked_at))}
                        </span>
                      ) : expired ? (
                        <span className="text-small text-ink-2">{t.expired}</span>
                      ) : (
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => start(item)}
                          >
                            {S.pat.edit}
                          </Button>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              setPending({ item, action: "rotate" })
                            }
                          >
                            {t.rotate}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              setPending({ item, action: "revoke" })
                            }
                          >
                            {t.revoke}
                          </Button>
                        </div>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}
      {pending && (
        <DangerConfirm
          title={t[pending.action] + " · " + pending.item.name}
          hint={
            pending.action === "rotate" ? S.pat.rotateWarn : S.pat.revokeWarn
          }
          cancelLabel={a.cancel}
          confirmLabel={t[pending.action]}
          onConfirm={submit}
          onCancel={() => setPending(undefined)}
        />
      )}
      <Dialog
        open={!!form || !!issued}
        onOpenChange={(v) => {
          if (!v && !busy) {
            setForm(undefined);
            setIssued(undefined);
            setError("");
          }
        }}
        title={
          issued
            ? a.issuedTitle
            : edit
              ? S.pat.edit + " · " + edit.name
              : a.issueToken
        }
        description={issued ? t.once : edit ? S.pat.saveWarn : undefined}
        width="lg"
        closeLabel={S.ui.close}
        footer={
          issued ? (
            <>
              {available && useSecret && (
                <>
                  <Button
                    size="sm"
                    onClick={() => {
                      useSecret(issued.token, "tools");
                      setIssued(undefined);
                    }}
                  >
                    {S.toolHub.use}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      useSecret(issued.token, "debug");
                      setIssued(undefined);
                    }}
                  >
                    {t.use}
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="primary"
                onClick={() => setIssued(undefined)}
              >
                {a.tokenDone}
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  setForm(undefined);
                  setError("");
                }}
              >
                {a.cancel}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!canSave}
                busy={busy}
                onClick={submit}
              >
                {edit ? S.pat.save : a.issueToken}
              </Button>
            </>
          )
        }
      >
        {issued ? (
          <IssuedBody {...issued} kbs={kbs} preferredKbId={preferred} />
        ) : (
          <div className="space-y-4">
            {!edit ? (
              <>
                <Field label={t.name}>
                  <Input
                    value={name}
                    maxLength={64}
                    placeholder={t.example}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field label={a.tokenKbs}>
                  {!all && (
                    <MultiSearchSelect
                      className="w-full"
                      values={ids}
                      options={kbOptions(kbs)}
                      placeholder={a.pickBases}
                      emptyHint={a.pickBases}
                      onToggle={(id) =>
                        setIds(
                          ids.includes(id)
                            ? ids.filter((x) => x !== id)
                            : [...ids, id],
                        )
                      }
                    />
                  )}
                  <Checkbox
                    className="mt-2"
                    label={S.pat.all}
                    checked={all}
                    onChange={setAll}
                  />
                </Field>
                <Field label={a.tokenExpires}>
                  <Dropdown
                    className="w-full"
                    value={String(days)}
                    onChange={(v) => setDays(Number(v))}
                    options={EXPIRY_CHOICES.map((d) => ({
                      value: String(d),
                      label: d === 0 ? a.expiresNever : a.expiresDays(d),
                    }))}
                  />
                </Field>
              </>
            ) : (
              <p>
                {bases(edit)} ·{" "}
                {edit.scope === "write" ? a.scopeWrite : a.scopeRead}
              </p>
            )}
            <Field
              label={t.scope}
              hint={edit?.compat_kb_id ? S.pat.legacy : S.pat.broad}
            >
              <div className="space-y-2">
                {permissions
                  .filter(
                    (c) => !edit?.compat_kb_id || !["rest", "mcp"].includes(c),
                  )
                  .map((c) => (
                    <Checkbox
                      key={c}
                      label={
                        c === "rest" || c === "mcp"
                          ? S.pat[c]
                          : labels[c] + " · " + t[c]
                      }
                      checked={caps.includes(c)}
                      onChange={(v) =>
                        setCaps(v ? [...caps, c] : caps.filter((x) => x !== c))
                      }
                    />
                  ))}
              </div>
            </Field>
            {!edit && (caps.includes("rest") || caps.includes("mcp")) && (
              <Field label={a.tokenScope} hint={S.pat.scopeHint}>
                <RadioGroup
                  name="token-scope"
                  className="flex flex-row gap-4"
                  value={scope}
                  onChange={setScope}
                  options={[
                    { value: "read" as const, label: a.scopeRead },
                    { value: "write" as const, label: a.scopeWrite },
                  ]}
                />
              </Field>
            )}
            <Field label={t.limit} hint={S.pat.shared}>
              <Input
                type="number"
                min={1}
                max={1000000000}
                step={1}
                placeholder={t.unlimited}
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </Field>
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </Dialog>
    </section>
  );
}
