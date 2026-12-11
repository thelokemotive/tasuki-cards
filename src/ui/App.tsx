// App shell: navigation, saved indicator, storage/backup banners and routes.
import './styles/app.css';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useAccount } from './cloud/account';
import { AccountMenu } from './cloud/AccountMenu';
import { DataProvider, useData } from './data/DataContext';
import { ToastProvider, useToast } from './components/Toast';
import { Link, navigate, useRoute, type Route } from './router';
import { ViewerHome } from './cloud/ViewerHome';
import { LogRunPage } from './cloud/LogRunPage';
import { backupOverdueDays, exportEverything } from './data/backup';
import { formatLongDate } from '../engine/dates';
import { BrandMark } from './components/BrandMark';
import { HomePage } from './pages/HomePage';
import { QuickEntryPage } from './pages/QuickEntryPage';
import { PastePage } from './pages/PastePage';
import { RosterPage } from './pages/RosterPage';
import { AthletePage } from './pages/AthletePage';
import { EventsPage } from './pages/EventsPage';
import { EventPage } from './pages/EventPage';
import { PrintStudioPage } from './pages/PrintStudioPage';
import { BoardsPage } from './pages/BoardsPage';
import { ProjectorPage } from './pages/ProjectorPage';
import { WallPage } from './pages/WallPage';
import { HandicapPage } from './pages/HandicapPage';
import { SettingsPage } from './pages/SettingsPage';
import { ScenesPage } from './pages/ScenesPage';
import { WinterPage } from './pages/WinterPage';
import { EkidenPage } from './pages/EkidenPage';
import { RadarPage } from './pages/RadarPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { GymDeskPage } from './pages/GymDeskPage';
import { TrainPage } from './pupil/train/TrainPage';
import { ArmouryPage } from './pages/ArmouryPage';
import { ArmourPage } from './pages/ArmourPage';
import { SquadPage } from './pages/SquadPage';
import { YamaScene } from './art/YamaScene';
import { HelpPage } from './pages/HelpPage';
import { TrailPage } from './pupil/TrailPage';
import { SquadHub } from './pupil/SquadHub';
import { CrewPage } from './pupil/CrewPage';
import { PreviewProvider, PupilPreview, usePreview } from './pupil/PupilPreview';
import { useMyCard } from './pupil/local';

interface NavItem {
  page: string;
  to: string;
  label: string;
  icon: string;
}

const NAV: (NavItem | 'sep')[] = [
  { page: 'home', to: '/', label: 'Home', icon: '⌂' },
  { page: 'entry', to: '/entry', label: 'Quick Entry', icon: '＋' },
  { page: 'paste', to: '/paste', label: 'Paste & Match', icon: '⇣' },
  { page: 'armoury', to: '/armoury', label: 'Armoury (ARM)', icon: '🛡' },
  'sep',
  { page: 'roster', to: '/roster', label: 'Roster', icon: '☰' },
  { page: 'squad', to: '/squad', label: 'Squad', icon: '▦' },
  { page: 'events', to: '/events', label: 'Events', icon: '⚑' },
  { page: 'pupil', to: '/pupil', label: 'Pupil app', icon: '📱' },
  'sep',
  { page: 'cards', to: '/cards', label: 'Cards & Print', icon: '▣' },
  { page: 'boards', to: '/boards', label: 'Boards', icon: '≡' },
  { page: 'handicap', to: '/handicap', label: 'Handicap Start', icon: '⏱' },
  { page: 'winter', to: '/winter', label: 'Winter Mode', icon: '❄' },
  { page: 'ekiden', to: '/ekiden', label: 'Winter Ekiden', icon: '🎌' },
  { page: 'radar', to: '/radar', label: 'Coach radar', icon: '◎' },
  { page: 'feedback', to: '/feedback', label: 'Pupil feedback', icon: '✉' },
  { page: 'gym', to: '/gym', label: 'Gym desk', icon: '🏋' },
  { page: 'train', to: '/train', label: 'Train (pupil view)', icon: '💪' },
  'sep',
  { page: 'settings', to: '/settings', label: 'Settings', icon: '⚙' },
  { page: 'help', to: '/help', label: 'Help', icon: '?' },
];

const TITLES: Record<string, string> = {
  home: 'Home',
  entry: 'Quick Entry',
  paste: 'Paste & Match',
  armoury: 'Armoury',
  armour: 'Armour',
  roster: 'Roster',
  squad: 'Squad',
  scenes: 'Scenes',
  athlete: 'Athlete',
  events: 'Events',
  event: 'Event',
  cards: 'Cards & Print Studio',
  boards: 'Boards',
  handicap: 'Circuit Handicap Start',
  settings: 'Settings',
  help: 'Help',
  ekiden: 'Winter Ekiden',
  radar: 'Coach radar',
  feedback: 'Pupil feedback',
  gym: 'Gym desk',
  train: 'Train',
};

