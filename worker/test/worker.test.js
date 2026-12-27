import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeTursoEndpoint,
  encodeTursoArg,
  decodeTursoCell,
} from '../src/lib/turso.js';
import {
  parseLegalEntities,
  buildFtsQuery,
  extractPasalLabel,
  normalizeStatusEfektif,
} from '../src/lib/router.js';
import { fuseWithRRF, computeCacheKey } from '../src/lib/rag.js';
import { isAllowedPdfUrl } from '../src/lib/pdf.js';
import { handleRequest } from '../src/index.js';

function makeTursoResponse(resultSets) {
  return new Response(
    JSON.stringify({
      results: [
        ...resultSets.map((rs) => ({
          type: 'ok',
          response: {
            type: 'execute',
            result: {
              cols: rs.cols.map((name) => ({ name })),
              rows: rs.rows,
            },
          },
        })),
        { type: 'ok', response: { type: 'close' } },
      ],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

test('normalizeTursoEndpoint converts libsql:// to https:///v2/pipeline', () => {
  assert.equal(
    normalizeTursoEndpoint('libsql://jdih-atr-bpn-masykuransar.aws-ap-southeast-1.turso.io'),
    'https://jdih-atr-bpn-masykuransar.aws-ap-southeast-1.turso.io/v2/pipeline'
  );
  assert.equal(
    normalizeTursoEndpoint('https://db.turso.io/v2/pipeline/'),
    'https://db.turso.io/v2/pipeline'
  );
  assert.throws(() => normalizeTursoEndpoint(''));
});

test('Turso arg encoding and cell decoding round-trip types', () => {
  assert.deepEqual(encodeTursoArg(null), { type: 'null' });
  assert.deepEqual(encodeTursoArg(true), { type: 'integer', value: '1' });
  assert.deepEqual(encodeTursoArg(42), { type: 'integer', value: '42' });
  assert.deepEqual(encodeTursoArg(3.14), { type: 'float', value: 3.14 });
  assert.deepEqual(encodeTursoArg('PP:18:2021'), { type: 'text', value: 'PP:18:2021' });

  assert.equal(decodeTursoCell({ type: 'null' }), null);
  assert.equal(decodeTursoCell({ type: 'integer', value: '123' }), 123);
  assert.equal(decodeTursoCell({ type: 'float', value: 0.99 }), 0.99);
  assert.equal(decodeTursoCell({ type: 'text', value: 'Pasal 10' }), 'Pasal 10');
});

test('parseLegalEntities detects PP, Permen ATR/BPN, canonical IDs, and Pasal', () => {
  const res1 = parseLegalEntities('Syarat dan jangka waktu HGB di atas HPL menurut PP 18/2021 Pasal 37');
  assert.deepEqual(res1.entities, [
    { canonical_id: 'PP:18:2021', jenis: 'PP', nomor: '18', tahun: 2021 },
  ]);
  assert.deepEqual(res1.pasals, ['37']);
  assert.equal(res1.asksStatus, false);

  const res2 = parseLegalEntities('Apakah Permen ATR/BPN Nomor 2 Tahun 2015 masih berlaku?');
  assert.deepEqual(res2.entities, [
    { canonical_id: 'PERMEN_ATR:2:2015', jenis: 'PERMEN_ATR', nomor: '2', tahun: 2015 },
  ]);
  assert.equal(res2.asksStatus, true);

  const res3 = parseLegalEntities('Relasi PERMEN_ATR:18:2021 dengan PP Nomor 18 Tahun 2021');
  assert.deepEqual(
    res3.entities.map((e) => e.canonical_id),
    ['PERMEN_ATR:18:2021', 'PP:18:2021']
  );
});

test('buildFtsQuery strips stopwords & unsafe syntax characters', () => {
  const fts = buildFtsQuery('Apakah PP 18/2021 (HGB) di atas HPL masih berlaku?');
  assert.equal(fts, '"pp" OR "18" OR "2021" OR "hgb" OR "hpl" OR "berlaku"');
  assert.equal(buildFtsQuery('yang dan di ke'), null);
});

test('extractPasalLabel and normalizeStatusEfektif handle real schema formats', () => {
  assert.equal(extractPasalLabel('(1) Dalam Pasal 37 ayat (1) diatur...', 28, 5), 'Pasal 37 ayat (1)');
  assert.equal(extractPasalLabel('BAB IV Ketentuan Umum', 3, 1), 'BAB IV');
  assert.equal(extractPasalLabel('Teks tanpa nomor pasal', 12, 0), 'Halaman 12');

  assert.equal(normalizeStatusEfektif('berlaku'), 'berlaku');
  assert.equal(normalizeStatusEfektif('DICABUT'), 'dicabut');
  assert.equal(normalizeStatusEfektif('Berlaku Sebagian'), 'berlaku_sebagian');
  assert.equal(normalizeStatusEfektif('unknown'), 'perlu_verifikasi');
});

test('fuseWithRRF penalizes dicabut unless explicitly requested', () => {
  const revokedRow = {
    chunk_uid: 1,
    canonical_id: 'PP:40:1996',
    tahun: 1996,
    status_efektif: 'dicabut',
    text: 'Ketentuan HGB lama',
  };
  const activeRow = {
    chunk_uid: 2,
    canonical_id: 'PP:18:2021',
    tahun: 2021,
    status_efektif: 'berlaku',
    text: 'Ketentuan HGB baru Pasal 37',
  };

  const generic = fuseWithRRF(
    { vectorRows: [revokedRow, activeRow], ftsRows: [] },
    parseLegalEntities('jangka waktu HGB'),
    2
  );
  assert.equal(generic[0].canonical_id, 'PP:18:2021');

  const explicit = fuseWithRRF(
    { exactRows: [revokedRow], vectorRows: [activeRow], ftsRows: [] },
    parseLegalEntities('Apakah PP 40/1996 masih berlaku?'),
    2
  );
  assert.equal(explicit[0].canonical_id, 'PP:40:1996');
});

test('isAllowedPdfUrl blocks SSRF and suffix spoofing', () => {
  assert.equal(isAllowedPdfUrl('https://jdih.atrbpn.go.id/uploads/doc.pdf'), true);
  assert.equal(isAllowedPdfUrl('https://drive.google.com/uc?export=download&id=abc'), true);
  assert.equal(isAllowedPdfUrl('https://lh3.googleusercontent.com/file'), true);
  assert.equal(isAllowedPdfUrl('https://evilgoogleusercontent.com/file'), false);
  assert.equal(isAllowedPdfUrl('http://jdih.atrbpn.go.id/doc.pdf'), false);
  assert.equal(isAllowedPdfUrl('https://169.254.169.254/latest/meta-data'), false);
});

test('computeCacheKey separates web-verified vs rag-only queries', async () => {
  const k1 = await computeCacheKey('Apakah PP 18/2021 berlaku?', false);
  const k2 = await computeCacheKey('  apakah pp 18/2021 berlaku  ', false);
  const k3 = await computeCacheKey('Apakah PP 18/2021 berlaku?', true);
  assert.equal(k1.hash, k2.hash);
  assert.notEqual(k1.hash, k3.hash);
});

test('Worker routes: /health, CORS OPTIONS, /api/chat cache hit, and /api/chat LLM relay', async () => {
  const env = {
    TURSO_DB_URL: 'libsql://example.turso.io',
    TURSO_TOKEN: 'dummy-token',
    GEMINI_API_KEY: 'dummy-gemini-key',
    ALLOWED_ORIGINS: 'https://kamus-tanah.pages.dev',
    GEMINI_MODEL_PRIMARY: 'gemini-3.5-flash-lite',
    GEMINI_MODEL_FALLBACK: 'gemini-3.6-flash',
    CF_AI_FALLBACK_MODEL: '@cf/meta/llama-3.1-8b-instruct',
    CACHE_TTL_SECONDS: '3600',
    AI: {
      async run() {
        return { data: [Array(8).fill(0.1)] };
      },
    },
  };

  // 1. OPTIONS preflight
  const optRes = await handleRequest(
    new Request('https://worker.example/api/chat', {
      method: 'OPTIONS',
      headers: { Origin: 'https://kamus-tanah.pages.dev' },
    }),
    env
  );
  assert.equal(optRes.status, 204);
  assert.equal(optRes.headers.get('Access-Control-Allow-Origin'), 'https://kamus-tanah.pages.dev');

  // 2. /health
  const healthRes = await handleRequest(new Request('https://worker.example/health'), env);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);

  // 3. /api/chat cache HIT
  const nowSec = Math.floor(Date.now() / 1000);
  const mockCacheFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    const sql = body.requests[0].stmt.sql;
    if (sql.includes('FROM qa_cache')) {
      return makeTursoResponse([
        {
          cols: ['query_hash', 'answer', 'sources_json', 'graph_json', 'model_used', 'hit_count', 'updated_at'],
          rows: [[
            { type: 'text', value: 'hash' },
            { type: 'text', value: 'Jawaban dari cache.' },
            { type: 'text', value: '[]' },
            { type: 'text', value: '[]' },
            { type: 'text', value: 'gemini-3.5-flash-lite' },
            { type: 'integer', value: '3' },
            { type: 'integer', value: String(nowSec) },
          ]],
        },
      ]);
    }
    return makeTursoResponse([{ cols: [], rows: [] }]);
  };

  const hitRes = await handleRequest(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Apa itu HPL?' }),
    }),
    env,
    null,
    { fetchImpl: mockCacheFetch }
  );
  assert.equal(hitRes.status, 200);
  assert.equal(hitRes.headers.get('X-Cache'), 'HIT');
  const hitJson = await hitRes.json();
  assert.equal(hitJson.answer, 'Jawaban dari cache.');
  assert.equal(hitJson.meta.cached, true);

  // 4. /api/chat cache MISS -> relay from primary 429 to fallback Gemini 3.6 Flash
  const geminiCalls = [];
  const mockRelayFetch = async (url, init) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      geminiCalls.push(String(url));
      if (String(url).includes('gemini-3.5-flash-lite')) {
        return new Response('quota exceeded', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  { thought: true, text: 'Internal thinking...' },
                  { text: '**Peringatan Status Hukum:** Permen ATR 2/2015 telah dicabut.' },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = JSON.parse(init.body);
    const sql = body.requests[0].stmt.sql;
    if (sql.includes('FROM qa_cache')) {
      return makeTursoResponse([{ cols: [], rows: [] }]);
    }
    if (sql.includes('FROM reg_edges')) {
      return makeTursoResponse([
        {
          cols: ['source', 'target', 'relation', 'scope', 'evidence'],
          rows: [[
            { type: 'text', value: 'PERMEN_ATR:17:2015' },
            { type: 'text', value: 'PERMEN_ATR:2:2015' },
            { type: 'text', value: 'MENCABUT' },
            { type: 'text', value: 'penuh' },
            { type: 'text', value: 'Pasal 10 mencabut Permen ATR 2/2015.' },
          ]],
        },
      ]);
    }
    if (sql.includes('INSERT INTO qa_cache')) {
      return makeTursoResponse([{ cols: [], rows: [] }]);
    }
    return makeTursoResponse([
      {
        cols: [
          'chunk_uid', 'chunk_idx', 'canonical_id', 'jenis', 'nomor', 'tahun',
          'kategori', 'judul', 'filename', 'status_efektif', 'is_boilerplate',
          'pdf_page', 'drive_file_id', 'detail_url', 'text',
          'effective_drive_id', 'effective_detail_url', 'node_pdf_url', 'effective_status',
        ],
        rows: [[
          { type: 'integer', value: '1024' },
          { type: 'integer', value: '0' },
          { type: 'text', value: 'PERMEN_ATR:2:2015' },
          { type: 'text', value: 'PERMEN_ATR' },
          { type: 'text', value: '2' },
          { type: 'integer', value: '2015' },
          { type: 'text', value: 'PERMEN' },
          { type: 'text', value: 'Permen ATR/BPN Nomor 2 Tahun 2015' },
          { type: 'text', value: 'permen2_2015.pdf' },
          { type: 'text', value: 'dicabut' },
          { type: 'integer', value: '0' },
          { type: 'integer', value: '6' },
          { type: 'text', value: 'drive123' },
          { type: 'text', value: 'https://jdih.atrbpn.go.id/peraturan/detail/295' },
          { type: 'text', value: 'Pasal 10 ketentuan lama' },
          { type: 'text', value: 'drive123' },
          { type: 'text', value: 'https://jdih.atrbpn.go.id/peraturan/detail/295' },
          { type: 'text', value: '' },
          { type: 'text', value: 'dicabut' },
        ]],
      },
    ]);
  };

  const missRes = await handleRequest(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Apakah Permen ATR/BPN Nomor 2 Tahun 2015 masih berlaku?' }),
    }),
    env,
    null,
    { fetchImpl: mockRelayFetch }
  );
  assert.equal(missRes.status, 200);
  assert.equal(missRes.headers.get('X-Cache'), 'MISS');
  const missJson = await missRes.json();
  assert.equal(missJson.meta.modelUsed, 'gemini-3.6-flash');
  assert.ok(!missJson.answer.includes('Internal thinking'));
  assert.equal(missJson.sources[0].chunk_id, 1024);
  assert.equal(missJson.sources[0].pasal, 'Pasal 10');
  assert.equal(missJson.graphEdges[0].relation, 'MENCABUT');
  assert.equal(geminiCalls.length, 2);
});

