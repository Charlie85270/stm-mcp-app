import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import os from 'node:os';
import path from 'node:path';
import unzipper from 'unzipper';

const GTFS_URL = 'https://www.stm.info/sites/default/files/gtfs/gtfs_stm.zip';
const CACHE_DIR = path.join(os.tmpdir(), 'stm-gtfs');
const ZIP_PATH = path.join(CACHE_DIR, 'gtfs_stm.zip');
const PARSED_PATH = path.join(CACHE_DIR, 'parsed.json');
const MAX_ZIP_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface GtfsStop {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

interface ParsedCache {
  v: 3;
  zipMtime: number;
  shapes: Record<string, [number, number][][]>;
  stops: Record<string, GtfsStop[]>;
  colors: Record<string, string>;
  allStops: Record<string, GtfsStop>;
}

// ── CSV parser ───────────────────────────────────────────────────────────────
// Handles quoted fields with embedded commas (common in stop names).

function parseGtfsRow(line: string): string[] {
  const result: string[] = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      let field = '';
      i++;
      while (i < line.length) {
        if (line[i] === '"') {
          if (line[i + 1] === '"') { field += '"'; i += 2; }
          else { i++; break; }
        } else {
          field += line[i++];
        }
      }
      result.push(field);
      if (line[i] === ',') i++;
    } else {
      const end = line.indexOf(',', i);
      if (end === -1) { result.push(line.slice(i)); break; }
      result.push(line.slice(i, end));
      i = end + 1;
    }
  }
  // Trailing comma produces an empty final field
  if (line.endsWith(',')) result.push('');
  return result;
}

// ── Client ───────────────────────────────────────────────────────────────────

export class GtfsStaticClient {
  private loadPromise: Promise<void> | null = null;
  private shapesByRoute = new Map<string, [number, number][][]>();
  private stopsByRoute = new Map<string, GtfsStop[]>();
  private colorByRoute = new Map<string, string>();
  private allStopsById = new Map<string, GtfsStop>();
  private loaded = false;

  /** Start background load. Safe to call multiple times. */
  init(): void {
    if (!this.loadPromise) {
      this.loadPromise = this.doLoad().catch((err) => {
        console.error('[GtfsStatic] Load error:', err instanceof Error ? err.message : err);
        this.loadPromise = null;
      });
    }
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.init();
    await this.loadPromise;
  }

  async getRouteShapes(shortName: string): Promise<[number, number][][]> {
    await this.ensureLoaded();
    return this.shapesByRoute.get(shortName) ?? [];
  }

  async getRouteStops(shortName: string): Promise<GtfsStop[]> {
    await this.ensureLoaded();
    return this.stopsByRoute.get(shortName) ?? [];
  }

  async getRouteColor(shortName: string): Promise<string | undefined> {
    await this.ensureLoaded();
    return this.colorByRoute.get(shortName);
  }

  /** Look up any stop by its GTFS stop_id. Returns undefined if unknown. */
  getStopSync(id: string): GtfsStop | undefined {
    return this.allStopsById.get(id);
  }

  async getAllRoutes(): Promise<{ shortName: string; color: string }[]> {
    await this.ensureLoaded();
    return Array.from(this.colorByRoute.entries()).map(([shortName, color]) => ({
      shortName,
      color: `#${color.padStart(6, '0')}`,
    }));
  }

  // ── Private methods ────────────────────────────────────────────────────────

  private async doLoad(): Promise<void> {
    const t0 = Date.now();
    console.log('[GtfsStatic] Loading GTFS static data…');
    await mkdir(CACHE_DIR, { recursive: true });
    await this.ensureZip();

    const zipMtime = statSync(ZIP_PATH).mtimeMs;
    if (await this.tryLoadCache(zipMtime)) {
      console.log(`[GtfsStatic] Loaded from parsed cache in ${Date.now() - t0}ms`);
      this.loaded = true;
      return;
    }

    await this.parseZip();
    await this.saveCache(zipMtime);
    this.loaded = true;
    console.log(
      `[GtfsStatic] Parsed ZIP in ${((Date.now() - t0) / 1000).toFixed(1)}s — ` +
        `${this.shapesByRoute.size} routes with shapes`,
    );
  }