// Everyone at school who is not a coach: view only. The pupil app: their Trail, their card, logging a
// treadmill run, the squad and the boards (Kemonomichi, Nov 2026).
const VIEWER_NAV: NavItem[] = [
  { page: 'home', to: '/', label: 'Trail', icon: '⛰' },
  { page: 'train', to: '/train', label: 'Train', icon: '💪' },
  { page: 'card', to: '/card', label: 'My card', icon: '▣' },
  { page: 'log', to: '/log', label: 'Log a run', icon: '📷' },
  { page: 'squad', to: '/squad', label: 'Squad', icon: '🐒' },
  { page: 'boards', to: '/boards', label: 'Boards', icon: '≡' },
];

const GYM_DESK: NavItem = { page: 'gym', to: '/gym', label: 'Gym desk', icon: '🏋' };
/** Crew: in the pupil menu once the head coach has switched it on. */
const CREW: NavItem = { page: 'crew', to: '/crew', label: 'Crew', icon: '🤝' };

const VIEWER_TITLES: Record<string, string> = { crew: 'Crew', train: 'Train', gym: 'Gym desk', home: 'Trail', card: 'My card', log: 'Log a run', squad: 'Squad', cards: 'Cards', boards: 'Boards', armour: 'Armour', athlete: 'Card' };

function ToShare({ id }: { id: string }) {
  useEffect(() => navigate(`/athlete/${id}/share`), [id]);
  return null;
}

function MyCard() {
  const [me] = useMyCard();
  const { derived } = useData();
  if (me && derived.athletes.has(me)) return <ToShare id={me} />;
  return <TrailPage />;
}

function renderViewerPage(route: Route): ReactNode {
  if (route.page === 'boards') return <BoardsPage />;
  if (route.page === 'train') return <TrainPage />;
  if (route.page === 'gym') return <GymDeskPage />;
  if (route.page === 'log') return <LogRunPage />;
  if (route.page === 'armour') return <ArmourPage />;
  if (route.page === 'card') return <MyCard />;
  if (route.page === 'squad') return <SquadHub />;
  if (route.page === 'crew') return <CrewPage />;
  if (route.page === 'cards') return <ViewerHome />;
  if (route.page === 'athlete' && route.params[0]) return route.params[1] === 'share' ? <AthletePage /> : <ToShare id={route.params[0]} />;
  return <TrailPage />;
}

function StartPreview() {
  const { start } = usePreview();
  useEffect(() => {
    start();
    navigate('/');
  }, [start]);
  return null;
}

function renderPage(route: Route): ReactNode {
  switch (route.page) {
    case 'home':
      return <HomePage />;
    case 'entry':
      return <QuickEntryPage />;
    case 'paste':
      return <PastePage />;
    case 'roster':
      return <RosterPage />;
    case 'athlete':
      return <AthletePage />;
    case 'events':
      return <EventsPage />;
    case 'event':
      return <EventPage />;
    case 'cards':
      return <PrintStudioPage />;
    case 'boards':
      return <BoardsPage />;
    case 'handicap':
      return <HandicapPage />;
    case 'settings':
      return <SettingsPage />;
    case 'help':
      return <HelpPage />;
    case 'scenes':
      return <ScenesPage />;
    case 'squad':
      return <SquadPage />;
    case 'winter':
      return <WinterPage />;
    case 'ekiden':
      return <EkidenPage />;
    case 'radar':
      return <RadarPage />;
    case 'feedback':
      return <FeedbackPage />;
    case 'gym':
      return <GymDeskPage />;
    case 'train':
      return <TrainPage />;
    case 'armoury':
      return <ArmouryPage />;
    case 'armour':
      return <ArmourPage />;
    case 'pupil':
      return <StartPreview />;
    default:
      return <HomePage />;
  }
}

// The website build only: sign-in and the shared database. `__WEB__` is false in the single file, so
// the bundler drops this import and the file stays free of network code.
const CloudGate = __WEB__ ? lazy(() => import('./cloud/CloudGate')) : null;

