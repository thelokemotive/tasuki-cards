// "Defensible, not a black box" (go-live plan 4): a plain-English account of every rating, generated from
// the same derived data the card shows. Pure: it reads the athlete's derived ratings and their
// performances and never recalculates a rating differently — the numbers it quotes are recomputed with the
// same engine functions, and the result it names is the stat's own basis.
import type { Performance, Sex } from '../types';
import type { Config } from './config';
import type { AthleteDerived } from './derive';
import type { PerfScore, RatingKey, StatKey, StatValue } from './types';
import { ARM_DOMAINS, armSummary, armTestDetail, plateName, throneLabel, type WeakerSide } from './arm';
import { formatLongDate, formatShortDate } from './dates';
import { displayName } from './display';
import { formatPace, formatTime } from './format';
import { resolveContext, type Lookup, type PerfContext } from './perf';
import { armEffectiveLevel, bleepPercentile, bleepRow, fixedAgeAdjustment, freshFor, perfFeeds, scoreFor, UNSCORED } from './scoring';
import { navReferenceFor } from './stats';
import { BLEEP_PERCENTILES } from './config';
import { BENCHMARK_NOTE_PREFIX } from './benchmark';

export type Audience = 'coach' | 'student';

export interface ExplainOptions {
  /** 'student': display name only, ages in whole years, nothing coach-only (no DOB is ever used). */
  audience?: Audience;
}

/** How one result was treated for this stat. */
export type ConsideredStatus = 'used' | 'shield' | 'lower' | 'older' | 'expired' | 'unverified' | 'not_scored' | 'not_top3' | 'outside_window' | 'future';

export interface ConsideredResult {
  perfId: string;
  date: string;
  /** 'Hachimantai 3K · 16:40' */
  label: string;
  score?: number;
  fresh?: number;
  status: ConsideredStatus;
  /** Plain-English reason: 'used', 'lower (72 against 84)', 'older: 86 before freshness, 80 after', … */
  reason: string;
}

export interface StatExplanation {
  key: RatingKey;
  /** 'SPD 84' or 'SPD: locked' */
  headline: string;
  /** The working, in order: where the number comes from, the calculation, freshness, Growth Shield. */
  paragraphs: string[];
  /** Every result that was meant for this stat, best first. */
  considered: ConsideredResult[];
}

const STAT_LONG: Record<RatingKey, string> = { RACE: 'RACE', SPD: 'SPD (speed)', END: 'END (endurance)', CLB: 'CLB (climbing)', DSC: 'DSC (descending)', NAV: 'NAV (navigation)', ARM: 'ARM (armour)' };
const KIND_WORD: Record<string, string> = { race: 'race', relay_leg: 'relay leg', parkrun: 'parkrun', long_run: 'long run', treadmill: 'treadmill run', circuit: 'Circuit run', climb: 'climb', descent: 'descent', nav: 'nav course', bleep: 'bleep test', arm: 'ARM test' };

const km = (x: number) => `${Number(x.toFixed(2))} km`;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const num1 = (x: number) => String(Number(x.toFixed(1)));

interface Who {
  name: string;
  ageText: (age: number) => string;
  person: (age: number) => string;
  /** 'a 13.6-year-old girl', 'an 11-year-old boy', 'an 18-year-old man' */
  aPerson: (age: number) => string;
}

function who(d: AthleteDerived, audience: Audience): Who {
  const a = d.athlete;
  const name = audience === 'student' ? displayName(a) : (a.preferredName || a.givenName || 'The athlete').trim();
  const ageText = (age: number) => (audience === 'student' ? String(Math.floor(age + 1e-9)) : num1(age));
  const person = (age: number) => `${ageText(age)}-year-old ${noun(a.sex, age)}`;
  const aPerson = (age: number) => `${/^(8|11|18)(\D|$)|^8\d/.test(ageText(age)) ? 'an' : 'a'} ${person(age)}`;
  return { name, ageText, person, aPerson };
}

function noun(sex: Sex, age: number): string {
  if (age < 18) return sex === 'F' ? 'girl' : 'boy';
  return sex === 'F' ? 'woman' : 'man';
}

function placeOf(ctx: PerfContext): string {
  const k = ctx.perf.kind;
  if (k === 'race' || k === 'relay_leg' || k === 'parkrun' || k === 'long_run' || k === 'treadmill') return ctx.event?.name ?? ctx.course?.name ?? KIND_WORD[k];
  if (k === 'bleep') return 'the bleep test';
  if (k === 'arm') return 'the ARM test';
  return ctx.course?.name ?? ctx.event?.name ?? KIND_WORD[k] ?? k;
}

