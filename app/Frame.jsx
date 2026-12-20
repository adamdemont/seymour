// The frame (docs/screens.md, The frame): the navigation panel beside the main area on a
// tablet or a computer; on a phone a header, the main area and the bottom bar, with More
// opening the panel's tabs as a screen. The main area shows the screen the address names.

import { DemoBanner } from './DemoBanner.jsx';
import { formatsShown } from './formats.js';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { Panel, PanelTabs, StatusLine, Count, clock } from './Panel.jsx';
import { library, useQuery, queryTrouble } from './library.js';
import { pref, setPref, loaded } from './prefs.js';
import { route, href, navigate } from './router.js';
import { BY_ID, sectionOfScreen } from './sections.js';
import { isOn, myTabBar, switchOff, switchModule } from './sections-on.js';
import { TOP, sectionsOf } from './modules/registry.js';
import { ScreenHead, Empty } from './ui.jsx';
import { lazyScreen } from './lazy.js';
import { ConnectSocialScreen } from './SocialAccounts.jsx';
import { PlayerBar } from './PlayerBar.jsx';
import { Toast } from './toast.jsx';
import { addOpen } from './add-open.js';
import { viewing } from './pictures.js';
import { rowMenu, picked } from './rows.js';
import { panelMenu, naming } from './panel-menu.js';
import { colMenu } from './col-menu.js';
import { linkPreview } from './link-open.js';
import { HelpSheet, helpOpen, tipAsked } from './Help.jsx';
import { ClashSheet } from './Clashes.jsx';
import { goOpen } from './go.js';
import { themeOpen } from './theme-switch.js';
import { pileOpen } from './pile-open.js';
import { feedbackOpen } from './feedback-open.js';
import { feedbackHref, installed } from '@core/feedback.js';
import { lookOpen } from './look.js';
import { AddForms } from './AddForms.jsx';
import { online, updateReady, reloadNow, storageFull, warnAt } from './app-shell.js';
import { locked } from './lock.js';
import { ModuleGate, asksFor } from './ModuleLock.jsx';
import { useChangedCount } from './changed.js';
import { SPEC_MODULES } from './spec/index.js';
import { noteVisit } from './recent.js';
import { MODULES } from './modules/registry.js';