function SaveIndicator() {
  const { save, persistent } = useData();
  const shared = useAccount() != null;
  if (!persistent) return <span className="save-ind error"><span className="dot" />Not saving (memory only)</span>;
  if (save.error) return <span className="save-ind error" title={save.error}><span className="dot" />Save failed</span>;
  if (save.pending > 0) return <span className="save-ind saving"><span className="dot" />Saving…</span>;
  const at = save.lastSavedAt ? new Date(save.lastSavedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : null;
  return (
    <span className="save-ind" title={shared ? 'Saved to the shared squad database (changes made offline sync when you are back online)' : 'Everything is saved in this browser (IndexedDB)'}>
      <span className="dot" />
      Saved{at ? ` ${at}` : ''}
    </span>
  );
}

function Banners() {
  const data = useData();
  if (useAccount()?.viewer) return null;
  const toast = useToast();
  const { snapshot, today, config, persistent, storageError, commit } = data;
  const overdue = backupOverdueDays(snapshot, today, config.backup.reminderDays);
  return (
    <>
      {!persistent && (
        <div className="banner err">
          <strong>Browser storage is unavailable.</strong> Changes are kept only until this tab closes. Use Settings → Data → Export to keep a copy.
          {storageError && <span className="tiny">({storageError})</span>}
        </div>
      )}
      {overdue != null && (
        <div className="banner warn no-print">
          <span>
            {overdue === Infinity ? 'You have not made a backup yet.' : `Your last backup was ${overdue} days ago.`} A weekly export keeps the season safe.
          </span>
          <button
            className="btn btn-sm"
            onClick={() => {
              commit(exportEverything(data.fullSnapshot)).then(() => toast('Backup downloaded', 'ok'));
            }}
          >
            Export everything now
          </button>
        </div>
      )}
      {snapshot.meta.demoLoaded && (
        <div className="banner info no-print">
          Demo data is loaded (invented athletes). Clear it in Settings → Data before importing your roster.
        </div>
      )}
    </>
  );
}

function Shell() {
  const route = useRoute();
  const data = useData();
  const account = useAccount();
  const viewer = account?.viewer ?? false;
  const preview = usePreview();
  const [me] = useMyCard();
  if (route.page === 'projector') return <ProjectorPage />;
  if (route.page === 'wall') return <WallPage />;
  if (route.page === 'ekiden' && route.query.get('projector') === '1' && !viewer) return <EkidenPage />;
  const pupilNav = account?.crewOpen ? [...VIEWER_NAV.slice(0, 4), CREW, ...VIEWER_NAV.slice(4)] : VIEWER_NAV;
  const nav = viewer ? (account?.gymStaff ? [...pupilNav, GYM_DESK] : pupilNav) : NAV;
  const activePage = viewer
    ? route.page === 'athlete'
      ? route.params[0] === me
        ? 'card'
        : 'squad'
      : route.page === 'cards' || route.page === 'armour'
        ? 'squad'
        : route.page
    : route.page === 'athlete'
      ? 'roster'
      : route.page === 'event'
        ? 'events'
        : route.page;
  return (
    <div className={`shell ${viewer ? 'shell-pupil' : ''}`}>
      <nav className={`nav no-print ${viewer ? 'nav-pupil' : ''}`} aria-label="Main">
        <Link to="/" className="nav-brand">
          <BrandMark />
          <span className="nav-brand-text">
            Tasuki Cards
            <small>HARROW APPI TRAIL RUNNING</small>
          </span>
        </Link>
        {nav.map((n, i) =>
          n === 'sep' ? (
            <div key={i} className="nav-sep" />
          ) : (
            <Link key={n.page} to={n.to} className={`nav-link nav-${n.page} ${activePage === n.page ? 'active' : ''}`}>
              <span className="nav-ico" aria-hidden="true">
                {n.icon}
              </span>
              {n.label}
            </Link>
          ),
        )}
        <div className="nav-foot">山 Yama · built {__BUILD_DATE__}</div>
        <div className="nav-stars" aria-hidden="true" />
        <div className="nav-scene" aria-hidden="true">
          <YamaScene mood="night" shape="tall" seed={3} trail={false} sky={false} />
        </div>
      </nav>
      <div className="main">
        <header className="topbar no-print">
          <div className="topbar-title">{(viewer ? VIEWER_TITLES[route.page] : TITLES[route.page]) ?? 'Tasuki Cards'}</div>
          {data.asOf !== data.today && (
            <span className="asof-chip" title="Ratings are being computed for a different date (Settings → As-of date)">
              As of {formatLongDate(data.asOf)}
            </span>
          )}
          {account?.preview ? (
            <button className="btn btn-sm preview-exit" onClick={preview.stop}>
              Pupil preview · Exit
            </button>
          ) : viewer ? (
            <span className="view-chip">View only</span>
          ) : (
            <SaveIndicator />
          )}
          {!account?.preview && <AccountMenu />}
        </header>
        <Banners />
        <main className="content">{data.ready ? (viewer ? renderViewerPage(route) : renderPage(route)) : <p className="muted">Loading…</p>}</main>
      </div>
    </div>
  );
}

function Previewable() {
  return (
    <PupilPreview>
      <Shell />
    </PupilPreview>
  );
}

export function App() {
  return (
    <ToastProvider>
      <PreviewProvider>
        {CloudGate ? (
          <Suspense fallback={null}>
            <CloudGate>
              <Previewable />
            </CloudGate>
          </Suspense>
        ) : (
          <DataProvider>
            <Previewable />
          </DataProvider>
        )}
      </PreviewProvider>
    </ToastProvider>
  );
}
