import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE_H, CATALOG, COUNTER_T, DRAWER_FRONT_CHARGE, DRAWER_MIN_D, PANTRY_TWO_DOOR_OVER, TRAY_MAX_W, catalogById, catalogForDesign, categoryLabelsForLine, drawerFrontCount, finishesForLine, maxTraysFor, takesAppliedEnds, takesWaterfall } from '../model/catalog';
import { NumberField } from './NumberField';
import { MODULAR_BRANDS, brandOf, closestFinish, itemFinishId, skuFor, skuVariantFor, unitFinishes } from '../model/brands';
import { companyFinishes } from '../model/companyCatalog';
import { money, tryFormula } from '../model/pricing';
import {
  APPLIANCE_CATS,
  APPLIANCE_3D_MODELS,
  APPLIANCE_CAT_LABELS,
  applianceId,
  appliancesToCsv,
  LINER_CABINET_CLEARANCE,
  parseAppliancesCsv,
  requiredCabinetWidth,
  selectedApplianceWidth,
} from '../model/appliances';
import type { ApplianceItem, ApplianceSelection, CatalogItem, FrontKind, HandleItem, KitchenType, PlacedItem, ProductLine } from '../model/types';
import { effectiveDims, footprintW, itemPrice, laneConflicts, laneItems, largestOpening, openingFor, roughInConflict, sideExposed, spaceLeft, uid, useStore, widthPartners } from '../state/store';
import { api, ApiError, type DealerWithPrefs, type RestrictedBrands } from '../api/client';
import { useIsConsumer, useSession } from '../state/session';
import { removeItemWithUndo } from './actions';
import { HANDLE_3D_MODELS, SLIDER_4PANEL_MIN_W } from '../three/models';
import { CatalogThumb } from './CabinetImage';
import { useFinish } from './WallsView';
import { fmtIn } from './svg';

const HINGED_FRONTS: FrontKind[] = ['door1', 'doordrawer', 'burner', 'propane', 'blind', 'blindl', 'blindr', 'fridge', 'fridgep', 'corner', 'susan', 'sink1', 'sink1f'];

/** Whether the cabinet carries a single hinged door at its CURRENT width —
 *  the always-hinged fronts, plus the tall pantry up to 24" (a pair past it). */
function hingeable(front: FrontKind, w: number): boolean {
  if (HINGED_FRONTS.includes(front)) return true;
  if (front === 'pantry') return w <= PANTRY_TWO_DOOR_OVER;
  return false;
}

/** Cabinet appliance categories that house an insulated liner — these enforce
 *  the liner cutout-width + clearance rule (see LINER_CABINET_CLEARANCE). */
const LINER_RULE_CATS = ['grill', 'griddle', 'sideburner', 'powerburner'];
const usesLinerRule = (c?: string) => !!c && LINER_RULE_CATS.includes(c);

export function Modal({ title, sub, onClose, children, wide, dock }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode; wide?: boolean; dock?: boolean }) {
  // Docked: a side panel with no backdrop, so the drawing stays visible (and
  // clickable) while you change the cabinet.
  if (dock)
    return (
      <aside className="side-panel" role="dialog" aria-label={title}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {sub && <p className="modal-sub">{sub}</p>}
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="side-panel-body">{children}</div>
      </aside>
    );
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {sub && <p className="modal-sub">{sub}</p>}
          </div>
          <button className="btn-ghost" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function MiniPreview({ cat, finishId }: { cat: CatalogItem; finishId?: string }) {
  const defaultId = useStore((s) => s.design.finishId);
  const fin = useFinish(finishId ?? defaultId);
  return <CatalogThumb cat={cat} fin={fin} />;
}

/** Series + door-finish picker shown at the top of the Add dialog. Sets the
 *  DESIGN default finish, so every thumbnail/price below re-renders in it and
 *  new cabinets match — individual cabinets can still override in their own
 *  settings. */
function FinishBar({ line, kitchenType, finishId, onPick }: { line: ProductLine | undefined; kitchenType?: KitchenType; finishId: string; onPick: (id: string) => void }) {
  const catalogPrefs = useSession((s) => s.catalogPrefs);
  const hidden = new Set(catalogPrefs?.hiddenFinishes ?? []);
  const fins = [
    ...finishesForLine(line, kitchenType).filter((f) => !hidden.has(f.id)),
    ...((line ?? 'ext') === 'ext' ? companyFinishes(catalogPrefs) : []),
  ];
  const groups = [...new Set(fins.map((f) => f.group ?? ''))];
  const cur = fins.find((f) => f.id === finishId) ?? fins[0];
  const swatch = (color: string) => (
    <span
      style={{
        display: 'inline-block',
        width: 11,
        height: 11,
        borderRadius: 2,
        background: color,
        marginRight: 5,
        border: '1px solid rgba(0,0,0,.28)',
        verticalAlign: 'middle',
      }}
    />
  );
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '8px 0 10px' }}>
      {groups.length > 1 && (
        <div className="seg">
          {groups.map((g) => (
            <button
              key={g}
              className={(cur.group ?? '') === g ? 'seg-btn active' : 'seg-btn'}
              title={g}
              onClick={() => {
                const first = fins.find((f) => (f.group ?? '') === g);
                if (first) onPick(first.id);
              }}
            >
              {g ? g.split(' · ')[0] : 'Series'}
            </button>
          ))}
        </div>
      )}
      <div className="seg" style={{ flexWrap: 'wrap' }}>
        {fins
          .filter((f) => (f.group ?? '') === (cur.group ?? ''))
          .map((f) => (
            <button key={f.id} className={f.id === finishId ? 'seg-btn active' : 'seg-btn'} title={f.name} onClick={() => onPick(f.id)}>
              {swatch(f.body)}
              {f.name}
            </button>
          ))}
      </div>
      <span className="stepper-note" style={{ fontSize: 11, opacity: 0.75 }}>
        sets the whole kitchen — each cabinet can override in its settings
      </span>
    </div>
  );
}

