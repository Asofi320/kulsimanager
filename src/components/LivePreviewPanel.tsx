import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  Monitor,
  Maximize2,
  RefreshCw,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { PreviewViewport, SpintaxOrder } from '../types';
import {
  buildPreviewSourceHtml,
  buildPreviewSrcDoc,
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
}

const VIEWPORT_WIDTHS: Record<PreviewViewport, string> = {
  desktop: 'w-full max-w-[920px]',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[375px] max-w-full',
  full: 'w-full',
};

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
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'source'>('preview');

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

  const handleCopySource = () => {
    if (onCopySource) {
      onCopySource(previewSourceCode);
      return;
    }
    void navigator.clipboard.writeText(previewSourceCode);
  };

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

          {viewMode === 'preview' ? (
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
          ) : (
            <button
              type="button"
              onClick={handleCopySource}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Source</span>
            </button>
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
                onClick={() =>
                  onCopySlug
                    ? onCopySlug(resolvedSlug)
                    : void navigator.clipboard.writeText(resolvedSlug)
                }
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
