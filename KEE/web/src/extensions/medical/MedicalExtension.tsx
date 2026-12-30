import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, request } from "../../api";
import "./medical.css";

type Config = { enabled:boolean; installed:boolean; admin:boolean; edit:boolean; actor:string };
type Props = { kbId:string; base:string; config:Config };
type RecordBody = {
  document:string; kind:string; title:string; content:string; locator:string; publisher:string;
  version:string; department:string; population:string; disease:string; starts:string; ends:string|null;
  authority:string; scheme:string; grade:string; strength:string; system:string; code:string; aliases:string[];
};
type Unit = {
  body:RecordBody; filename:string; id:string; state:string; author?:string; reviewer?:string;
  live?:boolean; history?:{ actor:string; action:string; note?:string; at:string }[];
};
const labels:Record<string,string> = {
  pending:"待初审", reviewed:"待终审", published:"已发布", rejected:"已退回", withdrawn:"已撤回",
  submit:"提交", review:"初审通过", publish:"终审发布", reject:"退回", withdraw:"撤回",
};
const levels=["国家指南","国际指南","专家共识","医学文献","院内规范"];
const url=(base:string, data:object) => base+"?"+new URLSearchParams(Object.entries(data)).toString();
const post=(path:string, data:unknown) => request(path,{method:"POST",body:JSON.stringify(data)});
function ErrorLine({error}:{error:Error|null}) {
  return error ? <p role="alert">{error.message}</p> : null;
}

export function MedicalExtension({kbId}:{kbId:string}) {
  const base="/api/v1/kbs/"+kbId+"/medical";
  const client=useQueryClient();
  const cfg=useQuery({queryKey:["medical",kbId,"config"],queryFn:()=>request<Config>(base),retry:false});
  const toggle=useMutation({
    mutationFn:(enabled:boolean)=>post(base,{enabled}),
    onSuccess:()=>client.invalidateQueries({queryKey:["medical",kbId]}),
  });
  const config=cfg.data;
  if(cfg.isError) return <ErrorLine error={cfg.error}/>;
  if(!config || (!config.enabled && !config.admin)) return null;
  return <details className="kee-med rounded-panel border border-line text-body">
    <summary>医学知识 · V1 <small>{config.enabled?"分级检索与审核":"可选扩展"}</small></summary>
    <div className="km-inner">
      {config.enabled ? <Workspace kbId={kbId} base={base} config={config}/> :
        <p>启用本库的医学条目、术语与审核。已有本体保持不变。需要完整 V1 本体时，请在新建知识库时选择临床医学知识 V1。</p>}
      {config.admin && <div className="km-row">
        <button type="button" disabled={toggle.isPending} onClick={()=>{
          if(!config.enabled || window.confirm("停用将隐藏本库的医疗条目，保留历史记录和本体。确定停用？")) toggle.mutate(!config.enabled);
        }}>{config.enabled?"停用本库医疗扩展":"启用本库医疗扩展"}</button>
        <ErrorLine error={toggle.error}/>
      </div>}
    </div>
  </details>
}

function Workspace(props:Props) {
  const [tab,setTab]=useState("分级检索");
  const tabs=props.config.edit?["分级检索","术语标准化","提交知识","审核记录"]:["分级检索","术语标准化"];
  return <>
    <div className="km-row">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <small>医学检索仅显示已发布且有效的条目。普通文库、搜索与问答仍可使用原始文档。仅供研究和知识治理。</small>
    {tab==="提交知识"?<Submit {...props} done={()=>setTab("审核记录")}/>:
      tab==="术语标准化"?<Normalize {...props}/>:<Results {...props} key={tab} queue={tab==="审核记录"}/>}
  </>;
}

function GradeFields({filter=false}:{filter?:boolean}) {
  return <>
    <label>来源级别<select name="authority" required={!filter}><option value="">{filter?"全部":"请选择"}</option>
      {levels.map(l=><option key={l}>{l}</option>)}</select></label>
    {Object.entries({scheme:"分级体系",grade:"循证等级",department:"适用科室",population:"适用人群",disease:"病种"}).map(([k,v])=>
      <label key={k}>{v}<input name={k} required={!filter} placeholder={filter?"全部":k==="scheme"||k==="grade"?"按原文填写或填未分级":"可填不限"}/></label>)}
  </>;
}

