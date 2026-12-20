// Derived from Peter White's Super Tab Sorter. GPL-3.0, see LICENSE and NOTICE.
// Modified by tongsun99, 2026-02-20, 2026-10-21 and 2026-12-14.
import './vendor/psl.js';
import {readPreferences} from './preferences.js';
import {actionsFor, groupPositionFor, isNewTab, plan} from './organizer.js';
import {readWindow, applyPlan, placeNewTab} from './tabs.js';
import {installToolbarMenu, handleToolbarMenu} from './toolbar.js';

const alarmName = 'autoSortTimer';
let pending, interval, autoQueued = false;
let settings = readPreferences();
let queue = Promise.resolve();
const closing = new Set();

// Serialize toolbar and timer actions. A burst of events can only enqueue
// one automatic pass, and no two passes operate on the same stale snapshot.
function enqueue(work) {
    const result = queue.then(work);
    queue = result.catch(error => console.warn('Could not organize tabs', error.message));
    return result;
}

// Chrome exposes creation events but no creation timestamps. Session storage
// keeps live IDs, while local storage keeps small fingerprints and creation
// order across browser restarts. Group IDs are only unique within one session.
async function readGroupOrder() {
    return (await chrome.storage.session.get({groupOrder:[]})).groupOrder;
}

const groupRecordKey = 'persistentGroupRecords';
const groupRecordBindings = new Map();
function fingerprintHash(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
        hash ^= value.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

function groupFingerprint(group, tabs) {
    const pages = tabs.map(tab => tab.pendingUrl || tab.url || '').sort();
    return fingerprintHash([group?.title || '', group?.color || '', ...pages].join('\u0001'));
}

async function readPersistentGroups() {
    const result = await chrome.storage.local.get({[groupRecordKey]:[]});
    return Array.isArray(result[groupRecordKey]) ? result[groupRecordKey] : [];
}

function newGroupRecord(records, key) {
    const order = records.reduce((max, record) => Math.max(max, Number(record.order) || 0), 0) + 1;
    return {id: 'group-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        aliases:[key], createdAt:Date.now(), order, provisional:true};
}

async function reconcilePersistentGroups(batches, pruneProvisional = false) {
    let records = await readPersistentGroups();
    const used = new Set(), entries = [];
    const boundRecords = new Set(groupRecordBindings.values());
    let changed = false;
    for (const batch of batches) {
        if (batch.key === 'loose' || batch.key === 'pinned' || !batch.group) continue;
        const key = groupFingerprint(batch.group, batch.tabs);
        const bound = groupRecordBindings.get(batch.group.id);
        const boundRecord = bound && records.find(item => item.id === bound);
        let record = boundRecord?.aliases?.includes(key) ? boundRecord : records.find(item =>
            !used.has(item.id) && !boundRecords.has(item.id) &&
            Array.isArray(item.aliases) && item.aliases.includes(key));
        if (!record) record = boundRecord;
        if (!record) {
            record = newGroupRecord(records, key);
            records.push(record);
            changed = true;
        } else if (!record.aliases.includes(key)) {
            record.aliases = [...record.aliases.slice(-15), key];
            changed = true;
        }
        used.add(record.id);
        groupRecordBindings.set(batch.group.id, record.id);
        entries.push({groupId:batch.group.id, order:Number(record.order) || 0});
    }
    if (pruneProvisional) {
        const active = new Set(entries.map(entry => groupRecordBindings.get(entry.groupId)));
        const retained = records.filter(record => !record.provisional || active.has(record.id));
        if (retained.length !== records.length) {
            records = retained;
            changed = true;
        }
        for (const record of records) {
            if (active.has(record.id) && record.provisional) {
                delete record.provisional;
                changed = true;
            }
        }
    }
    if (changed) await chrome.storage.local.set({[groupRecordKey]:records});
    return entries.sort((a, b) => a.order - b.order).map(entry => entry.groupId);
}

async function rememberGroup(group) {
    if (!Number.isInteger(group?.id)) return;
    try {
        const tabs = await chrome.tabs.query({groupId:group.id});
        await reconcilePersistentGroups([{key:'group-' + group.id, group, tabs}]);
    } catch { /* The group may have disappeared before the query completed. */ }
}

async function persistentGroupOrder(snapshot) {
    return reconcilePersistentGroups(snapshot.batches, true);
}

async function organize(request) {
    const prefs = await settings;
    const manual = request.type === 'manual';
    if (request.type === 'auto' && !prefs.autoSortEnabled) return;
    // The action popup knows its own window. Use that ID when supplied instead
    // of guessing from the last-focused window after the popup opens.
    const windowId = Number.isInteger(request.windowId)
        ? request.windowId : (await chrome.windows.getLastFocused()).id;
    const scope = manual ? request.scope : 'window';
    const action = manual ? request.action : prefs.dedupeTabs ? 'both' : 'sort';
    const arrangeGroups = groupPositionFor(prefs, scope, action) !== 'keep';
    const snapshot = await readWindow(windowId, arrangeGroups && prefs.groupSortBy !== 'keep');
    if (arrangeGroups && prefs.groupSortBy === 'creation') {
        snapshot.groupOrder = await persistentGroupOrder(snapshot);
        if (!snapshot.groupOrder.length) snapshot.groupOrder = await readGroupOrder();
    }
    const config = {...prefs};
    if (manual) {
        if (scope !== 'window' && !snapshot.batches.some(b => b.key === scope && scope !== 'loose')) {
            return {message:'changed'};
        }
        const allowed = actionsFor(scope, prefs);
        if (!['sort', 'dedupe', 'both'].includes(action) ||
            (action !== 'dedupe' && (!allowed.sort || allowed.autoSort)) ||
            (action !== 'sort' && (!allowed.dedupe || allowed.autoDedupe))) {
            return {message:'changed'};
        }
        if (!prefs.autoSortEnabled && ['url', 'title', 'custom'].includes(request.sortBy)) {
            config.sortBy = request.sortBy;
        }
    }
    const result = plan(snapshot, config, scope, action);
    // Recompute in the worker. Never treat IDs received from the popup as
    // a deletion list, or close different copies after the preview changed.
    if (manual && action !== 'sort' && JSON.stringify(request.pairs) !== JSON.stringify(result.pairs)) {
        return {message:'changed'};
    }
    for (const id of result.removed) closing.add(id);
    try {
        await applyPlan(snapshot, result);
        return {message:'success', removed:result.removed.size};
    } finally {
        for (const id of result.removed) closing.delete(id);
    }
}

chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !['click_event','manual'].includes(request?.type)) return;
    enqueue(() => organize(request)).then(reply, () => reply({message:'error'}));
    return true;
});

