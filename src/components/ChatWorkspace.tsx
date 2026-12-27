import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookMarked,
  GitBranch,
  Globe,
  Loader2,
  Scale,
  Search,
  Square,
} from 'lucide-react';
import { QUICK_PROMPTS } from '../data/mockPreviewData';
import { chatWithRag, searchRegulations } from '../services/api';
import type {
  ChatMessage,
  ChunkSource,
  GraphEdge,
  StatusEfektif,
} from '../types/jdih';
import { MarkdownRenderer } from './MarkdownRenderer';
import { RelationGraph } from './RelationGraph';
import { SourceList } from './SourceList';

export type WorkspaceMode = 'chat' | 'search';

interface ChatWorkspaceProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  messages: ChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  activeChunkId: number | null;
  onSelectSource: (source: ChunkSource) => void;
  onMockDetected: () => void;
}

const MAX_QUERY_LENGTH = 600;

type ResponseInspectTab = 'sources' | 'graph';

function AssistantAttachments({
  sources,
  graphEdges,
  activeChunkId,
  onSelectSource,
}: {
  sources: ChunkSource[];
  graphEdges: GraphEdge[];
  activeChunkId: number | null;
  onSelectSource: (source: ChunkSource) => void;
}) {
  const [tab, setTab] = useState<ResponseInspectTab>('sources');

  if (sources.length === 0 && graphEdges.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 pt-3 border-t border-slate-200/80">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Lampiran sitasi dan relasi peraturan"
          className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sources'}
            onClick={() => setTab('sources')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'sources'
                ? 'bg-white text-[#0F2C59] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sitasi Pasal</span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {sources.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'graph'}
            onClick={() => setTab('graph')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'graph'
                ? 'bg-white text-[#0F2C59] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Peta Relasi Graf</span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {graphEdges.length}
            </span>
          </button>
        </div>
      </div>

      {tab === 'sources' ? (
        <SourceList
          sources={sources}
          activeChunkId={activeChunkId}
          onSelectSource={onSelectSource}
          compact
        />
      ) : (
        <RelationGraph
          edges={graphEdges}
          sources={sources}
          onSelectSource={onSelectSource}
        />
      )}
    </div>
  );
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  mode,
  onModeChange,
  messages,
  onMessagesChange,
  activeChunkId,
  onSelectSource,
  onMockDetected,
}) => {
  // Chat mode states
  const [query, setQuery] = useState('');
  const [useUrlContext, setUseUrlContext] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Direct search mode states (/api/search)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchSources, setSearchSources] = useState<ChunkSource[]>([]);
  const [searchEdges, setSearchEdges] = useState<GraphEdge[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | StatusEfektif>('all');
  const [searchSubTab, setSearchSubTab] = useState<ResponseInspectTab>('sources');
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  const submitChatQuery = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim().slice(0, MAX_QUERY_LENGTH);
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      useUrlContext,
    };

    onMessagesChange((prev) => [...prev, userMsg]);
    setQuery('');
    setIsSending(true);

    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      const data = await chatWithRag(trimmed, 6, controller.signal);

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content:
          data.answer ||
          'Tidak ditemukan ringkasan jawaban untuk kueri tersebut.',
        model: data.model,
        detectedEntities: data.detected_entities,
        createdAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        sources: data.sources,
        graphEdges: data.graph,
      };

      onMessagesChange((prev) => [...prev, assistantMsg]);

      // Automatically preview the first cited source in the right-hand PDF pane
      if (data.sources.length > 0) {
        onSelectSource(data.sources[0]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const friendlyMessage =
        err instanceof TypeError
          ? 'Tidak dapat terhubung ke server JDIH RAG API. Periksa koneksi internet Anda lalu coba lagi.'
          : err instanceof Error
          ? err.message
          : 'Terjadi gangguan saat memproses pertanyaan Anda.';
      const errMsg: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: '',
        error: friendlyMessage,
        createdAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      onMessagesChange((prev) => [...prev, errMsg]);
    } finally {
      setIsSending(false);
      chatAbortRef.current = null;
    }
  };

  const handleStopChat = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setIsSending(false);
  };

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitChatQuery(query);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim().slice(0, MAX_QUERY_LENGTH);
    if (!trimmed) return;

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearchLoading(true);
    setSearchError(null);
    setHasSearched(true);

    try {
      const data = await searchRegulations(trimmed, 6, controller.signal);
      setSearchSources(data.sources);
      setSearchEdges(data.graph);
      setStatusFilter('all');
      if (data.sources.length > 0) {
        onSelectSource(data.sources[0]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setSearchError(
        err instanceof TypeError
          ? 'Tidak dapat terhubung ke server pencarian regulasi. Periksa koneksi Anda lalu coba lagi.'
          : err instanceof Error
          ? err.message
          : 'Gagal mencari pasal.'
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const filteredSearchSources =
    statusFilter === 'all'
      ? searchSources
      : searchSources.filter((s) => s.status_efektif === statusFilter);

  if (mode === 'search') {
    return (
      <section
        aria-label="Pencarian Pasal dan Relasi"
        className="flex h-full flex-col bg-[#F8FAFC]"
      >
        <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 sm:py-4">
          <div className="mb-2.5 flex items-center gap-1 rounded-md bg-slate-100 p-0.5 sm:hidden">
            <button
              type="button"
              onClick={() => onModeChange('chat')}
              className="flex-1 rounded px-2.5 py-1 text-xs font-medium text-slate-600"
            >
              Tanya Jawab
            </button>
            <button
              type="button"
              onClick={() => onModeChange('search')}
              className="flex-1 rounded bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2C59] shadow-xs"
            >
              Pencarian Pasal
            </button>
          </div>
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) =>
                  setSearchQuery(e.target.value.slice(0, MAX_QUERY_LENGTH))
                }
                placeholder="Cari nomor peraturan, pasal, atau kata kunci (mis. PP 18/2021, HGB, PTP)..."
                aria-label="Kata kunci pencarian pasal"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F2C59] focus:outline-none focus:ring-2 focus:ring-[#0F2C59]/15"
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading || !searchQuery.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2C59] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163B75] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {searchLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Cari</span>
            </button>
          </form>

          {hasSearched && !searchLoading && !searchError && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setSearchSubTab('sources')}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    searchSubTab === 'sources'
                      ? 'bg-white text-[#0F2C59] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hasil Pasal ({filteredSearchSources.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSearchSubTab('graph')}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    searchSubTab === 'graph'
                      ? 'bg-white text-[#0F2C59] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Peta Relasi ({searchEdges.length})
                </button>
              </div>

              {searchSubTab === 'sources' && searchSources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['all', 'Semua'],
                      ['berlaku', 'Berlaku'],
                      ['diubah', 'Diubah'],
                      ['dicabut', 'Dicabut'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      className={`rounded px-2 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                        statusFilter === val
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {!hasSearched ? (
            <div className="mx-auto max-w-lg py-10 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                Pencarian Langsung Pasal & Graf Regulasi
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                Menjalankan pencarian hibrida FTS5 dan penelusuran graf 2-hop
                melalui <code className="font-mono text-xs text-slate-700">/api/search</code>{' '}
                tanpa ringkasan percakapan.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {['PP 18/2021', 'Permen ATR/BPN 2/2015', 'Pertimbangan Teknis Pertanahan'].map(
                  (sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setSearchQuery(sample);
                        void (async () => {
                          setSearchLoading(true);
                          setHasSearched(true);
                          setSearchError(null);
                          try {
                            const data = await searchRegulations(sample, 6);
                            setSearchSources(data.sources);
                            setSearchEdges(data.graph);
                            if (data.sources.length > 0) {
                              onSelectSource(data.sources[0]);
                            }
                          } catch (err) {
                            setSearchError(
                              err instanceof TypeError
                                ? 'Tidak dapat terhubung ke server pencarian regulasi.'
                                : err instanceof Error
                                ? err.message
                                : 'Gagal mencari pasal.'
                            );
                          } finally {
                            setSearchLoading(false);
                          }
                        })();
                      }}
                      className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0F2C59]/40 hover:text-[#0F2C59] transition-colors"
                    >
                      {sample}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : searchLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="animate-pulse rounded-lg border border-slate-200 bg-white p-4"
                >
                  <div className="h-3.5 w-48 rounded bg-slate-200" />
                  <div className="mt-2.5 h-4 w-3/4 rounded bg-slate-200" />
                  <div className="mt-2 h-3 w-full rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : searchError ? (
            <div className="rounded-lg border border-[#B91C1C]/25 bg-[#B91C1C]/[0.05] px-4 py-3 text-sm text-[#B91C1C]">
              {searchError}
            </div>
          ) : searchSubTab === 'sources' ? (
            <SourceList
              sources={filteredSearchSources}
              activeChunkId={activeChunkId}
              onSelectSource={onSelectSource}
            />
          ) : (
            <RelationGraph
              edges={searchEdges}
              sources={searchSources}
              onSelectSource={onSelectSource}
            />
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Ruang Tanya-Jawab Hukum Pertanahan"
      className="flex h-full flex-col bg-[#F8FAFC]"
    >
      {/* Mobile-only mode switcher */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-2 sm:hidden">
        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('chat')}
            className="flex-1 rounded bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2C59] shadow-xs"
          >
            Tanya Jawab
          </button>
          <button
            type="button"
            onClick={() => onModeChange('search')}
            className="flex-1 rounded px-2.5 py-1 text-xs font-medium text-slate-600"
          >
            Pencarian Pasal
          </button>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col justify-center py-6 sm:py-10">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-[#C59B27]">
              <Scale className="h-4 w-4 text-[#0F2C59]" aria-hidden="true" />
              <span>Jaringan Dokumentasi dan Informasi Hukum</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#0F2C59] [text-wrap:balance]">
              Asisten Riset Peraturan Pertanahan & Tata Ruang
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Sistem Pencarian & Tanya-Jawab Hukum Pertanahan Berbasis Hybrid
              Graph-RAG. Ajukan pertanyaan mengenai status keberlakuan, pasal
              rujukan, maupun relasi pencabutan dan perubahan peraturan.
            </p>

            <div className="mt-7">
              <h2 className="text-xs font-semibold text-slate-500">
                Contoh pertanyaan untuk memulai
              </h2>
              <div className="mt-2.5 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
                {QUICK_PROMPTS.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    onClick={() => void submitChatQuery(promptText)}
                    className="group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 hover:text-[#0F2C59] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F2C59]"
                  >
                    <span className="leading-snug">{promptText}</span>
                    <ArrowUp
                      className="h-4 w-4 shrink-0 rotate-45 text-slate-400 group-hover:text-[#0F2C59] transition-colors"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-5">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-xl bg-[#0F2C59] px-4 py-3 text-white">
                    <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed">
                      {msg.content}
                    </p>
                    <div className="mt-1.5 flex items-center justify-end gap-2 text-[11px] text-slate-300 tabular-nums">
                      {msg.useUrlContext && (
                        <>
                          <span>Verifikasi Konteks Web</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{msg.createdAt}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <article
                  key={msg.id}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-4 sm:px-5"
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#0F2C59]">
                        JDIH ATR/BPN Smart Assistant
                      </span>
                      {msg.model && (
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-slate-600">
                          {msg.model}
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums">{msg.createdAt}</span>
                  </div>

                  {msg.error ? (
                    <div className="rounded-md border border-[#B91C1C]/25 bg-[#B91C1C]/[0.05] px-3.5 py-2.5 text-sm text-[#B91C1C]">
                      {msg.error}
                    </div>
                  ) : (
                    <>
                      <MarkdownRenderer content={msg.content} />
                      <AssistantAttachments
                        sources={msg.sources || []}
                        graphEdges={msg.graphEdges || []}
                        activeChunkId={activeChunkId}
                        onSelectSource={onSelectSource}
                      />
                    </>
                  )}
                </article>
              )
            )}

            {isSending && (
              <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
                <div className="flex items-center gap-2.5 text-sm text-slate-600">
                  <Loader2
                    className="h-4 w-4 animate-spin text-[#0F2C59]"
                    aria-hidden="true"
                  />
                  <span>
                    Menelusuri pasal rujukan & peta relasi peraturan…
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Chat Composer */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-2xl">
          <div className="rounded-lg border border-slate-300 bg-white focus-within:border-[#0F2C59] focus-within:ring-2 focus-within:ring-[#0F2C59]/15 transition-shadow">
            <textarea
              rows={2}
              value={query}
              maxLength={MAX_QUERY_LENGTH}
              onChange={(e) =>
                setQuery(e.target.value.slice(0, MAX_QUERY_LENGTH))
              }
              onKeyDown={handleChatKeyDown}
              placeholder="Tanyakan status peraturan, syarat perizinan, atau ketentuan pasal pertanahan..."
              aria-label="Pertanyaan hukum pertanahan"
              className="block w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 select-none">
                  <input
                    type="checkbox"
                    checked={useUrlContext}
                    onChange={(e) => setUseUrlContext(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F2C59]"
                  />
                  <Globe className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Verifikasi Konteks Web</span>
                </label>

                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    query.length >= MAX_QUERY_LENGTH - 40
                      ? 'font-semibold text-[#B45309]'
                      : 'text-slate-400'
                  }`}
                >
                  {query.length}/{MAX_QUERY_LENGTH}
                </span>
              </div>

              {isSending ? (
                <button
                  type="button"
                  onClick={handleStopChat}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Hentikan</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void submitChatQuery(query)}
                  disabled={!query.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2C59] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163B75] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2C59] focus-visible:ring-offset-1"
                >
                  <span>Kirim</span>
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
