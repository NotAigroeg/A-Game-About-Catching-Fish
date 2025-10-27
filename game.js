function $(id){ return document.getElementById(id); }
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function rand(a,b){ return Math.random()*(b-a)+a; }
function rint(a,b){ return Math.floor(rand(a,b+1)); }
function now(){ return (performance && performance.now) ? performance.now() : Date.now(); }
function cap(s){ return s ? s[0].toUpperCase()+s.slice(1) : s; }
function ordinal(n){
  var suffixes = ['th','st','nd','rd'];
  var v = Math.abs(n) % 100;
  if(v >= 11 && v <= 13) return n + 'th';
  var tail = v % 10;
  return n + (suffixes[tail] || 'th');
}

function fmtMoney(v){
  var num = Number(v||0);
  var prefix = num < 0 ? '-£' : '£';
  return prefix + Math.abs(num).toFixed(2);
}

var els = window.els || {};
window.els = els;

var SEASONS = ['Spring','Summer','Autumn','Winter'];

/* pond/inventory */
var POND_COLS=48, POND_ROWS=28;
var SLOTS_PER_PAGE = 50;
var INIT_CAPACITY = 3;
var MAX_ROD_LEVEL=12, MAX_BAIT_LEVEL=6, MAX_LINE_LEVEL=5;

/* global state (restored) */
var state = {
  money: 0,
  qt: 0,
  exp: 0,
  level: 0,
  xp: 0,
  xpNext: 5,
  fishFarm: [], // Array to store fish in the farm

  rodLevel: 0,
  lineLevel: 0,
  baitLevel: 0,

  capacity: INIT_CAPACITY,
  inventory: new Array(INIT_CAPACITY).fill(null),
  equipment: { hat: null, shirt: null, hook: null, tackle: null, pants: null, boots: null },
  lastSold: null,
  achievements: { totalFishCaught: 0, unlocked: {} },
  achievementsPage: 0,

  hasRod2: false,

  phase: 'idle',
  phase2: 'idle',
  manualMode: false,
  manualMode2: false,
  t0:0, t1:0, total:0,
  t0_2:0, t1_2:0, total2:0,
  timers:  { wait:0, expire:0, guard:0, raf:0 },
  timers2: { wait:0, expire:0, guard:0, raf:0 },
  reelGame: null,
  reelGame2: null,
  noAutoUntil: 0,
  noAutoUntil2: 0,

  autoCast: false,
  autoReel: false,
  autoCastOn: false,
  autoReelOn: false,
  autoCastOn2: false,
  autoReelOn2: false,

  pondHealth: 100,
  pondGrid: null,
  pondTint: null,

  current: null,
  current2: null,

  currentBiome: 'Plains',

  shopTab: 'exp',
  shopPage: 0,
  shopHidePurchased: false,
  shopItemsPerPage: 18,
  // Darby ticket rotation + cooldown
  darbyTab: 'exp',
  darbyNextAt: 0,
  // Darby event state
  dc: 0,
  darbyActive:false,
  darbyEndsAt:0,
  darbyList:[],
  darbyGame:null,
  _darbyRaf:0,
  invPage: 0,
  compendiumPage: 0,
  fishDex: {},
  trophies: [null,null,null,null,null,null],
  trophyAssignSlot: -1,

  quests: { rerolls:1, nextGrantAt:0, slots:[], maxSlots:3 },

  // Ingredient queue slots to stage next brew
  alchemyQueueSlots: 3,
  // Number of concurrent alchemy progress bars (default 3)
  alchemyBars: 3,
  junkRecyclerSel: null,
  _selectingRecycler: false,
  junkRecyclerJobs: [null, null],
  junkRecyclerQueue: [],
  junkRecyclerPending: [],
  junkRecyclerRewards: [],
  // farm assignment helper (index of slot being assigned when adding from inventory)
  _farmAssignSlot: -1,
  // Pond grass texture helpers (image + canvas pattern)
  _pondGrassImg: null,
  _pondGrassKey: '',
  _pondGrassPattern: null,
  _pondGrassScale: 2.0,
  // Challenges
  activeChallenge: 0,
  challenge2Completions: 0,
  challenge2MaxCompletions: 5,
  castSpeedMult: 1
};

// Fish farm breeding engine (per-slot concurrent timers)
state._fishFarmBreedIntervalMs = 5 * 60 * 1000;
state._fishFarmTicker = 0;
if(!Array.isArray(state._fishFarmBreedTimers) || state._fishFarmBreedTimers.length !== 6){ state._fishFarmBreedTimers = [0,0,0,0,0,0]; }
if(!Array.isArray(state._fishFarmBreedIntervals) || state._fishFarmBreedIntervals.length !== 6){ state._fishFarmBreedIntervals = [state._fishFarmBreedIntervalMs,state._fishFarmBreedIntervalMs,state._fishFarmBreedIntervalMs,state._fishFarmBreedIntervalMs,state._fishFarmBreedIntervalMs,state._fishFarmBreedIntervalMs]; }
if(!Array.isArray(state._fishFarmPendingFarm) || state._fishFarmPendingFarm.length !== 6){ state._fishFarmPendingFarm = [[],[],[],[],[],[]]; }
if(!Array.isArray(state._fishFarmActiveJobs) || state._fishFarmActiveJobs.length !== 6){ state._fishFarmActiveJobs = [null,null,null,null,null,null]; }

function ensureFishFarmArrays(){
  if(!Array.isArray(state._fishFarmBreedTimers) || state._fishFarmBreedTimers.length !== 6){ state._fishFarmBreedTimers = [0,0,0,0,0,0]; }
  if(!Array.isArray(state._fishFarmBreedIntervals) || state._fishFarmBreedIntervals.length !== 6){
    state._fishFarmBreedIntervals = [];
  }
  if(!Array.isArray(state._fishFarmActiveJobs) || state._fishFarmActiveJobs.length !== 6){
    state._fishFarmActiveJobs = [];
  }
  if(!Array.isArray(state._fishFarmPendingFarm)){ state._fishFarmPendingFarm = []; }
  for(var i=0;i<6;i++){
    if(i >= state._fishFarmPendingFarm.length){
      state._fishFarmPendingFarm[i] = [];
    }else if(!Array.isArray(state._fishFarmPendingFarm[i])){
      var existing = state._fishFarmPendingFarm[i];
      state._fishFarmPendingFarm[i] = existing ? [existing] : [];
    }
    if(i >= state._fishFarmBreedIntervals.length){
      state._fishFarmBreedIntervals[i] = state._fishFarmBreedIntervalMs;
    }else if(typeof state._fishFarmBreedIntervals[i] !== 'number' || !isFinite(state._fishFarmBreedIntervals[i])){
      state._fishFarmBreedIntervals[i] = state._fishFarmBreedIntervalMs;
    }
    if(i >= state._fishFarmActiveJobs.length){
      state._fishFarmActiveJobs[i] = null;
    }else if(state._fishFarmActiveJobs[i] && typeof state._fishFarmActiveJobs[i] !== 'object'){
      state._fishFarmActiveJobs[i] = null;
    }
  }
  if(state._fishFarmPendingFarm.length > 6){ state._fishFarmPendingFarm.length = 6; }
  if(state._fishFarmBreedIntervals.length > 6){ state._fishFarmBreedIntervals.length = 6; }
  if(state._fishFarmActiveJobs.length > 6){ state._fishFarmActiveJobs.length = 6; }
}

function ensureFishFarmTimer(){
  try{
    ensureFishFarmArrays();
    var hasParents = state.fishFarm && state.fishFarm.some(function(it){ return !!it; });
    if(!hasParents) return;
    if(state._fishFarmTicker) return;
    function tick(){
      try{
        ensureFishFarmArrays();
        var baseInterval = state._fishFarmBreedIntervalMs || (5 * 60 * 1000);
        var nowMs = Date.now();
        var parentIndices = [];
        var parentFish = [];
        if(state.fishFarm){
          for(var pi=0; pi<state.fishFarm.length; pi++){
            var pf = state.fishFarm[pi];
            if(pf){ parentIndices.push(pi); parentFish.push(pf); }
          }
        }
        if(parentFish.length === 0){
          for(var clr=0; clr<6; clr++){
            state._fishFarmActiveJobs[clr] = null;
            state._fishFarmBreedIntervals[clr] = baseInterval;
          }
          if(els.fishFarmGrid && els.fishFarmGrid.isConnected){ updateFishFarmUi(nowMs); }
          state._fishFarmTicker = 0;
          return;
        }

        function startJobFor(idx){
          if(parentFish.length === 0) return null;
          var pick = Math.floor(Math.random() * parentFish.length);
          var parent = parentFish[pick];
          if(!parent) return null;
          var parentSlot = parentIndices[pick];
          var rng = lengthRangeFor(parent.species);
          var len = Math.round(rand(rng[0], rng[1]));
          var rar = weightedRarity();
          var price = +priceFromLength(len, parent.species).toFixed(2);
          var duration = Math.round(baseInterval * rarityBreedMultiplier(rar));
          if(!isFinite(duration) || duration <= 0){ duration = baseInterval; }
          var child = { type:'fish', species: parent.species, lengthCm: len, rarity: rar, price: price, parentSlot: parentSlot };
          var job = { start: nowMs, duration: duration, fish: child };
          state._fishFarmActiveJobs[idx] = job;
          state._fishFarmBreedTimers[idx] = nowMs;
          state._fishFarmBreedIntervals[idx] = duration;
          return job;
        }

        for(var i=0;i<6;i++){
          var queue = state._fishFarmPendingFarm[i];
          if(!Array.isArray(queue)){ queue = state._fishFarmPendingFarm[i] = queue ? [queue] : []; }

          var job = state._fishFarmActiveJobs[i];
          if(!job){ job = startJobFor(i); }

          if(job){
            var duration = job.duration || baseInterval;
            var elapsed = nowMs - job.start;
            if(elapsed >= duration){
              queue.push(job.fish);
              log('Fish Farm bred a '+job.fish.species+' ('+job.fish.lengthCm+' cm, '+cap(job.fish.rarity)+') in slot '+(i+1)+'.');
              state._fishFarmActiveJobs[i] = null;
              state._fishFarmBreedTimers[i] = nowMs;
              state._fishFarmBreedIntervals[i] = baseInterval;
              job = startJobFor(i);
            }
          }
        }
        if(els.fishFarmGrid && els.fishFarmGrid.isConnected){ updateFishFarmUi(nowMs); }
        state._fishFarmTicker = requestAnimationFrame(tick);
      }catch(_){ state._fishFarmTicker = 0; }
    }
    state._fishFarmTicker = requestAnimationFrame(tick);
  }catch(_){ state._fishFarmTicker = 0; }
}

function stopFishFarmTimer(){
  try{
    if(state._fishFarmTicker){
      cancelAnimationFrame(state._fishFarmTicker);
      state._fishFarmTicker = 0;
    }
  }catch(_){ }
}

function formatFarmTime(ms){
  var totalSeconds = Math.max(0, Math.floor(ms / 1000));
  var minutes = Math.floor(totalSeconds / 60);
  var seconds = totalSeconds % 60;
  return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
}

function rarityBreedMultiplier(rarity){
  var r = (rarity || 'common').toLowerCase();
  if(r === 'legendary') return 1.5;
  if(r === 'epic') return 1.3;
  if(r === 'rare') return 1.2;
  if(r === 'uncommon') return 1.1;
  return 1.0;
}

function updateFishFarmUi(nowMs){
  try{
    var grid = els.fishFarmGrid; if(!grid) return;
    ensureFishFarmArrays();
    var defaultInterval = state._fishFarmBreedIntervalMs || (5 * 60 * 1000);
    var anyParents = Array.isArray(state.fishFarm) ? state.fishFarm.some(function(it){ return !!it; }) : false;
    var totalPending = 0;
    for(var i=0;i<6;i++){
      var fillEl = document.getElementById('farmProgFill'+i);
      var textEl = document.getElementById('farmProgText'+i);
      var queue = state._fishFarmPendingFarm[i];
      if(!Array.isArray(queue)){ queue = state._fishFarmPendingFarm[i] = queue ? [queue] : []; }
      var pendingCount = queue.length;
      totalPending += pendingCount;

      var job = state._fishFarmActiveJobs[i] || null;
  var hasParent = anyParents;
      var frac = 0;
      var label = hasParent ? 'Preparing...' : 'IDLE';

      if(job){
        var duration = job.duration || defaultInterval;
        if(!isFinite(duration) || duration <= 0){ duration = defaultInterval; }
        var elapsed = Math.max(0, nowMs - job.start);
        if(elapsed > duration){ elapsed = duration; }
        var remaining = Math.max(0, duration - elapsed);
        frac = Math.max(0, Math.min(1, duration ? elapsed / duration : 0));
        label = formatFarmTime(remaining);
      }else if(pendingCount){
        frac = 0;
        label = 'Ready!';
      }else if(!hasParent){
        label = 'IDLE';
      }

      if(fillEl) fillEl.style.width = (frac * 100).toFixed(1) + '%';
      if(textEl) textEl.textContent = label;
    }

    var labelEl = grid.querySelector('#collectAllFarmBtn .label');
    if(labelEl){ labelEl.textContent = 'Collect Fish (' + totalPending + ')'; }

  }catch(_){ }
}

function collectFishFarmPending(){
  try{
    ensureFishFarmArrays();
    var collected = 0;
    var availableSlots = 0;
    for(var i=0;i<state.capacity;i++){
      if(!state.inventory[i]) availableSlots++;
    }
    for(var idx=0; idx<6; idx++){
      var queue = state._fishFarmPendingFarm[idx];
      if(!Array.isArray(queue)){ queue = state._fishFarmPendingFarm[idx] = queue ? [queue] : []; }
      while(queue.length && availableSlots > 0){
        var fish = queue.shift();
        if(addToInventory(fish)){
          collected++;
          availableSlots--;
          log('Collected '+fish.species+' ('+(fish.lengthCm||'')+' cm) from Fish Farm.');
        }else{
          queue.unshift(fish);
          availableSlots = 0;
          log('Inventory full — could not collect farmed fish.');
          break;
        }
      }
      if(queue.length === 0 && !state._fishFarmActiveJobs[idx]){
        state._fishFarmBreedTimers[idx] = Date.now();
        state._fishFarmBreedIntervals[idx] = state._fishFarmBreedIntervalMs;
      }
    }
    renderFishFarm();
    if(collected > 0){
      renderInventoryPreview();
      if(els.inventoryModal && els.inventoryModal.getAttribute && els.inventoryModal.getAttribute('aria-hidden') === 'false'){
        renderInventoryFull();
      }
    }
    return collected > 0;
  }catch(_){ return false; }
}

// Dev helpers (exposed to window) -------------------------------------------------
// Use these in DevTools to test the Fish Farm quickly without waiting for the interval.
try{
  window.dev_setFishFarmBiome = function(){ state.currentBiome = 'Fish Farm'; renderAll(); console.log('[DEV] set state.currentBiome = "Fish Farm" and refreshed UI'); };
  window.dev_addSampleFishToFarm = function(spec, len){
    var fallbackSpecies = spec;
    if(!fallbackSpecies){
      if(Array.isArray(FISH_SOURCE_ROWS) && FISH_SOURCE_ROWS.length){
        fallbackSpecies = FISH_SOURCE_ROWS[0] && (FISH_SOURCE_ROWS[0].name || FISH_SOURCE_ROWS[0].species);
      }
      if(!fallbackSpecies){
        var biomeKeys = Object.keys(FISH_BY_BIOME||{});
        if(biomeKeys.length){
          var firstList = FISH_BY_BIOME[biomeKeys[0]] || [];
          if(firstList.length){ fallbackSpecies = firstList[0].name || firstList[0].species; }
        }
      }
      if(!fallbackSpecies){ fallbackSpecies = 'Sample Fish'; }
    }
    var l = len || 20;
    var fish = { type:'fish', species: fallbackSpecies, lengthCm: l, rarity: 'common', price: +(priceFromLength(l,fallbackSpecies)||1).toFixed(2) };
    var ok = addToFishFarm(fish);
    console.log('[DEV] addToFishFarm ->', ok, fish);
    return ok;
  };
  window.dev_breedNow = function(){
    try{
      ensureFishFarmArrays();
      var nowTs = Date.now();
      var interval = state._fishFarmBreedIntervalMs || (5 * 60 * 1000);
      for(var i=0;i<6;i++){
        if(state.fishFarm[i]){
          state._fishFarmBreedTimers[i] = nowTs - interval;
        }
      }
      ensureFishFarmTimer();
      updateFishFarmUi(nowTs);
      console.log('[DEV] forced Fish Farm timers to complete immediately');
    }catch(e){ console.error(e); }
  };
  window.dev_collectPending = function(){ var ok = collectFishFarmPending(); console.log('[DEV] collectFishFarmPending ->', ok); return ok; };
  window.dev_setPondGrassScale = function(s){ try{ var n = Number(s) || 1; state._pondGrassScale = Math.max(0.25, n); state._pondGrassPattern = null; state._pondGrassTile = null; renderAll(); console.log('[DEV] set pond grass scale ->', state._pondGrassScale); }catch(e){ console.error(e); } };
}catch(_){ }



// Alchemy RAF handle for smooth progress updates
var _alcRaf = 0;
function _alchemyRafTick(){
  try{
    updateAlchemyProgress();
    updateJunkRecyclerProgress();
    if((state.alchemyJobs && state.alchemyJobs.length>0) || hasActiveRecyclerJobs()){
      _alcRaf = requestAnimationFrame(_alchemyRafTick);
    }else{
      _alcRaf = 0;
    }
  }catch(_){ _alcRaf = 0; }
}
function ensureAlchemyRaf(){
  try{
    if(!_alcRaf && ((state.alchemyJobs && state.alchemyJobs.length>0) || hasActiveRecyclerJobs())){
      _alcRaf = requestAnimationFrame(_alchemyRafTick);
    }
  }catch(_){ }
}

/* Data derived from tables.json */
var FISH_SOURCE_ROWS = [];
var FISH_BY_BIOME = Object.create(null);
var FISH_BY_SPECIES = Object.create(null);
var JUNK_LIST = [];
var JUNK_META_BY_NAME = Object.create(null);
var REAGENT_LIST = [];
var REAGENT_META_BY_NAME = Object.create(null);
var FISH_TABLES_READY = false;
var FISH_TABLES_PROMISE = null;

// Base fish pricing boundaries used to derive sell values from length
var MIN_FISH_PRICE = 0.75;
var START_PRICE_CAP = 120;

var HOOK_BASE_PRICE = {
  common: 6,
  uncommon: 12,
  rare: 24,
  epic: 60,
  legendary: 150
};
var BOOT_BASE_PRICE = {
  common: 1.5,
  uncommon: 3,
  rare: 5,
  epic: 8,
  legendary: 12
};
var REAGENT_BASE_PRICE = {
  common: 0.4,
  uncommon: 0.9,
  rare: 1.8,
  epic: 3.6,
  legendary: 6.5
};
var RARITY_ORDER = ['common','uncommon','rare','epic','legendary'];

var CAST_TIME_MS = 6000;
var MANUAL_CAST_MS = 3500;
var MANUAL_WAIT_MIN_MS = 1500;
var MANUAL_WAIT_MAX_MS = 4000;

var BASE_WINDOW_MS = 4000;
var MIN_WINDOW_MS = 1200;
var BITE_DELAY_MIN_MS = 6000;
var BITE_DELAY_MAX_MS = 15000;

var PHASE_SPLITS = { dawn: 0.2, day: 0.65, dusk: 0.85 };

var REEL_ZONE_MIN = 0.1;
var REEL_ZONE_MAX = 0.75;
var REEL_ZONE_WIDTH = 0.18;
var REEL_SLIDER_SPEED = 0.6;
var REEL_GAME_MS = 4500;

var DARBY_REEL_SLIDER_SPEED = 0.7;
var DARBY_DURATION_MS = 3 * 60 * 1000;

var JUNK_RECYCLER_DURATION_MS = 2 * 60 * 1000;

function rarityIndex(rarity){
  try{
    var key = String(rarity||'common').toLowerCase();
    var idx = RARITY_ORDER.indexOf(key);
    return idx >= 0 ? idx : 0;
  }catch(_){ return 0; }
}

function normalizeBiomeName(rawBiome){
  try{
    var name = String(rawBiome||'').trim();
    return name || 'Plains';
  }catch(_){ return 'Plains'; }
}
function normalizeCatchType(rawType){
  var t = String(rawType||'').trim().toLowerCase();
  if(!t) return 'fish';
  return t;
}
function ensureFishMeta(species){
  try{
    var name = String(species||'').trim();
    if(!name) return null;
    var key = name.toLowerCase();
    var meta = FISH_BY_SPECIES[key];
    if(!meta){
      meta = { name:name, biomes:[] };
      FISH_BY_SPECIES[key] = meta;
    }else if(!Array.isArray(meta.biomes)){
      meta.biomes = meta.biomes ? [].concat(meta.biomes) : [];
      meta.name = meta.name || name;
    }
    return meta;
  }catch(_){ return null; }
}
function fishMeta(species){
  try{
    var key = String(species||'').trim().toLowerCase();
    return key ? (FISH_BY_SPECIES[key] || null) : null;
  }catch(_){ return null; }
}
function storeFishMeta(entry){
  if(!entry || !entry.name) return;
  var meta = ensureFishMeta(entry.name);
  if(!meta) return;
  if(entry.len && entry.len.length===2){ meta.len = entry.len.slice(); }
  if(entry.icon){ meta.icon = entry.icon; }
  if(entry.type){ meta.type = entry.type; }
  if(entry.rarity){ meta.rarity = entry.rarity; }
  if(entry.biome){
    if(meta.biomes.indexOf(entry.biome) === -1){ meta.biomes.push(entry.biome); }
    meta.biome = meta.biomes[0];
  }
}
function resetLootTables(){
  FISH_SOURCE_ROWS = [];
  FISH_BY_BIOME = Object.create(null);
  FISH_BY_SPECIES = Object.create(null);
  JUNK_LIST = [];
  JUNK_META_BY_NAME = Object.create(null);
  REAGENT_LIST = [];
  REAGENT_META_BY_NAME = Object.create(null);
  FISH_TABLES_READY = false;
}
function ingestFishTables(rows){
  try{
    resetLootTables();
    var tableRows = rows;
    if(!Array.isArray(tableRows) && tableRows && Array.isArray(tableRows.rows)){
      tableRows = tableRows.rows;
    }
    if(!Array.isArray(tableRows)){
      throw new Error('tables.json must be an array of rows');
    }
    FISH_SOURCE_ROWS = tableRows.slice();
    for(var i=0;i<FISH_SOURCE_ROWS.length;i++){
      var row = FISH_SOURCE_ROWS[i];
      if(!row || typeof row!=='object') continue;
      var type = normalizeCatchType(row.type);
      var biome = normalizeBiomeName(row.biome);
      var name = String(row.name||'').trim();
      if(!name) continue;
      var len = null;
      if(row.length_cm && row.length_cm.min != null && row.length_cm.max != null){
        var lenMin = Number(row.length_cm.min);
        var lenMax = Number(row.length_cm.max);
        if(isFinite(lenMin) && isFinite(lenMax)){ len = [lenMin, lenMax]; }
      }else if(Array.isArray(row.length) && row.length.length === 2){
        var lenMinAlt = Number(row.length[0]);
        var lenMaxAlt = Number(row.length[1]);
        if(isFinite(lenMinAlt) && isFinite(lenMaxAlt)){ len = [lenMinAlt, lenMaxAlt]; }
      }
      var icon = row.icon ? String(row.icon) : null;
      if(type === 'fish'){
        if(!FISH_BY_BIOME[biome]){ FISH_BY_BIOME[biome] = []; }
        var entry = { name:name, type:type };
        if(len){ entry.len = len.slice(); }
        if(icon){ entry.icon = icon; }
        FISH_BY_BIOME[biome].push(entry);
        storeFishMeta({ name:name, len:entry.len, icon:icon, biome:biome, type:type });
      }else if(type === 'junk'){
        if(JUNK_LIST.indexOf(name) === -1){ JUNK_LIST.push(name); }
        JUNK_META_BY_NAME[name.toLowerCase()] = { name:name, icon:icon, biome:biome };
        storeFishMeta({ name:name, len:len, icon:icon, biome:biome, type:type });
      }else if(type === 'reagent'){
        var rarity = row.rarity ? String(row.rarity).trim().toLowerCase() : 'common';
        var reagentEntry = { name:name, rarity:rarity, icon:icon };
        REAGENT_LIST.push(reagentEntry);
        REAGENT_META_BY_NAME[name.toLowerCase()] = reagentEntry;
        storeFishMeta({ name:name, len:len, icon:icon, biome:biome, type:type, rarity:rarity });
      }else{
        storeFishMeta({ name:name, len:len, icon:icon, biome:biome, type:type });
      }
    }
    if(JUNK_LIST.length){
      JUNK_LIST.sort(function(a,b){ return String(a).localeCompare(String(b)); });
    }
    if(REAGENT_LIST.length){
      REAGENT_LIST.sort(function(a,b){ return String(a && a.name).localeCompare(String(b && b.name)); });
    }
    FISH_TABLES_READY = true;
  }catch(err){
    console.error('Failed to ingest tables.json', err);
    resetLootTables();
    FISH_TABLES_READY = true;
  }
}
async function ensureFishTablesLoaded(){
  if(FISH_TABLES_READY) return;
  if(FISH_TABLES_PROMISE) return FISH_TABLES_PROMISE;
  FISH_TABLES_PROMISE = (async function(){
    try{
      var resp = await fetch('tables.json', { cache:'no-cache' });
      if(!resp.ok){ throw new Error('tables.json fetch failed with status '+resp.status); }
      var data = await resp.json();
      ingestFishTables(data);
    }catch(err){
      console.error('Failed to load tables.json', err);
      resetLootTables();
      FISH_TABLES_READY = false;
      FISH_TABLES_PROMISE = null;
      throw err;
    }
  })();
  return FISH_TABLES_PROMISE;
}
function iconForSpecies(species){
  var meta = fishMeta(species);
  if(meta && meta.icon){
    if(meta.icon.indexOf('http://') === 0 || meta.icon.indexOf('https://') === 0){
      return meta.icon;
    }
    return meta.icon;
  }
  return null;
}
function iconForJunk(name){
  try{
    var key = String(name||'').trim().toLowerCase();
    if(!key) return null;
    var meta = JUNK_META_BY_NAME[key];
    return meta && meta.icon ? meta.icon : null;
  }catch(_){ return null; }
}
function iconForReagent(name){
  try{
    var key = String(name||'').trim().toLowerCase();
    if(!key) return null;
    var meta = REAGENT_META_BY_NAME[key];
    return meta && meta.icon ? meta.icon : null;
  }catch(_){ return null; }
}
function renderFishIcon(target, species, explicitIcon){
  try{
    var icon = explicitIcon || iconForSpecies(species);
    if(!icon) return false;
    target.classList.add('has-icon');
    target.textContent = '';
    var img = document.createElement('img');
    img.className = 'fish-icon';
    img.loading = 'lazy';
    img.src = icon;
    img.alt = species || 'Item';
    target.appendChild(img);
    return true;
  }catch(_){ return false; }
}
function applyItemIcon(target, item){
  try{
    if(!target || !item) return false;
    if(item.type === 'fish'){
      return renderFishIcon(target, item.species, item.icon);
    }
    var iconSrc = null;
    if(item.icon && typeof item.icon === 'string'){ iconSrc = item.icon; }
    if(!iconSrc){
      if(item.type === 'junk'){ iconSrc = iconForJunk(item.name); }
      else if(item.type === 'reagent'){ iconSrc = iconForReagent(item.name); }
    }
    if(iconSrc){
      target.classList.add('has-icon');
      target.textContent = '';
      var img = document.createElement('img');
      img.className = 'fish-icon';
      img.loading = 'lazy';
      img.src = iconSrc;
      img.alt = item.name || item.species || item.type || 'Item';
      target.appendChild(img);
      return true;
    }
  }catch(_){ }
  return false;
}
/* Biome metadata: mark special biomes that change catch behavior
   key is lower-cased biome name when looked up via helpers */
var BIOME_META_BASE = {
  'dark ocean': { catchable: false, behavior: 'nothing', tag: 'Empty', message: 'the water seems quiet.' },
  'scrapsylvania': { catchable: false, behavior: 'nothing', tag: 'Empty', message: 'Only rusted scrap drifts here.' },
  'fish hole': { catchable: false, behavior: 'nothing', tag: 'Empty', message: 'Fish Hole: nothing bites in the abyss.' },
  'fish farm':  { catchable: false, behavior: 'farm', tag: 'Fish Farm', message: 'Fish Farm: catches go to the farm or become junk.' }
};
var BIOME_META = Object.assign({}, BIOME_META_BASE);

function resetBiomeMeta(){
  BIOME_META = Object.assign({}, BIOME_META_BASE);
}
function applyBiomeMetaOverride(name, override){
  try{
    if(!name || !override) return;
    var key = String(name).trim().toLowerCase();
    if(!key) return;
    var cur = BIOME_META[key] || {};
    var next = Object.assign({}, cur);
    if(Object.prototype.hasOwnProperty.call(override, 'catchable')){
      next.catchable = override.catchable;
    }
    if(override.behavior){ next.behavior = override.behavior; }
    if(Object.prototype.hasOwnProperty.call(override, 'tag') && override.tag != null){ next.tag = override.tag; }
    if(Object.prototype.hasOwnProperty.call(override, 'message') && override.message != null){ next.message = override.message; }
    if(Object.keys(next).length){
      BIOME_META[key] = next;
    }
  }catch(_){ }
}
function getBiomeMeta(name){ try{ if(!name) return {}; return BIOME_META[(String(name).toLowerCase())] || {}; }catch(_){ return {}; } }

function updateJunkRecyclerProgress(){
  try{
    ensureJunkRecyclerState();
    var fills = [els.junkRecyclerProgFill0, els.junkRecyclerProgFill1];
    var texts = [els.junkRecyclerProgText0, els.junkRecyclerProgText1];
    var statusEls = [els.junkRecyclerProgStatus0, els.junkRecyclerProgStatus1];
    var jobs = state.junkRecyclerJobs || [];
    var rewardCount = state.junkRecyclerRewards.length;
    var rewardNote = rewardCount>0 ? (' '+rewardCount+' reagent'+(rewardCount===1?'':'s')+' ready to claim.') : '';
    updateRecyclerClaimButton();

    var activeNames = [];
    var nowMs = now();
    for(var i=0;i<jobs.length;i++){
      var fillEl = fills[i];
      var textEl = texts[i];
      var job = jobs[i] || null;
      if(!job){
        if(fillEl) fillEl.style.width = '0%';
        if(textEl) textEl.textContent = '';
        if(statusEls[i]) statusEls[i].textContent = 'Idle.';
        continue;
      }
      var total = job.duration || 1;
      var rem = Math.max(0, (job.endAt||0) - nowMs);
      if(rem <= 0){
        completeJunkRecycler(i);
        return updateJunkRecyclerProgress();
      }
      var frac = total>0 ? Math.max(0, Math.min(1, (total - rem)/total)) : 0;
      if(fillEl) fillEl.style.width = (frac * 100).toFixed(3) + '%';
      var remainTxt = formatHMS(rem);
      if(textEl) textEl.textContent = remainTxt;
      if(statusEls[i]){
        var label = job.sourceName || 'junk';
        statusEls[i].textContent = 'Recycling '+label;
      }
      activeNames.push(job.sourceName || 'junk');
    }
    for(var sIdx=0; sIdx<statusEls.length; sIdx++){
      if(!statusEls[sIdx]) continue;
      var jobRef = jobs[sIdx] || null;
      if(jobRef){
        var qLen = state.junkRecyclerQueue.length + (state.junkRecyclerSel ? 1 : 0);
        var suffix = qLen ? ' ('+qLen+' waiting)' : '';
        statusEls[sIdx].textContent = 'Recycling '+(jobRef.sourceName || 'junk')+suffix;
      }else if(state.junkRecyclerSel){
        statusEls[sIdx].textContent = 'Ready.';
      }else if(state.junkRecyclerQueue.length){
        statusEls[sIdx].textContent = 'Queued.';
      }else{
        statusEls[sIdx].textContent = 'Idle.';
      }
      if(rewardNote && !jobRef){
        statusEls[sIdx].textContent += rewardNote;
      }
    }
  }catch(_){ }
}

function showTip(content, x, y){
  try{
    var t = $('tooltip'); if(!t) return;
    var html = '';
    if(typeof content === 'string'){ html = content; }
    else if(content && typeof content === 'object'){
      if(content.nodeType === 1){ html = content.innerHTML; }
      else if(Array.isArray(content)){ html = content.join(''); }
      else if(typeof content.html === 'string'){ html = content.html; }
      else { html = String(content); }
    }else{
      html = String(content||'');
    }
    t.innerHTML = html;
    t.style.display = 'block';

    var padX = 16, padY = 12;
    var pointerX = 0, pointerY = 0;
    var evt = null;
    if(x && typeof x === 'object'){ evt = x; }
    else if(y && typeof y === 'object'){ evt = y; }

    if(evt){
      if(typeof evt.clientX === 'number') pointerX = evt.clientX;
      else if(typeof evt.pageX === 'number') pointerX = evt.pageX - (window.scrollX||0);
      if(typeof evt.clientY === 'number') pointerY = evt.clientY;
      else if(typeof evt.pageY === 'number') pointerY = evt.pageY - (window.scrollY||0);
    }else{
      if(typeof x === 'number' && isFinite(x)) pointerX = x;
      else if(isFinite(showTip._lastX)) pointerX = showTip._lastX;
      if(typeof y === 'number' && isFinite(y)) pointerY = y;
      else if(isFinite(showTip._lastY)) pointerY = showTip._lastY;
    }

    if(!isFinite(pointerX)) pointerX = 0;
    if(!isFinite(pointerY)) pointerY = 0;

    var vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    var width = t.offsetWidth || 0;
    var height = t.offsetHeight || 0;

    var left = pointerX + padX;
    var top = pointerY + padY;

    if(left + width > vw - 8){ left = Math.max(8, pointerX - width - padX); }
    if(top + height > vh - 8){ top = Math.max(8, pointerY - height - padY); }
    if(left < 8) left = 8;
    if(top < 8) top = 8;

    t.style.left = left + 'px';
    t.style.top  = top + 'px';

    showTip._lastX = pointerX;
    showTip._lastY = pointerY;
  }catch(_){ }
}

function hideTip(){ var t=$('tooltip'); if(t) t.style.display='none'; }
function setLabel(el, text){ if(!el) return; var l=el.querySelector('.label'); if(l) l.textContent=text; else el.textContent=text; }
function setIdleLabel(el){
  if(!el) return;
  var isRod2 = (els && el === els.action2);
  var autoReady = state.autoCast && (isRod2 ? state.autoCastOn2 : state.autoCastOn);
  var biome = (state.currentBiome||'').toLowerCase();
  var meta = getBiomeMeta(state.currentBiome);
  var nonCatchable = !!(meta && meta.catchable === false);
  var metaMsg = (meta && meta.message) ? meta.message : 'Nothing here.';
  var hungry = (biome === 'dark ocean' && hasInsanityFish());
  var quiet = (biome === 'dark ocean' && !hungry);
  var disableIdle = nonCatchable && (meta && meta.behavior !== 'farm') && !hungry;
  var label;
  if(isRod2){
    if(!state.hasRod2){
      label = 'Rod 2: Locked';
    }else if(hungry){
      label = 'Rod 2: the water seems hungry';
    }else if(nonCatchable){
      label = 'Rod 2: '+metaMsg;
    }else if(autoReady){
      label = 'Rod 2: Auto casting when ready...';
    }else{
      label = 'Rod 2: Idle. Click Cast to start.';
    }
  }else{
    if(hungry){
      label = 'the water seems hungry';
    }else if(nonCatchable){
      label = metaMsg;
    }else{
      label = autoReady ? 'Auto casting when ready...' : 'Idle. Click Cast to start.';
    }
  }
  setPhaseClassFor(el, null);
  setLabel(el, label);
  if(disableIdle){
    disable(el);
    if(quiet){ el.classList.add('is-dark-quiet'); }
    else{ el.classList.remove('is-dark-quiet'); }
  }else{
    if(!(isRod2 && !state.hasRod2)) enable(el);
    el.classList.remove('is-dark-quiet');
  }
}
function log(msg, opts){
  var el=els.log; if(!el) return;
  var n=document.createElement('div');
  if(opts&&opts.bold){ var s=document.createElement('strong'); s.textContent=msg; n.appendChild(s); }
  else n.textContent=msg;
  el.appendChild(n);
  el.scrollTop = el.scrollHeight;
}

function openConfirm(opts){
  var o = opts||{};
  if(!els.confirmModal) return false;
  if(els.confirmTitle) els.confirmTitle.textContent = o.title || 'Confirm';
  if(els.confirmText) els.confirmText.textContent = o.text || '';
  function setBtnText(btn, txt){ if(!btn) return; var s=btn.querySelector('.label'); if(s) s.textContent=txt; else btn.textContent=txt; }
  setBtnText(els.confirmOk, o.okLabel||'OK');
  setBtnText(els.confirmCancel, o.cancelLabel||'Cancel');
  els.confirmModal.setAttribute('aria-hidden','false');
  // remove any prior handler
  if(window._confirmOkHandler && els.confirmOk){ els.confirmOk.removeEventListener('click', window._confirmOkHandler); }
  window._confirmOkHandler = function(){ try{ closeConfirm(); window._confirmCancelAction = null; if(typeof o.onOk==='function') o.onOk(); }catch(e){} };
  if(els.confirmOk) els.confirmOk.addEventListener('click', window._confirmOkHandler);
  window._confirmCancelAction = (typeof o.onCancel === 'function') ? o.onCancel : null;
  return true;
}
function closeConfirm(){ if(els.confirmModal) els.confirmModal.setAttribute('aria-hidden','true'); }

// Build a WoW-style fish tooltip (HTML)
function biomeForSpecies(spec){
  try{
    for(var k in FISH_BY_BIOME){
      var arr=FISH_BY_BIOME[k]||[];
      for(var i=0;i<arr.length;i++){ if(arr[i] && arr[i].name===spec) return k; }
    }
  }catch(e){}
  return 'Any';
}
function buildFishTooltip(it){
  var rar = cap(it.rarity||'common');
  var rarCls = 'wow-r-'+(it.rarity||'common');
  var biome = biomeForSpecies(it.species);
  var weather='Any', season='Any', time='Any';
  var price = fmtMoney(sellPrice(it));
  return (
    '<div class="wow-tip">'
    + '<div class="wow-title '+rarCls+'">'+it.species+'</div>'
    + '<div class="wow-line">Length: <strong>'+it.lengthCm+' cm</strong></div>'
    + '<div class="wow-line">Biome: <strong>'+biome+'</strong></div>'
    + '<div class="wow-line">Weather: <strong>'+weather+'</strong></div>'
    + '<div class="wow-line">Season: <strong>'+season+'</strong></div>'
    + '<div class="wow-line">Time: <strong>'+time+'</strong></div>'
    + '<div class="wow-price">Sell: '+price+'</div>'
    + '<div class="wow-line">Shift+Click to lock or unlock</div>'
    + '<div class="wow-line">Right click to sell</div>'
    + '</div>'
  );
}

/* phase split helpers */
function timePhaseForFrac(frac){
  if(frac < PHASE_SPLITS.dawn) return 'Dawn';
  if(frac < PHASE_SPLITS.day)  return 'Day';
  if(frac < PHASE_SPLITS.dusk) return 'Dusk';
  return 'Night';
}
function phaseStartFrac(phase){
  if(phase==='Dawn') return 0;
  if(phase==='Day')  return PHASE_SPLITS.dawn;
  if(phase==='Dusk') return PHASE_SPLITS.day;
  return PHASE_SPLITS.dusk;
}

/* inventory helpers */
function firstEmptySlot(){ for(var i=0;i<state.capacity;i++){ if(!state.inventory[i]) return i; } return -1; }
function ensureCapacitySlots(){
  if(state.inventory.length < state.capacity){
    var add = state.capacity - state.inventory.length;
    for(var i=0;i<add;i++) state.inventory.push(null);
  }
}
function addToFishFarm(fish) {
  if(!fish || fish.type !== 'fish') return false;
  if(fish.locked){ fish.locked = false; }
  // Ensure fixed 6-slot farm
  var targetSlot = -1;
  for(var i=0;i<6;i++){
    if(!state.fishFarm[i]){ targetSlot = i; break; }
  }
  if(targetSlot === -1){
    log('Fish Farm is full.');
    return false;
  }

  var invIdx = -1;
  for(var j=0;j<state.inventory.length;j++){
    if(state.inventory[j] === fish){ invIdx = j; break; }
  }

  state.fishFarm[targetSlot] = fish;
  ensureFishFarmArrays();
  state._fishFarmBreedTimers[targetSlot] = Date.now();
  state._fishFarmBreedIntervals[targetSlot] = state._fishFarmBreedIntervalMs;
  state._fishFarmPendingFarm[targetSlot] = [];
  state._fishFarmActiveJobs[targetSlot] = null;
  if(invIdx >= 0){
    state.inventory[invIdx] = null;
    renderInventoryPreview();
    renderInventoryFull();
  }
  log('Added ' + fish.species + ' to fish farm (slot '+targetSlot+').');
  renderFishFarm();
  ensureFishFarmTimer();
  return true;
}

function addToInventory(item){
  if(!item) return false;
  if(item.type==='fish' && state.talents.fishFilter && shouldFilterAutoSell(item)){
    autoSellFish(item, 'filtered');
    return true;
  }
  var i=firstEmptySlot();
  if(i<0){
    if(item.type==='fish' && state.talents.autoSell){
      autoSellFish(item, 'full');
      return true;
    }
    log('Inventory full - sell items');
    return false;
  }
  state.inventory[i]=item;
  return true;
}
function sellPrice(it){
  if(!it) return 0;
  if(it.type==='fish') return +Math.max(MIN_FISH_PRICE, it.price).toFixed(2);
  if(it.type==='boots') return +((it.price||BOOT_BASE_PRICE[(it.rarity||'common')]).toFixed(2));
  if(it.type==='hook'){
    var base = it.price;
    if(typeof base !== 'number'){ base = HOOK_BASE_PRICE[(it.rarity||'common')] || 6; }
    return +Math.max(0.01, Math.min(9999, base)).toFixed(2);
  }
  if(it.type==='junk'){
    var p = (typeof it.price==='number') ? it.price : 0.1;
    return +Math.max(0.01, Math.min(0.5, p)).toFixed(2);
  }
  if(it.type==='reagent'){
    var base = REAGENT_BASE_PRICE[(it.rarity||'common')] || 0.4;
    var rp = (typeof it.price==='number') ? it.price : base;
    return +Math.max(0.05, Math.min(10, rp)).toFixed(2);
  }
  if(it.type==='potion'){
    var pv = (typeof it.price==='number') ? it.price : 0;
    return +Math.max(0.01, Math.min(9999, pv)).toFixed(2);
  }
  return 0;
}
function setLastSold(item, price){ state.lastSold = { item: JSON.parse(JSON.stringify(item)), price: price }; renderTrash(); }

function itemDisplayName(it){
  if(!it) return 'item';
  if(it.type==='fish'){
    var base = it.species || 'Fish';
    if(it.lengthCm!=null) base += ' ('+it.lengthCm+' cm)';
    return base;
  }
  return it.name || cap(it.type || 'item');
}

function inventoryModalOpen(){
  return !!(els.inventoryModal && els.inventoryModal.getAttribute && els.inventoryModal.getAttribute('aria-hidden')==='false');
}

function isInsanityFish(it){
  if(!it) return false;
  var name = (it.species || it.name || '').toLowerCase();
  return name === 'insanity fish';
}
function findInsanityFishIndex(){
  try{
    for(var i=0;i<state.inventory.length;i++){
      if(isInsanityFish(state.inventory[i])) return i;
    }
  }catch(_){ }
  return -1;
}
function hasInsanityFish(){ return findInsanityFishIndex() >= 0; }
function consumeInsanityFish(){
  var idx = findInsanityFishIndex();
  if(idx<0) return false;
  state.inventory[idx] = null;
  return true;
}

function showHungryWaterMenu(){
  try{
    openConfirm({
      title:'The Water Seems Hungry',
      text:'A presence stirs beneath the surface. Choose an option (placeholders for now).',
      okLabel:'Placeholder Option 1',
      cancelLabel:'Placeholder Option 2',
      onOk:function(){
        if(consumeInsanityFish()){
          log('Placeholder Option 1 selected. The Insanity Fish vanishes.');
          renderInventoryPreview();
          if(inventoryModalOpen()) renderInventoryFull();
        }else{
          log('Placeholder Option 1 selected. No Insanity Fish to consume.');
        }
      },
      onCancel:function(){
        if(consumeInsanityFish()){
          log('Placeholder Option 2 selected. The Insanity Fish vanishes.');
          renderInventoryPreview();
          if(inventoryModalOpen()) renderInventoryFull();
        }else{
          log('Placeholder Option 2 selected. No Insanity Fish to consume.');
        }
      }
    });
  }catch(_){ }
}


function toggleItemLock(idx){
  if(idx==null || idx<0) return;
  var it = state.inventory[idx];
  if(!it) return;
  var newVal = !it.locked;
  it.locked = newVal;
  log((newVal ? 'Locked ' : 'Unlocked ') + itemDisplayName(it) + '.');
  renderInventoryPreview();
  if(inventoryModalOpen()){
    renderInventoryFull();
  }
}

function warnLockedForSale(it){
  log(itemDisplayName(it)+' is locked. Shift+click to unlock before selling.');
}

/* auto-sell */
function autoSellPercent(){
  var base = state.talents.autoSell ? 0.10 : 0.0;
  base += (state.talents.autoSellInc1||0) * 0.05;
  base += (state.talents.autoSellInc2||0) * 0.05;
  return clamp(base, 0, 0.95);
}
function shouldFilterAutoSell(fish){
  var thr = state.talents.filterMin || 'common';
  return rarityIndex(fish.rarity||'common') < rarityIndex(thr);
}
function autoSellFish(fish, reason){
  var pct = autoSellPercent();
  var price = sellPrice(fish) * pct;
  state.money += price;
  log('Auto-sold '+fish.species+' ('+cap(fish.rarity||'common')+') for '+fmtMoney(price)+' ['+reason+']');
  updateMoneyUI();
}

/* boots mods */
function bootsMods(){ var b=state.equipment && state.equipment.boots; return (b&&b.mods)?b.mods:{cast:0,reel:0,bite:0}; }

/* timing + rod helpers */
function currentCastMsAt(level){ var mLvl=Math.pow(0.8, level); var bm=bootsMods(); var buff=(state.castSpeedMult||1); var mult = mLvl * (1 - clamp(bm.cast,0,0.95)) * buff; return Math.max(3000, Math.round(CAST_TIME_MS * mult)); }
function currentCastMs(){ return currentCastMsAt(state.rodLevel); }
function reelWindowFor(len,species){
  var rng=lengthRangeFor(species), mn=rng[0], mx=rng[1];
  var t=(len - mn)/(mx-mn), dev=Math.abs(t-0.5)*2, mult=1 - 0.4*dev;
  return Math.max(MIN_WINDOW_MS, Math.round(BASE_WINDOW_MS * mult));
}
function effectiveWaitAt(){
  var bm=bootsMods();
  var mBait = Math.max(0.2, 1 - 0.10*state.baitLevel);
  var mult = (1 - clamp(bm.bite,0,0.95)) * mBait;
  var max=Math.max(5000, Math.round(BITE_DELAY_MAX_MS*mult));
  var min=Math.max(2000, Math.round(BITE_DELAY_MIN_MS*mult));
  if(min>max-1000) min=Math.max(1000, max-1000);
  // midDelay returns a value biased toward the middle of the range
  var actual=Math.round(midDelay(min,max));
  return {min:min, max:max, actual:actual};
}

// Return a delay between min and max biased toward the middle (triangular distribution)
function midDelay(min, max){
  try{
    min = Math.max(0, Number(min)||0);
    max = Math.max(min, Number(max)||min);
    // Triangular distribution: sum of two uniform samples -> peaks at middle
    var a = Math.random();
    var b = Math.random();
    var t = (a + b) / 2; // average -> triangular-like, more weight near 0.5
    return min + t * (max - min);
  }catch(_){ return (min+max)/2; }
}

/* UI state per rod */
function setPhaseClassFor(el, p){
  if(!el) return;
  el.classList.remove('casting','waiting','window');
  if(p==='casting'||p==='waiting'||p==='window'){ el.classList.add(p); }
}
function enable(el){ if(el){ el.disabled=false; } }
function disable(el){ if(el){ el.disabled=true; } }
function setFillWidth(el, pct){ if(el){ el.style.width = (pct*100).toFixed(1)+'%'; } }

/* progress rod1 */
function setProgress(from,to,total){
  state.t0=from; state.t1=to; state.total=total||Math.max(0, to-from);
  if(state.timers.raf) cancelAnimationFrame(state.timers.raf);
  tickProgress();
}
function tickProgress(){
  var t=now(), pct=0, total = state.total>0 ? state.total : (state.t1 - state.t0);
  if(state.t1>state.t0 && total>0) pct = Math.max(0, Math.min(1, (state.t1 - t)/total));
  setFillWidth(els.btnFill, pct);
  if(pct<=0 && state.phase==='casting'){ if(state.timers.expire){ clearTimeout(state.timers.expire); } startWait(); return; }
  if(pct>0) state.timers.raf=requestAnimationFrame(tickProgress);
}
function clearAllTimers(cancelRaf){
  if(state.timers.wait){ clearTimeout(state.timers.wait); state.timers.wait=0; }
  if(state.timers.expire){ clearTimeout(state.timers.expire); state.timers.expire=0; }
  if(state.timers.guard){ clearTimeout(state.timers.guard); state.timers.guard=0; }
  if(cancelRaf && state.timers.raf){ cancelAnimationFrame(state.timers.raf); state.timers.raf=0; }
}
function resetProgressBar(){ state.total=0; state.t0=0; state.t1=0; setFillWidth(els.btnFill, 0); }

/* progress rod2 */
function setProgress2(from,to,total){
  state.t0_2=from; state.t1_2=to; state.total2=total||Math.max(0, to-from);
  if(state.timers2.raf) cancelAnimationFrame(state.timers2.raf);
  tickProgress2();
}
function tickProgress2(){
  var t=now(), pct=0, total = state.total2>0 ? state.total2 : (state.t1_2 - state.t0_2);
  if(state.t1_2>state.t0_2 && total>0) pct = Math.max(0, Math.min(1, (state.t1_2 - t)/total));
  setFillWidth(els.btnFill2, pct);
  if(pct<=0 && state.phase2==='casting'){ if(state.timers2.expire){ clearTimeout(state.timers2.expire); } startWait2(); return; }
  if(pct>0) state.timers2.raf=requestAnimationFrame(tickProgress2);
}
function clearAllTimers2(cancelRaf){
  if(state.timers2.wait){ clearTimeout(state.timers2.wait); state.timers2.wait=0; }
  if(state.timers2.expire){ clearTimeout(state.timers2.expire); state.timers2.expire=0; }
  if(state.timers2.guard){ clearTimeout(state.timers2.guard); state.timers2.guard=0; }
  if(cancelRaf && state.timers2.raf){ cancelAnimationFrame(state.timers2.raf); state.timers2.raf=0; }
}
function resetProgressBar2(){ state.total2=0; state.t0_2=0; state.t1_2=0; setFillWidth(els.btnFill2, 0); }

/* pond draw */
function getCanvasCtxSized(canvas){
  var dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  var w = canvas.clientWidth || (canvas.parentElement ? canvas.parentElement.clientWidth : 640);
  var h = canvas.clientHeight;
  if(!h || h < 10){ h = Math.round(w * (POND_ROWS / POND_COLS)); canvas.style.height = h + 'px'; }
  w = Math.max(10, Math.floor(w)); h = Math.max(10, Math.floor(h));
  if(canvas.width !== w * dpr || canvas.height !== h * dpr){ canvas.width = w * dpr; canvas.height = h * dpr; }
  var ctx = canvas.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0);
  return ctx;
}
function makeGrid(rows,cols,fill){ var g=new Array(rows); for(var y=0;y<rows;y++){ g[y]=new Array(cols).fill(fill); } return g; }
function genPond(cols,rows){
  var grid=makeGrid(rows,cols,0), blobs=3+Math.floor(Math.random()*3);
  for(var i=0;i<blobs;i++){
    var cx=Math.floor(cols*0.3+Math.random()*cols*0.4);
    var cy=Math.floor(rows*0.3+Math.random()*rows*0.4);
    var r=Math.floor(Math.min(cols,rows)*(0.12+Math.random()*0.18));
    for(var y=0;y<rows;y++) for(var x=0;x<cols;x++){ var dx=x-cx, dy=y-cy; if(dx*dx+dy*dy<=r*r) grid[y][x]=1; }
  }
  for(var p=0;p<2;p++){
    var g2=makeGrid(rows,cols,0);
    for(var y=1;y<rows-1;y++) for(var x=1;x<cols-1;x++){
      var n=0; for(var yy=-1;yy<=1;yy++) for(var xx=-1;xx<=1;xx++){ if(grid[y+yy][x+xx]) n++; }
      g2[y][x]=(n>=5)?1:0;
    }
    grid=g2;
  }
  return grid;
}
function drawPond(regen){
  var cv=els.pondCanvas; if(!cv) return;
  var biomeName = state.currentBiome || '';
  var desiredGrass = grassTextureForBiome(biomeName);
  if(state._pondGrassKey !== desiredGrass){
    state._pondGrassKey = desiredGrass;
    state._pondGrassImg = null;
    state._pondGrassTile = null;
    state._pondGrassPattern = null;
  }
  // Ensure pond grass image is loaded and pattern created
  try{
    if(!state._pondGrassImg){
      var img = new Image();
      var src = state._pondGrassKey || desiredGrass;
      img.src = src;
      img.onload = function(){
        try{
          state._pondGrassImg = img;
          // Trigger an immediate pond redraw so grass shows on first load
          try{ if(els && els.pondCanvas){ drawPond(false); } else { renderAll(); } }catch(_){ renderAll(); }
        }catch(_){ }
      };
      img.onerror = function(){
        state._pondGrassImg = null;
        if(state._pondGrassKey !== 'icons/Pond/pondPlains.png'){
          state._pondGrassKey = 'icons/Pond/pondPlains.png';
          state._pondGrassTile = null;
          state._pondGrassPattern = null;
          try{ drawPond(false); }catch(_){ }
        }
      };
      // store a placeholder so we don't create multiple Image objects
      state._pondGrassImg = false;
    }
  }catch(_){ }
  if(regen || !state.pondGrid) state.pondGrid = genPond(POND_COLS, POND_ROWS);
  state.pondTint=waterTintForHealth(state.pondHealth);

  var ctx=getCanvasCtxSized(cv);
  var cw = cv.clientWidth || cv.width, ch = cv.clientHeight || cv.height;
  if(!cw || !ch){ return; }

  var cols=POND_COLS, rows=POND_ROWS;
  var tileX = cw / cols, tileY = ch / rows;

  ctx.clearRect(0,0,cw,ch);
  // If grass image is loaded, use a repeating pattern for land
  if(state._pondGrassImg && state._pondGrassImg instanceof HTMLImageElement && state._pondGrassImg.complete){
    try{
      // create (or reuse) a scaled tile canvas instead of a repeating pattern so we can offset columns
      if(!state._pondGrassTile){
        try{
          // create a temporary canvas and draw the image scaled 2x so the pattern tiles are larger
          var src = state._pondGrassImg;
          var iw = src.naturalWidth || src.width || 0;
          var ih = src.naturalHeight || src.height || 0;
          var scale = Math.max(0.25, (state._pondGrassScale || 1));
          if(iw>0 && ih>0){
            var tmp = document.createElement('canvas');
            tmp.width = Math.max(1, Math.round(iw * scale));
            tmp.height = Math.max(1, Math.round(ih * scale));
            var tctx = tmp.getContext('2d');
            // disable smoothing to keep pixel art crisp when scaling
            try{ tctx.imageSmoothingEnabled = false; tctx.webkitImageSmoothingEnabled = false; tctx.mozImageSmoothingEnabled = false; }catch(_){ }
            // draw scaled image into the tile canvas
            tctx.drawImage(src, 0, 0, tmp.width, tmp.height);
            // ensure main context won't smooth when drawing tiles
            try{ ctx.imageSmoothingEnabled = false; ctx.webkitImageSmoothingEnabled = false; ctx.mozImageSmoothingEnabled = false; }catch(_){ }
            // store the tile canvas for manual tiled drawing with offsets
            state._pondGrassTile = tmp;
          }else{
            // fallback to using the raw image as a tile canvas
            try{ ctx.imageSmoothingEnabled = false; ctx.webkitImageSmoothingEnabled = false; ctx.mozImageSmoothingEnabled = false; }catch(_){ }
            var tmp2 = document.createElement('canvas'); tmp2.width = src.width||16; tmp2.height = src.height||16; var tctx2 = tmp2.getContext('2d'); try{ tctx2.drawImage(src,0,0,tmp2.width,tmp2.height); }catch(_){ }
            state._pondGrassTile = tmp2;
          }
        }catch(e){
          try{ state._pondGrassTile = null; }catch(_){ state._pondGrassTile = null; }
        }
      }
      if(state._pondGrassTile){
        // Draw tiles manually and stagger every other column by 50% of tile height
        var tile = state._pondGrassTile;
        var tw = Math.max(1, tile.width);
        var th = Math.max(1, tile.height);
        // Number of columns/rows needed to cover canvas
        var colsNeeded = Math.ceil(cw / tw) + 1;
        var rowsNeeded = Math.ceil(ch / th) + 2; // extra to cover offsets
        for(var cx=0; cx<colsNeeded; cx++){
          var x = Math.floor(cx * tw);
          var yOffset = (cx % 2 === 1) ? Math.floor(th * 0.5) : 0;
          for(var ry=-1; ry<rowsNeeded; ry++){
            var y = Math.floor(ry * th + yOffset);
            ctx.drawImage(tile, x, y, tw, th);
          }
        }
      } else { ctx.fillStyle = landColor(); ctx.fillRect(0,0,cw,ch); }
    }catch(_){ ctx.fillStyle = landColor(); ctx.fillRect(0,0,cw,ch); }
  }else{
    ctx.fillStyle=landColor(); ctx.fillRect(0,0,cw,ch);
  }
  var water=state.pondTint;
  for(var y=0;y<rows;y++){
    for(var x=0;x<cols;x++){
      if(state.pondGrid[y][x]){
        ctx.fillStyle=water;
        ctx.fillRect(Math.floor(x*tileX), Math.floor(y*tileY), Math.ceil(tileX), Math.ceil(tileY));
      }
    }
  }
  ctx.fillStyle=shoreColor();
  for(var y2=0;y2<rows;y2++){
    for(var x2=0;x2<cols;x2++){
      if(!state.pondGrid[y2][x2]) continue;
      var px = Math.floor(x2*tileX), py = Math.floor(y2*tileY);
      var w = Math.ceil(tileX), h = Math.ceil(tileY);
      if(y2===0 || !state.pondGrid[y2-1][x2]) ctx.fillRect(px,py,w,1);
      if(y2===rows-1 || !state.pondGrid[y2+1][x2]) ctx.fillRect(px,py+h-1,w,1);
      if(x2===0 || !state.pondGrid[y2][x2-1]) ctx.fillRect(px,py,1,h);
      if(x2===cols-1 || !state.pondGrid[y2][x2+1]) ctx.fillRect(px+w-1,py,1,h);
    }
  }
  updatePondControls();
}
function landColor(){ return '#bfe3a8'; }
function shoreColor(){ return '#2a4b5f'; }
function waterTintForHealth(h){ var sat=Math.round(60*(h/100)), light=55; return 'hsl(205 '+sat+'% '+light+'%)'; }

/* atmospherics */
function setPondDark(op){ if(els.pondDark){ els.pondDark.style.opacity = String(clamp(op,0,1)); els.pondDark.style.background = 'rgba(0,0,0,'+op+')'; } }
function setLayerVisible(el, show){ if(!el) return; el.style.display = show ? 'block' : 'none'; }
function triggerFlash(){ if(!els.pondFlash) return; els.pondFlash.classList.remove('show'); void els.pondFlash.offsetWidth; els.pondFlash.classList.add('show'); }
function scheduleThunderFlash(){ if(world._flashTimeout) clearTimeout(world._flashTimeout); if(world.weather !== 'Thunder') return; var delay = 3000 + Math.random()*6000; world._flashTimeout = setTimeout(function(){ triggerFlash(); scheduleThunderFlash(); }, delay); }
function clearThunderFlash(){ if(world._flashTimeout){ clearTimeout(world._flashTimeout); world._flashTimeout=0; } }

/* equipment */
function equipBootsFromInventory(idx, it){
  if(!state.equipment || typeof state.equipment!=='object'){ state.equipment = {}; }
  var prev = state.equipment.boots;
  if(prev){
    var slot = firstEmptySlot();
    if(slot < 0){ log('No space to swap boots.'); return false; }
    state.inventory[slot] = prev;
  }
  state.equipment.boots = it;
  state.inventory[idx] = null;
  log('Equipped '+(it.name||'Boots'));
  return true;
}

function equipHookFromInventory(idx, it){
  var prev = state.equipment && state.equipment.hook;
  if(prev){
    var slot = firstEmptySlot();
    if(slot < 0){ log('No space to swap hook.'); return false; }
    state.inventory[slot] = prev;
  }
  if(!state.equipment || typeof state.equipment!=='object'){ state.equipment = {}; }
  state.equipment.hook = it;
  state.inventory[idx] = null;
  log('Equipped '+(it.name||'Hook'));
  return true;
}

function equipTackleFromInventory(idx, it){
  var prev = state.equipment && state.equipment.tackle;
  if(prev){
    var slot = firstEmptySlot();
    if(slot < 0){ log('No space to swap tackle.'); return false; }
    state.inventory[slot] = prev;
  }
  if(!state.equipment || typeof state.equipment!=='object'){ state.equipment = {}; }
  state.equipment.tackle = it;
  state.inventory[idx] = null;
  log('Equipped '+(it.name||'Tackle'));
  return true;
}

/* fish + boots */
function lengthRangeFor(species){
  // Prefer per-biome definitions if present (fish.len)
  try{
    for(var b in FISH_BY_BIOME){
      var arr = FISH_BY_BIOME[b] || [];
      for(var i=0;i<arr.length;i++){
        var f=arr[i];
        if(f && f.name===species){ if(f.len && f.len.length===2) return f.len; }
      }
    }
  }catch(e){}
  return [20,90];
}

// Seed missing len ranges deterministically so each fish is unique
function seedFishLens(){
  try{
    for(var key in FISH_BY_BIOME){
      var arr = FISH_BY_BIOME[key]||[];
      // derive ring and idx from key if possible (e.g., '2.3')
      var parts = String(key).split('.');
      var ring = parseInt(parts[0],10); if(!isFinite(ring)) ring = 2;
      for(var i=0;i<arr.length;i++){
        var f = arr[i]; if(!f) continue;
        if(!f.len || f.len.length!==2){
          var bi = i+1;
          var mn = 10 + ((bi + ring) % 8) * 4;
          var mx = mn + 40 + ((bi + ring*2) % 6) * 8;
          f.len = [mn, mx];
        }
      }
    }
  }catch(e){}
}
// Ensure ring 4 has unique 16-species lists for each biome in use (4.1 .. 4.18)
function ensureRing4Fish(){
  try{
    var placeholderRe = /^4\.\d+ Fish \d+$/;
    for(var key in FISH_BY_BIOME){
      var arr = FISH_BY_BIOME[key];
      if(Array.isArray(arr) && arr.length && arr.every(function(row){ return row && placeholderRe.test(String(row.name||'')); })){
        FISH_BY_BIOME[key] = [];
      }
    }
    for(var pruned=19; pruned<=24; pruned++){
      var legacyKey = '4.'+pruned;
      if(FISH_BY_BIOME[legacyKey]){ delete FISH_BY_BIOME[legacyKey]; }
    }
    if(!Array.isArray(FISH_BY_BIOME['Dark Ocean'])){ FISH_BY_BIOME['Dark Ocean'] = []; }
  }catch(e){}
}
function priceFromLength(len, species){
  var rng = lengthRangeFor(species), mn=rng[0], mx=rng[1];
  var t = (len - mn) / (mx - mn);
  if(!isFinite(t)) t = 0;
  t = Math.max(0, t);
  return MIN_FISH_PRICE + t * (START_PRICE_CAP - MIN_FISH_PRICE);
}
function pendingFish(){
  var biome = state.currentBiome || 'Plains';
  var meta = getBiomeMeta(biome);
  // If biome marked not catchable (and not rerouted to the farm), suppress fish spawns
  if(meta && meta.catchable === false && meta.behavior !== 'farm'){ return null; }
  var list = (FISH_BY_BIOME[biome] && FISH_BY_BIOME[biome].length) ? FISH_BY_BIOME[biome] : (FISH_BY_BIOME['Plains']||[]);
  if(!list || !list.length){ return null; }
  var entry = list[Math.floor(Math.random()*list.length)] || null;
  if(!entry || !entry.name){ return null; }
  var s = entry.name;
  var rng=lengthRangeFor(s), mn=rng[0], mx=rng[1];
  var baseLen = Math.round(rand(mn,mx));
  var lineLv = Math.min(state.lineLevel, MAX_LINE_LEVEL);
  var factor = Math.pow(1.1, lineLv);
  var len = Math.round(baseLen * factor);
  var price = +priceFromLength(len, s).toFixed(2);
  var rar = (state.activeChallenge===1) ? 'common' : weightedRarity();
  return {type:'fish', species:s, lengthCm:len, price:price, rarity:rar};
}
function maxJunkTierUnlocked(){ try{ return Math.max(0, Math.min(4, (state.challenge2Completions|0))); }catch(_){ return 0; } }
function weightedJunkRarity(maxTier){
  // Use fish-like distribution, capped by maxTier (0..4)
  var tiers = RARITY_ORDER; // [common,uncommon,rare,epic,legendary]
  var weights = [0.60, 0.20, 0.145, 0.05, 0.005];
  var upTo = Math.max(0, Math.min(4, maxTier));
  var total = 0;
  for(var k=0;k<=upTo;k++) total += weights[k];
  var r = Math.random() * total;
  var acc = 0;
  for(var j=0;j<=upTo;j++){ acc += weights[j]; if(r <= acc) return tiers[j]; }
  return tiers[0];
}
// Ensure friendly biome aliases
function ensureBiomeAliases(){
  try{
    if(FISH_BY_BIOME['2.5']){
      if(!FISH_BY_BIOME.Beach){ FISH_BY_BIOME.Beach = FISH_BY_BIOME['2.5']; }
      delete FISH_BY_BIOME['2.5'];
    }
    if(FISH_BY_BIOME['2.1']){
      if(!FISH_BY_BIOME.River){ FISH_BY_BIOME.River = FISH_BY_BIOME['2.1']; }
      delete FISH_BY_BIOME['2.1'];
    }
    if(FISH_BY_BIOME['2.2']){
      var hills = FISH_BY_BIOME['2.2'];
      if(!FISH_BY_BIOME.Hills){ FISH_BY_BIOME.Hills = hills; }
      delete FISH_BY_BIOME['2.2'];
      if(FISH_BY_BIOME.Mountains === hills){
        delete FISH_BY_BIOME.Mountains;
      }
    }
    if(FISH_BY_BIOME['2.3']){
      if(!FISH_BY_BIOME.Barrens){ FISH_BY_BIOME.Barrens = FISH_BY_BIOME['2.3']; }
      delete FISH_BY_BIOME['2.3'];
    }
    if(FISH_BY_BIOME['2.4']){
      if(!FISH_BY_BIOME.Medow){ FISH_BY_BIOME.Medow = FISH_BY_BIOME['2.4']; }
      delete FISH_BY_BIOME['2.4'];
    }
    if(FISH_BY_BIOME['3.4']){
      if(!FISH_BY_BIOME.Scrapsylvania){ FISH_BY_BIOME.Scrapsylvania = FISH_BY_BIOME['3.4']; }
      delete FISH_BY_BIOME['3.4'];
    }
    if(FISH_BY_BIOME['3.3']){
      if(!FISH_BY_BIOME.Desert){ FISH_BY_BIOME.Desert = FISH_BY_BIOME['3.3']; }
      delete FISH_BY_BIOME['3.3'];
    }
    if(FISH_BY_BIOME['3.1']){
      if(!FISH_BY_BIOME.Swamp){ FISH_BY_BIOME.Swamp = FISH_BY_BIOME['3.1']; }
      delete FISH_BY_BIOME['3.1'];
    }
    if(FISH_BY_BIOME['3.7']){
      if(!FISH_BY_BIOME.Cove){ FISH_BY_BIOME.Cove = FISH_BY_BIOME['3.7']; }
      delete FISH_BY_BIOME['3.7'];
    }
    if(FISH_BY_BIOME['3.8']){
      if(!FISH_BY_BIOME.Bay){ FISH_BY_BIOME.Bay = FISH_BY_BIOME['3.8']; }
      delete FISH_BY_BIOME['3.8'];
    }
    if(FISH_BY_BIOME['3.6']){
      if(!FISH_BY_BIOME['Snowy Mountains']){ FISH_BY_BIOME['Snowy Mountains'] = FISH_BY_BIOME['3.6']; }
      delete FISH_BY_BIOME['3.6'];
    }
    if(FISH_BY_BIOME['3.9']){
      if(!FISH_BY_BIOME['3.10']){ FISH_BY_BIOME['3.10'] = FISH_BY_BIOME['3.9']; }
      delete FISH_BY_BIOME['3.9'];
    }
    if(FISH_BY_BIOME['3.10']){
      if(!FISH_BY_BIOME['Shallow Ocean']){ FISH_BY_BIOME['Shallow Ocean'] = FISH_BY_BIOME['3.10']; }
      delete FISH_BY_BIOME['3.10'];
    }
    if(FISH_BY_BIOME['4.5']){
      if(!FISH_BY_BIOME.Oasis){ FISH_BY_BIOME.Oasis = FISH_BY_BIOME['4.5']; }
      delete FISH_BY_BIOME['4.5'];
    }
    if(FISH_BY_BIOME['4.10']){
      if(!FISH_BY_BIOME.Reef){ FISH_BY_BIOME.Reef = FISH_BY_BIOME['4.10']; }
      delete FISH_BY_BIOME['4.10'];
    }
    if(FISH_BY_BIOME['4.3']){
      if(!FISH_BY_BIOME['Fiery Wastes']){ FISH_BY_BIOME['Fiery Wastes'] = FISH_BY_BIOME['4.3']; }
      delete FISH_BY_BIOME['4.3'];
    }
    if(FISH_BY_BIOME['4.4']){
      if(!FISH_BY_BIOME.Savannah){ FISH_BY_BIOME.Savannah = FISH_BY_BIOME['4.4']; }
      delete FISH_BY_BIOME['4.4'];
    }
    ['firey wastes','Firey wastes','Firey Wastes'].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME['Fiery Wastes']){ FISH_BY_BIOME['Fiery Wastes'] = FISH_BY_BIOME[oldKey]; }
        if(oldKey !== 'Fiery Wastes'){ delete FISH_BY_BIOME[oldKey]; }
      }
    });
    ['savannah','Savannah '].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME.Savannah){ FISH_BY_BIOME.Savannah = FISH_BY_BIOME[oldKey]; }
        if(oldKey !== 'Savannah'){ delete FISH_BY_BIOME[oldKey]; }
      }
    });
    if(FISH_BY_BIOME['4.2']){
      if(!FISH_BY_BIOME.Volcano){ FISH_BY_BIOME.Volcano = FISH_BY_BIOME['4.2']; }
      delete FISH_BY_BIOME['4.2'];
    }
    ['volcano','Volcano '].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME.Volcano){ FISH_BY_BIOME.Volcano = FISH_BY_BIOME[oldKey]; }
        if(oldKey !== 'Volcano'){ delete FISH_BY_BIOME[oldKey]; }
      }
    });
    if(FISH_BY_BIOME['4.6']){
      if(!FISH_BY_BIOME['Ice Wastes']){ FISH_BY_BIOME['Ice Wastes'] = FISH_BY_BIOME['4.6']; }
      delete FISH_BY_BIOME['4.6'];
    }
    if(FISH_BY_BIOME['4.7']){
      if(!FISH_BY_BIOME['Snowy Forest']){ FISH_BY_BIOME['Snowy Forest'] = FISH_BY_BIOME['4.7']; }
      delete FISH_BY_BIOME['4.7'];
    }
    if(FISH_BY_BIOME['4.8']){
      if(!FISH_BY_BIOME['Ice Shelf']){ FISH_BY_BIOME['Ice Shelf'] = FISH_BY_BIOME['4.8']; }
      delete FISH_BY_BIOME['4.8'];
    }
    if(FISH_BY_BIOME['3.11']){
      if(!FISH_BY_BIOME.Wetlands){ FISH_BY_BIOME.Wetlands = FISH_BY_BIOME['3.11']; }
      delete FISH_BY_BIOME['3.11'];
    }
    if(FISH_BY_BIOME['4.9']){
      if(!FISH_BY_BIOME['Frozen Ocean']){ FISH_BY_BIOME['Frozen Ocean'] = FISH_BY_BIOME['4.9']; }
      delete FISH_BY_BIOME['4.9'];
    }
    if(FISH_BY_BIOME['4.17']){
      if(!FISH_BY_BIOME.Rainforest){ FISH_BY_BIOME.Rainforest = FISH_BY_BIOME['4.17']; }
      delete FISH_BY_BIOME['4.17'];
    }
    ['ice wastes','Ice wastes'].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME['Ice Wastes']){ FISH_BY_BIOME['Ice Wastes'] = FISH_BY_BIOME[oldKey]; }
        delete FISH_BY_BIOME[oldKey];
      }
    });
    ['ice shelf','Ice shelf'].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME['Ice Shelf']){ FISH_BY_BIOME['Ice Shelf'] = FISH_BY_BIOME[oldKey]; }
        delete FISH_BY_BIOME[oldKey];
      }
    });
    ['snowy forest','Snowy forest'].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME['Snowy Forest']){ FISH_BY_BIOME['Snowy Forest'] = FISH_BY_BIOME[oldKey]; }
        delete FISH_BY_BIOME[oldKey];
      }
    });
    ['frozen ocean','Frozen ocean'].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME['Frozen Ocean']){ FISH_BY_BIOME['Frozen Ocean'] = FISH_BY_BIOME[oldKey]; }
        delete FISH_BY_BIOME[oldKey];
      }
    });
    ['wetlands','Wetlands '].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME.Wetlands){ FISH_BY_BIOME.Wetlands = FISH_BY_BIOME[oldKey]; }
        if(oldKey !== 'Wetlands'){ delete FISH_BY_BIOME[oldKey]; }
      }
    });
    ['rainforest','Rainforest '].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME.Rainforest){ FISH_BY_BIOME.Rainforest = FISH_BY_BIOME[oldKey]; }
        if(oldKey !== 'Rainforest'){ delete FISH_BY_BIOME[oldKey]; }
      }
    });
    var archipelagoCanonical = 'Archipelago';
    if(FISH_BY_BIOME['4.13']){
      if(!FISH_BY_BIOME[archipelagoCanonical]){ FISH_BY_BIOME[archipelagoCanonical] = FISH_BY_BIOME['4.13']; }
      delete FISH_BY_BIOME['4.13'];
    }
    var archipelagoLegacyKeys = ['archepeligo','archepelago','archipeligo'];
    Object.keys(FISH_BY_BIOME).forEach(function(oldKey){
      var normalized = (oldKey || '').toLowerCase();
      if(normalized === 'archipelago' && oldKey !== archipelagoCanonical){
        if(!FISH_BY_BIOME[archipelagoCanonical]){ FISH_BY_BIOME[archipelagoCanonical] = FISH_BY_BIOME[oldKey]; }
        delete FISH_BY_BIOME[oldKey];
      }
      if(archipelagoLegacyKeys.indexOf(normalized) !== -1){
        if(!FISH_BY_BIOME[archipelagoCanonical]){ FISH_BY_BIOME[archipelagoCanonical] = FISH_BY_BIOME[oldKey]; }
        delete FISH_BY_BIOME[oldKey];
      }
    });
    if(FISH_BY_BIOME['3.2']){
      if(!FISH_BY_BIOME.Mountains){ FISH_BY_BIOME.Mountains = FISH_BY_BIOME['3.2']; }
      delete FISH_BY_BIOME['3.2'];
    }
    if(Array.isArray(FISH_BY_BIOME.Scrapsylvania) && FISH_BY_BIOME.Scrapsylvania.length){
      FISH_BY_BIOME.Scrapsylvania = [];
    }
    if(FISH_BY_BIOME['4.12']){
      var oceanList = FISH_BY_BIOME['4.12'];
      if(!FISH_BY_BIOME['Deep Ocean']){ FISH_BY_BIOME['Deep Ocean'] = oceanList; }
      if(!FISH_BY_BIOME.Ocean){ FISH_BY_BIOME.Ocean = oceanList; }
      if(!FISH_BY_BIOME.ocean){ FISH_BY_BIOME.ocean = oceanList; }
      delete FISH_BY_BIOME['4.12'];
    }
    if(FISH_BY_BIOME.Ocean && !FISH_BY_BIOME['Deep Ocean']){ FISH_BY_BIOME['Deep Ocean'] = FISH_BY_BIOME.Ocean; }
    if(FISH_BY_BIOME.ocean && !FISH_BY_BIOME['Deep Ocean']){ FISH_BY_BIOME['Deep Ocean'] = FISH_BY_BIOME.ocean; }
    if(FISH_BY_BIOME['Deep Ocean'] && !FISH_BY_BIOME.Ocean){ FISH_BY_BIOME.Ocean = FISH_BY_BIOME['Deep Ocean']; }
    if(FISH_BY_BIOME['Deep Ocean'] && !FISH_BY_BIOME.ocean){ FISH_BY_BIOME.ocean = FISH_BY_BIOME['Deep Ocean']; }
    if(FISH_BY_BIOME['3.12']){
      if(!FISH_BY_BIOME['Fish Farm']){ FISH_BY_BIOME['Fish Farm'] = FISH_BY_BIOME['3.12']; }
      delete FISH_BY_BIOME['3.12'];
    }
    if(FISH_BY_BIOME['4.1']){
      if(!FISH_BY_BIOME['Hot Springs']){ FISH_BY_BIOME['Hot Springs'] = FISH_BY_BIOME['4.1']; }
      delete FISH_BY_BIOME['4.1'];
    }
    var fishHoleCanonical = 'Fish Hole';
    if(FISH_BY_BIOME['4.18']){
      if(!FISH_BY_BIOME[fishHoleCanonical]){ FISH_BY_BIOME[fishHoleCanonical] = FISH_BY_BIOME['4.18']; }
      delete FISH_BY_BIOME['4.18'];
    }
    ['fish hole','Fish hole','fishhole'].forEach(function(oldKey){
      if(FISH_BY_BIOME[oldKey]){
        if(!FISH_BY_BIOME[fishHoleCanonical]){ FISH_BY_BIOME[fishHoleCanonical] = FISH_BY_BIOME[oldKey]; }
        if(oldKey !== fishHoleCanonical){ delete FISH_BY_BIOME[oldKey]; }
      }
    });
    var holeList = FISH_BY_BIOME[fishHoleCanonical];
    var farmList = FISH_BY_BIOME['Fish Farm'];
    var farmLooksLegacy = Array.isArray(farmList) && farmList.length && typeof farmList[0].name === 'string' && farmList[0].name.indexOf('3.12 Fish') === 0;
    var holeLooksLikeFarm = Array.isArray(holeList) && holeList.length && typeof holeList[0].name === 'string' && holeList[0].name.indexOf('4.18 Fish') === 0;
    if(holeLooksLikeFarm && (farmLooksLegacy || !Array.isArray(farmList) || !farmList.length)){
      FISH_BY_BIOME['Fish Farm'] = holeList;
      farmList = FISH_BY_BIOME['Fish Farm'];
    }
    if(!Array.isArray(farmList)){ FISH_BY_BIOME['Fish Farm'] = []; }
    FISH_BY_BIOME[fishHoleCanonical] = [];
    if(FISH_BY_BIOME['3.5']){
      if(!FISH_BY_BIOME['Glacier']){ FISH_BY_BIOME['Glacier'] = FISH_BY_BIOME['3.5']; }
      delete FISH_BY_BIOME['3.5'];
    }
    if(FISH_BY_BIOME['4.14']){
      if(!FISH_BY_BIOME['Kelp Forest']){ FISH_BY_BIOME['Kelp Forest'] = FISH_BY_BIOME['4.14']; }
      delete FISH_BY_BIOME['4.14'];
    }
    if(FISH_BY_BIOME['4.15']){
      if(!FISH_BY_BIOME.Marsh){ FISH_BY_BIOME.Marsh = FISH_BY_BIOME['4.15']; }
      delete FISH_BY_BIOME['4.15'];
    }
    if(FISH_BY_BIOME['4.16']){
      if(!FISH_BY_BIOME['Tropical Coast']){ FISH_BY_BIOME['Tropical Coast'] = FISH_BY_BIOME['4.16']; }
      delete FISH_BY_BIOME['4.16'];
    }
    if(FISH_BY_BIOME['4.9']){
      if(!FISH_BY_BIOME['Frozen Ocean']){ FISH_BY_BIOME['Frozen Ocean'] = FISH_BY_BIOME['4.9']; }
      delete FISH_BY_BIOME['4.9'];
    }
    if(FISH_BY_BIOME['4.8']){
      if(!FISH_BY_BIOME['Ice Shelf']){ FISH_BY_BIOME['Ice Shelf'] = FISH_BY_BIOME['4.8']; }
      delete FISH_BY_BIOME['4.8'];
    }
  if(state && state.currentBiome === '2.5'){ state.currentBiome = 'Beach'; }
  if(state && state.currentBiome === '2.2'){ state.currentBiome = 'Hills'; }
  if(state && state.currentBiome === '2.3'){ state.currentBiome = 'Barrens'; }
  if(state && state.currentBiome === '2.4'){ state.currentBiome = 'Medow'; }
  if(state && state.currentBiome === '2.1'){ state.currentBiome = 'River'; }
    if(state && state.currentBiome === '3.4'){ state.currentBiome = 'Scrapsylvania'; }
  if(state && state.currentBiome === '3.3'){ state.currentBiome = 'Desert'; }
  if(state && state.currentBiome === '3.1'){ state.currentBiome = 'Swamp'; }
  if(state && state.currentBiome === '3.7'){ state.currentBiome = 'Cove'; }
  if(state && state.currentBiome === '3.2'){ state.currentBiome = 'Mountains'; }
  if(state && state.currentBiome === '3.6'){ state.currentBiome = 'Snowy Mountains'; }
  if(state && state.currentBiome === '3.8'){ state.currentBiome = 'Bay'; }
  if(state && state.currentBiome === '3.9'){ state.currentBiome = 'Shallow Ocean'; }
  if(state && state.currentBiome === '3.10'){ state.currentBiome = 'Shallow Ocean'; }
  if(state && state.currentBiome === '3.5'){ state.currentBiome = 'Glacier'; }
  if(state && state.currentBiome === '3.11'){ state.currentBiome = 'Wetlands'; }
  if(state && state.currentBiome === 'wetlands'){ state.currentBiome = 'Wetlands'; }
  if(state && state.currentBiome === 'Wetlands '){ state.currentBiome = 'Wetlands'; }
  if(state && state._swappedWetlands311){ delete state._swappedWetlands311; }
  if(state && state.currentBiome === '3.12'){ state.currentBiome = 'Fish Hole'; }
  if(state && state.currentBiome === '4.18'){ state.currentBiome = 'Fish Hole'; }
  if(state && state.currentBiome === 'fish hole'){ state.currentBiome = 'Fish Hole'; }
  if(state && state.currentBiome === 'Fish hole'){ state.currentBiome = 'Fish Hole'; }
  if(state && state.currentBiome === 'Fish Hole '){ state.currentBiome = 'Fish Hole'; }
  if(state && state.currentBiome === 'Fish farm'){ state.currentBiome = 'Fish Farm'; }
  if(state && state.currentBiome === 'fish farm'){ state.currentBiome = 'Fish Farm'; }
  if(state && state.currentBiome === '4.3'){ state.currentBiome = 'Fiery Wastes'; }
  if(state && state.currentBiome === 'firey wastes'){ state.currentBiome = 'Fiery Wastes'; }
  if(state && state.currentBiome === 'Firey wastes'){ state.currentBiome = 'Fiery Wastes'; }
  if(state && state.currentBiome === 'Firey Wastes'){ state.currentBiome = 'Fiery Wastes'; }
  if(state && state.currentBiome === '4.1'){ state.currentBiome = 'Hot Springs'; }
  if(state && state.currentBiome === 'hot springs'){ state.currentBiome = 'Hot Springs'; }
  if(state && state.currentBiome === 'Hot springs'){ state.currentBiome = 'Hot Springs'; }
  if(state && state.currentBiome === '4.2'){ state.currentBiome = 'Volcano'; }
  if(state && state.currentBiome === 'volcano'){ state.currentBiome = 'Volcano'; }
  if(state && state.currentBiome === 'Volcano '){ state.currentBiome = 'Volcano'; }
  if(state && state.currentBiome === '4.4'){ state.currentBiome = 'Savannah'; }
  if(state && state.currentBiome === 'savannah'){ state.currentBiome = 'Savannah'; }
  if(state && state.currentBiome === 'Savannah '){ state.currentBiome = 'Savannah'; }
  if(state && state.currentBiome === '4.5'){ state.currentBiome = 'Oasis'; }
    if(state && state.currentBiome === '4.10'){ state.currentBiome = 'Reef'; }
  if(state && state.currentBiome === '4.7'){ state.currentBiome = 'Snowy Forest'; }
  if(state && state.currentBiome === '4.6'){ state.currentBiome = 'Ice Wastes'; }
  if(state && state.currentBiome === '4.13'){ state.currentBiome = 'Archipelago'; }
  if(state && state.currentBiome === 'Archepeligo'){ state.currentBiome = 'Archipelago'; }
  if(state && state.currentBiome === 'Archepelago'){ state.currentBiome = 'Archipelago'; }
  if(state && state.currentBiome === 'Archipeligo'){ state.currentBiome = 'Archipelago'; }
  if(state && state.currentBiome === 'frozen ocean'){ state.currentBiome = 'Frozen Ocean'; }
  if(state && state.currentBiome === 'Frozen ocean'){ state.currentBiome = 'Frozen Ocean'; }
  if(state && state.currentBiome === 'ice wastes'){ state.currentBiome = 'Ice Wastes'; }
  if(state && state.currentBiome === 'Ice wastes'){ state.currentBiome = 'Ice Wastes'; }
  if(state && state.currentBiome === 'ice shelf'){ state.currentBiome = 'Ice Shelf'; }
  if(state && state.currentBiome === 'Ice shelf'){ state.currentBiome = 'Ice Shelf'; }
  if(state && state.currentBiome === 'snowy forest'){ state.currentBiome = 'Snowy Forest'; }
  if(state && state.currentBiome === 'Snowy forest'){ state.currentBiome = 'Snowy Forest'; }
  if(state && state.currentBiome === '4.17'){ state.currentBiome = 'Rainforest'; }
  if(state && state.currentBiome === 'rainforest'){ state.currentBiome = 'Rainforest'; }
  if(state && state.currentBiome === 'Rainforest '){ state.currentBiome = 'Rainforest'; }
  if(state && state.currentBiome === '4.15'){ state.currentBiome = 'Marsh'; }
  if(state && state.currentBiome === 'marsh'){ state.currentBiome = 'Marsh'; }
  if(state && state.currentBiome === 'Marsh '){ state.currentBiome = 'Marsh'; }
  if(state && state.currentBiome === '4.16'){ state.currentBiome = 'Tropical Coast'; }
  if(state && state.currentBiome === 'tropical coast'){ state.currentBiome = 'Tropical Coast'; }
  if(state && state.currentBiome === 'Tropical coast'){ state.currentBiome = 'Tropical Coast'; }
  if(state && state.currentBiome === '4.14'){ state.currentBiome = 'Kelp Forest'; }
  if(state && state.currentBiome === '4.9'){ state.currentBiome = 'Frozen Ocean'; }
  if(state && state.currentBiome === '4.8'){ state.currentBiome = 'Ice Shelf'; }
  if(state && state.currentBiome === '4.12'){ state.currentBiome = 'Deep Ocean'; }
  if(state && state.currentBiome === 'dark ocean'){ state.currentBiome = 'Dark Ocean'; }
  if(state && state.currentBiome === 'Dark ocean'){ state.currentBiome = 'Dark Ocean'; }
  if(state && state.currentBiome === 'ocean'){ state.currentBiome = 'Deep Ocean'; }
  if(state && state.currentBiome === 'Ocean'){ state.currentBiome = 'Deep Ocean'; }
  }catch(_){ }
}
function pendingJunk(){
  if(!JUNK_LIST || JUNK_LIST.length === 0){
    return { type:'junk', name:'Junk', rarity:'common', price:0.1 };
  }
  var i = Math.floor(Math.random()*JUNK_LIST.length);
  var name = JUNK_LIST[i];
  var price = Math.round((0.05 + Math.random()*0.45)*100)/100; // 0.05 - 0.50
  var rar = weightedJunkRarity(maxJunkTierUnlocked());
  return { type:'junk', name:name, rarity:rar, price: price };
}
function weightedRarity(){ var r=Math.random(); if(r<0.005) return 'legendary'; if(r<0.055) return 'epic'; if(r<0.2) return 'rare'; if(r<0.4) return 'uncommon'; return 'common'; }
function pendingBoots(){
  var r=weightedRarity(), mods={cast:0,reel:0,bite:0};
  if(r==='uncommon'){ mods.reel=0.02; }
  else if(r==='rare'){ mods.reel=0.05; mods.cast=0.02; }
  else if(r==='epic'){ mods.reel=0.08; mods.cast=0.04; mods.bite=0.02; }
  else if(r==='legendary'){ mods.reel=0.12; mods.cast=0.06; mods.bite=0.04; }
  return {type:'boots', name:'Rubber Boots', rarity:r, mods:mods, price:BOOT_BASE_PRICE[r]};
}
function pendingReagent(){
  try{
    var i = Math.floor(Math.random()*REAGENT_LIST.length);
    var base = REAGENT_LIST[i] || { name:'Reagent', rarity:'common' };
    var price = REAGENT_BASE_PRICE[(base.rarity||'common')] || 0.4;
    return { type:'reagent', name: base.name, rarity: base.rarity, price: price };
  }catch(_){
    return { type:'reagent', name:'Reagent', rarity:'common', price: 0.4 };
  }
}

/* XP + UI */
function gainXP(amount){
  state.xp += amount;
  var leveled=false;
  while(state.xp >= state.xpNext){
    state.xp -= state.xpNext; state.level += 1; leveled=true;
    state.xpNext = Math.max(10, Math.ceil(state.xpNext * 1.6));
    state.exp += 1;
  }
  if(leveled){ log('Level up! +1 EXP'); }
  updateXPUI();
  updateExpUI();
}
function updateXPUI(){
  if(els.level) els.level.textContent=state.level;
  if(els.xp) els.xp.textContent=state.xp;
  if(els.xpNext) els.xpNext.textContent=state.xpNext;
  if(els.xpFill){ var pct=state.xpNext>0?state.xp/state.xpNext:0; pct=Math.max(0, Math.min(1, pct)); els.xpFill.style.width=(pct*100).toFixed(1)+'%'; }
}
function updateExpUI(){
  if(els.expSidebar) els.expSidebar.textContent = state.exp + ' EXP';
  if(els.shopExpTop) els.shopExpTop.textContent = state.exp + ' EXP';
}
function updateQtUI(){
  if(els.qtSidebar) els.qtSidebar.textContent = state.qt + ' QT';
  if(els.shopQtTop) els.shopQtTop.textContent = state.qt + ' QT';
}
function updateDCUI(){
  if(els.dcSidebar) els.dcSidebar.textContent = (state.dc|0) + ' DC';
}
function updateTalentUI(){
  if(els.talentSidebar) els.talentSidebar.textContent = String(state.talents.points);
  if(els.talentPointsTop) els.talentPointsTop.textContent = String(state.talents.points);
}
function updateFishFarmButton() {
  ensureCatchPanelStructure();
  if(els.catchPanelSummary) els.catchPanelSummary.textContent = 'Catching';
  if(els.catchPanelDefaultWrap) els.catchPanelDefaultWrap.style.display = '';
  if(els.fishFarmEmbedWrap) els.fishFarmEmbedWrap.style.display = 'none';
}

function ensureCatchPanelStructure(){
  try{
    var catchDetails = null;
    if(els.catchPanelDefaultWrap && els.catchPanelDefaultWrap.isConnected){ catchDetails = els.catchPanelDefaultWrap.closest('details'); }
    if(!catchDetails && els.action && typeof els.action.closest === 'function'){ catchDetails = els.action.closest('details'); }
    if(!catchDetails){ catchDetails = document.querySelector('.col-catch details.panel'); }
    if(!catchDetails) return;

    var summary = catchDetails.querySelector('summary');
    if(summary){ els.catchPanelSummary = summary; }

    var body = catchDetails.querySelector('.panel-body');
    if(!body) return;

    var defaultWrap = document.getElementById('catchPanelDefaultWrap');
    if(!defaultWrap){
      defaultWrap = document.createElement('div');
      defaultWrap.id = 'catchPanelDefaultWrap';
      while(body.firstChild){ defaultWrap.appendChild(body.firstChild); }
      body.appendChild(defaultWrap);
    }
    els.catchPanelDefaultWrap = defaultWrap;

    var embedWrap = document.getElementById('fishFarmEmbedWrap');
    if(!embedWrap){
      embedWrap = document.createElement('div');
      embedWrap.id = 'fishFarmEmbedWrap';
      embedWrap.className = 'fishfarm-embed-wrap';
      embedWrap.style.display = 'none';
      body.appendChild(embedWrap);
    }else if(!embedWrap.isConnected){
      body.appendChild(embedWrap);
    }
    els.fishFarmEmbedWrap = embedWrap;

    var grid = document.getElementById('fishFarmGrid');
    if(!grid){
      grid = document.createElement('div');
      grid.id = 'fishFarmGrid';
      grid.className = 'fishfarm-grid';
      embedWrap.appendChild(grid);
    }else if(grid.parentNode !== embedWrap){
      embedWrap.appendChild(grid);
    }
    els.fishFarmGrid = grid;
  }catch(_){ }
}

function updateStatsUI(){
  var waitAuto=effectiveWaitAt(), castAuto=currentCastMs();
  var fishCount=state.inventory.filter(function(it){return it && it.type==='fish';}).length;
  var manualLine='<div><strong>Manual:</strong> Cast 3s &bull; Wait 3&ndash;8s &bull; Reel timing</div>';
  var autoLine  ='<div><strong>Auto:</strong> Cast '+Math.round(castAuto/1000)+'s &bull; Wait '+Math.round(waitAuto.min/1000)+'&ndash;'+Math.round(waitAuto.max/1000)+'s</div>';
  var rod2 = state.hasRod2 ? '<div><strong>Rod 2:</strong> '+(state.autoCastOn2?'Auto':'Manual')+'</div>' : '';
  var chLine = '';
  if(state.activeChallenge===1){ chLine = '<div><strong>Challenge:</strong> Oops All Commons (active)</div>'; }
  else if(state.activeChallenge===2){ chLine = '<div><strong>Challenge:</strong> I got a whole load o&#39; nothin! (active)</div>'; }
  var html=[
    manualLine,
    autoLine,
    rod2,
    chLine,
    '<div><strong>Rod:</strong> Lv '+state.rodLevel+' &bull; <strong>Line:</strong> Lv '+state.lineLevel+' &bull; <strong>Bait:</strong> Lv '+state.baitLevel+'</div>',
    '<div><strong>Inventory:</strong> '+fishCount+' / '+state.capacity+'</div>',
    '<div><strong>Pond health:</strong> '+Math.round(state.pondHealth)+'%</div>'
  ].join('');
  if(els.stats) els.stats.innerHTML=html;
}
function updateMoneyUI(){
  if(els.moneySidebar) els.moneySidebar.textContent = fmtMoney(state.money);
  if(els.shopMoneyTop) els.shopMoneyTop.textContent = fmtMoney(state.money);
}

/* casting actions */
function nudgeCastingSpeed(){
  if(state.phase!=='casting') return;
  var t = now();
  var remain = Math.max(0, state.t1 - t);
  if(remain<=0){ return; }
  var reduce = Math.max(200, Math.min(remain*0.12, 2000));
  state.t1 -= reduce;
  if(state.t1 <= t){
    if(state.timers.expire) clearTimeout(state.timers.expire);
    startWait();
  }
}
function openFishFarm() {
  // Fish farm modal removed; do nothing
}

function renderFishFarm(){
  try{
    ensureFishFarmTimer();
    ensureFishFarmArrays();
    var grid = els.fishFarmGrid;
    if(!grid) return;

    grid.innerHTML = '';

    var cols = 2, rows = 3, slots = cols * rows;
    var panel = document.createElement('div');
    panel.className = 'panel-like';
    panel.style.margin = '0 0 12px 0';
    panel.style.padding = '0';
    panel.style.width = '100%';

    var body = document.createElement('div');
    body.className = 'panel-like-body';
    body.style.padding = '16px';
    body.style.background = '#fff';
    panel.appendChild(body);

    var layout = document.createElement('div');
    layout.className = 'fishfarm-panel-grid';
  layout.style.alignItems = 'stretch';
    body.appendChild(layout);

  var leftCol = document.createElement('div');
  leftCol.style.display = 'flex';
  leftCol.style.flexDirection = 'column';
  leftCol.style.gap = '16px';
  leftCol.style.alignItems = 'stretch';
  leftCol.style.height = '100%';
  layout.appendChild(leftCol);

    var slotGrid = document.createElement('div');
    slotGrid.style.display = 'grid';
    slotGrid.style.gridTemplateColumns = 'repeat('+cols+',96px)';
    slotGrid.style.gridAutoRows = '96px';
    slotGrid.style.gap = '16px';
    slotGrid.style.justifyContent = 'start';
    slotGrid.style.alignItems = 'center';
    slotGrid.style.justifyItems = 'start';
  var slotGridWidth = (cols * 96) + ((cols - 1) * 16);
  leftCol.style.width = slotGridWidth + 'px';
  slotGrid.style.width = '100%';
  leftCol.appendChild(slotGrid);

    for(var i=0;i<slots;i++){
      (function(idx){
        var fish = state.fishFarm[idx] || null;
        var slotEl;
        if(fish){
          var removeHandler = function(ev){
            if(ev){ ev.preventDefault(); ev.stopPropagation(); }
            if(addToInventory(fish)){
              state.fishFarm[idx] = null;
              ensureFishFarmArrays();
              state._fishFarmActiveJobs[idx] = null;
              state._fishFarmBreedTimers[idx] = 0;
              state._fishFarmBreedIntervals[idx] = state._fishFarmBreedIntervalMs;
              log('Moved '+fish.species+' from Fish Farm to inventory.');
                renderAll();
            }else{
              log('Inventory full - cannot move farm fish.');
            }
          };
          slotEl = makeSlot(fish, removeHandler, false, { showBadge:false });
          // Also allow clicking the slot background to remove
          slotEl.addEventListener('click', removeHandler);
        }else{
          slotEl = makeSlot(null, null, false);
          slotEl.textContent = 'Empty';
          slotEl.addEventListener('click', function(){
            state._farmAssignSlot = idx;
            openInventory();
            log('Select a fish in your inventory to add to Fish Farm slot '+(idx+1)+'.');
          });
        }
        slotEl.setAttribute('data-farm-idx', String(idx));
        slotEl.style.width = '96px';
        slotEl.style.height = '96px';
        slotEl.style.display = 'flex';
        slotEl.style.alignItems = 'center';
        slotEl.style.justifyContent = 'center';
        slotEl.style.cursor = 'pointer';
        slotGrid.appendChild(slotEl);
      })(i);
    }

    var progressCol = document.createElement('div');
    progressCol.className = 'alc-progress fishfarm-progress';
    progressCol.style.width = '100%';
    progressCol.style.display = 'flex';
    progressCol.style.flexDirection = 'column';
    progressCol.style.gap = '10px';
    progressCol.style.alignItems = 'flex-end';
    progressCol.style.flex = '1';
  progressCol.style.height = '100%';
    layout.appendChild(progressCol);

    for(var j=0;j<6;j++){
      var bar = document.createElement('div');
      bar.className = 'alc-progbar fishfarm-bar';
      bar.style.width = '100%';
  bar.style.height = '50px';
      bar.style.margin = '0 0 6px 0';
      bar.style.position = 'relative';

      var fill = document.createElement('div');
      fill.className = 'alc-progfill';
      fill.id = 'farmProgFill'+j;
      fill.style.width = '0%';
      fill.style.transition = 'width 0.4s';
      bar.appendChild(fill);

      var text = document.createElement('div');
      text.className = 'alc-progtext';
      text.id = 'farmProgText'+j;
      text.style.position = 'absolute';
      text.style.inset = '0';
      text.style.display = 'flex';
      text.style.alignItems = 'center';
      text.style.justifyContent = 'center';
      text.style.fontWeight = '900';
      text.textContent = 'IDLE';
      bar.appendChild(text);

      progressCol.appendChild(bar);
    }

  var collectWrap = document.createElement('div');
  collectWrap.style.textAlign = 'left';
  collectWrap.style.display = 'flex';
  collectWrap.style.flexDirection = 'column';
  collectWrap.style.alignItems = 'stretch';
  collectWrap.style.gap = '8px';
  collectWrap.style.width = '100%';
  collectWrap.style.marginTop = 'auto';
  leftCol.appendChild(collectWrap);

    var collectBtn = document.createElement('button');
    collectBtn.id = 'collectAllFarmBtn';
    collectBtn.className = 'btn-small';
  collectBtn.style.width = '100%';
  collectBtn.style.height = '50px';
  collectBtn.style.display = 'flex';
  collectBtn.style.alignItems = 'center';
  collectBtn.style.justifyContent = 'center';
  collectBtn.style.fontSize = '16px';
    var label = document.createElement('span');
    label.className = 'label';
    label.textContent = 'Collect Fish (0)';
    collectBtn.appendChild(label);
    collectWrap.appendChild(collectBtn);

    grid.appendChild(panel);

    collectBtn.addEventListener('click', function(){ collectFishFarmPending(); });

    updateFishFarmUi(Date.now());
  }catch(_){ }
}

function closeFishFarm() {
  // Fish farm modal removed; do nothing
}


function startCast(manual){
  var curBiome = (state.currentBiome||'').toLowerCase();
  if(curBiome === 'fish farm') {
    openFishFarm();
    return;
  }
  
  state.manualMode = !!manual;
  clearAllTimers(true); resetProgressBar();
  state.phase='casting'; setPhaseClassFor(els.action,'casting'); setLabel(els.action,'Casting... (click to speed up)');
  enable(els.action);

  var ms = state.manualMode ? MANUAL_CAST_MS : currentCastMs();
  var s=now(), e=s+ms; setProgress(s,e,ms);
  state.timers.expire=setTimeout(startWait, ms);
  log((state.manualMode?'Manual':'Auto')+' cast for ~'+Math.round(ms/1000)+'s');
}
function startWait(){
  clearAllTimers(true); resetProgressBar();
  state.phase='waiting'; setPhaseClassFor(els.action,'waiting'); setLabel(els.action,'Waiting for a bite...'); disable(els.action);

  var wait = state.manualMode
    ? (function(){ var min=MANUAL_WAIT_MIN_MS, max=MANUAL_WAIT_MAX_MS; var actual=Math.round(rand(min,max)); return {min:min, max:max, actual:actual}; })()
    : effectiveWaitAt();

  var s=now(); setProgress(s, s+wait.actual, wait.actual);
  state.timers.wait=setTimeout(triggerBite, wait.actual);
  if(!state.manualMode){ state.timers.guard=setTimeout(function(){ if(state.phase==='waiting') triggerBite(); }, wait.max+1500); }
  log('Waiting scheduled. Bite in ~'+Math.round(wait.actual/1000)+'s');
}

/* bite + reel window/mini-game */
function triggerBite(){
  clearAllTimers(true); resetProgressBar();
  state.current=pendingFish();
  if(!state.current){
    var meta = getBiomeMeta(state.currentBiome);
    var curBiome = (state.currentBiome||'').toLowerCase();
    var hungry = (curBiome === 'dark ocean' && hasInsanityFish());
    var msg = hungry ? 'the water seems hungry' : ((meta && meta.message) ? meta.message : 'Nothing here.');
    var idleMsg = hungry ? 'the water seems hungry' : ((meta && meta.message) ? meta.message : 'Nothing here. Back to idle.');
    log(msg);
    state.phase='idle';
    state.current = null;
    setPhaseClassFor(els.action,null);
    setLabel(els.action, idleMsg);
    state.noAutoUntil = now() + 1200;
    disable(els.action);
    setTimeout(function(){ enable(els.action); setIdleLabel(els.action); }, 1000);
    renderAll();
    return;
  }
  log('Bite from '+state.current.species+' ('+state.current.lengthCm+' cm)');

  if(!state.manualMode && state.autoReel && state.autoReelOn){
    setLabel(els.action,'Reeling (auto)'); setPhaseClassFor(els.action,'window');
    setTimeout(reel, 250);
    return;
  }

  if(state.manualMode){
    showReelGame();
  }else{
    state.phase='window'; setPhaseClassFor(els.action,'window'); setLabel(els.action,'Reel now!');
    enable(els.action);
    var w=reelWindowFor(state.current.lengthCm, state.current.species), bm=bootsMods();
    w = Math.round(w * (1 + clamp(bm.reel,0,0.95)));
    var s=now(), e=s+w; state.total=w; setProgress(s,e,w);
    state.timers.expire=setTimeout(miss, w);
  }
}

/* reel mini-game */
function enterReelGameUI(startFrac, widthFrac){
  var btn = els.action; if(!btn) return;
  btn.dataset.prevHtml = btn.innerHTML;
  btn.classList.add('is-reelgame');
  btn.innerHTML = '<div class="reel-bg"></div><div class="reel-label">Reel</div><div class="reel-zone"></div><div class="reel-slider"></div>';

  var zone = btn.querySelector('.reel-zone');
  var slider = btn.querySelector('.reel-slider');

  var start = startFrac;
  var end = Math.min(0.98, start + widthFrac);
  zone.style.left = (start*100)+'%';
  zone.style.width = ((end-start)*100)+'%';

  state.reelGame = { el: btn, sliderEl: slider, zoneStart: start, zoneEnd: end, pos: 0.0, dir: 1, lastTs: now() };
}
function exitReelGameUI(){
  var btn = els.action; if(!btn) return;
  btn.classList.remove('is-reelgame');
  if(btn.dataset.prevHtml !== undefined){
    btn.innerHTML = btn.dataset.prevHtml;
    delete btn.dataset.prevHtml;
    els.btnFill = $('btnFill');
  }
}
function showReelGame(){
  state.phase='window'; setPhaseClassFor(els.action,'window');
  setLabel(els.action,''); enable(els.action);
  clearReelGame();

  var start = rand(REEL_ZONE_MIN, REEL_ZONE_MAX);
  enterReelGameUI(start, REEL_ZONE_WIDTH);

  state.timers.raf = requestAnimationFrame(tickReelGame);
  state.timers.expire = setTimeout(function(){ if(state.phase==='window' && state.reelGame){ clearReelGame(); miss(); } }, REEL_GAME_MS);
}
function tickReelGame(){
  if(!state.reelGame) return;
  var rg = state.reelGame;
  var t = now();
  var dt = Math.max(0, (t - rg.lastTs)/1000);
  rg.lastTs = t;

  rg.pos += rg.dir * REEL_SLIDER_SPEED * dt;
  if(rg.pos < 0){ rg.pos = 0; rg.dir = 1; }
  if(rg.pos > 0.98){ rg.pos = 0.98; rg.dir = -1; }
  if(rg.sliderEl) rg.sliderEl.style.left = (rg.pos*100)+'%';
  state.timers.raf = requestAnimationFrame(tickReelGame);
}
function clearReelGame(){
  if(state.timers.raf){ cancelAnimationFrame(state.timers.raf); state.timers.raf=0; }
  if(state.reelGame){ exitReelGameUI(); }
  state.reelGame = null;
}

/* reel outcome (Rod 1) */
function reel(){
  clearAllTimers(true);
  clearReelGame();

  var curBiome = (state.currentBiome||'').toLowerCase();
  var meta = getBiomeMeta(state.currentBiome);
  if(meta && meta.catchable === false && meta.behavior !== 'farm'){
    state.current = null;
    resetProgressBar();
    var hungry = (curBiome === 'dark ocean' && hasInsanityFish());
  var idleMsg = hungry ? 'the water seems hungry' : (meta.message || 'Nothing here. Back to idle.');
    setLabel(els.action, idleMsg);
    setPhaseClassFor(els.action, null);
    state.phase = 'idle';
    state.noAutoUntil = now() + 1200;
  log(hungry ? 'the water seems hungry' : (meta.message || 'Nothing here.'));
    disable(els.action);
  setTimeout(function(){ enable(els.action); setIdleLabel(els.action); }, 1000);
    renderAll();
    return;
  }

  var item=null;
  // Challenge 2: force junk-only catches
  if(state.activeChallenge===2){
    item = pendingJunk();
    recordFishDiscovery(item.name, (item && item.rarity) ? item.rarity : 'common');
    if(addToInventory(item)) log('Fished up '+item.name+' (Challenge 2).');
    else log('No space - junk discarded.');
    gainXP(1);
    var lossC2 = pondLossPerCatch();
    changePondHealth(-lossC2);
    state.current=null; resetProgressBar(); setLabel(els.action,'Caught! Back to idle.'); setPhaseClassFor(els.action,null);
    state.phase='idle'; state.noAutoUntil = now() + 1200;
  disable(els.action); setTimeout(function(){ enable(els.action); setIdleLabel(els.action); }, 1000);
    renderAll();
    return;
  }
  var r = Math.random();
  if(r < 0.05){
    item = pendingReagent();
    if(addToInventory(item)) log('Fished up '+item.name+' (Reagent) and stashed it in your inventory (worth '+fmtMoney(sellPrice(item))+').');
    else log('No space - reagent discarded.');
  }else if(r < 0.17){
    item=pendingBoots();
    if(addToInventory(item)) log('You reeled in '+cap(item.rarity)+' Boots! '+fmtMoney(sellPrice(item)));
    else log('No space - boots lost.');
  }else{
    // 50% of remaining goes to junk
    if(r < 0.585){
      item = pendingJunk();
      recordFishDiscovery(item.name, (item && item.rarity) ? item.rarity : 'common');
      if(addToInventory(item)) log('Fished up '+item.name+'.');
      else log('No space - junk discarded.');
    }else{
      // In Fish Farm biome, suppress fish catches and convert to junk instead
      if(meta && meta.behavior === 'farm'){
        // In farm behavior, either send fish to the farm or convert to junk (handled below after selecting item)
        item = pendingFish();
        if(!item){
          item = pendingJunk();
          recordFishDiscovery(item.name, (item && item.rarity) ? item.rarity : 'common');
          if(addToInventory(item)) log('Fished up '+item.name+'.');
          else log('No space - junk discarded.');
        }else{
          // Received a fish - add to farm if possible
          if(item && item.type==='fish'){ recordFishDiscovery(item.species, item.rarity); }
          if(addToFishFarm(item)){ log('Added '+item.species+' ('+item.lengthCm+' cm) to fish farm'); }
          else log('Fish farm error');
        }
      } else {
        item=state.current||pendingFish();
        if(item && item.type==='fish'){ recordFishDiscovery(item.species, item.rarity); }
        if(curBiome === 'fish farm') {
          if(addToFishFarm(item)){ log('Added '+item.species+' ('+item.lengthCm+' cm) to fish farm'); }
          else log('Fish farm error');
        } else {
          if(addToInventory(item)){ log('Caught '+item.species+' ('+item.lengthCm+' cm) for '+fmtMoney(sellPrice(item))); questProgress(item); }
          else log('No space - fish released.');
        }
      }
    }
  }
  if(item && item.type==='fish'){ recordFishCatch(); }
  gainXP(1);

  var loss = pondLossPerCatch();
  changePondHealth(-loss);

  state.current=null; resetProgressBar(); setLabel(els.action,'Caught! Back to idle.'); setPhaseClassFor(els.action,null);
  state.phase='idle'; state.noAutoUntil = now() + 1200;
  disable(els.action); setTimeout(function(){ enable(els.action); setIdleLabel(els.action); }, 1000);
  renderAll();
}
function miss(){
  clearAllTimers(true); resetProgressBar(); setPhaseClassFor(els.action,null);
  clearReelGame();
  state.current=null; state.phase='idle';
  setLabel(els.action,'Missed the bite.'); state.noAutoUntil = now() + 1200;
  disable(els.action); setTimeout(function(){ enable(els.action); setIdleLabel(els.action); }, 800);
}

/* Rod 2 flow */
function nudgeCastingSpeed2(){
  if(state.phase2!=='casting') return;
  var t = now();
  var remain = Math.max(0, state.t1_2 - t);
  if(remain<=0){ return; }
  var reduce = Math.max(200, Math.min(remain*0.12, 2000));
  state.t1_2 -= reduce;
  if(state.t1_2 <= t){
    if(state.timers2.expire) clearTimeout(state.timers2.expire);
    startWait2();
  }
}
function startCast2(manual){
  if(!state.hasRod2) return;
  state.manualMode2 = !!manual;
  clearAllTimers2(true); resetProgressBar2();
  state.phase2='casting'; setPhaseClassFor(els.action2,'casting'); setLabel(els.action2,'Casting... (click to speed up)');
  enable(els.action2);

  var ms = state.manualMode2 ? MANUAL_CAST_MS : currentCastMs();
  var s=now(), e=s+ms; setProgress2(s,e,ms);
  state.timers2.expire=setTimeout(startWait2, ms);
  log('[Rod 2] '+(state.manualMode2?'Manual':'Auto')+' cast for ~'+Math.round(ms/1000)+'s');
}
function startWait2(){
  clearAllTimers2(true); resetProgressBar2();
  state.phase2='waiting'; setPhaseClassFor(els.action2,'waiting'); setLabel(els.action2,'Waiting for a bite...'); disable(els.action2);

  var wait = state.manualMode2
    ? (function(){ var min=MANUAL_WAIT_MIN_MS, max=MANUAL_WAIT_MAX_MS; var actual=Math.round(rand(min,max)); return {min:min, max:max, actual:actual}; })()
    : effectiveWaitAt();

  var s=now(); setProgress2(s, s+wait.actual, wait.actual);
  state.timers2.wait=setTimeout(triggerBite2, wait.actual);
  if(!state.manualMode2){ state.timers2.guard=setTimeout(function(){ if(state.phase2==='waiting') triggerBite2(); }, wait.max+1500); }
  log('[Rod 2] Waiting scheduled. Bite in ~'+Math.round(wait.actual/1000)+'s');
}
function triggerBite2(){
  clearAllTimers2(true); resetProgressBar2();
  state.current2=pendingFish();
  if(!state.current2){
    var meta2 = getBiomeMeta(state.currentBiome);
    var curBiome2 = (state.currentBiome||'').toLowerCase();
    var hungry2 = (curBiome2 === 'dark ocean' && hasInsanityFish());
    var msg2 = hungry2 ? 'the water seems hungry' : ((meta2 && meta2.message) ? meta2.message : 'Nothing here.');
    var idleMsg2 = hungry2 ? 'the water seems hungry' : ((meta2 && meta2.message) ? meta2.message : 'Nothing here. Back to idle.');
    log('[Rod 2] '+msg2);
    state.phase2='idle';
    state.current2 = null;
    setPhaseClassFor(els.action2,null);
    setLabel(els.action2, idleMsg2);
    state.noAutoUntil2 = now() + 1200;
    disable(els.action2);
    setTimeout(function(){ enable(els.action2); setIdleLabel(els.action2); }, 1000);
    renderAll();
    return;
  }
  log('[Rod 2] Bite from '+state.current2.species+' ('+state.current2.lengthCm+' cm)');

  if(!state.manualMode2 && state.autoReel && state.autoReelOn2){
    setLabel(els.action2,'Reeling (auto)'); setPhaseClassFor(els.action2,'window');
    return;
  }

  if(state.manualMode2){
    showReelGame2();
  }else{
    state.phase2='window'; setPhaseClassFor(els.action2,'window'); setLabel(els.action2,'Reel now!');
    enable(els.action2);
    var w=reelWindowFor(state.current2.lengthCm, state.current2.species), bm=bootsMods();
    w = Math.round(w * (1 + clamp(bm.reel,0,0.95)));
    var s=now(), e=s+w; state.total2=w; setProgress2(s,e,w);
    state.timers2.expire=setTimeout(miss2, w);
  }
}
function enterReelGameUI2(startFrac, widthFrac){
  var btn = els.action2; if(!btn) return;
  btn.dataset.prevHtml = btn.innerHTML;
  btn.classList.add('is-reelgame');
  btn.innerHTML = '<div class="reel-bg"></div><div class="reel-label">Reel</div><div class="reel-zone"></div><div class="reel-slider"></div>';
  var zone = btn.querySelector('.reel-zone');
  var slider = btn.querySelector('.reel-slider');
  var start = startFrac, end = Math.min(0.98, start + widthFrac);
  zone.style.left = (start*100)+'%'; zone.style.width = ((end-start)*100)+'%';
  state.reelGame2 = { el: btn, sliderEl: slider, zoneStart: start, zoneEnd: end, pos: 0.0, dir: 1, lastTs: now() };
}
function exitReelGameUI2(){
  var btn = els.action2; if(!btn) return;
  btn.classList.remove('is-reelgame');
  if(btn.dataset.prevHtml !== undefined){
    btn.innerHTML = btn.dataset.prevHtml;
    delete btn.dataset.prevHtml;
    els.btnFill2 = $('btnFill2');
  }
}
function showReelGame2(){
  state.phase2='window'; setPhaseClassFor(els.action2,'window'); setLabel(els.action2,''); enable(els.action2);
  clearReelGame2();
  var start = rand(REEL_ZONE_MIN, REEL_ZONE_MAX);
  enterReelGameUI2(start, REEL_ZONE_WIDTH);
  state.timers2.raf = requestAnimationFrame(tickReelGame2);
  state.timers2.expire = setTimeout(function(){ if(state.phase2==='window' && state.reelGame2){ clearReelGame2(); miss2(); } }, REEL_GAME_MS);
}
function tickReelGame2(){
  if(!state.reelGame2) return;
  var rg = state.reelGame2;
  var t = now();
  var dt = Math.max(0, (t - rg.lastTs)/1000);
  rg.lastTs = t;
  rg.pos += rg.dir * REEL_SLIDER_SPEED * dt;
  if(rg.pos < 0){ rg.pos = 0; rg.dir = 1; }
  if(rg.pos > 0.98){ rg.pos = 0.98; rg.dir = -1; }
  if(rg.sliderEl) rg.sliderEl.style.left = (rg.pos*100)+'%';
  state.timers2.raf = requestAnimationFrame(tickReelGame2);
}
function clearReelGame2(){
  if(state.timers2.raf){ cancelAnimationFrame(state.timers2.raf); state.timers2.raf=0; }
  if(state.reelGame2){ exitReelGameUI2(); }
  state.reelGame2 = null;
}
function reel2(){
  clearAllTimers2(true);
  var curBiome = (state.currentBiome||'').toLowerCase();
  var meta = getBiomeMeta(state.currentBiome);
  if(meta && meta.catchable === false && meta.behavior !== 'farm'){
    log('[Rod 2] ' + (meta.message || 'Nothing here.'));
  var hungryMsg2 = ((state.currentBiome || '').toLowerCase() === 'dark ocean' && hasInsanityFish());
  var idleMsg2 = hungryMsg2 ? 'the water seems hungry' : (meta.message || 'Nothing here. Back to idle.');
  state.current2 = null; resetProgressBar2(); setLabel(els.action2, idleMsg2); setPhaseClassFor(els.action2, null); state.phase2 = 'idle'; state.noAutoUntil2 = now() + 1200; disable(els.action2); setTimeout(function(){ enable(els.action2); setIdleLabel(els.action2); }, 1000); renderAll(); return;
  }
  clearReelGame2();
  var item=null;
  // Challenge 2: force junk-only catches (Rod 2)
  if(state.activeChallenge===2){
    item = pendingJunk();
    recordFishDiscovery(item.name, (item && item.rarity) ? item.rarity : 'common');
    if(addToInventory(item)) log('[Rod 2] Fished up '+item.name+' (Challenge 2).');
    else log('[Rod 2] No space - junk discarded.');
    gainXP(1);
    var loss2 = pondLossPerCatch(); changePondHealth(-loss2);
    state.current2=null; resetProgressBar2(); setLabel(els.action2,'Caught! Back to idle.'); setPhaseClassFor(els.action2,null);
    state.phase2='idle'; state.noAutoUntil2 = now() + 1200;
  disable(els.action2); setTimeout(function(){ enable(els.action2); setIdleLabel(els.action2); }, 1000);
    renderAll();
    return;
  }
  var r = Math.random();
  if(r < 0.05){
    item = pendingReagent();
    if(addToInventory(item)) log('[Rod 2] Fished up '+item.name+' (Reagent) and stored it in the inventory (worth '+fmtMoney(sellPrice(item))+').');
    else log('[Rod 2] No space - reagent discarded.');
  }else if(r < 0.17){
    item=pendingBoots();
    if(addToInventory(item)) log('[Rod 2] Reeled in '+cap(item.rarity)+' Boots! '+fmtMoney(sellPrice(item)));
    else log('[Rod 2] No space - boots lost.');
  }else{
    if(r < 0.585){
      item = pendingJunk();
      recordFishDiscovery(item.name, (item && item.rarity) ? item.rarity : 'common');
      if(addToInventory(item)) log('[Rod 2] Fished up '+item.name+'.');
      else log('[Rod 2] No space - junk discarded.');
    }else{
      if(meta && meta.behavior === 'farm'){
        item = pendingFish();
        if(!item){
          item = pendingJunk();
          recordFishDiscovery(item.name, (item && item.rarity) ? item.rarity : 'common');
          if(addToInventory(item)) log('[Rod 2] Fished up '+item.name+'.');
          else log('[Rod 2] No space - junk discarded.');
        }else{
          if(item && item.type==='fish'){ recordFishDiscovery(item.species, item.rarity); }
          if(addToFishFarm(item)){ log('[Rod 2] Added '+item.species+' ('+item.lengthCm+' cm) to fish farm'); }
          else log('[Rod 2] Fish farm error');
        }
      } else {
        item=state.current2||pendingFish();
        if(item && item.type==='fish'){ recordFishDiscovery(item.species, item.rarity); }
        if(addToInventory(item)){ log('[Rod 2] Caught '+item.species+' ('+item.lengthCm+' cm) for '+fmtMoney(sellPrice(item))); questProgress(item); }
        else log('[Rod 2] No space - fish released.');
      }
    }
  }
  if(item && item.type==='fish'){ recordFishCatch(); }
  gainXP(1);
  var loss = pondLossPerCatch(); changePondHealth(-loss);
  state.current2=null; resetProgressBar2(); setLabel(els.action2,'Caught! Back to idle.'); setPhaseClassFor(els.action2,null);
  state.phase2='idle'; state.noAutoUntil2 = now() + 1200;
  disable(els.action2); setTimeout(function(){ enable(els.action2); setIdleLabel(els.action2); }, 1000);
  renderAll();
}
function miss2(){
  clearAllTimers2(true); resetProgressBar2(); setPhaseClassFor(els.action2,null);
  clearReelGame2();
  state.current2=null; state.phase2='idle';
  setLabel(els.action2,'Missed the bite.'); state.noAutoUntil2 = now() + 1200;
  disable(els.action2); setTimeout(function(){ enable(els.action2); setIdleLabel(els.action2); }, 800);
}

/* per-catch pond loss with mitigation */
function pondLossPerCatch(){
  var base = 2;
  var lvl = (state.talents.pondMitigation||0);
  var mult = 1 - (0.10 * lvl);
  mult = clamp(mult, 0.1, 1);
  return Math.max(0.2, +(base * mult).toFixed(2));
}

/* inventory UI */
function rarityClass(r){ var map={common:'r-common',uncommon:'r-uncommon',rare:'r-rare',epic:'r-epic',legendary:'r-legendary','very rare':'r-epic'}; return map[r]||'r-common'; }
function makeSlot(it, handlers, locked, opts){
  if(locked===undefined) locked=false;
  var options = opts || {};
  var showBadge = options.showBadge !== false;
  var slot=document.createElement('div'); slot.className='slot '+(locked?'locked':(it?'':'empty'));
  slot.addEventListener('mouseenter', function(){ slot.classList.add('hovering'); });
  slot.addEventListener('mouseleave', function(){ slot.classList.remove('hovering'); });
  var invIndex = (typeof options.invIndex === 'number') ? options.invIndex : null;
  if(it && it.locked){ slot.classList.add('item-locked'); }
  ensureJunkRecyclerState();
  if(invIndex!=null && state._selectingRecycler && state.junkRecyclerPending.indexOf(invIndex)>=0){
    slot.classList.add('recycler-picked');
  }
  if(invIndex!=null && it){
    slot.addEventListener('click', function(e){
      if(e.shiftKey){
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleItemLock(invIndex);
      }
    }, true);
  }
  if(locked || !it) return slot;

  var item=document.createElement('div'); item.className='item';
  if(it.rarity) item.classList.add(rarityClass(it.rarity));

  if(!applyItemIcon(item, it)){
    var label = 'F';
    if(it.type==='fish'){
      label = it.species.split(/\s+/).slice(0,2).map(function(w){return w[0];}).join('').toUpperCase() || 'F';
    }else if(it.type==='boots'){ label='BT'; }
    else if(it.type==='hook'){ label='HK'; }
    else if(it.type==='tonic'){ label='PT'; }
    else if(it.type==='junk'){ label='J'; }
    else if(it.type==='reagent'){ label=shortFishLabel(it.name||'RG'); }
    else if(it.type==='potion'){ label='PO'; }
    else if(it.type==='ticket'){ label='TK'; }
    item.textContent = label;
  }

  var tip='';
  if(it.type==='boots'){
    var m=it.mods||{cast:0,reel:0,bite:0};
    tip=(it.name||'Boots')+' ('+cap(it.rarity)+')\nCast -'+Math.round(m.cast*100)+'%\nReel +'+Math.round(m.reel*100)+'%\nWait -'+Math.round(m.bite*100)+'%\nLeft click: Equip\nRight click: Sell for '+fmtMoney(sellPrice(it));
  }else if(it.type==='hook'){
    var mods=it.mods||{};
    var castVal = (typeof mods.cast==='number') ? mods.cast : 0;
      }else if(it.type==='tackle'){
        grid.appendChild(makeSlot(it, {
          left:function(){ if(equipTackleFromInventory(idx, it)){ renderAll(); } },
          right:function(){
            if(it.locked){ warnLockedForSale(it); return; }
            var price = sellPrice(it);
            state.money += price;
            setLastSold(it, price);
            state.inventory[idx] = null;
            log('Sold '+(it.name||'Tackle')+' for '+fmtMoney(price));
            renderAll();
          }
        }, false, { invIndex: idx }));
    var reelVal = (typeof mods.reel==='number') ? mods.reel : 0;
    var biteVal = (typeof mods.bite==='number') ? mods.bite : 0;
    var hookVal = (typeof mods.hook==='number') ? mods.hook : 0;
    tip=(it.name||'Hook')+' ('+cap(it.rarity||'common')+')';
    if(mods.cast!==undefined){
      tip += '\nCast '+(castVal>=0?'-':'+')+Math.abs(Math.round(castVal*100))+'%';
    }
    if(mods.reel!==undefined){
      var reelPctInv = Math.round(reelVal*100);
      tip += '\nReel '+(reelPctInv>=0?'+':'')+reelPctInv+'%';
    }
    if(mods.bite!==undefined){
      tip += '\nWait '+(biteVal>=0?'-':'+')+Math.abs(Math.round(biteVal*100))+'%';
    }
    var hookPctInv = Math.round(hookVal*100);
    tip += '\nHook '+(hookPctInv>=0?'+':'')+hookPctInv+'%';
    tip += '\nLeft click: Equip\nRight click: Sell for '+fmtMoney(sellPrice(it));
  }else if(it.type==='tonic'){
    tip='Pond Tonic\nClick: Heal pond by +'+(it.heal||5)+'%';
  }else if(it.type==='junk'){ tip=(it.name||'Junk')+'\nType: Junk\nRight click: Sell for '+fmtMoney(sellPrice(it)); }
  else if(it.type==='reagent'){ tip=(it.name||'Reagent')+'\nType: Reagent'+(it.rarity?(' ('+cap(it.rarity)+')'):'')+'\nRight click: Sell for '+fmtMoney(sellPrice(it)); }
  else if(it.type==='potion'){ tip=(it.name||'Potion')+'\nType: Potion\nClick: Use'; }
  else if(it.type==='ticket'){ tip=(it.name||'Ticket')+'\nType: Ticket\nClick: Use'; }
  else{ tip=it.species+' ( '+it.lengthCm+' cm)\n'+fmtMoney(sellPrice(it))+(it.rarity?('\n'+cap(it.rarity)): '')+'\nRight click: Sell'; }
  if(it.type==='fish'){ tip = buildFishTooltip(it); }
  else{ tip += '\nShift+Left click: Lock/Unlock'; }
  item.addEventListener('mouseenter', function(e){ showTip(tip,e.clientX,e.clientY); });
  item.addEventListener('mousemove', function(e){ showTip(tip,e.clientX,e.clientY); });
  item.addEventListener('mouseleave', hideTip);

  if(typeof handlers==='function'){ item.addEventListener('click', handlers); }
  else if(handlers && typeof handlers==='object'){
    if(handlers.left) item.addEventListener('click', handlers.left);
    if(handlers.right) item.addEventListener('contextmenu', function(e){ e.preventDefault(); handlers.right(e); });
  }
  // Trophy assign intercept
  item.addEventListener('click', function(e){
    try{
      if(state.alchemyAssignSlot>=0 && it && alchemyEligible(it)){ e.preventDefault(); e.stopPropagation(); var slot = state.alchemyAssignSlot; state.alchemyAssignSlot = -1; var invIdx = state.inventory.indexOf(it); if(invIdx<0){ invIdx = state.inventory.findIndex(function(x){ return x===it; }); } if(invIdx<0){ invIdx = state.inventory.findIndex(function(x){ return x && x.type===it.type && ((it.type==='fish' && x.species===it.species && x.lengthCm===it.lengthCm) || (it.type!=='fish' && (x.name||'')===(it.name||''))); }); } if(invIdx>=0){ state.alchemySel[slot]=invIdx; if(els.inventoryModal) els.inventoryModal.setAttribute('aria-hidden','true'); renderAlchemy(); renderAll(); return; } }
      if(state._selectingRecycler && it && junkEligible(it)){
        e.preventDefault(); e.stopPropagation();
        var idxRef = (invIndex!=null) ? invIndex : state.inventory.indexOf(it);
        if(idxRef<0){ idxRef = state.inventory.findIndex(function(x){ return x===it; }); }
        if(idxRef<0){ idxRef = state.inventory.findIndex(function(x){ return x && x.type==='junk' && (x.name||'')===(it.name||'') && sellPrice(x)===sellPrice(it); }); }
        if(idxRef<0) return;
        var candidate = state.inventory[idxRef];
        if(candidate && candidate.locked){ warnLockedForSale(candidate); return; }
        toggleRecyclerPending(idxRef);
        renderInventoryFull();
        return;
      }
      if(state.trophyAssignSlot>=0 && it && it.type==='fish'){
        e.preventDefault(); e.stopPropagation();
        var slot = state.trophyAssignSlot; state.trophyAssignSlot = -1;
        // find inventory index by comparing reference; fall back by species/length/price
        var invIdx = state.inventory.indexOf(it);
        if(invIdx<0){ invIdx = state.inventory.findIndex(function(x){ return x && x.type==='fish' && x.species===it.species && x.lengthCm===it.lengthCm && x.price===it.price; }); }
        if(invIdx>=0){ assignFishToTrophy(slot, invIdx); }
        if(els.inventoryModal) els.inventoryModal.setAttribute('aria-hidden','true');
        renderTrophyRoom();
        renderAll(); return;
      }
    }catch(_){}
  }, true);

  slot.appendChild(item);

  if(showBadge){
    var badge=document.createElement('div'); badge.className='badge';
    if(it.type==='boots') badge.textContent='Boots';
    else if(it.type==='hook') badge.textContent='Hook';
    else if(it.type==='tonic') badge.textContent='Tonic';
    else if(it.type==='potion') badge.textContent='Potion';
    else if(it.type==='ticket') badge.textContent='Ticket';
    else badge.textContent=fmtMoney(sellPrice(it));
    slot.appendChild(badge);
  }

  return slot;
}
function makeTrashSlot(last){
  var slot=document.createElement('div'); slot.className='slot '+(last?'':'empty');
  slot.addEventListener('mouseenter', function(){ slot.classList.add('hovering'); });
  slot.addEventListener('mouseleave', function(){ slot.classList.remove('hovering'); });
  if(!last) return slot;

  var it=last.item, price=last.price;
  var item=document.createElement('div'); item.className='item';
  if(it.rarity) item.classList.add(rarityClass(it.rarity));
  if(!applyItemIcon(item, it)){
    var label = (it.type==='boots') ? 'BT' : (it.type==='hook' ? 'HK' : (it.type==='tonic' ? 'PT' : (it.type==='reagent' ? 'RG' : (it.species||it.name||'F').split(/\s+/).slice(0,2).map(function(w){return w[0];}).join('').toUpperCase())));
    item.textContent = label;
  }

  var tip='Buy back for '+fmtMoney(price);
  if(state.money < price) tip += '\n(Not enough money)';
  item.addEventListener('mouseenter', function(e){ showTip(tip,e.clientX,e.clientY); });
  item.addEventListener('mousemove', function(e){ showTip(tip,e.clientX,e.clientY); });
  item.addEventListener('mouseleave', hideTip);
  item.addEventListener('click', function(){ recoverLastSold(); });

  var badge=document.createElement('div'); badge.className='badge';
  badge.textContent='Buyback';
  slot.appendChild(item); slot.appendChild(badge);

  if(state.money < price){ slot.style.opacity='.6'; }
  return slot;
}

function isAlchemyReservedIndex(idx){
  try{
    var sel = state.alchemySel;
    if(!sel || !sel.length) return false;
    for(var i=0;i<sel.length;i++){
      if(sel[i] === idx) return true;
    }
  }catch(_){ }
  return false;
}

/* preview: first 3 filled, then spacer, then buyback */
function renderInventoryPreview(){
  var root=els.invPreview; if(!root) return;
  root.innerHTML='';

  var filled = [];
  for(var i=0;i<state.capacity;i++){
    var it = state.inventory[i];
    if(it && !isAlchemyReservedIndex(i)){ filled.push({idx:i, it:it}); if(filled.length>=3) break; }
  }

  for(var j=0;j<3;j++){
    if(j < filled.length){
      (function(ref){
        var it = ref.it, idx = ref.idx;
        if(it.type==='fish'){
          root.appendChild(makeSlot(it, {
            left:function(){
              if(state._farmAssignSlot>=0){
                var slot = state._farmAssignSlot; state._farmAssignSlot = -1;
                state.fishFarm[slot] = it; state.inventory[idx] = null;
                log('Added '+it.species+' to Fish Farm slot '+(slot+1)+'.');
                renderFishFarm(); renderInventoryPreview(); closeInventoryModal();
                return;
              }
            },
            right:function(){
              if(it.locked){ warnLockedForSale(it); return; }
              var price = sellPrice(it);
              state.money += price;
              setLastSold(it, price);
              state.inventory[idx] = null;
              log('Sold '+it.species+' for '+fmtMoney(price)+' (preview)');
              renderAll();
            }
          }, false, { invIndex: idx }));
        }else if(it.type==='boots'){
          root.appendChild(makeSlot(it, {
            left:function(){ if(equipBootsFromInventory(idx, it)){ renderAll(); } },
            right:function(){
              if(it.locked){ warnLockedForSale(it); return; }
              var price=sellPrice(it); state.money+=price; setLastSold(it, price); state.inventory[idx]=null; log('Sold boots for '+fmtMoney(price)+' (preview)'); renderAll();
            }
          }, false, { invIndex: idx }));
        }else if(it.type==='hook'){
          root.appendChild(makeSlot(it, {
            left:function(){ if(equipHookFromInventory(idx, it)){ renderAll(); } },
            right:function(){
              if(it.locked){ warnLockedForSale(it); return; }
              var price=sellPrice(it);
              state.money+=price;
              setLastSold(it, price);
              state.inventory[idx]=null;
              log('Sold '+(it.name||'Hook')+' for '+fmtMoney(price)+' (preview)');
              renderAll();
            }
          }, false, { invIndex: idx }));
        }else if(it.type==='tackle'){
          root.appendChild(makeSlot(it, {
            left:function(){ if(equipTackleFromInventory(idx, it)){ renderAll(); } },
            right:function(){
              if(it.locked){ warnLockedForSale(it); return; }
              var price=sellPrice(it);
              state.money+=price;
              setLastSold(it, price);
              state.inventory[idx]=null;
              log('Sold '+(it.name||'Tackle')+' for '+fmtMoney(price)+' (preview)');
              renderAll();
            }
          }, false, { invIndex: idx }));
        }else if(it.type==='tonic'){
          root.appendChild(makeSlot(it, { left:function(){ usePondTonic(idx, it); } }, false, { invIndex: idx }));
        }else if(it.type==='potion'){
          root.appendChild(makeSlot(it, { left:function(){ usePotion(idx, it); } }, false, { invIndex: idx }));
        }else if(it.type==='ticket'){
          root.appendChild(makeSlot(it, { left:function(){ useDarbyTicket(idx, it); } }, false, { invIndex: idx }));
        }else if(it.type==='junk'){
          root.appendChild(makeSlot(it, {
            right:function(){
              if(it.locked){ warnLockedForSale(it); return; }
              var price = sellPrice(it);
              state.money += price;
              setLastSold(it, price);
              state.inventory[idx] = null;
              log('Sold '+(it.name||'Junk')+' for '+fmtMoney(price)+' (preview)');
              renderAll();
            }
          }, false, { invIndex: idx }));
        }else if(it.type==='reagent'){
          root.appendChild(makeSlot(it, {
            right:function(){
              if(it.locked){ warnLockedForSale(it); return; }
              var price = sellPrice(it);
              state.money += price;
              setLastSold(it, price);
              state.inventory[idx] = null;
              log('Sold '+(it.name||'Reagent')+' for '+fmtMoney(price)+' (preview)');
              renderAll();
            }
          }, false, { invIndex: idx }));
        }else{
          root.appendChild(makeSlot(null,null,false));
        }
      })(filled[j]);
    }else{
      root.appendChild(makeSlot(null,null,false));
    }
  }

  var sp=document.createElement('div'); sp.className='preview-spacer'; root.appendChild(sp);
  root.appendChild( makeTrashSlot(state.lastSold) );
}

/* full inventory grid */
function ensurePager(){
  var pager = els.invPager; if(!pager) return;
  if(!pager._wired){
    pager._wired = true;
    pager.addEventListener('click', function(e){
      if(e.target && e.target.id==='invPrev'){ changeInvPage(-1); }
      if(e.target && e.target.id==='invNext'){ changeInvPage(1); }
    });
  }
}
function changeInvPage(delta){
  var total = Math.max(1, Math.ceil(Math.max(state.capacity,1) / SLOTS_PER_PAGE));
  state.invPage = Math.max(0, Math.min(total-1, state.invPage + delta));
  renderInventoryFull();
}
function renderInventoryFull(){
  ensurePager();
  var grid = els.invGridFull; if(!grid) return;
  grid.innerHTML='';
  var total = Math.max(1, Math.ceil(Math.max(state.capacity,1) / SLOTS_PER_PAGE));
  var start = state.invPage * SLOTS_PER_PAGE;
  var end = start + SLOTS_PER_PAGE;
  for(var i=start;i<end;i++){
    (function(idx){
      if(idx >= state.capacity){ grid.appendChild(makeSlot(null,null,true)); return; }
      var it=state.inventory[idx] || null;
      if(isAlchemyReservedIndex(idx)){ grid.appendChild(makeSlot(null,null,false)); return; }
      if(!it){ grid.appendChild(makeSlot(null,null,false)); return; }
      if(it.type==='fish'){
        grid.appendChild(makeSlot(it, {
          left:function(){
            if(state._farmAssignSlot>=0){
              var slot = state._farmAssignSlot; state._farmAssignSlot = -1;
              state.fishFarm[slot] = it;
              state.inventory[idx] = null;
              log('Added '+it.species+' to Fish Farm slot '+(slot+1)+'.');
              renderFishFarm();
              renderInventoryFull();
              renderInventoryPreview();
              closeInventoryModal();
              return;
            }
          },
          right:function(){
            if(it.locked){ warnLockedForSale(it); return; }
            var price = sellPrice(it);
            state.money += price;
            setLastSold(it, price);
            state.inventory[idx] = null;
            log('Sold '+it.species+' for '+fmtMoney(price));
            renderAll();
          }
        }, false, { invIndex: idx }));
      }else if(it.type==='boots'){
        grid.appendChild(makeSlot(it, {
          left:function(){ if(equipBootsFromInventory(idx, it)){ renderAll(); } },
          right:function(){
            if(it.locked){ warnLockedForSale(it); return; }
            var price=sellPrice(it); state.money+=price; setLastSold(it, price); state.inventory[idx]=null; log('Sold boots for '+fmtMoney(price)); renderAll();
          }
        }, false, { invIndex: idx }));
      }else if(it.type==='hook'){
        grid.appendChild(makeSlot(it, {
          left:function(){ if(equipHookFromInventory(idx, it)){ renderAll(); } },
          right:function(){
            if(it.locked){ warnLockedForSale(it); return; }
            var price=sellPrice(it);
            state.money+=price;
            setLastSold(it, price);
            state.inventory[idx]=null;
            log('Sold '+(it.name||'Hook')+' for '+fmtMoney(price));
            renderAll();
          }
        }, false, { invIndex: idx }));
      }else if(it.type==='tonic'){
        grid.appendChild(makeSlot(it, { left:function(){ usePondTonic(idx, it); } }, false, { invIndex: idx }));
      }else if(it.type==='potion'){
        grid.appendChild(makeSlot(it, { left:function(){ usePotion(idx, it); } }, false, { invIndex: idx }));
      }else if(it.type==='ticket'){
        grid.appendChild(makeSlot(it, { left:function(){ useDarbyTicket(idx, it); } }, false, { invIndex: idx }));
      }else if(it.type==='junk'){
        grid.appendChild(makeSlot(it, {
          right:function(){
            if(it.locked){ warnLockedForSale(it); return; }
            var price = sellPrice(it);
            state.money += price;
            setLastSold(it, price);
            state.inventory[idx] = null;
            log('Sold '+(it.name||'Junk')+' for '+fmtMoney(price));
            renderAll();
          }
        }, false, { invIndex: idx }));
      }else if(it.type==='reagent'){
        grid.appendChild(makeSlot(it, {
          right:function(){
            if(it.locked){ warnLockedForSale(it); return; }
            var price = sellPrice(it);
            state.money += price;
            setLastSold(it, price);
            state.inventory[idx] = null;
            log('Sold '+(it.name||'Reagent')+' for '+fmtMoney(price));
            renderAll();
          }
        }, false, { invIndex: idx }));
      }
    })(i);
  }
  if(els.invPageLabel){ els.invPageLabel.textContent = 'Page '+(state.invPage+1)+' / '+total; }
  updateMoneyUI();
  updateRecyclerSendButton();
}
function updateRecyclerSendButton(){
  var btn = els.invRecyclerSend; if(!btn) return;
  ensureJunkRecyclerState();
  var selecting = !!state._selectingRecycler;
  var count = recyclerPendingCount();
  btn.disabled = (!selecting) || count===0;
  btn.style.display = selecting ? '' : 'none';
  var label = btn.querySelector('.label');
  if(label){
    label.textContent = count>0 ? ('Send to Junk Recycler ('+count+')') : 'Send to Junk Recycler';
  }
}
function updateRecyclerClaimButton(){
  var btn = els.junkRecyclerClaim; if(!btn) return;
  ensureJunkRecyclerState();
  var count = state.junkRecyclerRewards.length;
  btn.disabled = count===0;
  var label = btn.querySelector('.label');
  if(label){
    label.innerHTML = 'Claim<br />Reagents ('+count+')';
  }
}
function sendSelectedJunkToRecycler(){
  ensureJunkRecyclerState();
  if(!state._selectingRecycler){
    log('Start the Add Junk flow before sending items.');
    return;
  }
  var picks = state.junkRecyclerPending.slice();
  if(!picks.length){
    log('Select one or more junk items first.');
    return;
  }
  picks.sort(function(a,b){ return a-b; });
  var valid = [];
  for(var i=0;i<picks.length;i++){
    var idx = picks[i];
    var it = state.inventory[idx];
    if(!junkEligible(it)) continue;
    if(it && it.locked){ warnLockedForSale(it); continue; }
    valid.push({ idx: idx, item: it });
  }
  if(!valid.length){
    log('Selected junk was not available.');
    clearRecyclerSelection();
    renderInventoryFull();
    return;
  }
  var removalOrder = valid.slice().sort(function(a,b){ return b.idx - a.idx; });
  for(var r=0;r<removalOrder.length;r++){
    state.inventory[removalOrder[r].idx] = null;
  }
  var queued = 0;
  for(var j=0;j<valid.length;j++){
    if(!junkEligible(valid[j].item)) continue;
    state.junkRecyclerQueue.push(valid[j].item);
    queued++;
  }
  if(queued>0){
    log('Queued '+queued+' junk item'+(queued===1?'':'s')+' for recycling.');
  }else{
    log('No junk was queued.');
  }
  loadNextRecyclerItem();
  clearRecyclerSelection();
  renderInventoryPreview();
  renderInventoryFull();
  renderJunkRecycler();
}
function renderEquipment(){
  var nice = { hat:'Hat', shirt:'Shirt', hook:'Hook', tackle:'Tackle', pants:'Pants', boots:'Boots' };
  var layout = ['hat','shirt','hook','tackle','pants','boots'];
  if(!state.equipment || typeof state.equipment!=='object'){ state.equipment = {}; }
  var grid = els.equipGrid; if(!grid) return;
  grid.innerHTML = '';

  layout.forEach(function(name){
    if(!Object.prototype.hasOwnProperty.call(state.equipment,name)){
      state.equipment[name] = null;
    }

    var slot = document.createElement('div');
    slot.className = 'slot empty equip-slot equip-slot-'+name;
    var it = state.equipment[name];

    if(it){
      slot.classList.remove('empty');
      var el = document.createElement('div');
      el.className = 'item';
      if(it.rarity) el.classList.add(rarityClass(it.rarity));

      var label;
      if(name==='boots'){ label='BT'; }
  else if(name==='hook'){ label='HK'; }
  else if(name==='tackle'){ label='TK'; }
      else{
        var niceName = nice[name] || name;
        label = (niceName && niceName.length>=2) ? (niceName[0]+niceName[1]) : (niceName||'EQ');
      }
      el.textContent = String(label||'EQ').toUpperCase();

      var mods = it.mods || {};
      var lines = [(it.name || nice[name]) + ' (' + cap(it.rarity || 'common') + ')'];

      var castVal = (typeof mods.cast === 'number') ? mods.cast : 0;
      var reelVal = (typeof mods.reel === 'number') ? mods.reel : 0;
      var biteVal = (typeof mods.bite === 'number') ? mods.bite : 0;
  var hookVal = (typeof mods.hook === 'number') ? mods.hook : 0;
  var tackleVal = (typeof mods.tackle === 'number') ? mods.tackle : null;
  var luckVal = (typeof mods.luck === 'number') ? mods.luck : null;

      if(name==='boots' || mods.cast!==undefined){
        lines.push('Cast ' + (castVal>=0?'-':'+') + Math.abs(Math.round(castVal*100)) + '%');
      }
      if(name==='boots' || mods.reel!==undefined){
        var reelPct = Math.round(reelVal*100);
        lines.push('Reel ' + (reelPct>=0?'+':'') + reelPct + '%');
      }
      if(name==='boots' || mods.bite!==undefined){
        lines.push('Wait ' + (biteVal>=0?'-':'+') + Math.abs(Math.round(biteVal*100)) + '%');
      }
      if(name==='hook' || mods.hook!==undefined){
        var hookPct = Math.round(hookVal*100);
        lines.push('Hook ' + (hookPct>=0?'+':'') + hookPct + '%');
      }
      if(tackleVal!==null){
        var tacklePct = Math.round(tackleVal*100);
        lines.push('Tackle ' + (tacklePct>=0?'+':'') + tacklePct + '%');
      }
      if(luckVal!==null){
        var luckPct = Math.round(luckVal*100);
        lines.push('Luck ' + (luckPct>=0?'+':'') + luckPct + '%');
      }
      lines.push('Click: Unequip');
      var tip = lines.join('\n');

      el.addEventListener('mouseenter', function(e){ showTip(tip, e.clientX, e.clientY); });
      el.addEventListener('mousemove', function(e){ showTip(tip, e.clientX, e.clientY); });
      el.addEventListener('mouseleave', hideTip);
      el.addEventListener('click', function(){
        var idx = firstEmptySlot();
        if(idx < 0){ log('No space to unequip.'); return; }
        state.inventory[idx] = it;
        state.equipment[name] = null;
        log('Unequipped '+(it.name||nice[name])+' to inventory');
        renderEquipment();
        renderInventoryPreview();
      });

      slot.appendChild(el);
    }else{
      var placeholder = document.createElement('div');
      placeholder.className = 'placeholder';
      placeholder.textContent = nice[name] || name;
      slot.appendChild(placeholder);
    }

    grid.appendChild(slot);
  });
}
function usePotion(idx, it){
  if(!it || it.type!=="potion") return;
  var nm = String(it.name||"").toLowerCase();
  if(nm.indexOf("casting potion")>=0){
    state.castSpeedMult = 0.5;
    log("Used Casting Potion: cast time 50% faster.");
  }else{
    log("Used "+(it.name||"Potion")+" (no notable effect).");
  }
  state.inventory[idx] = null;
  renderAll();
}

function usePondTonic(idx, it){
  if(!it || it.type!=='tonic') return;
  changePondHealth(+it.heal);
  state.inventory[idx] = null;
  log('Used Pond Tonic (+'+it.heal+'% pond health).');
  renderAll();
}
function recoverLastSold(){
  if(!state.lastSold){ log('Nothing to recover.'); return; }
  if(state.money < state.lastSold.price){ log('Not enough money to recover.'); return; }
  var idx=firstEmptySlot(); if(idx<0){ log('No space to recover.'); return; }
  state.money -= state.lastSold.price; state.inventory[idx]=JSON.parse(JSON.stringify(state.lastSold.item));
  state.lastSold=null; log('Recovered last sale.');
  renderAll();
}
function renderTrash(){
  if(els.trashSlotModal){
    els.trashSlotModal.innerHTML='';
    els.trashSlotModal.appendChild( makeTrashSlot(state.lastSold) );
  }
}

function ensureAchievementsState(){
  if(!state.achievements || typeof state.achievements !== 'object'){
    state.achievements = { totalFishCaught: 0, unlocked: {} };
  }
  if(typeof state.achievements.totalFishCaught !== 'number' || !isFinite(state.achievements.totalFishCaught)){
    state.achievements.totalFishCaught = Math.max(0, Number(state.achievements.totalFishCaught) || 0);
  }
  if(!state.achievements.unlocked || typeof state.achievements.unlocked !== 'object'){
    state.achievements.unlocked = {};
  }
  if(typeof state.achievementsPage !== 'number' || !isFinite(state.achievementsPage)){
    state.achievementsPage = 0;
  }
}

function changeAchievementsPage(delta){
  ensureAchievementsState();
  var totalPages = Math.max(1, Math.ceil(ACHIEVEMENT_DEFS.length / ACHIEVEMENTS_PER_PAGE));
  var next = clamp((state.achievementsPage|0) + delta, 0, totalPages - 1);
  if(next !== state.achievementsPage){
    state.achievementsPage = next;
  }
  renderAchievements();
}

function recordFishCatch(){
  ensureAchievementsState();
  state.achievements.totalFishCaught = (state.achievements.totalFishCaught || 0) + 1;
  var newlyUnlocked = [];
  for(var i=0;i<ACHIEVEMENT_DEFS.length;i++){
    var def = ACHIEVEMENT_DEFS[i];
    if(state.achievements.totalFishCaught >= def.requirement && !state.achievements.unlocked[def.id]){
      state.achievements.unlocked[def.id] = true;
      newlyUnlocked.push(def);
    }
  }
  if(newlyUnlocked.length){
    newlyUnlocked.forEach(function(def){ log('Achievement unlocked: '+def.name, { bold:true }); });
  }
  if(typeof isOverlayOpen === 'function' && isOverlayOpen(els.achievementsModal)){
    renderAchievements();
  }
}

function renderAchievements(){
  ensureAchievementsState();
  if(!els.achievementsGrid) return;
  var grid = els.achievementsGrid;
  grid.innerHTML = '';
  var total = state.achievements.totalFishCaught || 0;
  var totalPages = Math.max(1, Math.ceil(ACHIEVEMENT_DEFS.length / ACHIEVEMENTS_PER_PAGE));
  if(state.achievementsPage >= totalPages){
    state.achievementsPage = totalPages - 1;
  }
  var startIdx = state.achievementsPage * ACHIEVEMENTS_PER_PAGE;
  var endIdx = Math.min(startIdx + ACHIEVEMENTS_PER_PAGE, ACHIEVEMENT_DEFS.length);
  for(var i=startIdx;i<endIdx;i++){
    var def = ACHIEVEMENT_DEFS[i];
    var unlocked = !!(state.achievements.unlocked && state.achievements.unlocked[def.id]);
    var slot=document.createElement('div');
    slot.className='slot achievement-slot '+(unlocked?'achievement-earned':'achievement-locked');
    var item=document.createElement('div'); item.className='item'; item.textContent=def.label;
    slot.appendChild(item);
    var safeRequirement = isFinite(def.requirement) ? def.requirement : '???';
    var progress = isFinite(def.requirement) ? Math.min(total, def.requirement) : total;
    var tip = def.name+'\nRequirement: '+def.description+'\nProgress: '+progress+' / '+safeRequirement;
    tip += unlocked ? '\nStatus: Completed' : '\nStatus: In progress';
    slot.addEventListener('mouseenter', function(t){ return function(e){ showTip(t, e.clientX, e.clientY); }; }(tip));
    slot.addEventListener('mousemove', function(t){ return function(e){ showTip(t, e.clientX, e.clientY); }; }(tip));
    slot.addEventListener('mouseleave', hideTip);
    grid.appendChild(slot);
  }
  if(els.achievementsPrev){ els.achievementsPrev.disabled = state.achievementsPage <= 0; }
  if(els.achievementsNext){ els.achievementsNext.disabled = state.achievementsPage >= (totalPages - 1); }
  if(els.achievementsPageLabel){ els.achievementsPageLabel.textContent = 'Page '+(state.achievementsPage + 1)+' of '+totalPages; }
  if(els.achievementsSummary){
    var unlockedCount = 0;
    for(var j=0;j<ACHIEVEMENT_DEFS.length;j++){
      if(state.achievements.unlocked && state.achievements.unlocked[ACHIEVEMENT_DEFS[j].id]) unlockedCount += 1;
    }
    els.achievementsSummary.textContent = unlockedCount+' / '+ACHIEVEMENT_DEFS.length+' achievements unlocked · '+total+' fish caught';
  }
}

function openAchievementsModal(){
  if(!els.achievementsModal) return;
  closeAllOverlays();
  ensureAchievementsState();
  renderAchievements();
  els.achievementsModal.setAttribute('aria-hidden','false');
}

function closeAchievementsModal(){
  if(!els.achievementsModal) return;
  els.achievementsModal.setAttribute('aria-hidden','true');
  hideTip();
}

function purchasedCount(def){
  if(def.id==='line') return state.lineLevel;
  if(def.id==='bait') return state.baitLevel;
  if(def.id==='extraRod') return state.hasRod2 ? 1 : 0;
  return state[def.id]|0;
}
function incPurchased(def){
  if(def.id==='rod'){ state.rodLevel++; return; }
  if(def.id==='line'){ state.lineLevel++; return; }
  if(def.id==='bait'){ state.baitLevel++; return; }
  state[def.id] = (state[def.id]|0)+1;
}
var SHOP_EXP_DEFS = [
  { id:'rod',  name:'Rod Upgrade',   desc:'Faster casting speed (auto)',     page:0, max:MAX_ROD_LEVEL,  costBase:1, factor:1.6,
    cost:function(){ var n=purchasedCount(this); return Math.ceil(this.costBase*Math.pow(this.factor, n)); },
    buy:function(){ incPurchased(this); }
  },
  { id:'line', name:'Line Length',   desc:'+10% fish length per level (max 5)', page:0, max:MAX_LINE_LEVEL, costBase:1, factor:1.6,
    cost:function(){ var n=purchasedCount(this); return Math.ceil(this.costBase*Math.pow(this.factor, n)); },
    buy:function(){ incPurchased(this); }
  },
  { id:'bait', name:'Better Bait',   desc:'Shorter wait (auto)', page:0, max:MAX_BAIT_LEVEL, costBase:1, factor:1.6,
    cost:function(){ var n=purchasedCount(this); return Math.ceil(this.costBase*Math.pow(this.factor, n)); },
    buy:function(){ incPurchased(this); }
  }
];
var SHOP_MONEY_DEFS = [
  { id:'autoCast', name:'Auto Cast', desc:'Unlock toggle in Settings', page:0, max:1, money:25,
    buy:function(){ state.autoCast=true; updateSettingsUI(); }
  },
  { id:'autoReel', name:'Auto Reel', desc:'Unlock toggle in Settings', page:0, max:1, money:25,
    buy:function(){ state.autoReel=true; updateSettingsUI(); }
  },
  { id:'tonic', name:'Pond Tonic', desc:'+5% pond health item', page:0, max:Infinity, money:10,
    buy:function(){ addToInventory({type:'tonic', heal:5, rarity:'uncommon'}); }
  }
];
var SHOP_QUEST_DEFS = [
  { id:'extraRod', name:'Extra Rod', desc:'Adds a second casting bar with its own auto toggles', page:0, max:1, qt:6,
    buy:function(){
      if(state.hasRod2){ return; }
      state.hasRod2 = true;
  if(els.rod2Wrap){ els.rod2Wrap.style.display='block'; setIdleLabel(els.action2); }
      updateSettingsUI();
    }
  }
];

var ACHIEVEMENTS_PER_PAGE = 80;
var ACHIEVEMENTS_TOTAL_PAGES = 3;
var ACHIEVEMENT_DEFS = (function(){
  var defs = [
    { id:'fish_1', requirement:1,  label:'1',    name:'Catch 1 Fish',    description:'Catch 1 fish.' },
    { id:'fish_10', requirement:10, label:'10',  name:'Catch 10 Fish',   description:'Catch 10 fish.' },
    { id:'fish_100', requirement:100, label:'100', name:'Catch 100 Fish', description:'Catch 100 fish.' },
    { id:'fish_1000', requirement:1000, label:'1000', name:'Catch 1000 Fish', description:'Catch 1000 fish.' }
  ];
  for(var idx=defs.length+1; idx<=200; idx++){
    defs.push({
      id:'placeholder_'+idx,
      requirement:Infinity,
      label:'?',
      name:'Locked Achievement '+idx,
      description:'Coming soon.'
    });
  }
  return defs;
})();

function curDefs(){
  if(state.shopTab==='exp') return SHOP_EXP_DEFS;
  if(state.shopTab==='money') return SHOP_MONEY_DEFS;
  return SHOP_QUEST_DEFS;
}
function getDarbyDef(){
  return {
    id:'darbyTicket',
    name:'Fishing Darby Ticket',
    desc:'Limited: 1 per 24 hours. Rotates between EXP and Money.',
    page:0,
    max: Infinity,
    // EXP cost (used when on EXP tab)
    cost:function(){ return 10; },
    // Money cost (used when on Money tab)
    money: 10,
    buy:function(){
      // Add ticket to inventory (optional visual)
      try{ addToInventory({ type:'ticket', name:'Fishing Darby Ticket', rarity:'rare', price:0 }); }catch(_){ }
      // Set 24h cooldown and rotate target tab
      state.darbyNextAt = now() + 24*60*60*1000;
      state.darbyTab = (state.darbyTab==='exp') ? 'money' : 'exp';
    }
  };
}
function setShopTab(tab){
  try{
    state.shopTab = tab; state.shopPage = 0;
    if(els.tabExp){ var on = (tab==='exp'); els.tabExp.classList.toggle('is-active', on); els.tabExp.setAttribute('aria-selected', on?'true':'false'); }
    if(els.tabMoney){ var on2 = (tab==='money'); els.tabMoney.classList.toggle('is-active', on2); els.tabMoney.setAttribute('aria-selected', on2?'true':'false'); }
    if(els.tabQuest){ var on3 = (tab==='quest'); els.tabQuest.classList.toggle('is-active', on3); els.tabQuest.setAttribute('aria-selected', on3?'true':'false'); }
    renderShop();
  }catch(e){}
}
function tileCost(def){
  if(state.shopTab==='exp') return { kind:'exp', amount:def.cost() };
  if(state.shopTab==='money') return { kind:'money', amount:def.money };
  return { kind:'qt', amount:def.qt };
}
function canAfford(def){
  var c = tileCost(def);
  if(c.kind==='exp') return state.exp >= c.amount;
  if(c.kind==='money') return state.money >= c.amount;
  return state.qt >= c.amount;
}
function pay(def){
  var c = tileCost(def);
  if(c.kind==='exp'){ state.exp -= c.amount; if(state.exp<0) state.exp=0; updateExpUI(); }
  else if(c.kind==='money'){ state.money -= c.amount; if(state.money<0) state.money=0; updateMoneyUI(); }
  else { state.qt -= c.amount; if(state.qt<0) state.qt=0; updateQtUI(); }
}
function isMaxed(def){ var n=purchasedCount(def); return n >= def.max; }
function renderShop(){
  var tiles=els.shopTiles; if(!tiles) return;
  tiles.innerHTML='';
  var defs=curDefs().slice();
  try{
    if(state.shopTab === (state.darbyTab||'exp')){
      // Prepend dynamic Darby ticket to current tab list
      defs.unshift(getDarbyDef());
    }
  }catch(_){ }
  if(state.shopHidePurchased){ defs = defs.filter(function(d){ return !isMaxed(d); }); }
  var per = state.shopItemsPerPage, page=state.shopPage;
  var start = page*per, end = start+per;
  var subset = defs.slice(start, end);

  subset.forEach(function(def){
    var cell=document.createElement('div'); cell.className='shop-cell';
    var tile=document.createElement('button'); tile.className='shop-tile'; tile.type='button';
    tile.setAttribute('aria-label', def.name+' - '+def.desc);

    var face=document.createElement('div'); face.className='tile-face';
    var nm=document.createElement('div'); nm.className='tile-name'; nm.textContent=def.name;
    var ds=document.createElement('div'); ds.className='tile-desc'; ds.textContent=def.desc;
    face.appendChild(nm); face.appendChild(ds);

    var cost=tileCost(def);
    var costEl=document.createElement('div'); costEl.className='tile-cost';
    costEl.textContent = (cost.kind==='exp') ? (cost.amount+' EXP') : (cost.kind==='money'? fmtMoney(cost.amount) : (cost.amount+' QT'));

    var lv=document.createElement('div'); lv.className='tile-lv';
    if(isFinite(def.max)){ lv.textContent = purchasedCount(def)+' / '+def.max; } else { lv.textContent = 'Repeatable'; }

    if(!canAfford(def) || isMaxed(def)){ tile.classList.add('is-unaffordable'); }
    // Darby availability gating
    if(def.id==='darbyTicket'){
      var nowMs = now();
      if(state.darbyNextAt && nowMs < state.darbyNextAt){
        tile.classList.add('is-unaffordable');
        try{
          var rem = state.darbyNextAt - nowMs;
          costEl.textContent = 'Available in '+formatHMS(rem);
        }catch(_){ }
      }
    }

    tile.addEventListener('click', function(){
      if(isMaxed(def)){ log(def.name+' is maxed.'); return; }
      if(!canAfford(def)){ log('Cannot afford '+def.name+'.'); return; }
      if(def.id==='darbyTicket' && state.darbyNextAt && now() < state.darbyNextAt){
        log('Fishing Darby Ticket available in '+formatHMS(state.darbyNextAt - now()));
        return;
      }
      pay(def);
      def.buy();
      log('Purchased: '+def.name);
      updateStatsUI();
      renderAll();
      renderShop();
    });

    tile.appendChild(face);
    cell.appendChild(tile);
    cell.appendChild(costEl);
    cell.appendChild(lv);
    tiles.appendChild(cell);
  });

  var totalPages = Math.max(1, Math.ceil(defs.length / per));
  if(els.shopPageLabel) els.shopPageLabel.textContent = 'Page '+(Math.min(state.shopPage+1,totalPages))+' / '+totalPages;
  if(state.shopPage >= totalPages){ state.shopPage = totalPages-1; }

  if(els.shopMoneyTop) els.shopMoneyTop.style.display = (state.shopTab==='money') ? '' : 'none';
  if(els.shopExpTop)   els.shopExpTop.style.display   = (state.shopTab==='exp') ? '' : 'none';
  if(els.shopQtTop)    els.shopQtTop.style.display    = (state.shopTab==='quest') ? '' : 'none';
}

/* talents (UI + draw) */
function hasPrereqs(id){
  var req = TALENT_DEF[id].req || [];
  for(var i=0;i<req.length;i++){
    var r = req[i];
    var def = TALENT_DEF[r];
    if(def.kind==='toggle' && !state.talents[r]) return false;
    if(def.kind==='levels' && !(state.talents[r] > 0)) return false;
  }
  return true;
}
function talentOwned(id){
  var def=TALENT_DEF[id];
  if(def.kind==='toggle') return !!state.talents[id];
  if(def.kind==='levels') return (state.talents[id]|0) > 0;
  return false;
}
function talentMaxed(id){
  var def=TALENT_DEF[id];
  if(def.kind==='toggle') return !!state.talents[id];
  if(def.kind==='levels'){
    var cur = (state.talents[id]|0), mx = def.max||1;
    return cur>=mx;
  }
  return false;
}
function canBuyTalent(id){
  var def=TALENT_DEF[id];
  if(state.talents.points < (def.cost||1)) return false;
  if(!hasPrereqs(id)) return false;
  if(talentMaxed(id)) return false;
  return true;
}
function buyTalent(id){
  if(!canBuyTalent(id)){ log('Cannot purchase '+TALENT_DEF[id].name); renderTalentHud(id); return; }
  var def=TALENT_DEF[id];
  state.talents.points -= (def.cost||1);
  if(def.kind==='toggle'){ state.talents[id] = true; }
  else if(def.kind==='levels'){ state.talents[id] = (state.talents[id]|0) + 1; }
  applyTalentEffects();
  drawTalentTree();
  renderTalentHud(id);
  renderAll();
  log('Talent purchased: '+def.name);
}
function applyTalentEffects(){
  if(!state.talents || typeof state.talents !== 'object'){ state.talents = { points:0 }; }
  var base = INIT_CAPACITY;
  var extraLevels = 0;
  if(typeof state.talents.extraSlots === 'number'){ extraLevels = state.talents.extraSlots; }
  else if(state.talents.extraSlots === true){ extraLevels = 1; }
  var extra = (extraLevels|0) * 5;
  state.capacity = base + extra;
  ensureCapacitySlots();

  if(!state.talents.fishFilter){
    state.talents.filterMin = 'common';
  }
  updateTalentUI();
}

/* minimal talent data (restored to prevent runtime errors when opening Talents) */
var TALENT_DEF = {
  autoSell:      { id:'autoSell',      name:'Auto Sell',      desc:'Auto-sell when inventory is full', kind:'toggle', cost:1, req:[] },
  autoSellInc1:  { id:'autoSellInc1',  name:'Auto Sell +5%',  desc:'Increase auto-sell percent',       kind:'levels', max:3, cost:1, req:['autoSell'] },
  autoSellInc2:  { id:'autoSellInc2',  name:'Auto Sell +5%',  desc:'Increase auto-sell percent',       kind:'levels', max:3, cost:1, req:['autoSellInc1'] },
  fishFilter:    { id:'fishFilter',    name:'Fish Filter',    desc:'Auto-sell fish below rarity',      kind:'toggle', cost:1, req:[] },
  extraSlots:    { id:'extraSlots',    name:'Bigger Chest',   desc:'+5 inventory slots per level',    kind:'levels', max:5, cost:1, req:[] },
  keepAutoCast:  { id:'keepAutoCast',  name:'Keep Auto Cast', desc:'Keep Auto Cast between ponds',     kind:'toggle', cost:1, req:[] },
  keepAutoReel:  { id:'keepAutoReel',  name:'Keep Auto Reel', desc:'Keep Auto Reel between ponds',     kind:'toggle', cost:1, req:[] },
  boatingLicense: { id:'boatingLicense', name:'Boating License', desc:'No current effect (placeholder)', kind:'toggle', cost:1, req:['keepAutoReel'] }
};
var TALENT_GRAPH = [
  { id:'autoSell',     x: 40,  y: 40 },
  { id:'autoSellInc1', x: 220, y: 40 },
  { id:'autoSellInc2', x: 400, y: 40 },
  { id:'fishFilter',   x: 580, y: 40 },
  { id:'extraSlots',   x: 40,  y: 160 },
  { id:'keepAutoCast', x: 220, y: 160 },
  { id:'keepAutoReel', x: 400, y: 160 },
  { id:'boatingLicense', x: 580, y: 160 }
];

/* talents canvas rendering/pan/zoom */
var tView = { x:0, y:0, scale:1, dragging:false, lastX:0, lastY:0, hover:null, selected:null, ro:null };
function tNodeById(id){ for(var i=0;i<TALENT_GRAPH.length;i++){ if(TALENT_GRAPH[i].id===id) return TALENT_GRAPH[i]; } return null; }
function tCanvasCtx(){
  var cv=els.talentCanvas; if(!cv) return null;
  var dpr = Math.max(1, Math.min(2, window.devicePixelRatio||1));
  var rect = cv.getBoundingClientRect();
  var w = Math.max(100, Math.floor(rect.width || cv.clientWidth || 600));
  var h = Math.max(100, Math.floor(rect.height || cv.clientHeight || 400));
  if(cv.width !== Math.floor(w*dpr) || cv.height !== Math.floor(h*dpr)){ cv.width = Math.floor(w*dpr); cv.height = Math.floor(h*dpr); }
  var ctx = cv.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0); return ctx;
}
function tWorldToScreen(x,y){ return { x: (x + tView.x)*tView.scale, y: (y + tView.y)*tView.scale }; }
function tScreenToWorld(x,y){ var rect = els.talentCanvas.getBoundingClientRect(); var sx = x - rect.left, sy = y - rect.top; return { x: sx / tView.scale - tView.x, y: sy / tView.scale - tView.y }; }
function tNodeRect(node){ return { x: node.x, y: node.y, w: 168, h: 76 }; }
function drawTalentTree(){
  if(!els.talentCanvas) return;
  var ctx = tCanvasCtx(); if(!ctx) return;
  var rect = els.talentCanvas.getBoundingClientRect();
  var W = Math.max(100, Math.floor(rect.width));
  var H = Math.max(100, Math.floor(rect.height));

  ctx.clearRect(0,0,W,H);

  // background grid
  var step = 32 * tView.scale;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0,0,W,H);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for(var gx = (tView.x*tView.scale)%step; gx < W; gx += step){ ctx.moveTo(gx,0); ctx.lineTo(gx,H); }
  for(var gy = (tView.y*tView.scale)%step; gy < H; gy += step){ ctx.moveTo(0,gy); ctx.lineTo(W,gy); }
  ctx.stroke();

  ctx.save();
  ctx.translate(tView.x*tView.scale, tView.y*tView.scale);
  ctx.scale(tView.scale, tView.scale);

  // edges
  TALENT_GRAPH.forEach(function(child){
    var def = TALENT_DEF[child.id]; var req = def.req || [];
    req.forEach(function(pid){
      var parent = tNodeById(pid); if(!parent) return;
      var pr = tNodeRect(parent), cr = tNodeRect(child);
      var px = pr.x + pr.w/2, py = pr.y + pr.h;
      var cx = cr.x + cr.w/2, cy = cr.y;
      var owned = talentOwned(child.id); var available = hasPrereqs(child.id);
      ctx.strokeStyle = owned ? '#2e7d32' : (available ? '#7a5e42' : 'rgba(0,0,0,.25)');
      ctx.lineWidth = owned ? 4 : 3;
      ctx.beginPath();
      var midY = (py + cy)/2; ctx.moveTo(px, py); ctx.lineTo(px, midY); ctx.lineTo(cx, midY); ctx.lineTo(cx, cy); ctx.stroke();
    });
  });

  // nodes
  TALENT_GRAPH.forEach(function(node){
    var r = tNodeRect(node);
    var def = TALENT_DEF[node.id];

    var owned = talentOwned(node.id);
    var maxed = talentMaxed(node.id);
    var available = hasPrereqs(node.id);
    var affordable = canBuyTalent(node.id);

    var fill = owned ? '#d2f6d8' : '#f8ead6';
    if(!available) fill = '#e2e2e2';
    var stroke = maxed ? '#2e7d32' : (affordable ? '#7a5e42' : '#9a8a79');

    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 3;
    ctx.fillRect(r.x, r.y, r.w, r.h); ctx.strokeRect(r.x, r.y, r.w, r.h);

    ctx.fillStyle = '#2b241d'; ctx.font = '700 14px system-ui, -apple-system, Segoe UI, Roboto, Ubuntu'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(def.name, r.x + r.w/2, r.y + r.h - 8);

    ctx.fillStyle = '#6b5b4b'; ctx.font = '12px system-ui, -apple-system, Segoe UI, Roboto, Ubuntu'; ctx.textBaseline = 'top';
    var meta = '';
    if(def.kind==='toggle'){ meta = owned ? 'Owned' : (available ? (affordable ? 'Available' : 'Locked') : 'Locked'); }
    else{ var cur = state.talents[node.id]|0, mx = def.max||1; meta = 'Lv '+cur+' / '+mx; }
    ctx.fillText(meta, r.x + r.w/2, r.y + 8);
  });

  ctx.restore();
}
function renderTalentHud(id){
  if(!els.talentHud) return;
  if(!id){ els.talentHud.hidden = true; return; }
  var def = TALENT_DEF[id];
  els.talentHudName.textContent = def.name;
  els.talentHudDesc.textContent = def.desc;
  var meta = '';
  if(def.kind==='toggle'){ meta = (state.talents[id] ? 'Owned' : 'Not owned') + ' \u00B7 Cost '+(def.cost||1)+' point'; }
  else{ var cur = state.talents[id]|0, mx = def.max||1; meta = 'Level '+cur+' / '+mx+' \u00B7 Cost '+(def.cost||1)+' point'; }
  els.talentHudMeta.textContent = meta;
  els.talentBuy.disabled = !canBuyTalent(id);
  els.talentBuy.onclick = function(){ buyTalent(id); };
  els.talentHud.hidden = false;
}
function wireTalentCanvas(){
  if(!els.talentCanvas || els.talentCanvas._wired) return;
  els.talentCanvas._wired = true;

  function pointerDown(e){ e.preventDefault(); tView.dragging = true; els.talentCanvas.classList.add('grabbing'); tView.lastX = e.clientX; tView.lastY = e.clientY; }
  function pointerMove(e){
    if(!els.talentCanvas) return;
    var world = tScreenToWorld(e.clientX, e.clientY);
    var hoverId = null;
    for(var i=0;i<TALENT_GRAPH.length;i++){
      var r = tNodeRect(TALENT_GRAPH[i]);
      if(world.x>=r.x && world.x<=r.x+r.w && world.y>=r.y && world.y<=r.y+r.h){ hoverId = TALENT_GRAPH[i].id; break; }
    }
    if(hoverId !== tView.hover){
      tView.hover = hoverId; drawTalentTree();
      if(hoverId){ var d = TALENT_DEF[hoverId]; showTip((d.name||'')+' - '+(d.desc||''), e.clientX, e.clientY); } else { hideTip(); }
    }
    if(!tView.dragging) return;
    var dx = e.clientX - tView.lastX; var dy = e.clientY - tView.lastY;
    tView.lastX = e.clientX; tView.lastY = e.clientY;
    tView.x += dx / tView.scale; tView.y += dy / tView.scale;
    drawTalentTree();
  }
  function pointerUp(){ tView.dragging = false; els.talentCanvas.classList.remove('grabbing'); }
  function clicked(e){
    var world = tScreenToWorld(e.clientX, e.clientY);
    var hit = null;
    for(var i=0;i<TALENT_GRAPH.length;i++){
      var r = tNodeRect(TALENT_GRAPH[i]);
      if(world.x>=r.x && world.x<=r.x+r.w && world.y>=r.y && world.y<=r.y+r.h){ hit = TALENT_GRAPH[i].id; break; }
    }
    if(hit){ renderTalentHud(hit); } else { renderTalentHud(null); }
  }
  function wheel(e){
    e.preventDefault();
    var delta = -e.deltaY; var factor = delta>0 ? 1.1 : 0.9; var oldScale = tView.scale; var newScale = clamp(oldScale * factor, 0.6, 1.6);
    var rect = els.talentCanvas.getBoundingClientRect(); var mx = e.clientX - rect.left; var my = e.clientY - rect.top;
    var wx = mx / oldScale - tView.x; var wy = my / oldScale - tView.y;
    tView.scale = newScale; tView.x = mx / newScale - wx; tView.y = my / newScale - wy;
    drawTalentTree();
  }

  els.talentCanvas.addEventListener('mousedown', pointerDown);
  window.addEventListener('mousemove', pointerMove);
  window.addEventListener('mouseup', pointerUp);
  els.talentCanvas.addEventListener('click', clicked);
  els.talentCanvas.addEventListener('wheel', wheel, { passive:false });

  // Fix tooltip text: provide a clean, reliable tooltip independent of any corrupted source string
  els.talentCanvas.addEventListener('mousemove', function(ev){
    try{
      // Run after window mousemove to override any prior tooltip text
      setTimeout(function(){
        var w = tScreenToWorld(ev.clientX, ev.clientY);
        var id = null;
        for(var i=0;i<TALENT_GRAPH.length;i++){
          var r = tNodeRect(TALENT_GRAPH[i]);
          if(w.x>=r.x && w.x<=r.x+r.w && w.y>=r.y && w.y<=r.y+r.h){ id = TALENT_GRAPH[i].id; break; }
        }
        if(id){ var d = TALENT_DEF[id]||{}; var txt = (d.name||'') + '  ' + (d.desc||''); showTip(txt, ev.clientX, ev.clientY); }
        else { hideTip(); }
      }, 0);
    }catch(_){}
  });
  els.talentCanvas.addEventListener('mouseleave', function(){ hideTip(); });

  window.addEventListener('resize', drawTalentTree);

  if('ResizeObserver' in window){
    tView.ro = new ResizeObserver(function(){ drawTalentTree(); });
    tView.ro.observe(els.talentCanvas);
  }
}

/* sell all */
function sellAllFish(){
  var sold=0, cash=0, last=null, skipped=0;
  for(var i=0;i<state.capacity;i++){
    var it=state.inventory[i];
    if(it && it.type==='fish'){
      if(it.locked){ skipped++; continue; }
      var p=sellPrice(it);
      cash+=p; sold+=1; last=it;
      state.inventory[i]=null;
    }
  }
  if(sold>0){
    state.money+=cash;
    if(last) setLastSold(last, sellPrice(last));
    log('Sold '+sold+' fish for '+fmtMoney(cash), {bold:true});
    renderAll();
  }else{
    log('No fish to sell.');
  }
  if(skipped>0){
    log('Skipped '+skipped+' locked fish.');
  }
}

/* alchemy */
function alchemyEligible(it){ if(!it) return false; if(it.type==='reagent') return true; if(it.type==='fish') return true; return false; }
function junkEligible(it){ return !!(it && it.type==='junk'); }
function ensureJunkRecyclerState(){
  if(state && !Array.isArray(state.junkRecyclerJobs)){
    var legacyJob = (state && state.junkRecyclerJob && typeof state.junkRecyclerJob === 'object') ? state.junkRecyclerJob : null;
    state.junkRecyclerJobs = [legacyJob, null];
  }
  if(state && Object.prototype.hasOwnProperty.call(state, 'junkRecyclerJob')){
    state.junkRecyclerJob = null;
  }
  if(!Array.isArray(state.junkRecyclerQueue)) state.junkRecyclerQueue = [];
  if(!Array.isArray(state.junkRecyclerPending)) state.junkRecyclerPending = [];
  if(!Array.isArray(state.junkRecyclerRewards)) state.junkRecyclerRewards = [];
  if(!Array.isArray(state.junkRecyclerJobs)) state.junkRecyclerJobs = [null, null];
  if(state.junkRecyclerJobs.length < 2){ while(state.junkRecyclerJobs.length < 2){ state.junkRecyclerJobs.push(null); } }
  if(state.junkRecyclerJobs.length > 2){ state.junkRecyclerJobs.length = 2; }
}
function hasActiveRecyclerJobs(){
  ensureJunkRecyclerState();
  for(var i=0;i<state.junkRecyclerJobs.length;i++){ if(state.junkRecyclerJobs[i]) return true; }
  return false;
}
function activeRecyclerJobs(){
  ensureJunkRecyclerState();
  var list=[];
  for(var i=0;i<state.junkRecyclerJobs.length;i++){ if(state.junkRecyclerJobs[i]) list.push(state.junkRecyclerJobs[i]); }
  return list;
}
function autoStartRecyclerJob(){
  try{
    ensureJunkRecyclerState();
    var jobs = state.junkRecyclerJobs;
    for(var lane=0; lane<jobs.length; lane++){
      if(jobs[lane]) continue;
      if(state._selectingRecycler) return;
      if(!state.junkRecyclerSel){
        if(state.junkRecyclerQueue.length>0){
          state.junkRecyclerSel = state.junkRecyclerQueue.shift();
        }else{
          continue;
        }
      }
      recycleJunkLane(lane);
      return;
    }
    if(state._selectingRecycler) return;
    if(!state.junkRecyclerSel) return;
    recycleJunkLane(0);
  }catch(_){ }
}
function loadNextRecyclerItem(){
  ensureJunkRecyclerState();
  autoStartRecyclerJob();
}
function recyclerPendingCount(){
  ensureJunkRecyclerState();
  return state.junkRecyclerPending.length;
}
function clearRecyclerSelection(){
  ensureJunkRecyclerState();
  state.junkRecyclerPending.length = 0;
  state._selectingRecycler = false;
  updateRecyclerSendButton();
}
function toggleRecyclerPending(idx){
  ensureJunkRecyclerState();
  if(idx==null || idx<0) return;
  var arr = state.junkRecyclerPending;
  var pos = arr.indexOf(idx);
  if(pos>=0){ arr.splice(pos,1); }
  else { arr.push(idx); }
  updateRecyclerSendButton();
}
function renderJunkRecycler(){
  var slot = els.junkRecyclerSlot; if(!slot) return;
  ensureJunkRecyclerState();
  updateRecyclerClaimButton();
  if(!hasActiveRecyclerJobs() && !state.junkRecyclerSel){ loadNextRecyclerItem(); }
  var staged = state.junkRecyclerSel || null;
  var selecting = !!state._selectingRecycler;
  slot.innerHTML = '';
  slot.classList.remove('is-filled','is-busy');

  var activeJobs = activeRecyclerJobs();
  function handleRecyclerSlotClick(ev){
    try{
      if(state._selectingRecycler){
        log('Finish selecting junk or press Send to Junk Recycler to queue them.');
        return;
      }
      if(ev && ev.shiftKey && state.junkRecyclerSel){
        var item = state.junkRecyclerSel;
        var returned = addToInventory(item);
        if(returned){
          var name = item.name || 'junk';
          state.junkRecyclerSel = null;
          loadNextRecyclerItem();
          renderInventoryPreview();
          if(inventoryModalOpen()) renderInventoryFull();
          renderJunkRecycler();
          log('Returned '+name+' to inventory.');
        }else{
          log('Inventory full — cannot return this junk.');
        }
        return;
      }
      beginJunkRecyclerSelect();
    }catch(_){ }
  }
  if(activeJobs.length){
    slot.classList.add('is-busy');
    var plus=document.createElement('span'); plus.className='junk-placeholder'; plus.textContent='+';
    slot.appendChild(plus);
    slot.title = selecting ? 'Select junk from your inventory' : 'Click to queue more junk while recyclers run';
    slot.onclick = handleRecyclerSlotClick;
    autoStartRecyclerJob();
    updateJunkRecyclerProgress();
    return;
  }

  if(staged){
    slot.classList.add('is-filled');
    var item = document.createElement('div'); item.className='item';
    if(staged.rarity) item.classList.add(rarityClass(staged.rarity));
    item.textContent = shortFishLabel(staged.name || 'J');
    slot.appendChild(item);
    slot.title = selecting ? 'Select junk from your inventory' : 'Click to add more junk to the queue. Shift-click to return this item to your inventory.';
  }else{
    var span=document.createElement('span'); span.className='junk-placeholder'; span.textContent='+';
    slot.appendChild(span);
    slot.title = selecting ? 'Select junk from your inventory' : 'Click to queue junk for recycling';
  }

  slot.onclick = handleRecyclerSlotClick;
  autoStartRecyclerJob();
  updateJunkRecyclerProgress();
}
function beginJunkRecyclerSelect(){
  ensureJunkRecyclerState();
  state._selectingRecycler = true;
  state.junkRecyclerPending.length = 0;
  state.alchemyAssignSlot = -1;
  renderJunkRecycler();
  openInventory();
  updateRecyclerSendButton();
  log('Select one or more junk items, then press Send to Junk Recycler to queue them.');
}
function recycleJunk(){
  ensureJunkRecyclerState();
  if(!state.junkRecyclerSel){ loadNextRecyclerItem(); }
  var staged = state.junkRecyclerSel;
  if(!staged){ log('Junk Recycler: add junk first.'); return; }
  for(var lane=0; lane<state.junkRecyclerJobs.length; lane++){
    if(!state.junkRecyclerJobs[lane]){
      recycleJunkLane(lane);
      return;
    }
  }
  log('Both Junk Recyclers are busy.');
}
function recycleJunkLane(lane){
  try{
    ensureJunkRecyclerState();
    var idx = (lane==null) ? 0 : (lane|0);
    if(idx<0 || idx>=state.junkRecyclerJobs.length){ idx = 0; }
    if(state.junkRecyclerJobs[idx]){
      log('Junk Recycler lane '+(idx+1)+' is busy.');
      return;
    }
    if(!state.junkRecyclerSel){
      if(state.junkRecyclerQueue.length){
        state.junkRecyclerSel = state.junkRecyclerQueue.shift();
      }else{
        if(state.junkRecyclerPending && state.junkRecyclerPending.length){ sendSelectedJunkToRecycler(); }
        if(!state.junkRecyclerQueue.length) return;
        state.junkRecyclerSel = state.junkRecyclerQueue.shift();
      }
    }
    var staged = state.junkRecyclerSel;
    if(!staged){ log('Junk Recycler: add junk first.'); return; }
    var duration = JUNK_RECYCLER_DURATION_MS;
    var start = now();
    state.junkRecyclerJobs[idx] = {
      lane: idx,
      startAt: start,
      endAt: start + duration,
      duration: duration,
      sourceName: staged.name || staged.species || 'Junk',
      sourceRarity: staged.rarity || 'common'
    };
    state.junkRecyclerSel = null;
    log('Started recycling '+(staged.name||'junk')+' in lane '+(idx+1)+'. (~'+Math.round(duration/60000)+' minutes)');
    ensureAlchemyRaf();
    loadNextRecyclerItem();
    renderJunkRecycler();
  }catch(_){ }
}
function renderAlchemy(){
  if(!els.alcSlots) return;
  if(!state.alchemySel) state.alchemySel = [];
  var activeCount = (state.alchemyJobs&&state.alchemyJobs.length)||0;
  var active = activeCount>0;
  if(els.alcSlots){
    els.alcSlots.innerHTML='';
    var nSlots = state.alchemyQueueSlots || 3;
    for(var i=0;i<nSlots;i++){
      (function(si){
        var slot=document.createElement('div'); slot.className='alc-slot';
        var invIdx = state.alchemySel[si];
        if(invIdx==null || invIdx===undefined){
          slot.textContent='+'; slot.title='Click to add';
          slot.addEventListener('click', function(){ try{ state.alchemyAssignSlot = si; if(els.inventoryModal){ els.inventoryModal.setAttribute('aria-hidden','false'); renderInventoryFull(); } log('Click an item in inventory to add to Cauldron Slot '+(si+1)+'.'); }catch(_){} });
        }else{
          var it = state.inventory[invIdx];
          var item=document.createElement('div'); item.className='item';
          if(it && it.rarity){ try{ item.classList.add(rarityClass(it.rarity)); }catch(_){ } }
          if(it){
            if(!applyItemIcon(item, it)){
              var label = 'F';
              if(it.type==='fish'){
                label = (it.species||'F').split(/\s+/).slice(0,2).map(function(w){ return w[0]; }).join('').toUpperCase() || 'F';
              }else if(it.type==='boots'){ label='BT'; }
              else if(it.type==='hook'){ label='HK'; }
              else if(it.type==='tonic'){ label='PT'; }
              else if(it.type==='junk'){ label='J'; }
              else if(it.type==='reagent'){ label=shortFishLabel(it.name||'RG'); }
              else if(it.type==='potion'){ label='PO'; }
              else if(it.type==='ticket'){ label='TK'; }
              item.textContent = label;
            }
          }else{
            item.textContent = '?';
          }
          slot.title='Click to remove';
          slot.appendChild(item);
          slot.addEventListener('click', function(){ state.alchemySel[si]=null; renderAlchemy(); });
        }
        els.alcSlots.appendChild(slot);
      })(i);
    }
  }
  // Update progress UI if present
  try{
    var cont = document.getElementById('alcProgress');
    if(cont){
      // Build progress bars equal to alchemyBars
      var need = state.alchemyBars||1;
      // Rebuild always for simplicity
      var html='';
      for(var bi=0; bi<need; bi++){
        html += '<div class="alc-progstatus" id="alcProgStatus-'+bi+'">Idle.</div>'+
                '<div class="alc-progbar">'+
                '  <div class="alc-progfill" id="alcProgFill-'+bi+'" style="width:0%"></div>'+
                '  <div class="alc-progtext" id="alcProgText-'+bi+'"></div>'+
                '</div>';
      }
      cont.innerHTML = html;
    }
  }catch(_){ }
  renderJunkRecycler();
  updateAlchemyProgress();
  ensureAlchemyRaf();
}
function brewAlchemy(){
  if((state.alchemyJobs&&state.alchemyJobs.length||0) >= (state.alchemyBars||1)){ log('All cauldrons are busy.'); return; }
  // Gather up to 3 selected ingredients in slot order
  var pickedIdx = [];
  for(var i=0; i<(state.alchemyQueueSlots||3) && pickedIdx.length<3; i++){
    var p = state.alchemySel[i];
    if(p!=null && p!==undefined && state.inventory[p]) pickedIdx.push(p);
  }
  if(pickedIdx.length===0){ log('Alchemy: add up to 3 items.'); return; }
  var totalVal = 0;
  var bestRarityIdx = 0;
  for(var ii=0; ii<pickedIdx.length; ii++){ var ing = state.inventory[pickedIdx[ii]]; if(ing){ try{ totalVal += sellPrice(ing); }catch(_){} } }
  for(var ri=0; ri<pickedIdx.length; ri++){
    var ing2 = state.inventory[pickedIdx[ri]];
    if(ing2 && ing2.rarity){ bestRarityIdx = Math.max(bestRarityIdx, rarityIndex(ing2.rarity)); }
  }
  var outPrice = +(totalVal * 1.10).toFixed(2);
  var potionRarity = RARITY_ORDER[Math.max(0, Math.min(RARITY_ORDER.length-1, bestRarityIdx))] || 'common';
  var potionName = cap(potionRarity)+' Infusion';

  // Consume ingredients now
  var idxs = pickedIdx.slice().sort(function(a,b){ return b-a; });
  for(var k=0;k<idxs.length;k++){ var ii2=idxs[k]; if(state.inventory[ii2]) state.inventory[ii2]=null; }
  // Clear only the used slots; leave other queued selections intact
  for(var j=0; j<(state.alchemyQueueSlots||3) && idxs.length>0; j++){
    var sl = state.alchemySel[j];
    if(sl===idxs[idxs.length-1]){ state.alchemySel[j]=null; idxs.pop(); j=-1; }
  }

  // Start a timed brew (15 minutes)
  var dur = 15*60*1000; // 900,000 ms
  var t0 = now();
  if(!state.alchemyJobs) state.alchemyJobs = [];
  state.alchemyJobs.push({ name:potionName, rarity:potionRarity, price:outPrice, startAt:t0, endAt:(t0 + dur), duration:dur });
  log('Alchemy started: brewing '+potionName+' (15 minutes). ('+state.alchemyJobs.length+'/'+(state.alchemyBars||1)+')');
  renderAlchemy();
  ensureAlchemyRaf();
}

/* settings + modals */
function openInventory(){ if(!els.inventoryModal) return; state.invPage=0; els.inventoryModal.setAttribute('aria-hidden','false'); renderInventoryFull(); renderTrash(); hideTip();
  // If this inventory open was requested as part of a Fish Farm slot assignment,
  // close the Fish Farm modal temporarily and remember to reopen it when inventory closes.
  try{
  if(state._farmAssignSlot>=0){ state._farmInventoryOpenedFromFarm = true; }
  }catch(_){ }

  if(!document._invKeyHandler){
    document._invKeyHandler = function(e){
      if(els.inventoryModal.getAttribute('aria-hidden')==='false'){
        if(e.key==='ArrowLeft'){ e.preventDefault(); changeInvPage(-1); }
        else if(e.key==='ArrowRight'){ e.preventDefault(); changeInvPage(1); }
      }
    };
    document.addEventListener('keydown', document._invKeyHandler);
  }
}
function closeInventoryModal(){
  if(!els.inventoryModal) return;
  els.inventoryModal.setAttribute('aria-hidden','true');
  hideTip();
  if(state._selectingRecycler){ clearRecyclerSelection(); renderJunkRecycler(); }
  // If we were assigning to a trophy slot, return to trophy room
  if(state.trophyAssignSlot>=0){
    state.trophyAssignSlot = -1;
    renderTrophyRoom();
  }
  // Handle Fish Farm assign flow: if inventory was opened from farm, reopen farm now.
  var reopenFarm = !!state._farmInventoryOpenedFromFarm;
  // Clear any farm assignment in case user closed modal without adding
  if(state._farmAssignSlot>=0){ state._farmAssignSlot = -1; log('Cancelled Fish Farm assignment.'); }
  if(reopenFarm){ state._farmInventoryOpenedFromFarm = false; openFishFarm(); }
}
function openSettings(){ if(!els.settingsModal) return; els.settingsModal.setAttribute('aria-hidden','false'); updateSettingsUI(); hideTip(); }
function closeSettingsModal(){ if(!els.settingsModal) return; els.settingsModal.setAttribute('aria-hidden','true'); hideTip(); }
function updateSettingsUI(){
  if(!els.toggleAutoCast || !els.toggleAutoReel) return;
  els.toggleAutoCast.checked = !!state.autoCastOn;
  els.toggleAutoReel.checked = !!state.autoReelOn;
  els.toggleAutoCast.disabled = !state.autoCast;
  els.toggleAutoReel.disabled = !state.autoReel;

  if(els.toggleAutoCast2){ els.toggleAutoCast2.checked = !!state.autoCastOn2; els.toggleAutoCast2.disabled = !state.autoCast || !state.hasRod2; }
  if(els.toggleAutoReel2){ els.toggleAutoReel2.checked = !!state.autoReelOn2; els.toggleAutoReel2.disabled = !state.autoReel || !state.hasRod2; }

  if(els.rod2Wrap){ els.rod2Wrap.style.display = state.hasRod2 ? 'block' : 'none'; }

  // sync rod menus
  if(els.rod1AutoCast) els.rod1AutoCast.checked = !!state.autoCastOn;
  if(els.rod1AutoReel) els.rod1AutoReel.checked = !!state.autoReelOn;
  if(els.rod2AutoCast) els.rod2AutoCast.checked = !!state.autoCastOn2;
  if(els.rod2AutoReel) els.rod2AutoReel.checked = !!state.autoReelOn2;
}
function openShopModal(resetPage){ if(resetPage) state.shopPage=0; if(!els.shopModal) return; els.shopModal.setAttribute('aria-hidden','false'); renderShop(); }
function closeShopModal(){ if(!els.shopModal) return; els.shopModal.setAttribute('aria-hidden','true'); }

/* world + day timer */
var WEATHER_WEIGHTS = {
  Spring: { Sunny: 5, Rain: 3, Thunder: 1 },
  Summer: { Sunny: 6, Rain: 2, Thunder: 1 },
  Autumn: { Sunny: 4, Rain: 3, Thunder: 1 },
  Winter: { Sunny: 2, Snow: 5, Thunder: 1 }
};
var WEATHER = ['Sunny','Rain','Thunder','Snow'];
var TIMES = ['Dawn','Day','Dusk','Night'];
var world = {
  seasonIdx: 0, dayOfSeason: 1,
  dayLengthMs: 60*60*1000, dayStartMs: 0,
  timePhase: 'Day', weather: 'Sunny',
  _tickTimer: 0, _flashTimeout: 0
};
function updateWorldUI(){
  if(!els.worldStats) return;
  var elapsed = now() - world.dayStartMs;
  var remain = Math.max(0, world.dayLengthMs - elapsed);
  var secs = Math.round(remain/1000);
  var m = Math.floor(secs/60), s = secs%60;

  var lines = [
    '<div><strong>Time:</strong> '+world.timePhase+' ('+m+'m '+s+'s left)</div>',
    '<div><strong>Weather:</strong> '+world.weather+'</div>',
    '<div><strong>Season:</strong> '+SEASONS[world.seasonIdx]+' (Day '+world.dayOfSeason+' / 28)</div>',
    '<div><strong>Date:</strong> '+ordinal(world.dayOfSeason)+' '+SEASONS[world.seasonIdx]+'</div>'
  ];
  els.worldStats.innerHTML = lines.join('');

  updatePondAtmos();
}
function completeAlchemyAt(idx){
  try{
    if(!state.alchemyJobs) state.alchemyJobs=[];
    var j = state.alchemyJobs[idx]; if(!j) return;
    var potion = { type:'potion', name:j.name, rarity:j.rarity, price:j.price };
    var placed = addToInventory(potion);
    if(!placed){ var slot = firstEmptySlot(); if(slot>=0){ state.inventory[slot] = potion; placed = true; } }
    state.alchemyJobs.splice(idx,1);
    log('Brewed '+potion.name+(placed?' and added to inventory.':'. Inventory full.'));
    renderAll();
  }catch(_){ }
}
function updateAlchemyProgress(){
  try{
    var cap = state.alchemyBars||1;
    for(var i=0;i<cap;i++){
      var s = document.getElementById('alcProgStatus-'+i);
      var f = document.getElementById('alcProgFill-'+i);
      var t = document.getElementById('alcProgTime-'+i); // optional hidden per-bar (not present)
      var overlay = document.getElementById('alcProgText-'+i);
      if(!s || !f || !overlay){ continue; }
      var j = (state.alchemyJobs&&state.alchemyJobs[i]) || null;
      if(j){
        var nowMs = now();
        var total = j.duration||0; var rem = Math.max(0, (j.endAt||0) - nowMs);
        if(rem<=0){ f.style.width='100%'; s.textContent = 'Complete: '+j.name; if(t) t.textContent='Ready'; if(overlay) overlay.textContent='Ready'; completeAlchemyAt(i); i=-1; continue; }
        var frac = total>0 ? Math.max(0, Math.min(1, (total - rem)/total)) : 0;
        var pct = frac * 100;
        f.style.width = pct.toFixed(3) + '%';
        s.textContent = 'Brewing: '+j.name;
        if(t) t.textContent = formatHMS(rem);
        overlay.textContent = formatHMS(rem);
      }else{
        f.style.width = '0%';
        s.textContent = 'Idle.';
        if(t) t.textContent = '';
        overlay.textContent = '';
      }
    }
  }catch(_){ }
}
function completeJunkRecycler(lane){
  try{
    ensureJunkRecyclerState();
    var idx = (lane==null) ? -1 : lane|0;
    if(idx<0 || idx>=state.junkRecyclerJobs.length) return;
    var job = state.junkRecyclerJobs[idx];
    if(!job) return;
    state.junkRecyclerJobs[idx] = null;
    state.junkRecyclerSel = null;
    var reagent = pendingReagent();
    if(reagent){
      state.junkRecyclerRewards.push(reagent);
      log('Junk Recycler produced '+reagent.name+' ('+cap(reagent.rarity||'common')+'). Claim it when ready.');
    }else{
      log('Junk Recycler finished but yielded nothing.');
    }
    loadNextRecyclerItem();
    updateRecyclerClaimButton();
    renderJunkRecycler();
    ensureAlchemyRaf();
  }catch(_){
    try{
      if(idx>=0 && idx<state.junkRecyclerJobs.length) state.junkRecyclerJobs[idx] = null;
    }catch(__){}
  }
}
function claimRecyclerRewards(){
  ensureJunkRecyclerState();
  var rewards = state.junkRecyclerRewards;
  if(!rewards.length){
    log('No reagents ready to claim.');
    updateRecyclerClaimButton();
    return;
  }
  var claimed = 0;
  var deferred = [];
  for(var i=0;i<rewards.length;i++){
    var reward = rewards[i];
    if(!reward) continue;
    if(addToInventory(reward)){
      claimed++;
    }else{
      deferred.push(reward);
    }
  }
  var deferredCount = deferred.length;
  state.junkRecyclerRewards = deferred;
  if(claimed>0){
    log('Claimed '+claimed+' reagent'+(claimed===1?'':'s')+' from Junk Recycler.');
    renderInventoryPreview();
    if(inventoryModalOpen()) renderInventoryFull();
  }
  if(deferredCount>0){
    if(claimed>0){
      log(deferredCount+' reagent'+(deferredCount===1?' remains':'s remain')+' in the Junk Recycler. Make space to claim them.');
    }else{
      log('Inventory full — '+deferredCount+' reagent'+(deferredCount===1?' remains':'s remain')+' in the Junk Recycler.');
    }
  }else if(claimed===0){
    log('No reagents were claimed.');
  }
  updateRecyclerClaimButton();
  renderJunkRecycler();
}
function updatePondAtmos(){
  var op = 0;
  if(world.timePhase==='Dawn' || world.timePhase==='Dusk') op = 0.25;
  else if(world.timePhase==='Night') op = 0.6;
  else op = 0;
  setPondDark(op);

  var w = world.weather;
  var showRain = (w==='Rain' || w==='Thunder');
  setLayerVisible(els.pondRain, showRain);
  if(w==='Thunder'){ scheduleThunderFlash(); } else { clearThunderFlash(); }
}
function pickWeatherFor(season){
  var table = WEATHER_WEIGHTS[season] || WEATHER_WEIGHTS.Spring;
  var keys = Object.keys(table), total = 0;
  for(var i=0;i<keys.length;i++){ total += table[keys[i]]; }
  var r = Math.random()*total, acc=0;
  for(var k=0;k<keys.length;k++){ acc += table[keys[k]]; if(r <= acc) return keys[k]; }
  return 'Sunny';
}
function worldTick(){
  var t = now();
  var frac = (t - world.dayStartMs) / world.dayLengthMs;
  if(frac >= 1){
    advanceDay(1, false);
    frac = 0;
  }
  var newPhase = timePhaseForFrac(frac);
  if(newPhase !== world.timePhase){
    world.timePhase = newPhase;
    updateWorldUI();
  }else{
    updateWorldUI();
  }

  // reroll timer label
  updateQuestRerollTopline();

  // grant rerolls daily
  if(state.quests.nextGrantAt && now() >= state.quests.nextGrantAt){
    state.quests.rerolls += 1;
    state.quests.nextGrantAt = now() + 24*60*60*1000;
    log('Gained a quest reroll (+1).');
    renderQuests();
  }

  // Auto cast both rods
  if(state.autoCast && state.autoCastOn && state.phase==='idle' && now() > state.noAutoUntil){ startCast(false); }
  if(state.hasRod2 && state.autoCast && state.autoCastOn2 && state.phase2==='idle' && now() > state.noAutoUntil2){ startCast2(false); }
  // Alchemy progress tick
  updateAlchemyProgress();
}
function advanceDay(n, logIt){
  if(n===undefined) n=1;
  for(var i=0;i<n;i++){
    world.dayOfSeason += 1;
    if(world.dayOfSeason > 28){
      world.dayOfSeason = 1;
      world.seasonIdx = (world.seasonIdx + 1) % SEASONS.length;
      if(logIt) log('Season changed to '+SEASONS[world.seasonIdx]);
    }
    world.weather = pickWeatherFor(SEASONS[world.seasonIdx]);
    world.dayStartMs = now();
    world.timePhase = 'Dawn';
    if(logIt) log('New day: Day '+world.dayOfSeason+' ('+SEASONS[world.seasonIdx]+') Weather: '+world.weather);
  }
  updateWorldUI();
}

/* Challenges */
function openChallengesModal(){
  if(!els.challengesModal) return;
  closeAllOverlays();
  els.challengesModal.setAttribute('aria-hidden','false');
  renderChallenges();
}
function closeChallengesModal(){ if(els.challengesModal) els.challengesModal.setAttribute('aria-hidden','true'); }
function renderChallenges(){
  if(!els.challengesList) return;
  var items = [];
  // Challenge 1: Oops All Commons
  var active = (state.activeChallenge===1);
  items.push(
    '<div class="quest-card">'
    + '<div class="quest-title">Challenge 1: Oops All Commons</div>'
    + '<div class="muted">All fish you catch will be Common rarity. Junk and non-fish items are unaffected.</div>'
    + '<div class="row-inline" style="justify-content:space-between;margin-top:6px">'
    +   '<div>'+ (active ? '<strong>Status:</strong> Active' : '<strong>Status:</strong> Inactive') + '</div>'
    +   '<button id="challenge1Btn" class="btn-small"><span class="label">'+(active?'Stop Challenge':'Start Challenge')+'</span></button>'
    + '</div>'
    + '</div>'
  );

  // Challenge 2: I got a whole load o' nothin! (only junk)
  var active2 = (state.activeChallenge===2);
  items.push(
    '<div class="quest-card">'
    + '<div class="quest-title">Challenge 2: I got a whole load o&#39; nothin!</div>'
    + '<div class="muted">You can only catch junk. Fish, boots, and reagents will not be caught.</div>'
    + '<div class="muted">Reward: each completion unlocks a higher junk rarity (up to Legendary).</div>'
    + '<div class="muted" style="margin-top:4px">Completions: '+(state.challenge2Completions|0)+' / '+(state.challenge2MaxCompletions|0)+'</div>'
    + '<div class="row-inline" style="justify-content:space-between;margin-top:6px">'
    +   '<div>'+ (active2 ? '<strong>Status:</strong> Active' : '<strong>Status:</strong> Inactive') + '</div>'
    +   '<button id="challenge2Btn" class="btn-small"><span class="label">'+(active2?'Stop Challenge':'Start Challenge')+'</span></button>'
    + '</div>'
    + '</div>'
  );

  // Placeholder for challenges 3..10
  for(var i=3;i<=10;i++){
    items.push(
      '<div class="quest-card">'
      + '<div class="quest-title">Challenge '+i+'</div>'
      + '<div class="muted">(Coming soon)</div>'
      + '</div>'
    );
  }
  els.challengesList.innerHTML = items.join('');
  var btn = document.getElementById('challenge1Btn');
  if(btn){ btn.addEventListener('click', function(){ if(state.activeChallenge===1) stopChallenge(); else startChallenge(1); }); }
  var btn2 = document.getElementById('challenge2Btn');
  if(btn2){ btn2.addEventListener('click', function(){ if(state.activeChallenge===2) stopChallenge(); else startChallenge(2); }); }
}

function startChallenge(id){
  if(id!==1 && id!==2){ log('This challenge is not available yet.'); return; }
  state.activeChallenge = id;
  if(id===1){
    log("Challenge 1 started: Oops All Commons — fish set to Common.");
  }else if(id===2){
    log("Challenge 2 started: I got a whole load o' nothin! — only junk can be caught.");
  }
  renderChallenges();
  renderAll();
}
function stopChallenge(){
  if(state.activeChallenge){
    state.activeChallenge = 0;
    log('Challenge stopped.');
    renderChallenges();
    renderAll();
  }
}
function initWorld(){
  world.dayStartMs = now();
  world.seasonIdx = 0;
  world.dayOfSeason = 1;
  world.weather = pickWeatherFor(SEASONS[world.seasonIdx]);
  world.timePhase = 'Dawn';
  updateWorldUI();
  if(world._tickTimer) clearInterval(world._tickTimer);
  world._tickTimer = setInterval(worldTick, 1000);
}

/* map rendering */
var MAP_CFG_BASE = { rings:4, margin:16, pxStepDiv:16, borderDiv:8 };
var MAP_CFG = Object.assign({}, MAP_CFG_BASE);
var MAP_DATA = null;
var MAP_DATA_READY = false;
var MAP_DATA_PROMISE = null;
var MAP_DEFAULT_GRASS = 'icons/Pond/pondPlains.png';
var MAP_GRASS_TEXTURES = Object.create(null);
MAP_GRASS_TEXTURES.plains = MAP_DEFAULT_GRASS;
var MAP_GEOM_S = 0; // computed base hex size to fit all rings
var MAP_VISIBLE_BOUNDS = null;
var MAP_STATE = { scale:1, tx:0, ty:0 };

function grassTextureForBiome(name){
  try{
    var key = String(name||'').trim().toLowerCase();
    if(key && MAP_GRASS_TEXTURES && MAP_GRASS_TEXTURES[key]){
      return MAP_GRASS_TEXTURES[key];
    }
  }catch(_){ }
  return MAP_DEFAULT_GRASS;
}

function resetMapData(){
  MAP_CFG = Object.assign({}, MAP_CFG_BASE);
  MAP_DATA = null;
  MAP_DATA_READY = false;
  MAP_DEFAULT_GRASS = 'icons/Pond/pondPlains.png';
  MAP_GRASS_TEXTURES = Object.create(null);
  resetBiomeMeta();
  MAP_GRASS_TEXTURES.plains = MAP_DEFAULT_GRASS;
}

function pickString(value){
  if(typeof value === 'string'){
    var trimmed = value.trim();
    if(trimmed){ return trimmed; }
  }
  return null;
}

function normalizeIndex(value){
  var num = Number(value);
  return isFinite(num) ? num : null;
}

function costForRing(ring, defaults){
  if(defaults && defaults.costByRing && typeof defaults.costByRing === 'object'){
    var raw = defaults.costByRing[String(ring)];
    if(raw != null){
      var parsed = Number(raw);
      if(isFinite(parsed)){ return parsed; }
    }
  }
  return (ring===1) ? 0 : (ring===2 ? 8 : (ring===3 ? 24 : 96));
}

function lockedForRing(ring, defaults){
  if(defaults && defaults.lockedByRing && typeof defaults.lockedByRing === 'object'){
    var raw = defaults.lockedByRing[String(ring)];
    if(typeof raw === 'boolean'){ return raw; }
    if(raw != null){ return !!raw; }
  }
  return ring !== 1;
}

function ingestMapData(payload){
  resetMapData();
  try{
    if(payload && payload.config && typeof payload.config === 'object'){
      MAP_CFG = Object.assign({}, MAP_CFG_BASE, payload.config);
    }
  var defaults = (payload && typeof payload.defaults === 'object') ? payload.defaults : {};
  var defaultGrass = pickString(defaults.pondGrass) || MAP_DEFAULT_GRASS;
  MAP_DEFAULT_GRASS = defaultGrass;
  MAP_GRASS_TEXTURES.plains = defaultGrass;

    var baseTiles = genRingMap(MAP_CFG.rings || 1);
    var overrideMap = Object.create(null);
    if(payload && Array.isArray(payload.tiles)){
      payload.tiles.forEach(function(entry){
        if(!entry || typeof entry !== 'object'){ return; }
        var ring = normalizeIndex(entry.ring);
        var idx = normalizeIndex(entry.idx != null ? entry.idx : entry.index);
        if(ring === null || idx === null){ return; }
        overrideMap[ring + '.' + idx] = entry;
      });
    }

    var tiles = [];
    for(var i=0;i<baseTiles.length;i++){
      var base = baseTiles[i];
      var key = base.ring + '.' + base.idx;
      var override = overrideMap[key] || {};
      var label = pickString(override.label) || pickString(override.name) || pickString(override.biome);
      if(!label){
        label = (base.ring===1 && base.idx===1) ? 'Plains' : (base.ring + '.' + base.idx);
      }
      var biomeName = pickString(override.biome) || label;
      var imageHref = pickString(override.image) || pickString(override.imageHref);
      var pondGrass = pickString(override.pondGrass) || pickString(override.grass) || pickString(override.pondGrassTexture);
      var cost = isFinite(Number(override.cost)) ? Number(override.cost) : costForRing(base.ring, defaults);
      var locked = (typeof override.locked === 'boolean') ? override.locked : lockedForRing(base.ring, defaults);

      var tile = {
        q: base.q,
        r: base.r,
        ring: base.ring,
        idx: base.idx,
        label: label,
        name: label,
        biomeName: biomeName || label,
        cost: cost,
        locked: locked
      };
      if(imageHref){ tile.imageHref = imageHref; }
      var metaPatch = null;
      if(Object.prototype.hasOwnProperty.call(override, 'catchable')){
        var catchableVal = !!override.catchable;
        if(override.catchable === false){ catchableVal = false; }
        tile.catchable = catchableVal;
        metaPatch = metaPatch || {};
        metaPatch.catchable = catchableVal;
      }
      if(override.behavior){
        tile.behavior = override.behavior;
        metaPatch = metaPatch || {};
        metaPatch.behavior = override.behavior;
      }
      var overrideTag = pickString(override.tag);
      if(overrideTag){
        tile.tag = overrideTag;
        metaPatch = metaPatch || {};
        metaPatch.tag = overrideTag;
      }
      var overrideMessage = pickString(override.message);
      if(overrideMessage){
        tile.message = overrideMessage;
        metaPatch = metaPatch || {};
        metaPatch.message = overrideMessage;
      }
      if(override.unlocks){ tile.unlocks = override.unlocks; }

      var grassTexture = pondGrass || defaultGrass;
      tile.pondGrass = grassTexture;

      var gKey = (tile.biomeName || '').trim().toLowerCase();
      if(gKey){
        MAP_GRASS_TEXTURES[gKey] = grassTexture;
      }

      if(metaPatch){
        applyBiomeMetaOverride(tile.biomeName || label, metaPatch);
      }

      tiles.push(tile);
    }

    if(!MAP_GRASS_TEXTURES.plains){
      MAP_GRASS_TEXTURES.plains = defaultGrass;
    }

    MAP_DATA = tiles;
    MAP_DATA_READY = Array.isArray(MAP_DATA) && MAP_DATA.length > 0;
  }catch(err){
    resetMapData();
    throw err;
  }
}

async function ensureMapDataLoaded(){
  if(MAP_DATA_READY){ return; }
  if(MAP_DATA_PROMISE){ return MAP_DATA_PROMISE; }
  MAP_DATA_PROMISE = (async function(){
    try{
      var resp = await fetch('map.json', { cache:'no-cache' });
      if(!resp.ok){ throw new Error('map.json fetch failed with status '+resp.status); }
      var data = await resp.json();
      ingestMapData(data);
    }catch(err){
      console.error('Failed to load map.json', err);
      resetMapData();
      MAP_DATA_PROMISE = null;
      throw err;
    }finally{
      if(MAP_DATA_READY){
        MAP_DATA_PROMISE = null;
      }
    }
    return true;
  })();
  return MAP_DATA_PROMISE;
}

function getMapViewportMetrics(bounds){
  var W=1200, H=800, PAD=72;
  if(!bounds){
    return { W:W, H:H, PAD:PAD, minScale:0.3, width:0, height:0 };
  }
  var width = Math.max(1e-3, bounds.maxX - bounds.minX);
  var height = Math.max(1e-3, bounds.maxY - bounds.minY);
  var minScaleX = (W - PAD*2) / width;
  var minScaleY = (H - PAD*2) / height;
  var minScale = Math.min(minScaleX, minScaleY);
  if(!isFinite(minScale) || minScale <= 0){ minScale = 0.3; }
  return { W:W, H:H, PAD:PAD, minScale:minScale, width:width, height:height };
}

function computeClampedTransform(st, bounds, metrics){
  var result = { scale: st.scale, tx: st.tx, ty: st.ty };
  if(bounds){
    var minScale = metrics ? metrics.minScale : 0.3;
    if(!isFinite(minScale) || minScale <= 0){ minScale = 0.3; }
    if(result.scale < minScale) result.scale = minScale;
    if(result.scale > 8) result.scale = 8;
    var pad = metrics ? metrics.PAD : 72;
    var W = metrics ? metrics.W : 1200;
    var H = metrics ? metrics.H : 800;
    var txMin = pad - result.scale * bounds.minX;
    var txMax = W - pad - result.scale * bounds.maxX;
    if(txMin > txMax){
      result.tx = (txMin + txMax) / 2;
    }else{
      if(result.tx < txMin) result.tx = txMin;
      if(result.tx > txMax) result.tx = txMax;
    }
    var tyMin = pad - result.scale * bounds.minY;
    var tyMax = H - pad - result.scale * bounds.maxY;
    if(tyMin > tyMax){
      result.ty = (tyMin + tyMax) / 2;
    }else{
      if(result.ty < tyMin) result.ty = tyMin;
      if(result.ty > tyMax) result.ty = tyMax;
    }
  }else{
    if(result.scale < 0.3) result.scale = 0.3;
    if(result.scale > 8) result.scale = 8;
  }
  return result;
}

function cancelMapSnap(svg){
  if(svg && svg._mapSnapAnim){
    try{ cancelAnimationFrame(svg._mapSnapAnim); }catch(_){ }
    svg._mapSnapAnim = null;
  }
}

function bounceMapToBounds(svg){
  if(!svg) return;
  var bounds = MAP_VISIBLE_BOUNDS;
  if(!bounds){ applyMapTransform(svg); return; }
  var st = svg._mapState || MAP_STATE;
  var metrics = getMapViewportMetrics(bounds);
  var target = computeClampedTransform({ scale: st.scale, tx: st.tx, ty: st.ty }, bounds, metrics);
  var dx = Math.abs(target.tx - st.tx);
  var dy = Math.abs(target.ty - st.ty);
  var ds = Math.abs(target.scale - st.scale);
  if(dx < 0.5 && dy < 0.5 && ds < 0.001){
    st.tx = target.tx;
    st.ty = target.ty;
    st.scale = target.scale;
    applyMapTransform(svg);
    return;
  }
  cancelMapSnap(svg);
  var start = { tx: st.tx, ty: st.ty, scale: st.scale };
  var duration = 220;
  var startTime = 0;
  function easeOutCubic(t){ var inv = 1 - t; return 1 - inv*inv*inv; }
  function step(ts){
    if(!startTime) startTime = ts;
    var progress = Math.min(1, (ts - startTime) / duration);
    var eased = easeOutCubic(progress);
    st.tx = start.tx + (target.tx - start.tx) * eased;
    st.ty = start.ty + (target.ty - start.ty) * eased;
    st.scale = start.scale + (target.scale - start.scale) * eased;
    applyMapTransform(svg, { allowOverscroll:true });
    if(progress < 1){
      svg._mapSnapAnim = requestAnimationFrame(step);
    }else{
      svg._mapSnapAnim = null;
      st.tx = target.tx;
      st.ty = target.ty;
      st.scale = target.scale;
      applyMapTransform(svg);
    }
  }
  svg._mapSnapAnim = requestAnimationFrame(step);
}

function hexPointsFlat(cx,cy,s){
  var pts=[]; for(var i=0;i<6;i++){ var ang = Math.PI/180*(60*i); var x=(cx + s*Math.cos(ang)).toFixed(2); var y=(cy + s*Math.sin(ang)).toFixed(2); pts.push(x+","+y); }
  return pts.join(' ');
}
function hexCorners(cx,cy,s){
  var pts=[]; for(var i=0;i<6;i++){ var ang = Math.PI/180*(60*i); pts.push({ x: (cx + s*Math.cos(ang)), y: (cy + s*Math.sin(ang)) }); }
  return pts;
}
function hexPointsFloat(cx,cy,s){ var arr=[]; for(var i=0;i<6;i++){ var a=Math.PI/180*(60*i); arr.push([cx + s*Math.cos(a), cy + s*Math.sin(a)]); } return arr; }
function pointInPoly(x,y,pts){ var inside=false; for(var i=0,j=pts.length-1;i<pts.length;j=i++) { var xi=pts[i][0], yi=pts[i][1], xj=pts[j][0], yj=pts[j][1]; var intersect=((yi>y)!=(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi); if(intersect) inside=!inside; } return inside; }
function buildPixelClipAndBorder(defs, cx, cy, s, unit, borderW, clipId){
  var clip = document.createElementNS('http://www.w3.org/2000/svg','clipPath');
  clip.setAttribute('id', clipId);
  var ptsF = hexPointsFloat(cx,cy,s);
  var w = 2*s, h = Math.sqrt(3)*s; var xmin=cx - w/2, xmax=cx + w/2, ymin=cy - h/2, ymax=cy + h/2;
  var ix0 = Math.floor(xmin/unit), ix1 = Math.ceil(xmax/unit); var iy0 = Math.floor(ymin/unit), iy1 = Math.ceil(ymax/unit);
  var insideSet = new Set();
  for(var iy=iy0; iy<iy1; iy++){
    for(var ix=ix0; ix<ix1; ix++){
      var rx = ix*unit, ry = iy*unit; var cxp = rx + unit/2, cyp = ry + unit/2;
      if(pointInPoly(cxp, cyp, ptsF)){
        insideSet.add(ix+','+iy);
      }
    }
  }

  // helper: build boundary path from a set of cells
  function pathFromSet(set){
    var edges=[]; var adj={};
    function key(x,y){ return x+','+y; }
    function addAdj(k,i){ if(!adj[k]) adj[k]=[]; adj[k].push(i); }
    function addEdge(x1,y1,x2,y2){ var i=edges.length; edges.push({a:[x1,y1], b:[x2,y2], used:false}); addAdj(key(x1,y1), i); addAdj(key(x2,y2), i); }
    function has(ix,iy){ return insideSet.has(ix+','+iy); }
    set.forEach(function(sKey){ var p=sKey.split(','); var ix=parseInt(p[0],10), iy=parseInt(p[1],10); var x=ix*unit, y=iy*unit; if(!set.has((ix)+','+(iy-1))) addEdge(x,y, x+unit,y); if(!set.has((ix+1)+','+(iy))) addEdge(x+unit,y, x+unit,y+unit); if(!set.has((ix)+','+(iy+1))) addEdge(x+unit,y+unit, x, y+unit); if(!set.has((ix-1)+','+(iy))) addEdge(x,y+unit, x,y); });
    var startKey=null, startPt=null; Object.keys(adj).forEach(function(k){ var xy=k.split(','); var x=+xy[0], y=+xy[1]; if(!startPt || y<startPt.y || (y===startPt.y && x<startPt.x)){ startPt={x:x,y:y}; startKey=k; } });
    var d=''; if(startKey){ var curKey=startKey, prevKey=''; var curPt=startPt; d='M '+curPt.x+' '+curPt.y; var guard=0; while(guard++<20000){ var eIdxs = adj[curKey]||[]; var chosen=-1, nextKey=null; for(var ii=0; ii<eIdxs.length; ii++){ var ei=eIdxs[ii]; if(edges[ei].used) continue; var aK=key(edges[ei].a[0],edges[ei].a[1]); var bK=key(edges[ei].b[0],edges[ei].b[1]); var nK=(aK===curKey)?bK:aK; if(nK!==prevKey){ chosen=ei; nextKey=nK; break; } } if(chosen<0){ for(var jj=0; jj<eIdxs.length; jj++){ var ej=eIdxs[jj]; if(!edges[ej].used){ var aK2=key(edges[ej].a[0],edges[ej].a[1]); var bK2=key(edges[ej].b[0],edges[ej].b[1]); nextKey=(aK2===curKey)?bK2:aK2; chosen=ej; break; } } } if(chosen<0 || !nextKey) break; edges[chosen].used=true; var np=nextKey.split(','); var nx=+np[0], ny=+np[1]; d += ' L '+nx+' '+ny; prevKey=curKey; curKey=nextKey; if(curKey===startKey) break; } d += ' Z'; }
    return d;
  }

  // Erode insideSet by border cells to get inner shape
  var bCells = Math.max(1, Math.round(borderW / unit));
  var cur = insideSet; var lastNonEmpty = insideSet;
  function erode(set){ var next=new Set(); set.forEach(function(k){ var p=k.split(','); var ix=+p[0], iy=+p[1]; var keep = set.has(ix+','+(iy-1)) && set.has((ix+1)+','+iy) && set.has(ix+','+(iy+1)) && set.has((ix-1)+','+iy); if(keep) next.add(k); }); return next; }
  for(var e=0; e<bCells; e++){ var n=erode(cur); if(n.size===0){ break; } lastNonEmpty = n; cur = n; }
  var innerSet = (cur.size>0)?cur:lastNonEmpty;

  // Build paths
  var dOuter = pathFromSet(insideSet);
  var dInner = pathFromSet(innerSet);

  // clip path uses inner shape
  var clipPathShape = document.createElementNS('http://www.w3.org/2000/svg','path');
  clipPathShape.setAttribute('d', dInner);
  clip.appendChild(clipPathShape);
  defs.appendChild(clip);

  // border ring as even-odd filled path
  var gBorder = document.createElementNS('http://www.w3.org/2000/svg','g');
  gBorder.setAttribute('class','hex-px-border');
  var ring = document.createElementNS('http://www.w3.org/2000/svg','path');
  ring.setAttribute('d', dOuter + ' ' + dInner);
  ring.setAttribute('fill-rule','evenodd');
  gBorder.appendChild(ring);
  return { clipId: clipId, borderGroup: gBorder };
}
function axialToPixel(q,r,s){ var x = s * (1.5*q); var y = s * (Math.sqrt(3) * (r + q/2)); return {x:x,y:y}; }
function genRingMap(rings){
  var tiles=[];
  // center
  tiles.push({ q:0, r:0, ring:1, idx:1 });
  var dirs = [ [1,0], [0,1], [-1,1], [-1,0], [0,-1], [1,-1] ]; // E, SE, SW, W, NW, NE (clockwise)
  for(var rad=1; rad<rings; rad++){
    var ringNo = rad+1;
    var q=0, rc=-rad; // start at top of the ring
    var count=1;
    for(var d=0; d<6; d++){
      for(var step=0; step<rad; step++){
        tiles.push({ q:q, r:rc, ring:ringNo, idx:count++ });
        q += dirs[d][0]; rc += dirs[d][1];
      }
    }
  }
  return tiles;
}
function darkenHex(hex, amt){
  // hex like #rrggbb, amt in [0,1]; returns darker hex
  try{
    var r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16);
    var k=Math.max(0, Math.min(1, amt));
    r=Math.max(0, Math.min(255, Math.round(r*(1-k))));
    g=Math.max(0, Math.min(255, Math.round(g*(1-k))));
    b=Math.max(0, Math.min(255, Math.round(b*(1-k))));
    var to2=function(v){ var s=v.toString(16); return s.length===1?'0'+s:s; };
    return '#'+to2(r)+to2(g)+to2(b);
  }catch(e){ return hex; }
}
function ensureMapHelpers(){
  if(window._mapHoverPriority){ return; }
  window._mapHoverPriority = {
    topHex: null,
    hoverHex: null,
    keepOnTop: function(g){
      if(!g) return;
      var parent = g.parentNode;
      if(!parent || !parent.appendChild) return;
      if(g._hexOnTopLeaveHandler){ g.removeEventListener('transitionend', g._hexOnTopLeaveHandler); g._hexOnTopLeaveHandler = null; }
      if(g._hexOnTopFallback){ clearTimeout(g._hexOnTopFallback); g._hexOnTopFallback = null; }
      g._hexOriginalParent = parent;
      g._hexOriginalNext = g.nextSibling;
      g.classList.add('hovering');
      var outline = parent.querySelector('.hex-current-edges');
      if(outline && outline !== g){ parent.appendChild(outline); }
      parent.appendChild(g);
      window._mapHoverPriority.topHex = g;
    },
    release: function(g){
      if(window._mapHoverPriority.topHex === g){ window._mapHoverPriority.topHex = null; }
      if(!g) return;
      if(g._hexOnTopLeaveHandler){ g.removeEventListener('transitionend', g._hexOnTopLeaveHandler); g._hexOnTopLeaveHandler = null; }
      if(g._hexOnTopFallback){ clearTimeout(g._hexOnTopFallback); g._hexOnTopFallback = null; }
      var parent = g._hexOriginalParent || g.parentNode;
      if(!parent) return;
      var ref = g._hexOriginalNext;
      if(ref && ref.parentNode === parent){
        parent.insertBefore(g, ref);
      }else{
        parent.appendChild(g);
      }
      g._hexOriginalParent = null;
      g._hexOriginalNext = null;
    }
  };
}
function keepHexOnTop(g){
  ensureMapHelpers();
  window._mapHoverPriority.hoverHex = g;
  window._mapHoverPriority.keepOnTop(g);
}
function releaseHexTopPriority(g){
  ensureMapHelpers();
  if(window._mapHoverPriority.hoverHex === g){ return; }
  window._mapHoverPriority.release(g);
}

function renderMap(){
  var svg = els.mapSvg; if(!svg) return;
  cancelMapSnap(svg);
  var W=1200, H=800;
  var margin = Number(MAP_CFG && MAP_CFG.margin);
  if(!isFinite(margin)){ margin = 16; }
  while(svg.firstChild) svg.removeChild(svg.firstChild);
  svg.setAttribute('viewBox', '0 0 '+W+' '+H);

  // defs: stripes + desaturation filter
  var defs = document.createElementNS('http://www.w3.org/2000/svg','defs');
  var pat = document.createElementNS('http://www.w3.org/2000/svg','pattern');
  pat.setAttribute('id','diagStripes'); pat.setAttribute('patternUnits','userSpaceOnUse'); pat.setAttribute('width','16'); pat.setAttribute('height','16');
  pat.setAttribute('patternTransform','rotate(45)');
  var pr1 = document.createElementNS('http://www.w3.org/2000/svg','rect'); pr1.setAttribute('x','0'); pr1.setAttribute('y','0'); pr1.setAttribute('width','16'); pr1.setAttribute('height','8'); pr1.setAttribute('fill','#d6d9dd');
  var pr2 = document.createElementNS('http://www.w3.org/2000/svg','rect'); pr2.setAttribute('x','0'); pr2.setAttribute('y','8'); pr2.setAttribute('width','16'); pr2.setAttribute('height','8'); pr2.setAttribute('fill','#c9cdd2');
  pat.appendChild(pr1); pat.appendChild(pr2); defs.appendChild(pat);
  var patCross = document.createElementNS('http://www.w3.org/2000/svg','pattern');
  patCross.setAttribute('id','mapCrosshatch'); patCross.setAttribute('patternUnits','userSpaceOnUse');
  patCross.setAttribute('width','8'); patCross.setAttribute('height','8');
  var base = document.createElementNS('http://www.w3.org/2000/svg','rect');
  base.setAttribute('x','0'); base.setAttribute('y','0'); base.setAttribute('width','8'); base.setAttribute('height','8');
  base.setAttribute('fill','#e7f0d8');
  var hor = document.createElementNS('http://www.w3.org/2000/svg','rect');
  hor.setAttribute('x','0'); hor.setAttribute('y','7'); hor.setAttribute('width','8'); hor.setAttribute('height','1');
  hor.setAttribute('fill','rgba(0,0,0,0.07)');
  var vert = document.createElementNS('http://www.w3.org/2000/svg','rect');
  vert.setAttribute('x','7'); vert.setAttribute('y','0'); vert.setAttribute('width','1'); vert.setAttribute('height','8');
  vert.setAttribute('fill','rgba(0,0,0,0.07)');
  patCross.appendChild(base);
  patCross.appendChild(hor);
  patCross.appendChild(vert);
  defs.appendChild(patCross);
  var grad = document.createElementNS('http://www.w3.org/2000/svg','linearGradient');
  grad.setAttribute('id','mapCrosshatchFade');
  grad.setAttribute('x1','0'); grad.setAttribute('y1','0'); grad.setAttribute('x2','0'); grad.setAttribute('y2','1');
  var stopTop = document.createElementNS('http://www.w3.org/2000/svg','stop');
  stopTop.setAttribute('offset','0%');
  stopTop.setAttribute('stop-color','#e7f0d8');
  stopTop.setAttribute('stop-opacity','0');
  var stopBottom = document.createElementNS('http://www.w3.org/2000/svg','stop');
  stopBottom.setAttribute('offset','100%');
  stopBottom.setAttribute('stop-color','#e7f0d8');
  stopBottom.setAttribute('stop-opacity','0.6');
  grad.appendChild(stopTop);
  grad.appendChild(stopBottom);
  defs.appendChild(grad);
  var filt = document.createElementNS('http://www.w3.org/2000/svg','filter'); filt.setAttribute('id','desaturate');
  var satur = document.createElementNS('http://www.w3.org/2000/svg','feColorMatrix'); satur.setAttribute('type','saturate'); satur.setAttribute('values','0');
  filt.appendChild(satur); defs.appendChild(filt);
  svg.appendChild(defs);

  if(!MAP_DATA_READY || !Array.isArray(MAP_DATA) || !MAP_DATA.length){
    MAP_VISIBLE_BOUNDS = null;
    return;
  }

  var keyFor = function(t){ return t.q + ',' + t.r; };
  var unlockedKeys = new Set();
  for(var m=0; m<MAP_DATA.length; m++){
    var mt = MAP_DATA[m];
    if(!mt.locked){ unlockedKeys.add(keyFor(mt)); }
  }
  var revealKeys = new Set(unlockedKeys);
  var neighborDirs = [ [1,0], [0,1], [-1,1], [-1,0], [0,-1], [1,-1] ];
  MAP_DATA.forEach(function(t){
    if(!t.locked){
      for(var di=0; di<neighborDirs.length; di++){
        var dq = neighborDirs[di][0], dr = neighborDirs[di][1];
        revealKeys.add((t.q + dq)+','+(t.r + dr));
      }
    }
  });
  MAP_DATA.forEach(function(t){ t._revealed = revealKeys.has(keyFor(t)); });

  // Compute base hex size to fit all rings within view
  // Extents using s=1
  var minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
  for(var i=0;i<MAP_DATA.length;i++){
    var t=MAP_DATA[i];
    var p=axialToPixel(t.q,t.r,1);
    if(p.x<minX)minX=p.x; if(p.x>maxX)maxX=p.x;
    if(p.y<minY)minY=p.y; if(p.y>maxY)maxY=p.y;
  }
  var fogMinX=Infinity, fogMinY=Infinity, fogMaxX=-Infinity, fogMaxY=-Infinity;
  for(var fi=0; fi<MAP_DATA.length; fi++){
    var tileFog = MAP_DATA[fi];
    if(tileFog.locked && !tileFog._revealed) continue;
    var pf = axialToPixel(tileFog.q, tileFog.r, 1);
    if(pf.x<fogMinX) fogMinX=pf.x;
    if(pf.x>fogMaxX) fogMaxX=pf.x;
    if(pf.y<fogMinY) fogMinY=pf.y;
    if(pf.y>fogMaxY) fogMaxY=pf.y;
  }
  if(!isFinite(fogMinX)){ fogMinX=minX; fogMaxX=maxX; fogMinY=minY; fogMaxY=maxY; }
  MAP_VISIBLE_BOUNDS = { minX:fogMinX, maxX:fogMaxX, minY:fogMinY, maxY:fogMaxY };
  var extraX = 1; // horizontal radius for a hex at s=1
  var extraY = Math.sqrt(3)/2; // vertical radius at s=1
  var needW = (maxX - minX) + 2*extraX;
  var needH = (maxY - minY) + 2*extraY;
  var s = Math.min((W - 2*margin) / needW, (H - 2*margin) / needH);
  MAP_GEOM_S = s;

  // Stage group to pan/zoom
  var bgGroup = document.createElementNS('http://www.w3.org/2000/svg','g');
  var bgRect = document.createElementNS('http://www.w3.org/2000/svg','rect');
  bgRect.setAttribute('x','0'); bgRect.setAttribute('y','0'); bgRect.setAttribute('width', W); bgRect.setAttribute('height', H);
  bgRect.setAttribute('fill','url(#mapCrosshatch)');
  bgGroup.appendChild(bgRect);
  var bgFade = document.createElementNS('http://www.w3.org/2000/svg','rect');
  bgFade.setAttribute('x','0'); bgFade.setAttribute('y','0'); bgFade.setAttribute('width', W); bgFade.setAttribute('height', H);
  bgFade.setAttribute('fill','url(#mapCrosshatchFade)');
  bgGroup.appendChild(bgFade);
  svg.appendChild(bgGroup);

  var stage = document.createElementNS('http://www.w3.org/2000/svg','g');
  stage.setAttribute('id','mapStage');
  svg.appendChild(stage);

  var revealHalfW = s;
  var revealHalfH = Math.sqrt(3)/2 * s;
  var visibleMinX = Infinity, visibleMaxX = -Infinity;
  var visibleMinY = Infinity, visibleMaxY = -Infinity;

  // Draw tiles
  for(var j=0;j<MAP_DATA.length;j++){
    var tile = MAP_DATA[j];
    var pp = axialToPixel(tile.q, tile.r, s);
    var cx = pp.x, cy = pp.y;
    var pts = hexPointsFlat(cx,cy,s);

    if(!tile.locked || tile._revealed){
      var tileMinX = cx - revealHalfW;
      var tileMaxX = cx + revealHalfW;
      var tileMinY = cy - revealHalfH;
      var tileMaxY = cy + revealHalfH;
      if(tileMinX < visibleMinX) visibleMinX = tileMinX;
      if(tileMaxX > visibleMaxX) visibleMaxX = tileMaxX;
      if(tileMinY < visibleMinY) visibleMinY = tileMinY;
      if(tileMaxY > visibleMaxY) visibleMaxY = tileMaxY;
    }

    // Vector clip path using polygon
    var clip = document.createElementNS('http://www.w3.org/2000/svg','clipPath');
    var clipId = 'hexClip-'+j;
    clip.setAttribute('id', clipId);
    var clipPoly = document.createElementNS('http://www.w3.org/2000/svg','polygon');
    clipPoly.setAttribute('points', pts);
    clip.appendChild(clipPoly);
    defs.appendChild(clip);

    // Tile group wrapper
    var tg = document.createElementNS('http://www.w3.org/2000/svg','g');
    tg.setAttribute('class','hex-tile');
    stage.appendChild(tg);

    // Interior group (image + overlays) clipped to hex
    var gInt = document.createElementNS('http://www.w3.org/2000/svg','g');
    gInt.setAttribute('clip-path', 'url(#'+clipId+')');
    if(tile.locked){ gInt.setAttribute('filter', 'url(#desaturate)'); }

    var w = 2*s, h = Math.sqrt(3)*s; var x = cx - w/2, y = cy - h/2;
    var hiddenFog = tile.locked && !tile._revealed;
    if(tile.imageHref && !hiddenFog){
      var img = document.createElementNS('http://www.w3.org/2000/svg','image');
      img.setAttribute('href', tile.imageHref);
      img.setAttributeNS('http://www.w3.org/1999/xlink','href', tile.imageHref);
      img.setAttribute('x', x); img.setAttribute('y', y); img.setAttribute('width', w); img.setAttribute('height', h);
      img.setAttribute('preserveAspectRatio','xMidYMid slice');
      img.setAttribute('style','image-rendering:pixelated');
      gInt.appendChild(img);
    }else{
      var bg = document.createElementNS('http://www.w3.org/2000/svg','rect');
      bg.setAttribute('x', x); bg.setAttribute('y', y); bg.setAttribute('width', w); bg.setAttribute('height', h);
  bg.setAttribute('fill', hiddenFog ? '#3a3d41' : '#c2c5ca');
      gInt.appendChild(bg);
    }
    if(tile.locked){
      var stripes = document.createElementNS('http://www.w3.org/2000/svg','rect');
      stripes.setAttribute('x', x); stripes.setAttribute('y', y); stripes.setAttribute('width', w); stripes.setAttribute('height', h);
      stripes.setAttribute('fill','url(#diagStripes)'); stripes.setAttribute('opacity','0.6');
      gInt.appendChild(stripes);
      var dark = document.createElementNS('http://www.w3.org/2000/svg','rect');
      dark.setAttribute('x', x); dark.setAttribute('y', y); dark.setAttribute('width', w); dark.setAttribute('height', h);
      dark.setAttribute('fill','#000'); dark.setAttribute('opacity','0.12');
      gInt.appendChild(dark);
    }
    // Vector outline will be added below via polygon

    // Hover overlay
    var hov = document.createElementNS('http://www.w3.org/2000/svg','rect');
    hov.setAttribute('x', x); hov.setAttribute('y', y); hov.setAttribute('width', w); hov.setAttribute('height', h);
    hov.setAttribute('class','tile-hover');
    gInt.appendChild(hov);

    tg.appendChild(gInt);

    // Stroke outline polygon on top
  var poly = document.createElementNS('http://www.w3.org/2000/svg','polygon');
    var polyClass = 'hex' + ((tile.biomeName===state.currentBiome) ? ' is-current' : '');
    poly.setAttribute('class', polyClass);
    poly.setAttribute('points', pts);
  var displayName = (!hiddenFog ? (tile.label || tile.name) : '???');
  var nameText = displayName + (tile.locked ? ' (Locked)' : '');
    tg.dataset.biome = tile.biomeName;
    tg.dataset.tidx = String(j);
    poly.setAttribute('aria-label', nameText);
    tg.appendChild(poly);

    // labels
    var label = document.createElementNS('http://www.w3.org/2000/svg','text');
    label.setAttribute('class','hex-label');
    label.setAttribute('x', Math.round(cx));
    if(tile.locked){
      var topY = cy - s*0.2;
      label.setAttribute('y', Math.round(topY));
      var line1 = document.createElementNS('http://www.w3.org/2000/svg','tspan');
      line1.setAttribute('x', Math.round(cx));
      line1.setAttribute('y', Math.round(topY));
      line1.textContent = displayName;
      var line2 = document.createElementNS('http://www.w3.org/2000/svg','tspan');
      line2.setAttribute('x', Math.round(cx));
      line2.setAttribute('dy', '1.1em');
  line2.textContent = '(Locked)';
      label.appendChild(line1);
      label.appendChild(line2);
    }else{
      label.setAttribute('y', Math.round(cy));
      label.textContent = displayName;
    }
    tg.appendChild(label);

    if(tile.locked){
      var cost = document.createElementNS('http://www.w3.org/2000/svg','text');
      cost.setAttribute('class','hex-cost');
      cost.setAttribute('x', Math.round(cx));
      cost.setAttribute('y', Math.round(cy + s*0.45));
      cost.textContent = (tile.cost||0)+' QT';
      tg.appendChild(cost);
    }

    // tooltips on group (use dataset index to read correct tile state)
    tg.addEventListener('mouseenter', function(ev){
      var target = ev.currentTarget;
      keepHexOnTop(target);
      var idx=+target.dataset.tidx; var t2=MAP_DATA[idx];
      var revealed = (!t2.locked || t2._revealed);
      var hoverName = revealed ? (t2.label||t2.name) : '???';
      var tt = hoverName + (t2.locked?' (Locked)':'');
      showTip(tt, ev.clientX, ev.clientY);
    });
    tg.addEventListener('mousemove', function(ev){
      var idx=+ev.currentTarget.dataset.tidx; var t2=MAP_DATA[idx];
      var revealed = (!t2.locked || t2._revealed);
      var hoverName = revealed ? (t2.label||t2.name) : '???';
      var tt = hoverName + (t2.locked?' (Locked)':'');
      showTip(tt, ev.clientX, ev.clientY);
    });
    tg.addEventListener('mouseleave', function(ev){
      ev.currentTarget.classList.remove('hovering');
      var target = ev.currentTarget;
      if(window._mapHoverPriority){ if(window._mapHoverPriority.hoverHex === target){ window._mapHoverPriority.hoverHex = null; } }
      if(target._hexOnTopLeaveHandler){ target.removeEventListener('transitionend', target._hexOnTopLeaveHandler); target._hexOnTopLeaveHandler = null; }
      if(target._hexOnTopFallback){ clearTimeout(target._hexOnTopFallback); target._hexOnTopFallback = null; }
      target._hexOnTopLeaveHandler = function(te){
        if(te.target !== target) return;
        if(te.propertyName && te.propertyName !== 'transform' && te.propertyName !== 'filter') return;
        target.removeEventListener('transitionend', target._hexOnTopLeaveHandler);
        target._hexOnTopLeaveHandler = null;
        if(window._mapHoverPriority.hoverHex === target){ return; }
        releaseHexTopPriority(target);
      };
      target.addEventListener('transitionend', target._hexOnTopLeaveHandler);
      target._hexOnTopFallback = setTimeout(function(){ if(window._mapHoverPriority.hoverHex !== target){ releaseHexTopPriority(target); } }, 260);
      hideTip();
    });

    // click to unlock/select
    (function(idx){
      tg.addEventListener('click', function(ev){ onBiomeClick(MAP_DATA[idx], ev); });
    })(j);

  }

  if(!isFinite(visibleMinX)){
    visibleMinX = -revealHalfW;
    visibleMaxX = revealHalfW;
    visibleMinY = -revealHalfH;
    visibleMaxY = revealHalfH;
  }
  MAP_VISIBLE_BOUNDS = {
    minX: visibleMinX,
    maxX: visibleMaxX,
    minY: visibleMinY,
    maxY: visibleMaxY
  };

  // Overlay: current biome edges on top of everything
  try{
    var curIdx = MAP_DATA.findIndex(function(t){ return t.biomeName===state.currentBiome; });
    if(curIdx>=0){
      var tcur = MAP_DATA[curIdx];
      var pp = axialToPixel(tcur.q, tcur.r, s);
      var corners = hexCorners(pp.x, pp.y, s);
      var ge = document.createElementNS('http://www.w3.org/2000/svg','g');
      ge.setAttribute('class','hex-current-edges');
      for(var k=0;k<6;k++){
        var a=corners[k], b=corners[(k+1)%6];
        var ln = document.createElementNS('http://www.w3.org/2000/svg','line');
        ln.setAttribute('x1', a.x.toFixed(2)); ln.setAttribute('y1', a.y.toFixed(2));
        ln.setAttribute('x2', b.x.toFixed(2)); ln.setAttribute('y2', b.y.toFixed(2));
        ge.appendChild(ln);
      }
      stage.appendChild(ge);
    }
  }catch(e){}

  // Setup or reset map state and interactions
  if(!svg._mapState){
    // default zoom: a single hex fills most of the view
    var hexW = 2*s, hexH = Math.sqrt(3)*s;
    var z0 = Math.min((W*0.85)/hexW, (H*0.85)/hexH);
    MAP_STATE = { scale: z0, tx: W/2, ty: H/2 };
    svg._mapState = MAP_STATE;
  }else{
    MAP_STATE = svg._mapState;
  }
  applyMapTransform(svg);
  wireMapInteractions(svg);
}
// helper to set/replace a biome image and rerender
function setBiomeImage(ring, idx, url){
  if(!MAP_DATA) return;
  for(var i=0;i<MAP_DATA.length;i++){
    var t=MAP_DATA[i];
    if(t.ring===ring && t.idx===idx){ t.imageHref = url; break; }
  }
  renderMap();
}
function setBiomeLabel(ring, idx, label){
  if(!MAP_DATA) return;
  for(var i=0;i<MAP_DATA.length;i++){
    var t=MAP_DATA[i];
    if(t.ring===ring && t.idx===idx){ t.label = label; t.biomeName = label; break; }
  }
  renderMap();
}
function applyMapTransform(svg, options){
  var stage = svg.querySelector('#mapStage');
  if(!stage) return;
  var st = svg._mapState || MAP_STATE;
  var bounds = MAP_VISIBLE_BOUNDS;
  var metrics = getMapViewportMetrics(bounds);
  var minScale = metrics ? metrics.minScale : 0.3;
  if(!isFinite(minScale) || minScale <= 0){ minScale = 0.3; }
  if(st.scale < minScale) st.scale = minScale;
  if(st.scale > 8) st.scale = 8;
  stage.setAttribute('transform', 'translate('+st.tx+','+st.ty+') scale('+st.scale+')');
}

function onBiomeClick(tile, ev){
  if(!tile) return;
  var actualName = tile.label || tile.name || 'Biome';
  var biomeKey = tile.biomeName || actualName;
  var disp = (!tile.locked || tile._revealed) ? actualName : '???';
  if(tile.locked){
    var cost = tile.cost||0;
    if(state.qt < cost){
      log('Not enough QT to unlock '+disp+' (need '+cost+' QT)');
      if(ev && ev.clientX!=null && ev.clientY!=null){
        // Show warning; hide after 1.5s unless the mouse moves sooner, in which case
        // keep showing and then hide 1.5s after that first movement.
        showTip("You don't have enough QT to unlock this biome", ev.clientX, ev.clientY);
        try{
          if(window._tipHideTimer){ clearTimeout(window._tipHideTimer); window._tipHideTimer = 0; }
          if(window._tipFollowHandler){ document.removeEventListener('mousemove', window._tipFollowHandler, true); window._tipFollowHandler=null; }
          if(window._tipMoveOnceHandler){ document.removeEventListener('mousemove', window._tipMoveOnceHandler, true); window._tipMoveOnceHandler=null; }

          var cleanup = function(){
            if(window._tipFollowHandler){ document.removeEventListener('mousemove', window._tipFollowHandler, true); window._tipFollowHandler=null; }
            if(window._tipMoveOnceHandler){ document.removeEventListener('mousemove', window._tipMoveOnceHandler, true); window._tipMoveOnceHandler=null; }
            window._tipHideTimer = 0;
          };

          // Hide after 1.5s if there is no movement
          window._tipHideTimer = setTimeout(function(){ hideTip(); cleanup(); }, 1500);

          // Follow handler (capture and stop propagation so name tooltip doesn't override)
          window._tipFollowHandler = function(e){ try{ showTip("You don't have enough QT to unlock this biome", e.clientX, e.clientY); if(e && e.stopPropagation) e.stopPropagation(); }catch(_){} };
          document.addEventListener('mousemove', window._tipFollowHandler, true);

          // On first movement, restart the 1.5s hide timer
          window._tipMoveOnceHandler = function(e){
            document.removeEventListener('mousemove', window._tipMoveOnceHandler, true);
            window._tipMoveOnceHandler = null;
            if(window._tipHideTimer){ clearTimeout(window._tipHideTimer); }
            window._tipHideTimer = setTimeout(function(){ hideTip(); cleanup(); }, 1500);
            if(e && e.stopPropagation) e.stopPropagation();
          };
          document.addEventListener('mousemove', window._tipMoveOnceHandler, true);
        }catch(e){}
      }
      return;
    }
    openConfirm({
      title:'Unlock Biome',
      text:'Spend '+cost+' QT to unlock '+disp+'?',
      okLabel:'Unlock', cancelLabel:'Cancel',
      onOk:function(){
        state.qt -= cost;
        tile.locked = false;
        updateQtUI();
        renderMap();
        log('Unlocked '+actualName+' (-'+cost+' QT)');
      }
    });
  }else{
    if((tile.biomeName||actualName) === (state.currentBiome||'')){
      log('Already in '+actualName+'.');
      return;
    }
    var targetMeta = getBiomeMeta(biomeKey);
    var tagName = pickString(targetMeta && targetMeta.tag);
    if(tagName && tagName.toLowerCase() === 'ocean' && !talentOwned('boatingLicense')){
      openConfirm({
        title:'Travel Blocked',
        text:'You need the Boating License talent before you can move to ocean biomes.',
        okLabel:'OK',
        cancelLabel:null,
        onOk:function(){ log('Travel blocked: Boating License talent required.'); }
      });
      return;
    }
    openConfirm({ title:'Move Biome', text:'Move to '+actualName+'?', okLabel:'Move', cancelLabel:'Cancel', onOk:function(){ moveToBiome(biomeKey); } });
  }
}

function moveToBiome(name){
  state.currentBiome = name || state.currentBiome || 'Plains';
  // Reset gameplay stats similar to moving pond, but without talent point grants
  state.level = 0; state.xp = 0; state.xpNext = 5;
  state.rodLevel = 0; state.lineLevel = 0; state.baitLevel = 0;

  // Respect keepAutoCast/keepAutoReel settings similar to onNewPond
  if(state.talents.keepAutoCast && state.autoCast){ state.autoCastOn = true; } else { state.autoCastOn = false; }
  if(state.talents.keepAutoReel && state.autoReel){ state.autoReelOn = true; } else { state.autoReelOn = false; }
  // Rod 2 toggles mirror behavior
  state.autoCastOn2 = state.autoCastOn2 && state.talents.keepAutoCast;
  state.autoReelOn2 = state.autoReelOn2 && state.talents.keepAutoReel;

  state.pondHealth = 100;
  // New biome -> new pond shape; clear grid so next draw regenerates
  state.pondGrid = null; state.pondTint = null;
  // Only redraw pond immediately if pond view is visible; otherwise it will draw on next visit
  if(els.pondView && !els.pondView.hidden){
    drawPond(true);
    setTimeout(function(){ drawPond(false); }, 0);
  }
  applyTalentEffects();
  updateSettingsUI();
  updateXPUI();
  renderAll();
  renderMap();
  // Update Pond tab title
  updatePondSummaryUI();
  log('Moved to '+state.currentBiome);
}
function wireMapInteractions(svg){
  if(svg._mapWired) return;
  svg._mapWired = true;
  var W=1200, H=800;
  var state = svg._mapState;
  function clientToViewBox(evt){ var r=svg.getBoundingClientRect(); var x=(evt.clientX - r.left)/r.width * W; var y=(evt.clientY - r.top)/r.height * H; return {x:x,y:y}; }
  function setTransform(opts){ applyMapTransform(svg, opts); }
  svg.addEventListener('wheel', function(e){
    e.preventDefault();
    cancelMapSnap(svg);
    var p = clientToViewBox(e);
    var scale = state.scale;
    var k = Math.exp(-e.deltaY/300); // smooth zoom
    var metrics = getMapViewportMetrics(MAP_VISIBLE_BOUNDS);
    var minScale = metrics.minScale;
    if(!isFinite(minScale) || minScale < 0.3){ minScale = 0.3; }
    var maxScale = 8;
    var target = scale * k;
    var next = target;
    if(next < minScale) next = minScale;
    if(next > maxScale) next = maxScale;
    if(scale <= 0){ scale = 0.001; }
    k = next/scale;
    // keep cursor anchored
    state.tx = p.x - k*(p.x - state.tx);
    state.ty = p.y - k*(p.y - state.ty);
    state.scale = next;
    setTransform();
  }, { passive:false });

  var panning=false, startX=0, startY=0, startTx=0, startTy=0;
  svg.addEventListener('mousedown', function(e){
    if(e.button!==1) return;
    if(e.preventDefault) e.preventDefault();
    cancelMapSnap(svg);
    panning=true;
    svg.classList.add('panning');
    startX=e.clientX; startY=e.clientY; startTx=state.tx; startTy=state.ty;
  });
  svg.addEventListener('mousemove', function(e){
    if(!panning) return;
    var r=svg.getBoundingClientRect();
    var dx=(e.clientX-startX)/r.width*W;
    var dy=(e.clientY-startY)/r.height*H;
    state.tx=startTx+dx;
    state.ty=startTy+dy;
    setTransform({ allowOverscroll:true });
  });
  function endPan(){
    if(!panning) return;
    panning=false;
    svg.classList.remove('panning');
    bounceMapToBounds(svg);
  }
  svg.addEventListener('mouseup', endPan);
  svg.addEventListener('mouseleave', endPan);
}

/* new pond */
function bounceMapToBounds(svg){
  if(!svg) return;
  cancelMapSnap(svg);
  applyMapTransform(svg, { allowOverscroll:true });
}

function onNewPond(){
  var gained = Math.floor(state.level / 5);
  if(gained > 0){
    state.talents.points += gained;
    log('Gained '+gained+' Talent Point'+(gained>1?'s':'')+' for levels earned.');
  }else{
    log('No talent points gained (need at least 5 levels).');
  }

  state.level = 0; state.xp = 0; state.xpNext = 5;
  state.rodLevel = 0; state.lineLevel = 0; state.baitLevel = 0;

  if(state.talents.keepAutoCast && state.autoCast){ state.autoCastOn = true; } else { state.autoCastOn = false; }
  if(state.talents.keepAutoReel && state.autoReel){ state.autoReelOn = true; } else { state.autoReelOn = false; }
  // Rod 2 toggles reset too
  state.autoCastOn2 = state.autoCastOn2 && state.talents.keepAutoCast;
  state.autoReelOn2 = state.autoReelOn2 && state.talents.keepAutoReel;

  state.pondHealth = 100;
  drawPond(true);

  applyTalentEffects();
  updateSettingsUI();
  updateXPUI();
  renderAll();
}

/* QUESTS */
function pickQuestSpecies(){
  try{
    var candidates = [];
    var primary = state.currentBiome || 'Plains';
    candidates.push(primary);
    if(primary !== 'Plains'){ candidates.push('Plains'); }
    for(var i=0;i<candidates.length;i++){
      var key = candidates[i];
      var list = FISH_BY_BIOME[key];
      if(!Array.isArray(list) || !list.length) continue;
      var pool = list.filter(function(entry){ return entry && (entry.name || entry.species || entry.label); });
      if(!pool.length) continue;
      var choice = pool[rint(0, pool.length-1)];
      if(choice){
        var label = choice.name || choice.species || choice.label;
        if(label){ return String(label); }
      }
    }
  }catch(_){ }
  return null;
}
function makeRarityQuest(){
  var rarIdx = rint(0, 2);
  var rar = RARITY_ORDER[rarIdx];
  var count = rint(5, 10);
  var reward = (rar==='rare'||count>=9) ? 3 : (count>=7 ? 2 : 1);
  return { type:'rarity', rarity:rar, need:count, have:0, reward:reward, done:false };
}
function genQuest(){
  var typeRoll = Math.random();
  var species = pickQuestSpecies();
  if(typeRoll < 0.5 && species){
    var count = rint(6, 12);
    var reward = (count >= 10) ? 3 : (count >= 8 ? 2 : 1);
    return { type:'species', species:species, need:count, have:0, reward:reward, done:false };
  }
  return makeRarityQuest();
}
function questText(q){
  if(!q) return '';
  if(q.type==='species'){
    var speciesLabel = q.species ? cap(q.species) : 'fish';
    return 'Catch '+q.need+' '+speciesLabel;
  }
  var rar = cap(q.rarity||'common');
  return 'Catch '+q.need+' '+rar+'-quality fish';
}
function questMatches(q, fish){
  if(!q || !fish) return false;
  if(q.type==='species') return String(fish.species||'').toLowerCase() === String(q.species||'').toLowerCase();
  if(q.type==='rarity') return rarityIndex(fish.rarity||'common') >= rarityIndex(q.rarity||'common');
  return false;
}
function questProgress(fish){
  for(var i=0;i<state.quests.slots.length;i++){
    var q=state.quests.slots[i]; if(!q || q.done) continue;
    if(questMatches(q, fish)){
      q.have = Math.min(q.need, q.have + 1);
      if(q.have>=q.need){ q.done=true; log('Quest complete: '+questText(q)); }
    }
  }
  renderQuests();
}
function ensureQuestSlots(){
  if(!Array.isArray(state.quests.slots)){ state.quests.slots = []; }
  while(state.quests.slots.length < state.quests.maxSlots){
    state.quests.slots.push(genQuest());
  }
  for(var i=0;i<state.quests.slots.length;i++){
    if(!state.quests.slots[i]){ state.quests.slots[i] = genQuest(); }
  }
}
function rerollActiveQuest(slot){
  var idx = (typeof slot==='number') ? slot : 0;
  if(state.quests.rerolls <= 0){ log('No rerolls available.'); return; }
  if(!state.quests.slots.length){ ensureQuestSlots(); }
  state.quests.slots[idx] = genQuest();
  state.quests.rerolls -= 1;
  if(!state.quests.nextGrantAt){ state.quests.nextGrantAt = now() + 24*60*60*1000; }
  renderQuests();
  log('Quest rerolled.');
}
function claimQuest(idx){
  var q=state.quests.slots[idx];
  if(!q || !q.done){ return; }
  state.qt += q.reward;
  state.quests.slots[idx] = genQuest();
  updateQtUI();
  renderQuests();
  log('Claimed quest reward: +'+q.reward+' QT');
}
function pct(n,d){ return d>0 ? Math.max(0, Math.min(100, Math.round((n/d)*100))) : 0; }
function renderQuests(){
  ensureQuestSlots();
  updateQuestRerollTopline();

  var root=els.questList; if(!root) return;
  root.innerHTML='';

  var slots = Array.isArray(state.quests.slots) ? state.quests.slots.slice(0, state.quests.maxSlots || state.quests.slots.length) : [];
  for(var i=0;i<slots.length;i++){
    (function(slotIdx){
      var quest = state.quests.slots[slotIdx];
      if(!quest){
        quest = genQuest();
        state.quests.slots[slotIdx] = quest;
      }
      if(!quest){ return; }

      var card=document.createElement('div'); card.className='quest-card';
      var title=document.createElement('div'); title.className='quest-title'; title.textContent=questText(quest);

      var progressPct = pct(quest.have, quest.need);
      var bar=document.createElement('div'); bar.className='quest-bar'; bar.style.setProperty('--pct', String(progressPct));
      if(quest.done){ bar.classList.add('is-done'); bar.dataset.label='Claim'; bar.title='Click to claim'; }
      else{ bar.dataset.label='Reroll'; bar.title='Click to reroll'; }

      var fill=document.createElement('div'); fill.className='quest-bar-fill';
      var mark=document.createElement('div'); mark.className='quest-bar-marker';
      if(progressPct<=0){ mark.style.display='none'; }
      var prog=document.createElement('div'); prog.className='quest-bar-progress'; prog.textContent=quest.have+' / '+quest.need;

      bar.appendChild(fill); bar.appendChild(mark); bar.appendChild(prog);

      bar.addEventListener('click', function(){
        if(quest.done){ claimQuest(slotIdx); }
        else{ rerollActiveQuest(slotIdx); }
      });

      var reward=document.createElement('div'); reward.className='quest-reward'; reward.textContent='Reward: '+quest.reward+' QT';

      card.appendChild(title);
      card.appendChild(bar);
      card.appendChild(reward);
      root.appendChild(card);
    })(i);
  }
}
function formatHMS(ms){
  if(!isFinite(ms) || ms<=0) return '00:00:00';
  var s = Math.floor(ms/1000);
  var h = Math.floor(s/3600); s%=3600;
  var m = Math.floor(s/60); s%=60;
  function p2(n){ return n<10 ? '0'+n : ''+n; }
  return p2(h)+':'+p2(m)+':'+p2(s);
}
function updateQuestRerollTopline(){
  if(els.questRerolls) els.questRerolls.textContent = String(state.quests.rerolls);
  if(els.questRerollTimer){
    var rem = (state.quests.nextGrantAt? (state.quests.nextGrantAt - now()) : 0);
    els.questRerollTimer.textContent = formatHMS(rem);
  }
}

function renderRecipes(){
  var root = els.recipesBody; if(!root) return;
  root.innerHTML='';
  try{
    for(var i=0;i<RECIPES.length;i++){
      var r = RECIPES[i];
      var card = document.createElement('div'); card.className='recipe-card';
      var title = document.createElement('div'); title.className='recipe-title'; title.textContent = r.name;
      var meta = document.createElement('div'); meta.className='recipe-meta'; meta.textContent = 'Ingredients: ' + (r.ingredients||[]).join(', ');
      var notes = document.createElement('div'); notes.className='recipe-meta'; notes.textContent = r.notes||'';
      card.appendChild(title); card.appendChild(meta); if(r.notes) card.appendChild(notes);
      root.appendChild(card);
    }
  }catch(_){
    root.textContent = 'No recipes available.';
  }
}

function recordFishDiscovery(species, rarity){
  try{
    var r = String(rarity||'common').toLowerCase();
    var cur = state.fishDex[species];
    if(!cur){ state.fishDex[species] = { maxRarity: r }; }
    else{
      var a = rarityIndex(cur.maxRarity||'common');
      var b = rarityIndex(r);
      if(b > a){ cur.maxRarity = r; }
    }
  }catch(e){}
}

/* trophy room */
function firstEmptySlotGlobal(){ return firstEmptySlot(); }
function trophyBonusesFor(fish){
  try{
    // Placeholder: bonuses will be defined later
    // Return an array of text lines describing bonuses
    return ['Bonuses: (to be defined)'];
  }catch(e){ return ['Bonuses: (to be defined)']; }
}
function buildTrophyTooltip(fish){
  try{
    var rar = String(fish.rarity||'common').toLowerCase();
    var rarCls = 'wow-r-'+rar;
    var len = isFinite(fish.lengthCm)? fish.lengthCm : '';
    var lines = trophyBonusesFor(fish);
    var bonuses = lines.map(function(s){ return '<div class="wow-line">'+s+'</div>'; }).join('');
    return (
      '<div class="wow-tip">'
      + '<div class="wow-title '+rarCls+'">'+(fish.species||'Fish')+'</div>'
      + (len?('<div class="wow-line">Length: <strong>'+len+' cm</strong></div>'):'')
      + bonuses
      + '</div>'
    );
  }catch(e){
    return String((fish&&fish.species)||'Fish');
  }
}
function assignFishToTrophy(slotIdx, invIdx){
  try{
    var fish = state.inventory[invIdx]; if(!fish || fish.type!=='fish') return;
    var prev = state.trophies[slotIdx] || null;
    // Place fish into trophy
    state.trophies[slotIdx] = JSON.parse(JSON.stringify(fish));
    // Remove from inventory
    state.inventory[invIdx] = null;
    // Return previous fish to inventory if any
    if(prev){
      var idx = firstEmptySlot();
      if(idx>=0){ state.inventory[idx] = prev; }
      else { log('No space to return previous trophy fish; it was discarded.'); }
    }
    log('Assigned '+fish.species+' to Trophy '+(slotIdx+1)+'.');
  }catch(e){}
}
function renderTrophyRoom(){
  var grid = document.getElementById('trophyGrid'); if(!grid) return;
  grid.innerHTML='';
  for(var i=0;i<6;i++){
    (function(idx){
      var cell=document.createElement('div'); cell.className='trophy-slot';
      var t = state.trophies[idx];
      if(t && t.species){
        var itemEl=document.createElement('div'); itemEl.className='item';
        if(t.rarity) itemEl.classList.add(rarityClass(t.rarity));
        if(!renderFishIcon(itemEl, t.species)){
          itemEl.textContent = shortFishLabel(t.species);
        }
        cell.appendChild(itemEl);
        // Tooltip for trophy bonuses
        (function(tfish){
          var tip = buildTrophyTooltip(tfish);
          cell.addEventListener('mouseenter', function(e){ showTip(tip, e.clientX, e.clientY); });
          cell.addEventListener('mousemove', function(e){ showTip(tip, e.clientX, e.clientY); });
          cell.addEventListener('mouseleave', hideTip);
        })(t);
      }else{
        cell.classList.add('empty');
        cell.textContent = 'Empty';
        // Hint tooltip
        (function(){
          var tip='Empty Trophy Slot\nClick to assign a fish';
          cell.addEventListener('mouseenter', function(e){ showTip(tip, e.clientX, e.clientY); });
          cell.addEventListener('mousemove', function(e){ showTip(tip, e.clientX, e.clientY); });
          cell.addEventListener('mouseleave', hideTip);
        })();
      }
      cell.addEventListener('click', function(){
        var current = state.trophies[idx];
        if(current && current.species){
          var slot = firstEmptySlot();
          if(slot>=0){
            state.inventory[slot] = current;
            state.trophies[idx] = null;
            state.trophyAssignSlot = -1;
            renderInventoryPreview();
            renderInventoryFull();
            renderTrophyRoom();
            log('Returned '+current.species+' to inventory from Trophy '+(idx+1)+'.');
          }else{
            log('No free inventory slots to return this trophy fish.');
          }
          hideTip();
          return;
        }

        state.trophyAssignSlot = idx;
        if(els.inventoryModal){ els.inventoryModal.setAttribute('aria-hidden','false'); renderInventoryFull(); }
        log('Click a fish in inventory to assign to Trophy '+(idx+1)+'.');
      });
      grid.appendChild(cell);
    })(i);
  }
}

/* compendium */
function shortFishLabel(name){
  try{
    var s=String(name||'').trim();
    if(!s) return 'F';
    var parts=s.split(/\s+/);
    if(parts.length===1) return parts[0].slice(0,3).toUpperCase();
    return ((parts[0][0]||'')+(parts[1][0]||'')).toUpperCase();
  }catch(e){ return 'F'; }
}
function sortBiomeKeys(keys){
  var order = [
    'Plains','River','Hills','Barrens','Medow','Beach','Forest','Swamp','Mountains','Desert','Scrapsylvania','Glacier','Snowy Mountains','Cove','Bay','Shallow Ocean','Cliffs','Wetlands','Fish Hole','Hot Springs','Volcano','Fiery Wastes','Savannah','Oasis','Ice Wastes','Snowy Forest','Ice Shelf','Frozen Ocean','Reef','Dark Ocean','Deep Ocean','Archipelago','Kelp Forest','Fish Farm','Tropical Coast','Rainforest','Marsh'
  ];
  var orderMap = Object.create(null);
  for(var i=0;i<order.length;i++){ orderMap[order[i].toLowerCase()] = i; }
  return keys.slice().sort(function(a,b){
    var aIdx = orderMap[String(a||'').toLowerCase()];
    var bIdx = orderMap[String(b||'').toLowerCase()];
    var aHas = (aIdx !== undefined);
    var bHas = (bIdx !== undefined);
    if(aHas && bHas){ return aIdx - bIdx; }
    if(aHas) return -1;
    if(bHas) return 1;
    return String(a||'').localeCompare(String(b||''));
  });
}
function buildCompendiumTooltip(species, known){
  try{
    var lowerName = String(species||'').trim().toLowerCase();
    // If this is a junk item
    if(JUNK_LIST && JUNK_LIST.indexOf(species)>=0){
      if(!known){
        return (
          '<div class="wow-tip">'
          + '<div class="wow-title wow-r-common">???</div>'
          + '<div class="wow-line">Type: <strong>???</strong></div>'
          + '<div class="wow-line">Found In: <strong>???</strong></div>'
          + '<div class="wow-price">Sell: ???</div>'
          + '</div>'
        );
      }
      var dex = (state.fishDex||{})[species] || { maxRarity:'common' };
      var r = String(dex.maxRarity||'common').toLowerCase();
      var rCls = 'wow-r-'+r;
      return (
        '<div class="wow-tip">'
        + '<div class="wow-title '+rCls+'">'+species+'</div>'
        + '<div class="wow-line">Type: <strong>Junk</strong></div>'
        + '<div class="wow-line">Found In: <strong>All Biomes</strong></div>'
  + '<div class="wow-price">Sell: '+fmtMoney(0.05)+' – '+fmtMoney(0.50)+'</div>'
        + '</div>'
      );
    }
    var reagentMeta = lowerName ? REAGENT_META_BY_NAME[lowerName] : null;
    if(reagentMeta){
      if(!known){
        return (
          '<div class="wow-tip">'
          + '<div class="wow-title wow-r-common">???</div>'
          + '<div class="wow-line">Type: <strong>???</strong></div>'
          + '<div class="wow-line">Rarity: <strong>???</strong></div>'
          + '<div class="wow-price">Sell: ???</div>'
          + '</div>'
        );
      }
      var rarKey = String(reagentMeta.rarity||'common').toLowerCase();
      var rarCls = 'wow-r-'+rarKey;
      var priceEstimate = REAGENT_BASE_PRICE[rarKey] || 0.4;
      return (
        '<div class="wow-tip">'
        + '<div class="wow-title '+rarCls+'">'+species+'</div>'
        + '<div class="wow-line">Type: <strong>Reagent</strong></div>'
        + '<div class="wow-line">Rarity: <strong>'+cap(rarKey)+'</strong></div>'
        + '<div class="wow-price">Sell: '+fmtMoney(priceEstimate)+'</div>'
        + '</div>'
      );
    }
    if(!known){
      return (
        '<div class="wow-tip">'
        + '<div class="wow-title wow-r-common">???</div>'
        + '<div class="wow-line">Length: <strong>???</strong></div>'
        + '<div class="wow-line">Biome: <strong>???</strong></div>'
        + '<div class="wow-line">Weather: <strong>???</strong></div>'
        + '<div class="wow-line">Season: <strong>???</strong></div>'
        + '<div class="wow-line">Time: <strong>???</strong></div>'
        + '<div class="wow-price">Sell: ???</div>'
        + '</div>'
      );
    }
    var rng = lengthRangeFor(species) || [0,0];
    var mn = Math.max(0, Math.floor(rng[0]||0));
    var mx = Math.max(mn, Math.floor(rng[1]||mn));
    var biome = biomeForSpecies(species);
    var priceMin = fmtMoney(priceFromLength(mn, species));
    var priceMax = fmtMoney(priceFromLength(mx, species));
    return (
      '<div class="wow-tip">'
      + '<div class="wow-title wow-r-common">'+species+'</div>'
  + '<div class="wow-line">Length: <strong>'+mn+' – '+mx+' cm</strong></div>'
      + '<div class="wow-line">Biome: <strong>'+biome+'</strong></div>'
      + '<div class="wow-line">Weather: <strong>Any</strong></div>'
      + '<div class="wow-line">Season: <strong>Any</strong></div>'
      + '<div class="wow-line">Time: <strong>Any</strong></div>'
  + '<div class="wow-price">Sell: '+priceMin+' – '+priceMax+'</div>'
      + '</div>'
    );
  }catch(e){
    return String(species||'Fish');
  }
}
function renderCompendium(){
  var root = els.compendiumBody; if(!root) return;
  root.innerHTML='';
  var keys = sortBiomeKeys(Object.keys(FISH_BY_BIOME||{}));
  var perPage = 6;
  var reagentPage = (REAGENT_LIST && REAGENT_LIST.length) ? 1 : 0;
  var totalPages = Math.max(1, Math.ceil(keys.length/perPage) + reagentPage);
  if(state.compendiumPage >= totalPages) state.compendiumPage = totalPages - 1;
  if(state.compendiumPage < 0) state.compendiumPage = 0;
  var start = state.compendiumPage * perPage;
  var slice = keys.slice(start, start+perPage);
  slice.forEach(function(biome){
  var arr = Array.isArray(FISH_BY_BIOME[biome]) ? FISH_BY_BIOME[biome] : [];
    var section = document.createElement('div'); section.className='comp-section';
    var title = document.createElement('div'); title.className='comp-biome-title'; title.innerHTML = '<strong>'+biome+'</strong>';
    var grid = document.createElement('div'); grid.className='comp-grid';
    // Build unique species list for this biome
    var names=[]; var seen={};
    for(var jj=0;jj<arr.length;jj++){
      var nm = (arr[jj] && (arr[jj].name||arr[jj].species||arr[jj])) || null;
      if(nm && !seen[nm]){ seen[nm]=1; names.push(nm); }
    }
    var cols = 7;
    // Render all species; do not pad final row with empties
    for(var j=0;j<names.length;j++){
      var spec = names[j];
      var cell = document.createElement('div'); cell.className = 'comp-cell';
      var dex = state.fishDex[spec];
      var known = !!dex;
      if(known){
        var itEl = document.createElement('div');
        itEl.className = 'item';
        if(dex.maxRarity){ try{ itEl.classList.add(rarityClass(dex.maxRarity)); }catch(_){} }
        var meta = fishMeta(spec);
        var displayItem = { type:'fish', species: spec };
        if(meta && meta.icon){ displayItem.icon = meta.icon; }
        if(!applyItemIcon(itEl, displayItem)){
          itEl.textContent = shortFishLabel(spec);
        }
        cell.appendChild(itEl);
      }else{
        cell.classList.add('unknown');
        cell.textContent = '???';
      }
      (function(t){
        cell.addEventListener('mouseenter', function(e){ showTip(t, e.clientX, e.clientY); });
        cell.addEventListener('mousemove', function(e){ showTip(t, e.clientX, e.clientY); });
      })(buildCompendiumTooltip(spec, known));
      cell.addEventListener('mouseleave', hideTip);
      grid.appendChild(cell);
    }
    // Progress line: show current tier being tracked for this biome
    var tiers = ['common','uncommon','rare','epic','legendary'];
    function countAtLeast(tier){ var need = rarityIndex(tier); var cnt=0; for(var ii=0; ii<names.length; ii++){ var d=state.fishDex[names[ii]]; if(d && rarityIndex(d.maxRarity||'common') >= need) cnt++; } return cnt; }
    var total = names.length; var stage=0; while(stage < tiers.length-1){ var cAll = countAtLeast(tiers[stage]); if(cAll < total) break; stage++; }
    var c = countAtLeast(tiers[stage]);
    var prog=document.createElement('div'); prog.className='comp-progress';
    if(total>0){
      if(stage===0){
        prog.textContent = c + ' / ' + total;
        prog.style.color = 'var(--text)'; // plain text for common tier
      }else{
        prog.textContent = c + ' / ' + total + ' (' + tiers[stage] + ')';
        try{ prog.classList.add(rarityClass(tiers[stage])); }catch(_){ }
      }
    }else{
      prog.textContent = 'No species';
    }
    section.appendChild(title);
    section.appendChild(grid);
    section.appendChild(prog);
    root.appendChild(section);
  });
  // Append Junk section at the very end of the compendium
  var finalPage = totalPages - 1;
  if(state.compendiumPage === finalPage && JUNK_LIST && JUNK_LIST.length){
    var section = document.createElement('div'); section.className='comp-section';
    var title = document.createElement('div'); title.className='comp-biome-title'; title.innerHTML = '<strong>Junk</strong>';
    var grid = document.createElement('div'); grid.className='comp-grid';
    var names=JUNK_LIST.slice();
    for(var j=0;j<names.length;j++){
      var spec = names[j];
      var cell = document.createElement('div'); cell.className = 'comp-cell';
      var dex = state.fishDex[spec];
      var known = !!dex;
      if(known){
        var itEl=document.createElement('div'); itEl.className='item';
        if(dex.maxRarity){ try{ itEl.classList.add(rarityClass(dex.maxRarity)); }catch(_){} }
        var junkMeta = JUNK_META_BY_NAME[String(spec||'').trim().toLowerCase()] || null;
        var displayItem = { type:'junk', name: spec };
        if(junkMeta && junkMeta.icon){ displayItem.icon = junkMeta.icon; }
        if(!applyItemIcon(itEl, displayItem)){
          itEl.textContent=shortFishLabel(spec);
        }
        cell.appendChild(itEl);
      } else {
        cell.classList.add('unknown'); cell.textContent='???';
      }
      (function(t){ cell.addEventListener('mouseenter', function(e){ showTip(t, e.clientX, e.clientY); }); cell.addEventListener('mousemove', function(e){ showTip(t, e.clientX, e.clientY); }); })(buildCompendiumTooltip(spec, known));
      cell.addEventListener('mouseleave', hideTip);
      grid.appendChild(cell);
    }
    // Progress for Junk (common tier)
    var total=names.length, c=0; for(var ii=0;ii<names.length;ii++){ if(state.fishDex[names[ii]]) c++; }
    var prog=document.createElement('div'); prog.className='comp-progress'; prog.textContent = c + ' / ' + total;
    section.appendChild(title); section.appendChild(grid); section.appendChild(prog); root.appendChild(section);
  }
  if(state.compendiumPage === finalPage && REAGENT_LIST && REAGENT_LIST.length){
    var reagSection = document.createElement('div'); reagSection.className='comp-section';
    var reagTitle = document.createElement('div'); reagTitle.className='comp-biome-title'; reagTitle.innerHTML = '<strong>Reagents</strong>';
    var reagGrid = document.createElement('div'); reagGrid.className='comp-grid';
    for(var rIdx=0; rIdx<REAGENT_LIST.length; rIdx++){
      var reagentEntry = REAGENT_LIST[rIdx] || {};
      var specName = reagentEntry.name || ('Reagent '+(rIdx+1));
      var cell = document.createElement('div'); cell.className='comp-cell';
      var dex = state.fishDex[specName];
      var known = !!dex;
      if(known){
        var itemEl = document.createElement('div'); itemEl.className='item';
        if(dex.maxRarity){ try{ itemEl.classList.add(rarityClass(dex.maxRarity)); }catch(_){} }
        var displayItem = { type:'reagent', name: specName, rarity: (reagentEntry.rarity||'common') };
        if(reagentEntry.icon){ displayItem.icon = reagentEntry.icon; }
        if(!applyItemIcon(itemEl, displayItem)){
          itemEl.textContent = shortFishLabel(specName);
        }
        cell.appendChild(itemEl);
      }else{
        cell.classList.add('unknown');
        cell.textContent = '???';
      }
      (function(t){
        cell.addEventListener('mouseenter', function(e){ showTip(t, e.clientX, e.clientY); });
        cell.addEventListener('mousemove', function(e){ showTip(t, e.clientX, e.clientY); });
      })(buildCompendiumTooltip(specName, known));
      cell.addEventListener('mouseleave', hideTip);
      reagGrid.appendChild(cell);
    }
    var totalReagents = REAGENT_LIST.length;
    var knownReagents = 0;
    for(var rr=0; rr<REAGENT_LIST.length; rr++){ if(state.fishDex[REAGENT_LIST[rr].name]) knownReagents++; }
    var reagProg = document.createElement('div'); reagProg.className='comp-progress'; reagProg.textContent = knownReagents + ' / ' + totalReagents;
    reagSection.appendChild(reagTitle);
    reagSection.appendChild(reagGrid);
    reagSection.appendChild(reagProg);
    root.appendChild(reagSection);
  }
  if(els.compPageLabel){ els.compPageLabel.textContent = 'Page '+(state.compendiumPage+1)+' / '+totalPages; }
}

/* wiring */
function isOverlayOpen(el){ return !!(el && el.getAttribute && el.getAttribute('aria-hidden') !== 'true'); }
function closeAllOverlays(){
  try{
    if(isOverlayOpen(els.inventoryModal)) closeInventoryModal();
    if(isOverlayOpen(els.compendiumModal)) els.compendiumModal.setAttribute('aria-hidden','true');
    if(isOverlayOpen(els.shopModal)) closeShopModal();
    if(isOverlayOpen(els.talentModal)) els.talentModal.setAttribute('aria-hidden','true');
    if(isOverlayOpen(els.settingsModal)) closeSettingsModal();
    if(isOverlayOpen(els.challengesModal)) els.challengesModal.setAttribute('aria-hidden','true');
    if(isOverlayOpen(els.achievementsModal)) closeAchievementsModal();
    hideTip();
  }catch(_){}
}
function wireEvents(){
  if(els.openShop) els.openShop.addEventListener('click', function(){ openShopModal(true); });
  // Alchemy wiring
  if(els.openAlchemy) els.openAlchemy.addEventListener('click', function(){
    try{
      renderAlchemy();
      var t = document.getElementById('alcSlots');
      if(t && t.scrollIntoView){ t.scrollIntoView({ behavior:'smooth', block:'center' }); }
    }catch(_){ renderAlchemy(); }
  });
  if(els.closeAlchemy) els.closeAlchemy.addEventListener('click', function(){ if(els.alchemyModal){ els.alchemyModal.setAttribute('aria-hidden','true'); } });
  if(els.alcClear) els.alcClear.addEventListener('click', function(){ state.alchemySel = []; renderAlchemy(); });
  if(els.alcBrew) els.alcBrew.addEventListener('click', brewAlchemy);
  if(els.junkRecyclerClaim) els.junkRecyclerClaim.addEventListener('click', claimRecyclerRewards);
  if(els.invRecyclerSend) els.invRecyclerSend.addEventListener('click', sendSelectedJunkToRecycler);
  if(els.closeShop) els.closeShop.addEventListener('click', closeShopModal);
  if(els.shopPrev) els.shopPrev.addEventListener('click', function(){ state.shopPage=Math.max(0,state.shopPage-1); renderShop(); });
  if(els.shopNext) els.shopNext.addEventListener('click', function(){ state.shopPage+=1; renderShop(); });
  if(els.shopHidePurchased) els.shopHidePurchased.addEventListener('change', function(e){ state.shopHidePurchased = !!e.target.checked; state.shopPage=0; renderShop(); });

  if(els.openAchievements) els.openAchievements.addEventListener('click', openAchievementsModal);
  if(els.closeAchievements) els.closeAchievements.addEventListener('click', closeAchievementsModal);
  if(els.achievementsPrev) els.achievementsPrev.addEventListener('click', function(){ changeAchievementsPage(-1); });
  if(els.achievementsNext) els.achievementsNext.addEventListener('click', function(){ changeAchievementsPage(1); });

  if(els.tabExp) els.tabExp.addEventListener('click', function(){
    setShopTab('exp');
  });
  if(els.tabMoney) els.tabMoney.addEventListener('click', function(){
    setShopTab('money');
  });
  if(els.tabQuest) els.tabQuest.addEventListener('click', function(){
    setShopTab('quest');
  });

  if(els.openTalents) els.openTalents.addEventListener('click', function(){ if(els.talentModal) els.talentModal.setAttribute('aria-hidden','false'); wireTalentCanvas(); drawTalentTree(); });
  if(els.closeTalents) els.closeTalents.addEventListener('click', function(){ if(els.talentModal) els.talentModal.setAttribute('aria-hidden','true'); hideTip(); });

  if(els.openInventoryBtn) els.openInventoryBtn.addEventListener('click', openInventory);
  if(els.closeInv) els.closeInv.addEventListener('click', closeInventoryModal);
  if(els.sellAllPreview) els.sellAllPreview.addEventListener('click', sellAllFish);
  if(els.sellAllModal) els.sellAllModal.addEventListener('click', sellAllFish);
  if(els.btnSettings) els.btnSettings.addEventListener('click', openSettings);
  if(els.closeSettings) els.closeSettings.addEventListener('click', closeSettingsModal);

  // compendium
  if(els.openCompendium) els.openCompendium.addEventListener('click', function(){ if(els.compendiumModal) els.compendiumModal.setAttribute('aria-hidden','false'); renderCompendium(); });
  if(els.closeCompendium) els.closeCompendium.addEventListener('click', function(){ if(els.compendiumModal) els.compendiumModal.setAttribute('aria-hidden','true'); });
  if(els.compPrev) els.compPrev.addEventListener('click', function(){ state.compendiumPage = Math.max(0, state.compendiumPage-1); renderCompendium(); });
  if(els.compNext) els.compNext.addEventListener('click', function(){ var keys = sortBiomeKeys(Object.keys(FISH_BY_BIOME||{})); var max = Math.max(1, Math.ceil(keys.length/6)); state.compendiumPage = Math.min(max-1, state.compendiumPage+1); renderCompendium(); });

  // recipes
  if(els.openRecipes) els.openRecipes.addEventListener('click', function(){ if(els.recipesModal){ els.recipesModal.setAttribute('aria-hidden','false'); renderRecipes(); } });
  if(els.closeRecipes) els.closeRecipes.addEventListener('click', function(){ if(els.recipesModal){ els.recipesModal.setAttribute('aria-hidden','true'); } });

  // darby
  var enterBtn = document.getElementById('enterDarby');
  if(enterBtn){ enterBtn.addEventListener('click', function(){ openDarby(); }); }
  var cdb = document.getElementById('closeDarby');
  if(cdb){ cdb.addEventListener('click', function(){ closeDarby(true); }); }

  // trophy room
  if(els.toggleAutoCast) els.toggleAutoCast.addEventListener('change', function(e){ if(!state.autoCast){ updateSettingsUI(); return; } state.autoCastOn = !!e.target.checked; });
  if(els.toggleAutoReel) els.toggleAutoReel.addEventListener('change', function(e){ if(!state.autoReel){ updateSettingsUI(); return; } state.autoReelOn = !!e.target.checked; });

  if(els.toggleAutoCast2) els.toggleAutoCast2.addEventListener('change', function(e){ if(!state.autoCast || !state.hasRod2){ updateSettingsUI(); return; } state.autoCastOn2 = !!e.target.checked; });
  if(els.toggleAutoReel2) els.toggleAutoReel2.addEventListener('change', function(e){ if(!state.autoReel || !state.hasRod2){ updateSettingsUI(); return; } state.autoReelOn2 = !!e.target.checked; });


  if(els.invPrev) els.invPrev.addEventListener('click', function(){ changeInvPage(-1); });
  if(els.invNext) els.invNext.addEventListener('click', function(){ changeInvPage(1); });

  if(els.btnNewPond) els.btnNewPond.addEventListener('click', onNewPond);
  if(els.btnChallenges) els.btnChallenges.addEventListener('click', function(){ openChallengesModal(); });
  if(els.closeChallenges) els.closeChallenges.addEventListener('click', function(){ closeChallengesModal(); });

  // Pond/Map subtabs
  if(els.subtabPond) els.subtabPond.addEventListener('click', function(){ setPondSubtab('pond'); });
  if(els.subtabMap) els.subtabMap.addEventListener('click', function(){ setPondSubtab('map'); });
  if(els.subtabAlchemy) els.subtabAlchemy.addEventListener('click', function(){ setPondSubtab('alchemy'); renderAlchemy(); });

  // global hotkeys
  document.addEventListener('keydown', function(e){
    try{
      var t = e.target || document.body;
      var tag = (t.tagName||'').toLowerCase();
      if(tag==='input' || tag==='textarea' || t.isContentEditable) return;
      if(e.ctrlKey || e.metaKey || e.altKey) return;

      var key = (e.key||'').toLowerCase();
      // Pond/Map toggle
      if(key==='p'){ setPondSubtab('pond'); e.preventDefault(); return; }
      if(key==='m'){ setPondSubtab('map'); e.preventDefault(); return; }
      // Inventory (toggle)
      if(key==='i'){
        if(isOverlayOpen(els.inventoryModal)) closeInventoryModal();
        else { closeAllOverlays(); openInventory(); }
        e.preventDefault(); return;
      }
      // Compendium (toggle)
      if(key==='c'){
        if(isOverlayOpen(els.compendiumModal)){
          els.compendiumModal.setAttribute('aria-hidden','true');
        }else if(els.compendiumModal){
          closeAllOverlays();
          els.compendiumModal.setAttribute('aria-hidden','false'); renderCompendium();
        }
        e.preventDefault(); return;
      }
      // Shop (toggle)
      if(key==='s'){
        if(isOverlayOpen(els.shopModal)) closeShopModal();
        else { closeAllOverlays(); openShopModal(true); }
        e.preventDefault(); return;
      }
      // Talents (toggle)
      if(key==='t'){
        if(isOverlayOpen(els.talentModal)){
          els.talentModal.setAttribute('aria-hidden','true'); hideTip();
        }else if(els.talentModal){
          closeAllOverlays();
          els.talentModal.setAttribute('aria-hidden','false'); wireTalentCanvas(); drawTalentTree();
        }
        e.preventDefault(); return;
      }
      // Achievements (toggle)
      if(key==='a'){
        if(isOverlayOpen(els.achievementsModal)){
          closeAchievementsModal();
        }else if(els.achievementsModal){
          openAchievementsModal();
        }
        e.preventDefault(); return;
      }

      // Shop tab switching with Shift + 1..3 while shop is open
      if(e.shiftKey && els.shopModal && els.shopModal.getAttribute('aria-hidden') !== 'true'){
        var code = e.code || '';
        if(code==='Digit1'){ setShopTab('exp'); e.preventDefault(); return; }
        if(code==='Digit2'){ setShopTab('money'); e.preventDefault(); return; }
        if(code==='Digit3'){ setShopTab('quest'); e.preventDefault(); return; }
      }
    }catch(_){}
  });

  if(els.action) els.action.addEventListener('click', function(){
    var curBiome = (state.currentBiome||'').toLowerCase();
    if(state.phase==='idle'){
      if(curBiome === 'dark ocean' && hasInsanityFish()){
        showHungryWaterMenu();
        return;
      }
      startCast(true);
      return;
    }
    if(state.phase==='casting'){ nudgeCastingSpeed(); return; }
    if(state.phase==='window'){
      if(state.reelGame){
        var p = state.reelGame.pos;
        var ok = (p >= state.reelGame.zoneStart && p <= state.reelGame.zoneEnd);
        clearReelGame();
        if(ok){ reel(); } else { miss(); }
      }else{
        reel();
      }
      return;
    }
  });
  if(els.action2) els.action2.addEventListener('click', function(){
    if(!state.hasRod2){ return; }
    if(state.phase2==='idle'){ startCast2(true); return; }
    if(state.phase2==='casting'){ nudgeCastingSpeed2(); return; }
    if(state.phase2==='window'){
      if(state.reelGame2){
        var p = state.reelGame2.pos;
        var ok = (p >= state.reelGame2.zoneStart && p <= state.reelGame2.zoneEnd);
        clearReelGame2();
        if(ok){ reel2(); } else { miss2(); }
      }else{
        reel2();
      }
      return;
    }
  });

  // Sidebar panels summary click toggle
  document.querySelectorAll('.drawer-panel details.panel > summary').forEach(function(sum){
    sum.style.cursor='pointer';
    sum.addEventListener('click', function(e){
      e.preventDefault();
      var d = sum.parentNode;
      d.open = !d.open;
    });
  });

  if(els.infoFab) els.infoFab.addEventListener('click', function(){ els.infoPanel.classList.add('open'); els.infoPanel.setAttribute('aria-hidden','false'); els.infoFab.style.display='none'; });
  if(els.closeInfo) els.closeInfo.addEventListener('click', function(){ els.infoPanel.classList.remove('open'); els.infoPanel.setAttribute('aria-hidden','true'); els.infoFab.style.display='flex'; });

  if(els.chatSend) els.chatSend.addEventListener('click', sendChat);
  if(els.chatInput){
    els.chatInput.addEventListener('keydown', function(e){ if(e.key==='Enter'){ e.preventDefault(); sendChat(); } });
  }

  // confirm modal base wiring
  if(els.confirmCancel) els.confirmCancel.addEventListener('click', function(){
    closeConfirm();
    var fn = window._confirmCancelAction;
    window._confirmCancelAction = null;
    if(typeof fn === 'function'){
      try{ fn(); }catch(_){ }
    }
  });

  // rod settings gear + menus
  function toggleMenu(menu){ if(!menu) return; menu.classList.toggle('open'); }
  function stop(e){ if(e){ e.stopPropagation(); e.preventDefault(); } }
  if(els.gear1) els.gear1.addEventListener('click', function(e){ stop(e); toggleMenu(els.rodMenu1); });
  if(els.gear2) els.gear2.addEventListener('click', function(e){ stop(e); toggleMenu(els.rodMenu2); });
  if(els.rod1AutoCast) els.rod1AutoCast.addEventListener('change', function(e){ state.autoCastOn = !!e.target.checked; updateSettingsUI(); });
  if(els.rod1AutoReel) els.rod1AutoReel.addEventListener('change', function(e){ state.autoReelOn = !!e.target.checked; updateSettingsUI(); });
  if(els.rod2AutoCast) els.rod2AutoCast.addEventListener('change', function(e){ state.autoCastOn2 = !!e.target.checked; updateSettingsUI(); });
  if(els.rod2AutoReel) els.rod2AutoReel.addEventListener('change', function(e){ state.autoReelOn2 = !!e.target.checked; updateSettingsUI(); });

  window.addEventListener('resize', function(){ drawPond(false); });
  document.addEventListener('scroll', hideTip, true);
  document.addEventListener('click', function(){ hideTip(); }, true);
}

/* chat commands */
function sendChat(){
  if(!els.chatInput) return;
  var text = (els.chatInput.value||'').trim();
  if(!text) return;

  var lower = text.toLowerCase();

  if(lower === '/help'){
    log('Commands:');
    log('/give <amount>  add money');
    log('/givexp <amount>  add EXP');
    log('/giveqt <amount>  add Quest Tokens');
    log('/giveticket  add a Fishing Darby Ticket');
    log('/givefish <species> [rarity] [length]  give a specific fish');
    log('/season spring|summer|autumn|winter');
    log('/weather sunny|rain|thunder|snow');
    log('/time dawn|day|dusk|night');
    log('/daylen <minutes>');
    log('/setpondhealth <percent>  set pond health');
    log('/setch2 <0-5>  set Challenge 2 completions');
    log('/skipday  advance one day');
    log('/world  show current world');
  }
  else if(lower.startsWith('/giveqt')){
    var partsQ = text.split(/\s+/);
    var amtQ = parseFloat(partsQ[1]); if(isFinite(amtQ)&&amtQ>0){ state.qt += amtQ; updateQtUI(); log('Added '+amtQ+' QT via /giveqt'); } else { log('Usage: /giveqt 3'); }
  }
  else if(lower.startsWith('/givexp')){
    var partsX = text.split(/\s+/);
    if(partsX.length>=2){
      var amtX = parseFloat(partsX[1].replace(/[^0-9.\-]/g,''));
      if(isFinite(amtX) && amtX>0){
        state.exp += amtX;
        log('Added '+amtX+' EXP via /givexp');
        updateExpUI();
      }else{
        log('Usage: /givexp 10');
      }
    }else{
      log('Usage: /givexp 10');
    }
  }
  else if(lower.startsWith('/give ')){
    var parts = text.split(/\s+/);
    if(parts.length>=2){
      var amt = parseFloat(parts[1].replace(/[^0-9.\-]/g,''));
      if(isFinite(amt) && amt>0){
        state.money += amt;
        log('Added '+fmtMoney(amt)+' via /give');
        updateMoneyUI();
      }else{
        log('Usage: /give 1000');
      }
    }else{
      log('Usage: /give 1000');
    }
  }
  else if(lower.startsWith('/giveticket')){
    try{
      var ok = addToInventory({ type:'ticket', name:'Fishing Darby Ticket', rarity:'rare', price:0 });
      if(!ok){ var slot = firstEmptySlot(); if(slot>=0){ state.inventory[slot] = { type:'ticket', name:'Fishing Darby Ticket', rarity:'rare', price:0 }; ok=true; } }
      if(ok){ log('Added Fishing Darby Ticket via /giveticket'); renderAll(); }
      else{ log('No space for ticket.'); }
    }catch(_){ log('Failed to give ticket.'); }
  }
  else if(lower.startsWith('/season')){
    var name = text.split(/\s+/)[1]||''; setSeasonByName(name);
  }
  else if(lower.startsWith('/weather')){
    var w = text.split(/\s+/)[1]||''; setWeatherByName(w);
  }
  else if(lower.startsWith('/time')){
    var t = text.split(/\s+/)[1]||''; setTimePhaseByName(t);
  }
  else if(lower.startsWith('/daylen')){
    var arg = text.split(/\s+/)[1]||''; var mins = parseFloat(arg);
    if(isFinite(mins) && mins>0.1){ world.dayLengthMs = Math.round(mins*60*1000); world.dayStartMs = now(); log('Set day length to '+mins+' minute(s). Day restarted.'); updateWorldUI(); }
    else{ log('Usage: /daylen <minutes>'); }
  }
  else if(lower.startsWith('/setch2')){
    var partsCh2 = text.split(/\s+/);
    if(partsCh2.length>=2){
      var raw = parseInt(partsCh2[1], 10);
      if(isFinite(raw)){
        var max = (state.challenge2MaxCompletions|0) || 5;
        var val = Math.max(0, Math.min(max, raw|0));
        state.challenge2Completions = val;
        try{ renderChallenges(); }catch(_){ }
        var tier = Math.max(0, Math.min(4, val));
        log('Challenge 2 completions set to '+val+' / '+max+'. Junk rarity unlocked up to '+cap(RARITY_ORDER[tier])+'.');
      }else{
        log('Usage: /setch2 3');
      }
    }else{
      log('Usage: /setch2 3');
    }
  }
  else if(lower.startsWith('/setpondhealth')){
    var partsH = text.split(/\s+/);
    if(partsH.length>=2){
      var pctRaw = partsH[1].replace(/[^0-9.\-]/g,'');
      var pct = parseFloat(pctRaw);
      if(isFinite(pct)){
        var target = clamp(pct, 0, 100);
        var delta = target - state.pondHealth;
        changePondHealth(delta);
        renderAll();
        log('Set pond health to '+Math.round(state.pondHealth)+'%');
      }else{
        log('Usage: /setpondhealth 75');
      }
    }else{
      log('Usage: /setpondhealth 75');
    }
  }
  else if(lower.startsWith('/skipday')){
    advanceDay(1, true);
  }
  else if(lower.startsWith('/givefish')){
    var parts = text.split(/\s+/);
    if(parts.length >= 2) {
      var species = parts[1];
      var rarity = parts[2] || 'common';
      var lengthCm = parseInt(parts[3], 10) || 10;

      // Validate rarity
      if (!RARITY_ORDER.includes(rarity.toLowerCase())) {
        log('Invalid rarity. Use: common, uncommon, rare, epic, or legendary');
        return;
      }

      var fish = {
        type: 'fish',
        species: species,
        rarity: rarity.toLowerCase(),
        lengthCm: lengthCm,
        price: priceFromLength(lengthCm, species)
      };

      if(addToInventory(fish)) {
        log('Added ' + fish.species + ' (' + fish.lengthCm + ' cm, ' + cap(fish.rarity) + ') to inventory');
        recordFishDiscovery(fish.species, fish.rarity);
        renderAll();
      } else {
        log('No space in inventory');
      }
    } else {
      log('Usage: /givefish <species> [rarity] [length]');
      log('Example: /givefish Bluegill rare 25');
    }
  }
  else if(lower.startsWith('/world')){
    log('Season: '+SEASONS[world.seasonIdx]+'  Day '+world.dayOfSeason+'/28  Weather: '+world.weather+'  Time: '+world.timePhase);
  }
  els.chatInput.value='';
  els.chatInput.focus();
}

/* world helpers */
function setSeasonByName(name){
  if(!name){ log('Usage: /season spring|summer|autumn|winter'); return; }
  var n = name.toLowerCase();
  var idx = SEASONS.map(function(s){return s.toLowerCase();}).indexOf(n);
  if(idx<0){ log('Unknown season: '+name); return; }
  world.seasonIdx = idx;
  world.weather = pickWeatherFor(SEASONS[world.seasonIdx]);
  log('Season set to '+SEASONS[idx]+'. Weather rolled: '+world.weather);
  updateWorldUI();
}
function setWeatherByName(w){
  if(!w){ log('Usage: /weather sunny|rain|thunder|snow'); return; }
  var key = w.toLowerCase();
  var season = SEASONS[world.seasonIdx];
  if(key==='snow' && season!=='Winter'){ log('Snow only in Winter; forcing Winter for test.'); world.seasonIdx = 3; }
  var pretty = WEATHER.find(function(x){return x.toLowerCase()===key;});
  if(!pretty){ log('Unknown weather: '+w); return; }
  world.weather = pretty;
  log('Weather set to '+world.weather);
  updateWorldUI();
}
function setTimePhaseByName(t){
  if(!t){ log('Usage: /time dawn|day|dusk|night'); return; }
  var key = t.toLowerCase();
  var pretty = TIMES.find(function(x){return x.toLowerCase()===key;});
  if(!pretty){ log('Unknown time: '+t); return; }
  world.timePhase = pretty;
  var startFrac = phaseStartFrac(pretty);
  world.dayStartMs = now() - startFrac * world.dayLengthMs;
  log('Time set to '+world.timePhase);
  updateWorldUI();
}

/* Darby Ticket use */
function useDarbyTicket(idx, it){
  try{
    log('Used '+(it && it.name ? it.name : 'Fishing Darby Ticket')+'. Entering the Fishing Darby.');
    // Delegate consumption + open to openDarby (handles both button and direct use)
    openDarby();
  }catch(_){ }
}

/* pond health controls */
function updatePondControls(){
  var show = (state.pondHealth <= 25);
  var b1 = $('btnNewPond');
  var b2 = $('btnChallenges');
  if(b1) b1.style.display = show ? '' : 'none';
  if(b2) b2.style.display = show ? '' : 'none';
}
function changePondHealth(delta){ state.pondHealth = clamp(state.pondHealth + delta, 0, 100); drawPond(false); }

function updatePondSummaryUI(){
  var ps = document.getElementById('pondSummary');
  if(!ps) return;
  var biomeName = state.currentBiome || 'Plains';
  var meta = getBiomeMeta(biomeName);
  var tag = pickString(meta && meta.tag);
  ps.textContent = biomeName + ' Pond';
  if(tag){
    var badge = document.createElement('span');
    badge.className = 'biome-tag';
    badge.textContent = tag;
    ps.appendChild(badge);
  }
}

/* pond/map subtabs */
function setPondSubtab(which){
  var showPond = (which === 'pond');
  var showMap = (which === 'map');
  var showAlchemy = (which === 'alchemy');
  if(els.subtabPond){ els.subtabPond.classList.toggle('is-active', showPond); els.subtabPond.setAttribute('aria-selected', showPond ? 'true' : 'false'); }
  if(els.subtabMap){ els.subtabMap.classList.toggle('is-active', showMap); els.subtabMap.setAttribute('aria-selected', showMap ? 'true' : 'false'); }
  if(els.subtabAlchemy){ els.subtabAlchemy.classList.toggle('is-active', showAlchemy); els.subtabAlchemy.setAttribute('aria-selected', showAlchemy ? 'true' : 'false'); }
  if(els.pondView) els.pondView.hidden = !showPond;
  if(els.mapView) els.mapView.hidden = !showMap;
  if(els.alchemyView) els.alchemyView.hidden = !showAlchemy;
  if(showPond){ setTimeout(function(){ drawPond(false); }, 0); }
}

/* init + render */
function renderAll(){
  renderInventoryPreview();
  renderInventoryFull();
  renderEquipment();
  renderTrash();
  updateStatsUI();
  updateXPUI();
  updateMoneyUI();
  updateExpUI();
  updateQtUI();
  updateDCUI();
  updateTalentUI();
  renderQuests();
  updateWorldUI();
  var curBiome = (state.currentBiome||'').toLowerCase();
  if(curBiome === 'fish farm') {
    renderFishFarmEmbedded();
  } else {
    updateFishFarmButton();
  }
  renderTrophyRoom();
  renderAlchemy();
  if(typeof isOverlayOpen === 'function' && isOverlayOpen(els.achievementsModal)){
    renderAchievements();
  }
  // Darby entry button
  try{
    var wrap = document.getElementById('darbyEnterWrap');
    if(wrap){ wrap.style.display = (hasDarbyTicket()>=0 ? '' : 'none'); }
  }catch(_){ }

  // Refresh idle labels whenever we're in an idle phase so biome messaging stays accurate.
  if(state.phase === 'idle'){ setIdleLabel(els.action); }
  if(state.hasRod2 && state.phase2 === 'idle'){ setIdleLabel(els.action2); }
  updatePondSummaryUI();
}

function renderFishFarmEmbedded(){
  ensureCatchPanelStructure();
  if(els.catchPanelSummary) els.catchPanelSummary.textContent = 'Fish Farm';
  if(els.catchPanelDefaultWrap) els.catchPanelDefaultWrap.style.display = 'none';
  if(els.fishFarmEmbedWrap){
    els.fishFarmEmbedWrap.style.display = 'block';
    renderFishFarm();
  }
}
function cacheEls(){
  try{
    if(cacheEls._proxied) return;
    cacheEls._proxied = true;
    var base = els || {};
    function resolve(prop){
      if(typeof prop !== 'string' || !prop) return null;
      var el = document.getElementById(prop);
      if(el) return el;
      if(prop.toLowerCase() !== prop){
        var kebab = prop.replace(/([A-Z])/g, function(match){ return '-' + match.toLowerCase(); });
        if(kebab && kebab.charAt(0)==='-'){ kebab = kebab.slice(1); }
        if(kebab){
          el = document.getElementById(kebab);
          if(el) return el;
        }
      }
      return null;
    }
    window.els = els = new Proxy(base, {
      get: function(target, prop){
        if(typeof prop === 'symbol'){ return target[prop]; }
        if(prop === '__isProxy'){ return true; }
        if(Object.prototype.hasOwnProperty.call(target, prop)){ return target[prop]; }
        var found = resolve(prop);
        if(found !== null && found !== undefined){
          target[prop] = found;
          return found;
        }
        return null;
      },
      set: function(target, prop, value){
        target[prop] = value;
        return true;
      }
    });
  }catch(_){ }
}
async function init(){
  cacheEls();

  if(els.action){
    disable(els.action);
    setLabel(els.action, 'Loading fish data...');
  }

  try{
    await ensureFishTablesLoaded();
  }catch(err){
    console.error('Failed to prepare fish tables', err);
  }

  try{
    await ensureMapDataLoaded();
  }catch(err){
    console.error('Failed to prepare map data', err);
  }

  ensureBiomeAliases();
  ensureRing4Fish();
  seedFishLens();

  if(els.action){
    enable(els.action);
    setIdleLabel(els.action);
  }
  if(els.rod2Wrap){ els.rod2Wrap.style.display = state.hasRod2 ? 'block' : 'none'; }
  if(els.action2){
    if(state.hasRod2){
      setIdleLabel(els.action2);
    }else{
      setLabel(els.action2,'Rod 2: Locked');
    }
  }

  if(els.pondCanvas){
    var show=function(e){ showTip('Pond: '+Math.round(state.pondHealth)+'%', e.clientX, e.clientY); };
    els.pondCanvas.addEventListener('mouseenter', show);
    els.pondCanvas.addEventListener('mousemove', show);
    els.pondCanvas.addEventListener('mouseleave', hideTip);
  }
  wireEvents();
  drawPond(true);
  initWorld();
  renderMap();
  ensureAchievementsState();
  applyTalentEffects();
  setPondSubtab('pond');
  updatePondSummaryUI();

  // quests init
  state.quests.nextGrantAt = now() + 24*60*60*1000;
  ensureQuestSlots();

  renderAll();
}

function startGame(){
  init().catch(function(err){ console.error('Game init failed', err); });
}

if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', startGame, { once:true });
}else{
  startGame();
}





















































function openDarby(){
  try{
    if(state.darbyActive) return;
    var idx = hasDarbyTicket();
    if(idx<0){ log('You need a Fishing Darby Ticket to enter.'); return; }
    // Consume (if not already used)
    if(state.inventory[idx]){ state.inventory[idx]=null; }
    state.darbyActive = true; state.darbyEndsAt = now() + DARBY_DURATION_MS; state.darbyList = [];
    if(els.darbyModal) els.darbyModal.setAttribute('aria-hidden','false');
    // Clear any previous catches from the UI immediately
    renderDarbyCatches();
    renderDarby();
    startDarbyReel();
  }catch(_){ }
}
function closeDarby(cancel){
  try{
    if(els.darbyModal) els.darbyModal.setAttribute('aria-hidden','true');
    if(state._darbyRaf){ cancelAnimationFrame(state._darbyRaf); state._darbyRaf=0; }
    state.darbyGame=null; state.darbyActive=false;
    var btn = document.getElementById('darbyAction');
    if(btn){ btn.classList.remove('is-reelgame'); btn.innerHTML = '<span class="label">Reel</span>'; }
    // Clear catches grid so next open starts fresh visually
    try{ var root=document.getElementById('darbyCatchGrid'); if(root) root.innerHTML=''; }catch(_){ }
    if(!cancel){
      // tallied on end; nothing here
    }
  }catch(_){ }
}
function addDarbyFish(){
  var n = rint(1,16);
  var name = 'Fishing Darby Fish '+n;
  // Each fish can appear at any rarity, using the same weighted distribution as normal fish
  var rar = weightedRarity();
  state.darbyList.push({ name:name, rarity: rar });
  try{ recordFishDiscovery(name, rar); }catch(_){ }
  renderDarbyCatches();
}
function renderDarbyCatches(){
  try{
    var root = document.getElementById('darbyCatchGrid'); if(!root) return;
    root.innerHTML='';
    var cols = 8;
    var n = state.darbyList.length|0;
    var rows = Math.max(1, Math.ceil(n/cols));
    var total = rows * cols;
    for(var i=0;i<total;i++){
      var slot=document.createElement('div');
      if(i < n){
        var it = state.darbyList[i];
        slot.className='slot';
        var item=document.createElement('div'); item.className='item';
        if(it.rarity){ try{ item.classList.add(rarityClass(it.rarity)); }catch(_){ } }
        item.textContent = shortFishLabel(it.name);
        slot.appendChild(item);
      }else{
        slot.className='slot empty';
      }
      root.appendChild(slot);
    }
  }catch(_){ }
}
function darbyRarityFor(n){ if(n<=6) return 'common'; if(n<=10) return 'uncommon'; if(n<=13) return 'rare'; if(n<=15) return 'epic'; return 'legendary'; }
function renderDarby(){
  try{
    var rem = Math.max(0, state.darbyEndsAt - now());
    var frac = Math.max(0, Math.min(1, (DARBY_DURATION_MS - rem) / DARBY_DURATION_MS));
    var pct = frac * 100;
    var fill = document.getElementById('darbyTimerFill'); var text=document.getElementById('darbyTimerText');
    if(fill){
      var remFrac = Math.max(0, Math.min(1, rem / DARBY_DURATION_MS));
      // Anchor to left: width is remaining, fills down from left to right
      fill.style.width = (remFrac * 100).toFixed(3) + '%';
      fill.style.left = '0';
      fill.style.right = 'auto';
      fill.classList.remove('darby-green','darby-yellow','darby-red');
      if(remFrac > 0.5){ fill.classList.add('darby-green'); }
      else if(remFrac > 0.10){ fill.classList.add('darby-yellow'); }
      else { fill.classList.add('darby-red'); }
    }
    if(text){ text.textContent = formatHMS(rem).slice(3); }
    if(rem<=0){ endDarby(); return; }
  }catch(_){ }
}
function endDarby(){
  try{
    var count = state.darbyList.length|0;
    state.dc = (state.dc|0) + count;
    log('Fishing Darby ended. Converted '+count+' fish into +'+count+' DC. Total DC: '+(state.dc|0));
    closeDarby(false);
    renderAll(); updateDCUI();
  }catch(_){ closeDarby(false); }
}
function startDarbyReel(){
  try{
    var btn = document.getElementById('darbyAction'); if(!btn) return;
    // Build reel UI inside button
    btn.innerHTML = '<div class="reel-bg"></div><div class="reel-label">Reel</div><div class="reel-zone"></div><div class="reel-slider"></div>';
    btn.classList.add('is-reelgame');
    var zone = btn.querySelector('.reel-zone');
    var slider = btn.querySelector('.reel-slider');
    // init game
    var start = rand(REEL_ZONE_MIN, REEL_ZONE_MAX);
    var width = REEL_ZONE_WIDTH;
    var pos=0, dir=1, last=now();
    var zoneStart=start, zoneEnd=Math.min(0.98, start+width);
    zone.style.left=(zoneStart*100)+'%'; zone.style.width=((zoneEnd-zoneStart)*100)+'%';
    state.darbyGame={ sliderEl:slider, zoneStart:zoneStart, zoneEnd:zoneEnd, pos:0, dir:1, lastTs:now() };
    function raf(){
      renderDarby();
      var g=state.darbyGame; if(!g) return;
      var t=now(); var dt=Math.max(0,(t-g.lastTs)/1000); g.lastTs=t;
      g.pos += g.dir * DARBY_REEL_SLIDER_SPEED * dt;
      if(g.pos<0){ g.pos=0; g.dir=1; }
      if(g.pos>0.98){ g.pos=0.98; g.dir=-1; }
      if(g.sliderEl) g.sliderEl.style.left=(g.pos*100)+'%';
      if(state.darbyActive){ state._darbyRaf = requestAnimationFrame(raf); }
    }
    function resetRound(){
      var g=state.darbyGame; if(!g) return;
      var s=rand(REEL_ZONE_MIN, REEL_ZONE_MAX); var w=REEL_ZONE_WIDTH; g.zoneStart=s; g.zoneEnd=Math.min(0.98, s+w);
      zone.style.left=(g.zoneStart*100)+'%'; zone.style.width=((g.zoneEnd-g.zoneStart)*100)+'%';
    }
    btn.onclick = function(){
      var g=state.darbyGame; if(!g) return;
      var ok = (g.pos >= g.zoneStart && g.pos <= g.zoneEnd);
      if(ok){ addDarbyFish(); }
      resetRound();
    };
    state._darbyRaf = requestAnimationFrame(raf);
  }catch(_){ }
}