// Each screen loads when it's first opened, so the first download stays small (R10 step 0).
const FollowingScreen = lazyScreen(() => import('./screens/Following.jsx').then((m) => m.FollowingScreen));
const FollowScreen = lazyScreen(() => import('./screens/Follow.jsx').then((m) => m.FollowScreen));
const NeedsAttentionScreen = lazyScreen(() => import('./screens/NeedsAttention.jsx').then((m) => m.NeedsAttentionScreen));
const DocumentsScreen = lazyScreen(() => import('./screens/Documents.jsx').then((m) => m.DocumentsScreen), ['documents']);
const CollectionsScreen = lazyScreen(() => import('./records/collections.jsx').then((m) => m.CollectionsScreen), ['collections']);
const SetupScreen = lazyScreen(() => import('./screens/Setup.jsx').then((m) => m.SetupScreen), ['weather', 'starters']);
const PlacesScreen = lazyScreen(() => import('./screens/Places.jsx').then((m) => m.PlacesScreen), ['weather', 'civic']);
const SportsScreen = lazyScreen(() => import('./screens/Sports.jsx').then((m) => m.SportsScreen));
const SourcesOfScreen = lazyScreen(() => import('./screens/SourcesOf.jsx').then((m) => m.SourcesOfScreen));
const DownloadsScreen = lazyScreen(() => import('./screens/Downloads.jsx').then((m) => m.DownloadsScreen));
const FeedsScreen = lazyScreen(() => import('./screens/Feeds.jsx').then((m) => m.FeedsScreen));
const GardenScreen = lazyScreen(() => import('./records/garden.jsx').then((m) => m.GardenScreen), ['garden']);
const MedicalScreen = lazyScreen(() => import('./records/medical.jsx').then((m) => m.MedicalScreen), ['medical']);
const FitnessScreen = lazyScreen(() => import('./records/fitness.jsx').then((m) => m.FitnessScreen), ['fitness']);
const RecipesScreen = lazyScreen(() => import('./records/recipes.jsx').then((m) => m.RecipesScreen), ['recipes']);
const GroceriesScreen = lazyScreen(() => import('./records/groceries.jsx').then((m) => m.GroceriesScreen), ['groceries']);
const MealsScreen = lazyScreen(() => import('./records/meals.jsx').then((m) => m.MealsScreen), ['meals']);
const BudgetScreen = lazyScreen(() => import('./records/budget.jsx').then((m) => m.BudgetScreen), ['budget']);
const TaxesScreen = lazyScreen(() => import('./records/taxes.jsx').then((m) => m.TaxesScreen), ['taxes']);
const DevicesScreen = lazyScreen(() => import('./records/devices.jsx').then((m) => m.DevicesScreen), ['devices']);
const WebsitesScreen = lazyScreen(() => import('./records/websites.jsx').then((m) => m.WebsitesScreen), ['websites']);
const GiftsScreen = lazyScreen(() => import('./records/gifts.jsx').then((m) => m.GiftsScreen), ['gifts']);
const NotebookScreen = lazyScreen(() => import('./records/notebook.jsx').then((m) => m.NotebookScreen), ['notebook']);
const BooksScreen = lazyScreen(() => import('./records/books.jsx').then((m) => m.BooksScreen), ['books']);
const GamesScreen = lazyScreen(() => import('./records/games.jsx').then((m) => m.GamesScreen), ['games']);
const MusicScreen = lazyScreen(() => import('./records/music.jsx').then((m) => m.MusicScreen), ['music']);
const TripsScreen = lazyScreen(() => import('./records/trips.jsx').then((m) => m.TripsScreen), ['trips']);
const FlightsScreen = lazyScreen(() => import('./records/flights.jsx').then((m) => m.FlightsScreen), ['flights']);
const SystemsScreen = lazyScreen(() => import('./records/systems.jsx').then((m) => m.SystemsScreen), ['systems']);
const AppsScreen = lazyScreen(() => import('./records/apps.jsx').then((m) => m.AppsScreen), ['apps']);
const SourcesScreen = lazyScreen(() => import('./records/sources.jsx').then((m) => m.SourcesScreen), ['sources']);
const MicrobesScreen = lazyScreen(() => import('./records/microbes.jsx').then((m) => m.MicrobesScreen), ['microbes']);
const FungiScreen = lazyScreen(() => import('./records/fungi.jsx').then((m) => m.FungiScreen), ['fungi']);
const FloraScreen = lazyScreen(() => import('./records/flora.jsx').then((m) => m.FloraScreen), ['flora']);
const FaunaScreen = lazyScreen(() => import('./records/fauna.jsx').then((m) => m.FaunaScreen), ['fauna']);
const AttractionsScreen = lazyScreen(() => import('./records/attractions.jsx').then((m) => m.AttractionsScreen), ['attractions']);
const HeritageScreen = lazyScreen(() => import('./records/heritage.jsx').then((m) => m.HeritageScreen), ['heritage']);
const LocalsScreen = lazyScreen(() => import('./records/locals.jsx').then((m) => m.LocalsScreen), ['locals']);
const RegulationsScreen = lazyScreen(() => import('./records/regulations.jsx').then((m) => m.RegulationsScreen), ['regulations']);
const TheaterScreen = lazyScreen(() => import('./records/theater.jsx').then((m) => m.TheaterScreen), ['theater']);
const TelevisionScreen = lazyScreen(() => import('./records/television.jsx').then((m) => m.TelevisionScreen), ['television']);
const StandupScreen = lazyScreen(() => import('./records/standup.jsx').then((m) => m.StandupScreen), ['standup']);
const RadioScreen = lazyScreen(() => import('./records/radio.jsx').then((m) => m.RadioScreen), ['radio']);
const MoviesScreen = lazyScreen(() => import('./records/movies.jsx').then((m) => m.MoviesScreen), ['movies']);
const KnowledgeScreen = lazyScreen(() => import('./records/knowledge.jsx').then((m) => m.KnowledgeScreen), ['knowledge']);
const ElectionsScreen = lazyScreen(() => import('./records/elections.jsx').then((m) => m.ElectionsScreen), ['elections']);
const LawsScreen = lazyScreen(() => import('./records/laws.jsx').then((m) => m.LawsScreen), ['laws']);
const InstitutionsScreen = lazyScreen(() => import('./records/institutions.jsx').then((m) => m.InstitutionsScreen), ['institutions']);
const MentalScreen = lazyScreen(() => import('./records/mental.jsx').then((m) => m.MentalScreen), ['mental']);
const HygieneScreen = lazyScreen(() => import('./records/hygiene.jsx').then((m) => m.HygieneScreen), ['hygiene']);
const DentalScreen = lazyScreen(() => import('./records/dental.jsx').then((m) => m.DentalScreen), ['dental']);
const BeveragesScreen = lazyScreen(() => import('./records/beverages.jsx').then((m) => m.BeveragesScreen), ['beverages']);
const SnacksScreen = lazyScreen(() => import('./records/snacks.jsx').then((m) => m.SnacksScreen), ['snacks']);
const SidesScreen = lazyScreen(() => import('./records/sides.jsx').then((m) => m.SidesScreen), ['sides']);
const NutritionScreen = lazyScreen(() => import('./records/nutrition.jsx').then((m) => m.NutritionScreen), ['nutrition']);
const LiabilitiesScreen = lazyScreen(() => import('./records/liabilities.jsx').then((m) => m.LiabilitiesScreen), ['liabilities']);
const IncomeScreen = lazyScreen(() => import('./records/income.jsx').then((m) => m.IncomeScreen), ['income']);
const FreestuffScreen = lazyScreen(() => import('./records/freestuff.jsx').then((m) => m.FreestuffScreen), ['freestuff']);
const CreditScreen = lazyScreen(() => import('./records/credit.jsx').then((m) => m.CreditScreen), ['credit']);
const GoalsScreen = lazyScreen(() => import('./records/goals.jsx').then((m) => m.GoalsScreen), ['goals']);
const RestaurantsScreen = lazyScreen(() => import('./records/restaurants.jsx').then((m) => m.RestaurantsScreen), ['restaurants']);
const InvestmentsScreen = lazyScreen(() => import('./records/investments.jsx').then((m) => m.InvestmentsScreen), ['investments']);
const InsuranceScreen = lazyScreen(() => import('./records/insurance.jsx').then((m) => m.InsuranceScreen), ['insurance']);
const NetworkScreen = lazyScreen(() => import('./records/network.jsx').then((m) => m.NetworkScreen), ['network']);
const PetsScreen = lazyScreen(() => import('./records/pets.jsx').then((m) => m.PetsScreen), ['pets']);
// The in-depth design's new modules (app/spec): one screen for all of them; each loads its own words.
const SpecScreen = lazyScreen(() => import('./spec/SpecScreen.jsx').then((m) => m.SpecScreen));
const SPEC_IDS = new Set(SPEC_MODULES.map((m) => m.sid));
const UpdatesScreen = lazyScreen(() => import('./screens/Updates.jsx').then((m) => m.UpdatesScreen), ['updates']);
const CivicScreen = lazyScreen(() => import('./screens/Civic.jsx').then((m) => m.CivicScreen), ['civic']);
const RecallsScreen = lazyScreen(() => import('./screens/Recalls.jsx').then((m) => m.RecallsScreen), ['recalls']);
const VehiclesScreen = lazyScreen(() => import('./screens/Vehicles.jsx').then((m) => m.VehiclesScreen), ['vehicles']);
const BillsScreen = lazyScreen(() => import('./screens/Bills.jsx').then((m) => m.BillsScreen), ['bills']);
const ContactsScreen = lazyScreen(() => import('./screens/Contacts.jsx').then((m) => m.ContactsScreen), ['contacts']);
const CoursesScreen = lazyScreen(() => import('./records/courses.jsx').then((m) => m.CoursesScreen), ['courses']);
const SchoolsScreen = lazyScreen(() => import('./records/schools.jsx').then((m) => m.SchoolsScreen), ['schools']);
const ResumeScreen = lazyScreen(() => import('./records/resume.jsx').then((m) => m.ResumeScreen), ['resume']);
const ResumePrintScreen = lazyScreen(() => import('./records/ResumePrint.jsx').then((m) => m.ResumePrintScreen), ['resume']);
const ListsScreen = lazyScreen(() => import('./screens/Lists.jsx').then((m) => m.ListsScreen), ['lists']);
const ProductsScreen = lazyScreen(() => import('./screens/Products.jsx').then((m) => m.ProductsScreen), ['products']);
const JobsScreen = lazyScreen(() => import('./records/jobs.jsx').then((m) => m.JobsScreen), ['jobs', 'resume']);
const WeatherScreen = lazyScreen(() => import('./screens/Weather.jsx').then((m) => m.WeatherScreen), ['weather', 'watches']);
const WatchesScreen = lazyScreen(() => import('./screens/Watches.jsx').then((m) => m.WatchesScreen), ['watches']);
const TrashScreen = lazyScreen(() => import('./screens/Trash.jsx').then((m) => m.TrashScreen));
const SettingsScreen = lazyScreen(() => import('./screens/Settings.jsx').then((m) => m.SettingsScreen), ['settings', 'imports', 'takeout', 'switching', 'services']);
const ConnectDoneScreen = lazyScreen(() => import('./SyncSettings.jsx').then((m) => m.ConnectDoneScreen));
const BringScreen = lazyScreen(() => import('./screens/Bring.jsx').then((m) => m.BringScreen), ['imports', 'switching']);
const ArticlesScreen = lazyScreen(() => import('./screens/Articles.jsx').then((m) => m.ArticlesScreen));
const ReaderScreen = lazyScreen(() => import('./screens/Reader.jsx').then((m) => m.ReaderScreen));
const SourceScreen = lazyScreen(() => import('./screens/Source.jsx').then((m) => m.SourceScreen), ['source']);
const PodcastsScreen = lazyScreen(() => import('./screens/Podcasts.jsx').then((m) => m.PodcastsScreen));
const EpisodeScreen = lazyScreen(() => import('./screens/Podcasts.jsx').then((m) => m.EpisodeScreen));
const PlayerScreen = lazyScreen(() => import('./screens/Player.jsx').then((m) => m.PlayerScreen));
const VideosScreen = lazyScreen(() => import('./screens/Videos.jsx').then((m) => m.VideosScreen));
const VideoScreen = lazyScreen(() => import('./screens/Videos.jsx').then((m) => m.VideoScreen));
const EventsScreen = lazyScreen(() => import('./screens/Events.jsx').then((m) => m.EventsScreen));
const EventScreen = lazyScreen(() => import('./screens/Event.jsx').then((m) => m.EventScreen));
const ForumsScreen = lazyScreen(() => import('./screens/Forums.jsx').then((m) => m.ForumsScreen));
const ThreadScreen = lazyScreen(() => import('./screens/Thread.jsx').then((m) => m.ThreadScreen));
const PostScreen = lazyScreen(() => import('./screens/Post.jsx').then((m) => m.PostScreen), ['social']);
const TasksScreen = lazyScreen(() => import('./screens/Tasks.jsx').then((m) => m.TasksScreen), ['imports', 'switching']);
const TaskScreen = lazyScreen(() => import('./screens/Task.jsx').then((m) => m.TaskScreen));
const ProjectsScreen = lazyScreen(() => import('./screens/Projects.jsx').then((m) => m.ProjectsScreen));
const SavedScreen = lazyScreen(() => import('./screens/Saved.jsx').then((m) => m.SavedScreen), ['imports']);
const SavedGroupScreen = lazyScreen(() => import('./screens/SavedGroup.jsx').then((m) => m.SavedGroupScreen));
const NotesScreen = lazyScreen(() => import('./screens/Notes.jsx').then((m) => m.NotesScreen));
const ShareScreen = lazyScreen(() => import('./screens/Share.jsx').then((m) => m.ShareScreen));
const ChangedScreen = lazyScreen(() => import('./screens/Changed.jsx').then((m) => m.ChangedScreen), ['modules', 'watches', 'jobs']);
const ModulesScreen = lazyScreen(() => import('./screens/Modules.jsx').then((m) => m.ModulesScreen), ['modules']);
const ModuleScreen = lazyScreen(() => import('./screens/Modules.jsx').then((m) => m.ModuleScreen), ['modules']);
const HomeScreen = lazyScreen(() => import('./screens/Home.jsx').then((m) => m.HomeScreen), ['modules', 'jobs']);
const CarScreen = lazyScreen(() => import('./screens/Home.jsx').then((m) => m.CarScreen));
const JournalScreen = lazyScreen(() => import('./screens/Journal.jsx').then((m) => m.JournalScreen), ['imports', 'switching']);
const JournalEntryScreen = lazyScreen(() => import('./screens/JournalEntry.jsx').then((m) => m.JournalEntryScreen));
const PeopleScreen = lazyScreen(() => import('./screens/People.jsx').then((m) => m.PeopleScreen));
const PersonScreen = lazyScreen(() => import('./screens/People.jsx').then((m) => m.PersonScreen));
const ContextPanel = lazyScreen(() => import('./Context.jsx').then((m) => m.ContextPanel));
const SearchScreen = lazyScreen(() => import('./screens/Search.jsx').then((m) => m.SearchScreen));
const ProjectScreen = lazyScreen(() => import('./screens/Project.jsx').then((m) => m.ProjectScreen));
const SocialScreen = lazyScreen(() => import('./screens/Social.jsx').then((m) => m.SocialScreen), ['social']);
const TaxonomyScreen = lazyScreen(() => import('./screens/Taxonomy.jsx').then((m) => m.TaxonomyScreen));