function resultText(p: Performance): string {
  if (p.kind === 'bleep') return p.bleepLaps != null ? `${p.bleepLaps} laps` : '';
  if (p.kind === 'arm') return armSummary(p.arm).replace(/ · /g, ', ');
  return p.timeSec != null ? formatTime(p.timeSec) : '';
}

function labelOf(ctx: PerfContext): string {
  const r = resultText(ctx.perf);
  return `${placeOf(ctx)}${r ? ` · ${r}` : ''}`;
}

/** "3 km + 40 m climb = 3.4 km effort" (with the terrain factor when it is not 1). */
function effortText(ctx: PerfContext, dEff: number): string {
  if (ctx.distanceKm == null) return `${km(dEff)} effort`;
  const climb = ctx.climbM ? ` + ${Math.round(ctx.climbM)} m climb` : ' with no climb';
  const terrain = ctx.terrainFactor !== 1 ? `, × terrain factor ${ctx.terrainFactor.toFixed(2)}` : '';
  return `${km(ctx.distanceKm)}${climb}${terrain} = ${km(dEff)} effort`;
}

function freshnessText(ps: PerfScore, config: Config, key: RatingKey = 'RACE'): string {
  const f = config.freshness;
  const months = `${ps.monthsOld} month${ps.monthsOld === 1 ? '' : 's'} old`;
  const score = scoreFor(ps, key);
  const fresh = freshFor(ps, key);
  if (score == null || fresh == null) return '';
  if (ps.penalty === 0) return `The result is ${months}, so there is no freshness penalty (results count in full for ${f.decayGraceMonths} months).`;
  return `The result is ${months}: ${ps.penalty} point${ps.penalty === 1 ? '' : 's'} off for freshness (${f.decayPointsPerMonth} a month after the first ${f.decayGraceMonths} months), so ${score} becomes ${fresh}.`;
}

/** END's and CLB's own working for a long effort or a hill run (PerfScore.byStat), after the Run Score sentence. */
function creditText(ps: PerfScore, key: RatingKey, w: Who, config: Config): string {
  if (key !== 'END' && key !== 'CLB') return '';
  const own = ps.byStat?.[key];
  if (!own) return '';
  const k = own.working;
  const { max, anchorAG } = config.runScore;
  const x = (v: number) => `× ${v.toFixed(2)}`;
  const parts: string[] = [];
  if (k.split) {
    const sp = k.split;
    parts.push(
      `${key} is scored on the GPX climbs alone: ${km(sp.horizKm)} and ${Math.round(sp.gainM)} m up in ${formatTime(sp.sec)}, a ${km(sp.effortKm)} effort (${config.clb.split.kmPer100m} km for each 100 m of climb). The world-standard time for ${w.aPerson(ps.age)} at ${km(sp.effortKm)} is ${formatTime(sp.standardSec)}: a climbing age grade of ${pct(k.ageGrade)}.`,
    );
  }
  const credits: string[] = [];
  if (k.durability !== 1) {
    const typical = k.durabilityTypical ?? 1;
    const bonus = k.durabilityBonus ?? 1;
    const d = config.end.durability;
    const capped = Math.abs(typical * bonus - k.durability) > 1e-9;
    credits.push(
      `durability ${x(k.durability)}: a typical club runner slows at Riegel ${d.typicalExponent}, more than the world standard, which is built from the best runners (${x(typical)} over ${km(ps.dEff ?? 0)}), and the distance bonus grows the further you go (${x(bonus)})${capped ? `, capped at ${d.maxCredit}` : ''}`,
    );
  }
  if (k.vertical !== 1) credits.push(`vertical ${x(k.vertical)} for ${Math.round(k.climbM ?? 0)} m of climb (the bigger the climb, the bigger the credit)`);
  if (credits.length) parts.push(`${key} credits: ${credits.join('; ')}.`);
  const raw = (max * k.creditedAgeGrade) / anchorAG;
  parts.push(`${key} = ${max} × ${pct(k.ageGrade)}${k.durability !== 1 ? ` ${x(k.durability)}` : ''}${k.vertical !== 1 ? ` ${x(k.vertical)}` : ''} ÷ ${pct(anchorAG).replace('.0%', '%')} = ${num1(raw)} → ${own.score}${raw > max ? ` (capped at ${max})` : ''}.`);
  return parts.join(' ');
}

