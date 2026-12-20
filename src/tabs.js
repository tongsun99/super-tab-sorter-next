// Browser I/O for Super Tab Sorter Next, tongsun99, 2026-12-14. GPL-3.0.
import {batchesFor, isNewTab, scopeOf} from './organizer.js';

async function readTabs(windowId) {
    const tabs = await chrome.tabs.query({windowId});
    tabs.sort((a, b) => a.index - b.index);
    return tabs;
}

export async function readWindow(windowId, needNames = true) {
    const tabs = await readTabs(windowId);
    const groups = needNames && tabs.some(tab => tab.groupId !== -1)
        ? await chrome.tabGroups.query({windowId}) : [];
    return {windowId, tabs, batches: batchesFor(tabs, groups)};
}

function sameLayout(tabs, target) {
    return tabs.length === target.length && tabs.every((tab, i) =>
        tab.id === target[i].id && scopeOf(tab) === scopeOf(target[i]));
}

async function moveBlock(tabs, index) {
    const moved = await chrome.tabs.move(tabs.map(tab => tab.id), {index});
    // Some Chromium builds detach tabs placed on a group's edge.
    const groupId = tabs[0].groupId;
    const detached = (Array.isArray(moved) ? moved : [moved]).filter(tab => tab.groupId !== groupId).map(tab => tab.id);
    if (!detached.length) return;
    if (groupId === -1) await chrome.tabs.ungroup(detached);
    else await chrome.tabs.group({groupId, tabIds:detached});
}

function previousTab(tabs, created, previousId) {
    // The worker may have been asleep when the source tab was activated.
    let active, opener, recent;
    for (const tab of tabs) {
        if (tab.id === created.id) continue;
        if (tab.id === previousId) return tab;
        if (tab.active) active = tab;
        if (tab.id === created.openerTabId) opener = tab;
        if (tab.lastAccessed > (recent?.lastAccessed || 0)) recent = tab;
    }
    return active || opener || recent;
}

export async function placeNewTab({id, windowId}, previousId, position, groupPosition = 'keep') {
    // Recheck the originating window after creation. The tab might already
    // have navigated, been pinned, joined a group or moved to another window.
    const tabs = await readTabs(windowId);
    const tab = tabs.find(item => item.id === id);
    if (!tab || !isNewTab(tab)) return;
    const source = previousTab(tabs, tab, previousId);
    let groupId = tab.groupId, last;
    if (position === 'afterCurrent' && source) {
        // An ordinary tab cannot split the pinned area or a split view.
        last = source.index;
        groupId = source.groupId;
        if (source.pinned) {
            while (tabs[last + 1]?.pinned) last++;
        } else if (source.splitViewId >= 0) {
            while (tabs[last + 1]?.splitViewId === source.splitViewId) last++;
        }
    } else {
        // A group can create its own tab. Otherwise inherit the source group
        // even when Chrome initially put the new tab outside it.
        if (groupId === -1 && source) groupId = source.groupId;
        if (groupId !== -1) last = tabs.findLastIndex(t => t.groupId === groupId);
        else if (groupPosition === 'end') last = tabs.findLastIndex(t => t.id !== id && t.groupId === -1);
        else last = tabs.length - 1;
    }
    // Moving a tab from before the boundary shifts the boundary one slot left.
    const index = tab.index <= last ? last : last + 1;
    if (index === tab.index && tab.groupId === groupId) return;
    await moveBlock([{...tab, groupId}], index);
}

async function orderBlock(current, target, first, end) {
    // An unchanged run costs no browser calls. Keep an anchor in the group
    // and relocate only the changed range, in a single move call.
    while (first < end && current[first].id === target[first].id) first++;
    while (first < end && current[end - 1].id === target[end - 1].id) end--;
    if (first === end) return;
    if (current[first].id === target[end - 1].id &&
        target.slice(first, end - 1).every((t, i) => current[first + i + 1].id === t.id)) {
        return moveBlock([current[first]], end - 1);
    }
    // Any in-order suffix can stay put when the prefix is moved ahead of it.
    let cut = end;
    for (let i = end - 1; i >= first; i--) {
        if (current[i].id === target[cut - 1].id) cut--;
    }
    await moveBlock(target.slice(first, cut), first);
}

// Loose tabs can straddle unrelated groups. Swap just the two loose slots
// across each boundary, without regrouping or rearranging excluded tabs.
async function orderLooseSlots(current, target, slots) {
    const positions = new Map(slots.map(i => [current[i].id, i]));
    for (const i of slots) {
        const wanted = target[i], displaced = current[i];
        if (wanted.id === displaced.id) continue;
        const from = positions.get(wanted.id);
        await moveBlock([wanted], i);
        if (from !== i + 1) await moveBlock([displaced], from);
        current[i] = wanted;
        current[from] = displaced;
        positions.set(displaced.id, from);
    }
}

export async function applyPlan(snapshot, result) {
    const {windowId} = snapshot;
    const {removed, groupPosition} = result;
    const target = result.slots || result.target;
    const current = snapshot.tabs.filter(tab => !removed.has(tab.id));
    if (removed.size) {
        await chrome.tabs.remove([...removed]);
        const fresh = await readTabs(windowId);
        if (!sameLayout(fresh, current)) throw new Error('Tabs changed during removal');
    }
    if (sameLayout(current, result.target)) return;
    if (groupPosition !== 'keep') {
        // Work inwards from the chosen edge so we never split a different group.
        const atEnd = groupPosition === 'end';
        let offset = atEnd ? current.length : current.filter(tab => tab.pinned).length;
        for (const batch of atEnd ? [...result.batches].reverse() : result.batches) {
            const id = batch.tabs[0].groupId;
            if (id === -1) continue;
            const length = batch.tabs.filter(tab => !removed.has(tab.id)).length;
            if (atEnd) offset -= length;
            if (current[offset].groupId !== id || current[offset + length - 1].groupId !== id) {
                const start = current.findIndex(tab => tab.groupId === id);
                await chrome.tabGroups.move(id, {index:offset});
                current.splice(offset, 0, ...current.splice(start, length));
            }
            if (!atEnd) offset += length;
        }
    }
    const loose = [];
    let start = 0;
    while (start < current.length) {
        const key = scopeOf(current[start]);
        let end = start;
        while (end < current.length && scopeOf(current[end]) === key) {
            if (scopeOf(target[end]) !== key) throw new Error('Scope changed');
            if (key === 'loose') loose.push(end);
            end++;
        }
        if (key !== 'loose') await orderBlock(current, target, start, end);
        start = end;
    }
    if (loose.length) {
        const end = loose.at(-1) + 1;
        if (end - loose[0] === loose.length) await orderBlock(current, target, loose[0], end);
        else await orderLooseSlots(current, target, loose);
    }
    for (const {tabs,index} of result.placements || []) await moveBlock(tabs, index);
    if (!sameLayout(await readTabs(windowId), result.target)) throw new Error('Could not verify tab order');
}