test('Worker /api/pdf returns PDF bytes or Drive iframe fallback', async () => {
  const env = {
    TURSO_DB_URL: 'libsql://example.turso.io',
    TURSO_TOKEN: 'dummy-token',
    ALLOWED_ORIGINS: '*',
  };

  const mockPdfFetch = async (url) => {
    if (String(url).includes('v2/pipeline')) {
      return makeTursoResponse([
        {
          cols: ['chunk_uid', 'canonical_id', 'judul', 'drive_file_id', 'pdf_url', 'detail_url'],
          rows: [[
            { type: 'integer', value: '4108' },
            { type: 'text', value: 'PP:18:2021' },
            { type: 'text', value: 'PP Nomor 18 Tahun 2021' },
            { type: 'text', value: 'abcXYZ' },
            { type: 'text', value: '' },
            { type: 'text', value: 'https://jdih.atrbpn.go.id/peraturan/detail/1064' },
          ]],
        },
      ]);
    }
    // Simulate Google Drive returning HTML interstitial instead of PDF
    return new Response('<html>virus scan warning</html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  };

  const res = await handleRequest(
    new Request('https://worker.example/api/pdf?chunk_id=4108'),
    env,
    null,
    { fetchImpl: mockPdfFetch }
  );
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.fallback_mode, 'iframe');
  assert.equal(json.drive_preview_url, 'https://drive.google.com/file/d/abcXYZ/preview');
});
