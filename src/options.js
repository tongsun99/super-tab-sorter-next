// Derived from Super Tab Sorter by Peter White. GPL-3.0.
// Rewritten by tongsun99, 2026-10-21 and 2026-12-14. Existing storage keys retained.
import {setLanguage, t} from './i18n.js';
import {BILIBILI_HOME_RULE, compileDedupeRules, normalizeForDedupe} from './dedupe-rules.js';
import {defaults, readPreferences} from './preferences.js';
import {preview} from './preview.js';
import {field, initIcons} from './ui.js';

const form = field('settings-form');
const save = field('save');
const status = field('status');
const sections = document.querySelectorAll('nav [data-section]');
let section = 'sorting';
let saved, frame;
let saving = false;
let languageRequest = Promise.resolve();
const ruleRows = () => [...field('dedupe-rules').children];
function readRule(row) {
    return {
        pattern: row.querySelector('.rule-pattern').value,
        replacement: row.querySelector('.rule-replacement').value,
        flags: row.querySelector('.rule-flags').value
    };
}
function addRule(rule = {pattern:'', replacement:'$1', flags:''}) {
    const row = field('rule-template').content.firstElementChild.cloneNode(true);
    row.querySelector('.rule-pattern').value = rule.pattern ?? '';
    row.querySelector('.rule-replacement').value = rule.replacement ?? '';
    row.querySelector('.rule-flags').value = rule.flags ?? '';
    row.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
    row.querySelector('.remove-rule').addEventListener('click', () => { row.remove(); edited(); });
    row.querySelector('.move-up').addEventListener('click', () => {
        if (row.previousElementSibling) row.previousElementSibling.before(row);
        edited();
    });
    row.querySelector('.move-down').addEventListener('click', () => {
        if (row.nextElementSibling) row.nextElementSibling.after(row);
        edited();
    });
    field('dedupe-rules').append(row);
    return row;
}
function validateRules() {
    ruleRows().forEach(row => {
        const pattern = row.querySelector('.rule-pattern');
        pattern.setCustomValidity('');
        try { compileDedupeRules([readRule(row)]); }
        catch { pattern.setCustomValidity(t('invalidRule')); }
    });
}

function values() {
    return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key,
        key === 'dedupeRules' ? ruleRows().map(readRule) :
        typeof value === 'boolean' ? field(key).checked :
        typeof value === 'number' ? Number(field(key).value) : form.elements.namedItem(key).value
    ]));
}

function showStatus(key, error = false) {
    status.textContent = key ? t(key) : '';
    status.dataset.error = String(error);
}

function updatePreview() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => preview(values(), section));
}

function navigate(key) {
    section = key;
    for (const b of sections) {
        const active = b.dataset.section === key;
        b.setAttribute('aria-current', active ? 'page' : 'false');
        field(b.dataset.section).hidden = !active;
    }
    field('title').textContent = t(section);
    field('sections').scrollTop = 0;
    updatePreview();
}

function update(message) {
    const prefs = values();
    // Sync storage can return the keys of each rule in a different order.
    const dirty = saved && Object.keys(prefs).some(key => {
        if (key !== 'dedupeRules') return prefs[key] !== saved[key];
        return prefs[key].length !== saved[key].length || prefs[key].some((rule, i) =>
            Object.keys(rule).some(prop => rule[prop] !== saved[key][i]?.[prop]));
    });
    save.disabled = field('cancel').disabled = saving || !dirty;
    showStatus(message || (dirty ? 'dirty' : 'synced'));
    field('custom-options').disabled = field('custom-options').hidden = prefs.sortBy !== 'custom';
    const groupsLast = prefs.sortGroupedTabs && prefs.groupPosition === 'end';
    field('position-help').textContent = t(prefs.newTabPosition === 'afterCurrent' ? 'positionAfterHelp'
        : groupsLast ? 'positionBeforeGroupsHelp' : 'positionEndHelp');
    field('regex-options').disabled = field('regex-options').hidden = prefs.dedupeMode !== 'regex';
    field('auto-options').disabled = !prefs.autoSortEnabled;
    field('groupPosition').disabled = false;
    field('groupSortBy').disabled = prefs.groupPosition === 'keep';
    const showOrder = !field('groupSortBy').disabled && prefs.groupSortBy === 'creation';
    field('creation-order-field').hidden = field('groupCreationOrder').disabled = !showOrder;
    field('creation-order-help').textContent = t(prefs.groupCreationOrder === 'desc' ? 'newestFirstHelp' : 'oldestFirstHelp');
    const positionHelp = {keep:'groupKeepHelp', start:'groupStartHelp', end:'groupEndHelp'};
    field('group-position-help').textContent = t(positionHelp[prefs.groupPosition]);
    field('group-sort-help').textContent = t(prefs.groupPosition === 'keep' ? 'groupOrderOff'
        : prefs.groupSortBy === 'creation' ? 'groupCreatedHelp' : 'groupTitleHelp');
    field('tabSuspenderExtensionId').disabled = prefs.groupSuspendedTabs;
    field('auto-state').textContent = t(prefs.dedupeTabs ? 'autoBoth' : 'autoSortOnly');
    field('scope-hint').textContent = t(
        prefs.sortGroupedTabs && prefs.dedupeGroupedTabs && prefs.sortPinnedTabs && prefs.dedupePinnedTabs
            ? 'allIncluded' : 'independent');
    field('title').textContent = t(section);
    ruleRows().forEach((row, index, rows) => {
        row.querySelector('.rule-number').textContent = index + 1;
        row.querySelector('.move-up').disabled = index === 0;
        row.querySelector('.move-down').disabled = index === rows.length - 1;
    });
    updatePreview();
}

