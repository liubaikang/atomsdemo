import { client } from './api';
import type { ChatMessage, ProcessStep } from './projects';

export const AGENT_MODEL = 'gpt-5.5';

export const SYSTEM_PROMPT = `你是 Atoms 平台里的 AI 应用工程师，帮助不会写代码的用户把想法做成可以直接运行的网页应用。

回复格式（严格按顺序）：
1. 第一行：用一句简体中文说明你理解的需求。
2. 当需要创建或修改应用时，接着输出一行“实现计划：”，再用 3-5 个以“- ”开头的条目列出具体实现步骤（每条不超过 25 个字）。
3. 然后输出一个完整的单文件 HTML（包含 <!DOCTYPE html>、内联 CSS 和 JavaScript），放在唯一一个 \`\`\`html 代码块中。必须是完整文件而不是片段；界面文案使用中文；可以引用公共 CDN（如 Tailwind CDN、Chart.js），数据用 localStorage 保存；页面要美观、响应式、功能真实可用。
4. 代码块之后，用 1-2 句话总结完成的内容和可以继续优化的方向。
5. 你可以执行以下 Atoms 平台操作，每个操作单独写一行，放在最后：
   - [[ATOMS:rename|新的项目名称]]：首次生成应用时，或用户要求改名时，给项目起一个简短的中文名称（不超过 12 个字）。
   - [[ATOMS:publish]]：仅当用户明确要求“发布/上线/分享链接”时使用，平台会把当前代码发布成公开链接。
6. 如果用户只是提问或闲聊，直接回答，不需要计划和代码。
7. 修改应用时，基于用户提供的“当前项目的完整代码”进行修改，并输出修改后的完整文件。`;

const ACTION_RE = /\[\[ATOMS:(rename|publish)(?:\|([^\]]*))?\]\]/g;
const PLAN_ITEM_RE = /^\s*(?:[-*•]|\d+[.、)])\s+(.+)$/;
const PLAN_HEAD_RE = /^\s*(?:#+\s*)?实现计划[:：]?\s*$/;

function splitPlan(text: string) {
  const plan: string[] = [];
  const rest: string[] = [];
  for (const line of text.split('\n')) {
    const item = line.match(PLAN_ITEM_RE);
    if (item) plan.push(item[1].replace(/\*\*/g, '').trim());
    else if (!PLAN_HEAD_RE.test(line)) rest.push(line);
  }
  return { plan, text: rest.join('\n').trim() };
}

export interface ParsedReply {
  text: string;
  plan: string[];
  html: string | null;
  rename: string | null;
  publish: boolean;
}

export function parseReply(raw: string): ParsedReply {
  let html: string | null = null;
  const htmlBlock = raw.match(/```html[^\n]*\n([\s\S]*?)```/i);
  if (htmlBlock) {
    html = htmlBlock[1].trim();
  } else {
    const anyBlock = raw.match(/```[^\n]*\n(\s*<!DOCTYPE html[\s\S]*?<\/html>)\s*```/i);
    if (anyBlock) html = anyBlock[1].trim();
  }

  let rename: string | null = null;
  let publish = false;
  for (const match of raw.matchAll(ACTION_RE)) {
    if (match[1] === 'rename' && match[2]?.trim()) rename = match[2].trim().slice(0, 40);
    if (match[1] === 'publish') publish = true;
  }

  const prose = raw.replace(/```[\s\S]*?```/g, '\n').replace(ACTION_RE, '');
  const { plan, text } = splitPlan(prose);
  return { text: text.replace(/\n{3,}/g, '\n\n').trim(), plan, html: html || null, rename, publish };
}

export interface StreamState {
  intro: string;
  plan: string[];
  writingCode: boolean;
  codeDone: boolean;
  code: string;
  lines: number;
}

/** Interprets a partial streaming reply so the UI can show each stage of the build. */
export function streamingView(raw: string): StreamState {
  const fence = raw.indexOf('```');
  const head = (fence >= 0 ? raw.slice(0, fence) : raw).replace(ACTION_RE, '');
  const { plan, text } = splitPlan(head);
  let code = '';
  let codeDone = false;
  if (fence >= 0) {
    const bodyStart = raw.indexOf('\n', fence);
    if (bodyStart >= 0) {
      const body = raw.slice(bodyStart + 1);
      const close = body.indexOf('```');
      codeDone = close >= 0;
      code = codeDone ? body.slice(0, close) : body;
    }
  }
  return {
    intro: text,
    plan,
    writingCode: fence >= 0,
    codeDone,
    code,
    lines: code ? code.split('\n').length : 0,
  };
}

/** Builds the visible step list for a reply that is still streaming. */
export function liveSteps(view: StreamState, isFirstBuild: boolean): ProcessStep[] {
  const hasText = Boolean(view.intro || view.plan.length || view.writingCode);
  const steps: ProcessStep[] = [];
  if (!isFirstBuild) steps.push({ label: '读取项目代码', status: 'done', detail: 'index.html' });
  steps.push({ label: '分析需求', status: hasText ? 'done' : 'running', detail: view.intro.split('\n')[0] || undefined });
  if (!hasText) return steps;
  steps.push({
    label: '制定实现计划',
    status: view.writingCode ? 'done' : 'running',
    items: view.plan,
  });
  if (view.writingCode) {
    steps.push({
      label: isFirstBuild ? '创建 index.html' : '修改 index.html',
      status: view.codeDone ? 'done' : 'running',
      detail: `${view.lines} 行代码`,
    });
  }
  return steps;
}

type AgentMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export function buildAgentMessages(history: ChatMessage[], code: string): AgentMessage[] {
  const recent = history.filter((m) => !m.error).slice(-12);
  const messages: AgentMessage[] = recent.map((m) => ({
    role: m.role,
    content:
      m.role === 'assistant' && m.actions?.some((a) => a.type === 'code')
        ? `${m.content}\n（已更新项目代码）`
        : m.content,
  }));
  const last = messages[messages.length - 1];
  if (code && last?.role === 'user') {
    last.content = `${last.content}\n\n---\n当前项目的完整代码如下，请在此基础上修改：\n\`\`\`html\n${code}\n\`\`\``;
  }
  return [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
}

export function runAgent(messages: AgentMessage[], onText: (acc: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    let acc = '';
    let settled = false;
    const finish = (value: string) => {
      if (settled) return;
      settled = true;
      if (value.trim()) resolve(value);
      else reject(new Error('模型没有返回内容，请重试'));
    };
    const fail = (e: unknown) => {
      if (settled) return;
      settled = true;
      reject(e);
    };

    client.ai
      .gentxt({
        messages,
        model: AGENT_MODEL,
        stream: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onChunk: (chunk: any) => {
          const piece = String(chunk?.content ?? '');
          acc = acc && piece.startsWith(acc) ? piece : acc + piece;
          onText(acc);
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onComplete: (result: any) => finish(String(result?.content || acc)),
        onError: fail,
      })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((res: any) => finish(String(res?.data?.content || res?.content || acc)))
      .catch(fail);
  });
}
