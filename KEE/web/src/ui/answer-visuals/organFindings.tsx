import type { ReactNode } from "react";
import { OrganMap, resolveOrgan, type LesionRecord } from "../medical-visualization-kit";
import type { Intent } from "./select";

const organ = /^(器官|所属器官|受累器官|关联器官|病灶器官|器官名称|organ|affected organ)$/i;
const finding = /^(病灶|病灶名称|病灶描述|病灶类型|病灶编号|影像所见|异常所见|病变|lesion|finding|lesion description)$/i;
const site = /^(部位|具体部位|解剖部位|病灶部位|位置|病灶位置|定位|site|location)$/i;

export function organTable(hint: Intent, headers: string[]) {
  return headers.some(h => organ.test(h)) &&
    (headers.some(h => finding.test(h)) || hint === "organ");
}

// Never infer an organ from a free-text report. Resolve only the dedicated
// organ field, preserving the source nodes in all displayed fields.
export function organFindings(head: string[], text: string[][], rows: ReactNode[][]) {
  const org = head.findIndex(h => organ.test(h));
  const lesion = head.findIndex(h => finding.test(h));
  if (org < 0 || lesion < 0 || head.filter(h => organ.test(h)).length !== 1) return;
  const zh = /[\u4e00-\u9fff]/.test(head.join(""));
  const records: LesionRecord[] = text.map((row, i) => {
    const location = row.filter((_, j) => site.test(head[j]) || j === lesion || /侧别|laterality/i.test(head[j])).join(" ");
    const negative = /未见|未发现|无明显|无病灶|已排除|阴性|^无$|^未提及$|^未描述$|^正常$|^[-—]$|^none$|^not stated$|\bno (?:focal |definite )?(?:lesion|finding|mass|nodule)|negative for/i.test(row[lesion]);
    return {
      organ: negative ? undefined : resolveOrgan(row[org], location),
      name: rows[i][org], finding: rows[i][lesion],
      details: head.flatMap((title, j) =>
        j === org || j === lesion ? [] : [{ title, value: rows[i][j] }]),
    };
  });
  if (!records.some(r => r.organ)) return;
  return {
    title: zh ? "人体器官定位图" : "Organ map",
    view: <OrganMap records={records} zh={zh} />, zh,
  };
}
