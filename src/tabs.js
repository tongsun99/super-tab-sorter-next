// Browser I/O for Super Tab Sorter Next, tongsun99, 2026-12-14. GPL-3.0.
import {batchesFor, scopeOf} from './organizer.js';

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
    const {target, removed, byName} = result;
    const current = snapshot.tabs.filter(tab => !removed.has(tab.id));
    if (removed.size) {
        await chrome.tabs.remove([...removed]);
        const fresh = await readTabs(windowId);
        if (!sameLayout(fresh, current)) throw new Error('Tabs changed during removal');
    }
    if (sameLayout(current, target)) return;
    if (byName) {
        // Place whole groups first. Never dissolve a group to sort its members.
        let offset = current.filter(tab => tab.pinned).length;
        for (const batch of result.batches) {
            if (!batch.group) continue;
            const length = batch.tabs.filter(tab => !removed.has(tab.id)).length;
            if (current[offset].groupId !== batch.group.id) {
                const start = current.findIndex(tab => tab.groupId === batch.group.id);
                await chrome.tabGroups.move(batch.group.id, {index:offset});
                current.splice(offset, 0, ...current.splice(start, length));
            }
            offset += length;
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
    if (!sameLayout(await readTabs(windowId), target)) throw new Error('Could not verify tab order');
}
