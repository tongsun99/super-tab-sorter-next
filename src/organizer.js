// Derived from Peter White's Super Tab Sorter. GPL-3.0, see LICENSE and NOTICE.
// Refactored by tongsun99, 2026-12-14. Shared by preview, popup and worker.
import {compileDedupeRules, normalizeForDedupe} from './dedupe-rules.js';

export const scopeOf = tab => tab.pinned ? 'pinned' : tab.groupId === -1 ? 'loose' : 'group-' + tab.groupId;

// A pending navigation away from the New Tab page already belongs to its site.
export function isNewTab(tab) {
    return !tab.pinned && !(tab.splitViewId >= 0) &&
        /^chrome:\/\/(?:newtab|new-tab-page(?:-third-party)?)(?:[/?#]|$)/i.test(tab.pendingUrl || tab.url || '');
}

export function withWindow(key, settings, operation) {
    if (key === 'loose') return true;
    const suffix = key === 'pinned' ? 'PinnedTabs' : 'GroupedTabs';
    return settings[operation + suffix];
}

export function groupPositionFor(settings, scope = 'window', action = 'sort') {
    return scope === 'window' && action !== 'dedupe'
        ? settings.groupPosition : 'keep';
}

export function actionsFor(scope, settings) {
    const isWindow = scope === 'window';
    return {
        sort: isWindow || !withWindow(scope, settings, 'sort'),
        dedupe: isWindow || !withWindow(scope, settings, 'dedupe'),
        autoSort: isWindow && settings.autoSortEnabled,
        autoDedupe: isWindow && settings.autoSortEnabled && settings.dedupeTabs
    };
}

export function batchesFor(tabs, groups) {
    const byId = new Map(groups.map(group => [group.id, group]));
    const batches = new Map();
    for (const tab of tabs) {
        const key = scopeOf(tab);
        if (!batches.has(key)) batches.set(key, {key, group: byId.get(tab.groupId), tabs: []});
        batches.get(key).tabs.push(tab);
    }
    return [...batches.values()];
}

// Only interpret uri= inside a configured suspender URL. Ordinary pages
// sometimes have a parameter with the same name and must stay distinct.
function pageInfo(tab, prefix, needsURL) {
    const raw = tab.pendingUrl || tab.url;
    const suspended = !!raw?.startsWith(prefix);
    let url, original;
    try {
        if (needsURL && raw) url = new URL(raw);
        if (needsURL && suspended) {
            const uri = new URLSearchParams(raw.slice(prefix.length)).get('uri');
            if (uri) original = new URL(uri);
        }
    } catch { /* A pending or malformed URL is never a shared empty key. */ }
    return {tab, suspended, url: original || url, title: tab.title || ''};
}

function addressKey(url, domains) {
    if (!url) return '';
    // Preserve the upstream public-suffix ordering, including nullable subdomains.
    const host = url.hostname;
    if (!domains.has(host)) {
        const parts = globalThis.psl.parse(host);
        domains.set(host, parts.domain + parts.subdomain);
    }
    return domains.get(host) + url.pathname + url.search + url.hash;
}

function orderPages(pages, settings, domains) {
    const custom = settings.sortBy === 'custom';
    const reverse = settings.groupFrom === 'rightToLeft';
    const ranks = new Map();
    const bySite = page => page.url?.host || '';
    if (custom) {
        for (const page of reverse ? [...pages].reverse() : pages) {
            const site = bySite(page);
            if (!ranks.has(site)) ranks.set(site, ranks.size);
        }
    }
    if (!(custom && settings.preserveOrderWithinGroups)) {
        for (const page of pages) {
            page.key = settings.sortBy === 'title' ? page.title : addressKey(page.url, domains);
        }
    }
    return pages.sort((a, b) => {
        if (custom) {
            const delta = ranks.get(bySite(a)) - ranks.get(bySite(b));
            if (delta) return reverse ? -delta : delta;
            if (settings.preserveOrderWithinGroups) return 0;
        }
        return a.key.localeCompare(b.key);
    });
}

function sortSites(pages, settings, domains) {
    if (!settings.groupSuspendedTabs) return orderPages(pages, settings, domains).map(page => page.tab);
    // 0.1.0 sorts suspended URL wrappers together on the left. In custom
    // mode the left block uses original sites and the right keeps site order.
    const left = pages.filter(page => page.suspended);
    const right = pages.filter(page => !page.suspended);
    if (settings.sortBy === 'url') {
        for (const page of left) page.url = new URL(page.tab.pendingUrl || page.tab.url);
    }
    const regular = settings.sortBy === 'custom' ? {...settings, preserveOrderWithinGroups:true} : settings;
    return [...orderPages(left, settings, domains), ...orderPages(right, regular, domains)].map(page => page.tab);
}

function sortedTabs(pages, settings, domains, firstNewTab) {
    if (firstNewTab < 0) return sortSites(pages, settings, domains);
    // The creation handler put each new tab beside its source. Preserve that
    // adjacency through subsequent sorts, even after a service-worker restart.
    const following = new Map(), sites = pages.slice(0, firstNewTab), unanchored = [];
    for (let i = firstNewTab; i < pages.length; i++) {
        const page = pages[i];
        if (!isNewTab(page.tab)) {
            sites.push(page);
            continue;
        }
        const anchor = settings.newTabPosition === 'afterCurrent' && sites.at(-1)?.tab;
        if (anchor) {
            if (!following.has(anchor)) following.set(anchor, []);
            following.get(anchor).push(page.tab);
        } else unanchored.push(page.tab);
    }
    const ordered = sortSites(sites, settings, domains);
    if (settings.newTabPosition !== 'afterCurrent') return ordered.concat(unanchored);
    const result = unanchored;
    for (const tab of ordered) {
        result.push(tab);
        if (following.has(tab)) result.push(...following.get(tab));
    }
    return result;
}

// The ordinary sort fills the existing ungrouped slots. If a group falls
// between a New Tab page and its destination, only that page may cross it.
function alignNewTabs(result, position) {
    const slots = result.target;
    let next = 0;
    for (let i = 0; i < slots.length; i++) {
        const tab = slots[i];
        if (tab.groupId !== -1) continue;
        if (!isNewTab(tab)) {
            next = i + 1;
            continue;
        }
        if (position !== 'afterCurrent') {
            // New Tab pages already form the suffix of the ungrouped batch.
            const tail = slots.slice(i);
            const groups = tail.filter(t => t.groupId !== -1);
            if (!groups.length) return;
            const tabs = tail.filter(t => t.groupId === -1);
            result.slots = slots;
            result.target = slots.slice(0, i).concat(groups, tabs);
            result.placements = [{tabs, index:-1}];
            return;
        }
        if (next && next < i) {
            if (!result.slots) {
                result.slots = slots;
                result.target = slots.slice();
                result.placements = [];
            }
            result.target.splice(i, 1);
            result.target.splice(next, 0, tab);
            result.placements.push({tabs:[tab], index:next});
            next++;
        } else next = i + 1;
    }
}

function duplicates(pages, rules) {
    const sets = new Map();
    for (const {tab, url} of pages) {
        if (!url) continue;
        const {key} = normalizeForDedupe(url.href, rules);
        const first = sets.get(key);
        if (!first) sets.set(key, tab);
        else if (Array.isArray(first)) first.push(tab);
        else sets.set(key, [first, tab]);
    }
    const matches = [];
    for (const copies of sets.values()) {
        if (!Array.isArray(copies)) continue;
        const keep = copies.reduce((a, b) => a.id > b.id ? a : b);
        matches.push({keep, close: copies.filter(tab => tab !== keep)});
    }
    return matches;
}

function orderBatches(batches, {groupPosition, groupSortBy, groupCreationOrder}, groupOrder = []) {
    const rank = batch => {
        if (batch.key === 'pinned') return 0;
        if (batch.key === 'loose') return groupPosition === 'end' ? 1 : 3;
        return 2;
    };
    let compare = (a, b) => (a.group?.title || '').localeCompare(b.group?.title || '');
    if (groupSortBy === 'creation') {
        // Untracked groups count as older, retaining their relative order in either direction.
        const creation = new Map(groupOrder.map((id, i) => [id, i]));
        const order = batch => creation.get(batch.tabs[0].groupId) ?? -1;
        const direction = groupCreationOrder === 'desc' ? -1 : 1;
        compare = (a, b) => direction * (order(a) - order(b));
    }
    batches.sort((a, b) => rank(a) - rank(b) || compare(a, b));
}

// A window action includes ungrouped tabs and only the opted-in operations.
// Explicit pinned/group actions are the complementary set, per operation.
export function plan(snapshot, settings, scope = 'window', action = 'both') {
    const isWindow = scope === 'window';
    let rules = [];
    if (settings.dedupeMode === 'regex' && action !== 'sort') {
        try { rules = compileDedupeRules(settings.dedupeRules); }
        catch { /* Invalid synced rules fall back to exact matches. */ }
    }
    const removed = new Set(), pairs = [], domains = new Map();
    const prefix = 'chrome-extension://' + settings.tabSuspenderExtensionId + '/suspended.html#';
    let total = 0, sortCount = 0, dedupeCount = 0, looseNewTab = false;
    const batches = snapshot.batches.map(batch => {
        const {key, tabs} = batch;
        const applies = op => isWindow ? withWindow(key, settings, op)
            : scope === key && !withWindow(key, settings, op);
        const sort = action !== 'dedupe' && applies('sort');
        const dedupe = action !== 'sort' && applies('dedupe');
        if (sort) sortCount += tabs.length;
        if (dedupe) dedupeCount += tabs.length;
        if (sort || dedupe) total += tabs.length;
        const reorder = sort && action !== 'inspect' && tabs.length > 1;
        const compare = dedupe && tabs.length > 1;
        const needsURL = compare || settings.sortBy !== 'title';
        const pages = reorder || compare ? tabs.map(tab => pageInfo(tab, prefix, needsURL)) : [];
        const matches = dedupe ? duplicates(pages, rules) : [];
        for (const {keep, close} of matches) {
            for (const tab of close) {
                removed.add(tab.id);
                pairs.push([tab.id, keep.id]);
            }
        }
        const firstNewTab = sort && action !== 'inspect' ? tabs.findIndex(isNewTab) : -1;
        if (key === 'loose' && firstNewTab >= 0) looseNewTab = true;
        const ordered = reorder ? sortedTabs(pages, settings, domains, firstNewTab) : tabs;
        return {...batch, sort, dedupe, matches, ordered};
    });
    if (action === 'inspect') return {batches, removed, pairs, total, sortCount, dedupeCount};
    const groupPosition = groupPositionFor(settings, scope, action);
    const survivors = list => list.filter(tab => !removed.has(tab.id));
    let target;
    if (groupPosition !== 'keep') {
        orderBatches(batches, settings, snapshot.groupOrder);
        target = batches.flatMap(b => survivors(b.ordered));
    } else if (!sortCount) {
        target = survivors(snapshot.tabs);
    } else {
        // Keep the slots of unrelated groups, even between two ungrouped tabs.
        const queues = new Map(batches.map(b => [b.key, survivors(b.ordered).values()]));
        target = survivors(snapshot.tabs).map(tab => queues.get(scopeOf(tab)).next().value);
    }
    const result = {batches, target, removed, pairs, total, sortCount, dedupeCount, groupPosition};
    if (looseNewTab && batches.length > 1 && (groupPosition === 'keep' || settings.newTabPosition === 'afterCurrent')) {
        alignNewTabs(result, settings.newTabPosition);
    }
    return result;
}