// Keep opening the picker independent of the queue for tab changes.
chrome.contextMenus.onClicked.addListener((info, tab) => {
    handleToolbarMenu(info.menuItemId, tab, request => enqueue(() => organize(request)))
        .catch(error => console.warn('Toolbar command failed', error.message));
});

function refreshMenu() {
    enqueue(async () => installToolbarMenu((await settings).language));
}
chrome.runtime.onStartup.addListener(refreshMenu);

function runAuto() {
    if (autoQueued) return;
    autoQueued = true;
    enqueue(async () => {
        try { await organize({type:'auto'}); }
        finally { autoQueued = false; }
    });
}

async function schedule(trigger) {
    const prefs = await settings;
    if (!prefs.autoSortEnabled || !prefs[trigger]) return;
    clearTimeout(pending);
    // Batch a burst of Chrome events while keeping automatic placement close
    // to real time. The periodic alarm remains a fallback for missed events.
    pending = setTimeout(runAuto, 100);
}
// Remember just the active ID in each window. A foreground New Tab becomes
// active itself before an asynchronous query can return its predecessor.
const activeTabs = new Map();
const awaitingUrl = new Map();
chrome.tabs.onActivated.addListener(({windowId, tabId}) => activeTabs.set(windowId, tabId));
// Group creation and movement are separate from tab creation in Chrome.
// Treat them as immediate cleanup triggers too, so group placement does not
// wait for the periodic timer.
chrome.tabs.onMoved.addListener(({windowId}) => schedule('autoSortOnTabCreate'));
function positionNewTab(tab, previousId) {
    if (!isNewTab(tab)) return;
    // Chrome can attach a new tab to a group just after onCreated.
    setTimeout(() => enqueue(async () => {
        const prefs = await settings;
        await placeNewTab(tab, previousId, prefs.newTabPosition, groupPositionFor(prefs));
    }), 50);
}
chrome.tabs.onCreated.addListener(tab => {
    const previousId = activeTabs.get(tab.windowId);
    if (tab.pendingUrl || tab.url) positionNewTab(tab, previousId);
    else if (Number.isInteger(tab.id)) awaitingUrl.set(tab.id, previousId);
    schedule('autoSortOnTabCreate');
});
chrome.tabs.onUpdated.addListener((id, info, tab) => {
    if (!info.url) return;
    if (awaitingUrl.has(id)) {
        positionNewTab(tab, awaitingUrl.get(id));
        awaitingUrl.delete(id);
    }
    schedule('autoSortOnTabCreate');
});
chrome.tabs.onRemoved.addListener((id, {windowId} = {}) => {
    awaitingUrl.delete(id);
    if (activeTabs.get(windowId) === id) activeTabs.delete(windowId);
    if (!closing.delete(id)) schedule('autoSortOnTabClose');
});
chrome.tabGroups.onCreated.addListener(group => {
    enqueue(async () => {
        const groupOrder = await readGroupOrder();
        if (!groupOrder.includes(group.id)) await chrome.storage.session.set({groupOrder:[...groupOrder, group.id]});
        await rememberGroup(group);
    });
    schedule('autoSortOnTabCreate');
});
chrome.tabGroups.onMoved.addListener(group => schedule('autoSortOnTabCreate'));
chrome.tabGroups.onUpdated.addListener(group => {
    enqueue(() => rememberGroup(group));
    schedule('autoSortOnTabCreate');
});
chrome.tabGroups.onRemoved.addListener(({id, windowId}) => {
    enqueue(async () => {
        const groupOrder = await readGroupOrder();
        if (groupOrder.includes(id)) await chrome.storage.session.set({groupOrder:groupOrder.filter(n => n !== id)});
    });
    schedule('autoSortOnTabClose');
});
chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === alarmName) runAuto();
});

