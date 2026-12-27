/**
 * 3-Tier LLM Relay for JDIH ATR/BPN Smart Assistant:
 * - Tier 1: Gemini 3.5 Flash-Lite (`maxOutputTokens: 2048`, `temperature: 0.1`)
 * - Tier 2: Gemini 3.6 Flash (note: `gemini-3.5-flash` auto-routes to `gemini-3.6-flash`)
 * - Tier 3: Cloudflare Workers AI fallback model, then deterministic Turso excerpt summary
 */

const SYSTEM_INSTRUCTION = `Anda adalah Asisten Riset Hukum Pertanahan & Tata Ruang (JDIH Kementerian ATR/BPN).

Aturan wajib:
1. Jawab HANYA berdasarkan kutipan pasal dan relasi graf peraturan yang diberikan di dalam konteks (jangan mengarang nomor peraturan, nomor pasal, jangka waktu, atau status hukum yang tidak ada di konteks).
2. Jika suatu peraturan yang ditanyakan atau dirujuk berstatus **dicabut**, **diubah**, atau **berlaku_sebagian** (atau memiliki relasi MENCABUT / MENCABUT_SEBAGIAN / MENGUBAH di peta graf), WAJIB awali jawaban dengan paragraf **Peringatan Status Hukum:** yang menyebut peraturan pencabut/pengubahnya secara jelas.
3. Sertakan sitasi tegas dalam format: **Pasal X [Nama/Nomor Peraturan]** (Halaman Y).
4. Gunakan Bahasa Indonesia formal hukum yang ringkas, terstruktur (poin/subjudul Markdown), dan mudah dipindai.
5. Jika konteks belum cukup menjawab pertanyaan secara tuntas, sampaikan keterbatasan tersebut secara jujur dan rujuk pasal terdekat yang tersedia.`;

export function buildRagPrompt(query, sources, graphEdges) {
  const sourceBlocks = (sources || []).map((s, idx) => {
    const snippet = String(s.isi_teks || '').slice(0, 1800);
    return [
      `[SUMBER ${idx + 1}]`,
      `ID: ${s.canonical_id} | Judul: ${s.judul}`,
      `Pasal/Bagian: ${s.pasal} | Halaman: ${s.pdf_page} | Status: ${s.status_efektif}`,
      `Isi: ${snippet}`,
    ].join('\n');
  });

  const graphBlocks = (graphEdges || []).map((e) => {
    return `- ${e.source} --[${e.relation} | cakupan:${e.scope} | hop:${e.depth}]--> ${e.target}${e.evidence ? ` | Bukti: ${e.evidence}` : ''}`;
  });

  return [
    `PERTANYAAN PENGGUNA:\n${query}`,
    `\nKUTIPAN PASAL DARI KORPUS JDIH ATR/BPN (${sourceBlocks.length} sumber):\n${
      sourceBlocks.length > 0 ? sourceBlocks.join('\n\n') : '(Tidak ada kutipan yang cocok)'
    }`,
    `\nPETA RELASI PERATURAN (GRAF ${graphBlocks.length} relasi):\n${
      graphBlocks.length > 0 ? graphBlocks.join('\n') : '(Tidak ada relasi graf terkait)'
    }`,
    `\nSusun jawaban hukum bersitasi dalam format Markdown.`,
  ].join('\n');
}

function extractGeminiText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts || [];
  const textParts = parts
    .filter((p) => p && p.thought !== true && typeof p.text === 'string')
    .map((p) => p.text);
  return textParts.join('').trim();
}

