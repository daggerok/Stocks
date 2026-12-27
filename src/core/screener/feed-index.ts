/// <reference lib="esnext" />
/**
 * api/stocks/index.json without its empty and constant values (owner 2026-12-26). In the file a row leaves out every null and
 * every field of SHARED_FIELDS that has one value in all rows; `columns` names every field in order, `shared` holds the constant
 * values. 0, false and '' stay in the row. The page and the updater read the file through expandIndex(), so their rows are the
 * full ones, a missing field is null again. A file written before this (no `columns`) is read as it is. No DOM, no fs
 */
type Row = Record<string, unknown>;
type Fields = { row: string[]; metrics: string[] };

/** Fields that may move to `shared`: only those no reader outside this repo takes from a row (accounts, compounders-scores, the TradingView tools) */
export const SHARED_FIELDS: { row: readonly string[]; metrics: readonly string[] } = { row: ['currency'], metrics: ['returnsBasis'] };

const isObject = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []);

/** Every field of the rows: the order of the row with the most fields, then the ones only other rows have */
function fieldsOf(rows: readonly Row[]): string[] {
  let widest: string[] = [];
  for (const row of rows) { const keys = Object.keys(row); if (keys.length > widest.length) widest = keys; }
  const seen = new Set(widest);
  for (const row of rows) for (const key of Object.keys(row)) seen.add(key);
  return Array.from(seen);
}

/** The value of each allowed field that is the same (and not empty) in every row */
function constantsOf(rows: readonly Row[], allowed: readonly string[]): Row {
  const out: Row = {};
  for (const key of allowed) {
    const value = rows.length ? rows[0][key] : null;
    if (value !== null && typeof value !== 'object' && value !== undefined && rows.every((row) => row[key] === value)) out[key] = value;
  }
  return out;
}

function slimRow(row: Row, shared: Row): Row {
  const out: Row = {};
  for (const key of Object.keys(row)) if (row[key] !== null && row[key] !== undefined && !(key in shared)) out[key] = row[key];
  return out;
}

/** The document as the file holds it; a document that is already slim gives the same one */
export function slimIndex(doc: Row): Row {
  const { companies, ...head } = expandIndex(doc);
  if (!Array.isArray(companies) || !companies.every(isObject)) return doc;
  const rows = companies as Row[];
  const metrics = rows.map((row) => row.metrics).filter(isObject);
  const columns: Fields = { row: fieldsOf(rows), metrics: fieldsOf(metrics) };
  // a row without metrics has no constant metric either
  const shared = { row: constantsOf(rows, SHARED_FIELDS.row), metrics: metrics.length === rows.length ? constantsOf(metrics, SHARED_FIELDS.metrics) : {} };
  return {
    ...head, columns, shared,
    companies: rows.map((row) => slimRow(isObject(row.metrics) ? { ...row, metrics: slimRow(row.metrics, shared.metrics) } : row, shared.row)),
  };
}

/**
 * Full rows from slim ones: every field in the order of `fields`, a missing one with its constant or null, a field not in the
 * list last. The values go through an array, so every row is built key by key in the same order and has one shape
 */
function filler(fields: string[], constants: Row): (slim: Row) => Row {
  const at = new Map(fields.map((key, i) => [key, i]));
  const defaults: unknown[] = fields.map((key) => constants[key] ?? null);
  return (slim) => {
    const values = defaults.slice();
    const keys = Object.keys(slim);
    const given = Object.values(slim);
    const others: number[] = [];
    for (let i = 0; i < keys.length; i += 1) {
      const place = at.get(keys[i]);
      if (place === undefined) others.push(i); else values[place] = given[i];
    }
    const out: Row = {};
    for (let i = 0; i < fields.length; i += 1) out[fields[i]] = values[i];
    for (const i of others) out[keys[i]] = given[i];
    return out;
  };
}

/** The document with full rows, for a file of either form; never changes `doc` */
export function expandIndex(doc: Row): Row {
  if (!isObject(doc) || !isObject(doc.columns) || !Array.isArray(doc.companies)) return doc;
  const { columns, shared, companies, ...head } = doc;
  const part = (name: keyof Fields) => filler(names((columns as Row)[name]), isObject(shared) && isObject(shared[name]) ? shared[name] : {});
  const fullRow = part('row');
  const fullMetrics = part('metrics');
  return {
    ...head,
    companies: (companies as unknown[]).map((item) => {
      if (!isObject(item)) return item;
      const row = fullRow(item);
      if (isObject(item.metrics)) row.metrics = fullMetrics(item.metrics);
      return row;
    }),
  };
}
