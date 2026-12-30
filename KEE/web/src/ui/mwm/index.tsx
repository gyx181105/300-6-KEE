import { useState, useEffect } from "react";
import { checkResult, parseQuestion, type Result } from "./question";
import { Trajectory } from "./Trajectory";
import "./mwm.css";

type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;
type Status = {
  ready: boolean;
  models: { id: string; label: string; calibration_available: boolean }[];
};
type Patient = { patient_id: string; visits: number };
const admin = "/api/v1/admin/mwm";
const post = (body: unknown) => ({
  method: "POST",
  body: JSON.stringify(body),
});
const message = (e: unknown) =>
  e instanceof Error ? e.message : "MWM 请求失败";

export function MwmSettings({
  request,
  onSaved,
}: {
  request: Requester;
  onSaved: () => void;
}) {
  const [origin, setOrigin] = useState(""),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [note, setNote] = useState("");
  useEffect(() => {
    const c = new AbortController();
    request<{ origin: string }>(admin, { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted) setOrigin(r.origin);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, [request]);
  async function run(save: boolean) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (save) {
        const r = await request<{ origin: string }>(admin, {
          ...post({ origin }),
          method: "PUT",
        });
        setOrigin(r.origin);
        setNote(
          r.origin
            ? "已保存，当前组织的知识库问答已启用 MWM。"
            : "已停用 MWM。",
        );
        onSaved();
      } else {
        const s = await request<Status>(admin + "/test", post({ origin }));
        setNote(
          s.ready
            ? "连接成功 · " +
                s.models
                  .map(
                    (m) =>
                      m.label + (m.calibration_available ? "（支持校准）" : ""),
                  )
                  .join("、")
            : "服务已连接，尚无就绪模型。请检查权重和合成数据。",
        );
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mwm mwm-box">
      <h3>MWM Connector · 医疗世界模型</h3>
      <p>
        供当前组织的知识库成员推演合成患者。填写 KEE 后端可访问的本机或内网 IPv4
        根地址，留空保存即可停用。
      </p>
      <div className="mwm-row">
        <input
          aria-label="世界模型服务器地址"
          placeholder="http://127.0.0.1:8000"
          value={origin}
          disabled={busy}
          onChange={(e) => {
            setOrigin(e.target.value);
            setError("");
            setNote("");
          }}
        />
        <button disabled={busy || !origin.trim()} onClick={() => run(false)}>
          测试连接与模型状态
        </button>
        <button disabled={busy} className="primary" onClick={() => run(true)}>
          保存配置
        </button>
      </div>
      {busy && <p role="status">正在连接…</p>}
      {error && <p role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
    </section>
  );
}

type Props = { request: Requester; base: string };
export function MwmChat({ kb, request }: { kb: string; request: Requester }) {
  const [refresh, setRefresh] = useState(0);
  return (
    <div className="mwm mwm-scroll">
      <section>
        <div className="mwm-row">
          <h2>医疗世界模型</h2>
          <button onClick={() => setRefresh((n) => n + 1)}>刷新模型状态</button>
        </div>
        <p>
          合成患者 · 仅供研究 · 不用于诊疗。问题在本页解析，不写入知识库对话。
        </p>
        <Models
          key={refresh}
          request={request}
          base={`/api/v1/kbs/${kb}/mwm`}
        />
      </section>
    </div>
  );
}

function Models({ request, base }: Props) {
  const [s, setStatus] = useState<Status & { revision: string }>(),
    [error, setError] = useState(""),
    [id, setId] = useState("");
  useEffect(() => {
    const c = new AbortController();
    request<Status & { revision: string }>(base + "/status", {
      signal: c.signal,
    })
      .then((r) => {
        if (!c.signal.aborted) {
          setStatus(r);
          setId(r.models[0]?.id ?? "");
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [base, request]);
  if (error) return <p role="alert">{error}</p>;
  if (!s) return <p role="status">查询模型状态…</p>;
  if (!s.ready) return <p>已连接，模型未就绪。请检查 MWM 权重和合成数据。</p>;
  return (
    <>
      <label>
        模型已就绪 · {s.models.length} 个可选
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {s.models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} · {m.id}
              {m.calibration_available ? " · 支持校准" : ""}
            </option>
          ))}
        </select>
      </label>
      <Roster
        key={id}
        request={request}
        base={base}
        model_id={id}
        revision={s.revision}
      />
    </>
  );
}
type Selection = { revision: string; model_id: string };
function Roster({ request, base, revision, model_id }: Props & Selection) {
  const [patients, setPatients] = useState<Patient[]>(),
    [error, setError] = useState(""),
    [pid, setPid] = useState("");
  useEffect(() => {
    const c = new AbortController();
    request<{ patients: Patient[] }>(base + "/patients", {
      ...post({ revision, model_id }),
      signal: c.signal,
    })
      .then((r) => {
        if (!c.signal.aborted) setPatients(r.patients);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [request, base, revision, model_id]);
  if (error) return <p role="alert">{error}</p>;
  if (!patients) return <p role="status">读取合成患者…</p>;
  if (!patients.length) return <p>此模型下暂无合成患者。</p>;
  return (
    <>
      <label>
        合成患者 · {patients.length} 人
        <select value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">请选择患者</option>
          {patients.map((p) => (
            <option key={p.patient_id} value={p.patient_id}>
              {p.patient_id} · {p.visits} 次访视
            </option>
          ))}
        </select>
      </label>
      {pid && (
        <Ask
          key={pid}
          request={request}
          base={base}
          revision={revision}
          model_id={model_id}
          patient_id={pid}
        />
      )}
    </>
  );
}

const example = "未来三个周期，AFP 和肿瘤直径会怎么变化？";
function Ask({
  request,
  base,
  ...selection
}: Props & Selection & { patient_id: string }) {
  const [q, setQ] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [answer, setAnswer] = useState<{
    data: Result;
    question: string;
    plan: ReturnType<typeof parseQuestion>;
  }>();
  async function ask() {
    setError("");
    setAnswer(undefined);
    try {
      const plan = parseQuestion(q);
      const { horizon, interval_days } = plan;
      setBusy(true);
      const data = checkResult(
        await request<Result>(
          base + "/forecast",
          post({ ...selection, horizon, interval_days }),
        ),
        selection.patient_id,
        horizon,
        interval_days,
      );
      setAnswer({ data, question: q, plan });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        从末次访视开始，不加入治疗干预。默认推演 AFP，5 个周期，每周期 30 天。
      </p>
      <form
        className="mwm-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void ask();
        }}
      >
        <input
          disabled={busy}
          aria-label="推演问题"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={example}
        />
        <button className="primary" disabled={busy || !q.trim()}>
          {busy ? "推演中…" : "开始推演"}
        </button>
      </form>
      <div className="mwm-row">
        {[example, "每60天一次，推演两步肌酐和肝功能"].map((x) => (
          <button key={x} disabled={busy} onClick={() => setQ(x)}>
            {x}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {answer && <Trajectory {...answer} />}
    </>
  );
}
