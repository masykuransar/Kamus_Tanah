/**
 * Hybrid Graph-RAG Engine:
 * - Parallel retrieval: Exact Entity Match + DiskANN Vector Search + FTS5
 * - RRF Fusion + Recency Boost + Legal Status Penalty
 * - 2-Hop Regulation Relation Graph from `reg_edges`
 * - `qa_cache` read/write using SHA-256 normalized query keys
 */

import { tursoPipeline, tursoQuery } from './turso.js';
import {
  buildFtsQuery,
  extractPasalLabel,
  normalizeQuery,
  normalizeStatusEfektif,
  parseLegalEntities,
} from './router.js';

const RRF_K = 60;
const WEIGHT_EXACT = 1.6;
const WEIGHT_VECTOR = 1.0;
const WEIGHT_FTS = 1.0;

const VALID_RELATIONS = new Set([
  'MENCABUT',
  'MENCABUT_SEBAGIAN',
  'MENGUBAH',
  'MELAKSANAKAN',
  'BERLAKU_BERSYARAT',
]);

const VALID_SCOPES = new Set(['penuh', 'parsial', 'referensi']);

function normalizeRelation(raw) {
  const val = String(raw || '').toUpperCase().trim().replace(/\s+/g, '_');
  if (VALID_RELATIONS.has(val)) return val;
  if (val.includes('CABUT') && val.includes('SEBAGIAN')) return 'MENCABUT_SEBAGIAN';
  if (val.includes('CABUT')) return 'MENCABUT';
  if (val.includes('UBAH')) return 'MENGUBAH';
  if (val.includes('LAKSAN')) return 'MELAKSANAKAN';
  return 'BERLAKU_BERSYARAT';
}

function normalizeScope(raw) {
  const val = String(raw || '').toLowerCase().trim();
  if (VALID_SCOPES.has(val)) return val;
  if (val.includes('parsial') || val.includes('sebagian')) return 'parsial';
  if (val.includes('penuh') || val.includes('full')) return 'penuh';
  return 'referensi';
}

/**
 * Convert raw Turso chunk row into the frontend `ChunkSource` schema.
 */
export function mapRowToChunkSource(row) {
  const driveFileId = row.effective_drive_id || row.drive_file_id || '';
  const detailUrl = row.effective_detail_url || row.detail_url || '';
  const rawPdfUrl = row.node_pdf_url || '';
  const pdfUrl =
    rawPdfUrl ||
    (driveFileId ? `https://drive.google.com/file/d/${driveFileId}/preview` : '');

  return {
    chunk_id: Number(row.chunk_uid),
    canonical_id: row.canonical_id || '',
    judul: row.judul || row.filename || row.canonical_id || 'Dokumen Peraturan',
    pasal: extractPasalLabel(row.text, row.pdf_page, row.chunk_idx),
    pdf_page: Number(row.pdf_page || 0),
    status_efektif: normalizeStatusEfektif(row.effective_status || row.status_efektif),
    drive_file_id: driveFileId,
    pdf_url: pdfUrl,
    detail_url: detailUrl,
    isi_teks: row.text || '',
  };
}

/**
 * Fuse ranked lists from Exact Entity, DiskANN Vector, and FTS5 using RRF,
 * applying recency boost and status penalty (except for explicitly requested entities).
 */
