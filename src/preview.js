// Local examples only. This page never reads or mutates the user's tabs.
// Super Tab Sorter Next, tongsun99, 2026-12-14. GPL-3.0.
import './vendor/psl.js';
import {element, field, icon, marker} from './ui.js';
import {t} from './i18n.js';
import {batchesFor, plan} from './organizer.js';

const sites = {
    mail:['M', '#d65242', 'mail.google.com/inbox'],
    calendar:['31', '#2679ce', 'calendar.google.com/week'],
    paper:['A', '#b53b30', 'arxiv.org/abs/1706.03762'],
    notes:['N', '#3b4659', 'notion.so/reading'],
    mdn:['M', '#2777c5', 'developer.mozilla.org/docs/tabs'],
    github:['G', '#363b4a', 'github.com/team/tabs/pull/42'],
    figma:['F', '#9258dc', 'figma.com/file/ui'],
    home:['B', '#db5589', 'www.bilibili.com/'],
    feed:['B', '#db5589', 'www.bilibili.com/?spm_id_from=333.1007'],
    docs:['D', '#3c79d8', 'docs.google.com/meeting'],
    newTab:['+', '#858991', 'chrome://newtab/']
};

function sample(section, atEnd) {
    const showNewTab = section === 'sorting';
    const groups = [
        {id:1, title:t('reading'), color:'purple'},
        {id:2, title:t('development'), color:'blue'},
        {id:3, title:t('media'), color:'orange'}
    ];
    const tabs = [];
    function add(groupId, ...names) {
        for (const name of names) {
            const [letter, color, path] = sites[name];
            const url = name === 'newTab' ? path : 'https://' + path;
            tabs.push({groupId:Math.max(-1,groupId), pinned:groupId === -2, letter, color,
                id:tabs.length + 1, title:t(name), index:tabs.length, url,
                host:name === 'newTab' ? 'Chrome' : path.split('/')[0]});
        }
    }
    // Placement precedes sorting, even in a group excluded from window sorts.
    function addExample(groupId, source, other) {
        add(groupId, source);
        tabs.at(-1).source = true;
        if (atEnd) add(groupId, other, 'newTab');
        else add(groupId, 'newTab', other);
    }
    add(-2, 'mail', 'mail', 'calendar');
    if (showNewTab) addExample(1, 'paper', 'notes');
    else add(1, 'paper', 'paper', 'notes');
    // Show a mixed layout so all three group positions have distinct previews.
    if (section === 'groups') add(-1, 'docs', 'github', 'github');
    add(2, 'mdn', 'github', 'figma', 'github');
    add(3, 'home', 'feed');
    if (showNewTab) addExample(-1, 'github', 'mdn');
    else if (section !== 'groups') add(-1, 'docs', 'github', 'github');
    return {tabs, batches:batchesFor(tabs, groups), groupOrder:[3,1,2]};
}

export function preview(prefs, section) {
    if (field('preview').hidden) return;
    const after = field('after').getAttribute('aria-pressed') === 'true';
    const data = sample(section, after && prefs.newTabPosition === 'end');
    const action = section === 'duplicates' ? 'dedupe' :
        section === 'groups' || (section !== 'sorting' && prefs.dedupeTabs) ? 'both' : 'sort';
    const result = plan(data, prefs, 'window', action);
    const list = document.createDocumentFragment();
    const kept = new Set(result.pairs.map(pair => pair[1]));
    const batches = after ? result.batches : data.batches;
    const showGroupAge = section === 'groups' && prefs.groupSortBy === 'creation' && result.groupPosition !== 'keep';
    for (const batch of batches) {
        const {key, group} = batch;
        const section = element('div', 'batch');
        if (after && !batch.sort && !batch.dedupe) section.classList.add('inactive');
        const title = element('h3');
        title.append(group ? marker(group) : icon(key === 'pinned' ? 'pinned' : 'window'), group?.title || t(key));
        if (showGroupAge && group) {
            if (group.id === data.groupOrder[0]) title.append(element('small', '', t('oldestGroup')));
            if (group.id === data.groupOrder.at(-1)) title.append(element('small', '', t('newestGroup')));
        }
        const items = element('div');
        for (const tab of after ? batch.ordered : batch.tabs) {
            const row = element('div', 'sample');
            const badge = element('b', '', tab.letter);
            badge.style.setProperty('--site', tab.color);
            const label = element('span', 'truncate', tab.title);
            label.title = tab.title + ' · ' + tab.url;
            row.append(badge, label);
            if (after && result.removed.has(tab.id)) {
                row.classList.add('removed');
                row.append(element('small','error',t('close')));
            } else if (tab.source) row.append(element('small','',t('sourceTab')));
            else if (after && kept.has(tab.id)) row.append(element('small','good',t('keep')));
            else row.append(element('small','host', tab.host));
            items.append(row);
        }
        section.append(title, items);
        list.append(section);
    }
    field('samples').replaceChildren(list);
    const n = result.total;
    field('sample-count').textContent = t('inScope') + ' · ' + t('nTabs',
        after && result.removed.size ? n + ' → ' + (n - result.removed.size) : n);
}
