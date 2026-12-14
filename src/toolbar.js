// Super Tab Sorter Next · GPL-3.0 · tongsun99, 2026-12-14.
import {loadMessages} from './i18n.js';

const shortcuts = new Map([
    ['sort', 'quickSort'],
    ['dedupe', 'quickDedupe'],
    ['both', 'quickBoth']
]);

const pickerPath = 'popup.html?custom';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let opening;

async function showPicker(windowId) {
    if (!chrome.action.openPopup) return false;
    // On macOS the menu can still own focus when onClicked fires.
    await delay(80);
    const popup = chrome.runtime.getManifest().action.default_popup;
    const pickerURL = chrome.runtime.getURL(pickerPath);
    let confirm, retry, deadline;
    const visible = new Promise(resolve => { confirm = resolve; });
    function onVisible(message, sender) {
        if (message?.type === 'pickerVisible' && message.windowId === windowId &&
            sender.id === chrome.runtime.id && sender.url === pickerURL && !sender.tab) {
            confirm(true);
        }
    }
    // Keep a right click distinct from a saved direct click, including on
    // the first run. Never persist a pending intent for the next left click.
    await chrome.action.setPopup({popup:pickerPath});
    chrome.runtime.onMessage.addListener(onVisible);
    try {
        // An openPopup callback can arrive before painting or never arrive.
        // Only the visible panel in the requested window can confirm success.
        const attempt = () => chrome.action.openPopup({windowId}).catch(() => {});
        retry = setTimeout(attempt, 400);
        deadline = setTimeout(() => confirm(false), 1100);
        attempt();
        return await visible;
    } finally {
        clearTimeout(retry);
        clearTimeout(deadline);
        chrome.runtime.onMessage.removeListener(onVisible);
        await chrome.action.setPopup({popup});
    }
}

async function reportFailure(tabId) {
    if (!Number.isInteger(tabId) || tabId < 0) return;
    await Promise.all([
        chrome.action.setTitle({tabId, title:chrome.i18n.getMessage('pickerUnavailable')}),
        chrome.action.setBadgeText({tabId, text:'!'})
    ]);
    setTimeout(() => {
        // The tab may have closed since the click.
        chrome.action.setTitle({tabId, title:chrome.runtime.getManifest().action.default_title}).catch(() => {});
        chrome.action.setBadgeText({tabId, text:''}).catch(() => {});
    }, 5000);
}

export async function installToolbarMenu(language) {
    const {messages} = await loadMessages(language);
    await chrome.contextMenus.removeAll();
    const add = (id, key) => {
        const item = key ? {title:messages[key].message} : {type:'separator'};
        chrome.contextMenus.create({id, contexts:['action'], ...item}, () => {
            if (chrome.runtime.lastError) console.warn(chrome.runtime.lastError.message);
        });
    };
    shortcuts.forEach((key, id) => add(id, key));
    add('separator');
    add('custom', 'quickCustom');
}

export async function handleToolbarMenu(id, tab, organize) {
    const windowId = tab?.windowId;
    if (!Number.isInteger(windowId) || windowId < 0) return;
    if (shortcuts.has(id)) return organize({type:'shortcut', windowId, action:id});
    if (id !== 'custom') return;

    // Only one writer may change the toolbar URL. Coalesce repeated clicks in
    // the same window without blocking sorting or deduplication behind the UI.
    if (opening?.windowId === windowId) return opening.promise;
    const previous = opening?.promise.catch(() => {}) ?? Promise.resolve();
    const promise = previous.then(() => showPicker(windowId));
    opening = {windowId, promise};
    try {
        const shown = await promise;
        if (!shown) await reportFailure(tab.id);
        return shown;
    } finally {
        if (opening?.promise === promise) opening = undefined;
    }
}