async function callGeminiModel({
  apiKey,
  model,
  prompt,
  useUrlContext = false,
  fetchImpl = fetch,
  timeoutMs = 18000,
}) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const body = {
    system_instruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 2048,
    },
  };

  if (useUrlContext) {
    body.tools = [{ url_context: {} }];
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Gemini ${model} HTTP ${response.status}: ${errBody.slice(0, 220)}`);
    }

    const data = await response.json();
    const text = extractGeminiText(data);
    if (!text) {
      const reason = data?.candidates?.[0]?.finishReason || 'EMPTY';
      throw new Error(`Gemini ${model} mengembalikan respons kosong (${reason})`);
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export function buildExcerptFallbackAnswer(sources, graphEdges) {
  const lines = [];
  const revocationEdges = (graphEdges || []).filter(
    (e) =>
      e.relation === 'MENCABUT' ||
      e.relation === 'MENCABUT_SEBAGIAN' ||
      e.relation === 'MENGUBAH'
  );

  if (revocationEdges.length > 0) {
    const e = revocationEdges[0];
    lines.push(
      `**Peringatan Status Hukum:** Ditemukan relasi **${e.relation.replace(/_/g, ' ')}** dari **${e.source}** terhadap **${e.target}**${
        e.evidence ? ` (${e.evidence})` : ''
      }.`
    );
    lines.push('');
  }

  if (!sources || sources.length === 0) {
    lines.push(
      'Maaf, layanan perangkum AI sedang tidak tersedia dan tidak ditemukan pasal yang cocok pada korpus untuk pertanyaan ini.'
    );
    return lines.join('\n');
  }

  lines.push(
    '> *Catatan: Layanan perangkum AI sedang mencapai batas kuota; berikut kutipan langsung pasal paling relevan dari database JDIH ATR/BPN.*'
  );
  lines.push('');

  for (const s of sources.slice(0, 4)) {
    const excerpt = String(s.isi_teks || '').replace(/\s+/g, ' ').slice(0, 420);
    lines.push(
      `- **${s.pasal} ${s.canonical_id}** (Halaman ${s.pdf_page}, Status: \`${s.status_efektif}\`) — *${s.judul}*\n  > "${excerpt}${
        String(s.isi_teks || '').length > 420 ? '…' : ''
      }"`
    );
  }

  return lines.join('\n');
}

/**
 * Run 3-tier LLM generation relay.
 * Returns `{ answer, modelUsed, cacheable }`.
 */
export async function generateLegalAnswer(
  env,
  { query, sources, graphEdges, useUrlContext = false },
  options = {}
) {
  const fetchImpl = options.fetchImpl || fetch;
  const prompt = buildRagPrompt(query, sources, graphEdges);

  const primaryModel = env.GEMINI_MODEL_PRIMARY || 'gemini-3.5-flash-lite';
  const fallbackModel = env.GEMINI_MODEL_FALLBACK || 'gemini-3.6-flash';
  const cfModel = env.CF_AI_FALLBACK_MODEL || '@cf/meta/llama-3.1-8b-instruct';

  // Tier 1 & Tier 2: Gemini API
  if (env.GEMINI_API_KEY) {
    for (const model of [primaryModel, fallbackModel]) {
      try {
        const answer = await callGeminiModel({
          apiKey: env.GEMINI_API_KEY,
          model,
          prompt,
          useUrlContext,
          fetchImpl,
        });
        return { answer, modelUsed: model, cacheable: true };
      } catch (err) {
        console.warn(`Relay tier failed (${model}):`, err?.message || err);
      }
    }
  }

  // Tier 3a: Cloudflare Workers AI fallback LLM
  if (env.AI && typeof env.AI.run === 'function') {
    try {
      const result = await env.AI.run(cfModel, {
        messages: [
          { role: 'system', content: SYSTEM_INSTRUCTION },
          { role: 'user', content: prompt },
        ],
        max_tokens: 1024,
        temperature: 0.1,
      });
      const text = (result?.response || result?.text || '').trim();
      if (text) {
        return { answer: text, modelUsed: cfModel, cacheable: true };
      }
    } catch (err) {
      console.warn(`Workers AI fallback failed (${cfModel}):`, err?.message || err);
    }
  }

  // Tier 3b: Deterministic Turso excerpt + graph fallback (do not cache)
  return {
    answer: buildExcerptFallbackAnswer(sources, graphEdges),
    modelUsed: 'turso-excerpt-fallback',
    cacheable: false,
  };
}
