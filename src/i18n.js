// Copyright (c) 2026 tongsun99. GPL-3.0. Modified 2026-12-14.
let messages = {};
export async function loadMessages(preference = 'auto') {
    const requested = preference === 'auto' ? chrome.i18n.getUILanguage() : preference;
    const locale = requested.toLowerCase().startsWith('zh') ? 'zh_CN' : 'en';
    const response = await fetch(chrome.runtime.getURL(`_locales/${locale}/messages.json`));
    if (!response.ok) throw new Error('Unable to load translations');
    return {locale, messages: await response.json()};
}
export async function setLanguage(preference = 'auto') {
    const loaded = await loadMessages(preference);
    const {locale} = loaded;
    messages = loaded.messages;
    document.documentElement.lang = locale === 'zh_CN' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(element => {
        element.textContent = t(element.dataset.i18n);
    });
    document.querySelectorAll('[data-label]').forEach(element => {
        element.title = t(element.dataset.label);
        element.setAttribute('aria-label', element.title);
    });
    document.title = t('extensionName');
}
export function t(key, ...values) {
    const message = messages[key]?.message || key;
    return message.replace(/\{(\d+)\}/g, (_, i) => values[i] ?? '');
}