/** The calculation for one scored performance, in one or two sentences. */
function scoreWorking(ctx: PerfContext, ps: PerfScore, d: AthleteDerived, w: Who, config: Config, lookup: Lookup, key: RatingKey = 'RACE'): string {
  const p = ctx.perf;
  const { max, anchorAG } = config.runScore;
  if (ps.score == null) return '';
  if (p.kind === 'bleep' && p.bleepLaps != null) {
    const row = bleepRow(d.athlete.sex, ps.age, config);
    const l95 = row[row.length - 1];
    const e = config.end;
    const who = w.aPerson(ps.age);
    if (p.bleepLaps > l95) {
      return `${p.bleepLaps} laps is above the 95th percentile for ${who} (${l95} laps), so the rating rises from ${e.bleepCapAtP95} at ${l95} laps to ${e.bleepTopScore} at ${Math.round(l95 * e.bleepTopMultiplier)} laps: ${ps.score}.`;
    }
    const pc = bleepPercentile(p.bleepLaps, d.athlete.sex, ps.age, config);
    const i = row.findIndex((l) => p.bleepLaps! < l);
    const between = i > 0 ? ` (between P${BLEEP_PERCENTILES[i - 1]} = ${row[i - 1]} and P${BLEEP_PERCENTILES[i]} = ${row[i]} laps)` : i === 0 ? ` (below P${BLEEP_PERCENTILES[0]} = ${row[0]} laps)` : '';
    return `For ${who}, ${p.bleepLaps} laps is the ${num1(pc)}th percentile${between}. Rating = ${e.bleepBase} + ${e.bleepSlope} × ${num1(pc)} = ${num1(e.bleepBase + e.bleepSlope * pc)} → ${ps.score}.`;
  }
  if (p.kind === 'nav') {
    const route = ps.dEff ?? p.routeKmEff ?? ctx.dEff;
    const ref = navReferenceFor(p, d.perfs, lookup, config, d.athlete, d.ratings.asOf, route);
    if (!ref || route == null || p.timeSec == null) return '';
    const refPerf = d.perfs.find((x) => x.id === ref.perfId);
    const refCtx = refPerf ? resolveContext(refPerf, lookup) : undefined;
    const from = refCtx ? `${placeOf(refCtx)}, ${formatShortDate(refCtx.perf.date)}` : 'an earlier run';
    const refText =
      ref.source === 'riegel' && ref.raceKmEff != null && ref.raceSec != null && ref.predictedRouteSec != null
        ? `${formatPace(ref.secPerKm)}, predicted from ${from} (${formatTime(ref.raceSec)} for ${km(ref.raceKmEff)} effort; no Circuit or short race yet): ${formatTime(ref.raceSec)} × (${km(route)} ÷ ${km(ref.raceKmEff)})^${config.nav.riegelExponent} = ${formatTime(ref.predictedRouteSec)} for the route`
        : `${formatPace(ref.secPerKm)} (best ${ref.source === 'circuit' ? 'Circuit' : 'short-race'} pace, from ${from})`;
    const errors = p.navErrors ?? 0;
    if (errors >= config.nav.maxErrors) return `${errors} control errors is the maximum (${config.nav.maxErrors}), so NAV scores ${config.runScore.min}.`;
    const predicted = route * ref.secPerKm * config.nav.allowance;
    const charged = p.timeSec + config.nav.penaltySecPerError * errors;
    const eff = predicted / charged;
    const e0 = config.nav.effAtMin;
    return `Reference pace ${refText}. Predicted time = ${km(route)} × ${formatPace(ref.secPerKm)} × ${config.nav.allowance} allowance = ${formatTime(predicted)}. ${w.name} took ${formatTime(p.timeSec)}${errors ? ` + ${errors} error${errors === 1 ? '' : 's'} × ${config.nav.penaltySecPerError} s = ${formatTime(charged)}` : ' with no errors'}. Efficiency = ${formatTime(predicted)} ÷ ${formatTime(charged)} = ${pct(eff)}. NAV = ${config.runScore.min} + ${config.runScore.max - config.runScore.min} × (${num1(eff * 100) + '%'} − ${e0 * 100}%) ÷ ${100 - e0 * 100}% → ${ps.score}.`;
  }
  if (ps.placeScore) {
    const { place, fieldSize } = ps.placeScore;
    return `${w.name} finished ${place} of ${fieldSize} in a whole-school hill race (no time recorded), so the climb score comes from the place: 80 for first in the school down to 40 for last. ${place} of ${fieldSize} → ${ps.score}. A timed climb counts instead when it scores higher.`;
  }
  if (p.timeSec == null) return '';
  const mode = ctx.course?.benchmarkMode ?? (p.kind === 'descent' ? 'fixed' : 'age_grade');
  if (mode === 'fixed' && ctx.course) {
    const t99 = d.athlete.sex === 'M' ? ctx.course.t99OpenM : ctx.course.t99OpenF;
    if (t99 == null) return '';
    const adj = fixedAgeAdjustment(ps.age, d.athlete.sex, config);
    const own = t99 * adj;
    // The reference-run line in the course notes (go-live plan 5), without its own copy of the times.
    const refLine = (ctx.course.notes ?? '').split('\n').find((l) => l.startsWith(BENCHMARK_NOTE_PREFIX));
    const ref = refLine ? ` (${refLine.slice(BENCHMARK_NOTE_PREFIX.length).split('. 99-point')[0].trim().replace(/\.$/, '')})` : '';
    return `${ctx.course.name} is scored against a fixed benchmark${ref}: the 99-point time for open ${d.athlete.sex === 'F' ? 'women' : 'men'} is ${formatTime(t99)}. For ${w.aPerson(ps.age)} the age adjustment is × ${adj.toFixed(3)}, so the 99-point time is ${formatTime(own)}. ${w.name} ran ${formatTime(p.timeSec)}: ${max} × ${formatTime(own)} ÷ ${formatTime(p.timeSec)} = ${num1((max * own) / p.timeSec)} → ${ps.score}.`;
  }
  if (ps.standardSec == null || ps.ageGrade == null || ps.dEff == null) return '';
  const base = `${effortText(ctx, ps.dEff)}. The world-standard time for ${w.aPerson(ps.age)} at ${km(ps.dEff)} is ${formatTime(ps.standardSec)}. ${w.name} ran ${formatTime(p.timeSec)}, an age grade of ${pct(ps.ageGrade)}. Run Score = ${max} × ${pct(ps.ageGrade)} ÷ ${pct(anchorAG).replace('.0%', '%')} = ${num1((max * ps.ageGrade) / anchorAG)} → ${ps.score}${(max * ps.ageGrade) / anchorAG > max ? ` (capped at ${max})` : ''}.`;
  const credit = creditText(ps, key, w, config);
  return credit ? `${base} ${credit}` : base;
}

