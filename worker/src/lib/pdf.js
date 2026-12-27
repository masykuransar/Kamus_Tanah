/**
 * Drive-First + Web-Fallback PDF proxy with Cloudflare Edge Cache & SSRF host allowlist.
 */

import { tursoQuery } from './turso.js';

const ALLOWED_EXACT_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'googleusercontent.com',
]);

const ALLOWED_DOMAIN_SUFFIXES = [
  '.go.id',
  '.googleusercontent.com',
];

export function isAllowedPdfUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_EXACT_HOSTS.has(host)) return true;
    return ALLOWED_DOMAIN_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

function isPdfBytes(buf) {
  if (!buf || buf.byteLength < 4) return false;
  const view = new Uint8Array(buf, 0, 4);
  // "%PDF"
  return view[0] === 0x25 && view[1] === 0x50 && view[2] === 0x44 && view[3] === 0x46;
}

async function fetchPdfStream(url, fetchImpl = fetch, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'application/pdf, application/octet-stream;q=0.9, */*;q=0.5',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const buf = await res.arrayBuffer();

    if (contentType.includes('application/pdf') || isPdfBytes(buf)) {
      return buf;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolve PDF bytes or Drive iframe fallback for a given `chunk_id`.
 * Returns either `{ kind: 'pdf', buffer }` or `{ kind: 'iframe', drivePreviewUrl, detailUrl }`
 * or `{ kind: 'not_found', detailUrl }`.
 */
export async function resolvePdfForChunk(env, chunkId, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const rows = await tursoQuery(
    env,
    `SELECT c.chunk_uid, c.canonical_id, c.judul,
            COALESCE(NULLIF(c.drive_file_id, ''), rn.drive_file_id, '') AS drive_file_id,
            COALESCE(rn.pdf_url, '') AS pdf_url,
            COALESCE(NULLIF(c.detail_url, ''), rn.detail_url, '') AS detail_url
     FROM chunks c
     LEFT JOIN reg_nodes rn ON rn.id = c.canonical_id
     WHERE c.chunk_uid = ?
     LIMIT 1`,
    [chunkId],
    options
  );

  if (!rows || rows.length === 0) {
    return { kind: 'not_found', detailUrl: '' };
  }

  const row = rows[0];
  const driveFileId = String(row.drive_file_id || '').trim();
  const pdfUrl = String(row.pdf_url || '').trim();
  const detailUrl = String(row.detail_url || '').trim();

  // 1. Drive-First strategy
  if (driveFileId) {
    const driveDownloadUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(
      driveFileId
    )}`;
    const buf = await fetchPdfStream(driveDownloadUrl, fetchImpl);
    if (buf) {
      return { kind: 'pdf', buffer: buf, detailUrl };
    }
    // Fallback to Google Drive preview iframe when direct download hits HTML warning or fails
    return {
      kind: 'iframe',
      drivePreviewUrl: `https://drive.google.com/file/d/${encodeURIComponent(
        driveFileId
      )}/preview`,
      detailUrl,
    };
  }

  // 2. Direct official PDF URL fallback (with SSRF allowlist)
  if (pdfUrl && isAllowedPdfUrl(pdfUrl)) {
    const buf = await fetchPdfStream(pdfUrl, fetchImpl);
    if (buf) {
      return { kind: 'pdf', buffer: buf, detailUrl };
    }
  }

  return { kind: 'not_found', detailUrl };
}