export function fuseWithRRF(
  { exactRows = [], vectorRows = [], ftsRows = [] },
  parsedQuery,
  limit = 8
) {
  const exactIds = new Set((parsedQuery?.entities || []).map((e) => e.canonical_id));
  const targetPasals = parsedQuery?.pasals || [];
  const byUid = new Map();

  function addList(rows, weight, sourceName) {
    rows.forEach((row, idx) => {
      const uid = Number(row.chunk_uid);
      if (!Number.isFinite(uid)) return;
      const contrib = weight / (RRF_K + idx + 1);
      const existing = byUid.get(uid);
      if (existing) {
        existing.score += contrib;
        existing.sources.add(sourceName);
      } else {
        byUid.set(uid, {
          row,
          score: contrib,
          sources: new Set([sourceName]),
        });
      }
    });
  }

  addList(exactRows, WEIGHT_EXACT, 'exact');
  addList(vectorRows, WEIGHT_VECTOR, 'vector');
  addList(ftsRows, WEIGHT_FTS, 'fts');

  const scored = [];
  for (const item of byUid.values()) {
    const row = item.row;
    const status = normalizeStatusEfektif(row.effective_status || row.status_efektif);
    const tahun = Number(row.tahun || 0);
    const isExplicitEntity = exactIds.has(row.canonical_id);

    let score = item.score;

    // Small recency boost so newer regulations rank higher on ties
    if (tahun >= 1945 && tahun <= 2100) {
      score += Math.max(0, (tahun - 1990) / 40) * 0.004;
    }

    // Boost exact Pasal match when user mentions a specific Pasal number
    if (targetPasals.length > 0 && row.text) {
      const textStr = String(row.text);
      for (const p of targetPasals) {
        const re = new RegExp(`\\bpasal\\s+${p}\\b`, 'i');
        if (re.test(textStr)) {
          score += 0.015;
          break;
        }
      }
    }

    // Apply legal status penalty unless user specifically asked about this regulation
    if (!isExplicitEntity) {
      if (status === 'dicabut') {
        score *= 0.55;
      } else if (status === 'diubah' || status === 'berlaku_sebagian') {
        score *= 0.88;
      }
    } else if (parsedQuery?.asksStatus) {
      // Keep explicitly queried regulations at the very top when asking validity status
      score *= 1.25;
    }

    scored.push({ row, score });
  }

  scored.sort((a, b) => b.score - a.score);

  // Soft diversity cap: max 3 chunks per canonical_id unless only 1 entity was explicitly requested
  const maxPerCanonical = exactIds.size === 1 ? 5 : 3;
  const perCanonical = new Map();
  const picked = [];
  const overflow = [];

  for (const entry of scored) {
    const cid = entry.row.canonical_id || `__${entry.row.chunk_uid}`;
    const count = perCanonical.get(cid) || 0;
    if (count < maxPerCanonical) {
      perCanonical.set(cid, count + 1);
      picked.push(entry.row);
    } else {
      overflow.push(entry.row);
    }
    if (picked.length >= limit) break;
  }

  while (picked.length < limit && overflow.length > 0) {
    picked.push(overflow.shift());
  }

  return picked;
}

/**
 * Call Cloudflare Workers AI (`@cf/baai/bge-m3`) to embed query text.
 * Returns float[] (length 1024) or null if AI binding is unavailable/fails.
 */
export async function embedQuery(env, query) {
  if (!env.AI || typeof env.AI.run !== 'function') {
    return null;
  }
  const model = env.CF_AI_EMBED_MODEL || '@cf/baai/bge-m3';
  try {
    const result = await env.AI.run(model, { text: [query] });
    const vec = result?.data?.[0];
    if (Array.isArray(vec) && vec.length > 0) {
      return vec;
    }
    return null;
  } catch (err) {
    console.warn('Embedding failed, continuing with FTS5/Exact only:', err?.message || err);
    return null;
  }
}

const CHUNK_SELECT_COLS = `
  c.chunk_uid, c.chunk_idx, c.canonical_id, c.jenis, c.nomor, c.tahun,
  c.kategori, c.judul, c.filename, c.status_efektif, c.is_boilerplate,
  c.pdf_page, c.drive_file_id, c.detail_url, c.text,
  COALESCE(NULLIF(c.drive_file_id, ''), rn.drive_file_id, '') AS effective_drive_id,
  COALESCE(NULLIF(c.detail_url, ''), rn.detail_url, '') AS effective_detail_url,
  COALESCE(rn.pdf_url, '') AS node_pdf_url,
  COALESCE(NULLIF(c.status_efektif, ''), rn.status_efektif, '') AS effective_status
`;

