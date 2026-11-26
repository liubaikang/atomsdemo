import { client } from './api';
import type { ChatMessage } from './projects';

export const AGENT_MODEL = 'gpt-5.5';

export const SYSTEM_PROMPT = `你是 Atoms 平台里的 AI 应用工程师，帮助不会写代码的用户把想法做成可以直接运行的网页应用。

回复规则：
1. 先用简体中文简短说明你做了什么或接下来的建议（2-4 句，不要写代码说明书）。
2. 当用户需要创建或修改应用时，输出一个完整的单文件 HTML（包含 <!DOCTYPE html>、内联 CSS 和 JavaScript），放在唯一一个 \`\`\`html 代码块中。必须是完整文件而不是片段；界面文案使用中文；可以引用公共 CDN（如 Tailwind CDN、Chart.js），数据用 localStorage 保存；页面要美观、响应式、功能真实可用。
3. 你可以执行以下 Atoms 平台操作，每个操作单独写一行：
   - [[ATOMS:rename|新的项目名称]]：首次生成应用时，或用户要求改名时，给项目起一个简短的中文名称（不超过 12 个字）。
   - [[ATOMS:publish]]：仅当用户明确要求“发布/上线/分享链接”时使用，平台会把当前代码发布成公开链接。
4. 如果用户只是提问或闲聊，不需要输出代码。
5. 修改应用时，基于用户提供的“当前项目的完整代码”进行修改，并输出修改后的完整文件。`;

const ACTION_RE = /\[\[ATOMS:(rename|publish)(?:\|([^\]]*))?\]\]/g;

export interface ParsedReply {
  text: string;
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

  const text = raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(ACTION_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { text, html: html || null, rename, publish };
}

export function streamingView(raw: string) {
  const fence = raw.indexOf('```');
  const head = fence >= 0 ? raw.slice(0, fence) : raw;
  return {
    text: head.replace(ACTION_RE, '').trim(),
    writingCode: fence >= 0,
    lines: fence >= 0 ? raw.slice(fence).split('\n').length : 0,
  };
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