export function AddItemModal() {
  const isConsumer = useIsConsumer();
  const wallId = useStore((s) => s.addToWallId);
  const openAdd = useStore((s) => s.openAdd);
  const addItem = useStore((s) => s.addItem);
  const design = useStore((s) => s.design);
  const setDesignMeta = useStore((s) => s.setDesignMeta);
  const dims = useStore((s) => s.dims);
  const catalogPrefs = useSession((s) => s.catalogPrefs);
  const [tab, setTab] = useState<string>('base');
  const [warn, setWarn] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  if (!wallId) return null;
  const wall = design.walls.find((w) => w.id === wallId);
  if (!wall) return null;

  // Catalog scoped to this design's product line & kitchen type. Auto-convert
  // variants (4-door grills…) and legacy carts are hidden from the picker, and
  // items may list under a different tab than their behavioral category
  // (fridges live under Appliances). Cabinet-company accounts can hide more.
  // Bar-height cabinets are island-only, so the "Bar Height" tab shows only on
  // ghost (island/peninsula) walls.
  const hiddenCabinets = new Set(catalogPrefs?.hiddenCabinets ?? []);
  const available = catalogForDesign(design.line, design.kitchenType).filter((c) => !c.hideFromAdd && !hiddenCabinets.has(c.id));
  const labels = categoryLabelsForLine(design.line);
  const tabEntries = Object.entries(labels)
    .filter(([id]) => available.some((c) => (c.displayCategory ?? c.category) === id))
    .filter(([id]) => wall.ghost || id !== 'bar');
  const activeTab = tabEntries.some(([id]) => id === tab) ? tab : tabEntries[0]?.[0] ?? 'base';

  // a search looks across every tab; otherwise show the active tab
  const q = query.trim().toLowerCase();
  const cats = q
    ? available.filter((c) => `${c.name} ${labels[c.displayCategory ?? c.category] ?? ''} ${c.note ?? ''}`.toLowerCase().includes(q))
    : available.filter((c) => (c.displayCategory ?? c.category) === activeTab);
  const openFloor = largestOpening(design, wallId, 'floor').w;
  const openUpper = largestOpening(design, wallId, 'upper').w;

  return (
    <Modal
      title={`Add to ${wall.name}`}
      sub={`Largest opening — base: ${fmtIn(Math.max(0, openFloor))} · wall: ${fmtIn(Math.max(0, openUpper))}`}
      onClose={() => openAdd(null)}
      wide
    >
      <input
        className="cat-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search cabinets — try “drawer”, “sink” or “grill”"
        aria-label="Search cabinets"
        autoFocus
      />
      <div className="cat-tabs">
        {tabEntries.map(([id, label]) => (
          <button
            key={id}
            className={!q && activeTab === id ? 'cat-tab active' : 'cat-tab'}
            onClick={() => {
              setQuery('');
              setTab(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <FinishBar line={design.line} kitchenType={design.kitchenType} finishId={design.finishId} onPick={(finishId) => setDesignMeta({ finishId })} />
      {(design.line ?? 'ext') === 'ext' && (design.kitchenType ?? 'outdoor') === 'outdoor' && (
        <p className="modal-sub" style={{ margin: '6px 0 10px' }}>
          Looking for {MODULAR_BRANDS.map((b) => b.shortLabel).join(' or ')} modular cabinets? Switch the range under ✨ Design →
          Cabinet style.
        </p>
      )}
      {warn && <div className="warn">{warn}</div>}
      {cats.length === 0 && <p className="cat-empty">Nothing matches “{query}”. Try a different word, or pick a tab above.</p>}
      <div className="cat-grid">
        {cats.map((c) => {
          const open = openingFor(design, wallId, c).w;
          const minW = effectiveDims(c.id, dims).minW;
          const fits = minW <= open + 0.001;
          // Preview & price in the closest finish the unit is actually made in
          // — some units skip a finish (e.g. the 16″ louvered units come in
          // Grove only, not Louvered White). Label the substitution honestly.
          const effId = c.skuPricing ? closestFinish(c, design.finishId) : design.finishId;
          const substituted = c.skuPricing && effId !== design.finishId;
          const effName = brandOf(c.line).finishes.find((f) => f.id === effId)?.name ?? effId;
          const nv = skuVariantFor(c, effId);
          return (
            <button
              key={c.id}
              data-catalog-id={c.id}
              className={`cat-card ${fits ? '' : 'cat-card-dim'}`}
              onClick={() => {
                if (addItem(wallId, c.id)) {
                  setWarn(null);
                  openAdd(null);
                } else {
                  setWarn(`Not enough space for a ${c.name} — needs at least ${fmtIn(minW)}, largest opening is ${fmtIn(Math.max(0, open))}.`);
                }
              }}
            >
              <MiniPreview cat={c} finishId={effId} />
              <span className="cat-name">{c.name}</span>
              <span className="cat-size">
                {fmtIn(c.w)} W × {fmtIn(c.d)} D × {fmtIn(c.h)} H{c.fixed ? ' · set size' : ''}
              </span>
              {nv && !isConsumer && (
                <span className="cat-size">
                  {money(nv.price)}
                  {nv.msrp > nv.price ? ` (was ${money(nv.msrp)})` : ''}
                </span>
              )}
              {substituted && <span className="cat-note">Only made in {effName} for this series — shown as offered.</span>}
              {c.note && <span className="cat-note">{c.note}</span>}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/**
 * Arrows step by `step` (1″ for widths); the value can also be typed directly
 * and is rounded to the nearest 1/4″ and clamped to [min, max] on commit.
 */
/** Size picker for catalog-size units: only the sizes the maker offers, with
 *  the ones that don't fit the space disabled. */
function SizeSelect({ label, note, value, sizes, max = Infinity, onChange }: { label: string; note?: string; value: number; sizes: number[]; max?: number; onChange: (v: number) => void }) {
  return (
    <div className="stepper-row">
      <span className="stepper-label">
        {label}
        {note && <span className="stepper-note">{note}</span>}
      </span>
      <select className="select" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label}>
        {!sizes.includes(value) && <option value={value}>{fmtIn(value)}</option>}
        {sizes.map((s) => (
          <option key={s} value={s} disabled={s > max + 0.001 && s !== value}>
            {fmtIn(s)}
            {s > max + 0.001 && s !== value ? ' — no room' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A dimension the maker fixes for this unit. */
function FixedSize({ label, value }: { label: string; value: number }) {
  return (
    <div className="stepper-row">
      <span className="stepper-label">
        {label}
        <span className="stepper-note">set by the manufacturer</span>
      </span>
      <span className="stepper">{fmtIn(value)}</span>
    </div>
  );
}

function Stepper({
  label,
  value,
  step,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  // don't fight the user's typing — only sync from the prop when not editing
  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const v = parseFloat(text);
    if (Number.isNaN(v)) {
      setText(String(value));
      return;
    }
    const r = Math.min(max, Math.max(min, Math.round(v * 4) / 4));
    setText(String(r));
    if (r !== value) onChange(r);
  };

  // Apply as the user types (no Enter needed) once it's a complete in-range
  // number, so partial entries like "1" of "12" don't fire early.
  const live = (t: string) => {
    const v = parseFloat(t);
    if (!Number.isFinite(v) || v < min || v > max) return;
    const r = Math.round(v * 4) / 4;
    if (r !== value) onChange(r);
  };

  const bump = (dir: 1 | -1) => {
    const r = Math.min(max, Math.max(min, Math.round((value + dir * step) * 4) / 4));
    setText(String(r));
    if (r !== value) onChange(r);
  };

  return (
    <div className="stepper-row">
      <span className="stepper-label">{label}</span>
      <div className="stepper">
        <button onClick={() => bump(-1)} disabled={value - step < min - 0.001}>
          −
        </button>
        <input
          className="stepper-input"
          value={text}
          inputMode="decimal"
          onFocus={() => setEditing(true)}
          onChange={(e) => {
            setText(e.target.value);
            live(e.target.value);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            else if (e.key === 'ArrowUp') {
              e.preventDefault();
              bump(1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              bump(-1);
            }
          }}
        />
        <button onClick={() => bump(1)} disabled={value + step > max + 0.001}>
          +
        </button>
      </div>
    </div>
  );
}

/**
 * Appliance picker shown on appliance-housing cabinets (grills, fridges,
 * burners, kamado, griddle). Choose an inventory item, or declare the customer
 * is supplying their own. Grills surface their recommended insulated liner.
 */
function ApplianceSection({ it, cat }: { it: PlacedItem; cat: CatalogItem }) {
  const isConsumer = useIsConsumer();
  const appliances = useStore((s) => s.appliances);
  const updateItem = useStore((s) => s.updateItem);
  const design = useStore((s) => s.design);
  const dimOverrides = useStore((s) => s.dims);
  const linerClearance = useStore((s) => s.linerClearance);
  const want = cat.applianceCat;

  const options = useMemo(
    () => appliances.filter((a) => a.category === want && a.active !== false),
    [appliances, want]
  );
  // Group by brand for the <optgroup>s.
  const byBrand = useMemo(() => {
    const m = new Map<string, ApplianceItem[]>();
    for (const a of options) (m.get(a.brand) ?? m.set(a.brand, []).get(a.brand)!).push(a);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [options]);

  const sel = it.appliance;
  const mode: 'none' | 'inventory' | 'own' = sel?.mode ?? 'none';
  const selected = sel?.mode === 'inventory' ? options.find((a) => a.id === sel.applianceId) : undefined;
  const liner = selected?.linerId ? appliances.find((a) => a.id === selected.linerId) : undefined;
  // Made-to-size cabinets need frame clearance around the liner; a factory
  // cabinet is built for its grill size, so only "wider than the cabinet"
  // is a real problem there.
  const reqW = usesLinerRule(want)
    ? requiredCabinetWidth(sel, appliances, cat.fixed ? 0 : linerClearance)
    : want === 'fridge' || want === 'icemaker' || want === 'hood'
      ? selectedApplianceWidth(sel, appliances) ?? 0
      : 0;

  // A fridge/ice maker just needs an opening sized to fit it — so when a model
  // is picked, auto-size the opening's width, depth AND height to the unit's
  // dimensions. The countertop is always drawn at counter height (BASE_H), so a
  // unit shorter than the counter shows the gap underneath automatically. Width
  // is clamped to the free space on the wall. A hood IS the unit, so picking a
  // hood model sizes the hood itself the same way.
  const fitDims = (next: ApplianceSelection | undefined): Partial<PlacedItem> => {
    if (want !== 'fridge' && want !== 'icemaker' && want !== 'hood') return {};
    if (!next || next.mode !== 'inventory' || !next.applianceId) return {};
    const item = appliances.find((a) => a.id === next.applianceId);
    if (!item) return {};
    const dr = effectiveDims(it.catalogId, dimOverrides);
    const patch: Partial<PlacedItem> = {};
    if (item.cutoutW && item.cutoutW > 0) {
      const available = it.w + spaceLeft(design, it.wallId, cat.lane);
      const w = Math.round(Math.min(item.cutoutW, available, dr.maxW) * 100) / 100;
      if (w !== it.w) patch.w = w;
    }
    if (item.cutoutD && item.cutoutD > 0) {
      const d = Math.round(Math.min(Math.max(item.cutoutD, dr.minD), dr.maxD) * 100) / 100;
      if (d !== it.d) patch.d = d;
    }
    if (item.cutoutH && item.cutoutH > 0) {
      const minH = cat.minH ?? 12;
      const maxH = cat.maxH ?? 96;
      const h = Math.round(Math.min(Math.max(item.cutoutH, minH), maxH) * 100) / 100;
      if (h !== it.h) patch.h = h;
    }
    return patch;
  };

  const set = (next: ApplianceSelection | undefined) => updateItem(it.id, { appliance: next, ...fitDims(next) });

  return (
    <div className="appliance-section">
      <div className="stepper-row">
        <span className="stepper-label">
          {APPLIANCE_CAT_LABELS[want!]}
          <span className="stepper-note">shown on the report</span>
        </span>
        <div className="seg">
          <button className={mode === 'inventory' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ mode: 'inventory', withLiner: true })}>
            From inventory
          </button>
          <button className={mode === 'own' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ mode: 'own', ownText: sel?.ownText ?? '' })}>
            Customer's own
          </button>
          <button className={mode === 'none' ? 'seg-btn active' : 'seg-btn'} onClick={() => set(undefined)}>
            None
          </button>
        </div>
      </div>

      {mode === 'inventory' && (
        <>
          <select
            className="select appliance-select"
            value={sel?.applianceId ?? ''}
            onChange={(e) => set({ ...sel!, mode: 'inventory', applianceId: e.target.value || undefined })}
          >
            <option value="">— Select {APPLIANCE_CAT_LABELS[want!].toLowerCase()} —</option>
            {byBrand.map(([brand, items]) => (
              <optgroup key={brand} label={brand}>
                {items.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.model}
                    {a.name ? ` — ${a.name}` : ''}
                    {a.msrp > 0 && !isConsumer ? ` (${money(a.msrp)})` : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {options.length === 0 && (
            <p className="card-sub" style={{ marginTop: 6 }}>
              No {APPLIANCE_CAT_LABELS[want!].toLowerCase()} models in inventory yet. An admin can add them under Appliances.
            </p>
          )}
          {selected && liner && (
            <div className="seg appliance-liner" style={{ marginTop: 8 }}>
              <button
                className={sel?.withLiner !== false ? 'seg-btn active' : 'seg-btn'}
                onClick={() => set({ ...sel!, withLiner: true })}
                title={`${liner.brand} ${liner.model} — ${money(liner.msrp)}`}
              >
                + Insulated liner (recommended)
              </button>
              <button className={sel?.withLiner === false ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ ...sel!, withLiner: false })}>
                Without liner
              </button>
            </div>
          )}
          {selected && (selected.panelCharge ?? 0) > 0 && (
            <div className="seg appliance-liner" style={{ marginTop: 8 }}>
              <button
                className={sel?.withPanel !== false ? 'seg-btn active' : 'seg-btn'}
                onClick={() => set({ ...sel!, withPanel: true })}
                title={`Custom cabinet-matched panel(s) — ${money(selected.panelCharge ?? 0)}`}
              >
                + Matching panel(s)
              </button>
              <button className={sel?.withPanel === false ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ ...sel!, withPanel: false })}>
                Stainless (no panel)
              </button>
            </div>
          )}
          {selected && (
            <div className="price-line" style={{ marginTop: 6 }}>
              {selected.brand} {selected.model}
              {!isConsumer && selected.msrp > 0 && (
                <>
                  : <b>{money(selected.msrp)}</b>
                </>
              )}
              {sel?.withLiner !== false && liner && (
                <span className="price-sub">
                  {' '}
                  + liner {liner.model}
                  {liner.msrp > 0 && !isConsumer ? ` ${money(liner.msrp)}` : ''}
                </span>
              )}
              {selected.panelCharge && sel?.withPanel !== false ? <span className="price-sub"> + panel{isConsumer ? '' : ` ${money(selected.panelCharge)}`}</span> : null}
              {liner?.cutoutW ? <span className="price-sub"> · liner cutout {fmtIn(liner.cutoutW)} W</span> : null}
              {(want === 'fridge' || want === 'icemaker') && it.h < BASE_H - 0.01 ? (
                <span className="price-sub"> · {fmtIn(BASE_H - it.h)} gap under counter</span>
              ) : null}
            </div>
          )}
          {reqW > 0 &&
            it.w + 0.01 < reqW &&
            (usesLinerRule(want) && cat.fixed ? (
              <div className="warn" style={{ marginTop: 8 }}>
                ⚠ This {APPLIANCE_CAT_LABELS[want!].toLowerCase()} needs a {fmtIn(reqW)} opening — too wide for this {fmtIn(it.w)} cabinet. Choose
                the next cabinet size up.
              </div>
            ) : usesLinerRule(want) ? (
              <div className="warn" style={{ marginTop: 8 }}>
                ⚠ This {APPLIANCE_CAT_LABELS[want!].toLowerCase()} needs a cabinet at least {fmtIn(reqW)} wide
                {liner?.cutoutW ? ` (liner cutout ${fmtIn(liner.cutoutW)} + ${fmtIn(linerClearance)} clearance)` : ''}. Widen the cabinet above to fit it.
              </div>
            ) : (
              <div className="warn" style={{ marginTop: 8 }}>
                ⚠ Not enough room on this wall — the {APPLIANCE_CAT_LABELS[want!].toLowerCase()} is {fmtIn(reqW)} wide but only {fmtIn(it.w)} of
                open space is available here. Free up space (shorten or remove a neighbouring cabinet) so it fits.
              </div>
            ))}
        </>
      )}

      {mode === 'own' && (
        <input
          className="appliance-own-input"
          placeholder="Describe the appliance the customer will use"
          value={sel?.ownText ?? ''}
          onChange={(e) => set({ mode: 'own', ownText: e.target.value })}
        />
      )}
    </div>
  );
}

export function EditItemModal() {
  const isConsumer = useIsConsumer();
  const editingId = useStore((s) => s.editingId);
  const design = useStore((s) => s.design);
  const openEditor = useStore((s) => s.openEditor);
  const updateItem = useStore((s) => s.updateItem);
  const removeItem = useStore((s) => s.removeItem);
  const duplicateItem = useStore((s) => s.duplicateItem);
  const setCornerOverride = useStore((s) => s.setCornerOverride);
  const pricing = useStore((s) => s.pricing);
  const dims = useStore((s) => s.dims);
  const appliances = useStore((s) => s.appliances);
  const linerClearance = useStore((s) => s.linerClearance);

  if (!editingId) return null;
  const it = design.items.find((i) => i.id === editingId);
  if (!it) return null;
  const cat = catalogById(it.catalogId);
  const wall = design.walls.find((w) => w.id === it.wallId);
  if (!wall) return null;

  // Auto corner filler: a compact editor to adjust or remove the clearance.
  // Its id is `cf-${wallId}-${end}` (see store.autoCornerFillers).
  if (it.auto) {
    const end: 'start' | 'end' = it.id.endsWith('-start') ? 'start' : 'end';
    const key = `${it.wallId}:${end}`;
    const overridden = design.cornerOverrides?.[key] != null;
    return (
      <Modal title="Corner Filler" sub={`Added automatically on ${wall.name}`} onClose={() => openEditor(null)}>
        <div className="edit-note">
          This filler holds the run off the corner so doors and drawers clear the cabinets on the adjoining wall. Narrow it
          or remove it to free up space — just make sure your hardware still clears.
        </div>
        <div className="stepper-list">
          <Stepper label="Width" value={it.w} step={0.5} min={0.5} max={8} onChange={(w) => setCornerOverride(key, { w })} />
        </div>
        <div className="modal-actions">
          <button
            className="btn-danger"
            onClick={() => {
              setCornerOverride(key, { off: true });
              openEditor(null);
            }}
          >
            Remove filler
          </button>
          {overridden && (
            <button className="btn-ghost" onClick={() => setCornerOverride(key, null)}>
              Reset to standard 3″
            </button>
          )}
          <button className="btn-primary" onClick={() => openEditor(null)}>
            Done
          </button>
        </div>
      </Modal>
    );
  }

  const left = spaceLeft(design, it.wallId, cat.lane);
  // The width editor spans the CONVERSION PAIR's ranges, not just the current
  // variant's: a 4-door grill whose own minW sits above the 2-door threshold
  // could never be stepped back down (the clamp blocked the very widths that
  // trigger the down-conversion). Space and appliance minimums still apply.
  const partners = widthPartners(it.catalogId);
  const ownRange = effectiveDims(it.catalogId, dims);
  const dimRange = {
    ...ownRange,
    // pull-out trays ride on drawer slides too — same box-depth floor
    minD: it.trays > 0 ? Math.max(ownRange.minD, DRAWER_MIN_D) : ownRange.minD,
    minW: partners.down ? Math.min(ownRange.minW, effectiveDims(partners.down, dims).minW) : ownRange.minW,
    maxW: partners.up ? Math.max(ownRange.maxW, effectiveDims(partners.up, dims).maxW) : ownRange.maxW,
  };
  const maxW = Math.min(dimRange.maxW, it.w + left);
  // A grill/griddle/burner's insulated liner needs cabinet width ≥ liner cutout
  // + clearance; a fridge/ice maker needs a cabinet at least as wide as the unit.
  const appMinW = usesLinerRule(cat.applianceCat)
    ? requiredCabinetWidth(it.appliance, appliances, cat.fixed ? 0 : linerClearance)
    : cat.applianceCat === 'fridge' || cat.applianceCat === 'icemaker'
      ? selectedApplianceWidth(it.appliance, appliances) ?? 0
      : 0;
  const minW = Math.max(dimRange.minW, Math.min(appMinW, maxW));
  const price = itemPrice(design, it, pricing);
  const island = wall.ghost;
  // trays as configured: none past TRAY_MAX_W or once doors became drawers
  const maxTrays = maxTraysFor(cat, it);
  const traysBlocked = (cat.maxTrays ?? 0) > 0 && maxTrays === 0;

  // Free space beside this cabinet — up to the nearest lane-mate or the wall
  // end. Editing a side slides the cabinet, giving exact control over its
  // distance from the wall edge or the neighbouring cabinet. (Uppers stacked
  // clear above/below this one aren't beside it.)
  const laneMates = laneItems(design.items, it.wallId, cat.lane).filter((o) => o.id !== it.id && laneConflicts(o, it, cat.lane));
  // Advanced settings: fronts carrying a TOP drawer row / false front
  // whose height can be overridden per cabinet.
  const topRowFront = ['sink', 'sink1f', 'sinkdrawer', 'drawers3', 'drawers4', 'doordrawer', 'door2drawer', 'trashdrawer', 'propanedrawer', 'cooktop'].includes(cat.front);
  const sinkFalse = cat.front === 'sink' || cat.front === 'sink1f' || cat.front === 'sinkdrawer';
  // Hidden cabinets pick their own pull; active inventory handles offered.
  // (getState, not a hook: this sits below a conditional return, where a
  // subscription would change the hook order between renders and crash React)
  const hiddenPulls = useStore.getState().handles.filter((h) => h.active !== false);
  const fpw = footprintW(it);
  const leftEdge = laneMates.reduce((m, o) => {
    const e = o.x + footprintW(o);
    return e <= it.x + 0.001 ? Math.max(m, e) : m;
  }, 0);
  const rightEdge = laneMates.reduce((m, o) => (o.x >= it.x + fpw - 0.001 ? Math.min(m, o.x) : m), wall.length);
  const gapL = Math.round(Math.max(0, it.x - leftEdge) * 100) / 100;
  const gapR = Math.round(Math.max(0, rightEdge - it.x - fpw) * 100) / 100;
  const slide = (x: number) => updateItem(it.id, { x: Math.round(Math.min(Math.max(x, leftEdge), rightEdge - fpw) * 8) / 8 });

  // NewAge units: series & door finish are per-cabinet options (like the
  // manufacturer's own product page). Effective finish = the cabinet's own
  // choice, else the kitchen default.
  const effFinishId = cat.skuPricing ? itemFinishId(design, it, cat) : design.finishId;
  const naV = skuVariantFor(cat, effFinishId);
  const naFins = unitFinishes(cat);
  const naGroups = [...new Set(naFins.map((f) => f.group!))];
  const effGroup = naFins.find((f) => f.id === effFinishId)?.group;

  // One end treatment per side: none / applied panel / finished end / waterfall.
  const endRow = (side: 'left' | 'right') => {
    const L = side === 'left';
    // Applied ends + waterfalls only make sense on an EXPOSED side (a run end).
    // A finished end (finished side, no added width) is always available.
    const exposed = sideExposed(design, it, side);
    const applied = L ? it.endL : it.endR;
    const fin = L ? it.finL : it.finR;
    const wf = L ? it.waterfallL : it.waterfallR;
    const set = (mode: 'none' | 'applied' | 'finished' | 'waterfall') =>
      updateItem(
        it.id,
        L
          ? { endL: mode === 'applied', finL: mode === 'finished', waterfallL: mode === 'waterfall', endsAuto: false }
          : { endR: mode === 'applied', finR: mode === 'finished', waterfallR: mode === 'waterfall', endsAuto: false }
      );
    return (
      <div className="stepper-row">
        <span className="stepper-label">
          {L ? 'Left end' : 'Right end'}
          {L && <span className="stepper-note">applied adds 0.75″ width</span>}
        </span>
        <div className="seg seg-sm">
          <button className={!applied && !fin && !wf ? 'seg-btn active' : 'seg-btn'} onClick={() => set('none')}>
            None
          </button>
          {takesAppliedEnds(cat) && exposed && (
            <button className={applied ? 'seg-btn active' : 'seg-btn'} title="Applied end panel (+0.75″ width) — exposed run ends" onClick={() => set('applied')}>
              Applied
            </button>
          )}
          {takesAppliedEnds(cat) && (
            <button
              className={fin ? 'seg-btn active' : 'seg-btn'}
              title="Finished end — side built in finished material (no added width)"
              onClick={() => set('finished')}
            >
              Finished
            </button>
          )}
          {takesWaterfall(cat) && exposed && (
            <button className={wf ? 'seg-btn active' : 'seg-btn'} title="Waterfall — countertop wraps to the floor (run ends)" onClick={() => set('waterfall')}>
              Waterfall
            </button>
          )}
        </div>
      </div>
    );
  };
  const hasEndOptions = takesAppliedEnds(cat) || takesWaterfall(cat);

  return (
    <Modal title={cat.fixed ? cat.name : `${fmtIn(it.w)} ${cat.name}`} sub={`Changes apply as you make them · space left on this wall: ${fmtIn(Math.max(0, left))}`} onClose={() => openEditor(null)} dock>
      {cat.note && <div className="edit-note">{cat.note}</div>}
      <div className="edit-grid">
        <div className="stepper-list">
          {cat.fixed ? (
            <>
              <div className="stepper-row">
                <span className="stepper-label">
                  Size
                  <span className="stepper-note">set by the manufacturer — not editable</span>
                </span>
                <span className="stepper">
                  {fmtIn(it.w)} W × {fmtIn(it.d)} D × {fmtIn(it.h)} H
                </span>
              </div>
              {naGroups.length > 0 && (
                <div className="stepper-row">
                  <span className="stepper-label">
                    Series
                    {naGroups.length === 1 && <span className="stepper-note">only series offered for this unit</span>}
                  </span>
                  <div className="seg">
                    {naGroups.map((g) => (
                      <button
                        key={g}
                        className={effGroup === g ? 'seg-btn active' : 'seg-btn'}
                        title={g}
                        onClick={() => {
                          const first = naFins.find((f) => f.group === g);
                          if (first) updateItem(it.id, { finish: first.id });
                        }}
                      >
                        {g.split(' · ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {naFins.length > 0 && (
                <div className="stepper-row">
                  <span className="stepper-label">
                    Door finish
                    {!it.finish && <span className="stepper-note">following the kitchen default</span>}
                  </span>
                  <div className="seg">
                    {naFins
                      .filter((f) => f.group === effGroup)
                      .map((f) => (
                        <button key={f.id} className={effFinishId === f.id ? 'seg-btn active' : 'seg-btn'} onClick={() => updateItem(it.id, { finish: f.id })}>
                          <span
                            style={{
                              display: 'inline-block',
                              width: 10,
                              height: 10,
                              borderRadius: 2,
                              background: f.body,
                              marginRight: 6,
                              border: '1px solid rgba(0,0,0,.25)',
                              verticalAlign: 'middle',
                            }}
                          />
                          {f.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {cat.widths ? (
                <SizeSelect label="Width" note="sizes this cabinet is made in" value={it.w} sizes={cat.widths} max={maxW} onChange={(w) => updateItem(it.id, { w })} />
              ) : (
                <Stepper label="Width" value={it.w} step={1} min={minW} max={maxW} onChange={(w) => updateItem(it.id, { w })} />
              )}
              {dimRange.minD === dimRange.maxD ? (
                <FixedSize label="Depth" value={it.d} />
              ) : (
                <Stepper label="Depth" value={it.d} step={1} min={dimRange.minD} max={dimRange.maxD} onChange={(d) => updateItem(it.id, { d })} />
              )}
              {cat.heights ? (
                <SizeSelect label="Height" value={it.h} sizes={cat.heights} onChange={(h) => updateItem(it.id, { h })} />
              ) : cat.minH !== undefined && cat.minH === cat.maxH ? (
                <FixedSize label="Height" value={it.h} />
              ) : (
                <Stepper label="Height" value={it.h} step={1} min={cat.minH ?? 12} max={cat.maxH ?? 96} onChange={(h) => updateItem(it.id, { h })} />
              )}
              {cat.sku && (
                <div className="stepper-row">
                  <span className="stepper-label">Model</span>
                  <span className="stepper">{skuFor(cat, it)}</span>
                </div>
              )}
            </>
          )}
          {cat.front === 'filler' ? (
            <div className="stepper-row">
              <span className="stepper-label">
                Outset of wall
                <span className="stepper-note">auto — flush with neighbor</span>
              </span>
              <span className="stepper">{fmtIn(it.outset)}</span>
            </div>
          ) : cat.lane === 'floor' ? (
            <Stepper label="Outset of wall" value={it.outset} step={1} min={-24} max={24} onChange={(outset) => updateItem(it.id, { outset })} />
          ) : (
            <Stepper label="Height off floor" value={it.mount} step={3} min={30} max={84} onChange={(mount) => updateItem(it.id, { mount })} />
          )}
          {maxTrays > 0 && (
            <Stepper
              label="Pull-out trays"
              value={it.trays}
              step={1}
              min={0}
              max={maxTrays}
              onChange={(trays) => updateItem(it.id, trays > 0 && it.d < DRAWER_MIN_D ? { trays, d: DRAWER_MIN_D } : { trays })}
            />
          )}
          {traysBlocked && (
            <div className="stepper-row">
              <span className="stepper-label">
                Pull-out trays
                <span className="stepper-note">
                  {it.w > TRAY_MAX_W ? `not available over ${TRAY_MAX_W}″ wide (max tray width)` : 'not available with drawer fronts'}
                </span>
              </span>
              <span className="stepper-note">—</span>
            </div>
          )}
          {drawerFrontCount(cat.front) > 0 && (
            <label
              className="stepper-row"
              style={{ cursor: 'pointer' }}
              title={`Swaps the doors under the appliance for drawers — +$${DRAWER_FRONT_CHARGE} per drawer.`}
            >
              <span className="stepper-label">
                Drawers instead of doors (+${drawerFrontCount(cat.front, it.drawerRows) * DRAWER_FRONT_CHARGE})
                <span className="stepper-note">
                  {drawerFrontCount(cat.front) === 4
                    ? `${drawerFrontCount(cat.front, it.drawerRows)} drawers — ${(it.drawerRows ?? 2) === 1 ? 'one tall drawer' : 'a stacked pair'} per side`
                    : `${drawerFrontCount(cat.front, it.drawerRows)} full-width ${(it.drawerRows ?? 2) === 1 ? 'tall drawer' : 'stacked drawers'}`}{' '}
                  at ${DRAWER_FRONT_CHARGE} each
                </span>
              </span>
              <input type="checkbox" checked={!!it.drawerFront} onChange={(e) => updateItem(it.id, { drawerFront: e.target.checked || undefined })} />
            </label>
          )}
          {drawerFrontCount(cat.front) > 0 && it.drawerFront && (
            <div className="stepper-row">
              <span className="stepper-label">
                Drawer rows
                <span className="stepper-note">one tall drawer when the cabinet is too short for two</span>
              </span>
              <div className="seg">
                <button className={(it.drawerRows ?? 2) === 1 ? 'seg-btn active' : 'seg-btn'} onClick={() => updateItem(it.id, { drawerRows: 1 })}>
                  1 drawer
                </button>
                <button className={(it.drawerRows ?? 2) === 2 ? 'seg-btn active' : 'seg-btn'} onClick={() => updateItem(it.id, { drawerRows: undefined })}>
                  2 drawers
                </button>
              </div>
            </div>
          )}
          <Stepper
            label={leftEdge > 0.001 ? 'Space left (to neighbor)' : 'Space left (to wall end)'}
            value={gapL}
            step={1}
            min={0}
            max={gapL + gapR}
            onChange={(v) => slide(leftEdge + v)}
          />
          <Stepper
            label={rightEdge < wall.length - 0.001 ? 'Space right (to neighbor)' : 'Space right (to wall end)'}
            value={gapR}
            step={1}
            min={0}
            max={gapL + gapR}
            onChange={(v) => slide(rightEdge - v - fpw)}
          />
        </div>
        <div className="stepper-list">
          {hasEndOptions && endRow('left')}
          {hasEndOptions && endRow('right')}
          {hingeable(cat.front, it.w) && (
            <div className="stepper-row">
              <span className="stepper-label">{cat.front === 'blind' ? 'Door side' : 'Hinge side'}</span>
              <div className="seg">
                <button
                  className={it.hinge === 'left' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => updateItem(it.id, { hinge: 'left' })}
                >
                  {cat.front === 'blind' ? 'Door left' : 'Left'}
                </button>
                <button
                  className={it.hinge === 'right' ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => updateItem(it.id, { hinge: 'right' })}
                >
                  {cat.front === 'blind' ? 'Door right' : 'Right'}
                </button>
              </div>
            </div>
          )}
          {cat.hidden && (
            <div className="stepper-row">
              <span className="stepper-label">
                Pull style
                <span className="stepper-note">this cabinet only - independent of the job handle</span>
              </span>
              <select
                className="select-input"
                value={it.handleId ?? 'tab'}
                onChange={(e) => updateItem(it.id, { handleId: e.target.value || undefined })}
              >
                <option value="tab">Top tab pull (default)</option>
                <option value="">Job handle</option>
                <option value="none">No pull</option>
                {hiddenPulls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
      {topRowFront && (
        <details className="report-price-controls" style={{ marginTop: 6 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Advanced settings</summary>
          <div className="stepper-row" style={{ marginTop: 6 }}>
            <span className="stepper-label">
              {sinkFalse ? 'False front height' : 'Top drawer height'}
              <span className="stepper-note">inches - 0 goes back to automatic</span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <NumberField
                value={it.topRowH ?? 0}
                min={0}
                max={18}
                step={0.25}
                onCommit={(v) => updateItem(it.id, { topRowH: v > 0 ? v : undefined })}
              />
              {it.topRowH != null && (
                <button className="seg-btn" onClick={() => updateItem(it.id, { topRowH: undefined })}>
                  Auto
                </button>
              )}
            </span>
          </div>
        </details>
      )}
      {cat.applianceCat && <ApplianceSection it={it} cat={cat} />}
      {island && cat.category !== 'appliance' && (
        <div className="price-line" style={{ marginTop: 4 }}>
          On island — finished back panel applied automatically.
        </div>
      )}
      {cat.category !== 'appliance' && cat.skuPricing && naV && (
        <div className="price-line">
          {isConsumer ? (
            <>SKU {naV.sku}</>
          ) : (
            <>
              Price: <b>{money(naV.price)}</b>
              {naV.msrp > naV.price && <span className="price-sub"> (was {money(naV.msrp)})</span>}
              <span className="price-sub"> · SKU {naV.sku}</span>
            </>
          )}
        </div>
      )}
      {cat.category !== 'appliance' && cat.sku && !isConsumer && <div className="price-line">Price: by dealer quote — the manufacturer publishes no list price.</div>}
      {cat.category !== 'appliance' && !cat.skuPricing && !cat.sku && !isConsumer && (
        <div className="price-line">
          Unit price: <b>{price.error ? '—' : money(price.total)}</b>
          {!price.error && (
            <span className="price-sub">
              {' '}
              ({cat.perInch ? `${money(cat.perInch)}/in` : `box ${money(price.cabinet)}`}
              {price.trays > 0 ? ` + trays ${money(price.trays)}` : ''}
              {price.ends > 0 ? ` + ends ${money(price.ends)}` : ''}
              {price.back > 0 ? ` + back ${money(price.back)}` : ''})
            </span>
          )}
          {price.error && <span className="warn-inline"> formula error: {price.error}</span>}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn-danger" onClick={() => removeItemWithUndo(it.id)}>
          Remove
        </button>
        <button className="btn-ghost" onClick={() => duplicateItem(it.id)} disabled={left < it.w}>
          Duplicate
        </button>
        <button className="btn-primary" onClick={() => openEditor(null)}>
          Done
        </button>
      </div>
    </Modal>
  );
}

/** Horizontal position rows — both the from-left and from-right distances are
 *  directly editable (editing one updates the other).
 *
 *  `width` switches them from centre-based to EDGE-based. A rough-in is a
 *  point, so its centre IS its position; but a door or window is dimensioned
 *  to the opening itself the way it's built and measured on site — a 36" door
 *  set 12" off the left jamb reads "12 to the opening", not "30 to its
 *  centre". `x` stays the centre in the model either way. */
function PositionFields({ x, wallLen, width = 0, onChange }: { x: number; wallLen: number; width?: number; onChange: (x: number) => void }) {
  const half = width / 2;
  const span = Math.max(0, wallLen - width); // travel available to the near edge
  const fromLeft = Math.round(Math.max(0, x - half) * 100) / 100;
  const fromRight = Math.round(Math.max(0, wallLen - (x + half)) * 100) / 100;
  const edge = width > 0;
  return (
    <>
      <Stepper
        label={edge ? 'Left edge from left' : 'Center from left'}
        value={fromLeft}
        step={1}
        min={0}
        max={span}
        onChange={(v) => onChange(Math.max(half, Math.min(wallLen - half, v + half)))}
      />
      <Stepper
        label={edge ? 'Right edge from right' : 'Center from right'}
        value={fromRight}
        step={1}
        min={0}
        max={span}
        onChange={(v) => onChange(Math.max(half, Math.min(wallLen - half, wallLen - v - half)))}
      />
    </>
  );
}

export function RoughInModal() {
  const id = useStore((s) => s.editingRoughInId);
  const design = useStore((s) => s.design);
  const updateRoughIn = useStore((s) => s.updateRoughIn);
  const removeRoughIn = useStore((s) => s.removeRoughIn);
  const openRoughIn = useStore((s) => s.openRoughIn);
  const r = design.roughIns.find((x) => x.id === id);
  if (!r) return null;
  const wall = design.walls.find((w) => w.id === r.wallId);
  const wallLen = wall?.length ?? 120;
  const wallH = wall?.height ?? 96;
  const conflict = roughInConflict(design, r);
  const set = (patch: Partial<typeof r>) => updateRoughIn(r.id, patch);
  return (
    <Modal
      title={r.kind === 'plumbing' ? 'Plumbing Stub-Out' : r.kind === 'gas' ? 'Gas Stub-Out' : 'Electrical Outlet'}
      sub={`On ${wall?.name ?? 'wall'}`}
      onClose={() => openRoughIn(null)}
    >
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={r.kind === 'plumbing' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ kind: 'plumbing' })}>
          Plumbing
        </button>
        <button className={r.kind === 'electrical' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ kind: 'electrical' })}>
          Electrical
        </button>
        <button className={r.kind === 'gas' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ kind: 'gas' })}>
          Gas
        </button>
      </div>
      {conflict && (
        <div className="warn">
          ⚠ Conflict — this stub-out must sit fully behind one cabinet and clear each cabinet end by at least 1″ (2″ where
          there’s an applied end panel). Move it so its full width fits inside a cabinet with that clearance. Tip: you can
          drag it directly on the wall elevation.
        </div>
      )}
      <div className="stepper-list">
        <Stepper label="Width" value={r.w} step={1} min={1} max={Math.max(1, wallLen)} onChange={(w) => set({ w })} />
        <Stepper label="Height" value={r.h} step={1} min={1} max={Math.max(1, wallH)} onChange={(h) => set({ h })} />
        <PositionFields x={r.x} wallLen={wallLen} onChange={(x) => set({ x })} />
        <Stepper label="Height from floor" value={r.y} step={1} min={0} max={wallH} onChange={(y) => set({ y })} />
      </div>
      <div className="modal-actions">
        <button className="btn-danger" onClick={() => removeRoughIn(r.id)}>
          Remove
        </button>
        <button className="btn-primary" onClick={() => openRoughIn(null)}>
          Save
        </button>
      </div>
    </Modal>
  );
}

export function OpeningModal() {
  const id = useStore((s) => s.editingOpeningId);
  const design = useStore((s) => s.design);
  const updateOpening = useStore((s) => s.updateOpening);
  const removeOpening = useStore((s) => s.removeOpening);
  const openOpening = useStore((s) => s.openOpening);
  const o = design.openings.find((x) => x.id === id);
  if (!o) return null;
  const wall = design.walls.find((w) => w.id === o.wallId);
  const wallLen = wall?.length ?? 120;
  const wallH = wall?.height ?? 96;
  const set = (patch: Partial<typeof o>) => updateOpening(o.id, patch);
  return (
    <Modal
      title={o.kind === 'window' ? 'Window' : o.kind === 'slider' ? 'Sliding Door' : o.kind === 'cutout' ? 'Wall Cutout' : 'Door'}
      sub={`On ${wall?.name ?? 'wall'} · drag to position on the elevation`}
      onClose={() => openOpening(null)}
    >
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={o.kind === 'window' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ kind: 'window' })}>
          Window
        </button>
        <button className={o.kind === 'door' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ kind: 'door', y: 0 })}>
          Door
        </button>
        <button className={o.kind === 'slider' ? 'seg-btn active' : 'seg-btn'} onClick={() => set({ kind: 'slider', y: 0 })}>
          Sliding
        </button>
      </div>
      <div className="stepper-list">
        <Stepper label="Width" value={o.w} step={1} min={6} max={Math.max(6, wallLen)} onChange={(w) => set({ w })} />
        <Stepper label="Height" value={o.h} step={1} min={6} max={Math.max(6, wallH)} onChange={(h) => set({ h })} />
        <PositionFields x={o.x} wallLen={wallLen} width={o.w} onChange={(x) => set({ x })} />
        <Stepper label="Sill height (from floor)" value={o.y} step={1} min={0} max={Math.max(0, wallH - o.h)} onChange={(y) => set({ y })} />
      </div>
      {o.kind === 'slider' && (
        <p className="card-sub" style={{ marginTop: 8 }}>
          {o.w >= SLIDER_4PANEL_MIN_W
            ? `4-panel unit (openings ${SLIDER_4PANEL_MIN_W}″ and wider).`
            : `2-panel unit — widen to ${SLIDER_4PANEL_MIN_W}″ or more for the 4-panel door.`}
        </p>
      )}
      <div className="modal-actions">
        <button className="btn-danger" onClick={() => removeOpening(o.id)}>
          Remove
        </button>
        <button className="btn-primary" onClick={() => openOpening(null)}>
          Save
        </button>
      </div>
    </Modal>
  );
}

/** Footer that pushes the current admin globals to the server for all dealers. */
export function SaveGlobalFooter({ onSave }: { onSave: () => Promise<void> }) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="modal-actions" style={{ alignItems: 'center' }}>
      {error && <span className="warn-inline">{error}</span>}
      {state === 'saved' && <span className="ok-inline">Saved for all dealers.</span>}
      <button
        className="btn-primary"
        disabled={state === 'saving'}
        onClick={async () => {
          setError(null);
          setState('saving');
          try {
            await onSave();
            setState('saved');
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not save.');
            setState('idle');
          }
        }}
      >
        {state === 'saving' ? 'Saving…' : 'Save for all dealers'}
      </button>
    </div>
  );
}

/** One editable handle row: photo, name, retail & dealer price. */
function HandleRow({ h, onChange, onRemove }: { h: HandleItem; onChange: (patch: Partial<HandleItem>) => void; onRemove: () => void }) {
  const [name, setName] = useState(h.name);
  const [retail, setRetail] = useState(h.retail ? String(h.retail) : '');
  const [dealer, setDealer] = useState(h.dealer ? String(h.dealer) : '');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setName(h.name), [h.name]);
  const num = (s: string) => Math.max(0, parseFloat(s.replace(/[$,]/g, '')) || 0);
  const pickPhoto = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 1_500_000) {
      alert('That image is too large — please use one under 1.5 MB.');
      return;
    }
    const r = new FileReader();
    r.onload = () => onChange({ photo: String(r.result) });
    r.readAsDataURL(file);
  };
  return (
    <div className="handle-row">
      <div className="handle-photo" onClick={() => fileRef.current?.click()} title="Click to set a photo">
        {h.photo ? <img src={h.photo} alt="" /> : <span>＋</span>}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) pickPhoto(f);
            e.target.value = '';
          }}
        />
      </div>
      <input className="dim-input" value={name} placeholder="Handle name" onChange={(e) => setName(e.target.value)} onBlur={() => onChange({ name: name.trim() })} />
      <select className="select" value={h.model ?? 'bar'} title="Which 3D model shows in the designer and renders" onChange={(e) => onChange({ model: e.target.value })}>
        {HANDLE_3D_MODELS.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </select>
      <input className="dim-input" value={retail} inputMode="decimal" placeholder="Retail" onChange={(e) => setRetail(e.target.value)} onBlur={() => onChange({ retail: num(retail) })} />
      <input className="dim-input" value={dealer} inputMode="decimal" placeholder="Dealer" onChange={(e) => setDealer(e.target.value)} onBlur={() => onChange({ dealer: num(dealer) })} />
      <button className="btn-danger-ghost" title="Remove" onClick={onRemove}>
        ✕
      </button>
    </div>
  );
}

/** Admin: cabinet handle / hardware inventory with photos and pricing. */
export function HandlesModal() {
  const open = useStore((s) => s.handlesOpen);
  const setOpen = useStore((s) => s.setHandlesOpen);
  const handles = useStore((s) => s.handles);
  const setHandles = useStore((s) => s.setHandles);
  if (!open) return null;
  const update = (id: string, patch: Partial<HandleItem>) => setHandles(handles.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  const remove = (id: string) => setHandles(handles.filter((h) => h.id !== id));
  const add = () => setHandles([...handles, { id: uid('handle'), name: '', retail: 0, dealer: 0, active: true }]);
  return (
    <Modal
      title="Cabinet handles"
      sub="The pulls/knobs you offer — set a photo, the retail price and your dealer cost. The report counts the handles across a design and prices the one selected for the job."
      onClose={() => setOpen(false)}
      wide
    >
      <div className="handle-list">
        <div className="handle-row handle-row-head">
          <span>Photo</span>
          <span>Name</span>
          <span>3D model</span>
          <span>Retail $</span>
          <span>Dealer $</span>
          <span></span>
        </div>
        {handles.map((h) => (
          <HandleRow key={h.id} h={h} onChange={(patch) => update(h.id, patch)} onRemove={() => remove(h.id)} />
        ))}
        {handles.length === 0 && <p className="card-sub">No handles yet. Click “Add handle”.</p>}
      </div>
      <div className="appliance-tools">
        <button className="btn-ghost" onClick={add}>
          + Add handle
        </button>
      </div>
      <SaveGlobalFooter onSave={async () => void (await api.setHandles(useStore.getState().handles))} />
    </Modal>
  );
}

export function PricingModal() {
  const open = useStore((s) => s.pricingOpen);
  const setOpen = useStore((s) => s.setPricingOpen);
  const pricing = useStore((s) => s.pricing);
  const setFormula = useStore((s) => s.setFormula);
  const panelRates = useStore((s) => s.panelRates);
  const setPanelRates = useStore((s) => s.setPanelRates);

  const rows = useMemo(() => CATALOG.filter((c) => c.category !== 'appliance' && !c.perInch && !c.line), []);

  if (!open) return null;
  const rateField = (label: string, note: string, key: 'applied' | 'finished' | 'woodgrainPerCab') => (
    <label className="stepper-row" style={{ alignItems: 'center' }}>
      <span className="stepper-label">
        {label}
        <span className="stepper-note">{note}</span>
      </span>
      <span className="stepper">
        $
        <input
          className="stepper-input"
          inputMode="decimal"
          value={panelRates[key]}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (Number.isFinite(v) && v >= 0) setPanelRates({ ...panelRates, [key]: v });
          }}
        />
        /sqft
      </span>
    </label>
  );
  return (
    <Modal
      title="Base pricing formulas"
      sub="Box price = formula (the dealer's cost). Variables: W, D, H in inches (default W*D + 500). Drawers, trays, panels & add-ons price on top automatically. Dealers mark these up with their own margin."
      onClose={() => setOpen(false)}
      wide
    >
      <div className="stepper-list" style={{ marginBottom: 12 }}>
        {rateField('Applied end / island back panels', 'separate ¾″ finished panel', 'applied')}
        {rateField('Finished ends', 'cabinet side built in finished material', 'finished')}
        {rateField('Woodgrain finish', 'added to every cabinet box when a Timberline woodgrain is the job finish', 'woodgrainPerCab')}
      </div>
      <div className="pricing-table">
        <div className="pricing-row pricing-head">
          <span>Cabinet</span>
          <span>Formula</span>
          <span>@ default size</span>
          <span></span>
        </div>
        {rows.map((c) => {
          const formula = pricing[c.id] ?? c.formula;
          const { price, error } = tryFormula(formula, { W: c.w, D: c.d, H: c.h });
          const overridden = pricing[c.id] !== undefined && pricing[c.id] !== c.formula;
          return (
            <div className="pricing-row" key={c.id}>
              <span className="pricing-name">{c.name}</span>
              <span>
                <input
                  className={error ? 'formula-input formula-bad' : 'formula-input'}
                  value={formula}
                  onChange={(e) => setFormula(c.id, e.target.value)}
                  spellCheck={false}
                />
                {error && <div className="warn-inline">{error}</div>}
              </span>
              <span className="pricing-sample">{error ? '—' : money(price)}</span>
              <span>
                {overridden && (
                  <button className="btn-ghost" title="Reset to default" onClick={() => setFormula(c.id, null)}>
                    ↺
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <SaveGlobalFooter
        onSave={() =>
          Promise.all([api.setPricing(useStore.getState().pricing), api.setPanelRates(useStore.getState().panelRates)]).then(() => undefined)
        }
      />
    </Modal>
  );
}

/** Retail price formulas — the basis for contractor "% off retail" accounts. */
export function RetailPricingModal() {
  const open = useStore((s) => s.retailPricingOpen);
  const setOpen = useStore((s) => s.setRetailPricingOpen);
  const retailPricing = useStore((s) => s.retailPricing);
  const setRetailFormula = useStore((s) => s.setRetailFormula);

  const rows = useMemo(() => CATALOG.filter((c) => c.category !== 'appliance' && !c.perInch && !c.line), []);

  if (!open) return null;
  return (
    <Modal
      title="Retail pricing formulas"
      sub="The retail (list) price per cabinet. Contractors on '% off retail' pay this minus their discount. Variables: W, D, H in inches. Blank = falls back to the base price formula."
      onClose={() => setOpen(false)}
      wide
    >
      <div className="pricing-table">
        <div className="pricing-row pricing-head">
          <span>Cabinet</span>
          <span>Retail formula</span>
          <span>@ default size</span>
          <span></span>
        </div>
        {rows.map((c) => {
          const set = retailPricing[c.id] !== undefined;
          const formula = retailPricing[c.id] ?? c.formula;
          const { price, error } = tryFormula(formula, { W: c.w, D: c.d, H: c.h });
          return (
            <div className="pricing-row" key={c.id}>
              <span className="pricing-name">{c.name}</span>
              <span>
                <input
                  className={error ? 'formula-input formula-bad' : 'formula-input'}
                  value={retailPricing[c.id] ?? ''}
                  placeholder={c.formula}
                  onChange={(e) => setRetailFormula(c.id, e.target.value)}
                  spellCheck={false}
                />
                {error && <div className="warn-inline">{error}</div>}
              </span>
              <span className="pricing-sample">{error ? '—' : money(price)}</span>
              <span>
                {set && (
                  <button className="btn-ghost" title="Clear (use base price)" onClick={() => setRetailFormula(c.id, null)}>
                    ↺
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <SaveGlobalFooter onSave={() => api.setRetailPricing(useStore.getState().retailPricing).then(() => undefined)} />
    </Modal>
  );
}

function DimCell({
  value,
  placeholder,
  onCommit,
}: {
  value: number | undefined;
  placeholder: number;
  onCommit: (v: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => setText(value === undefined ? '' : String(value)), [value]);
  return (
    <input
      className="dim-input"
      value={text}
      placeholder={String(placeholder)}
      inputMode="decimal"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const t = text.trim();
        if (t === '') return onCommit(undefined);
        const v = parseFloat(t);
        onCommit(Number.isNaN(v) ? undefined : Math.round(v * 4) / 4);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen);
  const setOpen = useStore((s) => s.setSettingsOpen);
  const dims = useStore((s) => s.dims);
  const setDim = useStore((s) => s.setDim);

  const rows = useMemo(() => CATALOG.filter((c) => c.category !== 'appliance' && !c.line), []);

  if (!open) return null;
  return (
    <Modal
      title="Cabinet size limits"
      sub="Global min/max width &amp; depth for each cabinet — applies to every dealer. Blank = use the catalog default (shown as the placeholder)."
      onClose={() => setOpen(false)}
      wide
    >
      <div className="settings-table">
        <div className="settings-row settings-head">
          <span>Cabinet</span>
          <span>Min W</span>
          <span>Max W</span>
          <span>Min D</span>
          <span>Max D</span>
        </div>
        {rows.map((c) => {
          const o = dims[c.id] ?? {};
          return (
            <div className="settings-row" key={c.id}>
              <span className="pricing-name">{c.name}</span>
              <DimCell value={o.minW} placeholder={c.minW} onCommit={(minW) => setDim(c.id, { minW })} />
              <DimCell value={o.maxW} placeholder={c.maxW} onCommit={(maxW) => setDim(c.id, { maxW })} />
              <DimCell value={o.minD} placeholder={c.minD ?? 12} onCommit={(minD) => setDim(c.id, { minD })} />
              <DimCell value={o.maxD} placeholder={c.maxD ?? 36} onCommit={(maxD) => setDim(c.id, { maxD })} />
            </div>
          );
        })}
      </div>
      <SaveGlobalFooter onSave={() => api.setCabinetDims(useStore.getState().dims).then(() => undefined)} />
    </Modal>
  );
}

/** One editable inventory row. Local text mirrors commit on blur. */
function ApplianceRow({
  a,
  liners,
  onChange,
  onRemove,
  dup,
}: {
  a: ApplianceItem;
  liners: ApplianceItem[];
  onChange: (patch: Partial<ApplianceItem>) => void;
  onRemove: () => void;
  /** Another inventory row shares this brand + model — flag it so stale
   *  copies (with different cutout sizes) get cleaned up. */
  dup?: boolean;
}) {
  const [brand, setBrand] = useState(a.brand);
  const [model, setModel] = useState(a.model);
  const [name, setName] = useState(a.name);
  const [msrp, setMsrp] = useState(String(a.msrp));
  const numStr = (n?: number) => (n === undefined ? '' : String(n));
  const [cw, setCw] = useState(numStr(a.cutoutW));
  const [cd, setCd] = useState(numStr(a.cutoutD));
  const [ch, setCh] = useState(numStr(a.cutoutH));
  const [panel, setPanel] = useState(numStr(a.panelCharge));
  useEffect(() => setBrand(a.brand), [a.brand]);
  useEffect(() => setModel(a.model), [a.model]);
  useEffect(() => setName(a.name), [a.name]);
  useEffect(() => setMsrp(String(a.msrp)), [a.msrp]);
  useEffect(() => setCw(numStr(a.cutoutW)), [a.cutoutW]);
  useEffect(() => setCd(numStr(a.cutoutD)), [a.cutoutD]);
  useEffect(() => setCh(numStr(a.cutoutH)), [a.cutoutH]);
  useEffect(() => setPanel(numStr(a.panelCharge)), [a.panelCharge]);

  // Commit a numeric field: blank → cleared, otherwise a non-negative number.
  const commitNum = (key: 'cutoutW' | 'cutoutD' | 'cutoutH' | 'panelCharge', text: string) => {
    const t = text.replace(/[$,]/g, '').trim();
    if (t === '') return onChange({ [key]: undefined });
    const v = parseFloat(t);
    onChange({ [key]: Number.isFinite(v) && v >= 0 ? v : undefined });
  };
  // liners use a cutout opening; fridges/ice makers carry their own W×D×H.
  const sized = a.category === 'liner' || a.category === 'fridge' || a.category === 'icemaker';
  const panelReadyCat = a.category === 'fridge' || a.category === 'icemaker';
  const modelChoices = APPLIANCE_3D_MODELS.filter((m) => m.cats.includes(a.category));

  return (
    <div className="appliance-row">
      <select className="select" value={a.category} onChange={(e) => onChange({ category: e.target.value as ApplianceItem['category'] })}>
        {APPLIANCE_CATS.map((c) => (
          <option key={c} value={c}>
            {APPLIANCE_CAT_LABELS[c]}
          </option>
        ))}
      </select>
      <input className="dim-input" value={brand} placeholder="Brand" onChange={(e) => setBrand(e.target.value)} onBlur={() => onChange({ brand: brand.trim() })} />
      <input
        className={`dim-input${dup ? ' dup-model' : ''}`}
        value={model}
        placeholder="Model #"
        title={dup ? 'DUPLICATE: another inventory row has this same brand + model. Appliances may be wired to the other copy (with a different cutout size) — delete one and re-select its liner on the affected rows.' : undefined}
        onChange={(e) => setModel(e.target.value)}
        onBlur={() => onChange({ model: model.trim() })}
      />
      <input className="dim-input" value={name} placeholder="Description" onChange={(e) => setName(e.target.value)} onBlur={() => onChange({ name: name.trim() })} />
      <input
        className="dim-input"
        value={msrp}
        inputMode="decimal"
        placeholder="MSRP"
        onChange={(e) => setMsrp(e.target.value)}
        onBlur={() => {
          const v = parseFloat(msrp.replace(/[$,]/g, ''));
          onChange({ msrp: Number.isFinite(v) && v >= 0 ? v : 0 });
        }}
      />
      {sized ? (
        <div className="cutout-cell" title={a.category === 'liner' ? 'Insulated-liner cutout opening (inches). Width + the liner clearance sets the minimum cabinet width.' : 'Appliance size (inches). Height drives the gap shown under the counter.'}>
          <input className="dim-input cutout-in" value={cw} inputMode="decimal" placeholder="W" onChange={(e) => setCw(e.target.value)} onBlur={() => commitNum('cutoutW', cw)} />
          <span className="cutout-x">×</span>
          <input className="dim-input cutout-in" value={cd} inputMode="decimal" placeholder="D" onChange={(e) => setCd(e.target.value)} onBlur={() => commitNum('cutoutD', cd)} />
          <span className="cutout-x">×</span>
          <input className="dim-input cutout-in" value={ch} inputMode="decimal" placeholder="H" onChange={(e) => setCh(e.target.value)} onBlur={() => commitNum('cutoutH', ch)} />
        </div>
      ) : (
        <select className="select" value={a.linerId ?? ''} onChange={(e) => onChange({ linerId: e.target.value || undefined })}>
          <option value="">— no liner —</option>
          {liners.map((l) => (
            <option key={l.id} value={l.id}>
              {l.brand} {l.model}
              {l.cutoutW ? ` (${l.cutoutW}″ cut)` : ''}
            </option>
          ))}
        </select>
      )}
      {panelReadyCat ? (
        <input
          className="dim-input"
          value={panel}
          inputMode="decimal"
          placeholder="Panel $"
          title="Panel-ready: charge for the custom cabinet-matched door panel(s). Leave blank for stainless."
          onChange={(e) => setPanel(e.target.value)}
          onBlur={() => commitNum('panelCharge', panel)}
        />
      ) : (
        <span className="appliance-pad" />
      )}
      {modelChoices.length > 0 ? (
        <select className="select" value={a.model3d ?? ''} onChange={(e) => onChange({ model3d: e.target.value || undefined })} title="3D body shown in the viewer and renders. Auto = matched by brand/model name (or the generic stand-in).">
          <option value="">Auto</option>
          {modelChoices.map((mm) => (
            <option key={mm.key} value={mm.key}>
              {mm.label}
            </option>
          ))}
        </select>
      ) : (
        <span className="appliance-pad" />
      )}
      <button className="btn-danger-ghost" title="Remove" onClick={onRemove}>
        ✕
      </button>
    </div>
  );
}

/** Per-brand "visible to these accounts" picker. Empty = visible to everyone. */
function BrandVisibility({
  accounts,
  value,
  onChange,
}: {
  accounts: DealerWithPrefs[];
  value: number[];
  onChange: (ids: number[]) => void;
}) {
  const sel = new Set(value);
  const toggle = (id: number) => {
    const n = new Set(sel);
    n.has(id) ? n.delete(id) : n.add(id);
    onChange([...n]);
  };
  const summary = value.length === 0 ? 'Everyone' : `${value.length} customer${value.length > 1 ? 's' : ''}`;
  return (
    <details className="brand-vis">
      <summary>
        Visible to: <b>{summary}</b>
      </summary>
      <div className="brand-vis-list">
        {accounts.length === 0 && <span className="card-sub">No customer accounts yet.</span>}
        {accounts.map((a) => (
          <label key={a.id} className="brand-vis-row">
            <input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} />
            <span>
              {a.name}
              {a.companyName ? ` — ${a.companyName}` : ''}
              {a.role === 'contractor' ? ' (contractor)' : ''}
            </span>
          </label>
        ))}
        {value.length > 0 && (
          <button className="link-btn" onClick={() => onChange([])}>
            Reset to everyone
          </button>
        )}
      </div>
    </details>
  );
}

export function AppliancesModal() {
  const open = useStore((s) => s.appliancesOpen);
  const setOpen = useStore((s) => s.setAppliancesOpen);
  const appliances = useStore((s) => s.appliances);
  const brands = useStore((s) => s.applianceBrands);
  const setAppliances = useStore((s) => s.setAppliances);
  const setApplianceBrands = useStore((s) => s.setApplianceBrands);
  const linerClearance = useStore((s) => s.linerClearance);
  const setLinerClearance = useStore((s) => s.setLinerClearance);
  const [csvMsg, setCsvMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [accounts, setAccounts] = useState<DealerWithPrefs[]>([]);
  const [restricted, setRestricted] = useState<RestrictedBrands>({});

  // Load the account list + current brand visibility when the modal opens.
  useEffect(() => {
    if (!open) return;
    api.listDealers().then(({ dealers }) => setAccounts(dealers.filter((d) => d.role !== 'admin'))).catch(() => undefined);
    api.getRestrictedBrands().then(({ restrictedBrands }) => setRestricted(restrictedBrands)).catch(() => undefined);
  }, [open]);

  const setBrandVisibility = (brand: string, ids: number[]) =>
    setRestricted((r) => {
      const n = { ...r };
      if (ids.length) n[brand] = ids;
      else delete n[brand];
      return n;
    });

  // Brands shown = those with a discount set plus every brand used in inventory.
  const brandNames = useMemo(() => {
    const s = new Set<string>(Object.keys(brands));
    for (const a of appliances) if (a.brand) s.add(a.brand);
    return [...s].sort((x, y) => x.localeCompare(y));
  }, [brands, appliances]);
  const liners = useMemo(() => appliances.filter((a) => a.category === 'liner'), [appliances]);
  // Brand+model pairs that appear on MORE than one row — stale copies with
  // different cutout sizes cause "I edited the liner but the grill still uses
  // the old size" confusion, so flag them loudly.
  const dupKeys = useMemo(() => {
    const count = new Map<string, number>();
    for (const a of appliances) {
      const k = `${a.brand} ${a.model}`.trim().toLowerCase();
      if (k) count.set(k, (count.get(k) ?? 0) + 1);
    }
    return new Set([...count.entries()].filter(([, n]) => n > 1).map(([k]) => k));
  }, [appliances]);
  const listRef = useRef<HTMLDivElement>(null);

  if (!open) return null;

  const updateAppliance = (id: string, patch: Partial<ApplianceItem>) => {
    let next = appliances.map((a) => (a.id === id ? { ...a, ...patch } : a));
    // Keep ids in sync if brand/model changed and the new id is free.
    if (patch.brand !== undefined || patch.model !== undefined) {
      const a = next.find((x) => x.id === id)!;
      const newId = applianceId(a.brand, a.model);
      if (newId && newId !== id && !next.some((x) => x.id === newId)) {
        next = next.map((x) => (x.id === id ? { ...x, id: newId } : x.linerId === id ? { ...x, linerId: newId } : x));
      }
    }
    setAppliances(next);
  };

  // New rows go to the TOP of the list and the list scrolls back up - burying
  // a blank row at the bottom of a long modal made it look like nothing happened.
  const addRow = () => {
    const id = `new-${appliances.length + 1}-${Math.max(1, Math.round(Date.now() % 1e6))}`;
    setAppliances([{ id, category: 'grill', brand: '', model: '', name: '', msrp: 0, active: true }, ...appliances]);
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      listRef.current?.querySelector<HTMLInputElement>('.appliance-row:not(.appliance-row-head) input')?.focus();
    });
  };

  const removeRow = (id: string) =>
    setAppliances(appliances.filter((a) => a.id !== id).map((a) => (a.linerId === id ? { ...a, linerId: undefined } : a)));

  const setBrandPct = (brand: string, pct: number | undefined) => {
    const next = { ...brands };
    if (pct === undefined || Number.isNaN(pct)) delete next[brand];
    else next[brand] = { discountPct: pct };
    setApplianceBrands(next);
  };

  const importCsv = (text: string) => {
    const { items, errors } = parseAppliancesCsv(text);
    if (items.length === 0) {
      setCsvMsg({ ok: false, text: errors[0] ?? 'No rows found in the file.' });
      return;
    }
    setAppliances(items);
    setCsvMsg({
      ok: errors.length === 0,
      text: errors.length === 0 ? `Imported ${items.length} items (replaced existing). Review, then Save for all dealers.` : `Imported ${items.length} items, ${errors.length} skipped: ${errors.slice(0, 3).join(' ')}`,
    });
  };

  // Append/merge: add the parsed items to the existing inventory (upsert by id),
  // so a brand file (e.g. NewAge) can be added without wiping what's there.
  const appendCsv = (text: string) => {
    const { items, errors } = parseAppliancesCsv(text);
    if (items.length === 0) {
      setCsvMsg({ ok: false, text: errors[0] ?? 'No rows found in the file.' });
      return;
    }
    const ids = new Set(items.map((i) => i.id));
    const merged = [...appliances.filter((a) => !ids.has(a.id)), ...items];
    setAppliances(merged);
    setCsvMsg({
      ok: errors.length === 0,
      text: `Added ${items.length} items (inventory now ${merged.length}). Review, set each brand's visibility above, then Save for all dealers.${errors.length ? ` ${errors.length} rows skipped.` : ''}`,
    });
  };

  const exportCsv = () => {
    const blob = new Blob([appliancesToCsv(appliances)], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'appliance-inventory.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <Modal
      title="Appliance inventory & brand discounts"
      sub="Grills, griddles, burners, kamados, fridges and insulated liners that drop into outdoor cabinets. Customers see MSRP on the report; the dealer's cost is MSRP minus half the brand discount."
      onClose={() => setOpen(false)}
      wide
    >
      <h3 className="modal-h3">Brands — discount &amp; visibility</h3>
      <p className="card-sub">
        Enter the manufacturer discount you receive (each dealer automatically gets half). Set <b>Visible to</b> to limit a
        brand to specific customer accounts — leave it on <b>Everyone</b> to show it to all.
      </p>
      <div className="brand-grid">
        {brandNames.length === 0 && <span className="card-sub">Add inventory below, then set each brand's discount here.</span>}
        {brandNames.map((b) => (
          <div key={b} className="brand-cell">
            <div className="brand-cell-head">
              <span className="brand-cell-name">{b}</span>
              <span className="suffix-input">
                <DimCell value={brands[b]?.discountPct} placeholder={0} onCommit={(v) => setBrandPct(b, v)} />
                <span className="suffix">%</span>
              </span>
            </div>
            <BrandVisibility accounts={accounts} value={restricted[b] ?? []} onChange={(ids) => setBrandVisibility(b, ids)} />
          </div>
        ))}
      </div>

      <h3 className="modal-h3" style={{ marginTop: 18 }}>
        Liner clearance
      </h3>
      <p className="card-sub">
        A grill/griddle/burner cabinet must be at least this much <b>wider than its insulated liner's cutout</b> (frame
        clearance around the jacket). It sets the minimum cabinet width when a dealer picks an appliance.
      </p>
      <div className="stepper-row" style={{ maxWidth: 320 }}>
        <span className="stepper-label">Minimum extra width</span>
        <span className="suffix-input">
          <DimCell
            value={linerClearance === LINER_CABINET_CLEARANCE ? undefined : linerClearance}
            placeholder={LINER_CABINET_CLEARANCE}
            onCommit={(v) => setLinerClearance(v === undefined || v < 0 ? LINER_CABINET_CLEARANCE : Math.min(24, v))}
          />
          <span className="suffix">″</span>
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 18 }}>
        <h3 className="modal-h3" style={{ margin: 0 }}>Inventory</h3>
        <button className="btn-primary" onClick={addRow} style={{ marginLeft: 'auto' }}>
          + Add appliance
        </button>
      </div>
      <div className="appliance-list" ref={listRef}>
        <div className="appliance-row appliance-row-head">
          <span>Category</span>
          <span>Brand</span>
          <span>Model #</span>
          <span>Description</span>
          <span>MSRP</span>
          <span>Liner / Size W×D×H</span>
          <span>Panel $</span>
          <span>3D model</span>
          <span></span>
        </div>
        {appliances.map((a) => (
          <ApplianceRow key={a.id} a={a} liners={liners} dup={dupKeys.has(`${a.brand} ${a.model}`.trim().toLowerCase())} onChange={(patch) => updateAppliance(a.id, patch)} onRemove={() => removeRow(a.id)} />
        ))}
        {appliances.length === 0 && <p className="card-sub">No appliances yet. Add a row or import a CSV.</p>}
      </div>

      <div className="appliance-tools">
        <button className="btn-ghost" onClick={addRow}>
          + Add row
        </button>
        <label className="btn-ghost file-btn">
          Append CSV
          <input
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) f.text().then(appendCsv);
              e.target.value = '';
            }}
          />
        </label>
        <label className="btn-ghost file-btn">
          Replace from CSV
          <input
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) f.text().then(importCsv);
              e.target.value = '';
            }}
          />
        </label>
        <button className="btn-ghost" onClick={exportCsv} disabled={appliances.length === 0}>
          Export CSV
        </button>
        <span className="card-sub appliance-csv-help">
          CSV columns: category, brand, model, name, msrp, liner_model, cutout_w, cutout_d, cutout_h, panel_charge
        </span>
      </div>
      {csvMsg && <div className={csvMsg.ok ? 'ok-banner' : 'warn'} style={{ marginTop: 8 }}>{csvMsg.text}</div>}

      <SaveGlobalFooter
        onSave={async () => {
          await api.setAppliances(useStore.getState().appliances);
          await api.setApplianceBrands(useStore.getState().applianceBrands);
          await api.setRestrictedBrands(restricted);
          await api.setLinerClearance(useStore.getState().linerClearance);
        }}
      />
    </Modal>
  );
}

/**
 * Dealer-facing inventory: add your own appliances + insulated liners (on top of
 * the admin-managed global list) and hide brands you don't want to offer. Your
 * additions and hidden brands are private to your account.
 */
export function MyAppliancesModal() {
  const open = useStore((s) => s.myAppliancesOpen);
  const setOpen = useStore((s) => s.setMyAppliancesOpen);
  const visible = useStore((s) => s.appliances); // dealer's current (merged) list
  const prefs = useSession((s) => s.prefs);
  const setPrefs = useSession((s) => s.setPrefs);
  const refreshGlobals = useSession((s) => s.refreshGlobals);

  const [own, setOwn] = useState<ApplianceItem[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setState('idle');
    setError(null);
    setHidden(prefs?.hiddenBrands ?? []);
    api.getOwnAppliances().then(({ appliances }) => setOwn(appliances)).catch(() => setOwn([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Liners the dealer can attach to a grill = global (visible) + their own.
  const liners = useMemo(() => {
    const all = [...visible.filter((a) => a.category === 'liner'), ...own.filter((a) => a.category === 'liner')];
    return [...new Map(all.map((l) => [l.id, l])).values()];
  }, [visible, own]);

  // Every brand the dealer could offer, including ones currently hidden (so they
  // can be turned back on). Hidden brands are absent from `visible`, so add them.
  const allBrands = useMemo(() => {
    const s = new Set<string>(hidden);
    for (const a of visible) if (a.brand) s.add(a.brand);
    for (const a of own) if (a.brand) s.add(a.brand);
    return [...s].sort((x, y) => x.localeCompare(y));
  }, [visible, own, hidden]);

  if (!open) return null;

  const hiddenSet = new Set(hidden);
  const toggleHidden = (brand: string) =>
    setHidden((h) => (h.includes(brand) ? h.filter((b) => b !== brand) : [...h, brand]));

  const updateOwn = (id: string, patch: Partial<ApplianceItem>) =>
    setOwn((list) => {
      let next = list.map((a) => (a.id === id ? { ...a, ...patch } : a));
      if (patch.brand !== undefined || patch.model !== undefined) {
        const a = next.find((x) => x.id === id)!;
        const newId = applianceId(a.brand, a.model);
        if (newId && newId !== id && !next.some((x) => x.id === newId)) {
          next = next.map((x) => (x.id === id ? { ...x, id: newId } : x.linerId === id ? { ...x, linerId: newId } : x));
        }
      }
      return next;
    });

  const addRow = () =>
    setOwn((list) => [
      ...list,
      { id: `mine-${Math.max(1, Math.round(Date.now() % 1e6))}-${list.length}`, category: 'grill', brand: '', model: '', name: '', msrp: 0, active: true },
    ]);

  const removeRow = (id: string) =>
    setOwn((list) => list.filter((a) => a.id !== id).map((a) => (a.linerId === id ? { ...a, linerId: undefined } : a)));

  const save = async () => {
    setError(null);
    setState('saving');
    try {
      // Only persist rows that actually have a brand + model.
      const clean = own.filter((a) => a.brand.trim() && a.model.trim());
      await api.setOwnAppliances(clean);
      if (prefs) await setPrefs({ ...prefs, hiddenBrands: hidden });
      await refreshGlobals();
      setState('saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your inventory.');
      setState('idle');
    }
  };

  return (
    <Modal
      title="My appliances & brands"
      sub="Add grills, griddles, burners, fridges and insulated liners you carry, and hide brands you don't want to offer. These are private to your account, on top of the standard catalog."
      onClose={() => setOpen(false)}
      wide
    >
      <h3 className="modal-h3">Brands I offer</h3>
      <p className="card-sub">Uncheck a brand to hide all of its appliances from your designs and reports.</p>
      <div className="brand-grid">
        {allBrands.length === 0 && <span className="card-sub">No brands yet — add appliances below.</span>}
        {allBrands.map((b) => (
          <label key={b} className="brand-toggle">
            <input type="checkbox" checked={!hiddenSet.has(b)} onChange={() => toggleHidden(b)} />
            <span>{b}</span>
          </label>
        ))}
      </div>

      <h3 className="modal-h3" style={{ marginTop: 18 }}>
        My added appliances
      </h3>
      <div className="appliance-list">
        <div className="appliance-row appliance-row-head">
          <span>Category</span>
          <span>Brand</span>
          <span>Model #</span>
          <span>Description</span>
          <span>MSRP</span>
          <span>Liner / Size W×D×H</span>
          <span>Panel $</span>
          <span>3D model</span>
          <span></span>
        </div>
        {own.map((a) => (
          <ApplianceRow
            key={a.id}
            a={a}
            liners={liners}
            dup={[...visible, ...own].filter((x) => `${x.brand} ${x.model}`.trim().toLowerCase() === `${a.brand} ${a.model}`.trim().toLowerCase() && `${a.brand}${a.model}`.trim() !== '').length > 1}
            onChange={(patch) => updateOwn(a.id, patch)}
            onRemove={() => removeRow(a.id)}
          />
        ))}
        {own.length === 0 && <p className="card-sub">You haven't added any appliances yet. Click “Add appliance”.</p>}
      </div>
      <div className="appliance-tools">
        <button className="btn-ghost" onClick={addRow}>
          + Add appliance
        </button>
      </div>

      <div className="modal-actions" style={{ alignItems: 'center' }}>
        {error && <span className="warn-inline">{error}</span>}
        {state === 'saved' && <span className="ok-inline">Saved.</span>}
        <button className="btn-primary" disabled={state === 'saving'} onClick={save}>
          {state === 'saving' ? 'Saving…' : 'Save my inventory'}
        </button>
      </div>
    </Modal>
  );
}