  private async ensureZip(): Promise<void> {
    const stale =
      !existsSync(ZIP_PATH) ||
      Date.now() - statSync(ZIP_PATH).mtimeMs > MAX_ZIP_AGE_MS;
    if (!stale) {
      console.log('[GtfsStatic] Using cached ZIP file');
      return;
    }
    console.log('[GtfsStatic] Downloading GTFS ZIP (~84 MB)…');
    const res = await fetch(GTFS_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status} downloading GTFS ZIP`);
    const buf = await res.arrayBuffer();
    await writeFile(ZIP_PATH, Buffer.from(buf));
    console.log(`[GtfsStatic] Downloaded ${(buf.byteLength / 1024 / 1024).toFixed(0)} MB`);
  }

  private async tryLoadCache(zipMtime: number): Promise<boolean> {
    try {
      if (!existsSync(PARSED_PATH)) return false;
      const raw = await readFile(PARSED_PATH, 'utf-8');
      const cache = JSON.parse(raw) as ParsedCache;
      if (cache.v !== 3 || cache.zipMtime !== zipMtime) return false;
      for (const [k, v] of Object.entries(cache.shapes)) this.shapesByRoute.set(k, v);
      for (const [k, v] of Object.entries(cache.stops)) this.stopsByRoute.set(k, v);
      for (const [k, v] of Object.entries(cache.colors)) this.colorByRoute.set(k, v);
      for (const [k, v] of Object.entries(cache.allStops ?? {})) this.allStopsById.set(k, v);
      return true;
    } catch {
      return false;
    }
  }

  private async saveCache(zipMtime: number): Promise<void> {
    try {
      const cache: ParsedCache = {
        v: 3,
        zipMtime,
        shapes: Object.fromEntries(this.shapesByRoute),
        stops: Object.fromEntries(this.stopsByRoute),
        colors: Object.fromEntries(this.colorByRoute),
        allStops: Object.fromEntries(this.allStopsById),
      };
      await writeFile(PARSED_PATH, JSON.stringify(cache));
      console.log('[GtfsStatic] Parsed cache written');
    } catch (err) {
      console.warn('[GtfsStatic] Could not write parsed cache:', err);
    }
  }

  /** Stream a single CSV file from the ZIP, yielding parsed row objects. */
  private async *streamCsv(
    dir: unzipper.CentralDirectory,
    filename: string,
  ): AsyncGenerator<Record<string, string>> {
    const entry = dir.files.find((f) => f.path === filename);
    if (!entry) throw new Error(`${filename} not found in GTFS ZIP`);
    const rl = createInterface({ input: entry.stream(), crlfDelay: Infinity });
    let headers: string[] | null = null;
    for await (const line of rl) {
      const trimmed = line.trimEnd();
      if (!trimmed) continue;
      const cols = parseGtfsRow(trimmed);
      if (!headers) {
        headers = cols.map((h) => h.replace(/^\uFEFF/, '').trim()); // strip BOM
        continue;
      }
      const row: Record<string, string> = {};
      headers.forEach((h, i) => { row[h] = (cols[i] ?? '').trim(); });
      yield row;
    }
  }

  private async parseZip(): Promise<void> {
    const dir = await unzipper.Open.file(ZIP_PATH);

    // ── 1. routes.txt ────────────────────────────────────────────────
    const routeIdToShortName = new Map<string, string>();
    for await (const row of this.streamCsv(dir, 'routes.txt')) {
      const shortName = row['route_short_name'] ?? '';
      routeIdToShortName.set(row['route_id'] ?? '', shortName);
      const color = (row['route_color'] ?? '').trim();
      if (shortName) this.colorByRoute.set(shortName, color || '0056A6');
    }

    // ── 2. trips.txt ─────────────────────────────────────────────────
    const tripToRoute = new Map<string, string>();
    const routeToShapeIds = new Map<string, Set<string>>();
    for await (const row of this.streamCsv(dir, 'trips.txt')) {
      const shortName = routeIdToShortName.get(row['route_id'] ?? '') ?? '';
      if (!shortName) continue;
      tripToRoute.set(row['trip_id'] ?? '', shortName);
      const shapeId = row['shape_id'] ?? '';
      if (shapeId) {
        if (!routeToShapeIds.has(shortName)) routeToShapeIds.set(shortName, new Set());
        routeToShapeIds.get(shortName)!.add(shapeId);
      }
    }
    routeIdToShortName.clear();

    // ── 3. shapes.txt ────────────────────────────────────────────────
    const rawShapes = new Map<string, { seq: number; lat: number; lon: number }[]>();
    for await (const row of this.streamCsv(dir, 'shapes.txt')) {
      const id = row['shape_id'] ?? '';
      if (!rawShapes.has(id)) rawShapes.set(id, []);
      rawShapes.get(id)!.push({
        seq: parseInt(row['shape_pt_sequence'] ?? '0', 10),
        lat: parseFloat(row['shape_pt_lat'] ?? '0'),
        lon: parseFloat(row['shape_pt_lon'] ?? '0'),
      });
    }

    // Group shapes by route, deduplicate by start+end fingerprint
    for (const [shortName, shapeIds] of routeToShapeIds) {
      const polylines: [number, number][][] = [];
      const seen = new Set<string>();
      for (const shapeId of shapeIds) {
        const pts = rawShapes.get(shapeId);
        if (!pts || pts.length < 2) continue;
        pts.sort((a, b) => a.seq - b.seq);
        const first = pts[0]!;
        const last = pts[pts.length - 1]!;
        const fp =
          `${first.lat.toFixed(3)},${first.lon.toFixed(3)}` +
          `-${last.lat.toFixed(3)},${last.lon.toFixed(3)}`;
        if (seen.has(fp)) continue;
        seen.add(fp);
        polylines.push(pts.map((p) => [p.lat, p.lon]));
      }
      if (polylines.length) this.shapesByRoute.set(shortName, polylines);
    }
    rawShapes.clear();
    routeToShapeIds.clear();

    // ── 4. stops.txt ─────────────────────────────────────────────────
    this.allStopsById.clear();
    for await (const row of this.streamCsv(dir, 'stops.txt')) {
      const id = row['stop_id'] ?? '';
      if (!id) continue;
      this.allStopsById.set(id, {
        id,
        name: row['stop_name'] ?? '',
        lat: parseFloat(row['stop_lat'] ?? '0'),
        lon: parseFloat(row['stop_lon'] ?? '0'),
      });
    }

    // ── 5. stop_times.txt ────────────────────────────────────────────
    // Pick the first trip encountered per route as representative, then collect
    // that trip's stops in stop_sequence order. This gives an ordered list from
    // the first stop of the route to the last, suitable for progress tracking.
    console.log('[GtfsStatic] Streaming stop_times.txt…');
    const routeRepTrip = new Map<string, string>();
    const routeStopEntries = new Map<string, { seq: number; stopId: string }[]>();

    for await (const row of this.streamCsv(dir, 'stop_times.txt')) {
      const tripId = row['trip_id'] ?? '';
      const shortName = tripToRoute.get(tripId);
      if (!shortName) continue;

      if (!routeRepTrip.has(shortName)) {
        routeRepTrip.set(shortName, tripId);
        routeStopEntries.set(shortName, []);
      }

      if (routeRepTrip.get(shortName) === tripId) {
        const seq = parseInt(row['stop_sequence'] ?? '0', 10);
        routeStopEntries.get(shortName)!.push({ seq, stopId: row['stop_id'] ?? '' });
      }
    }
    tripToRoute.clear();

    // Sort each route's stops by stop_sequence and resolve to GtfsStop objects
    for (const [shortName, entries] of routeStopEntries) {
      entries.sort((a, b) => a.seq - b.seq);
      const stops: GtfsStop[] = [];
      for (const { stopId } of entries) {
        const s = this.allStopsById.get(stopId);
        if (s) stops.push(s);
      }
      this.stopsByRoute.set(shortName, stops);
    }
  }
}
