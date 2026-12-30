import { useState, type ReactNode } from "react";
import { organs, organIds, type OrganId } from "./organs";
import "./organ-map.css";

export type LesionRecord = {
  organ?: OrganId;
  name: ReactNode;
  finding: ReactNode;
  details: { title: string; value: ReactNode }[];
};

export const silhouette = "M180 12C144 12 145 42 150 63Q154 78 163 85L162 104Q151 115 116 123Q91 127 85 164L77 241L65 341Q72 356 84 347L108 252L121 196Q127 211 121 241Q111 275 112 298Q113 309 106 338C89 390 102 430 110 459H163L180 430L197 459H250C258 430 271 390 254 338Q247 309 248 298Q249 275 239 241Q233 211 239 196L252 252L276 347Q288 356 295 341L283 241L275 164Q269 127 244 123Q209 115 198 104L197 85Q206 78 210 63C215 42 216 12 180 12Z";

export function OrganMap({ records, zh = true }: { records: LesionRecord[]; zh?: boolean }) {
  const [selected, setSelected] = useState<OrganId | "unknown" | "all">("all");
  const counts = new Map<OrganId | "unknown", number>();
  for (const r of records) {
    const id = r.organ ?? "unknown";
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const active = selected !== "all" && counts.has(selected) ? selected : "all";
  const toggle = (id: OrganId | "unknown") => setSelected(active === id ? "all" : id);
  const unknown = zh ? "未定位" : "Unmapped";
  const title = (id: OrganId) => organs[id][zh ? 0 : 1];
  const available = organIds.filter(id => counts.has(id));
  return <div className="mvk mvk-map">
    <div className="mvk-switch">
      <button type="button" aria-pressed={active === "all"} onClick={() => setSelected("all")}>
        {zh ? "全部记录" : "All findings"} · {records.length}
      </button>
      {available.map(id => <button key={id} type="button" aria-pressed={active === id}
        onClick={() => toggle(id)}>{title(id)} · {counts.get(id)}</button>)}
      {counts.has("unknown") && <button type="button" aria-pressed={active === "unknown"}
        onClick={() => toggle("unknown")}>{unknown} · {counts.get("unknown")}</button>}
    </div>
    <div className="mvk-map-grid">
      <div className="mvk-figure">
        <svg viewBox="0 0 360 475" role="group" aria-label={zh ? "人体正面器官示意" : "Anterior organ diagram"}>
          <path className="mvk-outline" d={silhouette} />
          <path className="mvk-contour" d="M163 85Q180 99 197 85M116 130Q151 126 175 139M244 130Q209 126 185 139M180 112V156M168 167L180 156L192 167M105 371Q135 380 160 413M255 371Q225 380 200 413" />
          <path className="mvk-contour" pointerEvents="none" strokeLinecap="round"
            d="M159 41Q160 33 168 34T175 28M160 45Q167 41 169 51M175 48Q171 44 175 39M201 41Q200 33 192 34T185 28M200 45Q193 41 191 51M185 48Q189 44 185 39M159 298Q162 319 171 342L174 391M202 293Q197 333 188 345L186 391M150 350Q160 345 168 350T185 350Q210 340 209 351Q209 357 196 356Q178 361 168 357T151 360Q151 369 166 365L175 367M177 151V117M183 151V117M145 160L163 171L164 189M164 171L142 182M215 160L197 171M187 188Q194 202 203 203" />
          <g className="mvk-side"><text x="9" y="18">{zh ? "患者右" : "Patient R"}</text>
            <text x="351" y="18" textAnchor="end">{zh ? "患者左" : "Patient L"}</text></g>
          {organIds.map(id => <path key={id} d={organs[id][5]} data-organ={id}
            className={counts.has(id) ? "mvk-organ linked" : "mvk-organ"}
            data-active={active === id} onClick={counts.has(id) ? () => toggle(id) : undefined} />)}
          {available.map(id => {
            const [, , x, y, labelY] = organs[id];
            const left = x < 180;
            return <g key={id} className="mvk-callout" role="button" tabIndex={0} aria-pressed={active === id}
              aria-label={title(id) + " · " + counts.get(id)} onClick={() => toggle(id)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(id); } }}>
              <path d={"M" + x + " " + y + "L" + (left ? 89 : 271) + " " + labelY + "H" + (left ? 79 : 281)} />
              <rect x={left ? 1 : 280} y={labelY - 14} width="79" height="28" rx="10" />
              <text x={left ? 40 : 320} y={labelY + 4} textAnchor="middle">{title(id)} · {counts.get(id)}</text>
            </g>;
          })}
        </svg>
        <small>{zh ? "正面示意 · 高亮表示关联器官，不代表病灶的精确位置、大小或严重程度。" :
          "Front view. Highlights indicate organs only, not exact lesion location, size or severity."}</small>
      </div>
      <div className="mvk-findings" aria-live="polite" key={active}>
        {records.map((record, i) => {
          const id = record.organ ?? "unknown";
          if (active !== "all" && active !== id) return null;
          return <div key={i} className="mvk-finding">
            <div className="mvk-split">
              <strong>{record.name}</strong>
              {id === "unknown" ? <small>{unknown}</small> :
                <button type="button" aria-pressed={active === id} onClick={() => toggle(id)}>
                  {active === id ? (zh ? "显示全部" : "Show all") : (zh ? "定位器官" : "Locate")}
                </button>}
            </div>
            <div className="mvk-finding-title">{record.finding}</div>
            {record.details.map((field, j) => <div key={j} className="mvk-field">
              <span>{field.title}</span><span>{field.value}</span>
            </div>)}
          </div>;
        })}
      </div>
    </div>
  </div>;
}