async function configureTimer() {
    const value = settings;
    const [prefs, existing] = await Promise.all([value, chrome.alarms.get(alarmName)]);
    if (value !== settings) return;
    clearInterval(interval);
    const seconds = prefs.autoSortIntervalSeconds;
    // A subsecond value is the event debounce setting. Periodic worker loops
    // start at one second to avoid sorting an unchanged window continuously.
    const enabled = prefs.autoSortEnabled && Number.isFinite(seconds) && seconds >= 1 && seconds <= 3600;
    const minutes = enabled && seconds >= 60 ? Math.ceil(seconds / 60) : 0;
    // A service-worker wake should not postpone an already scheduled alarm.
    if (existing && existing.periodInMinutes !== minutes) await chrome.alarms.clear(alarmName);
    if (value !== settings || !enabled) return;
    if (seconds < 60) interval = setInterval(runAuto, seconds * 1000);
    else if (existing?.periodInMinutes !== minutes) await chrome.alarms.create(alarmName, {periodInMinutes:minutes});
}
chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    settings = readPreferences();
    if ('language' in changes) refreshMenu();
    clearTimeout(pending);
    configureTimer();
});

async function refreshToolbarIcon() {
    try {
        await chrome.action.setIcon({path:chrome.runtime.getManifest().action.default_icon});
    } catch (error) {
        console.warn('Unable to refresh toolbar icon', error);
    }
}

chrome.runtime.onInstalled.addListener(details => {
    refreshToolbarIcon();
    refreshMenu();
    if (['install','update'].includes(details.reason)) {
        chrome.storage.sync.set({
            installedVersion:chrome.runtime.getManifest().version,
            newInstall:details.reason === 'install', newUpdate:details.reason === 'update'
        });
    }
    chrome.runtime.setUninstallURL('');
});

configureTimer();
refreshToolbarIcon();
