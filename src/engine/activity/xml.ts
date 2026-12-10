// GPX and TCX: read with a small tag scanner rather than DOMParser, so the same code runs in the browser, in a
// worker and in Node tests, and a 20 MB file is read in one pass without building a DOM.
import type { DeviceTotals, ParsedActivity, TrackPoint } from './track';

/** Text inside the first <tag>…</tag> (any namespace prefix) in `s`, or undefined. */
function inner(s: string, tag: string): string | undefined {
  const re = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, 'i');
  const m = re.exec(s);
  return m ? m[1].trim() : undefined;
}

function attr(openTag: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(openTag);
  return m?.[1];
}

const num = (s: string | undefined): number | undefined => {
  if (s == null || s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

const time = (s: string | undefined): number | undefined => {
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : undefined;
};

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Every <tag …>…</tag> (or self-closing <tag …/>) block: [open tag, body]. */
function* blocks(s: string, tag: string): Generator<[string, string]> {
  const re = new RegExp(`<(?:[\\w-]+:)?${tag}\\b([^>]*?)(/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>)`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) yield [m[1], m[3] ?? ''];
}

export function parseGpx(text: string): ParsedActivity {
  const points: TrackPoint[] = [];
  // Track points, else route points (some exporters write a route with times).
  for (const tag of ['trkpt', 'rtept']) {
    for (const [open, body] of blocks(text, tag)) {
      const hr = num(inner(body, 'hr')) ?? num(inner(body, 'heartrate'));
      points.push({
        lat: num(attr(open, 'lat')),
        lon: num(attr(open, 'lon')),
        ele: num(inner(body, 'ele')),
        t: time(inner(body, 'time')),
        ...(hr != null ? { hr } : {}),
      });
    }
    if (points.length) break;
  }
  const trk = inner(text, 'trk') ?? '';
  const type = inner(trk, 'type');
  const name = inner(trk, 'name') ?? inner(text, 'name');
  return { format: 'gpx', points, ...(type ? { sport: decode(type) } : {}), ...(name ? { name: decode(name) } : {}) };
}

export function parseTcx(text: string): ParsedActivity {
  const points: TrackPoint[] = [];
  for (const [, body] of blocks(text, 'Trackpoint')) {
    const pos = inner(body, 'Position');
    const hrBlock = inner(body, 'HeartRateBpm');
    points.push({
      t: time(inner(body, 'Time')),
      ...(pos ? { lat: num(inner(pos, 'LatitudeDegrees')), lon: num(inner(pos, 'LongitudeDegrees')) } : {}),
      ele: num(inner(body, 'AltitudeMeters')),
      dist: num(inner(body, 'DistanceMeters')),
      hr: hrBlock ? num(inner(hrBlock, 'Value')) : undefined,
    });
  }
  // Lap totals: the device's own time and distance.
  let elapsed = 0;
  let distM = 0;
  let laps = 0;
  let startMs: number | undefined;
  for (const [open, body] of blocks(text, 'Lap')) {
    laps++;
    startMs ??= time(attr(open, 'StartTime'));
    elapsed += num(inner(body.replace(/<Track\b[\s\S]*<\/Track>/i, ''), 'TotalTimeSeconds')) ?? 0;
    distM += num(inner(body.replace(/<Track\b[\s\S]*<\/Track>/i, ''), 'DistanceMeters')) ?? 0;
  }
  const totals: DeviceTotals | undefined = laps ? { ...(startMs != null ? { startMs } : {}), ...(elapsed ? { movingSec: elapsed } : {}), ...(distM ? { distanceM: distM } : {}) } : undefined;
  const act = /<(?:[\w-]+:)?Activity\b([^>]*)>/i.exec(text);
  const sport = act ? attr(act[1], 'Sport') : undefined;
  return { format: 'tcx', points, ...(sport ? { sport } : {}), ...(totals ? { totals } : {}) };
}
