// All dimensions are in inches.

export type Lane = 'floor' | 'upper';

/** Cabinet product line (brand). 'ext' = EXT Cabinets custom HDPE
 *  (made-to-size); 'newage' = NewAge Products Classic Series modular outdoor
 *  cabinets (fixed factory sizes; series & door finish chosen per cabinet).
 *  Every line has a Brand record in model/brands.ts — everything that differs
 *  between brands is read from there, never inferred from "has a line". */
export type ProductLine = 'ext' | 'newage' | 'challenger';

/** What the user is designing — filters the catalog offered. */
export type KitchenType = 'indoor' | 'outdoor';

/** One purchasable variant of a modular unit: the SKU + retail pricing for a
 *  catalog item in a specific finish. `msrp` is the compare-at price (shown struck through). */
export interface SkuVariant {
  sku: string;
  price: number;
  msrp: number;
}

export type FrontKind =
  | 'door1'
  | 'door2'
  | 'drawers3'
  | 'drawers4'
  | 'doordrawer'
  | 'door2drawer'
  | 'cooktop'
  | 'range'
  | 'sink'
  | 'sink2'
  | 'sink1'
  | 'sink1f'
  | 'open'
  | 'pantry'
  | 'applianceoven'
  | 'fridgetall'
  | 'trash'
  | 'trashdrawer'
  | 'corner'
  | 'susan'
  | 'blind'
  | 'blindl'
  | 'blindr'
  | 'grill'
  | 'grill4'
  | 'grilldrawer'
  | 'sinkdrawer'
  | 'griddle'
  | 'griddle4'
  | 'burner'
  | 'fridge'
  | 'fridge2'
  | 'fridgep'
  | 'fridgep2'
  | 'propane'
  | 'propanedrawer'
  | 'kamado'
  | 'kamadoinsert'
  | 'pizza'
  | 'cartgrill'
  | 'dishwasher'
  | 'icemaker'
  | 'hood'
  | 'endcap'
  | 'filler'
  | 'flipup';

export type Category = 'base' | 'wall' | 'tall' | 'outdoor' | 'appliance' | 'trim' | 'bar';

/** Appliance categories that fit into a housing cabinet. */
export type ApplianceCat =
  | 'grill'
  | 'griddle'
  | 'sideburner'
  | 'powerburner'
  | 'kamado'
  | 'fridge'
  | 'icemaker'
  | 'hood'
  | 'liner';

/** One sellable appliance in the admin-managed inventory (model + MSRP). */
export interface ApplianceItem {
  /** Stable slug id. */
  id: string;
  category: ApplianceCat;
  brand: string;
  /** Manufacturer model number. */
  model: string;
  /** Short description shown beside the model. */
  name: string;
  /** Manufacturer's list price (what the customer pays on the report). */
  msrp: number;
  /** Grills only: id of the recommended insulated liner ('liner' item). */
  linerId?: string;
  /** Physical/cutout dimensions (inches). For a liner, the insulated-liner
   *  cutout opening (its width drives the 3″ grill-cabinet rule). For a
   *  fridge/ice maker, the appliance's own W×D×H — the height drives the gap
   *  shown under the counter when it's shorter than the cabinet. */
  cutoutW?: number;
  cutoutD?: number;
  cutoutH?: number;
  /** Panel-ready fridge/ice maker: charge for the custom cabinet-matched door
   *  panel(s). Adds a separate line on the report when > 0. */
  panelCharge?: number;
  /** Which 3D model represents this unit in the viewer and renders. Absent =
   *  matched by brand/model name (or the procedural stand-in). Values are keys
   *  from APPLIANCE_3D_MODELS. */
  model3d?: string;
  /** Hidden from the dealer dropdowns when false. Defaults to true. */
  active?: boolean;
}

/** Per-brand discount map. The percent is the manufacturer discount the admin
 *  receives; the dealer automatically gets half of it. */
export type ApplianceBrands = Record<string, { discountPct: number }>;

/** Admin-managed $/sqft rates for end/back panels. `applied` covers applied
 *  end + island back panels; `finished` covers finished ends (costlier). */
