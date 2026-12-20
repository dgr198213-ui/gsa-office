export type ProjectStatus = "En oferta" | "Aprobado";
export type AlignmentType = "Simple" | "Doble";
export type ObstacleType = "Pilar" | "Puerta";

export type ProjectData = {
  project: {
    client: string;
    reference: string;
    manufacturer: string;
    status: ProjectStatus;
    dxfRequestedByTechnician: boolean;
  };
  load: {
    width: number;
    depth: number;
    height: number;
    maxWeight: number;
  };
  profile: {
    uprightWidth: number;
    frameDepth: number;
    beamHeight: number;
    perforation: number;
  };
  clearances: {
    lateral: number;
    vertical: number;
    doubleGap: number;
    ast: number;
    snap: number;
  };
  pricing: {
    frame: number;
    beam: number;
    basePlate: number;
    anchor: number;
    spacer: number;
    margin: number;
  };
  alignments: Alignment[];
  obstacles: Obstacle[];
};

export type Alignment = {
  id: string;
  type: AlignmentType;
  palletsPerBay: number;
  modules: number;
  levels: number;
  x: number;
  y: number;
  rotation: 0 | 90 | 180 | 270;
};

export type Obstacle = {
  id: string;
  type: ObstacleType;
  label: string;
  x: number;
  y: number;
  width: number;
  depth: number;
};

export type CalculatedAlignment = Alignment & {
  light: number;
  length: number;
  depth: number;
  elevatedLevels: number;
  capacity: number;
};

export type ProjectCalculation = {
  alignments: CalculatedAlignment[];
  freeLight: number;
  totalLength: number;
  doubleDepth: number;
  frameCount: number;
  beamCount: number;
  basePlateCount: number;
  anchorCount: number;
  spacerCount: number;
  capacity: number;
  totalModules: number;
  totalLevels: number;
  levelsMm: number[];
  materialsCost: number;
  marginValue: number;
  offerTotal: number;
};

export const SCENE_WIDTH = 14000;
export const SCENE_HEIGHT = 9000;

export const DEFAULT_PROJECT: ProjectData = {
  project: {
    client: "Logística Norte S.L.",
    reference: "GSA-2601-014",
    manufacturer: "Genérico / Multimarca",
    status: "En oferta",
    dxfRequestedByTechnician: false,
  },
  load: { width: 1200, depth: 800, height: 1200, maxWeight: 1000 },
  profile: { uprightWidth: 90, frameDepth: 1100, beamHeight: 100, perforation: 50 },
  clearances: { lateral: 75, vertical: 100, doubleGap: 250, ast: 3000, snap: 100 },
  pricing: { frame: 135, beam: 62, basePlate: 8, anchor: 3.5, spacer: 12, margin: 18 },
  alignments: [
    { id: "a-1", type: "Doble", palletsPerBay: 2, modules: 6, levels: 4, x: 1800, y: 1500, rotation: 0 },
    { id: "a-2", type: "Simple", palletsPerBay: 2, modules: 4, levels: 3, x: 1800, y: 4300, rotation: 0 },
  ],
  obstacles: [
    { id: "o-1", type: "Pilar", label: "Pilar P1", x: 9000, y: 2150, width: 450, depth: 450 },
    { id: "o-2", type: "Puerta", label: "Puerta D1", x: 10500, y: 6200, width: 1800, depth: 250 },
  ],
};

export function cloneProject(project: ProjectData): ProjectData {
  return JSON.parse(JSON.stringify(project)) as ProjectData;
}

export function roundUp(value: number, step: number): number {
  if (!step || step <= 0) return value;
  return Math.ceil(value / step) * step;
}

export function snap(value: number, step: number): number {
  if (!step || step <= 0) return value;
  return Math.round(value / step) * step;
}