async function queryExactEntities(env, entities, pasals, options) {
  if (!entities || entities.length === 0) return [];
  const pasalHint = pasals && pasals.length > 0 ? `Pasal ${pasals[0]}` : '';

  const cidStatements = entities.slice(0, 4).map((entity) => ({
    sql: `
      SELECT ${CHUNK_SELECT_COLS}
      FROM chunks c
      LEFT JOIN reg_nodes rn ON rn.id = c.canonical_id
      WHERE c.canonical_id = ?
        AND c.is_boilerplate = 0
      ORDER BY
        CASE WHEN ? != '' AND c.text LIKE ? THEN 0 ELSE 1 END,
        c.chunk_idx ASC
      LIMIT 8
    `,
    args: [entity.canonical_id, pasalHint, pasalHint ? `%${pasalHint}%` : '%'],
  }));

  const cidBatch = await tursoPipeline(env, cidStatements, options);
  const foundIds = new Set(cidBatch.flat().map((r) => r.canonical_id));
  const missing = entities.slice(0, 4).filter((e) => !foundIds.has(e.canonical_id));

  if (missing.length === 0) {
    return cidBatch.flat();
  }

  // Index-backed fallback on (jenis, nomor, tahun) without UPPER() scan
  const entityStatements = missing.map((entity) => ({
    sql: `
      SELECT ${CHUNK_SELECT_COLS}
      FROM chunks c
      LEFT JOIN reg_nodes rn ON rn.id = c.canonical_id
      WHERE c.jenis = ? AND c.nomor = ? AND c.tahun = ?
        AND c.is_boilerplate = 0
      ORDER BY
        CASE WHEN ? != '' AND c.text LIKE ? THEN 0 ELSE 1 END,
        c.chunk_idx ASC
      LIMIT 8
    `,
    args: [
      entity.jenis,
      entity.nomor,
      entity.tahun,
      pasalHint,
      pasalHint ? `%${pasalHint}%` : '%',
    ],
  }));

  const entityBatch = await tursoPipeline(env, entityStatements, options);
  return [...cidBatch.flat(), ...entityBatch.flat()];
}

async function queryFts(env, ftsQuery, options) {
  if (!ftsQuery) return [];
  const sql = `
    SELECT ${CHUNK_SELECT_COLS}, f.fts_rank
    FROM (
      SELECT rowid, bm25(chunks_fts, 2.0, 1.0) AS fts_rank
      FROM chunks_fts
      WHERE chunks_fts MATCH ?
      ORDER BY fts_rank ASC
      LIMIT 35
    ) f
    JOIN chunks c ON c.chunk_uid = f.rowid
    LEFT JOIN reg_nodes rn ON rn.id = c.canonical_id
    WHERE c.is_boilerplate = 0
    ORDER BY f.fts_rank ASC
    LIMIT 25
  `;
  return tursoQuery(env, sql, [ftsQuery], options);
}

async function queryVector(env, embedding, options) {
  if (!embedding || !Array.isArray(embedding) || embedding.length === 0) {
    return [];
  }
  const vecJson = JSON.stringify(embedding);
  const sql = `
    SELECT ${CHUNK_SELECT_COLS},
           vector_distance_cos(c.embedding, vector32(?)) AS vec_dist
    FROM vector_top_k('idx_chunks_embedding', vector32(?), 45) AS vt
    JOIN chunks c ON c.chunk_uid = vt.id
    LEFT JOIN reg_nodes rn ON rn.id = c.canonical_id
    WHERE c.is_boilerplate = 0
    ORDER BY vec_dist ASC
    LIMIT 25
  `;
  return tursoQuery(env, sql, [vecJson, vecJson], options);
}

/**
 * Retrieve 1-hop and 2-hop regulation relations from `reg_edges`.
 */