interface Item {
  perf: Performance;
  ctx: PerfContext;
  ps: PerfScore;
}

/** Results meant for this stat (scored for it, or would be if verified, clean, …), deleted ones left out. */
function intendedFor(key: RatingKey, d: AthleteDerived, config: Config, lookup: Lookup): Item[] {
  const byId = new Map(d.ratings.perfScores.map((s) => [s.perfId, s]));
  return d.perfs
    .filter((p) => !p.deleted)
    .flatMap((perf) => {
      const ps = byId.get(perf.id);
      if (!ps) return [];
      const ctx = resolveContext(perf, lookup);
      return ps.feeds.includes(key) || perfFeeds(ctx, config).includes(key) ? [{ perf, ctx, ps }] : [];
    });
}

/** Best first for one stat: today's score, then the score before freshness, then the more recent. */
function rankFor(key: RatingKey): (a: Item, b: Item) => number {
  return (a, b) => (freshFor(b.ps, key) ?? -1) - (freshFor(a.ps, key) ?? -1) || (scoreFor(b.ps, key) ?? -1) - (scoreFor(a.ps, key) ?? -1) || (a.perf.date < b.perf.date ? 1 : a.perf.date > b.perf.date ? -1 : 0);
}

function considered(key: RatingKey, items: Item[], stat: StatValue, config: Config): ConsideredResult[] {
  const used = new Set(stat.basis?.perfIds ?? []);
  const shieldId = stat.shielded ? stat.basis?.perfIds[0] : undefined;
  const best = items.find((i) => used.has(i.perf.id) && i.perf.id !== shieldId) ?? items.find((i) => used.has(i.perf.id));
  const sf = (i: Item | undefined) => (i ? scoreFor(i.ps, key) : undefined);
  const ff = (i: Item | undefined) => (i ? freshFor(i.ps, key) : undefined);
  const out = [...items].sort(rankFor(key)).map((i): ConsideredResult => {
    const base = { perfId: i.perf.id, date: i.perf.date, label: labelOf(i.ctx), score: sf(i), fresh: ff(i) };
    const ps = i.ps;
    if (i.perf.id === shieldId) return { ...base, status: 'shield', reason: `Growth Shield: best in the last ${config.growthShield.windowMonths} months` };
    if (used.has(i.perf.id)) return { ...base, status: 'used', reason: key === 'RACE' ? 'one of the top three' : key === 'ARM' ? 'sets a best level' : 'used' };
    if (ps.unscoredReason === UNSCORED.unverified) return { ...base, status: 'unverified', reason: 'waiting to be verified' };
    if (ps.unscoredReason === UNSCORED.future) return { ...base, status: 'future', reason: 'after the as-of date' };
    if (ps.unscoredReason) return { ...base, status: 'not_scored', reason: ps.unscoredReason };
    if (ps.expired || base.fresh == null) return { ...base, status: 'expired', reason: `over ${config.freshness.expireMonths} months old` };
    if (key === 'ARM') return { ...base, status: 'outside_window', reason: ps.monthsOld >= config.arm.windowMonths ? `outside the ${config.arm.windowMonths}-month window` : 'no better level than the tests used' };
    if (key === 'RACE') return { ...base, status: 'not_top3', reason: `not in the top three (${base.fresh})` };
    const bf = ff(best);
    if (bf != null && base.score != null && base.score >= (sf(best) ?? 0) && base.fresh < bf) {
      return { ...base, status: 'older', reason: `older: ${base.score} before freshness, ${base.fresh} after` };
    }
    if (bf != null && base.fresh === bf) return { ...base, status: 'lower', reason: `equal (${base.fresh}): the more recent result wins` };
    return { ...base, status: 'lower', reason: bf != null ? `lower (${base.fresh} against ${bf})` : `lower (${base.fresh})` };
  });
  return out;
}