export function calculateProject(project: ProjectData): ProjectCalculation {
  const { load, profile, clearances, pricing } = project;
  const freeLight = load.width * 2 + clearances.lateral * 3;
  const levelsMm = [0];
  const totalLevels = project.alignments.reduce((max, alignment) => Math.max(max, alignment.levels), 0);
  for (let index = 1; index < totalLevels; index += 1) {
    const previous = levelsMm[index - 1] ?? 0;
    levelsMm.push(roundUp(previous + load.height + clearances.vertical + profile.beamHeight, profile.perforation));
  }

  const alignments = project.alignments.map((alignment) => {
    const light = alignment.palletsPerBay * load.width + (alignment.palletsPerBay + 1) * clearances.lateral;
    const length = alignment.modules * light + (alignment.modules + 1) * profile.uprightWidth;
    const depth = alignment.type === "Doble" ? 2 * profile.frameDepth + clearances.doubleGap : profile.frameDepth;
    const elevatedLevels = Math.max(alignment.levels - 1, 0);
    const capacity = alignment.modules * alignment.palletsPerBay * alignment.levels * (alignment.type === "Doble" ? 2 : 1);
    return { ...alignment, light, length, depth, elevatedLevels, capacity };
  });

  const totalModules = alignments.reduce((sum, item) => sum + item.modules, 0);
  const totalLength = alignments.reduce((sum, item) => sum + item.length, 0);
  const doubleDepth = 2 * profile.frameDepth + clearances.doubleGap;
  const frameCount = alignments.reduce((sum, item) => sum + (item.modules + 1) * (item.type === "Doble" ? 2 : 1), 0);
  const beamCount = alignments.reduce((sum, item) => sum + item.modules * item.elevatedLevels * 2 * (item.type === "Doble" ? 2 : 1), 0);
  const basePlateCount = frameCount;
  const anchorCount = frameCount * 2;
  const spacerCount = alignments.reduce((sum, item) => sum + (item.type === "Doble" ? item.modules + 1 : 0), 0);
  const capacity = alignments.reduce((sum, item) => sum + item.capacity, 0);
  const materialsCost = frameCount * pricing.frame + beamCount * pricing.beam + basePlateCount * pricing.basePlate + anchorCount * pricing.anchor + spacerCount * pricing.spacer;
  const marginValue = materialsCost * (pricing.margin / 100);
  const offerTotal = materialsCost + marginValue;

  return {
    alignments,
    freeLight,
    totalLength,
    doubleDepth,
    frameCount,
    beamCount,
    basePlateCount,
    anchorCount,
    spacerCount,
    capacity,
    totalModules,
    totalLevels,
    levelsMm,
    materialsCost,
    marginValue,
    offerTotal,
  };
}

export function canExportDxf(project: ProjectData): boolean {
  return project.project.status === "Aprobado" || project.project.dxfRequestedByTechnician;
}

export function makeDxf(project: ProjectData): string {
  const calculation = calculateProject(project);
  const lines: string[] = ["0", "SECTION", "2", "ENTITIES"];
  const addLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    lines.push("0", "LINE", "8", layer, "10", x1.toFixed(2), "20", y1.toFixed(2), "30", "0", "11", x2.toFixed(2), "21", y2.toFixed(2), "31", "0");
  };
  const addRect = (layer: string, x: number, y: number, width: number, depth: number) => {
    addLine(layer, x, y, x + width, y);
    addLine(layer, x + width, y, x + width, y + depth);
    addLine(layer, x + width, y + depth, x, y + depth);
    addLine(layer, x, y + depth, x, y);
  };
  calculation.alignments.forEach((alignment) => {
    const rotated = alignment.rotation % 180 !== 0;
    const width = rotated ? alignment.depth : alignment.length;
    const depth = rotated ? alignment.length : alignment.depth;
    addRect("BASTIDORES", alignment.x, alignment.y, width, depth);
    for (let module = 1; module <= alignment.modules; module += 1) {
      const offset = (width / (alignment.modules + 1)) * module;
      if (rotated) addLine("LARGUEROS", alignment.x + 0.5 * alignment.depth, alignment.y + offset, alignment.x + width - 0.5 * alignment.depth, alignment.y + offset);
      else addLine("LARGUEROS", alignment.x + offset, alignment.y + 0.5 * alignment.depth, alignment.x + offset, alignment.y + depth - 0.5 * alignment.depth);
    }
    addRect("PALETS", alignment.x + 80, alignment.y + 80, Math.max(width - 160, 100), Math.max(depth - 160, 100));
  });
  project.obstacles.forEach((obstacle) => addRect("OBSTACULOS", obstacle.x, obstacle.y, obstacle.width, obstacle.depth));
  addLine("COTAS", 500, 500, 500 + calculation.totalLength, 500);
  lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n");
}

