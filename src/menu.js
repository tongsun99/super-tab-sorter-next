// Super Tab Sorter Next, tongsun99, 2026-12-14. GPL-3.0.
import {t} from './i18n.js';
import {field, element, icon, marker} from './ui.js';
import {actionsFor, plan} from './organizer.js';
import {readWindow} from './tabs.js';

const method = field('method');
const rows = field('rows');
const status = field('status');
const completed = new Map();
const scopes = new Map();
const actionLabel = {sort:'sortOnly', dedupe:'dedupeOnly', both:'bothAction'};
let prefs, windowId, expanded, busy = false, refreshTimer, revision = 0;

function label(key, group) {
    if (key === 'window' || key === 'pinned' || key === 'loose') return t(key);
    return group?.title || t('unnamedGroup');
}

function button(name, action, glyph) {
    const b = element('button', 'icon');
    b.type = 'button';
    b.title = name;
    b.setAttribute('aria-label', name);
    b.dataset.action = action;
    b.append(icon(glyph));
    return b;
}

function renderAction(scope, action) {
    const {key, name, allowed, preview} = scope;
    const sort = action !== 'dedupe', dedupe = action !== 'sort';
    const mark = completed.get(key);
    const done = (!sort || allowed.autoSort || mark?.sort) && (!dedupe || allowed.autoDedupe || mark?.dedupe);
    const auto = (!sort || allowed.autoSort) && (!dedupe || allowed.autoDedupe);
    const blocked = (sort && allowed.autoSort) || (dedupe && allowed.autoDedupe);
    const count = (sort && preview.sortCount) || (dedupe && preview.dedupeCount);
    let hint = t(actionLabel[action]);
    if (auto) hint = t('managed');
    else if (done) hint = t('completed');
    else if (blocked) hint = t('useDedupe');
    else if (!count) hint = t('emptyRange');
    else if (dedupe && preview.removed.size) hint += ' · ' + t('willClose', preview.removed.size);
    const b = button(name + ' · ' + hint, action, done ? 'check' : action);
    b.classList.add('run', action);
    if (done) b.classList.add(auto ? 'automatic' : 'manual');
    b.disabled = !!(done || blocked || !count);
    return b;
}

function details(preview) {
    const box = element('div', 'details');
    box.append(element('strong', '', t('willClose', preview.removed.size)));
    for (const {key, group, matches} of preview.batches) {
        if (!matches.length) continue;
        if (preview.batches.length > 1) box.append(element('div','batch-name',label(key, group)));
        for (const {keep, close} of matches) {
            for (const tab of [keep, ...close]) {
                const line = element('div', 'match');
                const title = element('span', 'truncate', tab.title || tab.url);
                title.title = tab.pendingUrl || tab.url;
                line.append(element('span', tab === keep ? 'good' : 'error', t(tab === keep ? 'keep' : 'close')),
                    title, element('small', '', (tab.active ? t('activeTab') + ' · ' : '') + '#' + (tab.index + 1)));
                box.append(line);
            }
        }
    }
    return box;
}

function renderScope(scope) {
    const {key, name, group, active, allowed, preview} = scope;
    const item = element('section');
    item.dataset.scope = key;
    item.setAttribute('aria-label', name);
    const line = element('div', 'line');
    const heading = element('div', 'name');
    const text = element('strong', 'truncate', name);
    text.title = name;
    heading.append(group ? marker(group) : icon(key), text);
    if (active) heading.append(element('small', 'active', t('activeGroup')));
    const total = element('span','total',preview.total);
    total.title = t('scopeCounts', preview.sortCount, preview.dedupeCount);
    const count = element('div','count');
    if (preview.removed.size) {
        const b = button(t('showDuplicates', preview.removed.size), 'inspect', 'down');
        b.prepend(String(preview.removed.size));
        b.setAttribute('aria-expanded', String(expanded === key));
        b.disabled = allowed.autoDedupe;
        if (b.disabled) b.title = t('managed');
        count.append(b);
    } else if (allowed.dedupe) count.textContent = '—';
    line.append(heading, total, count);
    if (allowed.sort) line.append(renderAction(scope, 'sort'));
    if (allowed.dedupe) line.append(renderAction(scope, 'dedupe'));
    if (allowed.sort && allowed.dedupe) line.append(renderAction(scope, 'both'));
    item.append(line);
    if (expanded === key && preview.removed.size) item.append(details(preview));
    return item;
}

