import React from 'react';
import { CalculationResult, CalculatorInput } from '../types/printing';

interface PackagingDimensionPreviewProps {
  input: CalculatorInput;
  flatWidth: number;
  flatHeight: number;
  formulaNote: string;
  printAreaWidth?: number;
  printAreaHeight?: number;
  singlePrintAreaWidth?: number;
  singlePrintAreaHeight?: number;
  isiCetakan?: number;
  isiCols?: number;
  isiRows?: number;
  souvenirBreakdown?: CalculationResult['flatSize']['souvenirBreakdown'];
  compact?: boolean;
}

interface Pt2 {
  x: number;
  y: number;
}

interface MaterialPalette {
  top: string;
  front: string;
  side: string;
  lid: string;
  handle: string;
  inner: string;
  stroke: string;
  crease: string;
  shadow: string;
  tagLabel: string;
}

function getMaterialPalette(paperId: string): MaterialPalette {
  const id = (paperId || '').toLowerCase();
  if (id.includes('kraft') || id.includes('samson')) {
    return {
      top: '#E5CAA3',
      front: '#D6B180',
      side: '#C09664',
      lid: '#DCBA8D',
      handle: '#D2AA76',
      inner: '#9B7548',
      stroke: '#6B4C28',
      crease: '#8D673A',
      shadow: 'rgba(107, 76, 40, 0.14)',
      tagLabel: 'Kraft',
    };
  }
  if (id.includes('duplex')) {
    return {
      top: '#FFFFFF',
      front: '#F3F7FB',
      side: '#E1E8F0',
      lid: '#F8FAFC',
      handle: '#EEF3F8',
      inner: '#94A3B8',
      stroke: '#334155',
      crease: '#64748B',
      shadow: 'rgba(15, 23, 42, 0.12)',
      tagLabel: 'Duplex',
    };
  }
  return {
    top: '#FFFFFF',
    front: '#F8FAFC',
    side: '#E6EEF6',
    lid: '#FCFDFE',
    handle: '#F1F5F9',
    inner: '#CBD5E1',
    stroke: '#1E3A5F',
    crease: '#64748B',
    shadow: 'rgba(15, 23, 42, 0.11)',
    tagLabel: 'Ivory / Carton',
  };
}

function fmtDim(v: number): string {
  if (!v || v <= 0) return '—';
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10).replace('.', ',');
}

