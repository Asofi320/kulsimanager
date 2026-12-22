import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown): { status: number; code: string; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      error: 'The configured API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      error: 'API rate limit or quota reached. Wait a moment or check your billing quota in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    code: 'AI_REQUEST_FAILED',
    error: `Request failed: ${message.slice(0, 220)}`,
  };
}

function parseJsonResponse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error('Model returned invalid JSON output.');
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/status', (_req: Request, res: Response) => {
    res.json({ aiConfigured: Boolean(getApiKey()) });
  });

  app.post('/api/translate', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error:
          'Translation service is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable article and title translation.',
      });
      return;
    }

    const {
      title = '',
      html = '',
      targetLanguage = '',
      translateAnchors = false,
      translateTitle = true,
      selectedText = '',
    } = req.body ?? {};

    if (typeof targetLanguage !== 'string' || !targetLanguage.trim() || targetLanguage.length > 60) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Please select a valid target language.' });
      return;
    }

    const safeTitle = typeof title === 'string' ? title : '';
    const safeHtml = typeof html === 'string' ? html : '';
    const safeSelected = typeof selectedText === 'string' ? selectedText : '';

    if (safeHtml.length > 250_000 || safeTitle.length > 2_000 || safeSelected.length > 50_000) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Article exceeds the single-request translation limit (250,000 characters). Try translating selected paragraphs.',
      });
      return;
    }

    if (!safeTitle.trim() && !safeHtml.trim() && !safeSelected.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Provide a title, article HTML, or selected text to translate.' });
      return;
    }

    try {
      const systemInstruction = [
        `You are a precision HTML translator. Translate human-readable prose into ${targetLanguage.trim()}.`,
        'STRICT PRESERVATION RULES:',
        '1. Preserve every HTML tag, nesting order, and attribute (href, src, rel, target, class, id, alt-url, width, height, data-*) verbatim.',
        '2. NEVER translate or modify URLs, domains, emails, query strings, HTML entities, or shortcode tokens like [primary], [generic], [branded], [partial], [plain_url], [text_url], [domain], [image], [video], [embed], [any_keyword], or any custom [bracketed] / {spintax} token.',
        translateAnchors
          ? '3. Translate anchor text inside <a>...</a> naturally while keeping href, rel, and target unchanged.'
          : '3. DO NOT translate the visible anchor text inside <a>...</a> elements—preserve every <a> element and its inner text verbatim.',
        '4. Preserve existing line breaks and structure. Do not add commentary, markdown fences, or explanations.',
        '5. Return valid JSON matching the requested schema.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        store: false,
        input: JSON.stringify({
          translateTitle: Boolean(translateTitle),
          title: safeTitle,
          html: safeSelected.trim() ? safeSelected : safeHtml,
          isSelection: Boolean(safeSelected.trim()),
        }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Translated title (or original if translateTitle was false).' },
              html: { type: 'string', description: 'Translated HTML or selected paragraph snippet with all tags, URLs, and shortcodes preserved.' },
            },
            required: ['title', 'html'],
          },
        },
      });

      const parsed = parseJsonResponse<{ title: string; html: string }>(interaction.output_text, {
        title: safeTitle,
        html: safeSelected.trim() ? safeSelected : safeHtml,
      });

      res.json({
        title: translateTitle ? parsed.title : safeTitle,
        html: parsed.html,
        targetLanguage: targetLanguage.trim(),
        isSelection: Boolean(safeSelected.trim()),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json(mapped);
    }
  });

  app.post('/api/spin', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error:
          'AI spinning service is not configured. Add GEMINI_API_KEY in Settings > Secrets, or use standard {option A|option B} spintax syntax directly in the editor.',
      });
      return;
    }

    const {
      title = '',
      html = '',
      mode = 'spin',
      scope = 'both',
      variationCount = 3,
    } = req.body ?? {};

    const safeTitle = typeof title === 'string' ? title : '';
    const safeHtml = typeof html === 'string' ? html : '';
    const count = Math.min(Math.max(Number(variationCount) || 3, 1), 10);

    if (safeHtml.length > 200_000 || safeTitle.length > 2_000) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Article exceeds the AI spinning size limit (200,000 characters).',
      });
      return;
    }

    if (!safeTitle.trim() && !safeHtml.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Provide a title or article HTML to spin.' });
      return;
    }

    try {
      const includeTitle = scope === 'title' || scope === 'both';
      const includeBody = scope === 'body' || scope === 'both';

      const systemInstruction = [
        'You are an SEO editorial rewriter.',
        mode === 'variations'
          ? `Generate exactly ${count} distinct, natural-sounding variations of the supplied content.`
          : 'Rewrite the supplied content once with fresh, natural phrasing while keeping the original meaning and tone.',
        'STRICT PRESERVATION RULES:',
        '1. Keep ALL HTML tags, nesting, attributes (href, src, rel, target, class, id, alt), and structure strictly unchanged.',
        '2. Keep ALL URLs, domain names, anchor texts inside <a>...</a> tags, and bracketed shortcodes ([primary], [generic], [branded], etc.) 100% verbatim.',
        includeTitle ? '3. Rewrite the title naturally.' : '3. Return the original title verbatim.',
        includeBody ? '4. Rewrite only the prose text outside HTML tags and <a> anchor text.' : '4. Return the original HTML body verbatim.',
        '5. Return valid JSON matching the schema without markdown fences or commentary.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        store: false,
        input: JSON.stringify({
          title: safeTitle,
          html: safeHtml,
          mode,
          count,
        }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              html: { type: 'string' },
              variations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    html: { type: 'string' },
                  },
                  required: ['title', 'html'],
                },
              },
            },
            required: ['title', 'html'],
          },
        },
      });

      const parsed = parseJsonResponse<{
        title: string;
        html: string;
        variations?: Array<{ title: string; html: string }>;
      }>(interaction.output_text, {
        title: safeTitle,
        html: safeHtml,
        variations: [],
      });

      res.json({
        title: includeTitle ? parsed.title : safeTitle,
        html: includeBody ? parsed.html : safeHtml,
        variations: Array.isArray(parsed.variations) ? parsed.variations : [],
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json(mapped);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Article Preview & Link Manager listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