function paint() {
    const focused = document.activeElement;
    const action = focused.dataset.action, scope = focused.closest('section')?.dataset.scope;
    rows.replaceChildren(...Array.from(scopes.values(), renderScope));
    if (action && scope) {
        rows.querySelector('[data-scope="' + scope + '"] [data-action="' + action + '"]')?.focus({preventScroll:true});
    }
}

async function refresh() {
    const stamp = ++revision;
    const data = await readWindow(windowId);
    if (stamp !== revision) return;
    scopes.clear();
    function add(key, snapshot, group) {
        const allowed = actionsFor(key, prefs);
        if (!allowed.sort && !allowed.dedupe) return;
        const preview = plan(snapshot, prefs, key, 'inspect');
        scopes.set(key, {key, group, name:label(key, group), allowed, preview,
            active: group && snapshot.tabs.some(tab => tab.active)});
    }
    add('window', data);
    for (const batch of data.batches) {
        if (batch.key !== 'loose') add(batch.key, {batches:[batch], tabs:batch.tabs}, batch.group);
    }
    method.disabled = prefs.autoSortEnabled;
    method.parentElement.title = t(method.disabled ? 'managed' : 'sortOnce');
    paint();
    field('menu').hidden = false;
}

async function perform(scope, action) {
    if (busy) return;
    if (action === 'inspect') {
        expanded = expanded === scope.key ? null : scope.key;
        paint();
        return;
    }
    busy = true;
    clearTimeout(refreshTimer);
    revision++;
    rows.inert = true;
    method.disabled = true;
    status.className = '';
    status.textContent = t('sortingNow');
    try {
        const result = await chrome.runtime.sendMessage({
            type:'manual', windowId, scope:scope.key, action, sortBy:method.value,
            pairs:action === 'sort' ? [] : scope.preview.pairs
        });
        expanded = null;
        if (result?.message === 'success') {
            const previous = completed.get(scope.key);
            completed.set(scope.key, {
                sort:action !== 'dedupe' || previous?.sort,
                dedupe:action !== 'sort' || previous?.dedupe
            });
            method.value = prefs.sortBy;
            status.className = 'good';
            const message = action === 'sort' ? t('sorted') : t('closedCount', result.removed);
            status.textContent = scope.name + ' · ' + (action === 'both' ? t('sorted') + ' · ' : '') + message;
        } else {
            completed.clear();
            status.className = 'error';
            status.textContent = t(result?.message === 'changed' ? 'tabsChanged' : 'error');
        }
        await refresh();
    } catch {
        status.className = 'error';
        status.textContent = t('error');
    } finally {
        busy = false;
        rows.inert = false;
        method.disabled = prefs.autoSortEnabled;
    }
}

function changed(id) {
    if (id !== windowId || busy) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
        expanded = null;
        completed.clear();
        status.textContent = '';
        refresh().catch(() => { status.textContent = t('error'); });
    }, 100);
}

export async function start(settings) {
    windowId = (await chrome.windows.getCurrent()).id;
    prefs = settings;
    method.value = prefs.sortBy;
    method.addEventListener('change', () => {
        for (const mark of completed.values()) mark.sort = false;
        status.textContent = '';
        paint();
    });
    rows.addEventListener('click', event => {
        const b = event.target.closest('button');
        if (b && !b.disabled) perform(scopes.get(b.closest('section').dataset.scope), b.dataset.action);
    });
    chrome.tabs.onCreated.addListener(tab => changed(tab.windowId));
    chrome.tabs.onRemoved.addListener((id, info) => changed(info.windowId));
    chrome.tabs.onMoved.addListener((id, info) => changed(info.windowId));
    chrome.tabs.onUpdated.addListener((id, info, tab) => {
        if (info.url || 'pinned' in info || 'groupId' in info) changed(tab.windowId);
    });
    chrome.tabGroups.onUpdated.addListener(group => changed(group.windowId));
    chrome.storage.onChanged.addListener((_, area) => {
        if (area !== 'sync') return;
        // Refresh an open picker without ever running the direct click action.
        if (location.search) location.reload();
        else location.replace('popup.html?custom');
    });
    await refresh();
    return windowId;
}
