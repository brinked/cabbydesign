import { useMemo } from 'react';
import type { CatalogItem, FinishOption, PlacedItem } from '../model/types';
import { useStore } from '../state/store';
import { appliance3dModel, selectedApplianceHeight } from '../model/appliances';
import type { CabDims } from '../three/cabinet3d';
import { cabinetSprite, spriteEndExtents, spriteTopY } from '../three/sprite';
import { CabinetFront, CabinetIso } from './svg';

/**
 * Photoreal cabinet for the elevation view: a studio-lit render from the 3D
 * engine, mapped 1:1 onto elevation inches. Drawn inside the item group whose
 * origin is the carcass top-left. Falls back to the SVG drawing if WebGL is
 * unavailable.
 */
export function ElevationCabinet({ cat, it, fin, wallLength }: { cat: CatalogItem; it: PlacedItem; fin: FinishOption; wallLength: number }) {
  const jobStyle = useStore((s) => s.design.doorStyle);
  const style = it.doorStyle ?? jobStyle;
  const counterT = useStore((s) => s.design.counterThickness);
  const appliances = useStore((s) => s.appliances);
  const modelsReady = useStore((s) => s.modelsReady);
  const jobHandleId = useStore((s) => s.design.handleId);
  // 'None' hardware (job-wide or per-cabinet) renders bare doors in elevations too.
  const handleNone = it.handleId ? it.handleId === 'none' : jobHandleId === 'none';
  // corner & lazy-susan cabinets keep their orientation from placement (which
  // wall end they sit at); hinge only moves the single handle — matching the 3D
  // and plan views, so moving a corner cabinet never flips it the wrong way.
  const cornerSide: 1 | -1 | undefined =
    cat.front === 'susan' || cat.front === 'corner'
      ? it.x + (it.w + (it.endL ? 0.75 : 0) + (it.endR ? 0.75 : 0)) / 2 > wallLength / 2
        ? -1
        : 1
      : undefined;
  // fridge/ice-maker housings render the selected unit at its real height, so a
  // shorter unit shows a gap under the counter.
  const applianceH = cat.applianceCat ? selectedApplianceHeight(it.appliance, appliances) : undefined;
  // brand-accurate 3D head for the selected grill/griddle appliance
  const paneled = (() => {
    const sel = it.appliance;
    if (!sel || sel.mode !== 'inventory' || !sel.applianceId || sel.withPanel === false) return false;
    const a = appliances.find((x) => x.id === sel.applianceId);
    return !!a && (a.panelCharge ?? 0) > 0;
  })();
  const mref =
    cat.applianceCat === 'grill' || cat.applianceCat === 'griddle' || cat.applianceCat === 'fridge'
      ? appliance3dModel(it.appliance, appliances)
      : cat.front === 'hood'
        ? { key: 'hood', w: it.w }
        : null;
  const dims: CabDims = { w: it.w, d: it.d, h: it.h, hinge: it.hinge, style, endL: it.endL, endR: it.endR, finL: it.finL, finR: it.finR, cornerSide, applianceH, counterT, modelKey: mref?.key, modelW: mref?.w, topRowH: it.topRowH, handleNone, paneled, drawerFront: it.drawerFront, drawerRows: it.drawerRows };
  const url = useMemo(
    () => cabinetSprite(cat, dims, fin, 'front'),
    [cat, it.w, it.d, it.h, it.hinge, it.endL, it.endR, it.finL, it.finR, style, fin, cornerSide, applianceH, counterT, mref?.key, mref?.w, it.topRowH, paneled, handleNone, modelsReady, it.drawerFront, it.drawerRows]
  );
  if (!url) return <CabinetFront cat={cat} w={it.w} h={it.h} fin={fin} hinge={it.hinge} drawerFront={it.drawerFront} drawerRows={it.drawerRows} />;
  const top = spriteTopY(cat, it.h);
  const { exL, exR } = spriteEndExtents(cat, dims);
  const fpw = it.w + exL + exR;
  return (
    <g>
      {/* item.x is the footprint's left edge — applied ends included */}
      <image href={url} x={0} y={it.h - top} width={fpw} height={top} preserveAspectRatio="none" />
      {/* reliable hit area (sprite has transparent regions) */}
      <rect x={0} y={0} width={fpw} height={it.h} fill="transparent" />
    </g>
  );
}

/** Product-shot thumbnail for catalog cards, with SVG fallback. */
export function CatalogThumb({ cat, fin }: { cat: CatalogItem; fin: FinishOption }) {
  const style = useStore((s) => s.design.doorStyle);
  const modelsReady = useStore((s) => s.modelsReady);
  const url = useMemo(
    () => cabinetSprite(cat, { w: cat.w, d: cat.d, h: cat.h, hinge: 'left', style, endL: false, endR: false }, fin, 'iso'),
    [cat, fin, style, modelsReady]
  );
  if (url) return <img className="mini-preview" src={url} alt={cat.name} />;
  const ox = cat.d * 0.5;
  const oy = cat.d * 0.26;
  const above = (cat.topGearH ?? 0) + oy + 4;
  return (
    <svg viewBox={`-3 ${-above} ${cat.w + ox + 6} ${cat.h + above + 5}`} className="mini-preview">
      <CabinetIso cat={cat} fin={fin} />
    </svg>
  );
}
