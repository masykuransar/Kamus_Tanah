import {
  getMockChatResponse,
  getMockSearchResponse,
} from '../data/mockPreviewData';
import type {
  ChatRequest,
  ChatResponse,
  PdfFallbackResponse,
  PdfLoadResult,
  SearchRequest,
  SearchResponse,
} from '../types/jdih';

export interface ApiResult<T> {
  data: T;
  isMock: boolean;
}

const REQUEST_TIMEOUT_MS = 35000;

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function isUnavailableEndpointResponse(response: Response): boolean {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.status === 404 || response.status === 405 || response.status === 501) {
    return true;
  }
  // Vite dev server SPA fallback returns text/html for unknown /api/* routes
  if (contentType.includes('text/html')) {
    return true;
  }
  return false;
}

export async function postChat(
  payload: ChatRequest,
  signal?: AbortSignal
): Promise<ApiResult<ChatResponse>> {
  const trimmedQuery = payload.query.trim().slice(0, 600);

  try {
    const response = await fetchWithTimeout(
      resolveApiUrl('/api/chat'),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: trimmedQuery,
          useUrlContext: Boolean(payload.useUrlContext),
        }),
        signal,
      }
    );

    if (isUnavailableEndpointResponse(response)) {
      await new Promise((r) => window.setTimeout(r, 320));
      return {
        data: getMockChatResponse(trimmedQuery),
        isMock: true,
      };
    }

    if (!response.ok) {
      let detail = `Gagal menghubungi layanan (${response.status})`;
      try {
        const errBody = (await response.json()) as { error?: string; message?: string };
        if (errBody.error || errBody.message) {
          detail = errBody.error || errBody.message || detail;
        }
      } catch {
        // ignore JSON parse failure on error response
      }
      throw new Error(detail);
    }

    const data = (await response.json()) as ChatResponse;
    return {
      data: {
        answer: typeof data.answer === 'string' ? data.answer : '',
        sources: Array.isArray(data.sources) ? data.sources : [],
        graphEdges: Array.isArray(data.graphEdges) ? data.graphEdges : [],
      },
      isMock: false,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Network errors (e.g. offline preview without backend) fall back to mock data
    if (err instanceof TypeError) {
      await new Promise((r) => window.setTimeout(r, 260));
      return {
        data: getMockChatResponse(trimmedQuery),
        isMock: true,
      };
    }
    throw err;
  }
}

export async function postSearch(
  payload: SearchRequest,
  signal?: AbortSignal
): Promise<ApiResult<SearchResponse>> {
  const trimmedQuery = payload.query.trim().slice(0, 600);

  try {
    const response = await fetchWithTimeout(
      resolveApiUrl('/api/search'),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query: trimmedQuery }),
        signal,
      }
    );

    if (isUnavailableEndpointResponse(response)) {
      await new Promise((r) => window.setTimeout(r, 240));
      return {
        data: getMockSearchResponse(trimmedQuery),
        isMock: true,
      };
    }

    if (!response.ok) {
      throw new Error(`Pencarian pasal gagal (${response.status})`);
    }

    const data = (await response.json()) as SearchResponse;
    return {
      data: {
        sources: Array.isArray(data.sources) ? data.sources : [],
        graphEdges: Array.isArray(data.graphEdges) ? data.graphEdges : [],
      },
      isMock: false,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof TypeError) {
      await new Promise((r) => window.setTimeout(r, 220));
      return {
        data: getMockSearchResponse(trimmedQuery),
        isMock: true,
      };
    }
    throw err;
  }
}

export async function fetchPdfForChunk(
  chunkId: number,
  signal?: AbortSignal
): Promise<PdfLoadResult> {
  try {
    const response = await fetchWithTimeout(
      resolveApiUrl(`/api/pdf?chunk_id=${encodeURIComponent(String(chunkId))}`),
      {
        method: 'GET',
        headers: {
          Accept: 'application/pdf, application/json',
        },
        signal,
      },
      25000
    );

    if (isUnavailableEndpointResponse(response)) {
      return {
        kind: 'mock_preview',
        reason: 'Endpoint proxy /api/pdf belum aktif di mode pratinjau lokal.',
        isMock: true,
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (response.ok && contentType.includes('application/pdf')) {
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      return {
        kind: 'blob',
        blobUrl,
        isMock: false,
      };
    }

    if (contentType.includes('application/json')) {
      const json = (await response.json()) as Partial<PdfFallbackResponse> & {
        error?: string;
      };
      if (json.fallback_mode === 'iframe' && json.drive_preview_url) {
        return {
          kind: 'iframe',
          drivePreviewUrl: json.drive_preview_url,
          detailUrl: json.detail_url,
          isMock: false,
        };
      }
      throw new Error(json.error || 'Dokumen PDF tidak tersedia dari server.');
    }

    if (!response.ok) {
      throw new Error(`Gagal memuat dokumen PDF (${response.status})`);
    }

    return {
      kind: 'mock_preview',
      reason: 'Format respons PDF tidak dikenali.',
      isMock: true,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof TypeError) {
      return {
        kind: 'mock_preview',
        reason: 'Endpoint proxy /api/pdf tidak dapat dijangkau di mode pratinjau.',
        isMock: true,
      };
    }
    throw err;
  }
}
