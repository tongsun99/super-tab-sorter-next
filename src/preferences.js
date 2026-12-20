// Super Tab Sorter Next, tongsun99, 2026-12-14. GPL-3.0.
export const defaults = {
    sortBy: 'url', newTabPosition: 'end', groupFrom: 'leftToRight', preserveOrderWithinGroups: true,
    groupSuspendedTabs: false, tabSuspenderExtensionId: 'noogafoofpebimajpfpamcfhoaifemoa',
    sortGroupedTabs: true, dedupeGroupedTabs: true,
    groupPosition: 'start', groupSortBy: 'title', groupCreationOrder: 'asc',
    sortPinnedTabs: false, dedupePinnedTabs: false,
    dedupeTabs: false, dedupeMode: 'exact', dedupeRules: [],
    autoSortEnabled: false, autoSortIntervalSeconds: 0.1,
    autoSortOnTabCreate: true, autoSortOnTabClose: true,
    language: 'auto', theme: 'auto', toolbarAction: 'direct'
};

const choices = {
    language: ['auto', 'en', 'zh_CN'], theme: ['auto', 'light', 'dark'], sortBy: ['url', 'title', 'custom'],
    groupFrom: ['leftToRight', 'rightToLeft'], dedupeMode: ['exact', 'regex'],
    toolbarAction: ['direct', 'menu'], newTabPosition: ['end', 'afterCurrent'],
    groupPosition: ['keep', 'start', 'end'], groupSortBy: ['title', 'creation'], groupCreationOrder: ['asc', 'desc']
};

export async function readPreferences(includeInstallFlags = false) {
    // In 0.1.0 the pinned switch governed both operations. Only inherit it
    // until the user saves the independent setting, including an explicit off.
    const flags = includeInstallFlags ? {newInstall:false, newUpdate:false} : {};
    const raw = await chrome.storage.sync.get({...defaults, ...flags, dedupePinnedTabs: null,
        groupPosition: null, sortGroupsByName: null, autoSortIntervalDefaultUpdated: false});
    // Migrate the old built-in 300-second default once. A later user choice of
    // 300 seconds remains untouched because the marker is then already saved.
    if (!raw.autoSortIntervalDefaultUpdated && raw.autoSortIntervalSeconds === 300 &&
        typeof chrome.storage.sync.set === 'function') {
        raw.autoSortIntervalSeconds = defaults.autoSortIntervalSeconds;
        await chrome.storage.sync.set({autoSortIntervalSeconds:raw.autoSortIntervalSeconds,
            autoSortIntervalDefaultUpdated:true});
    }
    if (raw.dedupePinnedTabs == null) raw.dedupePinnedTabs = raw.sortPinnedTabs;
    // The old name switch also moved all groups ahead of ungrouped tabs.
    if (raw.groupPosition == null && raw.sortGroupsByName === false) raw.groupPosition = 'keep';
    const settings = {...defaults, ...flags};
    for (const [key, fallback] of Object.entries(settings)) {
        if (typeof raw[key] !== typeof fallback) continue;
        if (choices[key] && !choices[key].includes(raw[key])) continue;
        if (key === 'dedupeRules' && !Array.isArray(raw[key])) continue;
        settings[key] = raw[key];
    }
    return settings;
}
