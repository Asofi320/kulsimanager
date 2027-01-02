import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  FileCode2,
  FileText,
  Heading1,
  Link2,
  Maximize2,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import type { PreviewViewport, SpintaxOrder } from '../types';
import {
  buildPreviewSourceHtml,
  buildPreviewSrcDoc,
  extractPlainText,
  sanitizeArticleHtml,
  toUrlSlug,
} from '../utils/htmlProcessor';

interface LivePreviewPanelProps {
  title: string;
  slug?: string;
  html: string;
  viewport: PreviewViewport;
  onViewportChange: (viewport: PreviewViewport) => void;
  refreshKey: number;
  onRefresh: () => void;
  allowEmbedIframes: boolean;
  replacedShortcodes: number;
  bulkAssignedCount?: number;
  bulkCurrentBatch?: number;
  bulkTotalBatches?: number;
  onPrevBulkBatch?: () => void;
  onNextBulkBatch?: () => void;
  spintaxOrder?: SpintaxOrder;
  sequenceIndex?: number;
  sequenceTotal?: number;
  onPrevSequence?: () => void;
  onNextSequence?: () => void;
  onCopySource?: (sourceCode: string) => void;
  onCopySlug?: (slug: string) => void;
  onCopyNotify?: (label: string) => void;
  activeLinks?: Array<{ id: string; anchor: string; url: string; rel?: string }>;
}

type CopyActionKey = 'formatted' | 'html' | 'text' | 'title' | 'slug' | 'used-keywords' | 'used-urls';

const VIEWPORT_WIDTHS: Record<PreviewViewport, string> = {
  desktop: 'w-full max-w-[920px]',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[375px] max-w-full',
  full: 'w-full',
};

async function copyPlainTextFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

