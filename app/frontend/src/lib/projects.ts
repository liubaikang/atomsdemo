import { client } from './api';

export type AgentActionType = 'code' | 'rename' | 'publish' | 'notice';

export interface AgentAction {
  type: AgentActionType;
  label: string;
}

export type StepStatus = 'running' | 'done' | 'error';

/** One real tool execution performed by the backend agent. */
export interface AgentEvent {
  thought: string;
  tool: string;
  label: string;
  status: StepStatus;
  detail?: string;
  observation?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: AgentAction[];
  events?: AgentEvent[];
  durationMs?: number;
  error?: boolean;
  errorCode?: string;
  topupUrl?: string;
  helpUrl?: string;
}

export interface ProjectFile {
  id: number;
  project_id: number;
  path: string;
  content?: string | null;
}

export interface Project {
  id: number;
  name: string;
  description?: string | null;
  html_code?: string | null;
  messages_json?: string | null;
  is_published?: boolean | null;
  slug?: string | null;
  published_html?: string | null;
  published_at?: string | null;
  author_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface GalleryItem {
  id: number;
  name: string;
  description?: string | null;
  slug: string;
  author_name?: string | null;
  published_at?: string | null;
  published_html?: string | null;
}

export interface PublishResult {
  id: number;
  slug: string | null;
  is_published: boolean;
  published_at: string | null;
  author_name: string | null;
}

export interface PublicApp {
  name: string;
  description?: string | null;
  author_name?: string | null;
  published_at?: string | null;
  published_html: string;
}

type ProjectInput = Partial<Omit<Project, 'id' | 'created_at' | 'updated_at'>>;

export interface ApiErrorInfo {
  code?: string;
  message: string;
  topup_url?: string;
  help_url?: string;
}

export const INSUFFICIENT_BALANCE = 'insufficient_ai_balance';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const detailOf = (e: any): unknown => e?.data?.detail ?? e?.response?.data?.detail;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const errorInfo = (e: any, fallback = '请求失败，请稍后重试'): ApiErrorInfo => {
  const detail = detailOf(e);
  if (detail && typeof detail === 'object') {
    const d = detail as Partial<ApiErrorInfo>;
    return { ...d, message: typeof d.message === 'string' && d.message ? d.message : fallback };
  }
  if (typeof detail === 'string' && detail) return { message: detail };
  return { message: e?.message || fallback };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const errorText = (e: any, fallback = '请求失败，请稍后重试'): string => errorInfo(e, fallback).message;

export const parseMessages = (json?: string | null): ChatMessage[] => {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as ChatMessage[]) : [];
  } catch {
    return [];
  }
};

export const projectNameFromPrompt = (prompt: string): string => {
  const clean = prompt.replace(/\s+/g, ' ').trim();
  return clean.length > 18 ? `${clean.slice(0, 18)}…` : clean || '未命名应用';
};

export const publicUrl = (slug: string) => `${window.location.origin}/p/${slug}`;

export const projectsApi = {
  async list(): Promise<Project[]> {
    const res = await client.entities.projects.query({ query: {}, sort: '-updated_at', limit: 100 });
    return (res.data?.items ?? []) as Project[];
  },
  async get(id: number): Promise<Project> {
    const res = await client.entities.projects.get({ id: String(id) });
    return res.data as Project;
  },
  async create(prompt: string): Promise<Project> {
    const res = await client.entities.projects.create({
      data: {
        name: projectNameFromPrompt(prompt),
        description: prompt.trim(),
        html_code: '',
        messages_json: '[]',
        is_published: false,
      },
    });
    return res.data as Project;
  },
  async update(id: number, data: ProjectInput): Promise<Project> {
    const res = await client.entities.projects.update({ id: String(id), data });
    return res.data as Project;
  },
  async remove(id: number): Promise<void> {
    const files = await filesApi.list(id).catch(() => [] as ProjectFile[]);
    await Promise.all(files.map((f) => client.entities.project_files.delete({ id: String(f.id) })));
    await client.entities.projects.delete({ id: String(id) });
  },
};

export const filesApi = {
  async list(projectId: number): Promise<ProjectFile[]> {
    const res = await client.entities.project_files.query({ query: { project_id: projectId }, sort: 'path', limit: 200 });
    return (res.data?.items ?? []) as ProjectFile[];
  },
};

export interface PublishConfig {
  name?: string;
  description?: string;
  slug?: string;
  author_name?: string;
}

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$/;

export const publishApi = {
  async publish(id: number, config: PublishConfig = {}): Promise<PublishResult> {
    const res = await client.apiCall.invoke({ url: `/api/v1/publish/${id}`, method: 'POST', data: config });
    return res.data as PublishResult;
  },
  async unpublish(id: number): Promise<PublishResult> {
    const res = await client.apiCall.invoke({ url: `/api/v1/publish/${id}/unpublish`, method: 'POST', data: {} });
    return res.data as PublishResult;
  },
  async gallery(): Promise<GalleryItem[]> {
    const res = await client.apiCall.invoke({ url: '/api/v1/publish/gallery', method: 'GET' });
    return (res.data?.items ?? []) as GalleryItem[];
  },
  async getPublic(slug: string): Promise<PublicApp> {
    const res = await client.apiCall.invoke({ url: `/api/v1/publish/public/${slug}`, method: 'GET' });
    return res.data as PublicApp;
  },
};
