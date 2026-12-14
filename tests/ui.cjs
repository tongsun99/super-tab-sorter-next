// GPL-3.0, tongsun99, 2026-10-21. Real browser UI tests with mocked Chrome storage.
// Install Playwright to run; STSN_CHROME_PATH can point at an installed Chrome.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../src');
const version = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version;
const output = path.resolve(__dirname, '../test-results');
const contentTypes = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const server = http.createServer((request, response) => {
    const file = path.resolve(root, '.' + decodeURI(new URL(request.url,'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { response.writeHead(404); response.end(); return; }
    response.setHeader('Content-Type', contentTypes[path.extname(file)] || 'text/plain; charset=utf-8');
    response.end(fs.readFileSync(file));
});
(async () => {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ headless:true, ignoreDefaultArgs:['--enable-features=CDPScreenshotNewSurface'], ...(process.env.STSN_CHROME_PATH ? {executablePath:process.env.STSN_CHROME_PATH} : {}) });
    try {
        const page = await browser.newPage({viewport:{width:1280,height:800}});
        const errors = [];
        page.setDefaultTimeout(4500);
        const section = key => page.locator('[data-section="' + key + '"]').click();
        const choice = (key, value) => page.locator('input[name="' + key + '"][value="' + value + '"]');
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(version => {
            // localStorage only emulates the Chrome API here; production uses storage.sync.
            window.chrome ??= {};
            chrome.i18n = {getUILanguage:()=>'zh-CN'};
            window.popupActions = [];
            window.close = () => window.popupActions.push('closed');
            chrome.runtime = {
                getURL:p=>`${location.origin}/${p}`,getManifest:()=>({version}),
                openOptionsPage:async()=>window.popupActions.push('options'),
                sendMessage:async request=>{
                    window.popupActions.push(request.type);
                    return {message:'success'};
                }
            };
            chrome.storage = {sync:{
                async get(defaults) {
                    const stored = JSON.parse(localStorage.getItem('preferences') || '{"sortBy":"custom","preserveOrderWithinGroups":false}');
                    return Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,stored[key]??value]));
                },
                async set(values) {
                    if (window.failSave) throw new Error('Storage unavailable');
                    localStorage.setItem('preferences',JSON.stringify({...JSON.parse(localStorage.getItem('preferences')||'{}'),...values}));
                }
            }};
        }, version);
        await page.goto(origin+'/options.html');
        await page.getByRole('heading',{name:'排序规则',exact:true}).waitFor();
        assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
        assert.equal(await page.locator('[name=sortBy]:checked').inputValue(),'custom');
        assert.equal(await page.locator('#preserveOrderWithinGroups').isChecked(),false);
        assert.equal(await page.locator('#save').isDisabled(),true);
        assert.equal(await page.locator('#autoSortIntervalSeconds').isDisabled(),true);
        assert.ok(await choice('dedupeMode','exact').isChecked());
        assert.equal(await page.locator('#toolbarAction').inputValue(),'direct');
        const position=page.locator('#newTabPosition');
        const positionOptions=page.locator('#newTabPosition option');
        const looseTabs=page.locator('#samples .batch:last-child .sample .truncate');
        assert.equal(await position.inputValue(),'end');
        assert.deepEqual(await positionOptions.allTextContents(),['最下方','当前标签页下方']);
        await looseTabs.last().filter({hasText:'新标签页'}).waitFor();
        await position.selectOption('afterCurrent');
        await looseTabs.nth(1).filter({hasText:'新标签页'}).waitFor();
        assert.deepEqual(await looseTabs.allTextContents(),['GitHub · PR #42','新标签页','MDN · 标签页 API']);
        await page.locator('#cancel').click();
        assert.equal(await position.inputValue(),'end');
        const layout=()=>page.locator('form').evaluate(e=>{
            const {x,y,width,height}=e.getBoundingClientRect();
            return [x,y,width,height];
        });
        const ink=()=>page.locator('body').evaluate(e=>getComputedStyle(e).color);
        const theme=page.locator('#theme');
        assert.equal(await theme.inputValue(),'auto');
        await page.emulateMedia({colorScheme:'dark'});
        const darkInk=await ink();
        await theme.selectOption('light');
        const lightInk=await ink();
        assert.notEqual(lightInk,darkInk);
        await page.locator('#cancel').click();
        assert.equal(await theme.inputValue(),'auto');
        assert.equal(await ink(),darkInk);
        await page.emulateMedia({colorScheme:'light'});
        assert.equal(await ink(),lightInk);
        await page.setViewportSize({width:1920,height:1080});
        assert.deepEqual(await layout(),[0,0,1920,1080]);
        await page.locator('#toggle-preview').click();
        assert.ok(await page.locator('#preview').isHidden());
        assert.deepEqual(await layout(),[0,0,1920,1080]);
        await page.locator('#toggle-preview').click();
        await page.setViewportSize({width:1280,height:800});
        assert.equal(await page.locator('#sorting .shortcut, #menu-shortcut, #sorting [data-i18n=toolbarTitle]').count(),0);
        assert.doesNotMatch(await page.locator('#sorting').innerText(),/工具栏快捷操作|左键点击图标|右键点击图标/);
        await page.getByRole('button',{name:'其他',exact:true}).click();
        await page.getByRole('heading',{name:'其他',exact:true}).waitFor();
        const checkToolbarLabels = async labels => {
            assert.deepEqual(await page.locator('#toolbarAction option').allTextContents(),labels);
            assert.equal(await page.locator('#advanced #quick-items').textContent(),labels.join(' · '));
            const hint = await page.locator('#toolbar-hint').textContent();
            for (const label of labels) assert.ok(hint.includes(label),hint);
        };
        await checkToolbarLabels(['按默认配置整理','自定义整理']);
        await page.locator('#toolbarAction').selectOption('menu');
        assert.equal(await page.locator('#toolbarAction option:checked').textContent(),'自定义整理');
        await page.locator('#cancel').click();
        assert.equal(await page.locator('#toolbarAction').inputValue(),'direct');
        await section('sorting');
        await theme.selectOption('dark');
        await page.locator('#language').selectOption('en');
        await page.getByRole('heading',{name:'Sorting',exact:true}).waitFor();
        await checkToolbarLabels(['Use saved settings','Custom cleanup']);
        assert.deepEqual(await positionOptions.allTextContents(),['At the bottom','Below the current tab']);
        await position.selectOption('afterCurrent');
        assert.equal(await theme.inputValue(),'dark');
        assert.equal(await ink(),darkInk);
        await choice('sortBy','url').check();
        await looseTabs.nth(1).filter({hasText:'New Tab'}).waitFor();
        await position.selectOption('end');
        await looseTabs.last().filter({hasText:'New Tab'}).waitFor();
        await position.selectOption('afterCurrent');
        assert.equal(await page.locator('#groupFrom').isDisabled(),true);
        await section('automation');
        await page.locator('#autoSortEnabled').check();
        await page.locator('#autoSortIntervalSeconds').fill('5');
        await section('duplicates');
        await page.locator('#dedupeTabs').check();
        await page.locator('#save').click();
        await page.getByRole('status').filter({hasText:'Settings saved'}).waitFor();
        await page.reload();
        await page.getByRole('heading',{name:'Sorting',exact:true}).waitFor();
        assert.equal(await page.locator('#language').inputValue(),'en');
        assert.equal(await position.inputValue(),'afterCurrent');
        assert.equal(await theme.inputValue(),'dark');
        assert.equal(await ink(),darkInk);
        assert.equal(await page.locator('#autoSortIntervalSeconds').inputValue(),'5');
        assert.equal(await page.locator('#dedupeTabs').isChecked(),true);
        assert.equal(await page.locator('#save').isDisabled(),true);
        await theme.selectOption('auto');
        assert.equal(await ink(),lightInk);
        assert.equal(await page.locator('#language').inputValue(),'en');
        await section('automation');
        await page.locator('#autoSortIntervalSeconds').fill('0');
        await page.locator('#save').click();
        assert.equal(await page.locator('#autoSortIntervalSeconds').evaluate(e=>e.validity.rangeUnderflow),true);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('preferences')).autoSortIntervalSeconds),5);
        await page.locator('#autoSortIntervalSeconds').fill('3601');
        assert.equal(await page.locator('#autoSortIntervalSeconds').evaluate(e=>e.validity.rangeOverflow),true);
        await page.locator('#autoSortIntervalSeconds').fill('300');
        await page.evaluate(()=>window.failSave=true);
        await page.locator('#save').click();
        await page.locator('#status[data-error="true"]').waitFor();
        assert.equal(await page.locator('#save').isEnabled(),true);
        await page.evaluate(()=>window.failSave=false);
        await section('advanced');
        await page.getByRole('heading',{name:'Other',exact:true}).waitFor();
        await page.locator('summary[data-i18n="suspendedOptions"]').click();
        await page.locator('#groupSuspendedTabs').check();
        assert.equal(await page.locator('#tabSuspenderExtensionId').isDisabled(),true);
        await page.locator('#groupSuspendedTabs').uncheck();
        assert.equal(await page.locator('#tabSuspenderExtensionId').isEnabled(),true);
        await page.locator('summary[data-i18n="suspendedOptions"]').click();
        await section('automation');
        await page.locator('#autoSortEnabled').uncheck();
        await page.locator('#save').click();
        await page.getByRole('status').filter({hasText:'Settings saved'}).waitFor();
        await section('duplicates');
        await choice('dedupeMode','regex').check();
        await page.locator('#bilibili-rule').click();
        const firstPattern = await page.locator('.rule-pattern').inputValue();
        await page.locator('#add-rule').click();
        await page.locator('.rule-pattern').nth(1).fill('^https://example\\.com/(.*)$');
        await page.locator('.rule-replacement').nth(1).fill('https://example.com/');
        await page.locator('.move-up').nth(1).click();
        assert.equal(await page.locator('.rule-pattern').first().inputValue(), '^https://example\\.com/(.*)$');
        await page.locator('.move-down').first().click();
        assert.equal(await page.locator('.rule-pattern').first().inputValue(), firstPattern);
        await page.locator('.remove-rule').nth(1).click();
        await page.locator('summary[data-i18n="testRules"]').click();
        await page.locator('#test-urls').fill('https://www.bilibili.com/\nhttps://www.bilibili.com/?spm_id_from=333.1007.0.0\nhttps://www.bilibili.com/video/BV123/?p=2\nnot a URL');
        await page.locator('#test-rules').click();
        const previews = await page.locator('.test-result').allTextContents();
        assert.ok(previews[0].includes('Duplicate set 1') && previews[1].includes('Duplicate set 1'));
        assert.ok(previews[2].includes('No matching rule'));
        assert.ok(previews[3].includes('Invalid URL'));
        await page.locator('.rule-pattern').fill('[');
        await page.locator('#save').click();
        assert.equal(await page.locator('.rule-pattern').evaluate(e=>e.validity.customError), true);
        assert.notEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('preferences')).dedupeMode), 'regex');
        await page.locator('.rule-pattern').fill(firstPattern);
        await page.locator('#save').click();
        await page.getByRole('status').filter({hasText:'Settings saved'}).waitFor();
        // Chrome may alphabetize object keys when returning nested sync data.
        await page.evaluate(()=>{
            const p=JSON.parse(localStorage.getItem('preferences'));
            p.dedupeRules=p.dedupeRules.map(({flags,pattern,replacement})=>({flags,pattern,replacement}));
            localStorage.setItem('preferences',JSON.stringify(p));
        });
        await page.reload();
        await page.getByRole('heading',{name:'Sorting',exact:true}).waitFor();
        assert.equal(await page.locator('[name=dedupeMode]:checked').inputValue(), 'regex');
        assert.ok(await page.locator('#save').isDisabled());
        assert.equal(await page.locator('.rule-pattern').inputValue(), firstPattern);
        assert.equal(await page.locator('.rule-replacement').inputValue(), '$1');
        assert.equal(await page.locator('.rule-number').textContent(), '1');
        fs.mkdirSync(output,{recursive:true});
        await page.screenshot({path:path.join(output,'settings-en.png'),fullPage:true});
        await page.locator('#language').selectOption('zh_CN');
        await page.getByRole('heading',{name:'排序规则',exact:true}).waitFor();
        await page.locator('#save').click();
        await page.getByRole('status').filter({hasText:'设置已保存'}).waitFor();
        await page.screenshot({path:path.join(output,'settings-zh.png'),fullPage:true});
        await page.setViewportSize({width:1512,height:930});
        await theme.selectOption('dark');
        await page.screenshot({path:path.join(output,'settings-zh-dark.png')});
        await section('advanced');
        await page.screenshot({path:path.join(output,'toolbar-zh-dark.png')});
        await page.locator('#cancel').click();
        await page.setViewportSize({width:1280,height:800});
        await section('duplicates');
        await page.locator('summary[data-i18n="testRules"]').click();
        await page.locator('#test-urls').fill('https://www.bilibili.com/\nhttps://www.bilibili.com/?spm_id_from=333.1007.0.0\nhttps://www.bilibili.com/video/BV123/?p=2');
        await page.locator('#test-rules').click();
        assert.equal(await page.locator('.test-result').filter({hasText:'重复组 1'}).count(), 2);
        await page.screenshot({path:path.join(output,'regex-preview-zh.png'),fullPage:true});
        await page.setViewportSize({width:390,height:844});
        await page.evaluate(()=>scrollTo(0,0));
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        await page.screenshot({path:path.join(output,'settings-mobile.png'),fullPage:true});
        await page.emulateMedia({colorScheme:'dark'});
        await page.screenshot({path:path.join(output,'settings-dark.png'),fullPage:true});
        await section('groups');
        await page.locator('#sortGroupedTabs').uncheck();
        assert.ok(await page.locator('#sortGroupsByName').isDisabled());
        await page.locator('#dedupePinnedTabs').check();
        await page.locator('#after').click();
        await page.locator('.batch .removed').first().waitFor();
        await page.locator('#before').click();
        await page.locator('.batch .removed').first().waitFor({state:'detached'});
        await page.locator('#after').click();
        await section('advanced');
        await page.locator('#defaults').click();
        assert.equal(await choice('sortBy','url').isChecked(),true);
        assert.equal(await position.inputValue(),'end');
        assert.equal(await page.locator('#dedupeTabs').isChecked(),false);
        await page.locator('#cancel').click();
        assert.equal(await position.inputValue(),'afterCurrent');
        assert.equal(await choice('dedupeMode','regex').isChecked(),true);
        for (const lang of ['en', 'zh_CN']) {
            await page.locator('#language').selectOption(lang);
            for (const width of [320,390,605,681,840,940,941,990,1024,1151,1280,1512,1920]) {
                await page.setViewportSize({width,height:800});
                if(width>940)assert.deepEqual(await layout(),[0,0,width,800]);
                for (const key of ['sorting','groups','duplicates','automation','advanced']) {
                    await section(key);
                    const overflow = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('section:not([hidden]), .box, #sections, header, .sidebar, #preview, .save-bar')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.className));
                    assert.deepEqual(overflow, [], lang + ' / ' + key + ' / ' + width + ': ' + overflow.join(','));
                }
            }
        }
        for (const flag of ['newInstall','newUpdate']) {
            await page.evaluate(key=>localStorage.setItem('preferences',JSON.stringify({[key]:true,toolbarAction:'menu'})),flag);
            await page.goto(origin+'/popup.html');
            await page.waitForFunction(()=>window.popupActions.includes('closed'));
            assert.deepEqual(await page.evaluate(()=>window.popupActions),['options','closed']);
            assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem('preferences'))[key],flag),false);
        }
        for (const enabled of [false,true]) {
            await page.evaluate(autoSortEnabled=>localStorage.setItem('preferences',JSON.stringify({autoSortEnabled})),enabled);
            await page.reload();
            await page.waitForFunction(()=>window.popupActions.includes('closed'));
            assert.deepEqual(await page.evaluate(()=>window.popupActions),['click_event','closed']);
        }
        assert.deepEqual(errors,[]);
        console.log('UI checks passed: legacy settings, browser locale, English/Chinese switch, persistence, dependent controls, validation, save failure/retry, regex rule editing/reordering/validation/preview, mobile layout.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; }).finally(()=>server.close());