function pathwayText(key: StatKey, config: Config): string {
  switch (key) {
    case 'SPD':
      return config.spd.allowRaces ? `SPD is the best of the Circuit and any verified race, relay leg or parkrun of up to ${config.spd.raceMaxKmEff} km effort.` : 'SPD is the best Circuit score.';
    case 'END':
      return `END is the better of the bleep test and the best verified race, relay leg, parkrun or long run of ${config.end.longRunMinKmEff} km effort or more.${
        config.end.durability.enabled
          ? ` Longer runs earn more: a run over ${config.end.durability.pivotKm} km effort is compared with a typical club runner, who slows down more than the world's best as races get longer, and gets a distance bonus that grows the further it goes.`
          : ''
      }`;
    case 'CLB': {
      if (!config.clb.allowRaces) return 'CLB is the best climb-course score.';
      const c = config.clb;
      const big = c.bigClimb.enabled ? `, or at least ${c.bigClimb.minClimbM} m at ${c.bigClimb.minPerKm} m per km (a big mountain race)` : '';
      const split = c.split.enabled ? ` A GPX recording with at least ${c.split.minGainM} m of timed climbing is scored on its climbs alone.` : '';
      const credit = c.vertical.enabled ? ' Bigger climbs and longer races earn more (vertical and durability credits).' : '';
      return `CLB is the best climb-course score, or any verified race or long run with at least ${c.raceMinClimbM} m of climb and ${c.raceMinClimbPerKm} m per km${big}.${split}${credit}`;
    }
    case 'DSC':
      return 'DSC is the best clean run on a descent course, scored against the course benchmark.';
    case 'NAV':
      return 'NAV compares the time on a nav course with a prediction from the runner’s own pace.';
    case 'ARM':
      return `ARM uses the best level on each plate (${ARM_DOMAINS.map((d) => plateName(d, config)).join(', ')}), always on the weaker leg, from tests in the last ${config.arm.windowMonths} months, so it never falls on a bad retest.${config.arm.plate3 === 'control' ? ` Control is the Throne: the lowest seat passed with 3 clean one-leg squat taps (${config.arm.throneSeatsCm.map((h, i) => `T${i + 1} ${h} cm`).join(', ')}).` : ''}`;
  }
}

/** 'left 12, right 9 → 9 cm' (or the single weaker-side value). */
function sideText(ws: WeakerSide, unit: string): string | undefined {
  if (ws.value == null) return ws.oneLegOnly ? `one leg only (${ws.left ?? ws.right}${unit}): both legs are needed` : undefined;
  if (ws.left != null && ws.right != null) return `left ${ws.left}, right ${ws.right} → weaker ${ws.value}${unit}`;
  return `${ws.value}${unit}`;
}

function armWorking(d: AthleteDerived, items: Item[], stat: StatValue, config: Config, w: Who): string[] {
  const used = new Set(stat.basis?.perfIds ?? []);
  const levels = d.ratings.arm;
  const parts: string[] = [];
  const throneInUse = config.arm.plate3 === 'control';
  for (const dom of ARM_DOMAINS) {
    const lvl = levels[dom];
    const name = plateName(dom, config);
    if (lvl == null) {
      parts.push(`${name}: not tested${dom === 'control' && throneInUse ? ' (the Throne)' : ''}`);
      continue;
    }
    const interim = dom === 'control' && levels.controlInterim;
    const src = items.find((i) => used.has(i.perf.id) && armTestDetail(i.perf.arm, config, { interim: !!interim }).levels[dom] === lvl) ?? items.find((i) => armTestDetail(i.perf.arm, config, { interim: !!interim }).levels[dom] === lvl);
    const det = src ? armTestDetail(src.perf.arm, config, { interim: !!interim }) : undefined;
    let measure: string | undefined;
    if (det && dom === 'ankle') measure = sideText(det.ankle, ' cm');
    else if (det && dom === 'calf') {
      measure = sideText(det.calf, ' heel raises');
      if (measure && det.calf.capped) measure += `, counted as ${det.calf.counted} (the Wall stops at ${config.arm.calfRepCap})`;
    } else if (det && dom === 'control') {
      if (interim) measure = `interim level ${lvl} from the hop (${sideText(det.hop, ' cm') ?? 'both legs'}; both legs at least ${config.arm.interim.hopCm} cm). No Throne result yet: the first Throne test replaces it, up or down`;
      else if (throneInUse) measure = det.control.value != null ? `Throne ${sideText(det.control, '')}: ${throneLabel(lvl, config, src?.perf.arm?.throneSeatsCm ?? config.arm.throneSeatsCm)}` : undefined;
      else measure = det.control.value != null ? `${sideText(det.control, ' s')}${lvl === 5 ? ' + hop-and-stick' : ''}` : undefined;
    }
    parts.push(`${name} level ${lvl}${measure ? ` (${measure}${src ? `, ${formatShortDate(src.perf.date)}` : ''})` : ''}`);
  }
  const out = [`${w.name}'s best levels: ${parts.join('; ')}.`];
  if (!stat.locked && levels.ankle != null && levels.calf != null && levels.control != null) {
    const { min, max } = config.runScore;
    const tail = ` ARM has no freshness penalty: the ${config.arm.windowMonths}-month window replaces it.${levels.controlInterim ? ' Marked provisional while the control level is interim.' : ''}`;
    if (config.arm.scale === 'kilian') {
      const k = config.arm.kilian;
      const lv = { ankle: levels.ankle, calf: levels.calf, control: levels.control };
      const e = armEffectiveLevel(lv, config);
      const [wa, wc, wt] = k.weights;
      const weakest = Math.min(lv.ankle, lv.calf, lv.control);
      const total = wa + wc + wt + k.weakestWeight;
      out.push(
        `Effective level = (${wa} × ankle ${lv.ankle} + ${wc} × calf ${lv.calf} + ${wt} × control ${lv.control} + ${k.weakestWeight} × weakest ${weakest}) ÷ ${total} = ${e.toFixed(2)}. ARM = ${min} + ${max - min} × ((${e.toFixed(2)} − 1) ÷ 4)^${k.curve} = ${num1(min + (max - min) * Math.pow((e - 1) / 4, k.curve))} → ${stat.current}: all level 3 is about 59, all level 4 about 77, and only level 5 on every plate reaches ${max}.${tail}`,
      );
    } else {
      const sum = levels.ankle + levels.calf + levels.control;
      out.push(`ARM = ${min} + (${sum} − 3) × ${max - min} ÷ 12 = ${num1(min + ((sum - 3) * (max - min)) / 12)} → ${stat.current}.${tail}`);
    }
  }
  return out;
}

