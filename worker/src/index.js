/**
 * JDIH ATR/BPN Smart Assistant — Cloudflare Worker Backend
 *
 * Routes:
 * - GET  /health, /             : Service health check
 * - POST /api/chat              : Hybrid Graph-RAG + Turso qa_cache + 3-tier LLM relay
 * - POST /api/search            : Direct Hybrid search (Exact + DiskANN + FTS5 + RRF) + 2-hop graph
 * - GET  /api/pdf?chunk_id={id} : Drive-first PDF proxy with Edge Cache & iframe fallback
 */

import {
  bumpQaCacheHit,
  computeCacheKey,
  readQaCache,
  retrieveContext,
  writeQaCache,
} from './lib/rag.js';
import { generateLegalAnswer } from './lib/llm.js';
import { resolvePdfForChunk } from './lib/pdf.js';

const MAX_QUERY_LENGTH = 600;

function matchAllowedOrigin(requestOrigin, allowedConfig) {
  const config = String(allowedConfig || '*').trim();
  if (!config || config === '*') {
    return '*';
  }
  if (!requestOrigin) {
    return '';
  }
  const patterns = config
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const pattern of patterns) {
    if (pattern === '*') return '*';
    if (pattern === requestOrigin) return requestOrigin;
    // Support subdomain wildcards like "https://*.pages.dev"
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+');
      const re = new RegExp(`^${escaped}$`, 'i');
      if (re.test(requestOrigin)) return requestOrigin;
    }
  }
  return '';
}

export function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = matchAllowedOrigin(origin, env?.ALLOWED_ORIGINS);
  const headers = new Headers();
  if (allowOrigin) {
    headers.set('Access-Control-Allow-Origin', allowOrigin);
    if (allowOrigin !== '*') {
      headers.set('Vary', 'Origin');
    }
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Accept');
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

function jsonResponse(payload, status, request, env, extraHeaders = {}) {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v);
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function runInBackground(ctx, promise) {
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(promise);
  } else {
    promise.catch((err) => console.warn('Background task error:', err?.message || err));
  }
}

async function parseJsonBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

async function handleChat(request, env, ctx, deps) {
  const body = await parseJsonBody(request);
  const rawQuery = typeof body?.query === 'string' ? body.query.trim() : '';
  if (!rawQuery) {
    return jsonResponse({ error: 'Parameter "query" wajib diisi.' }, 400, request, env);
  }
  const query = rawQuery.slice(0, MAX_QUERY_LENGTH);
  const useUrlContext = Boolean(body?.useUrlContext);

  const { hash: queryHash, norm: queryNorm } = await computeCacheKey(query, useUrlContext);

  // 1. Check Turso qa_cache (0 Gemini quota, 0 Workers AI Neurons)
  const cached = await readQaCache(env, queryHash, deps);
  if (cached) {
    runInBackground(ctx, bumpQaCacheHit(env, queryHash, deps));
    return jsonResponse(
      {
        answer: cached.answer,
        sources: cached.sources,
        graphEdges: cached.graphEdges,
        meta: { cached: true, modelUsed: cached.modelUsed },
      },
      200,
      request,
      env,
      { 'X-Cache': 'HIT' }
    );
  }

  // 2. Hybrid Graph-RAG retrieval
  const { sources, graphEdges, retrievalMeta } = await retrieveContext(env, query, {
    ...deps,
    limit: 8,
  });

  // 3. 3-Tier LLM Relay
  const { answer, modelUsed, cacheable } = await generateLegalAnswer(
    env,
    { query, sources, graphEdges, useUrlContext },
    deps
  );

  // 4. Persist successful answers in qa_cache asynchronously
  if (cacheable && answer) {
    runInBackground(
      ctx,
      writeQaCache(
        env,
        {
          queryHash,
          queryNorm,
          queryRaw: query,
          answer,
          sources,
          graphEdges,
          modelUsed,
        },
        deps
      )
    );
  }

  return jsonResponse(
    {
      answer,
      sources,
      graphEdges,
      meta: { cached: false, modelUsed, retrieval: retrievalMeta },
    },
    200,
    request,
    env,
    { 'X-Cache': 'MISS' }
  );
}

