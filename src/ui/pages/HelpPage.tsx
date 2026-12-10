// In-app Help (spec 4.3: documents the Tasuki line format; plus how the ratings work).
import lineFormat from '../../../docs/LINE-FORMAT.md?raw';
import { Markdown } from '../components/Markdown';
import { PageHeader, Panel } from '../components/common';
import { useData } from '../data/DataContext';
import { AGE_GRADE_SOURCE, isAgeGradeProvisional } from '../../engine/standards';
import { Link } from '../router';

export function HelpPage() {
  const { config } = useData();
  const c = config;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <div className="stack">
      <PageHeader title="Help" subtitle="How Tasuki Cards works, the line format for pasting results, and what every number means." />

      <Panel title="Getting started">
        <ol>
          <li>
            <strong>Import the roster first</strong>: <Link to="/roster">Roster</Link> → Import roster. Paste rows from the school spreadsheet (Surname | Preferred Name | …) or simple lines such as{' '}
            <code>Testfield, Aiko, Y9, F</code>. Map the columns, check the preview, approve.
          </li>
          <li>
            Enter results with <Link to="/entry">Quick Entry</Link> (one at a time, with a live preview of what will change) or <Link to="/paste">Paste &amp; Match</Link> (whole results tables, the Tasuki line format below, Forms exports, or dictation).
          </li>
          <li>
            Print cards from <Link to="/cards">Cards &amp; Print</Link> (A4, 3 × 3, print at 100% scale) and show <Link to="/boards">Boards</Link> on the projector.
          </li>
          <li>
            Back up weekly: <Link to="/settings">Settings</Link> → Data → Export everything. The file contains dates of birth, so keep it private.
          </li>
        </ol>
        <p className="small muted">
          Trying it out first? Settings → Data → Load demo data adds invented athletes. Clear all demo data removes exactly those records.
        </p>
      </Panel>

      <Panel title="Weekly routine">
        <ul>
          <li>After each Circuit: paste or quick-enter the times (each Circuit time also counts the week for the streak).</li>
          <li>Saturday runs: <code># participation: saturday_run | date</code> then the names.</li>
          <li>Tick student-reported holiday results as verified once checked (unverified results never count).</li>
          <li>Print the In-Form cards for the week, and show the In-Form, Streak and RACE boards.</li>
          <li>Before the next Circuit, print the handicap start sheet.</li>
          <li>Export a backup.</li>
        </ul>
      </Panel>

      <Panel title="White Season (Dec–Apr)">
        <p>
          From December to April the squad skis, and keeps fit with two 20–30 minute gym sessions a week. A week <strong>qualifies</strong> with credited sessions on {c.winter.minDaysPerWeek} different days (at most 1 credited per day, {c.winter.weeklyCap} per week).
          Holiday weeks and frozen weeks are <strong>neutral</strong>. The first miss is <strong>frosted</strong> (streak held); a second miss in a row <strong>breaks</strong> it. A good week straight after earns a <strong>Comeback Thaw</strong>.
          While the Winter Shield is on (qualifying and neutral weeks), results do not age. Gym sessions never change a rating.
        </p>
        <ol>
          <li>Print the <Link to="/cards?sheet=gym">Gym Log sheets</Link> for the coming weeks (holiday weeks are skipped).</li>
          <li>Each week, paste the block Claude makes from the photo of the sheet into <Link to="/paste">Paste &amp; Match</Link>, check and approve.</li>
          <li>Open the <Link to="/ekiden">Winter Ekiden</Link> board: move the pin on the paper board, copy the weekly post for Teams.</li>
          <li>Check the <Link to="/radar">Coach radar</Link> and have a quiet word with anyone it lists.</li>
          <li>In the holidays, paste the holiday Form's CSV export instead.</li>
        </ol>
        <p className="small muted">Set the season, the cards, km per session and the winter roster in <Link to="/settings?tab=white">Settings → White Season</Link>. The line formats are below.</p>
      </Panel>

      <Panel title="Winter Coach (Train, gym desk, workout cards)">
        <p>
          Pupils open <strong>Train</strong>: today's card is picked from their ARM plates, age, 5 km time, ski or snowboard, what they did this week and which quality is slipping most. Their <strong>Winter Form</strong> shows how much of each stat they are keeping
          (an estimate from detraining research; card ratings never change). Two short sessions a week on different days keep almost all of it. Every exercise has a bodyweight version and a demonstration link; staff on duty demonstrate.
        </p>
        <ul>
          <li><Link to="/gym">Gym desk</Link>: credit a card to the runners who did it (coaches here; gym staff on the website, added in the account menu).</li>
          <li><Link to="/cards?sheet=workouts">Workout cards</Link>: the laminated pack, one A4 page per card, gym and no-equipment versions.</li>
          <li>Logs from runners set to "check each log" wait on <Link to="/">Home</Link>, where you can ask a preset question (no free-text messages either way).</li>
          <li><strong>▶ Start guided session</strong> (pupils): timers, beeps, tempo bar, stick figures, partner mode; logs itself at the end.</li>
          <li><strong>Runs from a watch</strong> (pupils): GPX, TCX, FIT or a zip, including Apple Health's export.zip. Only date, minutes, km and climb are sent.</li>
          <li><strong>Treadmill hills</strong>: pupils type the console's calories and the app works out the whole climb. Calibrate once in <Link to="/settings?tab=white">Settings → White Season</Link>.</li>
          <li><Link to="/wall">Gym wall screen</Link>: timer, squad km and story chapter, your dispatch. No names.</li>
        </ul>
      </Panel>

      <Panel title="GPX files and Crew">
        <ul>
          <li>
            <strong>GPX:</strong> <Link to="/entry">Quick Entry</Link> → a race, relay leg, parkrun, long run or climb → <strong>Load a GPX file</strong>. Date, distance, climb and time fill in. Only those numbers are kept: no map, no start point, no file name.
          </li>
          <li>
            <strong>Crew</strong> (website, off until the head coach switches it on in the account menu): pupils follow runners, cheer results with four preset emojis and nudge a runner whose week is still open with three preset lines. No typed messages anywhere. Confirm each pupil&apos;s card on <Link to="/">Home</Link> before they can cheer or nudge; every cheer and nudge is listed there with Delete.
          </li>
        </ul>
      </Panel>

      <Panel title="Tasuki line format">
        <Markdown source={lineFormat} />
      </Panel>

      <Panel title="How the ratings work">
        <h3>Run Score (40–99)</h3>
        <p>
          Every timed run is age-graded: the time is compared with the world-class standard for the runner&apos;s age and sex at that distance. Effective distance adds climb: distance + climb ÷ 100 (so 4 km with 200 m of climb counts as 6 km), times the course terrain factor. An age grade of {pct(c.runScore.anchorAG)} (&ldquo;national class&rdquo;) scores 99. A Year 7 and a Year 13 who run equally well for their age get the same score.
        </p>
        <p className="small muted">
          Standards: {isAgeGradeProvisional(c) ? 'provisional fallback table (ratings marked provisional).' : `Alan Jones 2025 road tables, commit ${AGE_GRADE_SOURCE.commit.slice(0, 7)}.`}
          {c.ageGrade.subMile === 'world_record_curve' && !isAgeGradeProvisional(c) && ' The tables start at 1 mile. Below that, the runner’s mile standard is scaled along the track world records (200 m to the mile), because pace rises much faster over short distances than the road tables’ slope suggests.'}
        </p>
        <h3>Freshness</h3>
        <p>
          Results up to {c.freshness.decayGraceMonths} months old count in full. After that a stat loses {c.freshness.decayPointsPerMonth} point a month, and results older than {c.freshness.expireMonths} months leave the current ratings (they stay in the Career Vault and PB lists forever). Cards show the date of the result behind each stat.
        </p>
        <h3>Growth Shield</h3>
        <p>
          While a runner&apos;s streak is active (or frozen), no stat shows more than {c.growthShield.margin} below its best in the last {c.growthShield.windowMonths} months. Growth spurts and off days do not knock a committed runner back.
        </p>
        <h3>The stats</h3>
        <ul>
          <li><strong>RACE</strong> (headline banner): best three scores from races and relay legs at official events, weighted 50/30/20. parkruns and time trials do not count here (they feed SPD and END). Not part of OVR. ★ = race caps.</li>
          <li><strong>SPD</strong>: the best of the Campus Circuit{c.spd.allowRaces && <> and any race, relay leg or parkrun of up to {c.spd.raceMaxKmEff} km effort</>}.</li>
          <li>
            <strong>END</strong>: the better of the bleep test rating and the best race or long run of {c.end.longRunMinKmEff} km or more. The card says which.
            {c.end.durability.enabled && (
              <>
                {' '}A run longer than {c.end.durability.pivotKm} km earns a durability credit: a runner who slows like a typical club runner keeps their level as races get longer, and the longer the race, the bigger the bonus on top (a half marathon ×1.03, a marathon ×1.07, 50 km with 2,500 m ×1.12).
              </>
            )}
          </li>
          <li>
            <strong>CLB</strong>: climb courses{c.clb.allowRaces && <>, and any race or long run with at least {c.clb.raceMinClimbM} m of climb and {c.clb.raceMinClimbPerKm} m per km (a hill race), scored on its effective distance</>}
            {c.clb.bigClimb.enabled && <>, or at least {c.clb.bigClimb.minClimbM} m at {c.clb.bigClimb.minPerKm} m per km (a big mountain race)</>}.
            {c.clb.vertical.enabled && <> The more metres climbed, the bigger the credit (up to ×{c.clb.vertical.maxCredit}).</>}
            {c.clb.split.enabled && <> With a GPX recording, CLB scores the climbs themselves.</>}
          </li>
          <li><strong>DSC</strong>: descent courses, scored against the course benchmark. A descent that is not a clean run is kept but never scored.</li>
          <li><strong>NAV</strong>{c.nav.provisional && ' (provisional)'}: navigation time against a prediction from the runner&apos;s own best Circuit pace (or, with no Circuit, a race: a short one directly, any other scaled to the route by Riegel&apos;s formula), with {c.nav.penaltySecPerError} s per control error.</li>
          <li><strong>ARM</strong>{c.arm.provisional && ' (provisional)'}: {c.arm.plate3 === 'control' ? 'the Lunge (ankle), the Wall (calf) and the Throne (control)' : 'ankle, calf and balance tests'}, levels 0–5 each on the weaker leg, using the best level in the last {c.arm.windowMonths} months, so ARM never falls on a bad retest.{c.arm.scale === 'kilian' && <> Only level 5 on every plate gives 99 (Kilian Jornet armour): all level 3 is 59, all level 4 is 77, calf and control count double and the weakest plate counts again.</>} <Link to="/armour">What ARM is and why it matters</Link>.</li>
          <li>
            <strong>OVR</strong>:{' '}
            {c.ovr.evidence.enabled ? (
              <>
                a proven rating built from the unlocked stats (shown as n/6). Each stat counts by how much evidence is behind it, and the OVR starts at {c.ovr.evidence.priorScore} and moves towards the average of the stats as results come in: OVR = {c.ovr.evidence.priorScore} + proven × (average − {c.ovr.evidence.priorScore}), where proven = results ÷ (results + {c.ovr.evidence.ovrHalfResults}). One time trial is a first estimate; a season of results is a proven level. This is the usual correction for small samples (regression to the mean), the same idea that chess and esports ratings use for new players. A place with no time, a stopwatch time trial, an effort under {c.ovr.evidence.shortEffortKm} km and a result more than {c.ovr.evidence.olderThanMonths} months old count as less than a full result; two results on one day count once.
              </>
            ) : (
              <>the average of the unlocked stats (shown as n/6).</>
            )}{' '}
            A locked stat shows a lock and how to unlock it, never a number.
          </li>
        </ul>
        <h3>Tiers</h3>
        <p>
          Bronze below {c.tiers.silverMin}; Silver {c.tiers.silverMin}–{c.tiers.goldMin - 1}; Gold {c.tiers.goldMin}+ with at least {c.tiers.goldMinCaps} race cap; Icon: {c.tiers.iconMinCaps}+ race caps and RACE {c.tiers.iconMinRace}+. In-Form cards (a PB in the last {c.inForm.days} days) get a special style for the week.
        </p>
        <h3>The mountain</h3>
        <p>
          Each tier is a camp on the climb: Bronze is the foothills (麓), Silver the forest line (森), Gold the ridge (稜線) and Icon the summit (山頂). Cards show the season of their camp: autumn dusk, a winter morning, summer&apos;s golden hour and the night sky. In-Form cards get a rising sun. Every athlete page shows the shape of the runner (the six stats on a hexagon), what the next camp needs, and what to work on next, with session ideas.
        </p>
        <h3>Boards for everyone</h3>
        <p>
          Biggest climbers (most improved this half-term) and the House cup (points per runner for turning up, PBs, race caps and Surge medals, so a small house can win) reward effort, not talent. On the projector, <strong>Reveal</strong> flips over the cards of everyone who levelled up in the last 7 days, smallest moment first.
        </p>
        <h3>Fairness and safety</h3>
        <p>
          Racing more earns caps and badges, never rating points. Improvement (In-Form, Tasuki Surge) and turning up (streaks) are rewarded on their own boards, and never inflate ability ratings. Provisional ratings carry a small <span className="prov">prov</span> marker in the coach view only (never on printed cards).
        </p>
      </Panel>

      <Panel title="Privacy">
        <p>
          Everything stays in this browser on this laptop: no accounts, no network. Dates of birth are coach-only and never appear on cards, boards or printouts. Each athlete&apos;s display mode (full name, first name + initial, or a public alias) controls how they appear on cards and boards, and an athlete can opt out of the absolute leaderboards.
        </p>
      </Panel>
    </div>
  );
}
