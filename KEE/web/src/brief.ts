export interface Brief {
  summary: string;
  questions: string[];
}

interface Access {
  editor: boolean;
  configured: boolean;
  supported: boolean;
}

export interface DocumentBrief extends Access {
  document: { state: "missing" | "queued" | "ready" | "failed" | "unavailable"; brief: Brief | null };
}

export interface HomeData extends Access {
  stats: { total: number; ready: number; failed: number; tokens: number; chunks: number; unmeasured: number };
  pending: number;
  missing: number;
  failed: number;
  recent: { id: string; name: string; status: string; created: string }[];
  rolling?: boolean;
  digest?: Brief | null;
  sources: { id: string; name: string; brief: Brief }[];
}

// Round-robin across sources so a single file never fills the entire list.
export function suggestions(sources: HomeData["sources"], digest?: Brief | null) {
  const unique = new Set(digest?.questions ?? []);
  for (let i = 0; i < 4; i++) {
    for (const source of sources) {
      const text = source.brief.questions[i]?.trim();
      if (text) unique.add(text);
    }
  }
  return [...unique].slice(0, 12);
}

// One-time handoff. Neither URLs nor localStorage should contain model output.
let pending: { kb: string; text: string } | undefined;
export function prepareQuestion(kb: string, text: string) {
  pending = { kb, text };
}
export function takeQuestion(kb: string) {
  const text = pending?.kb === kb ? pending.text : undefined;
  pending = undefined;
  return text;
}
export function clearQuestion() {
  pending = undefined;
}