/** The name of the screen showing, for the phone's header and the page's title. */
export function screenName(/** @type {import('./router.js').Route} */ r) {
  if (r.screen === 'section' || r.screen === 'source' || r.screen === 'item') return t(`frame.section.${r.path.split('/')[1]}`);
  if (BY_ID[r.screen]) return t(`frame.section.${r.screen}`);
  if (r.screen === 'notFound') return t('frame.notFound.title');
  return t(`frame.screen.${r.screen}`);
}

/** The screens that are a level down from one in the bottom bar or More, so the header offers Back. */
const NESTED = new Set(['project', 'task', 'journalEntry', 'journalDay', 'savedNotes', 'source', 'item', 'person', 'player', 'queue']);

/** A screen not built yet: its name and where it will come from. */
function Soon() {
  const name = screenName(route.value);
  return (
    <div class="fr-screen">
      <h1 class="screen-title fr-screen__title" id="fr-title" tabIndex={-1}>{name}</h1>
      <p class="fr-soon">{route.value.screen === 'notFound' ? t('frame.notFound.text') : t('frame.soon')}</p>
      {/* An address that leads nowhere (a link mistyped, an old bookmark) has a way on. */}
      {route.value.screen === 'notFound' && (
        <p class="fr-toolbar">
          <a class="fr-btn" href={href('/home')}>{t('frame.notFound.home')}</a>
          <a class="fr-btn fr-btn--quiet" href={href('/search')}>{t('frame.notFound.search')}</a>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { helpOpen.value = true; }}>{t('frame.help.entry')}</button>
        </p>
      )}
    </div>
  );
}