export function makeOfferHtml(project: ProjectData): string {
  const calculation = calculateProject(project);
  const money = (value: number) => `${value.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  const rows = [
    ["Bastidores", calculation.frameCount, money(project.pricing.frame), money(calculation.frameCount * project.pricing.frame)],
    ["Largueros", calculation.beamCount, money(project.pricing.beam), money(calculation.beamCount * project.pricing.beam)],
    ["Placas base", calculation.basePlateCount, money(project.pricing.basePlate), money(calculation.basePlateCount * project.pricing.basePlate)],
    ["Anclajes", calculation.anchorCount, money(project.pricing.anchor), money(calculation.anchorCount * project.pricing.anchor)],
    ["Distanciadores", calculation.spacerCount, money(project.pricing.spacer), money(calculation.spacerCount * project.pricing.spacer)],
  ];
  const rowsHtml = rows.map((row) => `<tr><td>${row[0]}</td><td>${row[1]}</td><td>${row[2]}</td><td>${row[3]}</td></tr>`).join("");
  const plan = calculation.alignments.map((alignment) => `<div class="rack" style="left:${alignment.x / 35}px;top:${alignment.y / 35}px;width:${Math.max(alignment.length / 35, 24)}px;height:${Math.max(alignment.depth / 35, 18)}px;transform:rotate(${alignment.rotation}deg)">${alignment.type}</div>`).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Oferta ${project.project.reference}</title><style>body{font-family:Arial,sans-serif;color:#172033;margin:32px}h1{margin-bottom:4px}h2{border-bottom:2px solid #22d3ee;padding-bottom:6px;margin-top:28px}.muted{color:#64748b}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#f1f5f9;padding:16px}.meta b{display:block;font-size:11px;text-transform:uppercase;color:#64748b}.stats{display:flex;gap:12px}.stat{border:1px solid #cbd5e1;padding:12px;min-width:130px}.stat b{font-size:22px}.plan{position:relative;width:100%;height:280px;background:repeating-linear-gradient(0deg,#f8fafc 0 34px,#e2e8f0 35px),repeating-linear-gradient(90deg,transparent 0 34px,#e2e8f0 35px);overflow:hidden}.rack{position:absolute;background:#cffafe;border:2px solid #0891b2;font-size:9px;display:flex;align-items:center;justify-content:center}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e2e8f0;padding:8px;text-align:left}td:last-child,th:last-child{text-align:right}.total{text-align:right;font-size:20px;font-weight:bold}.warning{background:#fff7ed;border-left:4px solid #f59e0b;padding:12px}@media print{button{display:none}}</style></head><body><h1>Oferta de paletización</h1><p class="muted">GSA Office · ${new Date().toLocaleDateString("es-ES")}</p><div class="meta"><div><b>Cliente</b>${project.project.client}</div><div><b>Referencia GSA</b>${project.project.reference}</div><div><b>Fabricante de referencia</b>${project.project.manufacturer}</div><div><b>Estado</b>${project.project.status}</div></div><h2>Resumen de capacidad</h2><div class="stats"><div class="stat"><span>Palets</span><br><b>${calculation.capacity}</b></div><div class="stat"><span>Longitud total</span><br><b>${calculation.totalLength.toLocaleString("es-ES")} mm</b></div><div class="stat"><span>Bastidores</span><br><b>${calculation.frameCount}</b></div><div class="stat"><span>Largueros</span><br><b>${calculation.beamCount}</b></div></div><h2>Plano orientativo a escala</h2><div class="plan">${plan}</div><p class="muted">Representación orientativa. Pasillo AST: ${project.clearances.ast.toLocaleString("es-ES")} mm · Fondo doble: ${calculation.doubleDepth.toLocaleString("es-ES")} mm.</p><h2>Presupuesto</h2><table><thead><tr><th>Elemento</th><th>Ud.</th><th>Precio unitario</th><th>Importe</th></tr></thead><tbody>${rowsHtml}</tbody></table><p class="total">Coste de materiales: ${money(calculation.materialsCost)}<br>Margen (${project.pricing.margin}%): ${money(calculation.marginValue)}<br>Total oferta: ${money(calculation.offerTotal)}</p><p class="warning"><b>Aviso técnico:</b> esta oferta incluye un plano orientativo y no sustituye la validación estructural definitiva conforme a UNE-EN 15512, que corresponde al fabricante seleccionado.</p></body></html>`;
}