export interface PanelRates {
  applied: number;
  finished: number;
  /** Upcharge added to EVERY cabinet box when a woodgrain finish is
   *  selected for the job (fillers and appliances excluded). */
  woodgrainPerCab?: number;
  /** Toe kick, billed per LINEAR foot of kick (not per sq ft). */
  toeKick?: number;
}

/** Per-model 3D placement override, tuned in the admin Appliance Aligner and
 *  applied on top of the automatic seating. Keyed by model key (e.g.
 *  "blaze-lte-32"). All fields optional; absent = no adjustment. */
export interface ModelAlign {
  /** Rotation in degrees. yaw = around vertical, pitch = tip fwd/back, roll = tilt. */
  yaw?: number;
  pitch?: number;
  roll?: number;
  /** Position nudge in inches: left/right, up/down, forward/back. */
  dx?: number;
  dy?: number;
  dz?: number;
  /** Uniform size multiplier on top of the width fit (default 1). */
  scale?: number;
}
export type ModelAligns = Record<string, ModelAlign>;

/** One cabinet handle/pull in the admin-managed hardware inventory. */
export interface HandleItem {
  /** Stable slug id. */
  id: string;
  /** Display name (e.g. "6″ Brushed-Nickel Bar Pull"). */
  name: string;
  /** Optional product photo as a data-URL (base64). */
  photo?: string;
  /** Which 3D model represents this pull in the viewer and renders. Omitted
   *  (or 'bar') = the generic bar family, auto-sized per door/drawer. Other
   *  values are named products from HANDLE_3D_MODELS. */
  model?: string;
  /** Retail price per handle (what the customer pays). */
  retail: number;
  /** Dealer cost per handle. */
  dealer: number;
  /** Hidden from selection when false. Defaults to true. */
  active?: boolean;
}

/** A placed cabinet's appliance choice (persisted in the design JSON). */
export interface ApplianceSelection {
  /** 'inventory' = pick from the catalog; 'own' = customer-supplied (free text). */
  mode: 'inventory' | 'own';
  /** Selected inventory item id (mode 'inventory'). */
  applianceId?: string;
  /** Grill bundle: include the recommended insulated liner. */
  withLiner?: boolean;
  /** Panel-ready unit: add the cabinet-matched panel(s) (bills the row's
   *  panel charge). Absent = true when the row carries a panel charge. */
  withPanel?: boolean;
  /** Free-text appliance description (mode 'own'). */
  ownText?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: Category;
  front: FrontKind;
  lane: Lane;
  /** Default size */
  w: number;
  d: number;
  h: number;
  minW: number;
  maxW: number;
  stepW: number;
  /** The only widths this unit is made in (catalog sizes). Unset = any width
   *  from minW to maxW. */
  widths?: number[];
  /** The only heights this unit is made in. Unset = minH..maxH. */
  heights?: number[];
  /** Manufacturer SKU template for made-to-order catalog units; {W} {H} {D}
   *  are filled from the placed size (see skuFor in brands.ts). */
  sku?: string;
  minD?: number;
  maxD?: number;
  /** Allowed height range (inches). Defaults to 12–96 in the editor when unset. */
  minH?: number;
  maxH?: number;
  /** Whether a countertop runs over this unit */
  counter: boolean;
  /** An under-counter appliance (e.g. a dishwasher) that carries no counter of
   *  its own but tucks under a continuous run, so the counter bridges over it. */
  underCounter?: boolean;
  /** Bar-height cabinet: the standard body plus a raised back "bar" that steps
   *  up BAR_RISE″ and adds BAR_DEPTH″ of depth, each tier getting its own stone
   *  top. `d` is the TOTAL depth (front body + bar). */
  barHeight?: boolean;
  /** Appliance drawn above the counter line (grill head, burner lid...) */
  topGearH?: number;
  /** Default pricing formula for the box. Variables: W, D, H (inches). */
  formula: string;
  /** Mount height off the floor for upper-lane items (bottom edge). */
  mount?: number;
  /** Max pull-out trays this cabinet accepts (0 = none). */
  maxTrays?: number;
  /** Per-inch price for fillers (overrides formula when set). */
  perInch?: number;
  /** Short note shown in the catalog / editor (e.g. sizing guidance). */
  note?: string;
  /** Appliance category this cabinet houses — enables the appliance dropdown. */
  applianceCat?: ApplianceCat;
  /** Product line this item belongs to. Undefined = 'ext' (EXT HDPE custom). */
  line?: ProductLine;
  /** Factory-fixed dimensions — W/D/H are not editable (NewAge modular units). */
  fixed?: boolean;
  /** NewAge retail pricing per finish id (finish → SKU + price). A finish
   *  missing from the map means the unit isn't made in that finish. */
  skuPricing?: Record<string, SkuVariant>;
  /** Not offered in the Add-cabinet picker (e.g. the 4-door grill/griddle,
   *  which the 2-door version auto-converts into when widened past 41″). */
  hideFromAdd?: boolean;
  /** Tab the item is listed under in the Add-cabinet picker when it differs
   *  from `category` (e.g. fridges behave as outdoor cabinets but are picked
   *  from the Appliances tab). */
  displayCategory?: Category;
  /** Hidden cabinet: mounts REVERSED on an island so its doors sit flush with
   *  the finished back plane - storage reclaimed from a dead corner. Exempt
   *  from corner reserves; the finished back panels part around it. */
  hidden?: boolean;
}

