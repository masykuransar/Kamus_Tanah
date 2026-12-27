{
  "project": "Kamus Tanah - Asisten Hukum Pertanahan ATR/BPN",
  "version": "1.0.0",
  "frontend_url": "https://kamus-tanah.masykuransar.workers.dev",
  "api_base_url": "https://jdih-rag-api.masykuransar.workers.dev",
  "cors_enabled": true,
  "endpoints": {
    "health": {
      "method": "GET",
      "path": "/health",
      "full_url": "https://jdih-rag-api.masykuransar.workers.dev/health",
      "description": "Cek status server, binding Workers AI, Turso, dan jumlah data (chunks, reg_nodes, reg_edges)."
    },
    "search": {
      "method": "POST",
      "path": "/api/search",
      "full_url": "https://jdih-rag-api.masykuransar.workers.dev/api/search",
      "headers": {
        "Content-Type": "application/json"
      },
      "request_body": {
        "query": "string (wajib)",
        "limit": "number (opsional, default 6, maks 12)"
      },
      "response_fields": [
        "query",
        "detected_entities",
        "sources",
        "graph",
        "metrics"
      ]
    },
    "chat": {
      "method": "POST",
      "path": "/api/chat",
      "full_url": "https://jdih-rag-api.masykuransar.workers.dev/api/chat",
      "headers": {
        "Content-Type": "application/json"
      },
      "request_body": {
        "query": "string (wajib)",
        "limit": "number (opsional, default 6, maks 12)"
      },
      "response_fields": [
        "query",
        "answer",
        "model",
        "detected_entities",
        "sources",
        "graph",
        "metrics"
      ]
    },
    "pdf": {
      "method": "GET",
      "path": "/api/pdf",
      "full_url": "https://jdih-rag-api.masykuransar.workers.dev/api/pdf?id=<drive_file_id>",
      "description": "Redirect (302) ke pratinjau Google Drive untuk dokumen regulasi."
    }
  },
  "data_schema": {
    "source_item": {
      "chunk_uid": "number | string",
      "canonical_id": "string (contoh: PP:18:2021)",
      "judul": "string",
      "status_efektif": "string (BERLAKU | DIUBAH | DICABUT)",
      "pdf_page": "number | string",
      "drive_file_id": "string",
      "detail_url": "string",
      "text": "string",
      "score": "number",
      "matched_by": "string[] (vector | fts5 | entity)"
    },
    "graph_edge": {
      "source": "string",
      "target": "string",
      "relation": "MENCABUT | MENCABUT_SEBAGIAN | MENGUBAH | MELAKSANAKAN",
      "scope": "string"
    }
  },
  "env_vars": {
    "VITE_API_BASE_URL": "https://jdih-rag-api.masykuransar.workers.dev"
  },
  "stack": {
    "database": "Turso (libsql) - 46.476 chunks, 1.536 reg_nodes, 5.340 reg_edges",
    "embeddings": "@cf/baai/bge-m3 (Cloudflare Workers AI)",
    "llm_relay": [
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "@cf/meta/llama-3.1-8b-instruct"
    ]
  }
}