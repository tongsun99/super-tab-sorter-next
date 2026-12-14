// Super Tab Sorter Next, tongsun99, 2026-12-14. GPL-3.0.
export const defaults = {
    sortBy: 'url', newTabPosition: 'end', groupFrom: 'leftToRight', preserveOrderWithinGroups: true,
    groupSuspendedTabs: false, tabSuspenderExtensionId: 'noogafoofpebimajpfpamcfhoaifemoa',
    sortGroupedTabs: true, dedupeGroupedTabs: true, sortGroupsByName: true,
    sortPinnedTabs: false, dedupePinnedTabs: false,
    dedupeTabs: false, dedupeMode: 'exact', dedupeRules: [],
    autoSortEnabled: false, autoSortIntervalSeconds: 300,
    autoSortOnTabCreate: true, autoSortOnTabClose: true,
    language: 'auto', theme: 'auto', toolbarAction: 'direct'
};

const choices = {
    language: ['auto', 'en', 'zh_CN'], theme: ['auto', 'light', 'dark'], sortBy: ['url', 'title', 'custom'],
    groupFrom: ['leftToRight', 'rightToLeft'], dedupeMode: ['exact', 'regex'],
    toolbarAction: ['direct', 'menu'], newTabPosition: ['end', 'afterCurrent']
};

export async function readPreferences(includeInstallFlags = false) {
    // In 0.1.0 the pinned switch governed both operations. Only inherit it
    // until the user saves the independent setting, including an explicit off.
    const flags = includeInstallFlags ? {newInstall:false, newUpdate:false} : {};
    const raw = await chrome.storage.sync.get({...defaults, ...flags, dedupePinnedTabs: null});
    if (raw.dedupePinnedTabs == null) raw.dedupePinnedTabs = raw.sortPinnedTabs;
    const settings = {...defaults, ...flags};
    for (const [key, fallback] of Object.entries(settings)) {
        if (typeof raw[key] !== typeof fallback) continue;
        if (choices[key] && !choices[key].includes(raw[key])) continue;
        if (key === 'dedupeRules' && !Array.isArray(raw[key])) continue;
        settings[key] = raw[key];
    }
    return settings;
}