/** The explanation of one rating (RACE or one of the six stats). */
export function explainStat(d: AthleteDerived, key: RatingKey, config: Config, lookup: Lookup, opts: ExplainOptions = {}): StatExplanation {
  const audience = opts.audience ?? 'coach';
  const w = who(d, audience);
  const r = d.ratings;
  const stat: StatValue = key === 'RACE' ? r.race : r.stats[key];
  const items = intendedFor(key, d, config, lookup);
  const list = considered(key, items, stat, config);
  const paragraphs: string[] = [];
  if (key !== 'RACE') paragraphs.push(pathwayText(key, config));

  if (stat.locked) {
    paragraphs.push(`${key} is locked: ${stat.unlockHelp ?? stat.unlockHint ?? ''}`.trim());
    if (key === 'ARM') paragraphs.push(...armWorking(d, items, stat, config, w).slice(0, 1));
    return { key, headline: `${key}: locked`, paragraphs, considered: list };
  }

  if (key === 'ARM') {
    paragraphs.push(...armWorking(d, items, stat, config, w));
  } else if (key === 'RACE') {
    const used = (stat.basis?.perfIds ?? []).map((id) => items.find((i) => i.perf.id === id)).filter((x): x is Item => !!x);
    const weights = used.length === 3 ? config.race.weights3 : used.length === 2 ? config.race.weights2 : [1];
    paragraphs.push(`RACE blends the best ${used.length === 1 ? 'race' : `${used.length} races`} (verified races and relay legs at official events, after freshness; parkruns and time trials do not count)${used.length > 1 ? `, weighted ${weights.map((x) => `${Math.round(x * 100)}%`).join(' / ')}` : ''}. Racing more earns caps, never points.`);
    const sum = used.reduce((s, i, k) => s + (weights[k] ?? 0) * (i.ps.fresh ?? 0), 0);
    if (used.length > 1) paragraphs.push(`RACE = ${used.map((i, k) => `${Math.round((weights[k] ?? 0) * 100)}% × ${i.ps.fresh} (${placeOf(i.ctx)}, ${formatShortDate(i.perf.date)})`).join(' + ')} = ${num1(sum)} → ${stat.value}.`);
    for (const i of used) {
      const wk = scoreWorking(i.ctx, i.ps, d, w, config, lookup, 'RACE');
      if (wk) paragraphs.push(`${placeOf(i.ctx)} (${formatLongDate(i.perf.date)}): ${wk} ${freshnessText(i.ps, config)}`.trim());
    }
  } else {
    const shieldId = stat.shielded ? stat.basis?.perfIds[0] : undefined;
    const bestId = stat.shielded ? stat.basis?.perfIds.find((id) => id !== shieldId) ?? shieldId : stat.basis?.perfIds[0];
    // With the shield on, the current value comes from the best fresh result, not from the peak.
    const best = stat.shielded ? [...items].filter((i) => freshFor(i.ps, key) != null && i.ps.feeds.includes(key)).sort(rankFor(key))[0] : items.find((i) => i.perf.id === bestId);
    if (best) {
      paragraphs.push(`${key} ${stat.current} comes from ${placeOf(best.ctx)} on ${formatLongDate(best.perf.date)}.`);
      const wk = scoreWorking(best.ctx, best.ps, d, w, config, lookup, key);
      if (wk) paragraphs.push(wk);
      const fr = freshnessText(best.ps, config, key);
      if (fr) paragraphs.push(fr);
    }
  }

  if (stat.shielded && stat.peak12m != null) {
    const peak = items.find((i) => i.perf.id === stat.basis?.perfIds[0]);
    paragraphs.push(
      `Growth Shield: ${w.name}'s streak is active, so ${key} shows no less than ${config.growthShield.margin} below the best of the last ${config.growthShield.windowMonths} months: ${stat.peak12m}${peak ? ` (${placeOf(peak.ctx)}, ${formatShortDate(peak.perf.date)})` : ''} − ${config.growthShield.margin} = ${stat.value}, instead of ${stat.current}.`,
    );
  }
  if (key !== 'RACE' && key !== 'ARM' && list.length > 1) {
    const others = list.filter((c) => c.status !== 'used' && c.status !== 'shield').length;
    if (others) paragraphs.push(`${others} other result${others === 1 ? ' was' : 's were'} considered; the list below says why ${others === 1 ? 'it' : 'they'} did not win.`);
  }
  return { key, headline: `${key} ${stat.value}`, paragraphs, considered: list };
}

