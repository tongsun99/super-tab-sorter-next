// Derived from Super Tab Sorter by Peter White. GPL-3.0.
// Rewritten by tongsun99, 2026-10-21 and 2026-12-14.
import {setLanguage, t} from './i18n.js';
import {field, initIcons} from './ui.js';
import {readPreferences} from './preferences.js';

async function openSettings() {
    await chrome.runtime.openOptionsPage();
    window.close();
}

async function activate() {
    const prefs = await readPreferences(true);
    if (prefs.newInstall || prefs.newUpdate) {
        await chrome.storage.sync.set({newInstall:false, newUpdate:false});
        await openSettings();
    } else if (prefs.toolbarAction === 'menu') {
        const [menu] = await Promise.all([import('./menu.js'), setLanguage(prefs.language)]);
        await menu.start(prefs);
    } else {
        const result = await chrome.runtime.sendMessage({type:'click_event'});
        if (result?.message !== 'success') throw new Error('Sorting unavailable');
        window.close();
    }
}

initIcons();
field('settings').addEventListener('click', openSettings);
activate().catch(async () => {
    if (!document.querySelector('[data-label=settings]').title) await setLanguage().catch(() => {});
    field('status').className = 'error';
    field('status').textContent = t('error');
});
