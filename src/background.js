// Derived from Peter White's Super Tab Sorter. GPL-3.0, see LICENSE and NOTICE.
// Modified by tongsun99, 2026-02-20, 2026-10-21 and 2026-12-14.
import './vendor/psl.js';
import {readPreferences} from './preferences.js';
import {actionsFor, isNewTab, plan} from './organizer.js';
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

async function organize(request) {
    const prefs = await settings;
    const manual = request.type === 'manual';
    if (request.type === 'auto' && !prefs.autoSortEnabled) return;
    const windowId = manual || request.type === 'toolbar'
        ? request.windowId : (await chrome.windows.getLastFocused()).id;
    const scope = manual ? request.scope : 'window';
    const action = manual ? request.action : prefs.dedupeTabs ? 'both' : 'sort';
    const needNames = scope === 'window' && action !== 'dedupe' && prefs.sortGroupedTabs && prefs.sortGroupsByName;
    const snapshot = await readWindow(windowId, needNames);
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
    pending = setTimeout(runAuto, 1000);
}
// Remember just the active ID in each window. A foreground New Tab becomes
// active itself before an asynchronous query can return its predecessor.
const activeTabs = new Map();
const awaitingUrl = new Map();
chrome.tabs.onActivated.addListener(({windowId, tabId}) => activeTabs.set(windowId, tabId));
function positionNewTab(tab, previousId) {
    if (!isNewTab(tab)) return;
    // Chrome can attach a new tab to a group just after onCreated.
    setTimeout(() => enqueue(async () => placeNewTab(tab, previousId, (await settings).newTabPosition)), 50);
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
chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === alarmName) runAuto();
});

async function configureTimer() {
    const value = settings;
    const [prefs, existing] = await Promise.all([value, chrome.alarms.get(alarmName)]);
    if (value !== settings) return;
    clearInterval(interval);
    const seconds = prefs.autoSortIntervalSeconds;
    const enabled = prefs.autoSortEnabled && Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600;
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