/** Clear the pile: its sheet loads the first time it's opened (app/Pile.jsx). */
function PileMount() {
  const [Sheet, setSheet] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (pileOpen.value && !Sheet) import('./Pile.jsx').then((m) => setSheet(() => m.PileSheet)).catch((e) => { console.warn('Clear the pile:', e?.message ?? String(e)); pileOpen.value = null; });
  }, [pileOpen.value]);
  return Sheet ? <Sheet /> : null;
}

/** Send feedback: its sheet loads the first time it's opened (app/FeedbackSheet.jsx). */
function FeedbackMount() {
  const [Sheet, setSheet] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (feedbackOpen.value && !Sheet) import('./FeedbackSheet.jsx').then((m) => setSheet(() => m.FeedbackSheet)).catch((e) => {
      // Offline before the sheet was kept: the email from the person's own email app, as before.
      console.warn('Send feedback:', e?.message ?? String(e));
      const screen = feedbackOpen.value?.screen ?? location.pathname;
      feedbackOpen.value = null;
      location.href = feedbackHref({ screen, installed: installed() });
    });
  }, [feedbackOpen.value]);
  return Sheet ? <Sheet /> : null;
}

/** Look again: its sheet loads the first time it's opened (app/LookAgain.jsx). */
function LookMount() {
  const [Sheet, setSheet] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (lookOpen.value && !Sheet) import('./LookAgain.jsx').then((m) => setSheet(() => m.LookSheet)).catch((e) => { console.warn('Look again:', e?.message ?? String(e)); lookOpen.value = false; });
  }, [lookOpen.value]);
  return Sheet ? <Sheet /> : null;
}

/** More, on a phone: the panel's three tabs and the status line. */
/** Go anywhere: its sheet loads the first time it's opened (app/GoAnywhere.jsx). */
/** The theme switcher: loads the first time it opens (app/ThemeSwitcher.jsx; December 20). */
function ThemeMount() {
  const [Sheet, setSheet] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (themeOpen.value && !Sheet) import('./ThemeSwitcher.jsx').then((m) => setSheet(() => m.ThemeSheet)).catch((e) => { console.warn('Themes:', e?.message ?? String(e)); themeOpen.value = false; });
  }, [themeOpen.value]);
  return Sheet ? <Sheet /> : null;
}

function GoMount() {
  const [Sheet, setSheet] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (goOpen.value && !Sheet) import('./GoAnywhere.jsx').then((m) => setSheet(() => m.GoSheet)).catch((e) => { console.warn('Go anywhere:', e?.message ?? String(e)); goOpen.value = false; });
  }, [goOpen.value]);
  return Sheet ? <Sheet /> : null;
}

