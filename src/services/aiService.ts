export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

export async function fetchAiStatus(): Promise<{ aiConfigured: boolean }> {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) return { aiConfigured: false };
    const data = (await res.json()) as { aiConfigured?: boolean };
    return { aiConfigured: Boolean(data.aiConfigured) };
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
    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        code: json?.code || 'REQUEST_FAILED',
        error: json?.error || `Translation failed with HTTP ${res.status}.`,
      };
    }
    return { ok: true, data: json as TranslateResponse };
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
    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        code: json?.code || 'REQUEST_FAILED',
        error: json?.error || `Spinning request failed with HTTP ${res.status}.`,
      };
    }
    return { ok: true, data: json as SpinResponse };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'Unable to reach spinning endpoint.',
    };
  }
}