async function copyRichHtml(htmlContent: string, plainText: string): Promise<boolean> {
  if (
    typeof ClipboardItem !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function'
  ) {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([htmlContent], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return true;
    } catch {
      // Fall through to selection-based rich copy
    }
  }

  try {
    const container = document.createElement('div');
    container.contentEditable = 'true';
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.opacity = '0';
    container.innerHTML = htmlContent;
    document.body.appendChild(container);

    const range = document.createRange();
    range.selectNodeContents(container);
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    const ok = document.execCommand('copy');
    selection?.removeAllRanges();
    document.body.removeChild(container);
    if (ok) return true;
  } catch {
    // Fall through to plain text copy
  }

  return copyPlainTextFallback(plainText);
}

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  title,
  slug,
  html,
  viewport,
  onViewportChange,
  refreshKey,
  onRefresh,
  allowEmbedIframes,
  replacedShortcodes,
  bulkAssignedCount = 0,
  bulkCurrentBatch = 0,
  bulkTotalBatches = 0,
  onPrevBulkBatch,
  onNextBulkBatch,
  spintaxOrder = 'sequence',
  sequenceIndex = 0,
  sequenceTotal = 1,
  onPrevSequence,
  onNextSequence,
  onCopySource,
  onCopySlug,
  onCopyNotify,
  activeLinks = [],
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'source'>('preview');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const sanitizedHtml = useMemo(
    () => sanitizeArticleHtml(html, allowEmbedIframes),
    [html, allowEmbedIframes]
  );

  const resolvedSlug = useMemo(
    () => (slug !== undefined ? toUrlSlug(slug) : toUrlSlug(title)),
    [slug, title]
  );

  const srcDoc = useMemo(
    () => buildPreviewSrcDoc(title, sanitizedHtml, resolvedSlug),
    [title, sanitizedHtml, resolvedSlug]
  );

  const previewSourceCode = useMemo(
    () => buildPreviewSourceHtml(title, sanitizedHtml),
    [title, sanitizedHtml]
  );

  const previewPlainText = useMemo(() => {
    const bodyText = extractPlainText(sanitizedHtml);
    const cleanTitle = title.trim();
    if (cleanTitle && bodyText) return `${cleanTitle}\n\n${bodyText}`;
    return cleanTitle || bodyText;
  }, [title, sanitizedHtml]);

  const markCopied = (key: string, label: string) => {
    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
    }, 1800);
    onCopyNotify?.(label);
  };

  const handleCopyAction = async (key: CopyActionKey) => {
    if (key === 'formatted') {
      if (!previewSourceCode.trim()) return;
      const ok = await copyRichHtml(previewSourceCode, previewPlainText);
      if (ok) markCopied('formatted', 'Formatted article');
      return;
    }

    if (key === 'html') {
      if (!previewSourceCode.trim()) return;
      if (onCopySource) {
        onCopySource(previewSourceCode);
        setCopiedKey('html');
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
        return;
      }
      const ok = await copyPlainTextFallback(previewSourceCode);
      if (ok) markCopied('html', 'Preview HTML');
      return;
    }

    if (key === 'text') {
      if (!previewPlainText.trim()) return;
      const ok = await copyPlainTextFallback(previewPlainText);
      if (ok) markCopied('text', 'Preview plain text');
      return;
    }

    if (key === 'title') {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const ok = await copyPlainTextFallback(cleanTitle);
      if (ok) markCopied('title', 'Article title');
      return;
    }

    if (key === 'slug') {
      if (!resolvedSlug) return;
      if (onCopySlug) {
        onCopySlug(resolvedSlug);
        setCopiedKey('slug');
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
        return;
      }
      const ok = await copyPlainTextFallback(resolvedSlug);
      if (ok) markCopied('slug', 'H1 slug');
    }
  };

  const hasContent = previewSourceCode.trim().length > 0;
  const hasTitle = title.trim().length > 0;
  const hasSlug = resolvedSlug.length > 0;

  return (
    <div className="flex flex-col h-full bg-[#111827] border border-[#1e293b] rounded-xl overflow-hidden">
      {/* Preview toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#131c2e] border-b border-[#1e293b]">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap shrink-0">
            Article Preview
          </h2>
          {bulkAssignedCount > 0 ? (
            <span className="text-[11px] text-blue-300 whitespace-nowrap tabular-nums">
              · {bulkAssignedCount} bulk URL{bulkAssignedCount === 1 ? '' : 's'} shown
            </span>
          ) : (
            replacedShortcodes > 0 && (
              <span className="text-[11px] text-blue-300 whitespace-nowrap tabular-nums">
                · {replacedShortcodes} shortcode{replacedShortcodes === 1 ? '' : 's'} resolved
              </span>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Preview vs Source Code switcher */}
          <div className="flex items-center p-0.5 bg-[#0b1120] border border-[#1e293b] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'preview'
                  ? 'bg-[#2563eb] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'source'
                  ? 'bg-[#2563eb] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Source Code</span>
            </button>
          </div>

          {viewMode === 'preview' && (
            <div className="flex items-center p-0.5 bg-[#0b1120] border border-[#1e293b] rounded-lg">
              {(
                [
                  { id: 'desktop', label: 'Desktop', icon: Monitor },
                  { id: 'tablet', label: 'Tablet', icon: Tablet },
                  { id: 'mobile', label: 'Mobile', icon: Smartphone },
                  { id: 'full', label: 'Full', icon: Maximize2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onViewportChange(id)}
                  title={`${label} preview`}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    viewport === id
                      ? 'bg-[#2563eb] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{label}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh preview"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1e293b] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preview Copy Bar (works in both Preview & Source Code modes) */}
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-[#0e1526] border-b border-[#1e293b]">
        <span className="text-[11px] font-medium text-slate-400 mr-1 flex items-center gap-1 whitespace-nowrap shrink-0">
          <Copy className="w-3 h-3" />
          <span>Copy:</span>
        </span>

        <button
          type="button"
          disabled={!hasContent}
          onClick={() => void handleCopyAction('formatted')}
          title="Copy rich formatted article (keeps headings, bold, lists, tables, and clickable links for WordPress/Docs)"
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
            copiedKey === 'formatted'
              ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
              : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
          }`}
        >
          {copiedKey === 'formatted' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-blue-300" />
          )}
          <span>{copiedKey === 'formatted' ? 'Copied' : 'Formatted'}</span>
        </button>

        <button
          type="button"
          disabled={!hasContent}
          onClick={() => void handleCopyAction('html')}
          title="Copy rendered preview HTML source (with H1 title and resolved links)"
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
            copiedKey === 'html'
              ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
              : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
          }`}
        >
          {copiedKey === 'html' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <FileCode2 className="w-3.5 h-3.5" />
          )}
          <span>{copiedKey === 'html' ? 'Copied' : 'HTML'}</span>
        </button>

        <button
          type="button"
          disabled={!hasContent}
          onClick={() => void handleCopyAction('text')}
          title="Copy clean plain text of the rendered article"
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
            copiedKey === 'text'
              ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
              : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
          }`}
        >
          {copiedKey === 'text' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <FileText className="w-3.5 h-3.5" />
          )}
          <span>{copiedKey === 'text' ? 'Copied' : 'Text'}</span>
        </button>

        <button
          type="button"
          disabled={!hasTitle}
          onClick={() => void handleCopyAction('title')}
          title="Copy resolved preview title"
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
            copiedKey === 'title'
              ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
              : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
          }`}
        >
          {copiedKey === 'title' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Heading1 className="w-3.5 h-3.5" />
          )}
          <span>{copiedKey === 'title' ? 'Copied' : 'Title'}</span>
        </button>

        <button
          type="button"
          disabled={!hasSlug}
          onClick={() => void handleCopyAction('slug')}
          title="Copy URL slug"
          className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
            copiedKey === 'slug'
              ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
              : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
          }`}
        >
          {copiedKey === 'slug' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Link2 className="w-3.5 h-3.5" />
          )}
          <span>{copiedKey === 'slug' ? 'Copied' : 'Slug'}</span>
        </button>
      </div>

      {/* Active URLs & Keywords currently used in Article Preview */}
      {activeLinks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#0a101d] border-b border-[#1e293b] text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span className="font-semibold text-blue-300 whitespace-nowrap shrink-0">
              Used Links ({activeLinks.length}):
            </span>
            {activeLinks.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1 min-w-0 max-w-full"
              >
                <button
                  type="button"
                  title="Click to copy keyword"
                  onClick={() => {
                    if (!item.anchor) return;
                    void copyPlainTextFallback(item.anchor).then((ok) => {
                      if (ok) markCopied(`kw-${item.id}`, 'Keyword');
                    });
                  }}
                  className="font-medium text-emerald-300 hover:underline truncate cursor-pointer"
                >
                  {copiedKey === `kw-${item.id}` ? 'Copied' : item.anchor || '—'}
                </button>
                <span className="text-slate-500">→</span>
                <button
                  type="button"
                  title="Click to copy URL"
                  onClick={() => {
                    void copyPlainTextFallback(item.url).then((ok) => {
                      if (ok) markCopied(`url-${item.id}`, 'URL');
                    });
                  }}
                  className="font-mono text-slate-300 hover:text-white hover:underline truncate cursor-pointer"
                >
                  {copiedKey === `url-${item.id}` ? 'Copied' : item.url}
                </button>
                {item.rel && item.rel !== 'dofollow' && (
                  <span className="text-slate-500 shrink-0">({item.rel})</span>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const text = activeLinks
                  .map((item) => item.anchor || '')
                  .filter(Boolean)
                  .join('\n');
                if (!text) return;
                void copyPlainTextFallback(text).then((ok) => {
                  if (ok) markCopied('used-keywords', activeLinks.length > 1 ? 'Keywords' : 'Keyword');
                });
              }}
              title="Copy used keyword(s)"
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                copiedKey === 'used-keywords'
                  ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                  : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-emerald-300'
              }`}
            >
              {copiedKey === 'used-keywords' ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>
                {copiedKey === 'used-keywords'
                  ? 'Copied'
                  : activeLinks.length > 1
                    ? 'Copy Keywords'
                    : 'Copy Keyword'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const text = activeLinks
                  .map((item) => item.url)
                  .filter(Boolean)
                  .join('\n');
                if (!text) return;
                void copyPlainTextFallback(text).then((ok) => {
                  if (ok) markCopied('used-urls', activeLinks.length > 1 ? 'URLs' : 'URL');
                });
              }}
              title="Copy used URL(s)"
              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                copiedKey === 'used-urls'
                  ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                  : 'bg-[#162138] hover:bg-[#1f3154] border-[#2d3d56] text-slate-200'
              }`}
            >
              {copiedKey === 'used-urls' ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>
                {copiedKey === 'used-urls'
                  ? 'Copied'
                  : activeLinks.length > 1
                    ? 'Copy URLs'
                    : 'Copy URL'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Sandboxed iframe stage OR preview HTML source code */}
      {viewMode === 'preview' ? (
        <div className="flex-1 min-h-[420px] max-h-[620px] bg-[#0b1120] overflow-auto flex justify-center p-3">
          <div
            className={`${VIEWPORT_WIDTHS[viewport]} h-full min-h-[396px] bg-white rounded-lg overflow-hidden border border-[#2d3d56] transition-[max-width,width] duration-150`}
          >
            <iframe
              key={refreshKey}
              title="Sandboxed Article Preview"
              sandbox=""
              srcDoc={srcDoc}
              className="w-full h-full min-h-[396px] border-0 bg-white block"
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-[420px] max-h-[620px] bg-[#0d1424] flex flex-col overflow-hidden">
          {resolvedSlug && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#0a101d] border-b border-[#1e293b] text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-slate-400 shrink-0">Slug:</span>
                <code className="font-mono text-blue-300 truncate">/{resolvedSlug}</code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyAction('slug')}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Slug</span>
              </button>
            </div>
          )}
          <div className="flex-1 overflow-auto p-3.5">
            <pre className="m-0 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words select-all">
              {previewSourceCode || '<!-- No preview source generated yet -->'}
            </pre>
          </div>
        </div>
      )}

      {/* Subtle footer caption */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#0e1526] border-t border-[#1e293b] text-xs text-slate-400">
        <span>
          {viewMode === 'preview'
            ? 'Sandboxed live render (scripts disabled for safety)'
            : 'Rendered article preview HTML source (with H1 title & placed links)'}
        </span>
        <div className="flex items-center gap-3">
          {spintaxOrder === 'sequence' && sequenceTotal > 1 && onPrevSequence && onNextSequence && (
            <div className="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={onPrevSequence}
                title="Previous sequential spintax"
                className="p-0.5 rounded hover:bg-[#1e293b] text-slate-300 hover:text-white transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="tabular-nums text-emerald-300 whitespace-nowrap">
                Seq {(sequenceIndex % sequenceTotal) + 1}/{sequenceTotal}
              </span>
              <button
                type="button"
                onClick={onNextSequence}
                title="Next sequential spintax"
                className="p-0.5 rounded hover:bg-[#1e293b] text-slate-300 hover:text-white transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {bulkTotalBatches > 1 && onPrevBulkBatch && onNextBulkBatch && (
            <div className="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={onPrevBulkBatch}
                title="Previous article URL set"
                className="p-0.5 rounded hover:bg-[#1e293b] text-slate-300 hover:text-white transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="tabular-nums text-blue-300 whitespace-nowrap">
                URL Set {bulkCurrentBatch + 1}/{bulkTotalBatches}
              </span>
              <button
                type="button"
                onClick={onNextBulkBatch}
                title="Next article URL set"
                className="p-0.5 rounded hover:bg-[#1e293b] text-slate-300 hover:text-white transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <span className="capitalize tabular-nums text-slate-300">
            {viewMode === 'preview' ? `${viewport} view` : `${previewSourceCode.length.toLocaleString()} chars`}
          </span>
        </div>
      </div>
    </div>
  );
};