function language(preference) {
    languageRequest = languageRequest.then(() => setLanguage(preference)).then(() => {
        field('toolbar-hint').textContent = t('toolbarHint', t('directAction'), t('manualAction'));
        update();
        validateRules();
    }).catch(() => showStatus('error', true));
    return languageRequest;
}

async function fill(settings) {
    document.documentElement.dataset.theme = settings.theme;
    field('dedupe-rules').replaceChildren();
    for (const [key, value] of Object.entries(settings)) {
        if (key === 'dedupeRules') value.forEach(rule => addRule(rule || {}));
        else if (typeof defaults[key] === 'boolean') field(key).checked = value;
        else form.elements.namedItem(key).value = value;
    }
    field('test-results').replaceChildren();
    await language(settings.language);
}

async function restore() {
    initIcons();
    saved = await readPreferences();
    await fill(saved);
    navigate(section);
    field('version').textContent = 'v' + chrome.runtime.getManifest().version;
}

function edited() {
    field('test-results').replaceChildren();
    validateRules();
    update();
}

field('add-rule').addEventListener('click', () => {
    const row = addRule(); edited(); row.querySelector('.rule-pattern').focus();
});
field('bilibili-rule').addEventListener('click', () => { addRule(BILIBILI_HOME_RULE); edited(); });
field('test-rules').addEventListener('click', () => {
    validateRules();
    const invalid = ruleRows().find(row => !row.querySelector('.rule-pattern').validity.valid);
    if (invalid) { invalid.querySelector('.rule-pattern').reportValidity(); return; }
    const rules = compileDedupeRules(ruleRows().map(readRule));
    const results = field('test-urls').value.split(/\r?\n/).map(url => url.trim()).filter(Boolean).map(url => {
        try { return {url, ...normalizeForDedupe(new URL(url).href, rules)}; }
        catch { return {url, error:true}; }
    });
    const counts = new Map(), groupIds = new Map();
    results.filter(result => !result.error).forEach(({key}) => counts.set(key, (counts.get(key) || 0) + 1));
    const output = field('test-results');
    output.replaceChildren();
    results.forEach(result => {
        const line = document.createElement('p');
        line.className = 'test-result';
        if (result.error) line.textContent = `${result.url}\n${t('invalidTestUrl')}`;
        else {
            const match = result.ruleIndex < 0 ? t('noRuleMatch') : `${t('matchedRule')} ${result.ruleIndex + 1}`;
            let duplicate = '';
            if (counts.get(result.key) > 1) {
                if (!groupIds.has(result.key)) groupIds.set(result.key, groupIds.size + 1);
                duplicate = ` · ${t('duplicateGroup')} ${groupIds.get(result.key)}`;
            }
            line.textContent = `${result.url}\n→ ${result.key}\n${match}${duplicate}`;
        }
        output.append(line);
    });
});

for (const b of sections) b.addEventListener('click', () => navigate(b.dataset.section));
field('toggle-preview').addEventListener('click', event => {
    const panel = field('preview');
    panel.hidden = !panel.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
    updatePreview();
});
for (const key of ['before','after']) {
    field(key).addEventListener('click', () => {
        for (const view of ['before','after']) field(view).setAttribute('aria-pressed', String(view === key));
        updatePreview();
    });
}
field('defaults').addEventListener('click', () => fill(defaults));
field('cancel').addEventListener('click', () => fill(saved));
field('language').addEventListener('change', () => language(field('language').value));
field('theme').addEventListener('change', event => {
    document.documentElement.dataset.theme = event.target.value;
});
form.addEventListener('input', event => {
    if (event.target.id === 'test-urls') field('test-results').replaceChildren();
    else edited();
});
form.addEventListener('invalid', event => {
    const panel = event.target.closest('section');
    if (panel) navigate(panel.id);
    const details = event.target.closest('details');
    if (details) details.open = true;
}, true);
form.addEventListener('submit', async event => {
    event.preventDefault();
    validateRules();
    if (!saved || saving || !form.reportValidity()) return;
    const settings = values();
    // An off timer should retain its last valid value even if edited first.
    if (!settings.autoSortEnabled && (!Number.isFinite(settings.autoSortIntervalSeconds) ||
        settings.autoSortIntervalSeconds < 0.1 || settings.autoSortIntervalSeconds > 3600)) {
        settings.autoSortIntervalSeconds = saved.autoSortIntervalSeconds;
        field('autoSortIntervalSeconds').value = settings.autoSortIntervalSeconds;
    }
    saving = true;
    form.inert = true;
    try {
        await languageRequest;
        await chrome.storage.sync.set({...settings, autoSortIntervalDefaultUpdated:true});
        saved = settings;
        saving = false;
        update('saved');
    } catch {
        saving = false;
        showStatus('error', true);
    } finally {
        form.inert = false;
    }
});
restore().catch(async () => {
    await setLanguage().catch(() => {});
    showStatus('error', true);
});