/** User override of a cabinet's allowed size range (Settings). */
export interface DimOverride {
  minW?: number;
  maxW?: number;
  minD?: number;
  maxD?: number;
}

export type HingeSide = 'left' | 'right';

/** Door face style: routed groove "shaker" (HDPE) or euro flat slab. */
/** Door construction. 'shaker' is the HDPE routed-groove look (outdoor line);
 *  indoor wood cabinets use real 5-piece styles: inset-panel shaker, skinny
 *  (narrow-rail) shaker, raised panel and beadboard. 'flat' = slab/euro. */
export type DoorStyle =
  | 'shaker' // outdoor HDPE 'Vibe' groove frame
  | 'flat' // Euro slab
  | 'regal' // HDPE full raised panel
  | 'metro' // HDPE slim frame
  | 'miami' // HDPE horizontal slats
  | 'clove' // HDPE frame + narrow vertical planks
  | 'cottage' // HDPE full-height vertical planks
  | 'slat' // HDPE frame + wide vertical planks
  | 'tampa' // HDPE horizontal planks
  | 'shaker-inset'
  | 'shaker-skinny'
  | 'raised'
  | 'beadboard';

export interface Wall {
  id: string;
  name: string;
  length: number;
  height: number;
  /** Plan-view placement: start point of the wall and direction in degrees (0 = east, 90 = south on screen). */
  x: number;
  y: number;
  angle: number;
  /** Wall thickness in plan view (inches). */
  thickness: number;
  /** Invisible wall — an island/peninsula run with no physical wall drawn. */
  ghost: boolean;
  /** Opt this wall out of endpoint snapping, both as a thing that snaps and as
   *  a thing others snap to. For running a wall alongside another without the
   *  two grabbing each other and joining into a corner. */
  noSnap?: boolean;
  /** Render this run as a fence (posts + pickets) instead of a solid wall.
   *  Legacy flag — superseded by `style`; kept in sync for older saves. */
  fence?: boolean;
  /** Wall finish in plan/3D. Defaults to 'standard' (stucco). */
  style?: WallStyle;
  /** Paint color for the standard (stucco) finish — hex like '#aabbcc'.
   *  Absent = the default off-white. Textured styles ignore it. */
  color?: string;
  /** Island only: the counter overhangs the BACK by half the cabinet depth
   *  (24″ cabinets → 12″) for bar-stool seating. */
  seatingOverhang?: boolean;
  /** Island seating overhang depth (inches) off the back. Absent = half the
   *  cabinet depth (24" deep -> 12"). */
  overhangBack?: number;
  /** Extra counter overhang past each EXPOSED run end (inches). Absent/0 =
   *  the standard 1" nose. Over 12" gets automatic 2.5"-wide side corbels. */
  overhangSides?: number;
  /** Applied end panels and island finished backs on this wall run all the
   *  way to the ground (no toe-kick reveal under them). */
  panelsToFloor?: boolean;
  /** Island only: number of counter-support corbels under the seating /
   *  bar overhang, spaced evenly along the overhang span. 0/absent = none. */
  corbels?: number;
}

