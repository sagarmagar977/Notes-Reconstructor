export type RunSummary = {
  run_id: string;
  state: "queued" | "running" | "complete" | "failed";
  stage: string;
  title: string;
  subject?: string;
  frame_count: number;
  segment_count: number;
  error?: string | null;
};

export type RunDetail = RunSummary & {
  metadata?: Record<string, unknown>;
  artifacts: Record<string, any>;
};

export type EditableSection = {
  section_id: string;
  heading: string;
  body: string;
  source_frame_ids: string[];
  source_segment_ids: string[];
};

export type Reconstruction = {
  title: string;
  note_style: string;
  sections: EditableSection[];
  markdown: string;
  verification_issues: Array<Record<string, unknown>>;
};

const base = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${base}${path}`, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail ?? `API request failed (${response.status})`);
  return body as T;
}

export const api = {
  base,
  listRuns: () => request<RunSummary[]>("/api/v1/runs"),
  getRun: (id: string) => request<RunDetail>(`/api/v1/runs/${encodeURIComponent(id)}`),
  createRun: (data: FormData) => request<RunSummary>("/api/v1/runs", { method: "POST", body: data }),
  resumeRun: (id: string) => request<RunSummary>(`/api/v1/runs/${encodeURIComponent(id)}/resume`, { method: "POST" }),
  saveNotes: (id: string, sections: EditableSection[]) => request<Reconstruction>(`/api/v1/runs/${encodeURIComponent(id)}/notes`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sections }),
  }),
  setReviewResolved: (id: string, issueId: string, resolved: boolean) => request<Reconstruction>(
    `/api/v1/runs/${encodeURIComponent(id)}/review/${encodeURIComponent(issueId)}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resolved }) },
  ),
  exportUrl: (id: string, kind: "markdown" | "json") => `${base}/api/v1/runs/${encodeURIComponent(id)}/export/${kind}`,
  frameUrl: (id: string, filename: string) => `${base}/api/v1/runs/${encodeURIComponent(id)}/frames/${encodeURIComponent(filename)}`,
};