/** OVR and tier in words. */
export function explainOvr(d: AthleteDerived, config: Config): string[] {
  const r = d.ratings;
  const STATS: StatKey[] = ['SPD', 'END', 'CLB', 'DSC', 'NAV', 'ARM'];
  const unlocked = STATS.filter((k) => !r.stats[k].locked);
  const out: string[] = [];
  if (r.ovr.value == null) out.push(`OVR needs at least ${config.ovr.minUnlocked} unlocked stats (${unlocked.length} so far).`);
  else if (r.ovr.proven == null || r.ovr.average == null) out.push(`OVR = the average of the ${unlocked.length} unlocked stats: (${unlocked.map((k) => r.stats[k].value).join(' + ')}) ÷ ${unlocked.length} = ${num1(unlocked.reduce((s, k) => s + (r.stats[k].value ?? 0), 0) / unlocked.length)} → ${r.ovr.value}. Locked stats do not count against it.`);
  else {
    const ev = config.ovr.evidence;
    const inAvg = r.ovr.counted ?? unlocked;
    const left = unlocked.filter((k) => !inAvg.includes(k));
    const n = inAvg.reduce((s, k) => s + (r.stats[k].evidence?.weight ?? 1), 0);
    const pct = Math.round(r.ovr.proven * 100);
    out.push(
      `OVR is a proven rating: it counts each stat by how much evidence is behind it. ${inAvg
        .map((k) => {
          const e = r.stats[k].evidence;
          return `${k} ${r.stats[k].value} (${e ? `${e.results} result${e.results === 1 ? '' : 's'}${Math.abs(e.weight - e.results) > 1e-9 ? `, counting as ${num1(e.weight)}` : ''}` : '1 result'})`;
        })
        .join(', ')}. Averaged with the better-evidenced stats counting for more: ${num1(r.ovr.average)}.`,
    );
    if (left.length)
      out.push(
        `${left.map((k) => `${k} ${r.stats[k].value}`).join(' and ')} ${left.length === 1 ? 'is new' : 'are new'} (fewer than ${config.ovr.newStatResults} results) and not in the OVR yet: counting ${left.length === 1 ? 'it' : 'them'} now would lower it. A new stat never costs OVR points: it joins as soon as it would lift the OVR, and for good once it has ${config.ovr.newStatResults} results.`,
      );
    out.push(
      `One result is a first estimate, not a proven level, so the OVR starts from ${ev.priorScore} (an untrained pupil of the same age) and moves towards that average as results come in: with ${num1(n)} result${Math.abs(n - 1) < 1e-9 ? '' : 's'} counted it is ${pct}% proven (${num1(n)} ÷ (${num1(n)} + ${ev.ovrHalfResults})). OVR = ${ev.priorScore} + ${pct}% × (${num1(r.ovr.average)} − ${ev.priorScore}) = ${r.ovr.value}.`,
    );
    out.push(
      r.ovr.evidence === 'proven'
        ? 'There is plenty of evidence here, so the OVR sits close to the average of the stats.'
        : `${r.ovr.evidence === 'estimate' ? 'This is a first estimate.' : 'The evidence is building.'} Every new result on a different day makes the OVR more proven and moves it closer to the average of the stats (${num1(r.ovr.average)}). A place with no time, a stopwatch time trial, an effort under ${ev.shortEffortKm} km and a result over ${ev.olderThanMonths} months old each count as less than a full result. Locked stats do not count against it.`,
    );
  }
  out.push(`Tier: ${r.tier[0].toUpperCase()}${r.tier.slice(1)}${r.tierNote ? ` (${r.tierNote})` : ''}. ★ ${r.race.caps} race cap${r.race.caps === 1 ? '' : 's'}.`);
  return out;
}

/** Every rating explained, for the student-readable sheet. */
export function explainAll(d: AthleteDerived, config: Config, lookup: Lookup, opts: ExplainOptions = {}): StatExplanation[] {
  const keys: RatingKey[] = ['RACE', 'SPD', 'END', 'CLB', 'DSC', 'NAV', 'ARM'];
  return keys.map((k) => explainStat(d, k, config, lookup, opts));
}

/** Plain text of an explanation (for copying into a message or report). */
export function explanationText(e: StatExplanation, withList = true): string {
  const lines = [`${STAT_LONG[e.key]}: ${e.headline.replace(`${e.key} `, '').replace(`${e.key}: `, '')}`, ...e.paragraphs];
  if (withList && e.considered.length) lines.push(...e.considered.map((c) => `  · ${formatShortDate(c.date)} ${c.label}${c.fresh != null ? ` (${c.fresh})` : ''}: ${c.reason}`));
  return lines.join('\n');
}

/** Pace over the raw distance (s/km), for the results table. */
export function paceOf(p: Performance, ctx: PerfContext): number | undefined {
  return p.timeSec != null && ctx.distanceKm != null && ctx.distanceKm > 0 ? p.timeSec / ctx.distanceKm : undefined;
}