export interface PlacedItem {
  id: string;
  wallId: string;
  catalogId: string;
  /** Distance from the left end of the wall to the item's left edge. */
  x: number;
  w: number;
  d: number;
  h: number;
  /** Distance the unit is pulled away from the wall. */
  outset: number;
  /** Bottom edge height off the floor (upper-lane items only). */
  mount: number;
  /** Which side the door is hinged on (single-door fronts; door side for blind corners). */
  hinge: HingeSide;
  /** Applied (finished) end panel on the left/right end of a run. */
  endL: boolean;
  endR: boolean;
  /** Finished end — the cabinet side itself built from finished material
   *  (no added width, priced per sqft above the applied-end rate). */
  finL?: boolean;
  finR?: boolean;
  /** Pull-out trays added inside this cabinet (0..maxTrays). */
  trays: number;
  /** Grill/griddle/burner cabinets: drawers in place of the doors under the
   *  appliance (+DRAWER_FRONT_CHARGE per drawer). */
  drawerFront?: boolean;
  /** Drawer rows in that swap: 1 (one tall drawer — for height-limited
   *  cabinets) or 2 (default, stacked). The 4-door fronts carry that many
   *  rows per side. */
  drawerRows?: 1 | 2;
  /** Appliance chosen for this cabinet (appliance-housing cabinets only). */
  appliance?: ApplianceSelection;
  /** Countertop waterfall edge down the left/right side (run ends only). */
  waterfallL?: boolean;
  waterfallR?: boolean;
  /** When true/undefined, applied ends are auto-managed (applied on exposed run
   *  ends, cleared on sides that abut a neighbour). Set false once the user picks
   *  an end treatment by hand, so their choice sticks. */
  endsAuto?: boolean;
  /** Auto-placed dead-corner filler — re-derived on every layout change and
   *  not hand-editable (managed by the app, not the user). */
  auto?: boolean;
  /** Per-cabinet series/door-finish override (NewAge units) — a finish id from
   *  the NewAge palette. Unset = follow the design's default finish. */
  finish?: string;
  /** Per-cabinet pull override (hidden cabinets): 'tab' = built-in top tab
   *  pull (their default), a handle-inventory id, or absent = the job handle. */
  handleId?: string;
  /** Per-cabinet door design override. Absent = the job's door style.
   *  Hidden cabinets default to 'flat' (Euro). */
  doorStyle?: DoorStyle;
  /** Height override (inches) for the TOP drawer row / false front on fronts
   *  that carry one (drawer stacks, door+drawer combos, sink false fronts,
   *  blind-corner top drawers). Absent = the automatic height. */
  topRowH?: number;
}

export type LayoutKind = 'linear' | 'l' | 'u';

export interface FinishOption {
  id: string;
  name: string;
  /** Woodgrain finishes: photo texture under /textures (e.g.
   *  'timberline/aspen.jpg'), applied with the grain running VERTICALLY.
   *  body/panel stay as fallback colors for swatches, plan/elevation
   *  glyphs, and the moment before the texture loads. */
  tex?: string;
  /** Woodgrain finish — carries the admin per-cabinet upcharge. */
  woodgrain?: boolean;
  /** The swatch photo already shows the grain running vertically (King
   *  StarBoard shots) — skip the 90-degree rotation the horizontal-shot
   *  Timberline photos need. */
  texUpright?: boolean;
  /** The texture is a genuinely seamless PBR set: `<tex>` is the base
   *  color and sibling `-normal`, `-rough`, `-ao` maps sit beside it. Tiles
   *  with plain repeat (no mirroring) and carries the real surface relief. */
  texPbr?: boolean;
  /** Cabinet body color */
  body: string;
  /** Door/drawer panel color (slightly lighter/darker) */
  panel: string;
  /** Recessed panel inner color */
  inner: string;
  /** Countertop color */
  counter: string;
  /** Product line this finish belongs to. Undefined = 'ext' (HDPE colors). */
  line?: ProductLine;
  /** Wood-stained finish (indoor) — 3D renders a satin wood material. */
  wood?: boolean;
  /** Metallic surface — the 3D engine renders these with metalness/roughness. */
  metal?: 'stainless' | 'aluminum';
  /** Door-style group label for NewAge finishes (e.g. "Classic Door"). */
  group?: string;
  /** NewAge door construction: flat metal slab, horizontal louvered slats, or
   *  tempered glass in a metal frame. Drives 2D/3D door detailing. */
  doorConstruction?: 'flat' | 'louvered' | 'glass';
  /** Toe-kick/base color override (NewAge bases are black with levelers). */
  kick?: string;
}

