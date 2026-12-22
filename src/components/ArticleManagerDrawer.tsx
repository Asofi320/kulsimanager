import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FilePlus2,
  History,
  Pencil,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Article, ArticleVersion } from '../types';

interface ArticleManagerDrawerProps {
  open: boolean;
  onClose: () => void;
  articles: Article[];
  activeArticleId: string;
  onSelectArticle: (id: string) => void;
  onAddArticle: () => void;
  onDuplicateArticle: (id: string) => void;
  onDeleteArticle: (id: string) => void;
  onRenameArticle: (id: string, name: string) => void;
  onSaveVersionSnapshot: () => void;
  onRestoreVersion: (version: ArticleVersion) => void;
  onImportHtmlFile: (filename: string, content: string) => void;
  onExportArticleHtml: (article: Article) => void;
}

export const ArticleManagerDrawer: React.FC<ArticleManagerDrawerProps> = ({
  open,
  onClose,
  articles,
  activeArticleId,
  onSelectArticle,
  onAddArticle,
  onDuplicateArticle,
  onDeleteArticle,
  onRenameArticle,
  onSaveVersionSnapshot,
  onRestoreVersion,
  onImportHtmlFile,
  onExportArticleHtml,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const activeArticle = articles.find((a) => a.id === activeArticleId) ?? articles[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onImportHtmlFile(file.name, content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const commitRename = (id: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) onRenameArticle(id, trimmed);
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
      <div className="w-full max-w-md h-full bg-[#111827] border-l border-[#1e293b] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#1e293b]">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Articles &amp; Versions</h2>
            <p className="text-xs text-slate-400">
              All articles auto-save locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close article manager"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1e293b] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2 px-4 py-3 border-b border-[#1e293b] bg-[#0e1526]">
          <button
            type="button"
            onClick={onAddArticle}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>New Article</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import HTML</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".html,.htm,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Articles list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">
              Saved Articles ({articles.length})
            </h3>
            {articles.map((article) => {
              const isActive = article.id === activeArticleId;
              const isRenaming = editingId === article.id;
              return (
                <div
                  key={article.id}
                  className={`p-3 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-[#2563eb]/12 border-[#3b82f6]'
                      : 'bg-[#0e1526] border-[#1e293b] hover:border-[#2d3d56]'
                  }`}
                >
                  {isRenaming ? (
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(article.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 px-2.5 py-1 rounded bg-[#111827] border border-[#3b82f6] text-xs text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(article.id)}
                        className="px-2 py-1 rounded bg-[#2563eb] text-xs text-white font-medium"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectArticle(article.id);
                      }}
                      className="w-full text-left"
                    >
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {article.name}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {article.originalHtml.length.toLocaleString()} chars ·{' '}
                        {article.targetUrls.length} URL{article.targetUrls.length === 1 ? '' : 's'} ·{' '}
                        {new Date(article.updatedAt).toLocaleString()}
                      </div>
                    </button>
                  )}

                  <div className="flex items-center gap-1 mt-2 pt-2 border-t border-[#1e293b]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(article.id);
                        setRenameValue(article.name);
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-white hover:bg-[#1e293b]"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Rename</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateArticle(article.id)}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-white hover:bg-[#1e293b]"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportArticleHtml(article)}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-white hover:bg-[#1e293b]"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteArticle(article.id)}
                      className="ml-auto flex items-center gap-1 px-2 py-1 rounded text-[11px] text-red-400 hover:text-red-300 hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Version History for active article */}
          {activeArticle && (
            <div className="space-y-2.5 pt-4 border-t border-[#1e293b]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <History className="w-3.5 h-3.5" />
                  <span>Version History ({activeArticle.versions.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={onSaveVersionSnapshot}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-[11px] text-slate-200"
                >
                  <Save className="w-3 h-3" />
                  <span>Save Snapshot</span>
                </button>
              </div>

              {activeArticle.versions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No snapshots saved yet. Snapshots are created when you save, process, or restore content.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {activeArticle.versions
                    .slice()
                    .reverse()
                    .map((ver) => (
                      <div
                        key={ver.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0e1526] border border-[#1e293b]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-200 truncate">
                            {ver.label}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(ver.timestamp).toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRestoreVersion(ver)}
                          className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
