// Regression tests for search/price cleaning in index.html.
// Run with: node test_search_cleaning.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = html.split("<script>\n'use strict';")[1].split('</script>')[0];
assert.ok(script, 'main script not found');

class FakeElement {
  constructor() {
    this.innerHTML = ''; this.textContent = ''; this.value = '';
    this.style = {}; this.dataset = {};
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  focus() {}
  setSelectionRange() {}
  scrollIntoView() {}
  remove() {}
}
const elements = new Map();
const storage = new Map([['skincareSpesa', JSON.stringify({items:{x:{qty:1,history:[{at:'2026-12-31',prezzo:10}] }},homeDismissedOn:'2026-12-31'})]]);
const context = {
  console, setTimeout, clearTimeout, performance, URL, Date, Math, JSON, AbortController,
  localStorage: {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
  },
  document: {
    body: new FakeElement(),
    getElementById: id => {
      if (!elements.has(id)) elements.set(id, new FakeElement());
      return elements.get(id);
    },
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: () => new FakeElement(),
  },
  navigator: {},
  indexedDB: { open() { throw new Error('not available in tests'); } },
};
context.window = context;
context.globalThis = context;
vm.createContext(context);
vm.runInContext(`'use strict';${script}
;globalThis.__api = { parseMl, cleanBrand, classifyProduct, normalizeOffer,
  relevance, dedupeOffers, groupOffers, suitability, queryCategory,
  isAvailableOffer, offerTotal, passaggiLabel, completatiLabel,
  routineScore, routineScoreParts, routineScoreNote, routinePositionLabel,
  groupActionButtons, inCollectionProduct, inWishlistProduct,
  skinType, proposeRoutine, finishProductState, onboardingVisibility,
  hasExistingData, isDueOn, daysLabel, toggleSkip, moveInList, dayKept,
  dueRoutineProducts, activeRoutineProducts, avoidMatches,
  exampleWeek, normalizePlannedActives, collectActiveEntries, detectActiveConflicts,
  rampPhase, rampPlan, rampDaysForDate, entryDueOn, entryDaysOn, weekDates,
  linkPlannedActiveState, ACTIVE_RULES, renderCalendar, renderHome,
  DIARY_METRICS, normalizeDiary, diaryUpsert, diaryDelete, diaryEntriesList,
  diaryStats, diaryTrendText, diaryObservations, diaryTimelineEvents,
  diaryInviteVisible, diaryBackupData, renderDiary, diaryInviteHtml,
  normalizeLightMode, minimalActiveOn, tripActiveOn, lightModeOn, setMinimalState,
  clearMinimalState, setTripState, clearTripState, togglePackedState, welcomeBackTrip,
  minimalSelection, effectiveDueProducts, entrySuppressedOn, effectiveEntryDueOn,
  suggestTripProductIds, productContainerMl, tripPackingList, lightModeHtml, renderLightMode,
  groupedByCategory, categoryLabel, routineChecklist, searchQueryVariants, tokenMatchScore, queryFromPhotoText, pricesBySize, skinTypeAdvice, normalizeShopping, recordPriceObservations, bestShoppingOffer, estimateProductFinish,
  finishingAlerts, buildShoppingList, setRemainingState, addFinishingToShoppingState,
  markBoughtState, updateShoppingItem, shoppingKey, renderCollection,
  INGREDIENT_GROUPS, INGREDIENT_RULES, ingredientProfile, ingredientRulesBetween,
  searchIngredientRules, analyzeIngredientRoutine, ingredientCompatibilityForProduct,
  ingredientAvoidHits, ingredientDueItems, normalizeProduct, productCompatibilityHtml,
  ingredientRulesHtml,
  normalizeBarcode, validateBarcode, parsePaoMonths, manualBarcodePrefill,
  mapOpenBeautyProduct, draftFromCatalogOffers, lookupBarcodeProduct,
  barcodeSupport, ocrTextForReview, findProductByEan, barcodeModalHtml,
  inciPhotoHtml, sameProduct,
  buildCatalogIndex, catalogCandidateIndexes, catalogSearchOffers,
  mergeSearchOffers, normalizeSearchCache, searchCacheEntry,
  upsertSearchCache, searchCacheLabel, shouldHoldSearchUpdate,
  createProgressiveSearch, searchSourceStateLabel, localSearchSuggestions,
  SEARCH_CACHE_FRESH_MS,
  setPelle: v => { pelle = v; },
  setPrefs: v => { prefs = { goals: [], budget: '', routineStyle: 'equilibrata', priorityGoal: '', ...v }; },
  setState: v => { prodotti = v.prodotti || []; wishlist = v.wishlist || [];
    routineSel = v.routineSel || { mattina: [], sera: [] }; pelle = v.pelle || {};
    checks = v.checks || {}; onboarding = v.onboarding ?? null;
    routineMeta = normalizeRoutineMeta(v.routineMeta);
    plannedActives = normalizePlannedActives(v.plannedActives || []);
    diary = normalizeDiary(v.diary); diaryDraft = null; diaryPhotos = v.diaryPhotos || {};
    lightMode = normalizeLightMode(v.lightMode); shopping = normalizeShopping(v.shopping); } };`, context);
const api = context.__api;

// Multipack sizes price on the total amount.
assert.equal(api.parseMl('3x5,3 ml').value, 15.9);
assert.equal(api.parseMl('5,3 ml x 3').value, 15.9);
assert.equal(api.parseMl('Kit 3 fiale da 5,3 ml').value, 15.9);
assert.equal(api.parseMl('30 ml').value, 30);
assert.match(api.parseMl('3 fiale da 5,3 ml').label, /15,9 ml \(3 × 5,3 ml\)/);

// Dirty brands are normalised.
assert.equal(api.cleanBrand('Goovi C', 'Goovi Siero Vitamina C'), 'Goovi');
assert.equal(api.cleanBrand("L'ERBOLARIO SB Srl", 'Crema viso'), "L'Erbolario");
assert.equal(api.cleanBrand('Farmacisti Per La Ricerca', 'Bioderma Crema Viso'), 'Bioderma');
assert.equal(api.cleanBrand('La Roche Posay', 'Cicaplast'), 'La Roche-Posay');

// The form named in the title wins over actives and supplied categories.
assert.equal(api.classifyProduct("L'Oréal Paris Siero Viso Vitamina C e Acido Salicilico 30 ml"), 'Siero');
assert.equal(api.classifyProduct('Crema Idratante Vitamina C 50 ml'), 'Crema idratante');
assert.equal(api.classifyProduct('Balsamo Labbra SPF 50'), 'Labbra');
assert.equal(api.classifyProduct('Protezione Solare Viso SPF50+ 50 ml'), 'Protezione solare');
assert.equal(api.classifyProduct('Ultra Lip Protector SPF50+ 4,25 gr'), 'Labbra');
assert.equal(api.classifyProduct('BB Cream SPF15 Natural Tone 50ml'), 'Makeup');
assert.equal(api.classifyProduct('Crema Giorno Protettiva SPF20 50 ml'), 'Crema viso giorno');
const intimate = api.normalizeOffer(
  { titolo: 'Detergente Intimo Delicato 500 ml', marca: 'Brand', prezzo: 3.69, sito: 'Shop' },
  'detergente delicato', 'catalog');
assert.equal(api.relevance(intimate, 'detergente delicato'), 0);
const clay = api.normalizeOffer(
  { titolo: 'Argilla Verde Superventilata 500g Purificante', marca: 'Brand', prezzo: 5.79, sito: 'Shop',
    descrizione: 'Ideale anche dopo la protezione solare' },
  'protezione solare viso', 'catalog');
assert.equal(clay.tipo, 'Cura viso');
assert.equal(api.relevance(clay, 'protezione solare viso'), 0);

// Relevance: a named category is a hard filter, off-topic items never pass.
const query = 'siero vitamina C';
assert.equal(api.queryCategory(query), 'Siero');
const candy = api.normalizeOffer(
  { titolo: 'Pulmoll Arancia senza zucchero + vitamina C 45 grammi', marca: 'Pulmoll', tipo: 'Siero', prezzo: 2.37, sito: 'Mi-Farma' },
  query, 'catalog');
assert.equal(api.relevance(candy, query), 0);
const cream = api.normalizeOffer(
  { titolo: 'Brand Crema Idratante Vitamina C 50 ml', marca: 'Brand', tipo: 'Siero', prezzo: 9.90, sito: 'Shop' },
  query, 'live');
assert.equal(cream.tipo, 'Crema idratante');
assert.equal(api.relevance(cream, query), 0);
const serum = api.normalizeOffer(
  { titolo: 'Goovi Siero Vitamina C 30 ml', marca: 'Goovi C', tipo: 'Esfoliante', prezzo: 19.90, sito: 'Shop' },
  query, 'live');
assert.equal(serum.marca, 'Goovi');
assert.equal(serum.tipo, 'Siero');
assert.ok(api.relevance(serum, query) >= 42);

// Dedupe: same product + shop keeps only the most recent offer.
const older = { ...serum, prezzo: 19.90, totale: null, sito: 'Shop', updatedAt: '2026-12-20T10:00:00Z', score: 80 };
const newer = { ...serum, prezzo: 17.90, totale: null, sito: 'Shop', updatedAt: '2026-12-29T10:00:00Z', score: 80 };
const otherShop = { ...serum, prezzo: 21.90, totale: null, sito: 'Altro', updatedAt: '2026-12-20T10:00:00Z', score: 80 };
const deduped = api.dedupeOffers([older, newer, otherShop]);
assert.equal(deduped.length, 2);
assert.equal(deduped.find(o => o.sito === 'Shop').prezzo, 17.90);

// Best price uses the total including shipping when shipping is known,
// and the per-100 ml price uses the multipack total.
const kitA = api.normalizeOffer(
  { titolo: 'ISDIN Kit Siero 3 fiale da 5,3 ml', marca: 'Isdin', formato: '5,3 ml', prezzo: 10, spedizione: 5, sito: 'ShopA' },
  'siero', 'live');
const kitB = api.normalizeOffer(
  { titolo: 'ISDIN Kit Siero 3 fiale da 5,3 ml', marca: 'Isdin', formato: '5,3 ml', prezzo: 12, spedizione: 0, sito: 'ShopB' },
  'siero', 'live');
assert.equal(kitA.mlValue, 15.9);
assert.equal(api.offerTotal(kitA), 15);
const groups = api.groupOffers([{ ...kitA, score: 80 }, { ...kitB, score: 80 }]);
assert.equal(groups.length, 1);
assert.equal(groups[0].best.sito, 'ShopB');
assert.ok(Math.abs(groups[0].unitPrice - (12 / 15.9 * 100)) < 0.01);

// Availability helper for the "solo disponibili" filter.
assert.equal(api.isAvailableOffer({ disponibilita: 'Disponibile' }), true);
assert.equal(api.isAvailableOffer({ disponibilita: 'Disponibilità limitata' }), true);
assert.equal(api.isAvailableOffer({ disponibilita: 'Esaurito' }), false);
assert.equal(api.isAvailableOffer({ disponibilita: '' }), false);

// Suitability only speaks up with a concrete reason.
api.setPelle({ lucidita: 1, secchezza: 0, pori: 0, brufoli: 0, sensibilita: 0, macchie: 0 });
assert.equal(api.suitability({ marca: 'Brand', nome: 'Siero Vitamina C', attivi: 'vitamina C', tipo: 'Siero' }), '');
assert.match(
  api.suitability({ marca: 'Brand', nome: 'Gel Niacinamide', attivi: 'niacinamide', tipo: 'Siero' }),
  /leggera/);

// Quick wins: pluralisation, routine transparency, button states.
assert.equal(api.passaggiLabel(1), '1 passaggio');
assert.equal(api.passaggiLabel(2), '2 passaggi');
assert.equal(api.completatiLabel(1), '1 completato');
assert.match(api.routinePositionLabel('Siero'), /dopo il tonico e prima della crema/);
assert.match(api.routinePositionLabel('Protezione solare'), /ultimo passaggio del mattino/);
api.setState({ prodotti: [{ id: 's1', marca: 'Goovi', nome: 'Siero Vitamina C', tipo: 'Siero', ml: '30 ml' }],
  routineSel: { mattina: [], sera: ['s1'] } });
assert.equal(api.routineScore(), 30);
assert.deepEqual(api.routineScoreParts().map(x => x.points), [0, 0, 0, 20, 10]);
assert.match(api.routineScoreNote(), /routine sera 20\/20/);
const group = { marca: 'Goovi', nome: 'Siero Vitamina C', ml: '30 ml', index: 0 };
assert.equal(api.inCollectionProduct(group), true);
assert.match(api.groupActionButtons(group), /Nel Beauty case ✓/);
assert.match(api.groupActionButtons(group), /data-action="wish-group"/);
api.setState({ prodotti: [], wishlist: [{ marca: 'Goovi', nome: 'Siero Vitamina C', ml: '30 ml' }] });
assert.equal(api.inWishlistProduct(group), true);
assert.match(api.groupActionButtons(group), /Già in Da comprare ✓/);
assert.match(api.groupActionButtons(group, true), /data-action="detail-add-group"/);

// Quick wins: rendering robustness and usability hooks stay in place.
assert.ok(!html.includes('mask-image'), 'chip mask must not come back');
assert.ok(!html.includes('backdrop-filter'), 'backdrop blur must not come back');
assert.match(html, /color-scheme:light/);
assert.match(html, /nav\{[^}]*background:#fffaf3/);
assert.match(html, /\.unit-price\{[^}]*white-space:nowrap/);
assert.match(html, /id="advancedFeeds"/);
assert.match(html, /data-action="picker-manual"/);
assert.match(html, /Aggiungi un prodotto che ho già/);
assert.match(html, /form-grid date-pao/);

console.log('test_search_cleaning: all assertions passed');

// Onboarding: only brand-new users get the guided flow; existing data
// gets at most a dismissible invite.
assert.equal(api.onboardingVisibility({ prodotti: [], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: {}, onboarding: null }), 'onboarding');
assert.equal(api.onboardingVisibility({ prodotti: [{ id: 'x' }], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: {}, onboarding: null }), 'invite');
assert.equal(api.onboardingVisibility({ prodotti: [], wishlist: [], routineSel: { mattina: ['x'], sera: [] }, pelle: {}, onboarding: null }), 'invite');
assert.equal(api.onboardingVisibility({ prodotti: [], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: { lucidita: 1 }, onboarding: null }), 'invite');
assert.equal(api.onboardingVisibility({ prodotti: [], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: {}, onboarding: { status: 'skipped', step: 2 } }), 'invite');
assert.equal(api.onboardingVisibility({ prodotti: [], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: {}, onboarding: { status: 'pending', step: 2 } }), 'onboarding');
assert.equal(api.onboardingVisibility({ prodotti: [{ id: 'x' }], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: {}, onboarding: { status: 'done' } }), 'hidden');
assert.equal(api.onboardingVisibility({ prodotti: [], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: {}, onboarding: { status: 'dismissed' } }), 'hidden');
assert.equal(api.hasExistingData({ prodotti: [], wishlist: [], routineSel: { mattina: [], sera: [] }, pelle: { evita: [] } }), false);

// Profile: "Non so" answers, manual correction, avoid list, priority goal.
api.setState({ pelle: { lucidita: -1, secchezza: -1, pori: -1, brufoli: -1, sensibilita: -1, macchie: -1 } });
assert.equal(api.skinType(), '');
api.setState({ pelle: { lucidita: -1, secchezza: 2, pori: -1, brufoli: -1, sensibilita: 0, macchie: -1 } });
assert.equal(api.skinType(), 'Secca');
api.setState({ pelle: { lucidita: 2, secchezza: 0, pori: 2, brufoli: 2, sensibilita: 0, macchie: 0, tipoManuale: 'Sensibile' } });
assert.equal(api.skinType(), 'Sensibile');
api.setState({ pelle: { evita: ['Profumo', 'Retinoidi'] } });
assert.deepEqual(api.avoidMatches({ marca: 'B', nome: 'Crema Profumo Retinolo', attivi: 'retinolo', tipo: 'Crema idratante' }), ['Profumo', 'Retinoidi']);
assert.match(api.suitability({ marca: 'B', nome: 'Siero Retinolo', attivi: 'retinolo', tipo: 'Siero' }), /da evitare/);
api.setState({ pelle: {} });
api.setPrefs({ priorityGoal: 'Macchie' });
assert.match(api.suitability({ marca: 'B', nome: 'Siero Vitamina C', attivi: 'vitamina C', tipo: 'Siero' }), /obiettivo prioritario/);
api.setPrefs({});

// Proposed routine: bases in both moments, SPF morning only, strong
// actives on different evenings, avoided products excluded, capped length.
const collection = [
  { id: 'det', marca: 'A', nome: 'Detergente Delicato', tipo: 'Detergente', attivi: '' },
  { id: 'crema', marca: 'A', nome: 'Crema Ceramidi', tipo: 'Crema idratante', attivi: 'ceramidi' },
  { id: 'spf', marca: 'A', nome: 'Protezione Solare SPF50', tipo: 'Protezione solare', attivi: '' },
  { id: 'vitc', marca: 'A', nome: 'Siero Vitamina C', tipo: 'Siero', attivi: 'vitamina C' },
  { id: 'exf', marca: 'A', nome: 'Esfoliante Acido Glicolico', tipo: 'Esfoliante', attivi: 'acido glicolico' },
  { id: 'ret', marca: 'A', nome: 'Siero Retinolo', tipo: 'Siero', attivi: 'retinolo' },
  { id: 'prof', marca: 'A', nome: 'Crema Profumo', tipo: 'Crema idratante', attivi: 'profumo' },
];
const proposal = api.proposeRoutine(collection, { style: 'equilibrata', avoid: ['Profumo'] });
assert.ok(proposal.mattina.includes('det') && proposal.mattina.includes('crema') && proposal.mattina.includes('spf'));
assert.ok(proposal.sera.includes('det') && proposal.sera.includes('crema') && !proposal.sera.includes('spf'));
assert.ok(proposal.mattina.includes('vitc'));
assert.ok(!proposal.mattina.includes('prof') && !proposal.sera.includes('prof'));
assert.deepEqual(proposal.meta.sera.exf.days, [0, 3]);
assert.deepEqual(proposal.meta.sera.ret.days, [1, 4]);
assert.ok(proposal.notes.some(n => /sere diverse/.test(n)));
assert.ok(proposal.mattina.length <= 5 && proposal.sera.length <= 6);

// Frequency, pause and due-today filtering (2026-12-28 is a Monday).
const monday = new Date(2026, 11, 28), tuesday = new Date(2026, 11, 29);
assert.equal(api.isDueOn([0, 2, 4], monday), true);
assert.equal(api.isDueOn([0, 2, 4], tuesday), false);
assert.equal(api.isDueOn(undefined, tuesday), true);
assert.match(api.daysLabel([0, 2, 4]), /Giorni alterni/);
api.setState({ prodotti: collection, routineSel: { mattina: [], sera: ['det', 'exf', 'ret', 'crema'] },
  routineMeta: { sera: { exf: { days: [0, 3] }, ret: { days: [1, 4] }, crema: { paused: true } } } });
assert.deepEqual(api.dueRoutineProducts('sera', monday).map(p => p.id), ['det', 'exf']);
assert.deepEqual(api.activeRoutineProducts('sera').map(p => p.id), ['det', 'exf', 'ret']);

// Reorder is a pure list move and cannot fall off the ends.
assert.deepEqual(api.moveInList(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
assert.deepEqual(api.moveInList(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c']);
assert.deepEqual(api.moveInList(['a', 'b', 'c'], 'c', 1), ['a', 'b', 'c']);

// "Oggi salto" toggles, keeps the streak day, and is backward compatible
// with old checks that have no skipped field.
let checksState = { '2026-12-28': { mattina: ['det'], sera: [] } };
checksState = api.toggleSkip(checksState, 'sera', 'ret', '2026-12-28');
assert.deepEqual(checksState['2026-12-28'].skipped.sera, ['ret']);
assert.equal(api.dayKept(checksState['2026-12-28']), true);
assert.equal(api.dayKept({ mattina: [], sera: [], skipped: { mattina: ['x'], sera: [] } }), true);
assert.equal(api.dayKept({ mattina: [], sera: [] }), false);
checksState = api.toggleSkip(checksState, 'sera', 'ret', '2026-12-28');
assert.deepEqual(checksState['2026-12-28'].skipped.sera, []);

// Finished product leaves routine + collection and lands in "Da comprare".
const finished = api.finishProductState(
  { prodotti: collection, wishlist: [], routineSel: { mattina: ['crema'], sera: ['crema', 'ret'] } }, 'crema');
assert.ok(!finished.prodotti.some(p => p.id === 'crema'));
assert.equal(finished.wishlist[0].id, 'crema');
assert.equal(finished.wishlist[0].finito, true);
assert.deepEqual(finished.routineSel, { mattina: [], sera: ['ret'] });
const finishedAgain = api.finishProductState(finished, 'ret');
assert.equal(finishedAgain.wishlist.length, 2);

// Onboarding/routine UI hooks stay in place.
for (const hook of ['onboardingRoot', 'onboarding-skip', 'onboarding-confirm', 'routine-move',
  'routine-day', 'routine-pause', 'routine-skip', 'routine-skip-all', 'product-finished',
  'skin-manual', 'avoid-toggle', 'priority-goal', 'Salta per ora', 'Non so']) {
  assert.ok(html.includes(hook), 'missing hook: ' + hook);
}
console.log('test_onboarding_routine: all assertions passed');


// Calendario attivi: the example week is pure data and never saved.
const example = api.exampleWeek();
assert.equal(example.length, 7);
assert.ok(example.every(x => x.example && /Protezione solare/.test(x.morning)));
assert.deepEqual(example.filter(x => x.rest).map(x => x.day), [2, 5, 6]);
assert.equal(example[0].kind, 'esfoliante');
assert.equal(example[1].kind, 'retinoide');
assert.ok(api.ACTIVE_RULES.some(r => /recupero/.test(r)));
assert.ok(api.ACTIVE_RULES.some(r => /protezione solare/.test(r)));

// Planning an active without a product in the collection.
const planned = api.normalizePlannedActives([
  { id: 'plan-ret', nome: 'Retinoide', kind: 'retinoide', days: [1, 4] },
  { id: 'bad', nome: '   ' },
  { nome: 'Esfoliante dolce', days: [9, 0, 0] },
]);
assert.equal(planned.length, 2);
assert.deepEqual(planned[1].days, [0]);
assert.equal(planned[1].kind, 'esfoliante');
const week = api.weekDates(new Date(2026, 11, 30)); // Wednesday
assert.equal(week[0].getDay(), 1); // Monday 2026-12-28
let entries = api.collectActiveEntries({
  prodotti: collection, routineSel: { mattina: [], sera: ['exf'] },
  routineMeta: { sera: { exf: { days: [0, 3] } } },
  plannedActives: planned, pelle: {},
});
assert.deepEqual(entries.map(e => e.source + ':' + e.id), ['routine:exf', 'planned:plan-ret', 'planned:' + planned[1].id]);
assert.equal(api.entryDueOn(entries[0], week[0]), true);   // exfoliant Monday
assert.equal(api.entryDueOn(entries[1], week[1]), true);   // planned retinoid Tuesday
assert.equal(api.entryDueOn(entries[1], week[0]), false);

// Conflicts: retinoid + exfoliant same evening, with a one-tap move.
entries = api.collectActiveEntries({
  prodotti: collection, routineSel: { mattina: [], sera: ['exf', 'ret'] },
  routineMeta: { sera: { exf: { days: [1] }, ret: { days: [1, 4] } } },
  plannedActives: [], pelle: {},
});
let conflicts = api.detectActiveConflicts(entries, { week, avoid: [] });
const clash = conflicts.find(c => c.type === 'retinoide-esfoliante');
assert.ok(clash, 'retinoid+exfoliant conflict detected');
assert.equal(clash.day, 1);
assert.ok(clash.move && clash.move.entryId === 'exf');
assert.ok(!clash.move.newDays.includes(1));
const moved = entries.map(e => e.id === 'exf' ? { ...e, days: clash.move.newDays } : e);
assert.ok(!api.detectActiveConflicts(moved, { week, avoid: [] })
  .some(c => c.type === 'retinoide-esfoliante' && c.day === 1));
// Skipping today resolves today's clash in Oggi.
assert.ok(!api.detectActiveConflicts(entries, { week, avoid: [], skippedToday: ['exf'],
  from: new Date(2026, 11, 29) }).some(c => c.type === 'retinoide-esfoliante'));

// Two strong exfoliants, avoid-list and excessive frequency.
const twoExf = api.collectActiveEntries({
  prodotti: [...collection, { id: 'exf2', marca: 'B', nome: 'Peeling Acido Salicilico', tipo: 'Esfoliante', attivi: 'acido salicilico' }],
  routineSel: { mattina: [], sera: ['exf', 'exf2'] },
  routineMeta: { sera: { exf: { days: [0] }, exf2: { days: [0] } } },
  plannedActives: [], pelle: {},
});
assert.ok(api.detectActiveConflicts(twoExf, { week, avoid: [] }).some(c => c.type === 'due-esfolianti'));
const avoidEntries = api.collectActiveEntries({
  prodotti: collection, routineSel: { mattina: [], sera: ['ret'] },
  routineMeta: { sera: { ret: { days: [1, 4] } } }, plannedActives: [], pelle: { evita: ['Retinoidi'] },
});
const avoidConflict = api.detectActiveConflicts(avoidEntries, { week, avoid: ['Retinoidi'] })
  .find(c => c.type === 'da-evitare');
assert.ok(avoidConflict && avoidConflict.pause.entryId === 'ret');
const frequent = api.collectActiveEntries({
  prodotti: [], routineSel: { mattina: [], sera: [] }, routineMeta: { sera: {} },
  plannedActives: [{ id: 'freq', nome: 'Retinoide', kind: 'retinoide', days: [0, 1, 2, 3, 4], createdAt: Date.now() }],
  pelle: {},
});
const freqConflict = api.detectActiveConflicts(frequent, { week, avoid: [] }).find(c => c.type === 'frequenza');
assert.ok(freqConflict && freqConflict.reduce.newDays.join(',') === '0,2,4');

// Gradual introduction ramp: 1 evening -> 2 -> alternate evenings.
const ramp = { startedAt: '2026-12-28', anchorDay: 1, status: 'active' };
assert.deepEqual(api.rampDaysForDate(ramp, new Date(2026, 11, 29)), [1]);
assert.deepEqual(api.rampDaysForDate(ramp, new Date(2027, 0, 12)), [1, 4]);
assert.deepEqual(api.rampDaysForDate(ramp, new Date(2027, 0, 26)), [1, 3, 5]);
assert.equal(api.rampPhase(ramp, new Date(2026, 11, 29)).stage, 1);
const planStages = api.rampPlan(ramp);
assert.equal(planStages.length, 3);
assert.match(planStages[0].label, /1 sera/);
assert.match(planStages[2].label, /alterne/);

// Calendar and Oggi agree on days and pause.
api.setState({ prodotti: collection, routineSel: { mattina: [], sera: ['exf', 'ret', 'crema'] },
  routineMeta: { sera: { exf: { days: [0, 3] }, ret: { days: [1, 4], paused: true } } },
  plannedActives: [{ id: 'plan-ret', nome: 'Retinoide pianificato', kind: 'retinoide', days: [1, 4] }] });
assert.deepEqual(api.dueRoutineProducts('sera', week[0]).map(p => p.id), ['exf', 'crema']);
entries = api.collectActiveEntries();
assert.deepEqual(entries.filter(e => api.entryDueOn(e, week[0])).map(e => e.id), ['exf']);
assert.deepEqual(entries.filter(e => api.entryDueOn(e, week[1])).map(e => e.id), ['plan-ret']);
assert.equal(entries.find(e => e.id === 'ret').paused, true);

// Linking a planned active transfers days/ramp to the product and
// removes the generic plan, so there is never a double entry.
const linked = api.linkPlannedActiveState({
  prodotti: collection, routineSel: { mattina: [], sera: [] }, routineMeta: { sera: {} },
  plannedActives: [{ id: 'plan-ret', nome: 'Retinoide', kind: 'retinoide', days: [1, 4], ramp }],
}, 'plan-ret', 'ret');
assert.equal(linked.plannedActives.length, 0);
assert.deepEqual(linked.routineSel.sera, ['ret']);
assert.deepEqual(linked.routineMeta.sera.ret.days, [1, 4]);
assert.equal(linked.routineMeta.sera.ret.ramp.status, 'active');
assert.deepEqual(api.collectActiveEntries({ ...linked, prodotti: collection, pelle: {} }).map(e => e.id), ['ret']);

// Calendar UI hooks stay in place.
for (const hook of ['plannedActiveForm', 'plan-kind-fill', 'calendar-day', 'active-entry-day',
  'active-entry-pause', 'active-entry-ramp-start', 'conflict-move', 'planned-link',
  'Esempio', 'Pianifica un attivo', 'Le regole che applica Lumia', 'Sera di recupero']) {
  assert.ok(html.includes(hook), 'missing calendar hook: ' + hook);
}
console.log('test_calendario_attivi: all assertions passed');

// Render simulation: empty state shows the labelled example and the
// planning form; a clash renders the one-tap move; Oggi shows planned actives.

api.setState({ prodotti: [], routineSel: { mattina: [], sera: [] }, pelle: {}, plannedActives: [] });
api.renderCalendar();
assert.match(elements.get('calendarList').innerHTML, /Esempio/);
assert.match(elements.get('calendarList').innerHTML, /plannedActiveForm/);
assert.match(elements.get('calendarList').innerHTML, /Sera di recupero/);
api.setState({ prodotti: collection, routineSel: { mattina: ['spf'], sera: ['exf', 'ret'] },
  routineMeta: { sera: { exf: { days: [1] }, ret: { days: [1, 4] } } }, pelle: {}, plannedActives: [] });
api.renderCalendar();
assert.match(elements.get('calendarList').innerHTML, /Retinoide ed esfoliante nella stessa sera/);
assert.match(elements.get('calendarList').innerHTML, /data-action="conflict-move"/);
assert.match(elements.get('calendarList').innerHTML, /Le regole che applica Lumia/);
console.log('test_calendario_render: all assertions passed');


// ---- Diario della pelle ----
let diaryState = api.normalizeDiary(null);
assert.deepEqual(diaryState.entries, {});
diaryState = api.diaryUpsert(diaryState, { date: '2026-12-30', irritazione: 1, brufoli: 0,
  secchezza: 2, lucidita: 1, comfort: 2, nota: 'ok', hasPhoto: true });
diaryState = api.diaryUpsert(diaryState, { date: '2026-12-30', irritazione: 9, comfort: 3, nota: 'modificata' });
assert.equal(api.diaryEntriesList(diaryState).length, 1); // one entry per day, editable
assert.equal(diaryState.entries['2026-12-30'].irritazione, 3); // clamped to scale
assert.equal(diaryState.entries['2026-12-30'].nota, 'modificata');
assert.equal(api.normalizeDiary({ entries: { 'not-a-date': { comfort: 2 }, '2026-12-29': {} } }).entries['2026-12-29'], undefined);
diaryState = api.diaryDelete(diaryState, '2026-12-30');
assert.equal(api.diaryEntriesList(diaryState).length, 0);

// Averages over 7 and 30 days.
let diary30 = api.normalizeDiary(null);
for (let i = 0; i < 30; i++) {
  const d = new Date(2026, 11, 31); d.setDate(d.getDate() - i);
  const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  diary30 = api.diaryUpsert(diary30, { date: key, irritazione: i < 7 ? 2 : 0, comfort: i < 7 ? 1 : 3, secchezza: 1 });
}
const stats7 = api.diaryStats(diary30, 7, '2026-12-31');
const stats30 = api.diaryStats(diary30, 30, '2026-12-31');
assert.equal(stats7.count, 7);
assert.equal(stats30.count, 30);
assert.equal(stats7.averages.irritazione.avg, 2);
assert.ok(stats30.averages.irritazione.avg < 0.5);
assert.match(api.diaryTrendText(diary30, '2026-12-31'), /irritazione in salita/);
assert.match(api.diaryTrendText(api.normalizeDiary(null), '2026-12-31'), /qualche giorno in più/);

// Observations only with enough data, prudent non-causal wording.
const introEntries = [{ id: 'ret', nome: 'Retinolo X', kind: 'retinoide', introducedAt: '2026-12-20' }];
let obsDiary = api.normalizeDiary(null);
for (const [date, irr] of [['2026-12-18', 0], ['2026-12-19', 0], ['2026-12-21', 2], ['2026-12-23', 3]])
  obsDiary = api.diaryUpsert(obsDiary, { date, irritazione: irr, comfort: 1 });
let observations = api.diaryObservations(obsDiary, introEntries, '2026-12-31');
assert.ok(observations.some(o => o.type === 'dopo-introduzione'));
assert.match(observations.find(o => o.type === 'dopo-introduzione').message, /Non significa che sia la causa/);
const thinDiary = api.diaryUpsert(api.normalizeDiary(null), { date: '2026-12-21', irritazione: 3 });
assert.equal(api.diaryObservations(thinDiary, introEntries, '2026-12-31').length, 0);
let persistent = api.normalizeDiary(null);
for (const date of ['2026-12-29', '2026-12-30', '2026-12-31'])
  persistent = api.diaryUpsert(persistent, { date, irritazione: 2 });
assert.ok(api.diaryObservations(persistent, [], '2026-12-31')
  .some(o => o.type === 'irritazione-persistente' && /dermatologo/.test(o.message)));

// Timeline: introductions, strong evenings, skips and pauses.
const timeline = api.diaryTimelineEvents({
  prodotti: collection, routineSel: { mattina: [], sera: ['ret', 'exf'] },
  routineMeta: { sera: { ret: { days: [1, 4], introducedAt: '2026-12-29' }, exf: { days: [0, 3], paused: true } } },
  plannedActives: [], pelle: {},
  checks: { '2026-12-29': { mattina: [], sera: [], skipped: { mattina: [], sera: ['ret'] } } },
}, 14, '2026-12-31');
assert.ok(timeline.some(e => e.type === 'introduzione' && /Retinolo/.test(e.label)));
assert.ok(timeline.some(e => e.type === 'attivo' && e.date === '2026-12-29'));
assert.ok(timeline.some(e => e.type === 'salto' && e.date === '2026-12-29'));
assert.ok(timeline.some(e => e.type === 'pausa'));

// Evening invite: discreet, dismissible, never punitive.
const evening = new Date(2026, 11, 31, 20, 0);
assert.equal(api.diaryInviteVisible(api.normalizeDiary(null), evening), true);
assert.equal(api.diaryInviteVisible(api.normalizeDiary(null), new Date(2026, 11, 31, 9, 0)), false);
assert.equal(api.diaryInviteVisible({ entries: {}, inviteDismissedOn: '2026-12-31' }, evening), false);
assert.equal(api.diaryInviteVisible({ entries: {}, inviteOff: true }, evening), false);
assert.equal(api.diaryInviteVisible(
  api.diaryUpsert(api.normalizeDiary(null), { date: '2026-12-31', comfort: 2 }), evening), false);

// Photos stay local and out of the backup.
const backup = api.diaryBackupData(api.diaryUpsert(api.normalizeDiary(null),
  { date: '2026-12-31', comfort: 2, hasPhoto: true }));
assert.equal(backup.entries['2026-12-31'].hasPhoto, false);
assert.ok(!JSON.stringify(backup).includes('data:image'));
for (const hook of ['diaryRoot', 'diaryInvite', 'diary-open', 'diary-scale', 'diary-delete',
  'Diario della pelle', 'solo su questo dispositivo', 'non è inclusa nel backup',
  'Registra in 10 secondi', 'skincareDiario', 'diaryPhotos']) {
  assert.ok(html.includes(hook), 'missing diary hook: ' + hook);
}

// Render simulation: form, trend, history and invite.
api.setState({ prodotti: collection, routineSel: { mattina: [], sera: ['ret'] },
  routineMeta: { sera: { ret: { days: [1, 4], introducedAt: '2026-12-29' } } },
  pelle: {}, plannedActives: [], diary: obsDiary });
api.renderDiary();
assert.match(elements.get('diaryRoot').innerHTML, /Irritazione \/ rossore/);
assert.match(elements.get('diaryRoot').innerHTML, /Andamento/);
assert.match(elements.get('diaryRoot').innerHTML, /Storico/);
assert.match(elements.get('diaryRoot').innerHTML, /non è inclusa nel backup/);
assert.match(api.diaryInviteHtml(evening), /Com’è la pelle stasera|Diario di oggi/);
console.log('test_diario_pelle: all assertions passed');


// ---- Routine minima e modalità viaggio ----
const lightCollection = [
  { id: 'det', marca: 'Brand', nome: 'Detergente Delicato', tipo: 'Detergente', ml: '200 ml' },
  { id: 'crema', marca: 'Brand', nome: 'Crema Ceramidi', tipo: 'Crema idratante', ml: '50 ml' },
  { id: 'spf', marca: 'Brand', nome: 'Protezione Solare SPF50', tipo: 'Protezione solare', ml: '50 ml' },
  { id: 'siero', marca: 'Brand', nome: 'Siero Vitamina C', tipo: 'Siero', ml: '30 ml' },
  { id: 'ret2', marca: 'Brand', nome: 'Retinolo Notte', tipo: 'Siero', attivi: 'retinolo', ml: '30 ml' },
  { id: 'exf2', marca: 'Brand', nome: 'Esfoliante AHA', tipo: 'Esfoliante', attivi: 'acido glicolico', ml: '100 ml' },
  { id: 'multi', marca: 'Brand', nome: 'Fiale 3x50 ml', tipo: 'Siero', ml: '3x50 ml' },
];
const lightState = {
  prodotti: lightCollection,
  routineSel: { mattina: ['det', 'siero', 'crema', 'spf'], sera: ['det', 'exf2', 'ret2', 'crema'] },
  routineMeta: { sera: { exf2: { days: [0, 3] }, ret2: { days: [1, 4] } } },
  plannedActives: [], pelle: {},
};
// Minimal selection: bases only, SPF only in the morning, missing reported.
let sel = api.minimalSelection(lightState, 'mattina', new Date(2026, 11, 31));
assert.deepEqual(sel.products.map(p => p.id), ['det', 'crema', 'spf']);
assert.deepEqual(sel.missing, []);
sel = api.minimalSelection(lightState, 'sera', new Date(2026, 11, 31));
assert.deepEqual(sel.products.map(p => p.id), ['det', 'crema']);
sel = api.minimalSelection({ prodotti: [lightCollection[0]], routineSel: { mattina: [], sera: [] } },
  'mattina', new Date(2026, 11, 31));
assert.deepEqual(sel.products.map(p => p.id), ['det']);
assert.deepEqual(sel.missing, ['Crema idratante', 'Protezione solare']);
// Activation window and automatic expiry.
let mode = api.setMinimalState(null, '2026-12-31', 1);
assert.equal(api.minimalActiveOn(mode, '2026-12-31'), true);
assert.equal(api.minimalActiveOn(mode, '2027-01-01'), false);
mode = api.setMinimalState(null, '2026-12-31', 3);
assert.equal(api.minimalActiveOn(mode, '2027-01-02'), true);
assert.equal(api.minimalActiveOn(mode, '2027-01-03'), false);
assert.equal(api.minimalActiveOn(api.clearMinimalState(mode), '2026-12-31'), false);
assert.deepEqual(api.normalizeLightMode({ minimal: { from: 'x', to: '2026-01-01' } }).minimal, null);
// Effective due under minimal: no serum, no strong actives, planned suppressed.
const minimalState = { ...lightState, lightMode: api.setMinimalState(null, '2026-12-31', 1),
  plannedActives: [{ id: 'plan1', nome: 'Retinoide', kind: 'retinoide', days: [3] }] };
assert.deepEqual(api.effectiveDueProducts('sera', new Date(2026, 11, 31), minimalState).map(p => p.id),
  ['det', 'crema']);
const plannedEntry = api.collectActiveEntries(minimalState).find(e => e.id === 'plan1');
assert.equal(api.effectiveEntryDueOn(plannedEntry, new Date(2026, 11, 31), minimalState.lightMode), false);
// No ghost conflicts while minimal covers the clash day (Thu 2026-12-31).
const clashState = { ...lightState,
  routineMeta: { sera: { exf2: { days: [3] }, ret2: { days: [3] } } } };
const clashEntries = api.collectActiveEntries(clashState);
const week31 = api.weekDates(new Date(2026, 11, 31));
assert.ok(api.detectActiveConflicts(clashEntries, { week: week31, avoid: [], lightMode: null })
  .some(c => c.type === 'retinoide-esfoliante'));
assert.equal(api.detectActiveConflicts(clashEntries,
  { week: week31, avoid: [], lightMode: api.setMinimalState(null, '2026-12-28', 7) }).length, 0);
// Gentle streak: minimal/trip days count as rest.
assert.equal(api.dayKept(null, '2026-12-31', mode), true);
assert.equal(api.dayKept(null, '2026-12-30', mode), false);
// Trip suggestion: bases, plus actives due in range only when not paused.
assert.deepEqual(api.suggestTripProductIds(lightState, '2026-12-31', '2027-01-03', 'pausa'),
  ['det', 'crema', 'spf']);
const suggestedReduced = api.suggestTripProductIds(lightState, '2026-12-31', '2027-01-03', 'ridotto');
assert.ok(suggestedReduced.includes('exf2') && suggestedReduced.includes('ret2'));
// Cabin warning on container size, multipack judged per container.
assert.equal(api.productContainerMl(lightCollection[0]), 200);
assert.equal(api.productContainerMl(lightCollection[6]), 50);
let tripMode = api.setTripState(null, { from: '2026-12-31', to: '2027-01-03',
  productIds: ['det', 'crema', 'spf', 'multi'], packedIds: [], actives: 'pausa' });
let packing = api.tripPackingList({ ...lightState, lightMode: tripMode });
assert.equal(packing.find(x => x.product.id === 'det').cabinWarning, true);
assert.equal(packing.find(x => x.product.id === 'multi').cabinWarning, false);
tripMode = api.togglePackedState(tripMode, 'det');
assert.equal(api.tripPackingList({ ...lightState, lightMode: tripMode })
  .find(x => x.product.id === 'det').packed, true);
tripMode = api.togglePackedState(tripMode, 'det');
assert.equal(api.tripPackingList({ ...lightState, lightMode: tripMode })
  .find(x => x.product.id === 'det').packed, false);
// Trip routine limited to brought products; strong actives paused/reduced.
const tripState = { ...lightState, lightMode: api.setTripState(null,
  { from: '2026-12-31', to: '2027-01-03', productIds: ['det', 'crema', 'spf', 'ret2'],
    packedIds: [], actives: 'pausa' }) };
assert.deepEqual(api.effectiveDueProducts('mattina', new Date(2026, 11, 31), tripState).map(p => p.id),
  ['det', 'crema', 'spf']); // serum left at home
assert.deepEqual(api.effectiveDueProducts('sera', new Date(2027, 0, 1), tripState).map(p => p.id),
  ['det', 'crema']); // retinoide brought but paused
const reducedState = { ...tripState, lightMode: api.setTripState(null,
  { from: '2026-12-31', to: '2027-01-03', productIds: ['det', 'crema', 'spf', 'ret2'],
    packedIds: [], actives: 'ridotto' }) };
// Fri 2027-01-01 is a reduced-rhythm day and retinoide is due Fri: kept.
assert.ok(api.effectiveDueProducts('sera', new Date(2027, 0, 1), reducedState)
  .some(p => p.id === 'ret2'));
// Thu 2026-12-31 is not a reduced day: strong active suppressed.
const thuReduced = { ...lightState, routineMeta: { sera: { ret2: { days: [3] } } },
  lightMode: reducedState.lightMode };
assert.ok(!api.effectiveDueProducts('sera', new Date(2026, 11, 31), thuReduced)
  .some(p => p.id === 'ret2'));
// Automatic return after the trip and gentle welcome back.
assert.equal(api.tripActiveOn(tripState.lightMode, '2027-01-04'), false);
assert.ok(api.effectiveDueProducts('mattina', new Date(2027, 0, 4), tripState)
  .some(p => p.id === 'siero'));
assert.ok(api.welcomeBackTrip(tripState.lightMode, '2027-01-04'));
assert.equal(api.welcomeBackTrip(
  { ...tripState.lightMode, welcomeBackDismissedFor: '2027-01-03' }, '2027-01-04'), null);
assert.equal(api.tripActiveOn(api.clearTripState(tripState.lightMode), '2027-01-01'), false);
// Diary timeline sees light modes and no phantom strong evenings.
const lightTimeline = api.diaryTimelineEvents({ ...minimalState, checks: {} }, 7, '2027-01-03');
assert.ok(lightTimeline.some(e => e.type === 'minima'));
assert.ok(!lightTimeline.some(e => e.type === 'attivo' && e.date === '2026-12-31'));
// UI hooks and render simulation.
for (const hook of ['lightModeRoot', 'minimal-today', 'minimal-3days', 'minimal-off',
  'trip-open', 'tripForm', 'trip-packed', 'welcome-dismiss', 'skincareLightMode',
  'Routine leggera', 'Stasera routine minima', 'Lista valigia', 'sopra i 100 ml',
  'senza sensi di colpa', 'Bentornata']) {
  assert.ok(html.includes(hook), 'missing light-mode hook: ' + hook);
}
api.setState({ ...lightState, lightMode: api.setMinimalState(null,
  new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-' +
  String(new Date().getDate()).padStart(2, '0'), 1) });
api.renderLightMode();
assert.match(elements.get('lightModeRoot').innerHTML, /Routine minima attiva/);
api.renderHome();
assert.ok(!elements.get('routineListSera').innerHTML.includes('data-action="check-step" data-id="siero"'));
assert.match(elements.get('routineListSera').innerHTML, /In pausa leggera oggi/);
api.setState({ ...lightState, lightMode: tripMode });
api.renderLightMode();
assert.match(elements.get('lightModeRoot').innerHTML, /Lista valigia/);
assert.match(elements.get('lightModeRoot').innerHTML, /sopra i 100 ml/);
console.log('test_routine_minima_viaggio: all assertions passed');

// ---- Previsione finitura e lista della spesa intelligente ----
const shopProducts = [
  { id: 'siero2', marca: 'Brand', nome: 'Siero Vitamina C', tipo: 'Siero', ml: '30 ml',
    openedAt: '2026-12-01', prezzo: '20,00', negozio: 'Notino' },
  { id: 'crema2', marca: 'Brand', nome: 'Crema Ceramidi', tipo: 'Crema idratante', ml: '50 ml',
    openedAt: '2026-11-01', remainingPct: 10, remainingAt: '2026-12-31', prezzo: '18,00' },
  { id: 'det2', marca: 'Brand', nome: 'Detergente Gel', tipo: 'Detergente', ml: '150 ml' },
];
const shopState = { prodotti: shopProducts, wishlist: [],
  routineSel: { mattina: ['crema2'], sera: ['siero2', 'crema2'] },
  routineMeta: {}, plannedActives: [], pelle: {}, lightMode: null };
// Daily serum: 0,2 ml/use, 24 ml left on Dec 31, range not a single date.
const serumEstimate = api.estimateProductFinish(shopProducts[0], shopState, '2026-12-31');
assert.equal(serumEstimate.remaining, 24);
assert.equal(serumEstimate.confidence, 'media');
assert.ok(serumEstimate.earlyKey < serumEstimate.finishKey);
assert.ok(serumEstimate.finishKey < serumEstimate.lateKey);
assert.match(serumEstimate.label, /Finisce circa a .* \(tra .* e .*\)/);
assert.match(serumEstimate.assumptions, /Stima:/);
// Manual calibration recalibrates and raises confidence.
const calibrated = api.setRemainingState(shopProducts, 'siero2', 10, '2026-12-31')
  .find(p => p.id === 'siero2');
const calibratedEstimate = api.estimateProductFinish(calibrated, shopState, '2026-12-31');
assert.equal(calibratedEstimate.confidence, 'alta');
assert.ok(calibratedEstimate.days <= 16);
assert.ok(calibratedEstimate.days < serumEstimate.days);
// Alternate-day frequency finishes later than daily use.
const alternateState = { ...shopState, routineMeta: { sera: { siero2: { days: [0, 2, 4] } } } };
assert.ok(api.estimateProductFinish(shopProducts[0], alternateState, '2026-12-31').days >
  serumEstimate.days);
// Finishing alert for calibrated cream; snooze suppresses it.
let shop = api.normalizeShopping(null);
let alerts = api.finishingAlerts(shopState, shop, '2026-12-31');
assert.ok(alerts.some(a => a.product.id === 'crema2' && a.type === 'finisce'));
shop = { ...shop, alertSnoozes: { [api.shoppingKey(shopProducts[1])]: '2027-01-07' } };
assert.ok(!api.finishingAlerts(shopState, shop, '2026-12-31')
  .some(a => a.product.id === 'crema2'));
// Add finishing product to shopping, grouped as "finisce".
const added = api.addFinishingToShoppingState(shopState, api.normalizeShopping(null), 'crema2');
assert.equal(added.added, true);
assert.equal(api.buildShoppingList(added.state, added.shopping, '2026-12-31')
  .groups.finisce[0].product.id, 'crema2');
// Price observations: history only from what was actually observed.
let priceShop = api.recordPriceObservations(null, [{
  marca: 'Brand', nome: 'Crema Ceramidi', ml: '50 ml',
  offers: [{ sito: 'Notino', prezzo: 20, updatedAt: '2026-12-20' },
           { sito: 'PromoFarma', prezzo: 19, updatedAt: '2026-12-20' }],
}], '2026-12-20');
priceShop = api.recordPriceObservations(priceShop, [{
  marca: 'Brand', nome: 'Crema Ceramidi', ml: '50 ml',
  offers: [{ sito: 'Notino', prezzo: 16, updatedAt: '2026-12-31' },
           { sito: 'PromoFarma', prezzo: 18, updatedAt: '2026-12-31' }],
}], '2026-12-31');
const creamKey = api.shoppingKey(shopProducts[1]);
assert.equal(priceShop.items[creamKey].history.length, 4);
assert.equal(Math.min(...priceShop.items[creamKey].history.map(h => h.prezzo)), 16);
// Smart list: urgency groups, quantities, totals, best single shop,
// threshold + new-low alerts, shipping declared excluded when unknown.
const wishState = {
  prodotti: shopProducts,
  wishlist: [
    { id: 'w-crema', marca: 'Brand', nome: 'Crema Ceramidi', tipo: 'Crema idratante', ml: '50 ml',
      offerte: [{ sito: 'Notino', prezzo: 16, updatedAt: '2026-12-31' },
                { sito: 'PromoFarma', prezzo: 18, updatedAt: '2026-12-31' }] },
    { id: 'w-spf', marca: 'Brand', nome: 'SPF 50', tipo: 'Protezione solare', ml: '50 ml', finito: true,
      offerte: [{ sito: 'Notino', prezzo: 12, updatedAt: '2026-12-31' },
                { sito: 'PromoFarma', prezzo: 11, updatedAt: '2026-12-31' }] },
    { id: 'w-siero', marca: 'Altro', nome: 'Siero Desiderio', tipo: 'Siero', ml: '30 ml', prezzo: '30,00' },
  ],
  routineSel: shopState.routineSel, routineMeta: {}, plannedActives: [], pelle: {}, lightMode: null,
};
let wishShop = priceShop;
wishShop = api.updateShoppingItem(wishShop, wishState.wishlist[0], { qty: 2, threshold: 17, watchOnly: false });
wishShop = api.updateShoppingItem(wishShop, wishState.wishlist[1], { qty: 1, reason: 'finito', watchOnly: false });
const summary = api.buildShoppingList(wishState, wishShop, '2026-12-31');
assert.equal(summary.groups.finisce[0].product.id, 'w-crema');
assert.equal(summary.groups.finito[0].product.id, 'w-spf');
assert.equal(summary.groups.desideri[0].product.id, 'w-siero');
assert.equal(summary.total, 16 * 2 + 11 + 30);
assert.equal(summary.bestShop.sito, 'Notino'); // covers 2, 16*2+12=44 < PromoFarma 47
assert.equal(summary.bestShop.total, 44);
assert.equal(summary.bestShop.shippingKnown, false);
assert.equal(summary.bestShop.excluded[0].product.id, 'w-siero');
const creamItem = summary.groups.finisce[0];
assert.equal(creamItem.thresholdHit, true);
assert.equal(creamItem.newLow, true);
assert.equal(creamItem.minSeen, 16);
assert.equal(Math.round(creamItem.unitPrice), 32);
// Snoozed items leave the active total and can be reactivated via meta.
const snoozedShop = api.updateShoppingItem(wishShop, wishState.wishlist[2],
  { snoozedUntil: '2027-01-07', watchOnly: false });
const snoozedSummary = api.buildShoppingList(wishState, snoozedShop, '2026-12-31');
assert.equal(snoozedSummary.snoozed.length, 1);
assert.equal(snoozedSummary.total, summary.total - 30);
// Mark bought: back in collection, opened today, level reset, best price kept.
const bought = api.markBoughtState(wishState, wishShop, 'w-crema', '2027-01-02');
const boughtCream = bought.state.prodotti.find(p => p.nome === 'Crema Ceramidi');
assert.equal(boughtCream.openedAt, '2027-01-02');
assert.equal(boughtCream.remainingPct, 100);
assert.equal(boughtCream.negozio, 'Notino');
assert.ok(!bought.state.wishlist.some(p => p.id === 'w-crema'));
// UI hooks and render simulation.
for (const hook of ['skincareSpesa', 'remaining-set', 'add-shopping',
  'shopping-qty', 'threshold-save', 'Segna comprato', 'Finisce presto',
  'Totale stimato lista attiva', 'Spedizione esclusa', 'Quasi finito']) {
  assert.ok(html.includes(hook), 'missing shopping hook: ' + hook);
}
api.setState({ ...wishState, shopping: wishShop });
api.renderCollection();
api.setState({ ...wishState, shopping: wishShop });
// collectionTab is module state; wishlist rendering is covered by hooks above
// plus buildShoppingList assertions.
console.log('test_previsione_spesa: all assertions passed');


// ---- Ingredient conflict engine: transparent rules, myths corrected ----
assert.ok(api.INGREDIENT_RULES.length >= 25);
for (const rule of api.INGREDIENT_RULES) {
  assert.ok(['separare', 'attenzione', 'ok'].includes(rule.severity), rule.id);
  assert.ok(['pratica consolidata', 'evidenza mista / dipende da formulazione', 'mito frequente']
    .includes(rule.evidence), rule.id);
  assert.ok(rule.what.length > 30 && rule.action.length > 15 && rule.source.startsWith('Riferimento generale'), rule.id);
}
// Recognition: INCI, declared actives, name-only uncertainty, derivatives not pure.
const inciProfile = api.ingredientProfile({ nome: 'Siero', tipo: 'Siero',
  ingredienti: 'Aqua, Niacinamide, Copper Tripeptide-1, Sodium Ascorbyl Phosphate, Panthenol' });
assert.equal(inciProfile.basis, 'INCI');
assert.equal(inciProfile.uncertain, false);
assert.ok(inciProfile.groupIds.includes('niacinamide'));
assert.ok(inciProfile.groupIds.includes('peptidi-rame'));
assert.ok(inciProfile.groupIds.includes('vitamina-c-derivati'));
assert.ok(!inciProfile.groupIds.includes('vitamina-c-pura'));
assert.ok(inciProfile.groupIds.includes('barriera'));
const nameProfile = api.ingredientProfile({ nome: 'Siero Retinolo 0,3%', tipo: 'Siero' });
assert.equal(nameProfile.basis, 'solo nome');
assert.equal(nameProfile.uncertain, true);
assert.match(nameProfile.note, /incerta/);
const declaredProfile = api.ingredientProfile({ nome: 'Siero', tipo: 'Siero', attivi: 'acido azelaico' });
assert.equal(declaredProfile.basis, 'attivi dichiarati');
assert.ok(declaredProfile.groupIds.includes('azelaico'));
const pureProfile = api.ingredientProfile({ nome: 'Siero Vitamina C', tipo: 'Siero', attivi: 'ascorbic acid, ferulic acid, tocopherol' });
assert.ok(pureProfile.groupIds.includes('vitamina-c-pura'));
assert.ok(pureProfile.groupIds.includes('ferulico') && pureProfile.groupIds.includes('vitamina-e'));
// Pairs and evidence: hard separation vs myths not bans.
const retProfile = api.ingredientProfile({ nome: 'Retinal', attivi: 'retinal' });
const ahaProfile = api.ingredientProfile({ nome: 'Tonico glicolico', attivi: 'glycolic acid' });
const retAha = api.ingredientRulesBetween(retProfile, ahaProfile);
assert.equal(retAha[0].severity, 'separare');
assert.equal(retAha[0].evidence, 'pratica consolidata');
const niaProfile = api.ingredientProfile({ nome: 'Siero', attivi: 'niacinamide' });
const retNia = api.ingredientRulesBetween(retProfile, niaProfile);
assert.equal(retNia.length, 1);
assert.equal(retNia[0].severity, 'ok');
assert.equal(retNia[0].evidence, 'mito frequente');
const vitNia = api.ingredientRulesBetween(pureProfile, niaProfile);
assert.ok(vitNia.some(r => r.severity === 'ok' && r.evidence === 'mito frequente'));
assert.ok(!vitNia.some(r => r.severity !== 'ok'));
const bpoProfile = api.ingredientProfile({ nome: 'Gel', attivi: 'benzoyl peroxide' });
const retBpo = api.ingredientRulesBetween(retProfile, bpoProfile);
assert.equal(retBpo[0].severity, 'attenzione');
assert.equal(retBpo[0].evidence, 'evidenza mista / dipende da formulazione');
assert.ok(api.searchIngredientRules('mito').length >= 3);
assert.ok(api.searchIngredientRules('peptidi di rame').length >= 3);
assert.equal(api.searchIngredientRules('ingrediente-inesistente').length, 0);
// Routine analysis: only due days, no ghosts, myths silent, move fixes it.
const ingWeek = api.weekDates(new Date(2027, 0, 4));
const ingState = {
  prodotti: [
    { id: 'ret', marca: 'A', nome: 'Siero Retinal', tipo: 'Siero', attivi: 'retinal', quando: 'sera' },
    { id: 'aha', marca: 'B', nome: 'Tonico Glicolico', tipo: 'Tonico', attivi: 'glycolic acid', quando: 'sera' },
    { id: 'nia', marca: 'C', nome: 'Siero Niacinamide', tipo: 'Siero', attivi: 'niacinamide', quando: 'sera' },
  ],
  routineSel: { mattina: [], sera: ['ret', 'aha', 'nia'] },
  routineMeta: { mattina: {}, sera: { ret: { days: [1] }, aha: { days: [1, 3] } } },
  plannedActives: [], pelle: {}, lightMode: null, checks: {},
};
const ingConflicts = api.analyzeIngredientRoutine(ingState, { week: ingWeek });
assert.equal(ingConflicts.length, 1);
assert.equal(ingConflicts[0].severity, 'separare');
assert.deepEqual(ingConflicts[0].days, [1]);
assert.match(ingConflicts[0].message, /martedì/);
assert.ok(ingConflicts[0].move, 'move suggestion present');
const movedState = JSON.parse(JSON.stringify(ingState));
movedState.routineMeta.sera[ingConflicts[0].move.entryId] =
  { days: ingConflicts[0].move.newDays };
assert.equal(api.analyzeIngredientRoutine(movedState, { week: ingWeek }).length, 0);
// Paused and minimal mode suppress conflicts; planned actives participate.
const pausedState = JSON.parse(JSON.stringify(ingState));
pausedState.routineMeta.sera.aha = { days: [1, 3], paused: true };
assert.equal(api.analyzeIngredientRoutine(pausedState, { week: ingWeek }).length, 0);
const minimalIng = { ...ingState, lightMode: api.setMinimalState(null, '2027-01-04', 7) };
assert.equal(api.analyzeIngredientRoutine(minimalIng, { week: ingWeek }).length, 0);
const plannedIng = { ...ingState, prodotti: ingState.prodotti.filter(p => p.id !== 'aha'),
  routineSel: { mattina: [], sera: ['ret', 'nia'] },
  routineMeta: { mattina: {}, sera: { ret: { days: [1] } } },
  plannedActives: [{ id: 'plan-bha', nome: 'Acido salicilico', kind: 'esfoliante', days: [1] }] };
const plannedConflicts = api.analyzeIngredientRoutine(plannedIng, { week: ingWeek });
assert.ok(plannedConflicts.some(c => c.severity === 'separare' && c.days.includes(1)));
// Skipped today: due items exclude the skipped product.
const today = new Date();
const dueSkipped = api.ingredientDueItems(ingState, 'sera', today, { skippedByWhen: { sera: ['aha'] } });
assert.ok(!dueSkipped.some(item => item.id === 'aha'));
// Product detail coherent with routine + avoid list from INCI.
const compat = api.ingredientCompatibilityForProduct(
  { id: 'new-aha', marca: 'B', nome: 'Tonico Glicolico', tipo: 'Tonico', attivi: 'glycolic acid' },
  ingState, { week: ingWeek });
assert.ok(compat.separate.some(r => r.id === 'retinoidi-aha'));
assert.ok(compat.routineNotes.some(n => /martedì/.test(n.text) && /Retinal/.test(n.text)));
const avoidState = { ...ingState, pelle: { evita: ['Profumo'], evitaAltro: 'limonene' } };
assert.ok(api.ingredientAvoidHits(
  { nome: 'Crema', ingredienti: 'Aqua, Parfum, Limonene' }, avoidState).length >= 1);
const compatHtml = api.productCompatibilityHtml(
  { id: 'x', nome: 'Siero Retinolo', tipo: 'Siero' });
assert.match(compatHtml, /Con cosa va d’accordo \/ con cosa separarlo/);
assert.match(compatHtml, /incerta/);
// INCI survives normalisation (manual/catalog/OBF paths).
const withInci = api.normalizeProduct({ nome: 'Siero', tipo: 'Siero',
  ingredients_text: 'Aqua, Retinol, Niacinamide' });
assert.match(withInci.ingredienti, /Retinol/);
assert.match(withInci.attivi.toLowerCase(), /retinolo|retinol/);
// UI hooks and render simulation.
for (const hook of ['ingredientRuleSearch', 'ingredientRulesList', 'ingredient-move',
  'ingredient-pause', 'INCI completo (facoltativo)', 'Conflitti ingredienti: le regole',
  'mito frequente', 'Da separare', 'Ok con accortezze', '11.22']) {
  assert.ok(html.includes(hook), 'missing ingredient hook: ' + hook);
}
assert.match(api.ingredientRulesHtml(), /ingredientRuleSearch/);
api.setState(ingState);
api.renderCalendar();
assert.match(elements.get('calendarList').innerHTML, /Conflitti ingredienti: le regole/);
console.log('test_conflitti_ingredienti: all assertions passed');

// ---- Scansione barcode e INCI da foto ----
assert.equal(api.normalizeBarcode('4006 3813-3393 1'), '4006381333931');
assert.equal(api.normalizeBarcode('036000291452'), '0036000291452'); // UPC-A -> EAN-13
assert.equal(api.validateBarcode('4006381333931').valid, true);
assert.equal(api.validateBarcode('4006381333932').valid, false);
assert.equal(api.validateBarcode('036000291452').valid, true);
assert.equal(api.validateBarcode('96385074').valid, true); // EAN-8
assert.equal(api.validateBarcode('96385075').valid, false);
assert.equal(api.validateBarcode('12345').valid, false);
assert.match(api.validateBarcode('12345').message, /8 o 13 cifre/);
assert.equal(api.parsePaoMonths('12M'), '12');
assert.equal(api.parsePaoMonths('6 mesi'), '6');
assert.equal(api.parsePaoMonths(''), '');
// OBF mapping (mock, no real network in tests).
const obfData = { status: 1, product: {
  product_name_it: 'Siero Retinolo Notte', product_name: 'Retinol Night Serum',
  brands: 'BrandX, Altro', quantity: '30 ml',
  ingredients_text_it: 'Aqua, Retinol, Niacinamide',
  ingredients_text: 'Water, Retinol',
  image_front_small_url: 'https://example.org/front.jpg',
  categories_tags: ['en:face-serums'], period_after_opening: '12M' } };
const obfProduct = api.mapOpenBeautyProduct(obfData, '4006381333931');
assert.equal(obfProduct.nome, 'Siero Retinolo Notte');
assert.equal(obfProduct.marca, 'BrandX');
assert.equal(obfProduct.ml, '30 ml');
assert.equal(obfProduct.paoMonths, '12');
assert.equal(obfProduct.ean, '4006381333931');
assert.match(obfProduct.ingredienti, /Retinol/);
assert.match(obfProduct.note, /ODbL/);
assert.equal(api.mapOpenBeautyProduct({ status: 0 }, '4006381333931'), null);
// Catalog first: OBF must not be called when the local catalog knows the EAN.
const catalogOffers = [{ titolo: 'BrandX Siero Retinolo 30 ml', marca: 'BrandX', prezzo: 19.9,
  sito: 'Shop', url: 'https://example.org/p', ean: '4006381333931', updatedAt: '2026-12-29T10:00:00Z' }];
let obfCalls = 0;
const fromCatalog = await api.lookupBarcodeProduct('4006381333931', {
  catalogOffers, obfFetch: async () => { obfCalls++; return obfData; } });
assert.equal(fromCatalog.status, 'catalog');
assert.equal(obfCalls, 0);
assert.equal(fromCatalog.product.ean, '4006381333931');
assert.ok(fromCatalog.product.offerte.length >= 1);
// OBF fallback, not-found and error all end in an editable manual prefill.
const fromObf = await api.lookupBarcodeProduct('4006381333931', {
  catalogOffers: [], obfFetch: async () => obfData });
assert.equal(fromObf.status, 'obf');
assert.match(fromObf.sourceLabel, /ODbL/);
const notFound = await api.lookupBarcodeProduct('4006381333931', {
  catalogOffers: [], obfFetch: async () => ({ status: 0 }) });
assert.equal(notFound.status, 'not-found');
assert.equal(notFound.draft.ean, '4006381333931');
const lookupError = await api.lookupBarcodeProduct('4006381333931', {
  catalogOffers: [], obfFetch: async () => { throw new Error('timeout'); } });
assert.equal(lookupError.status, 'error');
assert.equal(lookupError.draft.ean, '4006381333931');
const invalidLookup = await api.lookupBarcodeProduct('123', { catalogOffers: [] });
assert.equal(invalidLookup.status, 'invalid');
// Duplicate detection by EAN, EAN survives normalisation/backup shape.
const owned = api.normalizeProduct({ nome: 'Siero', marca: 'BrandX', tipo: 'Siero', ean: '036000291452' });
assert.equal(owned.ean, '0036000291452');
assert.equal(api.findProductByEan([owned], '036000291452').id, owned.id);
assert.equal(api.sameProduct(owned, { nome: 'Altro nome', marca: 'Altro', ean: '0036000291452' }), true);
api.setState({ prodotti: [owned], wishlist: [] });
assert.equal(api.inCollectionProduct({ nome: 'Diverso', marca: 'Diverso', ean: '036000291452' }), true);
// Fallback without BarcodeDetector: manual entry always offered, no dead end.
const noDetector = api.barcodeSupport({ navigator: {}, isSecureContext: true });
assert.equal(noDetector.detector, false);
assert.equal(noDetector.camera, false);
const modalHtml = api.barcodeModalHtml();
assert.match(modalHtml, /scanManualForm/);
assert.match(modalHtml, /Open Beauty Facts/);
assert.match(modalHtml, /codice esatto/);
// OCR text is only prepared for review in the editable field.
assert.equal(api.ocrTextForReview('', 'Aqua\nRetinol'), 'Aqua\nRetinol');
assert.equal(api.ocrTextForReview('Aqua', 'Retinol'), 'Aqua\nRetinol');
assert.match(api.inciPhotoHtml('scan'), /non viene salvata né inviata/);
for (const hook of ['scan-open', 'Scansiona barcode', 'scanManualForm', 'scanPhotoFile',
  'inciPhoto-', 'Inserisci il codice a barre', 'licenza ODbL', '11.22']) {
  assert.ok(html.includes(hook), 'missing barcode hook: ' + hook);
}
console.log('test_barcode_inci: all assertions passed');


// ---- Ricerca progressiva e più veloce ----
// Catalog index: candidates only, pertinence rules unchanged.
const bigCatalog = [];
for (let i = 0; i < 6000; i++) {
  bigCatalog.push({ titolo: `Brand${i % 50} Crema Corpo Idratante ${i} 200 ml`,
    marca: `Brand${i % 50}`, prezzo: 10 + (i % 20), sito: 'Shop' });
}
bigCatalog.push({ titolo: 'Goovi Siero Vitamina C 30 ml', marca: 'Goovi C', prezzo: 19.9, sito: 'ShopA' });
bigCatalog.push({ titolo: 'Pulmoll Arancia senza zucchero + vitamina C 45 grammi', marca: 'Pulmoll', prezzo: 2.37, sito: 'ShopB' });
const catalogIndex = api.buildCatalogIndex(bigCatalog);
const candidates = api.catalogCandidateIndexes(catalogIndex, bigCatalog, 'siero vitamina C');
assert.ok(candidates.length < 100, 'index narrows 6002 offers to few candidates: ' + candidates.length);
const catalogHits = api.mergeSearchOffers([], api.catalogSearchOffers(bigCatalog, 'siero vitamina C', catalogIndex), 'siero vitamina C');
assert.equal(catalogHits.length, 1);
assert.equal(catalogHits[0].marca, 'Goovi');
// Progressive merge: pertinence + dedupe at every phase, no duplicates.
const liveSerum = api.normalizeOffer({ titolo: 'Goovi Siero Vitamina C 30 ml', marca: 'Goovi', prezzo: 18.9,
  sito: 'ShopA', updatedAt: '2026-12-31T10:00:00Z' }, 'siero vitamina C', 'live');
const merged = api.mergeSearchOffers(catalogHits, [liveSerum, candy], 'siero vitamina C');
assert.equal(merged.length, 1);
assert.equal(merged[0].prezzo, 18.9); // most recent same-shop offer wins
assert.equal(api.shouldHoldSearchUpdate({ scrolled: true, hasResults: true }), true);
assert.equal(api.shouldHoldSearchUpdate({ scrolled: false, hasResults: true }), false);
assert.equal(api.shouldHoldSearchUpdate({ scrolled: true, hasResults: false }), false);
// Cache: fresh window, stale-but-usable, expiry, label, legacy migration.
const now = 1_800_000_000_000;
let cache = api.upsertSearchCache(null, 'siero vitamina C', merged, now);
assert.equal(api.searchCacheEntry(cache, 'Siero Vitamina C', now + 5 * 60000).fresh, true);
assert.equal(api.searchCacheEntry(cache, 'siero vitamina C', now + 30 * 60000).fresh, false);
assert.equal(api.searchCacheEntry(cache, 'siero vitamina C', now + 7 * 3600000), null);
assert.match(api.searchCacheLabel({ at: now - 3 * 60000 }, now), /3 min fa/);
const legacy = api.searchCacheEntry(
  { version: '10.6', query: 'retinolo', at: now, offers: merged }, 'retinolo', now);
assert.equal(legacy.fresh, true);
for (let i = 0; i < 12; i++) cache = api.upsertSearchCache(cache, 'query ' + i, merged, now + i);
assert.equal(Object.keys(cache.entries).length, 8);
// Runner: immediate source first, slow source later, state counts sources.
const order = [];
const progressive = api.createProgressiveSearch({
  query: 'siero vitamina C',
  sources: [
    { id: 'catalog', label: 'Catalogo Lumia', timeoutMs: 1000,
      run: async () => { order.push('catalog'); return catalogHits; } },
    { id: 'live', label: 'Ricerca live negozi', timeoutMs: 1000,
      run: async () => { await new Promise(r => setTimeout(r, 40)); order.push('live'); return [liveSerum]; } },
  ],
  onUpdate: state => {
    const catalogSource = state.sources.find(s => s.id === 'catalog');
    if (catalogSource.status === 'done' && !order.includes('catalog-seen')) order.push('catalog-seen');
  },
});
const progressiveDone = progressive.start();
await new Promise(r => setTimeout(r, 15));
assert.deepEqual(order.slice(0, 2), ['catalog', 'catalog-seen']); // partial before live
assert.equal(progressive.settledCount(), 1);
await progressiveDone;
assert.equal(progressive.settledCount(), 2);
assert.equal(progressive.state.sources.find(s => s.id === 'live').status, 'done');
// Cancel keeps partial results and aborts the running source.
let abortSeen = false;
const cancellable = api.createProgressiveSearch({
  query: 'retinolo',
  sources: [
    { id: 'catalog', label: 'Catalogo Lumia', run: async () => catalogHits },
    { id: 'live', label: 'Ricerca live negozi', timeoutMs: 5000,
      run: signal => new Promise((_, reject) => {
        signal.addEventListener('abort', () => {
          abortSeen = true;
          const e = new Error('annullata'); e.name = 'AbortError'; reject(e);
        });
      }) },
  ],
});
const cancellableDone = cancellable.start();
await new Promise(r => setTimeout(r, 15));
cancellable.cancel();
await cancellableDone;
assert.equal(abortSeen, true);
assert.equal(cancellable.state.cancelled, true);
assert.equal(cancellable.state.sources.find(s => s.id === 'catalog').offers.length, 1);
assert.equal(cancellable.state.sources.find(s => s.id === 'live').status, 'cancelled');
// Timeout marks only that source; retry reruns only it and can succeed.
let liveAttempts = 0;
const retryable = api.createProgressiveSearch({
  query: 'retinolo',
  sources: [
    { id: 'catalog', label: 'Catalogo Lumia', run: async () => catalogHits },
    { id: 'live', label: 'Ricerca live negozi', timeoutMs: 25,
      run: async () => {
        liveAttempts++;
        if (liveAttempts === 1) await new Promise(r => setTimeout(r, 200));
        return [liveSerum];
      } },
  ],
});
await retryable.start();
assert.equal(retryable.state.sources.find(s => s.id === 'live').status, 'timeout');
assert.equal(retryable.state.sources.find(s => s.id === 'catalog').status, 'done');
assert.equal(retryable.retry('catalog'), false); // done sources are not rerun
assert.equal(retryable.retry('live'), true);
await retryable.done;
assert.equal(liveAttempts, 2);
assert.equal(retryable.state.sources.find(s => s.id === 'live').status, 'done');
// Failed source is declared, partial results survive.
const partial = api.createProgressiveSearch({
  query: 'retinolo',
  sources: [
    { id: 'catalog', label: 'Catalogo Lumia', run: async () => catalogHits },
    { id: 'obf', label: 'Open Beauty Facts', run: async () => { throw new Error('non ha risposto'); } },
  ],
});
await partial.start();
assert.equal(partial.state.sources.find(s => s.id === 'obf').status, 'failed');
assert.match(api.searchSourceStateLabel(partial.state.sources.find(s => s.id === 'obf')), /non ha risposto/);
assert.equal(partial.state.sources.find(s => s.id === 'catalog').offers.length, 1);
// Local suggestions need no network.
assert.ok(api.localSearchSuggestions('siero').quick.some(q => /siero/i.test(q)));
for (const hook of ['openWebSearch', 'Cerca sul web', '11.22']) {
  assert.ok(html.includes(hook), 'missing progressive search hook: ' + hook);
}
console.log('test_ricerca_progressiva: all assertions passed');

// ---- Boot resiliente: shell mai morta ----
assert.ok(html.includes('__lumiaBooted'), 'boot fallback flag missing');
assert.ok(html.includes('bootBanner') && html.includes('Ricarica Lumia'), 'boot reload banner missing');
assert.ok(html.includes('safeRender'), 'per-section render guard missing');
assert.ok(html.includes('safeNormalizeList'), 'startup normalization guard missing');
assert.ok(html.includes('11.22'), 'version 11.22 missing');
for (const hook of ['routineListMattina','routineListSera','skin-test-toggle','Fai il test della pelle','Version 11.22']) {
  assert.ok(html.includes(hook), 'missing home/profile hook: ' + hook);
}
assert.ok(!html.includes('id="profileChip"'), 'profile chip should be removed');
assert.ok(!html.includes('Ricerca web'), 'web search label should be removed');
const navHtml=html.slice(html.indexOf('<nav'));assert.ok(navHtml.indexOf('data-screen="prodotti"') < navHtml.indexOf('data-screen="calendario"'), 'Beauty case nav order missing');
assert.ok(html.includes('>Beauty case</button>'), 'Beauty case nav label missing');
for (const hook of ['Aggiungi un prodotto al Beauty case','Aggiungi tramite codice a barre','Aggiungi manualmente','codice esatto','Salva nel Beauty case']) {
  assert.ok(html.includes(hook), 'missing Beauty case add hook: ' + hook);
}
assert.equal(api.classifyProduct('Olio per capelli argan'), 'Olio capelli');
assert.equal(api.classifyProduct('Esfoliante viso AHA'), 'Esfoliante');
assert.equal(api.categoryLabel('Esfoliante'), 'Esfoliante viso');
assert.deepEqual(api.groupedByCategory([{tipo:'Olio capelli'},{tipo:'Crema idratante'},{tipo:'Esfoliante'}]).map(([c])=>c), ['Esfoliante','Crema idratante','Olio capelli']);
assert.equal(api.classifyProduct('Olio detergente viso'), 'Detergente oleoso');
assert.equal(api.classifyProduct('Schiuma detergente viso'), 'Detergente schiumogeno');
assert.equal(api.classifyProduct('Crema viso notte ricca'), 'Crema viso notte');
const checklist=api.routineChecklist([{tipo:'Detergente'}]);
assert.equal(checklist.mattina[0].status,'verifica');
assert.equal(checklist.mattina[2].status,'facoltativo');
assert.equal(checklist.sera[3].status,'facoltativo');
assert.ok(html.indexOf('id="collectionList"') < html.indexOf('id="missingBasics"'), 'checklist in fondo al Beauty case');
for (const hook of ['checklist-step','step-tile','Tocca un disegnino','doppia detersione serale']) assert.ok(html.includes(hook),'missing visual checklist hook '+hook);
for (const hook of ['Aggiungi un prodotto al Beauty case','Aggiungi manualmente','Aggiungi tramite codice a barre']) assert.ok(html.includes(hook),'missing add menu hook '+hook);
assert.ok(!html.includes('id="tabWishlist"'), 'niente tab Da comprare nel Beauty case');
assert.ok(api.pricesBySize({ml:'100 ml',prezzo:17.25,negozio:'Veralab'}).length===1);
assert.equal(api.skinTypeAdvice({nome:'Luce Liquida',tipo:'Esfoliante',attivi:'acido salicilico'}).find(([x])=>x==='Sensibile')[1].label,'Con cautela');
for (const hook of ['simple-product','Prezzi per taglia','Consigliata per tipo di pelle']) assert.ok(html.includes(hook),'missing simple product hook '+hook);
assert.ok(html.includes('openWebSearch'));
assert.ok(!html.includes('id="screen-scopri"'), 'niente sezione Scopri');
assert.ok(!html.includes('Prova a cercare'), 'niente prova a cercare');
assert.ok(!html.includes('Fonti prezzi'), 'niente fonti prezzi');
for (const hook of ['checklist-assign','checklist-reject','Sì, è questo','No, non è questo']) assert.ok(html.includes(hook),'missing checklist confirm hook '+hook);
assert.ok(api.tokenMatchScore('moistur','moisture')>=.7);
assert.ok(api.tokenMatchScore('clinque','clinique')>=.7);
assert.ok(api.searchQueryVariants('Moisture Surge Clinique crema').some(v=>/clinique/i.test(v)));
for (const hook of ['Salva backup','Ripristina backup','id="backupFile"']) assert.ok(html.includes(hook),'missing backup hook '+hook);
assert.equal(api.classifyProduct('Olio Denso Detergente Struccante Multiuso'), 'Detergente oleoso');
for (const hook of ['Cerca con una foto','searchPhotoFile','manualProductPhoto','Foto del prodotto']) assert.ok(html.includes(hook),'missing photo hook '+hook);
assert.equal(api.queryFromPhotoText('VERALAB Luce Liquida 100 ml'), 'VERALAB Luce Liquida');
console.log('test_boot_resiliente: all assertions passed');