function pts(list: Pt2[]): string {
  return list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export const PackagingDimensionPreview: React.FC<PackagingDimensionPreviewProps> = React.memo(({
  input,
  flatWidth,
  flatHeight,
  formulaNote,
  printAreaWidth,
  printAreaHeight,
  singlePrintAreaWidth,
  singlePrintAreaHeight,
  isiCetakan = 1,
  isiCols = 1,
  isiRows = 1,
  souvenirBreakdown,
  compact = false,
}) => {
  const {
    productType,
    lengthCm,
    widthCm,
    heightCm,
    foodBoxStyle,
    souvenirHandleCm,
    souvenirStyle,
    overrideFlatSize,
    paperId,
    finishing,
  } = input;

  const isBox = productType === 'packaging_makanan' || productType === 'packaging_souvenir';
  const isFoodBox = productType === 'packaging_makanan';
  const isSouvenirBox = productType === 'packaging_souvenir';
  const isJinjing = isSouvenirBox && (souvenirStyle || 'jinjing') === 'jinjing';
  const isTutupSelip = isSouvenirBox && souvenirStyle === 'tutup_selip';
  const isTutupFull = isFoodBox && (foodBoxStyle || 'tutup_full') === 'tutup_full';
  const isTutupTidakFull = isFoodBox && foodBoxStyle === 'tutup_tidak_full';
  const isSplit = Boolean(souvenirBreakdown?.isSplitTwoSheets);

  const hasValid3D = isBox && !overrideFlatSize && lengthCm > 0 && widthCm > 0 && heightCm > 0;
  const palette = getMaterialPalette(paperId);
  const isGlossy =
    finishing.lamination === 'glossy_1' ||
    finishing.lamination === 'glossy_2' ||
    finishing.lamination === 'uv_glossy_1';

  // Canvas dimensions for crisp proportional drawing
  const VW = 224;
  const VH = 166;

  // Render proportional 3D Isometric Packaging SVG
  const renderBox3DSvg = () => {
    const rawP = hasValid3D ? lengthCm : 20;
    const rawL = hasValid3D ? widthCm : isSouvenirBox ? 6 : 16;
    const rawT = hasValid3D ? heightCm : isSouvenirBox ? 20 : 7;
    const rawJ =
      isJinjing && (hasValid3D ? souvenirHandleCm > 0 : true)
        ? hasValid3D
          ? souvenirHandleCm
          : 6
        : 0;

    // Preserve real ratios while keeping ultra-thin edges readable (min 11% of largest side)
    const maxDim = Math.max(rawP, rawL, rawT, 1);
    const minVisible = maxDim * 0.11;
    const P = Math.max(rawP, minVisible);
    const L = Math.max(rawL, minVisible);
    const T = Math.max(rawT, minVisible);
    const J = rawJ > 0 ? Math.max(rawJ, maxDim * 0.12) : 0;

    // Isometric projection vectors (27 deg)
    const cosA = 0.891;
    const sinA = 0.454;

    const rawProject = (x: number, y: number, z: number): Pt2 => ({
      x: (x + y) * cosA,
      y: (x - y) * sinA - z,
    });

    // Compute tight 2D bounding box of all corners including jinjing handle
    const probePoints: Pt2[] = [
      rawProject(0, 0, 0),
      rawProject(P, 0, 0),
      rawProject(P, L, 0),
      rawProject(0, L, 0),
      rawProject(0, 0, T),
      rawProject(P, 0, T),
      rawProject(P, L, T),
      rawProject(0, L, T),
    ];
    if (J > 0) {
      probePoints.push(
        rawProject(P * 0.05, L * 0.5, T + J),
        rawProject(P * 0.95, L * 0.5, T + J)
      );
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of probePoints) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    const padLeft = 18;
    const padRight = 46;
    const padTop = 14;
    const padBottom = 26;

    const availW = VW - padLeft - padRight;
    const availH = VH - padTop - padBottom;
    const spanW = Math.max(maxX - minX, 0.01);
    const spanH = Math.max(maxY - minY, 0.01);
    const scale = Math.min(availW / spanW, availH / spanH);

    const drawnW = spanW * scale;
    const drawnH = spanH * scale;
    const ox = padLeft + (availW - drawnW) / 2 - minX * scale;
    const oy = padTop + (availH - drawnH) / 2 - minY * scale;

    const p3 = (x: number, y: number, z: number): Pt2 => {
      const rp = rawProject(x, y, z);
      return { x: ox + rp.x * scale, y: oy + rp.y * scale };
    };

    // Main 8 box vertices
    const bFL = p3(0, 0, 0);
    const bFR = p3(P, 0, 0);
    const bBR = p3(P, L, 0);
    const bBL = p3(0, L, 0);
    const tFL = p3(0, 0, T);
    const tFR = p3(P, 0, T);
    const tBR = p3(P, L, T);
    const tBL = p3(0, L, T);

    // Subtle ground drop shadow polygon
    const shadowPoly = [
      { x: bFL.x - 2, y: bFL.y + 3 },
      { x: bFR.x, y: bFR.y + 4 },
      { x: bBR.x + 4, y: bBR.y + 2.5 },
      { x: bBL.x + 2, y: bBL.y + 2 },
    ];

    // Food box: Tutup Tidak Full lip (exact half of box height: T / 2)
    const lipBottomZ = T * 0.5;
    const lipBevelX = P * 0.04;
    const lipPoly = [
      tFL,
      tFR,
      p3(P, 0, lipBottomZ + T * 0.06),
      p3(P - lipBevelX, 0, lipBottomZ),
      p3(lipBevelX, 0, lipBottomZ),
      p3(0, 0, lipBottomZ + T * 0.06),
    ];
    const lipShadowPoly = [
      p3(lipBevelX, 0, lipBottomZ),
      p3(P - lipBevelX, 0, lipBottomZ),
      p3(P - lipBevelX, 0, Math.max(0, lipBottomZ - T * 0.09)),
      p3(lipBevelX, 0, Math.max(0, lipBottomZ - T * 0.09)),
    ];

    // Food box: Tutup Full front cover flap + thumb cutout notch at bottom center
    const fullFlapZ = T * 0.07;
    const notchHalfX = P * 0.1;
    const notchTopZ = Math.min(T * 0.24, fullFlapZ + T * 0.15);
    const fullFlapLeft = p3(P * 0.015, 0, fullFlapZ);
    const fullFlapNotchL = p3(P * 0.5 - notchHalfX, 0, fullFlapZ);
    const fullFlapNotchMid = p3(P * 0.5, 0, notchTopZ);
    const fullFlapNotchR = p3(P * 0.5 + notchHalfX, 0, fullFlapZ);
    const fullFlapRight = p3(P * 0.985, 0, fullFlapZ);
    const fullFlapPath = `M ${tFL.x.toFixed(1)},${tFL.y.toFixed(1)} L ${tFR.x.toFixed(1)},${tFR.y.toFixed(1)} L ${fullFlapRight.x.toFixed(1)},${fullFlapRight.y.toFixed(1)} L ${fullFlapNotchR.x.toFixed(1)},${fullFlapNotchR.y.toFixed(1)} Q ${fullFlapNotchMid.x.toFixed(1)},${fullFlapNotchMid.y.toFixed(1)} ${fullFlapNotchL.x.toFixed(1)},${fullFlapNotchL.y.toFixed(1)} L ${fullFlapLeft.x.toFixed(1)},${fullFlapLeft.y.toFixed(1)} Z`;

    // Side locking ear crease on food box right face
    const sideEarTop = p3(P, L * 0.28, T);
    const sideEarMid = p3(P, L * 0.28, isTutupFull ? T * 0.16 : T * 0.5);
    const sideEarFront = p3(P, 0, isTutupFull ? T * 0.12 : lipBottomZ);

    // Souvenir Box: Jinjing upright handle panel + die-cut oval grip hole
    const hX0 = P * 0.04;
    const hX1 = P * 0.96;
    const hY = L * 0.5;
    const hThickY = Math.min(L * 0.08, maxDim * 0.025);
    const hBL = p3(hX0, hY, T);
    const hBR = p3(hX1, hY, T);
    const hTR = p3(hX1, hY, T + J);
    const hTL = p3(hX0, hY, T + J);
    const hTRBack = p3(hX1, hY + hThickY, T + J);
    const hTLBack = p3(hX0, hY + hThickY, T + J);
    const hBRBack = p3(hX1, hY + hThickY, T);

    // Die-cut handle grip hole centered in handle panel
    const holeX0 = P * 0.31;
    const holeX1 = P * 0.69;
    const holeZ0 = T + J * 0.3;
    const holeZ1 = T + J * 0.68;
    const holeCornerX = (holeX1 - holeX0) * 0.18;
    const holePath = (() => {
      const a = p3(holeX0 + holeCornerX, hY, holeZ1);
      const b = p3(holeX1 - holeCornerX, hY, holeZ1);
      const c1 = p3(holeX1, hY, holeZ1);
      const c2 = p3(holeX1, hY, (holeZ0 + holeZ1) / 2);
      const c3 = p3(holeX1, hY, holeZ0);
      const d = p3(holeX1 - holeCornerX, hY, holeZ0);
      const e = p3(holeX0 + holeCornerX, hY, holeZ0);
      const f1 = p3(holeX0, hY, holeZ0);
      const f2 = p3(holeX0, hY, (holeZ0 + holeZ1) / 2);
      const f3 = p3(holeX0, hY, holeZ1);
      return `M ${a.x.toFixed(1)},${a.y.toFixed(1)} L ${b.x.toFixed(1)},${b.y.toFixed(1)} Q ${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} Q ${c3.x.toFixed(1)},${c3.y.toFixed(1)} ${d.x.toFixed(1)},${d.y.toFixed(1)} L ${e.x.toFixed(1)},${e.y.toFixed(1)} Q ${f1.x.toFixed(1)},${f1.y.toFixed(1)} ${f2.x.toFixed(1)},${f2.y.toFixed(1)} Q ${f3.x.toFixed(1)},${f3.y.toFixed(1)} ${a.x.toFixed(1)},${a.y.toFixed(1)} Z`;
    })();

    // Souvenir Box: Tutup Selip (half-moon thumb notch on top edge of front face)
    const selipNotchL = p3(P * 0.41, 0, T);
    const selipNotchR = p3(P * 0.59, 0, T);
    const selipNotchBot = p3(P * 0.5, 0, T - Math.min(T * 0.14, P * 0.11));
    const selipNotchPath = `M ${selipNotchL.x.toFixed(1)},${selipNotchL.y.toFixed(1)} Q ${selipNotchBot.x.toFixed(1)},${selipNotchBot.y.toFixed(1)} ${selipNotchR.x.toFixed(1)},${selipNotchR.y.toFixed(1)}`;

    // Optional Mika Window on Front Face (projected cleanly in 3D)
    const winX0 = P * 0.18;
    const winX1 = P * 0.82;
    const winZ0 = isTutupTidakFull ? T * 0.14 : T * 0.24;
    const winZ1 = isTutupTidakFull ? T * 0.52 : T * 0.72;
    const winPoly = [
      p3(winX0, 0, winZ1),
      p3(winX1, 0, winZ1),
      p3(winX1, 0, winZ0),
      p3(winX0, 0, winZ0),
    ];

    // Optional Hotprint Gold Foil accent on front face
    const foilPoly = [
      p3(P * 0.34, 0, T * 0.54),
      p3(P * 0.66, 0, T * 0.54),
      p3(P * 0.66, 0, T * 0.44),
      p3(P * 0.34, 0, T * 0.44),
    ];

    // Dynamic Dimension Lines (offset neatly outside box edges)
    // 1) P along bottom of front face (bFL -> bFR), offset perpendicular down-left
    const pOffX = -5.5;
    const pOffY = 9.5;
    const dimP1 = { x: bFL.x + pOffX, y: bFL.y + pOffY };
    const dimP2 = { x: bFR.x + pOffX, y: bFR.y + pOffY };
    const dimPMid = { x: (dimP1.x + dimP2.x) / 2 - 4, y: (dimP1.y + dimP2.y) / 2 + 10 };

    // 2) L along bottom of right face (bFR -> bBR), offset down-right
    const lOffX = 6;
    const lOffY = 9;
    const dimL1 = { x: bFR.x + lOffX, y: bFR.y + lOffY };
    const dimL2 = { x: bBR.x + lOffX, y: bBR.y + lOffY };
    const dimLMid = { x: (dimL1.x + dimL2.x) / 2 + 8, y: (dimL1.y + dimL2.y) / 2 + 9 };

    // 3) T along far-right vertical edge (bBR -> tBR), offset right
    const tOffX = 8.5;
    const dimT1 = { x: bBR.x + tOffX, y: bBR.y };
    const dimT2 = { x: tBR.x + tOffX, y: tBR.y };
    const dimTMid = { x: dimT1.x + 4, y: (dimT1.y + dimT2.y) / 2 + 3 };

    // 4) Jinjing height indicator on left/top when active
    const dimJLabel = J > 0 ? { x: Math.max(8, hTL.x - 4), y: (hTL.y + hBL.y) / 2 + 3 } : null;

    return (
      <svg
        viewBox={`0 0 ${VW} ${VH}`}
        className="w-full h-full"
        role="img"
        aria-label={`Preview 3D packaging ${fmtDim(lengthCm)} × ${fmtDim(widthCm)} × ${fmtDim(heightCm)} cm`}
      >
        <defs>
          <linearGradient id="boxGlossSheen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="goldFoilAccent" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B45309" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>

        {/* Ground Shadow */}
        <polygon points={pts(shadowPoly)} fill={palette.shadow} />

        {/* Main 3D Box Faces */}
        {/* Top Face */}
        <polygon
          points={pts([tFL, tFR, tBR, tBL])}
          fill={palette.top}
          stroke={palette.stroke}
          strokeWidth={hasValid3D ? 1.25 : 1.1}
          strokeDasharray={hasValid3D ? undefined : '3 2'}
          strokeLinejoin="round"
        />

        {/* Front Face (P × T) */}
        <polygon
          points={pts([tFL, tFR, bFR, bFL])}
          fill={palette.front}
          stroke={palette.stroke}
          strokeWidth={hasValid3D ? 1.25 : 1.1}
          strokeDasharray={hasValid3D ? undefined : '3 2'}
          strokeLinejoin="round"
        />

        {/* Right Side Face (L × T) */}
        <polygon
          points={pts([tFR, tBR, bBR, bFR])}
          fill={palette.side}
          stroke={palette.stroke}
          strokeWidth={hasValid3D ? 1.25 : 1.1}
          strokeDasharray={hasValid3D ? undefined : '3 2'}
          strokeLinejoin="round"
        />

        {/* Realistic Structural Details by Packaging Model */}
        {hasValid3D && isFoodBox && isTutupFull && (
          <>
            {/* Full front hinged lid flap with bottom thumb cutout */}
            <path
              d={fullFlapPath}
              fill={palette.lid}
              stroke={palette.stroke}
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* Inner bottom edge peeking under thumb cutout */}
            <path
              d={`M ${fullFlapNotchL.x.toFixed(1)},${fullFlapNotchL.y.toFixed(1)} Q ${fullFlapNotchMid.x.toFixed(1)},${fullFlapNotchMid.y.toFixed(1)} ${fullFlapNotchR.x.toFixed(1)},${fullFlapNotchR.y.toFixed(1)}`}
              fill={palette.inner}
              fillOpacity="0.35"
              stroke={palette.stroke}
              strokeWidth="0.9"
            />
            {/* Back hinge fold crease on top */}
            <line
              x1={tBL.x}
              y1={tBL.y}
              x2={tBR.x}
              y2={tBR.y}
              stroke={palette.stroke}
              strokeWidth="1.4"
            />
            {/* Side tuck-lock ear crease */}
            <polyline
              points={pts([sideEarTop, sideEarMid, sideEarFront])}
              fill="none"
              stroke={palette.crease}
              strokeWidth="0.95"
              strokeDasharray="2.5 2"
            />
          </>
        )}

        {hasValid3D && isFoodBox && isTutupTidakFull && (
          <>
            {/* Drop shadow cast by partial front lip */}
            <polygon points={pts(lipShadowPoly)} fill={palette.shadow} />
            {/* Partial front overlap lid (Tutup Tidak Full) */}
            <polygon
              points={pts(lipPoly)}
              fill={palette.lid}
              stroke={palette.stroke}
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* Center tuck lock tab hint */}
            <line
              x1={p3(P * 0.36, 0, lipBottomZ).x}
              y1={p3(P * 0.36, 0, lipBottomZ).y}
              x2={p3(P * 0.64, 0, lipBottomZ).x}
              y2={p3(P * 0.64, 0, lipBottomZ).y}
              stroke={palette.stroke}
              strokeWidth="1.5"
            />
            {/* Side flap fold crease */}
            <polyline
              points={pts([sideEarTop, sideEarMid, sideEarFront])}
              fill="none"
              stroke={palette.crease}
              strokeWidth="0.95"
              strokeDasharray="2.5 2"
            />
          </>
        )}

        {hasValid3D && isSouvenirBox && isTutupSelip && (
          <>
            {/* Top tuck-in front seam + half-moon thumb cutout */}
            <path
              d={selipNotchPath}
              fill={palette.inner}
              fillOpacity="0.4"
              stroke={palette.stroke}
              strokeWidth="1"
            />
            {/* Side dust-flap tuck lines under top lid */}
            <line
              x1={p3(P * 0.08, L * 0.08, T).x}
              y1={p3(P * 0.08, L * 0.08, T).y}
              x2={p3(P * 0.92, L * 0.08, T).x}
              y2={p3(P * 0.92, L * 0.08, T).y}
              stroke={palette.crease}
              strokeWidth="0.85"
              strokeDasharray="2.5 2"
            />
            {/* Vertical side glue seam indicator */}
            <line
              x1={p3(P * 0.95, 0, T).x}
              y1={p3(P * 0.95, 0, T).y}
              x2={p3(P * 0.95, 0, 0).x}
              y2={p3(P * 0.95, 0, 0).y}
              stroke={palette.crease}
              strokeWidth="0.8"
              strokeDasharray="2 2"
            />
          </>
        )}

        {hasValid3D && isSouvenirBox && isJinjing && (
          <>
            {/* Center ridge seam on top where front & back tutup (L/2) meet */}
            <line
              x1={p3(0, hY, T).x}
              y1={p3(0, hY, T).y}
              x2={p3(P, hY, T).x}
              y2={p3(P, hY, T).y}
              stroke={palette.crease}
              strokeWidth="1"
            />
            {/* Vertical side glue seam indicator */}
            <line
              x1={p3(P * 0.94, 0, T).x}
              y1={p3(P * 0.94, 0, T).y}
              x2={p3(P * 0.94, 0, 0).x}
              y2={p3(P * 0.94, 0, 0).y}
              stroke={palette.crease}
              strokeWidth="0.8"
              strokeDasharray="2 2"
            />
            {/* Upright Jinjing Handle Panel (2-ply ridge thickness + front panel + die-cut grip hole) */}
            {J > 0 && (
              <>
                {/* Top & side cardboard thickness edge */}
                <polygon
                  points={pts([hTL, hTLBack, hTRBack, hTR])}
                  fill={palette.top}
                  stroke={palette.stroke}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <polygon
                  points={pts([hTR, hTRBack, hBRBack, hBR])}
                  fill={palette.side}
                  stroke={palette.stroke}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                {/* Main upright Jinjing face */}
                <polygon
                  points={pts([hBL, hBR, hTR, hTL])}
                  fill={palette.handle}
                  stroke={palette.stroke}
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {/* Die-cut handle grip hole */}
                <path
                  d={holePath}
                  fill="#FFFFFF"
                  stroke={palette.stroke}
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
              </>
            )}
          </>
        )}

        {/* Split 2-Sheet Souvenir Indicator (second glue seam on left corner) */}
        {hasValid3D && isSouvenirBox && isSplit && (
          <line
            x1={p3(P * 0.06, 0, T).x}
            y1={p3(P * 0.06, 0, T).y}
            x2={p3(P * 0.06, 0, 0).x}
            y2={p3(P * 0.06, 0, 0).y}
            stroke="#D97706"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}

        {/* Optional Finishing Cues: Window Mika / Hotprint / Glossy Sheen */}
        {hasValid3D && finishing.windowPatch && (
          <>
            <polygon
              points={pts(winPoly)}
              fill="#BAE6FD"
              fillOpacity="0.52"
              stroke="#0369A1"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <line
              x1={p3(winX0 + (winX1 - winX0) * 0.16, 0, winZ0 + (winZ1 - winZ0) * 0.2).x}
              y1={p3(winX0 + (winX1 - winX0) * 0.16, 0, winZ0 + (winZ1 - winZ0) * 0.2).y}
              x2={p3(winX0 + (winX1 - winX0) * 0.42, 0, winZ1 - (winZ1 - winZ0) * 0.16).x}
              y2={p3(winX0 + (winX1 - winX0) * 0.42, 0, winZ1 - (winZ1 - winZ0) * 0.16).y}
              stroke="#FFFFFF"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeOpacity="0.85"
            />
          </>
        )}

        {hasValid3D && finishing.hotprint && !finishing.windowPatch && (
          <polygon
            points={pts(foilPoly)}
            fill="url(#goldFoilAccent)"
            fillOpacity="0.88"
            stroke="#92400E"
            strokeWidth="0.6"
          />
        )}

        {hasValid3D && isGlossy && (
          <polygon
            points={pts([tFL, tFR, bFR, bFL])}
            fill="url(#boxGlossSheen)"
            pointerEvents="none"
          />
        )}

        {/* Dynamic Technical Dimension Lines & Labels */}
        {/* Panjang (P) */}
        <g stroke="#0369A1" strokeWidth="0.85" strokeOpacity="0.8">
          <line x1={bFL.x} y1={bFL.y + 1.5} x2={dimP1.x} y2={dimP1.y} strokeDasharray="1.5 1.5" />
          <line x1={bFR.x} y1={bFR.y + 1.5} x2={dimP2.x} y2={dimP2.y} strokeDasharray="1.5 1.5" />
          <line x1={dimP1.x} y1={dimP1.y} x2={dimP2.x} y2={dimP2.y} />
          <circle cx={dimP1.x} cy={dimP1.y} r="1.4" fill="#0369A1" />
          <circle cx={dimP2.x} cy={dimP2.y} r="1.4" fill="#0369A1" />
        </g>
        <text
          x={dimPMid.x}
          y={dimPMid.y}
          textAnchor="middle"
          className="fill-sky-800 text-[9.5px] font-mono font-semibold"
        >
          P:{fmtDim(lengthCm)}
        </text>

        {/* Lebar (L) */}
        <g stroke="#475569" strokeWidth="0.85" strokeOpacity="0.8">
          <line x1={bFR.x + 1} y1={bFR.y + 1.5} x2={dimL1.x} y2={dimL1.y} strokeDasharray="1.5 1.5" />
          <line x1={bBR.x + 1} y1={bBR.y + 1.5} x2={dimL2.x} y2={dimL2.y} strokeDasharray="1.5 1.5" />
          <line x1={dimL1.x} y1={dimL1.y} x2={dimL2.x} y2={dimL2.y} />
          <circle cx={dimL1.x} cy={dimL1.y} r="1.4" fill="#475569" />
          <circle cx={dimL2.x} cy={dimL2.y} r="1.4" fill="#475569" />
        </g>
        <text
          x={dimLMid.x}
          y={dimLMid.y}
          textAnchor="middle"
          className="fill-slate-700 text-[9.5px] font-mono font-semibold"
        >
          L:{fmtDim(widthCm)}
        </text>

        {/* Tinggi (T) */}
        <g stroke="#475569" strokeWidth="0.85" strokeOpacity="0.8">
          <line x1={bBR.x + 1.5} y1={bBR.y} x2={dimT1.x} y2={dimT1.y} strokeDasharray="1.5 1.5" />
          <line x1={tBR.x + 1.5} y1={tBR.y} x2={dimT2.x} y2={dimT2.y} strokeDasharray="1.5 1.5" />
          <line x1={dimT1.x} y1={dimT1.y} x2={dimT2.x} y2={dimT2.y} />
          <circle cx={dimT1.x} cy={dimT1.y} r="1.4" fill="#475569" />
          <circle cx={dimT2.x} cy={dimT2.y} r="1.4" fill="#475569" />
        </g>
        <text
          x={dimTMid.x}
          y={dimTMid.y}
          textAnchor="start"
          className="fill-slate-700 text-[9.5px] font-mono font-semibold"
        >
          T:{fmtDim(heightCm)}
        </text>

        {/* Jinjing Height Callout */}
        {dimJLabel && hasValid3D && souvenirHandleCm > 0 && (
          <text
            x={dimJLabel.x}
            y={dimJLabel.y}
            textAnchor="end"
            className="fill-sky-700 text-[8.5px] font-mono font-semibold"
          >
            J:{fmtDim(souvenirHandleCm)}
          </text>
        )}
      </svg>
    );
  };

  // Render proportional 2D Flat / Offset Product SVG
  const renderFlatSheetSvg = () => {
    const hasValidFlat = flatWidth > 0 && flatHeight > 0;
    const rawW = hasValidFlat ? flatWidth : 21;
    const rawH = hasValidFlat ? flatHeight : 14.8;
    const clampedRatio = Math.min(3.5, Math.max(0.28, rawW / rawH));

    const maxBoxW = 148;
    const maxBoxH = 104;
    let rw = maxBoxW;
    let rh = rw / clampedRatio;
    if (rh > maxBoxH) {
      rh = maxBoxH;
      rw = rh * clampedRatio;
    }

    const rx = (VW - rw) / 2 + 8;
    const ry = (VH - rh) / 2 + 6;

    return (
      <svg
        viewBox={`0 0 ${VW} ${VH}`}
        className="w-full h-full"
        role="img"
        aria-label={`Preview ukuran bahan ${fmtDim(flatWidth)} × ${fmtDim(flatHeight)} cm`}
      >
        {/* Subtle drop shadow */}
        <rect
          x={rx + 3}
          y={ry + 3}
          width={rw}
          height={rh}
          rx="2"
          fill={palette.shadow}
        />

        {/* Book stacked pages cue */}
        {productType === 'buku_katalog' && (
          <rect
            x={rx + 2}
            y={ry + 2}
            width={rw}
            height={rh}
            rx="1.5"
            fill="#E2E8F0"
            stroke={palette.stroke}
            strokeWidth="0.9"
          />
        )}

        {/* Main proportional sheet */}
        <rect
          x={rx}
          y={ry}
          width={rw}
          height={rh}
          rx="1.5"
          fill={palette.front}
          stroke={palette.stroke}
          strokeWidth="1.25"
          strokeDasharray={hasValidFlat ? undefined : '3 2'}
        />

        {/* Fold / Binding / Pocket visual cues */}
        {productType === 'buku_katalog' && (
          <line
            x1={rx + rw / 2}
            y1={ry}
            x2={rx + rw / 2}
            y2={ry + rh}
            stroke={palette.crease}
            strokeWidth="1.1"
            strokeDasharray="3 2"
          />
        )}
        {productType === 'brosur_flyer' && finishing.binding === 'fold_1' && (
          <line
            x1={rx + rw / 2}
            y1={ry}
            x2={rx + rw / 2}
            y2={ry + rh}
            stroke={palette.crease}
            strokeWidth="1"
            strokeDasharray="3 2"
          />
        )}
        {productType === 'brosur_flyer' && finishing.binding === 'fold_2' && (
          <>
            <line
              x1={rx + rw / 3}
              y1={ry}
              x2={rx + rw / 3}
              y2={ry + rh}
              stroke={palette.crease}
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <line
              x1={rx + (rw * 2) / 3}
              y1={ry}
              x2={rx + (rw * 2) / 3}
              y2={ry + rh}
              stroke={palette.crease}
              strokeWidth="1"
              strokeDasharray="3 2"
            />
          </>
        )}
        {productType === 'map_folder' && (
          <>
            <line
              x1={rx + rw / 2}
              y1={ry}
              x2={rx + rw / 2}
              y2={ry + rh}
              stroke={palette.crease}
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <polygon
              points={`${rx + rw / 2},${ry + rh * 0.72} ${rx + rw - 4},${ry + rh * 0.78} ${rx + rw},${ry + rh} ${rx + rw / 2},${ry + rh}`}
              fill={palette.side}
              stroke={palette.stroke}
              strokeWidth="0.9"
            />
          </>
        )}
        {productType === 'kalender' &&
          [0.2, 0.35, 0.5, 0.65, 0.8].map((t) => (
            <circle
              key={t}
              cx={rx + rw * t}
              cy={ry + 4}
              r="2.2"
              fill="#FFFFFF"
              stroke={palette.stroke}
              strokeWidth="1"
            />
          ))}

        {/* Top width dimension */}
        <g stroke="#0369A1" strokeWidth="0.85">
          <line x1={rx} y1={ry - 7} x2={rx + rw} y2={ry - 7} />
          <line x1={rx} y1={ry - 10} x2={rx} y2={ry - 4} />
          <line x1={rx + rw} y1={ry - 10} x2={rx + rw} y2={ry - 4} />
        </g>
        <text
          x={rx + rw / 2}
          y={ry - 12}
          textAnchor="middle"
          className="fill-sky-800 text-[9.5px] font-mono font-semibold"
        >
          {flatWidth > 0 ? `${fmtDim(flatWidth)} cm` : '—'}
        </text>

        {/* Left height dimension */}
        <g stroke="#475569" strokeWidth="0.85">
          <line x1={rx - 7} y1={ry} x2={rx - 7} y2={ry + rh} />
          <line x1={rx - 10} y1={ry} x2={rx - 4} y2={ry} />
          <line x1={rx - 10} y1={ry + rh} x2={rx - 4} y2={ry + rh} />
        </g>
        <text
          x={rx - 13}
          y={ry + rh / 2}
          textAnchor="middle"
          transform={`rotate(-90 ${rx - 13} ${ry + rh / 2})`}
          className="fill-slate-700 text-[9.5px] font-mono font-semibold"
        >
          {flatHeight > 0 ? `${fmtDim(flatHeight)} cm` : '—'}
        </text>
      </svg>
    );
  };

  if (compact) {
    return (
      <div className="h-full flex flex-col justify-between gap-2 p-2.5 rounded-xl bg-white/80 border border-sky-200/80">
        <div className="perf-svg w-full h-[140px] flex items-center justify-center bg-gradient-to-b from-[#f3f8ff] to-white rounded-lg border border-sky-100 p-1">
          {isBox && !overrideFlatSize ? renderBox3DSvg() : renderFlatSheetSvg()}
        </div>

        <div className="space-y-1 text-[11px] min-w-0">
          <div className="flex items-baseline justify-between gap-2 bg-sky-50/90 border border-sky-100 rounded-md px-2 py-1">
            <span className="font-medium text-sky-900/80 truncate">
              {isFoodBox || isSouvenirBox
                ? isSplit
                  ? 'Bahan / Lbr (2 lbr)'
                  : 'Ukuran Bahan Cetak'
                : 'Ukuran Bentangan'}
            </span>
            <span className="font-mono font-bold tabular-nums text-sky-950 whitespace-nowrap">
              {flatWidth > 0 && flatHeight > 0 ? `${flatWidth} × ${flatHeight} cm` : '— × —'}
            </span>
          </div>

          {isBox &&
            printAreaWidth != null &&
            printAreaHeight != null &&
            printAreaWidth > 0 &&
            printAreaHeight > 0 && (
              <div className="flex items-baseline justify-between gap-2 bg-indigo-50/75 border border-indigo-100 rounded-md px-2 py-1">
                <span className="font-medium text-indigo-900/80 truncate">
                  {isiCetakan > 1
                    ? `Area Cetak (${isiCetakan} isi · ${isiCols}×${isiRows})`
                    : 'Ukuran Area Cetak'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-indigo-900 whitespace-nowrap">
                  {printAreaWidth} × {printAreaHeight} cm
                </span>
              </div>
            )}

          {isSouvenirBox && !overrideFlatSize && isSplit && souvenirBreakdown?.splitReason && (
            <p className="text-[10px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1 leading-snug">
              {souvenirBreakdown.splitReason}
            </p>
          )}

          <p className="text-[10.5px] text-slate-600 leading-snug line-clamp-2" title={formulaNote}>
            {isiCetakan > 1 && singlePrintAreaWidth && singlePrintAreaHeight
              ? `1 pola ${singlePrintAreaWidth}×${singlePrintAreaHeight} cm (+0,5 cm jarak → bahan +1/+2 cm)`
              : formulaNote}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-xl bg-gradient-to-br from-sky-50/80 via-indigo-50/40 to-white border border-sky-200/75">
      <div className="perf-svg w-full sm:w-52 h-40 shrink-0 flex items-center justify-center bg-white rounded-lg border border-sky-100 shadow-xs p-1.5">
        {isBox && !overrideFlatSize ? renderBox3DSvg() : renderFlatSheetSvg()}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-xs font-medium text-slate-500">
            {isFoodBox || isSouvenirBox
              ? isSplit
                ? 'Ukuran Bahan Cetak / Lembar (2 lbr/box):'
                : 'Ukuran Bahan Cetak (Panjang × Lebar):'
              : 'Ukuran Bentangan / Cetak:'}
          </span>
          <span className="text-sm font-mono font-semibold tabular-nums text-slate-900">
            {flatWidth > 0 && flatHeight > 0 ? `${flatWidth} × ${flatHeight} cm` : '— × — cm'}
          </span>
          {isBox && isiCetakan > 1 && flatWidth > 0 && flatHeight > 0 && (
            <span className="text-[11px] font-mono font-semibold text-sky-800">
              · Isi {isiCetakan} cetakan/lbr ({isiCols}×{isiRows})
            </span>
          )}
        </div>

        {isBox &&
          printAreaWidth != null &&
          printAreaHeight != null &&
          printAreaWidth > 0 &&
          printAreaHeight > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-1">
              <span className="text-xs font-medium text-slate-500">
                {isiCetakan > 1
                  ? `Ukuran Area Cetak (${isiCetakan} isi):`
                  : isSplit
                    ? 'Ukuran Area Cetak / Lembar:'
                    : 'Ukuran Area Cetak:'}
              </span>
              <span className="text-xs font-mono font-semibold tabular-nums text-sky-800">
                {printAreaWidth} × {printAreaHeight} cm
              </span>
              <span className="text-[11px] text-slate-500">
                {isiCetakan > 1 && singlePrintAreaWidth && singlePrintAreaHeight
                  ? `(1 pola ${singlePrintAreaWidth}×${singlePrintAreaHeight} cm + 0,5 cm jarak → bahan +1/+2 cm)`
                  : isTutupFull
                    ? '(+1 cm panjang, +1,5 cm lebar → bahan cetak)'
                    : '(+1 cm panjang, +2 cm lebar → bahan cetak)'}
              </span>
            </div>
          )}

        {isTutupTidakFull && !overrideFlatSize && flatWidth > 0 && flatHeight > 0 && (
          <p className="text-[11px] font-mono tabular-nums text-slate-600 mt-1">
            Tutup tidak full {fmtDim(Math.round((heightCm / 2) * 10) / 10)} cm (½×T) · Panjang area (T×2)+(L×2)+T/2 · Lebar area (T×2)+P
          </p>
        )}

        {isSouvenirBox && !overrideFlatSize && souvenirBreakdown && flatWidth > 0 && flatHeight > 0 && (
          <p className="text-[11px] font-mono tabular-nums text-slate-600 mt-1">
            {souvenirBreakdown.style === 'tutup_selip'
              ? `Alas ${souvenirBreakdown.alas} cm · Tinggi ${souvenirBreakdown.tinggi} cm · Tutup ${souvenirBreakdown.tutup} cm (L penuh) · Lidah selip ${souvenirBreakdown.lidahSelip} cm · Area lem ${souvenirBreakdown.lidahLem} cm`
              : `Alas ${souvenirBreakdown.alas} cm · Tinggi ${souvenirBreakdown.tinggi} cm · Tutup ${souvenirBreakdown.tutup} cm · Jinjing ${souvenirBreakdown.jinjing} cm · Area lem ${souvenirBreakdown.lidahLem} cm`}
          </p>
        )}

        {isSouvenirBox && !overrideFlatSize && isSplit && souvenirBreakdown?.splitReason && (
          <p className="text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mt-2 leading-snug">
            {souvenirBreakdown.splitReason}
          </p>
        )}

        <p className="text-xs text-slate-500 mt-1 leading-relaxed">{formulaNote}</p>

        {isFoodBox && !overrideFlatSize && flatWidth > 0 && flatHeight > 0 && (
          <p className="text-[11px] font-medium text-sky-800 mt-1">
            {foodBoxStyle === 'tutup_full'
              ? 'Rumus Spreadsheet — Box Landscape & Tutup Full (tanpa finishing lem)'
              : 'Box Makanan Tutup Tidak Full — Tutup ½ Tinggi (tanpa finishing lem)'}
          </p>
        )}
      </div>
    </div>
  );
});