/** Plumbing or electrical rough-in / stub-out fixed to a wall. */
export type RoughInKind = 'plumbing' | 'electrical' | 'gas';
export interface RoughIn {
  id: string;
  wallId: string;
  kind: RoughInKind;
  /** Distance from the left end of the wall to the center (inches). */
  x: number;
  /** Height from the floor to the center (inches). */
  y: number;
  /** Overall opening size (inches). */
  w: number;
  h: number;
}

/** A window or door cut into a wall — framed, draggable/resizable in elevation. */
/** Wall finishes: solid stucco, wood/white picket fences, or textured walls
 *  (brick, shiplap, modern wood planks, acoustic wood slats). */
export type WallStyle = 'standard' | 'fence' | 'white-fence' | 'screen' | 'brick' | 'shiplap' | 'modern-wood' | 'slat';

export type PergolaAttach = 'none' | 'back' | 'front' | 'left' | 'right';

export interface Pergola {
  x: number;
  y: number;
  w: number;
  l: number;
  angle: number;
  model: string;
  color: string;
  postH: number;
  attach?: PergolaAttach;
}

/** Patio surface under the kitchen. 'concrete' is the poured pad the design
 *  has always drawn; 'marble-pavers' is a laid tumbled-marble paver field
 *  (Milestone "Ice White" and similar). */
export type FlooringKind = 'concrete' | 'marble-pavers';

export type OpeningKind = 'window' | 'door' | 'slider' | 'cutout';
export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Distance from the left end of the wall to the opening's center (inches). */
  x: number;
  /** Height from the floor to the bottom (sill) of the opening (inches). */
  y: number;
  /** Opening size (inches). */
  w: number;
  h: number;
}

/** Fuel type for the gas appliances in a job. Undefined = not yet chosen. */
export type GasType = 'ng' | 'lp';

/** Which wall end horizontal positions are measured from in the editors. */
export type DimFrom = 'left' | 'right';

/** One end of a measurement. If wallId/t are set the point is anchored to that
 *  wall (parametric position along it) and follows when the wall is moved;
 *  otherwise it's a free point at x/y. */
export interface MeasureEnd {
  x: number;
  y: number;
  wallId?: string;
  t?: number;
}

/** A persistent tape-measure annotation in the plan (top) view. */
export interface Measurement {
  id: string;
  a: MeasureEnd;
  b: MeasureEnd;
  /** Optional manual target length (inches) to line up against. */
  target?: number;
}