/** Add (Follow anything): the sheet and its finders load the first time it opens, so they stay out of the first download (modules redesign, December 15). */
function AddMount() {
  const [Sheet, setSheet] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (addOpen.value && !Sheet) import('./Add.jsx').then((m) => setSheet(() => m.AddSheet)).catch((e) => { console.warn('Add:', e?.message ?? String(e)); addOpen.value = null; });
  }, [addOpen.value]);
  return Sheet ? <Sheet /> : null;
}

/** A picture seen whole: the viewer loads the first time one is opened (app/PictureViewer.jsx, round 14). */
function PictureMount() {
  const [Viewer, setViewer] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (viewing.value && !Viewer) import('./PictureViewer.jsx').then((m) => setViewer(() => m.PictureViewer)).catch((e) => { console.warn('Pictures:', e?.message ?? String(e)); viewing.value = null; });
  }, [viewing.value]);
  return Viewer && viewing.value ? <Viewer /> : null;
}

/** A row's menu and the bar for picked rows: they load the first time either is needed (app/RowMenu.jsx, round 15). */
function RowsMount() {
  const [parts, setParts] = useState(/** @type {any} */ (null));
  const wanted = Boolean(rowMenu.value) || picked.value.length > 0;
  useEffect(() => {
    if (wanted && !parts) import('./RowMenu.jsx').then((m) => setParts(() => m)).catch((e) => { console.warn('Rows:', e?.message ?? String(e)); rowMenu.value = null; });
  }, [wanted]);
  if (!parts) return null;
  const { RowMenu, PickedBar } = parts;
  return <><PickedBar /><RowMenu /></>;
}

/** A column header's menu, loaded the first time one opens (app/ColumnMenu.jsx; 0.6.4). */
function ColumnMenuMount() {
  const [parts, setParts] = useState(/** @type {any} */ (null));
  const wanted = Boolean(colMenu.value);
  useEffect(() => {
    if (wanted && !parts) import('./ColumnMenu.jsx').then((m) => setParts(() => m)).catch((e) => { console.warn('Menu:', e?.message ?? String(e)); colMenu.value = null; });
  }, [wanted]);
  if (!parts) return null;
  const { ColumnMenu } = parts;
  return <ColumnMenu />;
}

/** Seymour's preview of a link, loaded the first time one opens (app/LinkPreview.jsx; 0.14.3). */
function LinkPreviewMount() {
  const [parts, setParts] = useState(/** @type {any} */ (null));
  const wanted = Boolean(linkPreview.value);
  useEffect(() => {
    if (wanted && !parts) import('./LinkPreview.jsx').then((m) => setParts(() => m)).catch((e) => { console.warn('Preview:', e?.message ?? String(e)); linkPreview.value = null; });
  }, [wanted]);
  if (!parts) return null;
  const { LinkPreview } = parts;
  return <LinkPreview />;
}

/** The panel's menus and the name sheet, loaded the first time either is needed (app/PanelMenu.jsx, round 18). */
function PanelMenuMount() {
  const [parts, setParts] = useState(/** @type {any} */ (null));
  const wanted = Boolean(panelMenu.value) || Boolean(naming.value);
  useEffect(() => {
    if (wanted && !parts) import('./PanelMenu.jsx').then((m) => setParts(() => m)).catch((e) => { console.warn('Menu:', e?.message ?? String(e)); panelMenu.value = null; naming.value?.done(null); });
  }, [wanted]);
  if (!parts) return null;
  const { PanelMenu, NameSheet } = parts;
  return <><PanelMenu /><NameSheet /></>;
}

/** Tips (app/Tips.jsx): loaded a moment after the app opens while they're on, or when the ? sheet asks for one. */
function TipsMount() {
  const [Tips, setTips] = useState(/** @type {any} */ (null));
  const wanted = (loaded.value && pref('help.tips') !== false) || tipAsked.value > 0;
  useEffect(() => {
    if (!wanted || Tips) return;
    const timer = setTimeout(() => import('./Tips.jsx').then((m) => setTips(() => m.Tips), (e) => console.warn('Tips:', e?.message ?? String(e))), tipAsked.value ? 0 : 1500);
    return () => clearTimeout(timer);
  }, [wanted]);
  // Setup is its own first run: no tips over it (they come after).
  return Tips && route.value.screen !== 'setup' ? <Tips /> : null;
}

function MoreScreen() {
  return (
    <div class="fr-screen fr-more">
      <h1 class="sy-visually-hidden" id="fr-title">{t('frame.screen.more')}</h1>
      <button type="button" class="fr-btn fr-go-btn" onClick={() => { goOpen.value = true; }}><Icon name="search" />{t('frame.go.find')}</button>
      <PanelTabs where="more" />
      <div class="fr-rule" role="presentation" />
      <StatusLine />
    </div>
  );
}

/** /feedback, from a help or policy page: Home underneath, with Send feedback's form open (Adam: the web form is the way to reach him). */
function FeedbackRoute() {
  useEffect(() => { navigate('/home', { replace: true }); feedbackOpen.value = { screen: '/feedback' }; }, []);
  return null;
}

