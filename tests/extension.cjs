// GPL-3.0, tongsun99, 2026-10-21. Smoke test in an isolated, real extension profile.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const assert = require('node:assert/strict');
const version = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/manifest.json'), 'utf8')).version;
const server = http.createServer((request,response) => {
    const title = new URL(request.url,'http://localhost').searchParams.get('title') || 'Tab';
    response.setHeader('Content-Type','text/html; charset=utf-8');
    response.end(`<title>${title.replace(/[^A-Za-z ]/g,'')}</title><p>Extension test</p>`);
});
let context;
let profile;
const headless=process.env.STSN_HEADFUL!=='1';
async function until(page, predicate, argument) {
    const deadline=Date.now()+10000;
    while (Date.now()<deadline) {
        if (await page.evaluate(predicate,argument)) return;
        await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw new Error('Timed out waiting for native tab operations');
}

async function checkNewTabPositions(page, origin) {
    const fixture=await page.evaluate(async origin=>{
        await chrome.storage.sync.set({newTabPosition:'end',autoSortEnabled:false,sortBy:'title',
            dedupeTabs:false,groupPosition:'keep'});
        const win=await chrome.windows.create({url:origin+'/?title=C',focused:true});
        const windowId=win.id, c=win.tabs[0].id;
        const add=async title=>(await chrome.tabs.create({windowId,active:false,url:origin+'/?title='+title})).id;
        const a=await add('A'),b=await add('B');
        const group=await chrome.tabs.group({createProperties:{windowId},tabIds:[c,a]});
        return {windowId,a,b,c,group,origin};
    },origin);
    const {windowId,a,b,c,group}=fixture;
    const layout=()=>page.evaluate(async windowId=>(await chrome.tabs.query({windowId})).map(t=>t.id),windowId);
    await until(page,async windowId=>(await chrome.tabs.query({windowId})).every(t=>t.status==='complete'),windowId);
    // Creating a tab explicitly in a group takes precedence over a loose source.
    const first=await page.evaluate(async ({windowId,group,b})=>{
        await chrome.tabs.update(b,{active:true});
        const t=await chrome.tabs.create({windowId,index:1,active:true});
        if(t.groupId!==group)await chrome.tabs.group({groupId:group,tabIds:t.id});
        return t.id;
    },fixture);
    const atGroupEnd=async ({id,group})=>{
        const t=await chrome.tabs.get(id);
        return t.active && t.index===2 && t.groupId===group;
    };
    await until(page,atGroupEnd,{id:first,group});
    assert.deepEqual(await layout(),[c,a,first,b]);
    // Chrome may also open a loose tab at the far end from a grouped source.
    const inherited=await page.evaluate(async ({windowId,c,first})=>{
        await chrome.tabs.remove(first);
        await chrome.tabs.update(c,{active:true});
        return (await chrome.tabs.create({windowId,active:true})).id;
    },{...fixture,first});
    await until(page,atGroupEnd,{id:inherited,group});
    assert.deepEqual(await layout(),[c,a,inherited,b]);
    await page.evaluate(()=>chrome.runtime.sendMessage({type:'click_event'}));
    assert.deepEqual(await layout(),[a,c,inherited,b]);
    const next=await page.evaluate(async ({windowId,a,inherited})=>{
        await chrome.tabs.remove(inherited);
        await chrome.storage.sync.set({newTabPosition:'afterCurrent'});
        await chrome.tabs.update(a,{active:true});
        return (await chrome.tabs.create({windowId,active:true})).id;
    },{...fixture,inherited});
    await until(page,async ({next,group})=>{
        const t=await chrome.tabs.get(next);
        return t.index===1 && t.groupId===group && t.active;
    },{next,group});
    assert.deepEqual(await layout(),[a,next,c,b]);
    const blank=await page.evaluate(async ({windowId,c,a,next})=>{
        await chrome.tabs.remove(next);
        await chrome.tabs.ungroup([c,a]);
        await chrome.tabs.update(a,{active:true});
        await chrome.storage.sync.set({autoSortEnabled:true,autoSortOnTabCreate:true,autoSortOnTabClose:false});
        return (await chrome.tabs.create({windowId,active:true})).id;
    },{...fixture,next});
    // Waiting for C to move proves the automatic pass actually ran.
    await until(page,async c=>(await chrome.tabs.get(c)).index===3,c);
    assert.deepEqual(await layout(),[a,blank,b,c]);
    await page.evaluate(({blank,origin})=>chrome.tabs.update(blank,{url:origin+'/?title=Z'}),{blank,origin});
    await until(page,async id=>(await chrome.tabs.get(id)).index===3,blank);
    assert.deepEqual(await layout(),[a,b,c,blank]);
    const last=await page.evaluate(async windowId=>{
        await chrome.storage.sync.set({newTabPosition:'end',sortBy:'url'});
        return (await chrome.tabs.create({windowId,index:0,active:false})).id;
    },windowId);
    await until(page,async id=>(await chrome.tabs.get(id)).index===4,last);
    await page.evaluate(()=>chrome.runtime.sendMessage({type:'click_event'}));
    assert.deepEqual(await layout(),[a,b,c,blank,last]);
    // With an excluded group at the end of the strip, ordinary loose slots
    // cannot reach the bottom. A window sort may move the New Tab page past it.
    const trailing=await page.evaluate(async ({windowId,c,blank})=>{
        await chrome.storage.sync.set({autoSortEnabled:false,sortGroupedTabs:false});
        const groupId=await chrome.tabs.group({createProperties:{windowId},tabIds:[c,blank]});
        await chrome.tabGroups.move(groupId,{index:-1});
        return groupId;
    },{windowId,c,blank});
    assert.deepEqual(await layout(),[a,b,last,c,blank]);
    await page.evaluate(()=>chrome.runtime.sendMessage({type:'click_event'}));
    assert.deepEqual(await layout(),[a,b,c,blank,last]);
    // Already at the correct index, but outside an excluded trailing group.
    const atEdge=await page.evaluate(async ({last,windowId,c})=>{
        await chrome.tabs.remove(last);
        await chrome.tabs.update(c,{active:true});
        return (await chrome.tabs.create({windowId,active:true})).id;
    },{last,windowId,c});
    await until(page,async ({atEdge,trailing})=>{
        const t=await chrome.tabs.get(atEdge);
        return t.groupId===trailing && t.index===4;
    },{atEdge,trailing});
    assert.deepEqual(await layout(),[a,b,c,blank,atEdge]);
    assert.deepEqual(await page.evaluate(async groupId=>(await chrome.tabs.query({groupId})).map(t=>t.id),trailing),[c,blank,atEdge]);
    // A loose New Tab must not displace a group explicitly kept at the bottom.
    const loose=await page.evaluate(async ({windowId,a})=>{
        await chrome.storage.sync.set({sortGroupedTabs:true,groupPosition:'end',groupSortBy:'creation'});
        await chrome.tabs.update(a,{active:true});
        return (await chrome.tabs.create({windowId,active:true})).id;
    },fixture);
    await until(page,async id=>(await chrome.tabs.get(id)).index===2,loose);
    await page.evaluate(()=>chrome.runtime.sendMessage({type:'click_event'}));
    assert.deepEqual(await layout(),[a,b,loose,c,blank,atEdge]);
    assert.equal(await page.evaluate(async id=>(await chrome.tabs.get(id)).groupId,loose),-1);
    await page.evaluate(async windowId=>{
        await chrome.storage.sync.set({autoSortEnabled:false,autoSortOnTabClose:true});
        await chrome.windows.remove(windowId);
    },windowId);
    console.log('Native Chrome New Tab checks passed: group and window ends, below the current tab, automatic ordering and navigation.');
}

(async()=>{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin=`http://127.0.0.1:${server.address().port}`;
    profile=fs.mkdtempSync(path.join(os.tmpdir(),'stsn-extension-'));
    context=await chromium.launchPersistentContext(profile,{
        headless, args:['--enable-unsafe-extension-debugging'], ignoreDefaultArgs:['--disable-extensions','--enable-features=CDPScreenshotNewSurface'],
        ...(process.env.STSN_CHROME_PATH ? {executablePath:process.env.STSN_CHROME_PATH}: {})
    });
    const session=await context.browser().newBrowserCDPSession();
    const {id}=await session.send('Extensions.loadUnpacked',{path:process.env.STSN_EXTENSION_PATH || path.resolve(__dirname,'../src')});
    const page=await context.newPage();
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`chrome-extension://${id}/options.html`);
    await page.locator('#version').filter({hasText:`v${version}`}).waitFor();
    const manifest=await page.evaluate(()=>chrome.runtime.getManifest());
    assert.equal(manifest.name,'Super Tab Sorter Next');
    assert.equal(manifest.version,version);
    assert.deepEqual(manifest.permissions,['tabs','tabGroups','storage','alarms','contextMenus']);
    await until(page,async()=>{
        try {
            for (const id of ['default','custom']) await chrome.contextMenus.update(id,{});
            return true;
        } catch {return false;}
    });
    const staleItems=await page.evaluate(async()=>{
        const found=[];
        for (const id of ['sort','dedupe','both','separator']) {
            try { await chrome.contextMenus.update(id,{}); found.push(id); }
            catch { /* Removed items are expected to reject updates. */ }
        }
        return found;
    });
    assert.deepEqual(staleItems,[]);
    // Check that every declared toolbar icon decodes and can be republished.
    assert.ok(manifest.action.default_icon['32']);
    await page.evaluate(async () => {
        const paths=chrome.runtime.getManifest().action.default_icon;
        for (const [size,path] of Object.entries(paths)) {
            const image=new Image();
            image.src=chrome.runtime.getURL(path);
            await image.decode();
            if (image.naturalWidth!==Number(size) || image.naturalHeight!==Number(size)) throw new Error('Invalid toolbar icon size');
        }
        await chrome.action.setIcon({path:paths});
    });
    await page.locator('#language').selectOption('zh_CN');
    await page.getByRole('heading',{name:'排序规则',exact:true}).waitFor();
    await page.locator('#save').click();
    await page.getByRole('status').filter({hasText:'设置已保存'}).waitFor();
    await page.reload();
    await page.getByRole('heading',{name:'排序规则',exact:true}).waitFor();
    const output=path.resolve(__dirname,'../test-results');
    fs.mkdirSync(output,{recursive:true});
    await page.setViewportSize({width:1280,height:800});
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:path.join(output,'store-zh.png'),fullPage:true,clip:{x:0,y:0,width:1280,height:800}});
    await page.locator('#language').selectOption('en');
    await page.getByRole('heading',{name:'Sorting',exact:true}).waitFor();
    await page.locator('#save').click();
    await page.getByRole('status').filter({hasText:'Settings saved'}).waitFor();
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:path.join(output,'store-en.png'),fullPage:true,clip:{x:0,y:0,width:1280,height:800}});
    // Round-trip the real sync store (which reorders nested object fields).
    await page.evaluate(async()=>{
        const {BILIBILI_HOME_RULE}=await import('./dedupe-rules.js');
        await chrome.storage.sync.set({dedupeMode:'regex',dedupeRules:[BILIBILI_HOME_RULE],theme:'dark'});
    });
    await page.reload();
    await page.getByRole('heading',{name:'Sorting',exact:true}).waitFor();
    assert.equal(await page.locator('#save').isDisabled(),true);
    assert.equal(await page.locator('#theme').inputValue(),'dark');
    assert.equal(await page.locator('html').evaluate(e=>getComputedStyle(e).colorScheme),'dark');
    // Call the same handler as Chrome's icon menu. Never inject an action into
    // the real user's browser. The only window here belongs to the test profile.
    const checkPicker=async (toolbarAction,autoSortEnabled)=>{
        const picker=await page.evaluate(async settings=>{
            const {handleToolbarMenu}=await import('./toolbar.js');
            const tab=await chrome.tabs.getCurrent();
            const getIds=async()=>(await chrome.tabs.query({windowId:tab.windowId})).map(t=>t.id);
            const getPopup=()=>chrome.action.getPopup({tabId:tab.id});
            const windows=async()=>(await chrome.windows.getAll()).map(w=>w.id);
            await chrome.storage.sync.set({...settings,dedupeTabs:true});
            const before=await getIds(), popup=await getPopup(), initial=await windows();
            const opened=await handleToolbarMenu('custom',tab,()=>{throw Error('Unexpected action');});
            const open=await chrome.runtime.getContexts({contextTypes:['POPUP']});
            const panels=chrome.extension.getViews({type:'popup'}).map(p=>{
                const buttons=p.document.querySelectorAll('#menu:not([hidden]) [data-scope=window] .run');
                return {visibility:p.document.visibilityState,ready:p.document.readyState,buttons:buttons.length,
                    managed:[...buttons].filter(b=>b.disabled&&b.classList.contains('automatic')).length};
            });
            return {opened,before,after:await getIds(),initial,windows:await windows(),panels,popup,restored:await getPopup(),
                open:open.map(item=>item.documentUrl),saved:await chrome.storage.sync.get(['toolbarAction','newInstall'])};
        },{toolbarAction,autoSortEnabled});
        assert.deepEqual(picker.windows,picker.initial);
        assert.deepEqual(picker.before,picker.after);
        assert.equal(picker.popup,picker.restored);
        assert.equal(picker.saved.toolbarAction,toolbarAction);
        assert.equal(picker.saved.newInstall,true);
        assert.deepEqual(picker.open,[`chrome-extension://${id}/popup.html?custom`]);
        // A hidden document can contain all three buttons without Chrome showing it.
        assert.deepEqual(picker.panels,[{visibility:'visible',ready:'complete',buttons:3,managed:autoSortEnabled?3:0}]);
        assert.equal(picker.opened,true);
        await page.evaluate(()=>chrome.extension.getViews({type:'popup'})[0].close());
        await until(page,async()=>(await chrome.runtime.getContexts({contextTypes:['POPUP']})).length===0);
    };
    for(const toolbarAction of ['direct','menu']) {
        for (const auto of [true,false,true]) await checkPicker(toolbarAction,auto);
    }
    console.log('Six visible native popups, no extra windows, no actions or preference changes.');
    await page.evaluate(()=>chrome.storage.sync.set({dedupeMode:'exact',dedupeRules:[],theme:'auto'}));
    const fixture=await page.evaluate(async origin=>{
        await chrome.storage.sync.set({sortBy:'title',dedupeTabs:true,autoSortEnabled:false,sortPinnedTabs:false});
        const win=await chrome.windows.create({url:origin+'/?title=Zebra',focused:true});
        const a=await chrome.tabs.create({windowId:win.id,url:origin+'/?title=Apple',active:false});
        const old=await chrome.tabs.create({windowId:win.id,url:origin+'/?title=Duplicate',active:false});
        const newest=await chrome.tabs.create({windowId:win.id,url:origin+'/?title=Duplicate',active:false});
        const pin=await chrome.tabs.create({windowId:win.id,url:origin+'/?title=Pinned',pinned:true,active:false});
        return {windowId:win.id,old:old.id,newest:newest.id,pin:pin.id};
    },origin);
    await until(page,async winId=>(await chrome.tabs.query({windowId:winId})).every(t=>t.status==='complete'),fixture.windowId);
    await page.evaluate(async winId=>{await chrome.windows.update(winId,{focused:true});await chrome.runtime.sendMessage({type:'click_event'});},fixture.windowId);
    await until(page,async f=>{
        const tabs=await chrome.tabs.query({windowId:f.windowId});
        return tabs.length===4 && tabs.map(t=>t.title).join(',')==='Pinned,Apple,Duplicate,Zebra';
    },fixture);
    const result=await page.evaluate(async winId=>await chrome.tabs.query({windowId:winId}),fixture.windowId);
    assert.ok(result.some(t=>t.id===fixture.newest));
    assert.ok(!result.some(t=>t.id===fixture.old));
    assert.equal(result[0].id,fixture.pin);
    // Group membership survives movement; duplicates in separate groups remain.
    const groupId=await page.evaluate(async f=>{
        const tabs=await chrome.tabs.query({windowId:f.windowId,pinned:false});
        const groupId=await chrome.tabs.group({createProperties:{windowId:f.windowId},tabIds:tabs.map(t=>t.id)});
        await chrome.tabGroups.update(groupId,{title:'01 Work'});
        await chrome.runtime.sendMessage({type:'click_event'});
        return groupId;
    },fixture);
    await until(page,async ({windowId,groupId})=>(await chrome.tabs.query({windowId,pinned:false})).filter(t=>t.groupId===groupId).length===3,{windowId:fixture.windowId,groupId});
    // Automatic tab events use the same regex rules as manual sorting.
    const regexFixture=await page.evaluate(async ({origin,windowId})=>{
        await chrome.storage.sync.set({dedupeMode:'regex',dedupeRules:[{
            pattern:'^(http://127\\.0\\.0\\.1:\\d+/\\?title=RegexDuplicate)(?:&source=[^&#]*)?$',
            replacement:'$1',flags:''
        }],autoSortEnabled:true,autoSortIntervalSeconds:300,autoSortOnTabCreate:true,autoSortOnTabClose:false});
        await chrome.windows.update(windowId,{focused:true});
        const old=await chrome.tabs.create({windowId,url:origin+'/?title=RegexDuplicate',active:false});
        const newest=await chrome.tabs.create({windowId,url:origin+'/?title=RegexDuplicate&source=tracking',active:false});
        const distinct=await chrome.tabs.create({windowId,url:origin+'/?title=RegexDuplicate&other=keep',active:false});
        return {old:old.id,newest:newest.id,distinct:distinct.id,windowId};
    },{origin,windowId:fixture.windowId});
    await until(page,async f=>{
        const tabs=await chrome.tabs.query({windowId:f.windowId});
        return !tabs.some(t=>t.id===f.old) && tabs.some(t=>t.id===f.newest) && tabs.some(t=>t.id===f.distinct);
    },regexFixture);
    const regexResult=await page.evaluate(async f=>{
        await chrome.storage.sync.set({autoSortEnabled:false});
        return await chrome.tabs.get(f.newest);
    },regexFixture);
    assert.equal(regexResult.url,origin+'/?title=RegexDuplicate&source=tracking');
    const regexResultIds=await page.evaluate(async f=>(await chrome.tabs.query({windowId:f.windowId})).map(t=>t.id),fixture);
    // Load the real popup document in an isolated window. A regular extension
    // page is used so it stays open across focus and tab changes in headless Chrome.
    const fixture2 = await page.evaluate(async origin => {
        await chrome.storage.sync.set({
            newInstall:false,newUpdate:false,toolbarAction:'menu',language:'zh_CN',
            sortBy:'title',sortGroupedTabs:false,groupPosition:'keep',dedupeGroupedTabs:false,
            sortPinnedTabs:false,dedupePinnedTabs:false,autoSortEnabled:true,
            autoSortOnTabCreate:false,autoSortOnTabClose:false,dedupeTabs:true,dedupeMode:'exact'
        });
        const win = await chrome.windows.create({url:origin+'/?title=Zebra',focused:true});
        const windowId = win.id;
        const add = async (title,pinned=false) => (await chrome.tabs.create({
            windowId,url:origin+'/?title='+title,active:false,pinned
        })).id;
        const pins = [await add('PinZ',true),await add('PinZ',true),await add('PinA',true)];
        const create = async (title,color,names,collapsed) => {
            const ids=[];
            for (const name of names) ids.push(await add(name));
            const groupId=await chrome.tabs.group({createProperties:{windowId},tabIds:ids});
            await chrome.tabGroups.update(groupId,{title,color,collapsed});
            return {ids,groupId};
        };
        const work=await create('开发','blue',['Zebra','Beta','Delta','Alpha','Beta'],true);
        const middle=await add('Middle');
        const read=await create('论文阅读','purple',['Zulu','Alpha','Alpha'],false);
        const end=await add('Aardvark');
        return {windowId,pins,work,read,middle,end};
    },origin);
    const {windowId,pins,work,read}=fixture2;
    await until(page,async winId=>(await chrome.tabs.query({windowId:winId})).every(t=>t.status==='complete'),windowId);
    const [popup]=await Promise.all([
        context.waitForEvent('page',{timeout:6000}),
        page.evaluate(windowId=>chrome.tabs.create({url:chrome.runtime.getURL('popup.html'),windowId}),windowId)
    ]);
    popup.setDefaultTimeout(5500);
    popup.on('pageerror',error=>errors.push(error.message));
    await popup.locator('#menu').waitFor();
    const menuLine=k=>popup.locator('[data-scope="'+k+'"]');
    const command=(k,op)=>menuLine(k).locator('[data-action="'+op+'"]');
    const groupKey=g=>'group-'+g.groupId;
    const snapshot=()=>page.evaluate(async windowId=>(await chrome.tabs.query({windowId})).map(tab=>({
        id:tab.id,groupId:tab.groupId,pinned:tab.pinned,title:tab.title
    })),windowId);
    const grouped=(tabs,g)=>tabs.filter(t=>t.groupId===g.groupId).map(t=>t.id);
    const manual=async(k,action)=>{
        await command(k,action).click();
        try { await menuLine(k).locator('.manual.'+action).waitFor(); }
        catch (error) {
            console.error('Menu status',await popup.locator('#status').innerText(),await snapshot(),errors);
            throw error;
        }
    };
    assert.equal(await menuLine('window').locator('.automatic').count(),3);
    assert.equal(await popup.locator('.manual').count(),0);
    assert.equal(await menuLine('pinned').locator('.run').count(),3);
    await popup.locator('body').screenshot({path:path.join(output,'popup-zh.png')});
    const original=await snapshot();
    // With direct left click and first-run flags, right click still only shows
    // the custom picker. A settings change must never turn it into a click.
    await page.evaluate(()=>chrome.storage.sync.set({newUpdate:true,toolbarAction:'direct',theme:'dark'}));
    await popup.locator('html[data-theme="dark"] #menu').waitFor();
    assert.equal(await popup.locator('html').evaluate(e=>getComputedStyle(e).colorScheme),'dark');
    assert.deepEqual(await snapshot(),original);
    assert.equal(await page.evaluate(async()=>(await chrome.storage.sync.get('newUpdate')).newUpdate),true);
    await page.evaluate(()=>chrome.storage.sync.set({newUpdate:false,theme:'light'}));
    await popup.locator('html[data-theme="light"] #menu').waitFor();
    assert.equal(await menuLine('window').locator('.automatic:disabled').count(),3);
    assert.deepEqual(await snapshot(),original);
    await command(groupKey(work),'inspect').click();
    assert.equal(await menuLine(groupKey(work)).locator('.match').count(),2);
    assert.deepEqual(await snapshot(),original);
    await manual(groupKey(work),'both');
    let now=await snapshot();
    assert.deepEqual(grouped(now,work),[work.ids[3],work.ids[4],work.ids[2],work.ids[0]]);
    assert.deepEqual(now.filter(t=>t.groupId!==work.groupId),original.filter(t=>t.groupId!==work.groupId));
    assert.equal(await page.evaluate(async id=>(await chrome.tabGroups.get(id)).collapsed,work.groupId),true);
    assert.equal(await menuLine(groupKey(work)).locator('.manual').count(),3);
    assert.equal(await menuLine(groupKey(work)).locator('.manual').first().evaluate(b=>getComputedStyle(b).color),'rgb(25, 129, 81)');
    assert.equal(await menuLine('window').locator('.automatic').first().evaluate(b=>getComputedStyle(b).color),'rgb(133, 133, 133)');
    assert.equal(await menuLine('window').locator('.automatic').count(),3);
    await popup.locator('body').screenshot({path:path.join(output,'popup-done.png')});
    await manual(groupKey(read),'dedupe');
    now=await snapshot();
    assert.deepEqual(grouped(now,read),[read.ids[0],read.ids[2]]);
    assert.equal(await menuLine(groupKey(read)).locator('.manual').count(),1);
    await manual('pinned','sort');
    now=await snapshot();
    assert.deepEqual(now.filter(t=>t.pinned).map(t=>t.id),[pins[2],pins[0],pins[1]]);
    await manual('pinned','dedupe');
    assert.deepEqual((await snapshot()).filter(t=>t.pinned).map(t=>t.id),[pins[2],pins[1]]);
    // Reject stale or untrusted duplicate lists, even on a valid scope.
    const untouched=await snapshot();
    assert.equal(await page.evaluate(async ({windowId,scope})=>(await chrome.runtime.sendMessage({
        type:'manual',windowId,scope,action:'dedupe',pairs:[[33,34]]
    })).message,{windowId,scope:groupKey(read)}),'changed');
    assert.deepEqual(await snapshot(),untouched);
    await page.evaluate(()=>chrome.storage.sync.set({autoSortEnabled:false,language:'en'}));
    await popup.locator('html[lang=en] #method:enabled').waitFor();
    await popup.locator('body').screenshot({path:path.join(output,'popup-en.png')});
    await popup.selectOption('#method','url');
    await manual('window','sort');
    assert.equal(await popup.locator('#method').inputValue(),'title');
    assert.equal(await page.evaluate(async ()=>(await chrome.storage.sync.get('sortBy')).sortBy),'title');
    now=await snapshot();
    assert.deepEqual(now.filter(t=>t.groupId!==-1),untouched.filter(t=>t.groupId!==-1));
    assert.deepEqual(now.map(t=>t.groupId),untouched.map(t=>t.groupId));
    const loose=now.filter(t=>t.groupId===-1&&!t.pinned && t.title!=='Super Tab Sorter Next');
    assert.deepEqual(loose.map(t=>t.title),['Aardvark','Middle','Zebra']);
    await popup.close();
    // Test group ordering and independent processing on the window action.
    await page.evaluate(async ({windowId,read,work})=>{
        await chrome.tabGroups.update(work.groupId,{title:'Z'});
        await chrome.tabGroups.update(read.groupId,{title:'A'});
        await chrome.storage.sync.set({sortGroupedTabs:true,groupPosition:'start',groupSortBy:'title',dedupeGroupedTabs:false});
        await chrome.windows.update(windowId,{focused:true});
    },fixture2);
    const sortResult=await page.evaluate(()=>chrome.runtime.sendMessage({type:'click_event'}));
    assert.equal(sortResult.message,'success');
    now=await snapshot();
    assert.equal(now.find(t=>!t.pinned).groupId,read.groupId);
    assert.deepEqual(grouped(now,read),[read.ids[2],read.ids[0]]);
    assert.deepEqual(grouped(now,work),[work.ids[3],work.ids[4],work.ids[2],work.ids[0]]);
    // The older group is titled Z. Moving, renaming and sorting should not reset its age.
    const expectedPins=now.filter(t=>t.pinned);
    const ungrouped=now.filter(t=>!t.pinned && t.groupId===-1);
    const byAge=[...now.filter(t=>t.groupId===work.groupId),...now.filter(t=>t.groupId===read.groupId)];
    const byTitle=now.filter(t=>t.groupId!==-1);
    const newestFirst=[...now.filter(t=>t.groupId===read.groupId),...now.filter(t=>t.groupId===work.groupId)];
    for (const [groupPosition,groupSortBy,expected,groupCreationOrder='asc'] of [
        ['end','creation',[...ungrouped,...byAge]],
        ['keep','title',[...ungrouped,...byAge]],
        ['end','creation',[...ungrouped,...newestFirst],'desc'],
        ['start','creation',[...byAge,...ungrouped]],
        ['start','creation',[...newestFirst,...ungrouped],'desc'],
        ['end','title',[...ungrouped,...byTitle],'desc'],
        ['start','title',[...byTitle,...ungrouped],'desc']
    ]) {
        const reply=await page.evaluate(async prefs=>{
            await chrome.storage.sync.set(prefs);
            return chrome.runtime.sendMessage({type:'click_event'});
        },{groupPosition,groupSortBy,groupCreationOrder});
        const description=[groupPosition,groupSortBy,groupCreationOrder].join(' ');
        assert.equal(reply.message,'success',description);
        assert.deepEqual(await snapshot(),[...expectedPins,...expected],description);
    }
    assert.equal(await page.evaluate(async id=>(await chrome.tabGroups.get(id)).collapsed,work.groupId),true);
    assert.deepEqual(await page.evaluate(async f=>(await chrome.tabs.query({windowId:f.windowId})).map(t=>t.id),fixture),regexResultIds);
    console.log('Passed native manual menu, independent actions, statuses, preview, stale-closure protection, interleaved groups, pins and other-window isolation.');
    await checkNewTabPositions(page,origin);
    assert.deepEqual(errors,[]);
    console.log('Native extension checks passed: install/manifest, toolbar icon decoding/republication, real sync storage and language reload, title sorting, newest-ID deduplication, pinned exclusion, group preservation, automatic regex deduplication.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
    if(context) await context.close();
    if(profile) fs.rmSync(profile,{recursive:true,force:true});
    server.close();
});
