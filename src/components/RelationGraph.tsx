import React, { useMemo, useState } from 'react';
import { ArrowRight, FileText, GitBranch } from 'lucide-react';
import {
  RELATION_META,
  type ChunkSource,
  type GraphEdge,
} from '../types/jdih';

interface RelationGraphProps {
  edges: GraphEdge[];
  sources: ChunkSource[];
  onSelectSource?: (source: ChunkSource) => void;
}

interface LayoutNode {
  id: string;
  col: number;
  x: number;
  y: number;
}

export const RelationGraph: React.FC<RelationGraphProps> = ({
  edges,
  sources,
  onSelectSource,
}) => {
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number>(0);

  const sourceByCanonical = useMemo(() => {
    const map = new Map<string, ChunkSource>();
    for (const s of sources) {
      if (!map.has(s.canonical_id)) {
        map.set(s.canonical_id, s);
      }
    }
    return map;
  }, [sources]);

  const graphLayout = useMemo(() => {
    if (edges.length === 0) {
      return { nodes: [] as LayoutNode[], width: 560, height: 140 };
    }

    // Assign column indices based on directed flow (0 = root/source, 1 = 1-hop target, 2 = 2-hop target)
    const colMap = new Map<string, number>();

    for (const edge of edges) {
      const depth = edge.depth ?? 1;
      const srcCol = depth <= 1 ? 0 : 1;
      const tgtCol = depth <= 1 ? 1 : 2;
      if (!colMap.has(edge.source)) {
        colMap.set(edge.source, srcCol);
      }
      const existingTgt = colMap.get(edge.target);
      if (existingTgt === undefined || existingTgt < tgtCol) {
        colMap.set(edge.target, tgtCol);
      }
    }

    // Group nodes by column
    const cols = new Map<number, string[]>();
    for (const [id, col] of colMap.entries()) {
      const list = cols.get(col) || [];
      list.push(id);
      cols.set(col, list);
    }

    const sortedColKeys = Array.from(cols.keys()).sort((a, b) => a - b);
    const colCount = Math.max(sortedColKeys.length, 2);
    const maxRows = Math.max(
      ...Array.from(cols.values()).map((list) => list.length),
      1
    );

    const nodeW = 164;
    const nodeH = 44;
    const colGap = colCount >= 3 ? 215 : 270;
    const rowGap = 76;
    const padX = 24;
    const padY = 26;

    const width = padX * 2 + (colCount - 1) * colGap + nodeW;
    const height = Math.max(120, padY * 2 + (maxRows - 1) * rowGap + nodeH);

    const nodes: LayoutNode[] = [];
    sortedColKeys.forEach((colKey, visualColIdx) => {
      const ids = cols.get(colKey) || [];
      const totalColHeight = (ids.length - 1) * rowGap + nodeH;
      const startY = (height - totalColHeight) / 2;

      ids.forEach((id, rowIdx) => {
        nodes.push({
          id,
          col: visualColIdx,
          x: padX + visualColIdx * colGap,
          y: startY + rowIdx * rowGap,
        });
      });
    });

    return { nodes, width, height, nodeW, nodeH };
  }, [edges]);

  if (edges.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
        Belum ada relasi pencabutan, perubahan, atau pelaksanaan antar peraturan pada hasil ini.
      </div>
    );
  }

  const safeSelectedIdx =
    selectedEdgeIdx < edges.length ? selectedEdgeIdx : 0;
  const activeEdge = edges[safeSelectedIdx];
  const nodeMap = new Map(graphLayout.nodes.map((n) => [n.id, n]));
  const nodeW = graphLayout.nodeW || 164;
  const nodeH = graphLayout.nodeH || 44;

  const handleNodeClick = (canonicalId: string) => {
    const linkedSource = sourceByCanonical.get(canonicalId);
    if (linkedSource && onSelectSource) {
      onSelectSource(linkedSource);
    }
    const matchingEdgeIdx = edges.findIndex(
      (e) => e.source === canonicalId || e.target === canonicalId
    );
    if (matchingEdgeIdx >= 0) {
      setSelectedEdgeIdx(matchingEdgeIdx);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Interactive SVG Graph Canvas */}
      <div className="border-b border-slate-200 bg-[#F8FAFC] px-3 py-3 overflow-x-auto">
        <div className="mb-2 flex items-center justify-between gap-2 px-1 text-[11.5px] text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <GitBranch className="h-3.5 w-3.5 text-[#0F2C59]" aria-hidden="true" />
            <span>Peta Relasi Peraturan</span>
          </span>
          <span className="tabular-nums">
            {edges.length} relasi ditemukan
          </span>
        </div>

        <svg
          viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
          className="h-auto w-full min-w-[460px]"
          role="img"
          aria-label="Diagram relasi antar peraturan perundang-undangan"
        >
          <defs>
            {Object.entries(RELATION_META).map(([key, meta]) => (
              <marker
                key={key}
                id={`arrow-${key}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill={meta.color} />
              </marker>
            ))}
            <marker
              id="arrow-DEFAULT"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
            </marker>
          </defs>

          {/* Directed Edges */}
          {edges.map((edge, idx) => {
            const src = nodeMap.get(edge.source);
            const tgt = nodeMap.get(edge.target);
            if (!src || !tgt) return null;

            const knownMeta = RELATION_META[edge.relation];
            const meta = knownMeta || {
              label: edge.relation,
              color: '#475569',
            };
            const markerId = knownMeta ? `arrow-${edge.relation}` : 'arrow-DEFAULT';
            const isSelected = idx === safeSelectedIdx;
            const depth = edge.depth ?? 1;

            const x1 = src.x + nodeW;
            const y1 = src.y + nodeH / 2;
            const x2 = tgt.x - 4;
            const y2 = tgt.y + nodeH / 2;
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            const pathD =
              Math.abs(y1 - y2) < 4
                ? `M ${x1} ${y1} L ${x2} ${y2}`
                : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;

            return (
              <g
                key={`${edge.source}-${edge.target}-${edge.relation}-${idx}`}
                onClick={() => setSelectedEdgeIdx(idx)}
                className="cursor-pointer"
              >
                <path
                  d={pathD}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth={isSelected ? 2.2 : 1.4}
                  strokeDasharray={depth > 1 ? '5 4' : undefined}
                  opacity={isSelected ? 1 : 0.65}
                  markerEnd={`url(#${markerId})`}
                />
                <rect
                  x={midX - 48}
                  y={midY - 11}
                  width={96}
                  height={20}
                  rx={4}
                  fill="#FFFFFF"
                  stroke={isSelected ? meta.color : '#E2E8F0'}
                  strokeWidth={isSelected ? 1.2 : 1}
                />
                <text
                  x={midX}
                  y={midY + 3}
                  textAnchor="middle"
                  fill={meta.color}
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {meta.label}
                </text>
              </g>
            );
          })}

          {/* Regulation Nodes */}
          {graphLayout.nodes.map((node) => {
            const hasDoc = sourceByCanonical.has(node.id);
            const isConnectedToActive =
              activeEdge.source === node.id || activeEdge.target === node.id;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={() => handleNodeClick(node.id)}
                className="cursor-pointer"
              >
                <rect
                  width={nodeW}
                  height={nodeH}
                  rx={6}
                  fill={hasDoc ? '#0F2C59' : '#FFFFFF'}
                  stroke={
                    hasDoc
                      ? '#0F2C59'
                      : isConnectedToActive
                      ? '#C59B27'
                      : '#CBD5E1'
                  }
                  strokeWidth={isConnectedToActive ? 1.6 : 1}
                />
                <text
                  x={nodeW / 2}
                  y={hasDoc ? 19 : 25}
                  textAnchor="middle"
                  fill={hasDoc ? '#FFFFFF' : '#0F172A'}
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {node.id.length > 20 ? `${node.id.slice(0, 19)}…` : node.id}
                </text>
                {hasDoc && (
                  <text
                    x={nodeW / 2}
                    y={34}
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="9"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Tersitasi · Klik buka PDF
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Structured Relation Evidence Ledger */}
      <div className="divide-y divide-slate-200/80">
        {edges.map((edge, idx) => {
          const meta = RELATION_META[edge.relation] || {
            label: edge.relation,
            color: '#475569',
          };
          const isSelected = idx === safeSelectedIdx;
          const matchingSource =
            sourceByCanonical.get(edge.source) ||
            sourceByCanonical.get(edge.target);

          return (
            <div
              key={`${edge.source}-${edge.target}-${idx}`}
              onClick={() => setSelectedEdgeIdx(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedEdgeIdx(idx);
                }
              }}
              className={`cursor-pointer px-3.5 py-2.5 transition-colors ${
                isSelected ? 'bg-[#0F2C59]/[0.03]' : 'bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 font-mono">
                  <span className="font-semibold text-[#0F2C59]">
                    {edge.source}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span
                    className="font-sans font-semibold"
                    style={{ color: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span className="font-semibold text-slate-800">
                    {edge.target}
                  </span>
                </div>

                {(edge.scope || edge.depth) && (
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                    {edge.scope && (
                      <span className="capitalize">Cakupan: {edge.scope}</span>
                    )}
                    {edge.scope && edge.depth ? (
                      <span aria-hidden="true">·</span>
                    ) : null}
                    {edge.depth ? <span>Hop {edge.depth}</span> : null}
                  </div>
                )}
              </div>

              {edge.evidence && (
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
                  {edge.evidence}
                </p>
              )}

              {matchingSource && onSelectSource && (
                <div className="mt-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSource(matchingSource);
                    }}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0F2C59] hover:underline"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    <span>
                      Lihat {matchingSource.canonical_id}
                      {matchingSource.pasal ? ` (${matchingSource.pasal})` : ''} di PDF
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
