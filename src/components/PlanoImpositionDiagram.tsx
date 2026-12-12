import React, { useState } from 'react';
import { ImpositionLayout } from '../types/printing';
import { formatNumber } from '../lib/calculator';

interface PlanoImpositionDiagramProps {
  imposition: ImpositionLayout;
  machineName: string;
  embedded?: boolean;
}

export const PlanoImpositionDiagram: React.FC<PlanoImpositionDiagramProps> = React.memo(({
  imposition,
  machineName,
  embedded = false,
}) => {
  const [viewMode, setViewMode] = useState<'plano' | 'sheet'>('plano');

  const {
    planoW,
    planoH,
    layoutMode,
    placedRects,
    isMixedOrientation,
    cutCols,
    cutRows,
    cutsPerPlano,
    sheetW,
    sheetH,
    itemW,
    itemH,
    singlePatternW,
    singlePatternH,
    upCols,
    upRows,
    upPerSheet,
    itemRotatedOnSheet,
    gripperCm,
    bleedCm,
    efficiencyPercent,
    wastePercent,
    totalUpPerPlano,
  } = imposition;

  const isGuillotine = layoutMode === 'guillotine_cut' && placedRects && placedRects.length > 0;

  const svgW = 460;
  const svgH = 260;
  const pad = 28;
  const maxDrawW = svgW - pad * 2;
  const maxDrawH = svgH - pad * 2;

  // Full Plano: horizontal = planoH (longer side), vertical = planoW (shorter side)
  const planoScale = Math.min(maxDrawW / planoH, maxDrawH / planoW);
  const drawPlanoW = planoH * planoScale;
  const drawPlanoH = planoW * planoScale;
  const planoX = (svgW - drawPlanoW) / 2;
  const planoY = (svgH - drawPlanoH) / 2;

  // Single Press Sheet: horizontal = sheetH, vertical = sheetW
  const sheetScale = Math.min(maxDrawW / sheetH, maxDrawH / sheetW);
  const drawSheetW = sheetH * sheetScale;
  const drawSheetH = sheetW * sheetScale;
  const sheetX = (svgW - drawSheetW) / 2;
  const sheetY = (svgH - drawSheetH) / 2;

  const placedAlongW = (itemRotatedOnSheet ? itemH : itemW) + bleedCm * 2;
  const placedAlongH = (itemRotatedOnSheet ? itemW : itemH) + bleedCm * 2;
  const trimAlongW = itemRotatedOnSheet ? itemH : itemW;
  const trimAlongH = itemRotatedOnSheet ? itemW : itemH;

  const effColor =
    efficiencyPercent >= 75
      ? 'text-emerald-700'
      : efficiencyPercent >= 55
        ? 'text-amber-700'
        : 'text-rose-700';

  return (
    <div
      className={
        embedded
          ? 'bg-white overflow-hidden'
          : 'border border-slate-200 bg-white rounded-lg overflow-hidden'
      }
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-indigo-100 ${
          embedded ? 'bg-gradient-to-r from-sky-50/60 via-white to-violet-50/50' : 'bg-sky-50/60'
        }`}
      >
        <div>
          <h3 className="text-xs font-semibold text-indigo-950">
            {isGuillotine ? 'Skema Cutting Paper (Potong Plano)' : 'Skema Potong Plano & Imposisi'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Mesin {machineName} · Plano {planoW}×{planoH} cm ·{' '}
            {isGuillotine
              ? upPerSheet > 1
                ? `Jadi ${totalUpPerPlano} pcs/plano (${cutsPerPlano} lbr bahan ${itemW}×${itemH} cm × isi ${upPerSheet})${isMixedOrientation ? ' · Kombinasi 0°/90°' : ''}`
                : `Jadi ${totalUpPerPlano} pcs/plano (Bahan ${itemW}×${itemH} cm)${isMixedOrientation ? ' · Kombinasi 0°/90°' : ''}`
              : `Potong ${cutsPerPlano} lembar (${sheetW}×${sheetH} cm)`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-indigo-100/70 rounded-md">
          <button
            type="button"
            onClick={() => setViewMode('plano')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'plano'
                ? 'bg-white text-indigo-900 font-semibold shadow-xs'
                : 'text-indigo-700/80 hover:text-indigo-950'
            }`}
          >
            1 Plano Penuh
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'sheet'
                ? 'bg-white text-indigo-900 font-semibold shadow-xs'
                : 'text-indigo-700/80 hover:text-indigo-950'
            }`}
          >
            Lembar Mesin
          </button>
        </div>
      </div>

      <div className="perf-svg p-4 bg-white">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto max-h-[260px] select-none"
          role="img"
          aria-label={`Diagram potong plano ${planoW} kali ${planoH} cm`}
        >
          <defs>
            <pattern
              id="wasteHatch"
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="#CBD5E1" strokeWidth="1" />
            </pattern>
          </defs>

          {viewMode === 'plano' ? (
            <g>
              {/* Full Plano Sheet with hatched waste background */}
              <rect
                x={planoX}
                y={planoY}
                width={drawPlanoW}
                height={drawPlanoH}
                fill="url(#wasteHatch)"
                stroke="#334155"
                strokeWidth="1.5"
              />

              {isGuillotine && placedRects ? (
                /* True 2D Guillotine Cutting Paper placements */
                placedRects.map((r, idx) => {
                  const rx = planoX + r.x * planoScale;
                  const ry = planoY + r.y * planoScale;
                  const rw = r.w * planoScale;
                  const rh = r.h * planoScale;
                  return (
                    <g key={idx}>
                      <rect
                        x={rx + 0.5}
                        y={ry + 0.5}
                        width={Math.max(2, rw - 1)}
                        height={Math.max(2, rh - 1)}
                        fill={r.rotated ? '#DBEAFE' : '#E0F2FE'}
                        stroke="#0369A1"
                        strokeWidth="1.2"
                      />
                      {rw > 46 && rh > 24 && (
                        <>
                          <text
                            x={rx + rw / 2}
                            y={ry + rh / 2 - 2}
                            textAnchor="middle"
                            className="fill-sky-900 text-[9.5px] font-mono font-semibold"
                          >
                            #{idx + 1}
                            {upPerSheet > 1 ? ` (isi ${upPerSheet})` : ''}
                          </text>
                          <text
                            x={rx + rw / 2}
                            y={ry + rh / 2 + 10}
                            textAnchor="middle"
                            className="fill-sky-800 text-[8.5px] font-mono"
                          >
                            {r.w}×{r.h}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })
              ) : (
                /* Standard press-grid cuts on plano */
                Array.from({ length: cutRows }).map((_, rIdx) =>
                  Array.from({ length: cutCols }).map((__, cIdx) => {
                    const cellW = drawPlanoW / cutRows;
                    const cellH = drawPlanoH / cutCols;
                    const cx = planoX + rIdx * cellW;
                    const cy = planoY + cIdx * cellH;

                    const rawSheetW = planoW / cutCols;
                    const rawSheetH = planoH / cutRows;
                    const isRotatedCut = imposition.sheetRotatedOnPlano;
                    const subColsVert = isRotatedCut ? upRows : upCols;
                    const subColsHoriz = isRotatedCut ? upCols : upRows;
                    const itemDimVert = isRotatedCut ? placedAlongH : placedAlongW;
                    const itemDimHoriz = isRotatedCut ? placedAlongW : placedAlongH;

                    const pxItemW = (itemDimHoriz / rawSheetH) * cellW;
                    const pxItemH = (itemDimVert / rawSheetW) * cellH;
                    const pxGrip =
                      (gripperCm / (isRotatedCut ? rawSheetH : rawSheetW)) *
                      (isRotatedCut ? cellW : cellH);

                    return (
                      <g key={`${rIdx}-${cIdx}`}>
                        <rect
                          x={cx + 0.5}
                          y={cy + 0.5}
                          width={Math.max(0, cellW - 1)}
                          height={Math.max(0, cellH - 1)}
                          fill="#F8FAFC"
                          fillOpacity="0.65"
                          stroke="#0369A1"
                          strokeWidth="1"
                          strokeDasharray="4 3"
                        />
                        {isRotatedCut ? (
                          <rect
                            x={cx + 1}
                            y={cy + 1}
                            width={Math.max(2, pxGrip)}
                            height={Math.max(0, cellH - 2)}
                            fill="#FEF3C7"
                            fillOpacity="0.85"
                          />
                        ) : (
                          <rect
                            x={cx + 1}
                            y={cy + cellH - Math.max(2, pxGrip) - 1}
                            width={Math.max(0, cellW - 2)}
                            height={Math.max(2, pxGrip)}
                            fill="#FEF3C7"
                            fillOpacity="0.85"
                          />
                        )}
                        {Array.from({ length: subColsHoriz }).map((___, ih) =>
                          Array.from({ length: subColsVert }).map((____, iv) => {
                            const offsetX = isRotatedCut ? pxGrip + 1.5 : 2;
                            const offsetY = 2;
                            const ix = cx + offsetX + ih * pxItemW;
                            const iy = cy + offsetY + iv * pxItemH;
                            return (
                              <rect
                                key={`${ih}-${iv}`}
                                x={ix}
                                y={iy}
                                width={Math.max(2, pxItemW - 1.5)}
                                height={Math.max(2, pxItemH - 1.5)}
                                fill="#E0F2FE"
                                stroke="#0284C7"
                                strokeWidth="0.9"
                              />
                            );
                          })
                        )}
                      </g>
                    );
                  })
                )
              )}

              {/* Plano outer dimension labels */}
              <text
                x={planoX + drawPlanoW / 2}
                y={planoY - 10}
                textAnchor="middle"
                className="fill-slate-700 text-[11px] font-mono font-medium"
              >
                {planoH} cm (Panjang Plano)
              </text>
              <text
                x={planoX - 10}
                y={planoY + drawPlanoH / 2}
                textAnchor="middle"
                transform={`rotate(-90 ${planoX - 10} ${planoY + drawPlanoH / 2})`}
                className="fill-slate-700 text-[11px] font-mono font-medium"
              >
                {planoW} cm
              </text>
            </g>
          ) : (
            <g>
              {/* Single Press Sheet view */}
              <rect
                x={sheetX}
                y={sheetY}
                width={drawSheetW}
                height={drawSheetH}
                fill={isGuillotine ? '#E0F2FE' : 'url(#wasteHatch)'}
                stroke="#334155"
                strokeWidth="1.5"
              />

              {isGuillotine ? (
                /* Press sheet for Packaging cut size (with multi-up isiCetakan sub-cells) */
                <>
                  {Array.from({ length: upRows }).map((_, r) =>
                    Array.from({ length: upCols }).map((__, c) => {
                      const padX = upPerSheet > 1 ? 6 : 2;
                      const padY = upPerSheet > 1 ? 8 : 2;
                      const innerW = Math.max(8, drawSheetW - padX * 2);
                      const innerH = Math.max(8, drawSheetH - padY * 2);
                      const gapPx = upPerSheet > 1 ? 3 : 0;
                      const cellW = (innerW - gapPx * (upRows - 1)) / upRows;
                      const cellH = (innerH - gapPx * (upCols - 1)) / upCols;
                      const ix = sheetX + padX + r * (cellW + gapPx);
                      const iy = sheetY + padY + c * (cellH + gapPx);
                      const cellLabel =
                        upPerSheet > 1 && singlePatternW && singlePatternH
                          ? `${singlePatternW}×${singlePatternH}`
                          : `${itemW}×${itemH} cm`;
                      return (
                        <g key={`${r}-${c}`}>
                          <rect
                            x={ix}
                            y={iy}
                            width={Math.max(4, cellW)}
                            height={Math.max(4, cellH)}
                            fill="#E0F2FE"
                            stroke="#0369A1"
                            strokeWidth="1.15"
                          />
                          {cellW > 38 && cellH > 18 && (
                            <text
                              x={ix + cellW / 2}
                              y={iy + cellH / 2 + 3}
                              textAnchor="middle"
                              className="fill-sky-900 text-[9.5px] font-mono font-semibold"
                            >
                              {cellLabel}
                            </text>
                          )}
                        </g>
                      );
                    })
                  )}
                </>
              ) : (
                (() => {
                  const gripH = gripperCm * sheetScale;
                  const bleedPx = bleedCm * sheetScale;
                  const sideMarginPx = 0.4 * sheetScale;
                  const boxW = placedAlongH * sheetScale;
                  const boxH = placedAlongW * sheetScale;
                  const trimW = trimAlongH * sheetScale;
                  const trimH = trimAlongW * sheetScale;

                  return (
                    <>
                      <rect
                        x={sheetX + 0.5}
                        y={sheetY + drawSheetH - gripH}
                        width={drawSheetW - 1}
                        height={gripH}
                        fill="#FEF3C7"
                        stroke="#D97706"
                        strokeWidth="0.75"
                        strokeDasharray="3 2"
                      />
                      <text
                        x={sheetX + drawSheetW / 2}
                        y={sheetY + drawSheetH - gripH / 2 + 3}
                        textAnchor="middle"
                        className="fill-amber-800 text-[9px] font-mono"
                      >
                        Gripper Mesin ({gripperCm} cm)
                      </text>

                      {Array.from({ length: upRows }).map((_, r) =>
                        Array.from({ length: upCols }).map((__, c) => {
                          const ix = sheetX + sideMarginPx + r * boxW;
                          const iy = sheetY + sideMarginPx + c * boxH;
                          return (
                            <g key={`${r}-${c}`}>
                              <rect
                                x={ix}
                                y={iy}
                                width={Math.max(4, boxW - 0.5)}
                                height={Math.max(4, boxH - 0.5)}
                                fill="#BAE6FD"
                                fillOpacity="0.45"
                                stroke="#7DD3FC"
                                strokeWidth="0.75"
                              />
                              <rect
                                x={ix + bleedPx}
                                y={iy + bleedPx}
                                width={Math.max(2, trimW)}
                                height={Math.max(2, trimH)}
                                fill="#E0F2FE"
                                stroke="#0369A1"
                                strokeWidth="1.1"
                              />
                              {trimW > 46 && trimH > 20 && (
                                <text
                                  x={ix + boxW / 2}
                                  y={iy + boxH / 2 + 3.5}
                                  textAnchor="middle"
                                  className="fill-sky-900 text-[9.5px] font-mono font-medium"
                                >
                                  {itemW}×{itemH}
                                </text>
                              )}
                            </g>
                          );
                        })
                      )}
                    </>
                  );
                })()
              )}

              <text
                x={sheetX + drawSheetW / 2}
                y={sheetY - 10}
                textAnchor="middle"
                className="fill-slate-700 text-[11px] font-mono font-medium"
              >
                {sheetH} cm (Lebar Lembar Cetak)
              </text>
              <text
                x={sheetX - 10}
                y={sheetY + drawSheetH / 2}
                textAnchor="middle"
                transform={`rotate(-90 ${sheetX - 10} ${sheetY + drawSheetH / 2})`}
                className="fill-slate-700 text-[11px] font-mono font-medium"
              >
                {sheetW} cm
              </text>
            </g>
          )}
        </svg>

        {/* Legend & Tabular Stats Strip */}
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-sky-100 border border-sky-600 inline-block" />
              Area Terpakai ({upPerSheet} up/lbr)
            </span>
            {!isGuillotine && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-500 inline-block" />
                Gripper ({gripperCm} cm)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-slate-200 border border-slate-400 inline-block" />
              Sisa Potong ({formatNumber(wastePercent, 1)}%)
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono tabular-nums text-slate-700">
            <span className="font-semibold">{formatNumber(totalUpPerPlano)} pcs/plano</span>
            <span className="text-slate-300">/</span>
            <span className={`font-semibold ${effColor}`}>
              Efisiensi {formatNumber(efficiencyPercent, 1)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});