/** A section switched off (Modules): what's in it is kept; one tap brings back its module, views and all. @param {{ id: string }} props */
function SectionOff({ id }) {
  const name = t(`frame.section.${id}`);
  const mod = TOP.find((m) => sectionsOf(m).includes(id));
  const on = () => (mod ? switchModule(sectionsOf(mod), t(`frame.section.${mod.section}`), true) : switchOff(id, true));
  return (
    <div class="fr-screen">
      <ScreenHead title={name} />
      <Empty title={t('frame.off.title', { name })} text={t('frame.off.text')}>
        <button type="button" class="fr-btn fr-btn--primary" onClick={on}>{t('frame.off.on')}</button>
        {' '}<a class="fr-btn" href={href('/modules')}>{t('frame.off.choose')}</a>
      </Empty>
    </div>
  );
}

function Screen() {
  const off = sectionOfScreen(route.value.screen, route.value.params);
  // Until the library's settings are read, a section that starts off can't be told apart from one you turned on:
  // wait (a blank moment) rather than say "switched off", whose Switch it on would then write a list missing the others.
  if (off && !isOn(off)) return loaded.value ? <SectionOff id={off} /> : <div class="fr-screen" aria-busy="true" />;
  // A module that asks for the passcode again (app/ModuleLock.jsx): the sensitive ones always, others you chose.
  const screen = <ScreenOf />;
  return off && asksFor(off) ? <ModuleGate key={off} sid={off}>{screen}</ModuleGate> : screen;
}

function ScreenOf() {
  switch (route.value.screen) {
    case 'feedback': return <FeedbackRoute />;
    case 'more': return <MoreScreen />;
    case 'following': return <FollowingScreen />;
    case 'needsAttention': return <NeedsAttentionScreen />;
    case 'trash': return <TrashScreen />;
    case 'watches': return <WatchesScreen />;
    case 'changed': return <ChangedScreen />;
    case 'modules': return <ModulesScreen />;
    case 'module': return <ModuleScreen key={route.value.params.id} />;
    case 'settings': return <SettingsScreen />;
    case 'bring': return <BringScreen />;
    case 'connectSocial': return <ConnectSocialScreen />;
    case 'connectDone': return <ConnectDoneScreen />;
    case 'tasks': return <TasksScreen />;
    case 'task': return <TaskScreen />;
    case 'projects': return <ProjectsScreen />;
    case 'savedNotes': return <NotesScreen />;
    case 'search': return <SearchScreen />;
    case 'follow': return <FollowScreen />;
    case 'journal': case 'journalDay': return <JournalScreen key={route.value.params.day ?? ''} />;
    case 'weather': return <WeatherScreen key={route.value.params.id ?? ''} />;
    case 'jobs': return <JobsScreen />;
    case 'products': return <ProductsScreen />;
    case 'lists': return <ListsScreen />;
    case 'resume': return <ResumeScreen />;
    case 'resumePrint': return <ResumePrintScreen />;
    case 'schools': return <SchoolsScreen />;
    case 'courses': return <CoursesScreen />;
    case 'contacts': return <ContactsScreen />;
    case 'bills': return <BillsScreen />;
    case 'vehicles': return <VehiclesScreen />;
    case 'recalls': return <RecallsScreen />;
    case 'civic': return <CivicScreen />;
    case 'updates': return <UpdatesScreen />;
    case 'pets': return <PetsScreen />;
    case 'network': return <NetworkScreen />;
    case 'insurance': return <InsuranceScreen />;
    case 'investments': return <InvestmentsScreen />;
    case 'restaurants': return <RestaurantsScreen />;
    case 'goals': return <GoalsScreen />;
    case 'credit': return <CreditScreen />;
    case 'freestuff': return <FreestuffScreen />;
    case 'income': return <IncomeScreen />;
    case 'liabilities': return <LiabilitiesScreen />;
    case 'nutrition': return <NutritionScreen />;
    case 'sides': return <SidesScreen />;
    case 'snacks': return <SnacksScreen />;
    case 'beverages': return <BeveragesScreen />;
    case 'dental': return <DentalScreen />;
    case 'hygiene': return <HygieneScreen />;
    case 'mental': return <MentalScreen />;
    case 'institutions': return <InstitutionsScreen />;
    case 'laws': return <LawsScreen />;
    case 'elections': return <ElectionsScreen />;
    case 'knowledge': return <KnowledgeScreen />;
    case 'movies': return <MoviesScreen />;
    case 'radio': return <RadioScreen />;
    case 'standup': return <StandupScreen />;
    case 'television': return <TelevisionScreen />;
    case 'theater': return <TheaterScreen />;
    case 'regulations': return <RegulationsScreen />;
    case 'locals': return <LocalsScreen />;
    case 'heritage': return <HeritageScreen />;
    case 'attractions': return <AttractionsScreen />;
    case 'fauna': return <FaunaScreen />;
    case 'flora': return <FloraScreen />;
    case 'fungi': return <FungiScreen />;
    case 'microbes': return <MicrobesScreen />;
    case 'sources': return <SourcesScreen />;
    case 'apps': return <AppsScreen />;
    case 'systems': return <SystemsScreen />;
    case 'flights': return <FlightsScreen />;
    case 'trips': return <TripsScreen />;
    case 'music': return <MusicScreen />;
    case 'games': return <GamesScreen />;
    case 'books': return <BooksScreen />;
    case 'notebook': return <NotebookScreen />;
    case 'gifts': return <GiftsScreen />;
    case 'websites': return <WebsitesScreen />;
    case 'devices': return <DevicesScreen />;
    case 'taxes': return <TaxesScreen />;
    case 'budget': return <BudgetScreen />;
    case 'meals': return <MealsScreen />;
    case 'groceries': return <GroceriesScreen />;
    case 'recipes': return <RecipesScreen />;
    case 'fitness': return <FitnessScreen />;
    case 'medical': return <MedicalScreen />;
    case 'garden': return <GardenScreen />;
    case 'collections': return <CollectionsScreen />;
    case 'feeds': return <FeedsScreen />;
    case 'setup': return <SetupScreen />;
    case 'podcastShows': case 'eventCalendars': return <SourcesOfScreen key={route.value.screen} />;
    case 'podcastDownloads': return <DownloadsScreen />;
    case 'sports': return <SportsScreen />;
    case 'places': return <PlacesScreen key={route.value.params.id ?? ''} />;
    case 'documents': return <DocumentsScreen key={route.value.params.tab ?? ''} />;
    case 'journalEntry': return <JournalEntryScreen key={route.value.params.id} />;
    case 'people': return <PeopleScreen />;
    case 'person': return <PersonScreen />;
    case 'home': return <HomeScreen />;
    case 'car': return <CarScreen />;
    case 'category': case 'tag': case 'unfiled': return <TaxonomyScreen key={route.value.path} />;
    case 'share': return <ShareScreen key={route.value.query.toString()} />;
    case 'saved': return route.value.params.tag || route.value.params.cat ? <SavedGroupScreen /> : <SavedScreen />;
    case 'project': return <ProjectScreen />;
    case 'section': {
      const sec = route.value.params.section;
      return sec === 'articles' ? <ArticlesScreen /> : sec === 'podcasts' ? <PodcastsScreen /> : sec === 'videos' ? <VideosScreen /> : sec === 'events' ? <EventsScreen /> : sec === 'forums' ? <ForumsScreen /> : sec === 'social' ? <SocialScreen /> : <Soon />;
    }
    case 'player': case 'queue': return <PlayerScreen />;
    case 'source': return <SourceScreen />;
    case 'item': {
      const sec = route.value.params.section;
      const page = sec === 'articles' ? <ReaderScreen /> : sec === 'podcasts' ? <EpisodeScreen /> : sec === 'videos' ? <VideoScreen /> : sec === 'events' ? <EventScreen /> : sec === 'forums' ? <ThreadScreen /> : sec === 'social' ? <PostScreen /> : <Soon />;
      // Every item has its Context: beside it on a wide screen, behind a button otherwise.
      return <div class="fr-withctx"><ContextPanel key={route.value.params.id} itemKey={route.value.params.id} />{page}</div>;
    }
    default: return SPEC_IDS.has(route.value.screen) ? <SpecScreen id={route.value.screen} /> : <Soon />;
  }
}