function Submit({base,kbId,done}:Props & {done:()=>void}) {
  const [kind,setKind]=useState("knowledge");
  const [q,setQ]=useState("");
  const client=useQueryClient();
  const docs=useQuery({queryKey:["medical",kbId,"sources",q],queryFn:()=>api.documents(kbId,{q,limit:50,offset:0})});
  const save=useMutation({mutationFn:(body:object)=>post(base+"/units",body),onSuccess:async()=>{
    await client.invalidateQueries({queryKey:["medical",kbId]}); done();
  }});
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.currentTarget));
    save.mutate({...data,ends:data.ends||null,system:data.system||"",code:data.code||"",
      aliases:String(data.aliases||"").split(/[,，、\n]/).map(a=>a.trim()).filter(Boolean)});
  }
  return <form onSubmit={submit}>
    <div className="km-grid">
      <label>类型<select name="kind" value={kind} onChange={e=>setKind(e.target.value)}>
        <option value="knowledge">医学知识</option><option value="term">标准术语</option></select></label>
      <label>按文件名查找<input value={q} onChange={e=>setQ(e.target.value)} placeholder="最多显示前 50 份中的就绪文档"/></label>
      <label>依据文档<select name="document" required><option value="">选择本库就绪文档</option>
        {docs.data?.docs.filter(d=>d.status==="ready").map(d=><option key={d.id} value={d.id}>{d.filename}</option>)}</select></label>
      <label>{kind==="term"?"标准名称":"条目标题"}<input name="title" required/></label>
      {kind==="term" && <>
        <label>编码体系<input name="system" required placeholder="如院内字典"/></label>
        <label>标准编码<input name="code" required/></label>
      </>}
      <label>同义词<input name="aliases" placeholder="逗号分隔，仅填等价称谓"/></label>
      <label>原文位置<input name="locator" required placeholder="页码、章节或段落"/></label>
      <label>发布机构<input name="publisher" required/></label>
      <label>来源版本<input name="version" required/></label>
      <label>生效日期<input type="date" name="starts" required/></label>
      <label>有效期至（含）<input type="date" name="ends"/></label>
      <GradeFields/>
      <label>推荐强度<input name="strength" placeholder="可选，保留原分级"/></label>
    </div>
    <label>原文摘录与适用条件<textarea name="content" rows={4} required/></label>
    <ErrorLine error={docs.error}/><ErrorLine error={save.error}/>
    <button className="km-primary" disabled={save.isPending}>校验并提交初审</button>
  </form>;
}