export interface Design {
  /** Saved-shape version (see DESIGN_SCHEMA_VERSION). Absent on older saves. */
  schemaVersion?: number;
  name: string;
  client: string;
  layout: LayoutKind;
  /** Indoor or outdoor kitchen — filters the catalog. Default 'outdoor'. */
  kitchenType?: KitchenType;
  /** Cabinet product line for this design. Default 'ext' (EXT HDPE custom). */
  line?: ProductLine;
  finishId: string;
  doorStyle: DoorStyle;
  /** Natural gas / liquid propane for the whole job (undefined = unset). */
  gasType?: GasType;
  /** Countertop slab thickness in inches (default 1.25″ = 3cm). */
  counterThickness: number;
  /** Countertop material/style id (see model/countertops). */
  counterId: string;
  /** Stone backsplash height up the wall in inches (0 = no backsplash). Uses
   *  the same stone as the countertop. */
  backsplashHeight: number;
  /** Legacy: countertops bridging gaps used to be optional. It is now always
   *  on, so this is read only to keep older saves loading. */
  bridgeCounters?: boolean;
  /** Patio surface the kitchen sits on (default poured concrete). */
  flooring?: FlooringKind;
  /** Optional pergola over the kitchen. */
  pergola?: Pergola | null;
  /** Measure horizontal positions from the left or right wall end. */
  dimFrom?: DimFrom;
  /** Selected cabinet handle/pull for the job (id into the handle inventory). */
  handleId?: string;
  walls: Wall[];
  items: PlacedItem[];
  roughIns: RoughIn[];
  openings: Opening[];
  /** Persistent tape-measure annotations in the plan view. */
  measurements?: Measurement[];
  /** Per-corner overrides for the auto-added corner fillers, keyed
   *  `${wallId}:start|end` — a custom width, or removed entirely. */
  cornerOverrides?: Record<string, { w?: number; off?: boolean }>;
  /** Manual countertop shapes per wall id (from the plan's counter editor):
   *  closed polygons in the wall's local frame that REPLACE the auto slab. */
  counterShapes?: Record<string, { polys: Array<Array<{ x: number; z: number }>> }>;
}

export interface PricedLine {
  item: PlacedItem;
  cat: CatalogItem;
  price: number;
  formula: string;
  error?: string;
}

/** Everything that differs between cabinet brands (product lines). */
export interface Brand {
  id: ProductLine;
  /** Full name, e.g. on the report cover. */
  label: string;
  /** Short name for buttons and notes. */
  shortLabel: string;
  /** New-design / start-screen card. */
  startLabel: string;
  startSub: string;
  /** Modular line: factory-fixed units sold by SKU (vs made-to-size by formula). */
  modular: boolean;
  /** Outdoor products only — switching to this line makes the kitchen outdoor. */
  outdoorOnly: boolean;
  /** The line's own finishes ([] for EXT, whose palettes live in catalog.ts). */
  finishes: FinishOption[];
  /** The line's own catalog ([] for EXT). */
  catalog: CatalogItem[];
  /** Category tab labels in the Add dialog; unset = the standard set. */
  categoryLabels?: Record<string, string>;
  /** Finish / countertop / door style a new design starts with; unset = EXT defaults. */
  defaults?: { finishId: string; counterId: string; doorStyle: DoorStyle };
  /** Units are finished on every side: no applied end or island back panels. */
  factoryFinished: boolean;
  /** Pulls are part of the unit: nothing is added to the hardware count. */
  integratedHandles: boolean;
  /** Dead corners between runs are closed with auto filler strips. */
  cornerFillers: boolean;
  /** Door style (shaker, flat…) is a design-wide choice for this line. */
  hasDoorStyles: boolean;
  /** The line's own door styles and their names; unset = the standard set for
   *  the kitchen type. Each maps to the profile it is drawn with. */
  doorStyles?: Array<{ id: DoorStyle; label: string }>;
  /** A company's own custom colours can be used on this line. */
  companyFinishes: boolean;
  /** How the units are drawn (2D and 3D). */
  render: {
    /** Long bar pulls instead of the EXT pull / chosen handle model. */
    barPulls: boolean;
    /** 90° corner unit is an open frame rather than a doored box. */
    openCorner: boolean;
    /** Sink units carry their own built-in top, basin and faucet. */
    integratedSinkTop: boolean;
  };
  /** Standard base-cabinet height (inches): the height a counter runs at. */
  baseHeight: number;
  /** Countertop priced as an area estimate when this countertop id is chosen. */
  counterEstimate?: { counterId: string; ratePerSqft: number };
  /** Note under the report estimate; unset = the EXT panel-pricing note. */
  reportNote?: string;
  /** Appliances offered when no server inventory is available (guest mode). */
  defaultAppliances: ApplianceItem[];
  /** Renamed/retired catalog ids → current ids, applied on load. */
  idMigrate: Record<string, string>;
  /** Older saved values of Design.line that mean this brand. */
  legacyLineIds: string[];
}