export async function fetchRelationGraph(env, seedIds, options = {}) {
  const uniqueSeeds = Array.from(
    new Set((seedIds || []).filter((id) => typeof id === 'string' && id.trim()))
  ).slice(0, 8);

  if (uniqueSeeds.length === 0) return [];

  const placeholders = uniqueSeeds.map(() => '?').join(', ');
  const hop1Sql = `
    SELECT source, target, relation, scope, evidence
    FROM reg_edges
    WHERE source IN (${placeholders}) OR target IN (${placeholders})
    ORDER BY
      CASE relation
        WHEN 'MENCABUT' THEN 0
        WHEN 'MENCABUT_SEBAGIAN' THEN 1
        WHEN 'MENGUBAH' THEN 2
        WHEN 'MELAKSANAKAN' THEN 3
        ELSE 4
      END
    LIMIT 25
  `;

  const hop1Rows = await tursoQuery(
    env,
    hop1Sql,
    [...uniqueSeeds, ...uniqueSeeds],
    options
  );

  const edgeMap = new Map();
  const seedSet = new Set(uniqueSeeds);
  const hop2Seeds = new Set();

  for (const row of hop1Rows) {
    const relation = normalizeRelation(row.relation);
    const key = `${row.source}|${row.target}|${relation}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        source: row.source || '',
        target: row.target || '',
        relation,
        scope: normalizeScope(row.scope),
        evidence: row.evidence || '',
        depth: 1,
      });
    }
    if (row.source && !seedSet.has(row.source)) hop2Seeds.add(row.source);
    if (row.target && !seedSet.has(row.target)) hop2Seeds.add(row.target);
  }

  const hop2List = Array.from(hop2Seeds).slice(0, 8);
  if (hop2List.length > 0 && edgeMap.size < 30) {
    const ph2 = hop2List.map(() => '?').join(', ');
    const hop2Sql = `
      SELECT source, target, relation, scope, evidence
      FROM reg_edges
      WHERE source IN (${ph2}) OR target IN (${ph2})
      ORDER BY
        CASE relation
          WHEN 'MENCABUT' THEN 0
          WHEN 'MENCABUT_SEBAGIAN' THEN 1
          WHEN 'MENGUBAH' THEN 2
          WHEN 'MELAKSANAKAN' THEN 3
          ELSE 4
        END
      LIMIT 15
    `;
    const hop2Rows = await tursoQuery(
      env,
      hop2Sql,
      [...hop2List, ...hop2List],
      options
    );
    for (const row of hop2Rows) {
      const relation = normalizeRelation(row.relation);
      const key = `${row.source}|${row.target}|${relation}`;
      if (!edgeMap.has(key)) {
        edgeMap.set(key, {
          source: row.source || '',
          target: row.target || '',
          relation,
          scope: normalizeScope(row.scope),
          evidence: row.evidence || '',
          depth: 2,
        });
      }
    }
  }

  return Array.from(edgeMap.values()).slice(0, 20);
}

/**
 * Full Hybrid Graph-RAG retrieval pipeline for both `/api/chat` and `/api/search`.
 */
export async function retrieveContext(env, query, options = {}) {
  const limit = options.limit ?? 8;
  const parsed = parseLegalEntities(query);
  const ftsQuery = buildFtsQuery(query);

  // Start query embedding in parallel with exact + FTS5 queries
  const embedPromise = options.skipEmbedding ? Promise.resolve(null) : embedQuery(env, query);
  const exactPromise = queryExactEntities(env, parsed.entities, parsed.pasals, options);
  const ftsPromise = queryFts(env, ftsQuery, options);

  const [embedding, exactRes, ftsRes] = await Promise.all([
    embedPromise,
    exactPromise.catch((err) => {
      console.warn('Exact entity query failed:', err?.message || err);
      return [];
    }),
    ftsPromise.catch((err) => {
      console.warn('FTS5 query failed:', err?.message || err);
      return [];
    }),
  ]);

  let vectorRes = [];
  if (embedding) {
    try {
      vectorRes = await queryVector(env, embedding, options);
    } catch (err) {
      console.warn('DiskANN vector search failed:', err?.message || err);
    }
  }

  const fusedRows = fuseWithRRF(
    { exactRows: exactRes, vectorRows: vectorRes, ftsRows: ftsRes },
    parsed,
    limit
  );

  const sources = fusedRows.map(mapRowToChunkSource);

  const seedIds = [
    ...parsed.entities.map((e) => e.canonical_id),
    ...sources.map((s) => s.canonical_id),
  ];

  let graphEdges = [];
  try {
    graphEdges = await fetchRelationGraph(env, seedIds, options);
  } catch (err) {
    console.warn('Relation graph query failed:', err?.message || err);
  }

  return {
    sources,
    graphEdges,
    parsed,
    retrievalMeta: {
      exactHits: exactRes.length,
      ftsHits: ftsRes.length,
      vectorHits: vectorRes.length,
    },
  };
}

/**
 * Compute SHA-256 hex digest using Web Crypto API (supported in Cloudflare Workers & Node 20+).
 */
export async function computeCacheKey(query, useUrlContext = false) {
  const norm = normalizeQuery(query);
  const material = `v1|${useUrlContext ? 'web' : 'rag'}|${norm}`;
  const data = new TextEncoder().encode(material);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { hash, norm };
}

export async function readQaCache(env, queryHash, options = {}) {
  const ttlSeconds = Number(env.CACHE_TTL_SECONDS ?? 604800);
  try {
    const rows = await tursoQuery(
      env,
      `SELECT query_hash, answer, sources_json, graph_json, model_used, hit_count, updated_at
       FROM qa_cache
       WHERE query_hash = ?
       LIMIT 1`,
      [queryHash],
      options
    );
    if (!rows || rows.length === 0) return null;
    const row = rows[0];

    if (ttlSeconds > 0 && row.updated_at) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - Number(row.updated_at) > ttlSeconds) {
        return null;
      }
    }

    const sources = JSON.parse(row.sources_json || '[]');
    const graphEdges = JSON.parse(row.graph_json || '[]');

    return {
      answer: row.answer || '',
      sources: Array.isArray(sources) ? sources : [],
      graphEdges: Array.isArray(graphEdges) ? graphEdges : [],
      modelUsed: row.model_used || 'cache',
    };
  } catch (err) {
    console.warn('qa_cache read failed:', err?.message || err);
    return null;
  }
}

export async function bumpQaCacheHit(env, queryHash, options = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    await tursoQuery(
      env,
      `UPDATE qa_cache
       SET hit_count = hit_count + 1, updated_at = ?
       WHERE query_hash = ?`,
      [nowSec, queryHash],
      options
    );
  } catch (err) {
    console.warn('qa_cache hit bump failed:', err?.message || err);
  }
}

export async function writeQaCache(
  env,
  { queryHash, queryNorm, queryRaw, answer, sources, graphEdges, modelUsed },
  options = {}
) {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    await tursoQuery(
      env,
      `INSERT INTO qa_cache (
        query_hash, query_norm, query_raw, answer, sources_json, graph_json,
        model_used, hit_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(query_hash) DO UPDATE SET
        answer = excluded.answer,
        sources_json = excluded.sources_json,
        graph_json = excluded.graph_json,
        model_used = excluded.model_used,
        updated_at = excluded.updated_at`,
      [
        queryHash,
        queryNorm,
        String(queryRaw || '').slice(0, 600),
        answer,
        JSON.stringify(sources || []),
        JSON.stringify(graphEdges || []),
        modelUsed || 'unknown',
        nowSec,
        nowSec,
      ],
      options
    );
  } catch (err) {
    console.warn('qa_cache write failed:', err?.message || err);
  }
}
