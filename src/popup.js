// Derived from Super Tab Sorter by Peter White. GPL-3.0.
// Rewritten by tongsun99, 2026-10-21 and 2026-12-14.
import {setLanguage, t} from './i18n.js';
import {field, initIcons} from './ui.js';
import {readPreferences} from './preferences.js';

async function openSettings() {
    await chrome.runtime.openOptionsPage();
    window.close();
}

function confirmVisible(windowId) {
    // A popup document can exist while the native frame is still hidden.
    function check() {
        if (document.visibilityState !== 'visible' || field('menu').hidden) return;
        document.removeEventListener('visibilitychange', check);
        chrome.runtime.sendMessage({type:'pickerVisible', windowId}).catch(() => {});
    }
    document.addEventListener('visibilitychange', check);
    check();
}

async function activate() {
    const custom = new URLSearchParams(location.search).has('custom');
    const prefs = await readPreferences(true);
    document.documentElement.dataset.theme = prefs.theme;
    if (!custom && (prefs.newInstall || prefs.newUpdate)) {
        await chrome.storage.sync.set({newInstall:false, newUpdate:false});
        await openSettings();
    } else if (custom || prefs.toolbarAction === 'menu') {
        const [menu] = await Promise.all([import('./menu.js'), setLanguage(prefs.language)]);
        const windowId = await menu.start(prefs);
        if (custom) confirmVisible(windowId);
    } else {
        const windowId = (await chrome.windows.getCurrent()).id;
        const result = await chrome.runtime.sendMessage({type:'click_event', windowId});
        if (result?.message !== 'success') throw new Error('Sorting unavailable');
        window.close();
    }
}

// Chrome keeps its popup hidden until the initial load completes. External
// SVG <use> elements created during that load can keep it pending indefinitely.
window.addEventListener('load', () => {
    initIcons();
    field('settings').addEventListener('click', openSettings);
    activate().catch(async () => {
        if (!document.querySelector('[data-label=settings]').title) await setLanguage().catch(() => {});
        field('status').className = 'error';
        field('status').textContent = t('error');
    });
}, {once:true});
