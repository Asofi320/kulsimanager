export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

async function parseJsonSafe<T>(res: Response): Promise<{ ok: true; data: T } | { ok: false }> {
  try {
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!text) return { ok: false };
    if (!contentType.includes('application/json') && text.trimStart().startsWith('<')) {
      return { ok: false };
    }
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false };
  }
}

export async function fetchAiStatus(): Promise<{ aiConfigured: boolean }> {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) return { aiConfigured: false };
    const parsed = await parseJsonSafe<{ aiConfigured?: boolean }>(res);
    if (!parsed.ok) return { aiConfigured: false };
    return { aiConfigured: Boolean(parsed.data.aiConfigured) };
  } catch {
    return { aiConfigured: false };
  }
}

export interface TranslatePayload {
  title: string;
  html: string;
  targetLanguage: string;
  translateAnchors: boolean;
  translateTitle: boolean;
  selectedText?: string;
}

export interface TranslateResponse {
  title: string;
  html: string;
  targetLanguage: string;
  isSelection: boolean;
}

export async function requestTranslation(payload: TranslatePayload): Promise<ApiResult<TranslateResponse>> {
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = await parseJsonSafe<TranslateResponse & { error?: string; code?: string }>(res);
    if (!res.ok || !parsed.ok) {
      if (res.status === 404 || res.status === 405 || !parsed.ok) {
        return {
          ok: false,
          code: 'STATIC_HOST',
          error:
            'Translation requires a backend server with GEMINI_API_KEY configured. Static hosts like GitHub Pages support the editor, local spintax, shortcode links, bulk URLs, and live preview.',
        };
      }
      return {
        ok: false,
        code: parsed.data?.code || 'REQUEST_FAILED',
        error: parsed.data?.error || `Translation failed with HTTP ${res.status}.`,
      };
    }
    return { ok: true, data: parsed.data };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'Unable to reach translation endpoint.',
    };
  }
}

export interface SpinPayload {
  title: string;
  html: string;
  mode: 'spin' | 'variations';
  scope: 'title' | 'body' | 'both';
  variationCount?: number;
}

export interface SpinResponse {
  title: string;
  html: string;
  variations: Array<{ title: string; html: string }>;
}

export async function requestAiSpin(payload: SpinPayload): Promise<ApiResult<SpinResponse>> {
  try {
    const res = await fetch('/api/spin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = await parseJsonSafe<SpinResponse & { error?: string; code?: string }>(res);
    if (!res.ok || !parsed.ok) {
      if (res.status === 404 || res.status === 405 || !parsed.ok) {
        return {
          ok: false,
          code: 'STATIC_HOST',
          error:
            'AI spinning requires a backend server with GEMINI_API_KEY configured. Local {a|b|c} spintax works directly in the browser on GitHub Pages.',
        };
      }
      return {
        ok: false,
        code: parsed.data?.code || 'REQUEST_FAILED',
        error: parsed.data?.error || `Spinning request failed with HTTP ${res.status}.`,
      };
    }
    return { ok: true, data: parsed.data };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'Unable to reach spinning endpoint.',
    };
  }
}