/** Which of the bottom bar's tabs a path is under, or null for More's. @param {string} path @param {string[]} tabs */
export function tabOf(path, tabs) {
  const first = path.split('/')[1] ?? '';
  return tabs.find((id) => id === first) ?? null;
}

/** A bar tab's count: a module's own and its views' (Inbox counts Articles, Forums and Social). @param {string} id @param {Record<string, number>} counts */
function barCount(id, counts) {
  const m = MODULES.find((x) => x.section === id && !x.partOf);
  if (!m) return counts[id] ?? 0;
  return [id, ...MODULES.filter((x) => x.partOf === m.id && x.section !== 'saved' && x.section !== 'projects').map((x) => x.section)].reduce((a, s) => a + (counts[/** @type {string} */ (s)] ?? 0), 0);
}

/** A bottom-bar label: a short one where the full name would wrap on a phone (What changed: Changes). @param {string} id */
function bar(id) {
  const key = `frame.tabbar.short.${id}`;
  const words = t(key);
  return words === key ? t(`frame.section.${id}`) : words;
}

/** The phone's bottom bar: Today, Inbox, Tasks, What changed and More (layout pass, December 20; was Today, Search, What changed, Modules). */
function TabBar() {
  const { now, todayEnd } = clock();
  const counts = Object.fromEntries(/** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []).map((r) => [r.section, r.count]));
  const here = route.value.screen;
  // The tab you're under: a task or a tag in Saved lights Tasks or Saved, not More (December 10).
  const under = tabOf(route.value.path, myTabBar());
  const changed = useChangedCount();
  return (
    <nav class="fr-tabbar" aria-label={t('frame.tabbar.label')}>
      {myTabBar().map((id) => (
        <a key={id} href={href(`/${id}`)} aria-current={here === id ? 'page' : under === id ? 'true' : undefined}>
          <Icon name={id} />
          <span>{bar(id)}</span>
          <Count n={id === 'changed' ? changed : barCount(id, counts)} what={t(`frame.count.${id}`)} />
        </a>
      ))}
      <a href={href('/more')} aria-current={here === 'more' ? 'page' : !under ? 'true' : undefined}>
        <Icon name="more" />
        <span>{t('frame.tabbar.more')}</span>
      </a>
    </nav>
  );
}


/** Offline, or a new version waiting for Reload: one line above every screen. */
function AppNotice() {
  if (updateReady.value) {
    return (
      <div class="fr-appnote" role="status">
        <span>{t('frame.app.update')}</span>
        <button type="button" class="fr-btn fr-btn--primary" onClick={reloadNow}>{t('frame.app.reload')}</button>
        <a class="fr-btn fr-btn--quiet" href="/help/whats-new" target="_blank" rel="noopener">{t('frame.about.whatsNew')}</a>
      </div>
    );
  }
  // No library at all: a browser (or a private window) without the storage it needs. Said
  // first, since nothing else on the screen can work.
  const lib = library.state.value;
  if (!lib.open && lib.slow && !lib.error) {
    return (
      <div class="fr-appnote fr-appnote--off" role="status">
        <Icon name="warn" /><span>{t('frame.app.slowLibrary')}</span>
        <button type="button" class="fr-btn" onClick={() => location.reload()}>{t('frame.app.reload')}</button>
      </div>
    );
  }
  if (!lib.open && lib.error) {
    return (
      <div class="fr-appnote fr-appnote--off" role="alert">
        <Icon name="warn" /><span><strong>{t('frame.app.noLibrary')}</strong> {t('frame.app.noLibraryWhy')}</span>
      </div>
    );
  }
  if (!online.value) return <div class="fr-appnote fr-appnote--off" role="status"><Icon name="warn" /><span>{t('frame.app.offline')}</span></div>;
  // A query that failed: the screen may look empty when it isn't. Reload usually clears it;
  // if not, Send feedback (in the ? sheet) says which screen.
  if (Object.keys(queryTrouble.value).length) {
    return (
      <div class="fr-appnote fr-appnote--off" role="alert">
        <Icon name="warn" /><span>{t('frame.app.queryTrouble')}</span>
        <button type="button" class="fr-btn" onClick={() => location.reload()}>{t('frame.app.reload')}</button>
      </div>
    );
  }
  const full = storageFull.value;
  if (full != null && full >= warnAt(pref('storage.warnAt'))) {
    return (
      <div class="fr-appnote fr-appnote--off" role="status">
        <Icon name="warn" /><span>{t('frame.app.storageLow', { n: Math.round(full * 100) })}</span>
        <a class="fr-btn" href={href('/settings/storage')}>{t('frame.app.storageLook')}</a>
      </div>
    );
  }
  // Pausing history (0.19; Settings, Privacy): said on every screen while it's on, with Resume.
  if (pref('privacy.pauseHistory')) {
    return (
      <div class="fr-appnote" role="status">
        <Icon name="pause" /><span>{t('frame.app.historyPaused')}</span>
        <button type="button" class="fr-btn" onClick={() => setPref('privacy.pauseHistory', false)}>{t('frame.app.historyResume')}</button>
      </div>
    );
  }
  return null;
}

export function Frame() {
  const r = route.value;
  const name = screenName(r);
  // While it's locked, the tab's title says only Seymour (0.19).
  const isLocked = locked.value;
  useEffect(() => { document.title = isLocked ? t('frame.brand') : t('frame.pageTitle', { name }); }, [name, isLocked]);
  // A new screen starts at its top, and focus moves to its title for a screen reader.
  useEffect(() => {
    const main = document.getElementById('fr-main');
    main?.scrollTo(0, 0);
    const title = document.getElementById('fr-title');
    if (title && document.activeElement && !document.activeElement.closest('.fr-panel, .fr-tabbar, .fr-more')) title.focus({ preventScroll: true });
    // The module you're in, for Opened lately (Go anywhere and the panel).
    const s = sectionOfScreen(r.screen, r.params) ?? r.path.split('/')[1] ?? '';
    if (MODULES.some((m) => m.section === s)) noteVisit(s);
  }, [r.path]);
  const collapsed = !!pref('panel.collapsed');
  return (
    <div class={`fr ${collapsed ? 'fr--collapsed' : ''} ${r.screen === 'player' ? 'fr--player' : ''}`} style={{ '--fr-nav-w': `${collapsed ? 64 : pref('panel.width')}px` }}>
      <a class="fr-skip" href="#fr-main">{t('frame.skip')}</a>
      <Panel />
      <header class="fr-header">
        {NESTED.has(r.screen) && (
          <button type="button" class="fr-iconbtn" aria-label={t('frame.back')} onClick={() => history.back()}><Icon name="back" /></button>
        )}
        <p class="fr-header__title" aria-hidden="true">{r.screen === 'more' ? t('frame.brand') : name}</p>
        {/* Find anything (Go anywhere): modules, tabs, settings, and a search of your library as its last line (layout pass, December 20). */}
        {r.screen !== 'search' && <button type="button" class="fr-iconbtn" aria-label={t('frame.go.find')} onClick={() => { goOpen.value = true; }}><Icon name="search" /></button>}
        {/* On a section's screen, its own Add, which the screen's head leaves to this one on a phone (polish pass, November 23). */}
        <button type="button" class="fr-iconbtn" aria-label={t(r.screen === 'section' && r.params.section ? 'frame.add.title' : 'frame.add.anything')} onClick={() => { addOpen.value = r.screen === 'section' && r.params.section ? { section: r.params.section } : {}; }}><Icon name="plus" /></button>
        {/* The theme switcher, one tap away (December 20). */}
        <button type="button" class="fr-iconbtn" aria-label={t('frame.go.theme')} aria-expanded={themeOpen.value} onClick={() => { themeOpen.value = !themeOpen.value; }}><Icon name="palette" /></button>
        {/* Help with this screen, one tap away on every screen of a phone (Adam's review, December 3). */}
        <button type="button" class="fr-iconbtn fr-help" aria-label={t('frame.help.title')} onClick={() => { helpOpen.value = true; }}><span aria-hidden="true">?</span></button>
      </header>
      <main class="fr-main" id="fr-main" tabIndex={-1}>
        <DemoBanner />
        <AppNotice />
        <Screen key={formatsShown.value} />
      </main>
      <PlayerBar />
      <TabBar />
      <AddMount />
      <HelpSheet />
      <ClashSheet />
      <GoMount />
      <ThemeMount />
      <PictureMount />
      <RowsMount />
      <PanelMenuMount />
      <LinkPreviewMount />
      <ColumnMenuMount />
      <PileMount />
      <FeedbackMount />
      <LookMount />
      <AddForms />
      <TipsMount />
      <Toast />
    </div>
  );
}
