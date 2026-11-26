import { client } from './api';
import type { AgentEvent, ChatMessage } from './projects';

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

export interface StepRequest {
  project_id: number;
  prompt: string;
  conversation: Turn[];
  history: Turn[];
  step: number;
}

export interface StepResult {
  thought: string;
  tool: string;
  label: string;
  detail?: string | null;
  status: 'done' | 'error';
  observation: string;
  record: string;
  observation_record: string;
  done: boolean;
  final_message?: string | null;
  files_changed: boolean;
  file_path?: string | null;
}

/** Asks the backend agent to decide and really execute one tool step. */
export async function agentStep(data: StepRequest): Promise<StepResult> {
  const res = await client.apiCall.invoke({
    url: '/api/v1/agent/step',
    method: 'POST',
    data,
    options: { timeout: 600_000 },
  });
  return res.data as StepResult;
}

/** Previous user requests and final agent replies, used as conversation memory. */
export function conversationOf(messages: ChatMessage[]): Turn[] {
  return messages
    .filter((m) => !m.error && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content }))
    .slice(-8);
}

export function toEvent(result: StepResult): AgentEvent {
  return {
    thought: result.thought,
    tool: result.tool,
    label: result.label,
    detail: result.detail ?? undefined,
    status: result.status,
    observation: result.observation,
  };
}

export const THINKING_EVENT: AgentEvent = { thought: '', tool: 'thinking', label: '思考下一步', status: 'running' };
