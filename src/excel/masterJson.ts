import * as XLSX from "xlsx";
import type { MasterJson, ExcelEvent } from "../types/master";

const PLACEHOLDERS = new Set([
  "",
  "-",
  "—",
  "–",
  "n/a",
  "na",
  "none",
  "null",
  "tbd",
  "(none)",
  "(n/a)",
  "_",
  ",",
  ";",
]);
const isPlaceholder = (s?: string) =>
  PLACEHOLDERS.has((s ?? "").trim().toLowerCase());
const norm = (s: any) =>
  String(s ?? "")
    .replace(/\ufeff/g, "")
    .replace(/\xa0/g, " ")
    .replace(/\r/g, " ")
    .replace(/\n/g, " ")
    .trim();
const normCol = (c: string) => {
  let s = norm(c).toLowerCase();
  for (const ch of [":", "?", "%", ",", "’", "'"]) s = s.replaceAll(ch, "");
  s = s.replaceAll("-", " ").replaceAll("/", " ");
  return s.split(/\s+/).filter(Boolean).join("_");
};
function findHeaderRow(rows: any[][], wantedCols: string[]): number {
  const target = new Set(wantedCols.map(normCol));
  let best = 0,
    score = -1;
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const row = (rows[i] ?? []).map((v) => normCol(v ?? ""));
    const sc = row.reduce(
      (a: number, v: string) => a + (target.has(v) ? 1 : 0),
      0
    );
    if (sc > score) {
      best = i;
      score = sc;
    }
  }
  return best;
}
function sheetToObjects(wb: XLSX.WorkBook, sheet: string, wanted: string[]) {
  const ws = wb.Sheets[sheet];
  if (!ws) throw new Error(`Sheet "${sheet}" not found`);
  const rows = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: false,
  }) as any[][];
  const headerRow = findHeaderRow(rows, wanted);
  const header = (rows[headerRow] ?? []).map((c) => normCol(c ?? ""));
  const out: Record<string, string>[] = [];
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const obj: Record<string, string> = {};
    header.forEach((h, i) => (obj[h] = norm(row[i])));
    if (Object.values(obj).some((v) => norm(v) !== "")) out.push(obj);
  }
  return out;
}
// Legacy function - now using normalizeToSchemaId from schemas.ts for consistency
// const excelTypeToCanon = (t: string): string => { ... }

export async function buildMasterJsonFromFile(file: File): Promise<MasterJson> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });

  const eventsWanted = [
    "Updated",
    "Status",
    "TRACK this event",
    "WHEN",
    "SATORI VALUE",
    "SINGULAR EVENT",
    "BLUECONIC",
    "NOTES",
    "Feature",
    "Action",
    "Property",
  ];
  const propsWanted = [
    "Updated",
    "Status",
    "TRACK this property",
    "WHEN below event occurs:",
    "Type",
    "Example",
    "Description",
    "Why",
    "Key Prop",
    "Feature",
    "Attribute",
    "Evt",
    "Ppl",
    "Pers",
    "Add",
    "PII",
  ];
  const identityPropsWanted = [
    "Updated",
    "Status",
    "TRACK this property",
    "WHEN",
    "Type",
    "Example",
    "Description",
    "Why",
    "PII",
    "BLUECONIC",
  ];

  const eRows = sheetToObjects(wb, "Events", eventsWanted);
  const pRows = sheetToObjects(wb, "Properties", propsWanted);

  let iRows: Record<string, string>[] = [];
  try {
    iRows = sheetToObjects(wb, "Identity Props", identityPropsWanted);
  } catch (err) {
    console.warn("Identity Props sheet not found, skipping");
  }

  const eCols = Object.keys(eRows[0] ?? {});
  const pCols = Object.keys(pRows[0] ?? {});
  const coalesce = (cols: string[], ...cands: string[]) => {
    for (const c of cands) {
      const n = normCol(c);
      if (cols.includes(n)) return n;
    }
    return "";
  };

  const e_name = coalesce(eCols, "track_this_event", "event", "event_name");
  const e_when = coalesce(eCols, "when");
  const e_status = coalesce(eCols, "status");
  const e_feat = coalesce(eCols, "feature");
  const e_act = coalesce(eCols, "action");
  const e_notes = coalesce(eCols, "notes");
  const e_satori = coalesce(eCols, "satori_value", "satori value", "satori");

  const p_name = coalesce(pCols, "track_this_property", "property", "name");
  const p_evt = coalesce(
    pCols,
    "when_below_event_occurs",
    "event",
    "for_event",
    "when_event_occurs"
  );
  const p_type = coalesce(pCols, "type");
  const p_status = coalesce(pCols, "status");
  const p_description = coalesce(pCols, "description", "desc");

  const eventsMap = new Map<string, ExcelEvent>();
  for (const r of eRows) {
    const name = norm(r[e_name]);
    if (isPlaceholder(name)) continue;
    eventsMap.set(name, {
      name,
      when: norm(r[e_when]),
      status: norm(r[e_status]),
      feature: norm(r[e_feat]),
      action: norm(r[e_act]),
      notes: norm(r[e_notes]),
      satoriValue: norm(r[e_satori]),
      properties: [],
    });
  }

  for (const r of pRows) {
    const prop = norm(r[p_name]);
    const evt = norm(r[p_evt]);
    let typ = norm(r[p_type]);
    const pst = norm(r[p_status]).toLowerCase();
    if (isPlaceholder(prop) || isPlaceholder(evt)) continue;
    if (pst === "remove") continue;
    if (!typ || isPlaceholder(typ)) typ = "String";

    if (!eventsMap.has(evt)) {
      eventsMap.set(evt, {
        name: evt,
        when: "",
        status: "",
        feature: "",
        action: "",
        notes: "",
        satoriValue: "",
        properties: [],
      });
    }
    eventsMap.get(evt)!.properties.push({
      name: prop,
      type: typ, // normalizeToSchemaId(typ),
      status: pst,
      description: norm(r[p_description]),
    });
  }

  const events = [...eventsMap.values()]
    .map((ev) => ({
      ...ev,
      properties: ev.properties.sort((a: any, b: any) =>
        a.name.localeCompare(b.name)
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Parse identity properties
  const iCols = Object.keys(iRows[0] ?? {});
  const i_name = coalesce(iCols, "track_this_property", "property", "name");
  const i_when = coalesce(iCols, "when");
  const i_type = coalesce(iCols, "type");
  const i_status = coalesce(iCols, "status");
  const i_example = coalesce(iCols, "example");
  const i_description = coalesce(iCols, "description", "desc");

  const identityProperties = iRows
    .map((r) => {
      const name = norm(r[i_name]);
      if (isPlaceholder(name)) return null;
      let typ = norm(r[i_type]);
      if (!typ || isPlaceholder(typ)) typ = "String";

      return {
        name,
        when: norm(r[i_when]),
        type: typ, //normalizeToSchemaId(typ),
        status: norm(r[i_status]).toLowerCase(),
        example: norm(r[i_example]),
        description: norm(r[i_description]),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    events,
    identityProperties,
    meta: { generatedAt: new Date().toISOString(), workbook: file.name },
  };
}