function Results({base,kbId,queue,config,initial=""}:Props & {queue:boolean;initial?:string}) {
  const [filters,setFilters]=useState<Record<string,string>>({q:initial});
  const [offset,page]=useState(0);
  const client=useQueryClient();
  const items=useQuery({queryKey:["medical",kbId,"units",config.actor,queue,filters,offset],
    queryFn:()=>request<{items:Unit[];more:boolean}>(url(base+"/units",{...filters,queue,offset})),
    refetchOnMount:"always",gcTime:0});
  const action=useMutation({mutationFn:(body:object)=>post(base+"/decision",body),
    onSuccess:()=>client.invalidateQueries({queryKey:["medical",kbId]})});
  return <>
    <form onSubmit={e=>{
      e.preventDefault(); page(0);
      setFilters(Object.fromEntries(Array.from(new FormData(e.currentTarget), ([k,v])=>[k,String(v)] as const)));
    }}>
      <div className="km-grid">
        <label>关键词<input name="q" defaultValue={initial} placeholder="名称、别名、编码或原文"/></label>
        <label>类型<select name="kind"><option value="">全部</option><option value="knowledge">医学知识</option><option value="term">标准术语</option></select></label>
        <GradeFields filter/>
      </div>
      <div className="km-row"><button className="km-primary">筛选</button>
        <button type="reset" onClick={()=>{setFilters({q:initial});page(0)}}>重置</button>
        <button type="button" onClick={()=>void items.refetch()}>刷新</button></div>
    </form>
    <ErrorLine error={items.error}/><ErrorLine error={action.error}/>
    {items.isFetching && <small>正在查询…</small>}
    {items.data?.items.length===0 && <p>暂无符合条件的条目</p>}
    {items.data?.items.map(u=>{
      const b=u.body;
      const permitted=u.author!==config.actor;
      const actions=u.state==="pending" && permitted?["review","reject"]:
        u.state==="reviewed" && permitted && config.admin && u.reviewer!==config.actor?["publish","reject"]:
        u.state==="published" && config.admin?["withdraw"]:[];
      return <article key={u.id} className="border-line">
        <div className="km-row"><strong>{b.title}</strong><small>{labels[u.state]} {u.state==="published"&&u.live===false?"· 当前无效":""}</small>
          <small>{b.authority} · {b.scheme} / {b.grade} {b.strength}</small></div>
        <p>{b.content}</p>
        {b.kind==="term" && <p>{b.system} · {b.code}</p>}
        {b.aliases.length>0 && <small>同义词 · {b.aliases.join("、")}</small>}
        <small>{b.department} · {b.population} · {b.disease} ｜ {b.starts} 至 {b.ends||"长期"}</small>
        <small><Link className="u-link" to="/kb/$kbId/doc/$docId" params={{kbId,docId:b.document}}>{u.filename}</Link> · {b.locator} · {b.publisher} · {b.version}</small>
        {queue && <>
          <details><summary>审核轨迹</summary>{u.history?.map((h,i)=>
            <small key={i}>{labels[h.action]} · {new Date(h.at).toLocaleString()} · {h.actor} {h.note}</small>)}</details>
          <div className="km-row">{actions.map(a=><button key={a} disabled={action.isPending} onClick={()=>{
            const note=window.prompt(labels[a]+" · 填写审核意见"); if(note?.trim()) action.mutate({id:u.id,action:a,note});
          }}>{labels[a]}</button>)}</div>
        </>}
      </article>;
    })}
    <div className="km-row"><button disabled={!offset} onClick={()=>page(offset-20)}>上一页</button>
      <span>{offset/20+1}</span><button disabled={!items.data?.more} onClick={()=>page(offset+20)}>下一页</button></div>
  </>;
}

type Match={id:string;name:string;system:string;code:string;version:string;source:string;department:string;population:string;disease:string};
function Normalize({base}:Props) {
  const result=useMutation({mutationFn:(f:object)=>request<{status:string;items:Match[];truncated:boolean}>(url(base+"/normalize",f))});
  return <form onSubmit={e=>{e.preventDefault();result.mutate(Object.fromEntries(new FormData(e.currentTarget)) );}}>
    <div className="km-grid">
      <label>原始术语或编码<input name="q" required/></label>
      <label>编码体系<input name="system" placeholder="可选"/></label>
    </div>
    <button className="km-primary" disabled={result.isPending}>查找已发布映射</button>
    <ErrorLine error={result.error}/>
    {result.data && <p>{result.data.status==="matched"?"精确匹配":result.data.status==="ambiguous"?"存在多条候选，请人工核对":result.data.status==="candidate"?"仅供复核的近似名称，未自动归一":"无匹配，请提交术语审核"}
      {result.data.truncated?" · 仅展示前 21 条":""}</p>}
    {result.data?.items.map(m=><article key={m.id} className="border-line"><strong>{m.name} · {m.system} / {m.code}</strong>
      <small>{m.department} · {m.population} · {m.disease} · {m.source} · {m.version}</small></article>)}
  </form>;
}

export function MedicalSearch({kbId,initial}:{kbId:string;initial:string}) {
  const base="/api/v1/kbs/"+kbId+"/medical";
  const [open,setOpen]=useState(false);
  const cfg=useQuery({queryKey:["medical",kbId,"config"],queryFn:()=>request<Config>(base),retry:false});
  if(!cfg.data?.enabled) return null;
  return <details className="kee-med rounded-panel border border-line mb-4 text-body" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>医学分级检索 <small>仅限已发布且有效的条目 · 下方普通搜索不受影响</small></summary>
    {open && <Results key={initial} kbId={kbId} initial={initial} base={base} config={cfg.data} queue={false}/>}
  </details>;
}
