/**
 * Lightweight Turso (libSQL) HTTP Pipeline v2 client for Cloudflare Workers.
 * Converts `libsql://` URLs to `https://.../v2/pipeline` with zero npm dependencies.
 */

export function normalizeTursoEndpoint(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('TURSO_DB_URL belum dikonfigurasi.');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('TURSO_DB_URL kosong.');
  }
  const httpsUrl = trimmed.replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(httpsUrl)) {
    throw new Error('Format TURSO_DB_URL tidak valid (harus libsql:// atau https://).');
  }
  if (httpsUrl.endsWith('/v2/pipeline')) {
    return httpsUrl;
  }
  return `${httpsUrl}/v2/pipeline`;
}

export function encodeTursoArg(value) {
  if (value === null || value === undefined) {
    return { type: 'null' };
  }
  if (typeof value === 'boolean') {
    return { type: 'integer', value: value ? '1' : '0' };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return { type: 'null' };
    }
    if (Number.isInteger(value)) {
      return { type: 'integer', value: String(value) };
    }
    return { type: 'float', value };
  }
  return { type: 'text', value: String(value) };
}

export function decodeTursoCell(cell) {
  if (!cell || cell.type === 'null') {
    return null;
  }
  if (cell.type === 'integer') {
    return Number(cell.value);
  }
  if (cell.type === 'float') {
    return Number(cell.value);
  }
  if (cell.type === 'blob') {
    return cell.base64 ?? null;
  }
  return cell.value ?? null;
}

function parseResultSet(resultObj) {
  if (!resultObj || !resultObj.cols || !resultObj.rows) {
    return [];
  }
  const colNames = resultObj.cols.map((col) => col.name);
  return resultObj.rows.map((row) => {
    const record = {};
    for (let i = 0; i < colNames.length; i += 1) {
      record[colNames[i]] = decodeTursoCell(row[i]);
    }
    return record;
  });
}

/**
 * Execute one or more SQL statements in a single Turso HTTP pipeline batch.
 * @param {object} env - Worker environment bindings
 * @param {Array<{sql: string, args?: Array<any>}>} statements
 * @param {{fetchImpl?: typeof fetch, timeoutMs?: number}} [options]
 * @returns {Promise<Array<Array<Record<string, any>>>>}
 */
export async function tursoPipeline(env, statements, options = {}) {
  if (!Array.isArray(statements) || statements.length === 0) {
    return [];
  }
  const endpoint = normalizeTursoEndpoint(env.TURSO_DB_URL);
  const token = env.TURSO_TOKEN;
  if (!token) {
    throw new Error('TURSO_TOKEN belum dikonfigurasi.');
  }

  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs ?? 12000;

  const requests = statements.map((stmt) => ({
    type: 'execute',
    stmt: {
      sql: stmt.sql,
      args: (stmt.args || []).map(encodeTursoArg),
    },
  }));
  requests.push({ type: 'close' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Turso HTTP ${response.status}: ${errText.slice(0, 300)}`);
    }

    const payload = await response.json();
    const results = payload?.results || [];
    const output = [];

    for (let i = 0; i < statements.length; i += 1) {
      const item = results[i];
      if (!item) {
        output.push([]);
        continue;
      }
      if (item.type === 'error') {
        const msg = item.error?.message || 'Kesalahan eksekusi SQL Turso';
        throw new Error(`Turso SQL error: ${msg}`);
      }
      output.push(parseResultSet(item.response?.result));
    }

    return output;
  } finally {
    clearTimeout(timer);
  }
}

export async function tursoQuery(env, sql, args = [], options = {}) {
  const [rows] = await tursoPipeline(env, [{ sql, args }], options);
  return rows || [];
}
