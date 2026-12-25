import { getPublicSettings } from './db';

export type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export function getLlmConfig() {
  const key = process.env.OPENCODE_API_KEY?.trim() ?? '';
  const baseUrl =
    process.env.LLM_BASE_URL?.trim() || 'https://opencode.ai/inference/go/openai/v1';
  return { key, baseUrl, model: getPublicSettings().model };
}

export function isKeyConfigured(): boolean {
  return Boolean(process.env.OPENCODE_API_KEY?.trim());
}

type CompleteOptions = {
  json?: boolean;
  sessionId?: string;
  temperature?: number;
  maxTokens?: number;
  model?: string;
};

export async function complete(
  messages: LlmMessage[],
  opts: CompleteOptions = {},
): Promise<string> {
  const { key, baseUrl, model } = getLlmConfig();
  if (!key) {
    throw new HttpError(
      503,
      '还没有配置 OpenCode API Key。请到「设置」里填入 OPENCODE_API_KEY（可在 OpenCode Console → API keys 获取）。',
    );
  }
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const chosenModel = opts.model || model;
  const sessionId = `lingo-loop-${opts.sessionId || 'shared'}`;

  const run = async (useJson: boolean): Promise<string> => {
    const body: Record<string, unknown> = {
      model: chosenModel,
      messages,
      temperature: opts.temperature ?? 0.7,
    };
    if (useJson) body.response_format = { type: 'json_object' };
    if (opts.maxTokens) body.max_tokens = opts.maxTokens;

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'x-opencode-session': sessionId,
          'User-Agent': 'lingo-loop/0.1',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new HttpError(502, `无法连接模型服务：${msg}`);
    }

    const raw = await res.text();
    if (!res.ok) {
      let detail = raw;
      try {
        const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
        detail = parsed.error?.message || parsed.message || raw;
      } catch {
        // keep raw text
      }
      if (res.status === 401) {
        throw new HttpError(401, 'API Key 无效或已过期，请在「设置」里更新 OPENCODE_API_KEY。');
      }
      if (res.status === 429) {
        throw new HttpError(429, '请求太频繁，或 Go 额度已达到当前时段上限，请稍后再试。');
      }
      throw new HttpError(res.status, `模型服务出错 (${res.status})：${String(detail).slice(0, 400)}`);
    }

    let data: {
      choices?: { message?: { content?: string | { text?: string }[] } }[];
    };
    try {
      data = JSON.parse(raw);
    } catch {
      throw new HttpError(502, '模型服务返回了无法解析的内容。');
    }
    const content = data.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content.trim()) return content;
    if (Array.isArray(content)) {
      const text = content
        .map((p) => (typeof p === 'string' ? p : p?.text ?? ''))
        .join('')
        .trim();
      if (text) return text;
    }
    throw new HttpError(502, '模型没有返回内容，请重试。');
  };

  if (opts.json) {
    try {
      return await run(true);
    } catch (err) {
      if (err instanceof HttpError && err.status === 400) {
        // Some models/providers do not support response_format; retry without it.
        return await run(false);
      }
      throw err;
    }
  }
  return run(false);
}

export function extractJson<T>(text: string, apiCall?: unknown): T {
  let s = text.trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(s) as T;
  } catch {
    // fall through
  }
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(s.slice(start, end + 1)) as T;
    } catch {
      // fall through
    }
  }
  void apiCall;
  throw new HttpError(502, '模型返回的内容不是合法 JSON，请再试一次。');
}

export async function completeJson<T>(
  messages: LlmMessage[],
  opts: CompleteOptions = {},
): Promise<T> {
  const text = await complete(messages, { ...opts, json: true });
  return extractJson<T>(text);
}

export type GoUsage = {
  usage?: {
    rolling?: { status?: string; percent?: number; resetsAt?: string };
    weekly?: { status?: string; percent?: number; resetsAt?: string };
    monthly?: { status?: string; percent?: number; resetsAt?: string };
  };
};

export async function fetchGoUsage(): Promise<{
  ok: boolean;
  usage?: GoUsage['usage'];
  error?: string;
}> {
  const { key, baseUrl } = getLlmConfig();
  if (!key) return { ok: false, error: '未配置 API Key' };
  const usageUrl =
    process.env.OPENCODE_USAGE_URL?.trim() ||
    baseUrl.replace(/\/openai\/v1\/?$/, '/v1/usage');
  try {
    const res = await fetch(usageUrl, {
      headers: { Authorization: `Bearer ${key}`, 'User-Agent': 'lingo-loop/0.1' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, error: `查询失败 (${res.status})` };
    const data = (await res.json()) as GoUsage;
    return { ok: true, usage: data.usage };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