async function handleSearch(request, env, deps) {
  const body = await parseJsonBody(request);
  const rawQuery = typeof body?.query === 'string' ? body.query.trim() : '';
  if (!rawQuery) {
    return jsonResponse({ error: 'Parameter "query" wajib diisi.' }, 400, request, env);
  }
  const query = rawQuery.slice(0, MAX_QUERY_LENGTH);

  const { sources, graphEdges, retrievalMeta } = await retrieveContext(env, query, {
    ...deps,
    limit: 15,
  });

  return jsonResponse(
    {
      sources,
      graphEdges,
      meta: { retrieval: retrievalMeta },
    },
    200,
    request,
    env
  );
}

async function handlePdf(request, env, ctx, url, deps) {
  const rawChunkId = url.searchParams.get('chunk_id');
  const chunkId = Number(rawChunkId);
  if (!rawChunkId || !Number.isInteger(chunkId) || chunkId <= 0) {
    return jsonResponse(
      { error: 'Parameter "chunk_id" harus berupa bilangan bulat positif.' },
      400,
      request,
      env
    );
  }

  // Check Cloudflare Edge Cache first
  const edgeCache = globalThis.caches?.default ?? null;
  const cacheKeyUrl = new URL(url.toString());
  cacheKeyUrl.search = `chunk_id=${chunkId}`;
  const cacheKey = new Request(cacheKeyUrl.toString(), { method: 'GET' });

  if (edgeCache) {
    const cachedResp = await edgeCache.match(cacheKey);
    if (cachedResp) {
      const headers = buildCorsHeaders(request, env);
      headers.set('Content-Type', 'application/pdf');
      headers.set('Cache-Control', 'public, max-age=86400');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('X-Cache', 'HIT');
      return new Response(cachedResp.body, { status: 200, headers });
    }
  }

  const result = await resolvePdfForChunk(env, chunkId, deps);

  if (result.kind === 'pdf') {
    const headers = buildCorsHeaders(request, env);
    headers.set('Content-Type', 'application/pdf');
    headers.set('Cache-Control', 'public, max-age=86400');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Disposition', `inline; filename="jdih-chunk-${chunkId}.pdf"`);

    const response = new Response(result.buffer, { status: 200, headers });
    if (edgeCache) {
      runInBackground(ctx, edgeCache.put(cacheKey, response.clone()));
    }
    return response;
  }

  if (result.kind === 'iframe') {
    return jsonResponse(
      {
        fallback_mode: 'iframe',
        drive_preview_url: result.drivePreviewUrl,
        detail_url: result.detailUrl || undefined,
      },
      200,
      request,
      env
    );
  }

  return jsonResponse(
    {
      error: 'Dokumen PDF tidak tersedia untuk pasal ini.',
      detail_url: result.detailUrl || undefined,
    },
    404,
    request,
    env
  );
}

/**
 * Core request router (exported separately for easy unit testing with mock fetch).
 */
export async function handleRequest(request, env, ctx, deps = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  // CORS preflight
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(request, env),
    });
  }

  try {
    if (method === 'GET' && (path === '/' || path === '/health')) {
      return jsonResponse(
        {
          ok: true,
          service: 'jdih-atr-bpn-worker',
          endpoints: ['/api/chat', '/api/search', '/api/pdf?chunk_id='],
        },
        200,
        request,
        env
      );
    }

    if (path === '/api/chat') {
      if (method !== 'POST') {
        return jsonResponse({ error: 'Method tidak diizinkan. Gunakan POST.' }, 405, request, env);
      }
      return await handleChat(request, env, ctx, deps);
    }

    if (path === '/api/search') {
      if (method !== 'POST') {
        return jsonResponse({ error: 'Method tidak diizinkan. Gunakan POST.' }, 405, request, env);
      }
      return await handleSearch(request, env, deps);
    }

    if (path === '/api/pdf') {
      if (method !== 'GET') {
        return jsonResponse({ error: 'Method tidak diizinkan. Gunakan GET.' }, 405, request, env);
      }
      return await handlePdf(request, env, ctx, url, deps);
    }

    return jsonResponse({ error: `Endpoint tidak ditemukan: ${path}` }, 404, request, env);
  } catch (err) {
    console.error('Unhandled worker error:', err);
    return jsonResponse(
      {
        error: 'Terjadi kesalahan internal pada server backend.',
        message: err instanceof Error ? err.message : String(err),
      },
      500,
      request,
      env
    );
  }
}

export default {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },
};
