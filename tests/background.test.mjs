// Super Tab Sorter Next · GPL-3.0 · tongsun99, 2026-12-14.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import psl from '../src/vendor/psl.js';
globalThis.psl = psl;

const tick = () => new Promise(resolve=>setImmediate(resolve));
async function worker(t) {
    const event = () => {
        const listeners = new Set();
        return {
            addListener:fn=>listeners.add(fn),
            removeListener:fn=>listeners.delete(fn),
            emit(...args){for (const fn of listeners) fn(...args);},
            count:()=>listeners.size
        };
    };
    const manifest=JSON.parse(fs.readFileSync(new URL('../src/manifest.json',import.meta.url)));
    const prefs={}, session={}, local={}, timers=new Map(), intervals=[], alarms=[], icons=[], items=[];
    let reads=0, queries=0, alarm;
    const chrome=globalThis.chrome={
        runtime:{id:'test',onMessage:event(),onStartup:event(),onInstalled:event(),getManifest:()=>manifest,
            getURL:path=>'chrome-extension://test/'+path,setUninstallURL(){}},
        contextMenus:{onClicked:event(), async removeAll(){items.length=0;},create(item,cb){items.push(item);cb();}},
        i18n:{getUILanguage:()=>'zh-CN',getMessage:key=>key},
        action:{async setIcon(value){icons.push(value);}},
        tabs:{onCreated:event(),onActivated:event(),onUpdated:event(),onRemoved:event(),onMoved:event(),
            async query(queryInfo){
                if (queryInfo.groupId !== undefined) return [];
                queries++; assert.equal(queryInfo.windowId,7); return [];
            }},
        tabGroups:{onCreated:event(),onRemoved:event(),onMoved:event(),onUpdated:event()},
        windows:{async getLastFocused(){return {id:7};}},
        storage:{sync:{
            async get(initial){reads++;return {...initial,...prefs};},
            async set(settings){Object.assign(prefs,settings);}
        },session:{
            async get(initial){return {...initial,...session};},
            async set(values){Object.assign(session,values);}
        },local:{
            async get(initial){return {...initial,...local};},
            async set(values){Object.assign(local,values);}
        },onChanged:event()},
        alarms:{onAlarm:event(),async get(){return alarm;},async clear(){alarm=null;},
            async create(name,settings){alarms.push(settings.periodInMinutes);alarm=settings;}}
    };
    t.mock.method(globalThis, 'fetch', async url => {
        const file = new URL('../src' + new URL(url).pathname, import.meta.url);
        return {ok:true, json:async()=>JSON.parse(fs.readFileSync(file, 'utf8'))};
    });
    t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.set(fn,ms);return fn;});
    t.mock.method(globalThis,'clearTimeout',fn=>timers.delete(fn));
    t.mock.method(globalThis,'setInterval',(fn,ms)=>{intervals.push(ms);return 1;});
    t.mock.method(globalThis,'clearInterval',()=>{});
    await import('../src/background.js?test='+encodeURIComponent(t.name));
    await tick();
    const configure=async settings=>{
        Object.assign(prefs,settings);
        chrome.storage.onChanged.emit(settings,'sync');
        await tick();
    };
    return {chrome,configure,prefs,session,local,icons,timers,intervals,alarms,items,reads:()=>reads,queries:()=>queries};
}

test('group creation order survives worker sleep, rapid events and removals without syncing group data',async t=>{
    const {chrome,session,prefs}=await worker(t);
    session.groupOrder=[82];
    for (const id of [93,4,15,93]) chrome.tabGroups.onCreated.emit({id,title:'Private',windowId:7});
    chrome.tabGroups.onRemoved.emit({id:4});
    await tick();
    assert.deepEqual(session,{groupOrder:[82,93,15]});
    assert.deepEqual(prefs,{});
});

test('persistent group records keep duplicate groups distinct and add aliases after a rename',async t=>{
    const {chrome,local}=await worker(t);
    chrome.tabs.query=async queryInfo => queryInfo.groupId === undefined ? [] : [
        {id:queryInfo.groupId * 10, groupId:queryInfo.groupId, url:'https://example.org/shared', title:'Shared'}
    ];
    chrome.tabGroups.onCreated.emit({id:9,title:'Work',color:'blue',windowId:7});
    chrome.tabGroups.onCreated.emit({id:10,title:'Work',color:'blue',windowId:7});
    await tick(); await tick();
    const records=local.persistentGroupRecords;
    assert.equal(records.length,2);
    assert.notEqual(records[0].id,records[1].id);
    chrome.tabGroups.onUpdated.emit({id:9,title:'Renamed',color:'blue',windowId:7});
    await tick(); await tick();
    assert.equal(local.persistentGroupRecords.length,2);
    assert.ok(local.persistentGroupRecords.some(record=>record.aliases.length>1));
});

test('icon-only context menu is ordered, idempotent and follows saved language',async t=>{
    const {chrome,items,configure}=await worker(t);
    chrome.runtime.onInstalled.emit({reason:'install'});
    await tick();
    const titles=()=>items.map(i=>i.title??i.type);
    assert.deepEqual(items.map(i=>i.id),['default','custom']);
    assert.deepEqual(titles(),['按默认配置整理','自定义整理']);
    assert.ok(items.every(i=>String(i.contexts)==='action'));
    chrome.runtime.onStartup.emit();
    await configure({language:'en'});
    assert.deepEqual(titles(),['Use saved settings','Custom cleanup']);
    const original=[...items];
    await configure({theme:'dark',toolbarAction:'menu'});
    assert.ok(items.every((item,i)=>item===original[i]));
});

test('default cleanup uses saved rules in the clicked window for either left-click preference',async t=>{
    const {chrome,configure,prefs}=await worker(t);
    const click=async id=>{chrome.contextMenus.onClicked.emit({menuItemId:id},{windowId:19});await tick();};
    let tabs,queries=0;
    chrome.tabs.query=async ({windowId})=>{
        queries++;
        assert.equal(windowId,19);
        return tabs.map((id,index)=>({
            id,index,url:'https://x.test/'+(id===2?'a':'z'),title:id===2?'Z':'A',
            groupId:id>=6?99:-1,pinned:id===4||id===5
        }));
    };
    chrome.tabs.remove=async ids=>{tabs=tabs.filter(id=>!ids.includes(id));};
    chrome.tabs.move=async (ids,{index})=>ids.map(id=>{
        tabs.splice(tabs.indexOf(id),1);
        tabs.splice(index++,0,id);
        return {id,groupId:-1};
    });
    for (const toolbarAction of ['direct','menu']) {
        for (const [sortBy,dedupeTabs,autoSortEnabled,target] of [
            ['url',false,false,[2,1,3]],['url',true,true,[2,3]],
            ['title',false,true,[1,3,2]],['title',true,false,[3,2]]
        ]) {
            await configure({toolbarAction,sortBy,dedupeTabs,autoSortEnabled,newUpdate:true,
                sortGroupedTabs:false,groupPosition:'keep',dedupeGroupedTabs:false,sortPinnedTabs:false,dedupePinnedTabs:false});
            tabs=[4,5,1,3,2,6,7];
            const saved=structuredClone(prefs);
            await click('default');
            assert.deepEqual(tabs,[4,5,...target,6,7]);
            assert.deepEqual(prefs,saved);
        }
    }
    const baseline=queries;
    for (const id of ['sort','dedupe','both','separator','unknown']) await click(id);
    chrome.contextMenus.onClicked.emit({menuItemId:'default'});
    chrome.contextMenus.onClicked.emit({menuItemId:'default'},{windowId:-1});
    await tick();
    assert.equal(queries,baseline);
});

async function pickerFixture(t) {
    const state=await worker(t);
    const {chrome,timers}=state;
    const opened=[], urls=[], windows=[], badges=[], titles=[];
    chrome.action.setPopup=async ({popup})=>urls.push(popup);
    chrome.action.openPopup=async ({windowId})=>{opened.push(windowId);};
    chrome.action.setTitle=async details=>titles.push(details);
    chrome.action.setBadgeText=async details=>badges.push(details);
    chrome.windows.create=async details=>windows.push(details);
    const click=(windowId=7)=>chrome.contextMenus.onClicked.emit({menuItemId:'custom'},{windowId,id:12});
    const visible=(windowId=7,sender={})=>chrome.runtime.onMessage.emit(
        {type:'pickerVisible',windowId},
        {id:chrome.runtime.id,url:chrome.runtime.getURL('popup.html?custom'),...sender});
    const nextTimer=async()=>{
        await tick();
        const [fn]=[...timers].sort((a,b)=>a[1]-b[1])[0];
        timers.delete(fn);
        fn();
        await tick();
    };
    return {...state,opened,urls,windows,badges,titles,click,visible,nextTimer};
}

test('Custom waits for a visible picker in the same window and never changes saved settings',async t=>{
    const {chrome,configure,prefs,queries,opened,urls,windows,timers,click,visible,nextTimer}=await pickerFixture(t);
    await configure({toolbarAction:'direct',newUpdate:true});
    click(41);
    click(41);
    await tick();
    assert.deepEqual(opened,[]); // let the native menu release focus
    await nextTimer();
    assert.deepEqual(opened,[41]);
    visible(7);
    visible(41,{id:'other'});
    visible(41,{url:'chrome-extension://test/popup.html'});
    visible(41,{tab:{id:12}});
    await tick();
    assert.deepEqual(urls,['popup.html?custom']);
    // A successful API callback with a hidden document still needs a retry.
    await nextTimer();
    assert.deepEqual(opened,[41,41]);
    visible(41);
    await tick();
    assert.deepEqual(urls,['popup.html?custom','./popup.html']);
    assert.equal(chrome.runtime.onMessage.count(),1);
    assert.equal(timers.size,0);
    assert.deepEqual(windows,[]);
    assert.equal(queries(),0);
    assert.deepEqual(prefs,{toolbarAction:'direct',newUpdate:true});
});

test('a hanging Chrome callback does not block sorting, and a visible panel cancels the retry',async t=>{
    const {chrome,timers,queries,urls,click,visible,nextTimer}=await pickerFixture(t);
    chrome.action.openPopup=()=>new Promise(()=>{});
    click();
    await nextTimer();
    chrome.contextMenus.onClicked.emit({menuItemId:'default'},{windowId:7});
    await tick();
    assert.equal(queries(),1);
    assert.deepEqual(urls,['popup.html?custom']);
    visible();
    await tick();
    assert.equal(timers.size,0);
    assert.deepEqual(urls,['popup.html?custom','./popup.html']);
});

test('a transient native menu rejection retries in place and another window waits for URL restoration',async t=>{
    const {chrome,opened,urls,windows,click,visible,nextTimer}=await pickerFixture(t);
    chrome.action.openPopup=async ({windowId})=>{
        opened.push(windowId);
        if(opened.length===1)throw Error('Window not yet active');
        visible(windowId);
    };
    click(12);
    click(19);
    await nextTimer();
    await nextTimer();
    await nextTimer();
    assert.deepEqual(opened,[12,12,19]);
    assert.deepEqual(urls,['popup.html?custom','./popup.html','popup.html?custom','./popup.html']);
    assert.deepEqual(windows,[]);
});

test('unavailable or invisible picker gives temporary feedback without opening another window',async t=>{
    const {chrome,opened,urls,windows,badges,titles,click,nextTimer,timers,queries}=await pickerFixture(t);
    click();
    await nextTimer();
    await nextTimer();
    await nextTimer();
    assert.deepEqual(opened,[7,7]);
    assert.deepEqual(urls,['popup.html?custom','./popup.html']);
    assert.deepEqual(badges,[{tabId:12,text:'!'}]);
    assert.equal(titles[0].title,'pickerUnavailable');
    await nextTimer();
    assert.deepEqual(badges.at(-1),{tabId:12,text:''});
    chrome.action.openPopup=undefined;
    click();
    await tick();
    assert.deepEqual(badges.at(-1),{tabId:12,text:'!'});
    await nextTimer();
    assert.deepEqual(windows,[]);
    assert.equal(queries(),0);
    assert.equal(timers.size,0);
    assert.equal(chrome.runtime.onMessage.count(),1);
});

test('toolbar icon refreshes on worker startup and updates, preserving preferences',async t=>{
    const {chrome,prefs,icons}=await worker(t);
    assert.equal(icons.length,1);
    prefs.sortPinnedTabs=true;
    chrome.runtime.onInstalled.emit({reason:'update'});
    assert.equal(icons.length,2);
    assert.equal(prefs.newUpdate,true);
    assert.equal(prefs.sortPinnedTabs,true);
    for(const {path} of icons){
        assert.ok(path[16] && path[32]);
        for(const file of Object.values(path))assert.ok(fs.existsSync(new URL('../src/'+file, import.meta.url)));
    }
});

test('subsecond intervals, minute rounding, and unchanged alarm deadlines',async t=>{
    const {configure,intervals,alarms}=await worker(t);
    for (const seconds of [0.1,5,59,60,61,3600]) await configure({autoSortEnabled:true,autoSortIntervalSeconds:seconds});
    await configure({language:'zh_CN'});
    assert.deepEqual(intervals,[5000,59000]);
    assert.deepEqual(alarms,[1,2,60]);
});

test('New Tab placement remembers the source window before activation, including a delayed URL',async t=>{
    const {chrome,configure,timers}=await worker(t);
    await configure({newTabPosition:'afterCurrent',autoSortEnabled:false});
    const moves=[];
    const tabs=[1,2,3,4].map((id,index)=>({index,id,windowId:42,groupId:-1,url:'https://example.org/'+id}));
    const created=tabs[3];
    chrome.tabs.query=async ({windowId})=>{assert.equal(windowId,42);return tabs;};
    chrome.tabs.move=async (ids,{index})=>{moves.push([ids,index]);return [created];};
    chrome.tabs.onActivated.emit({windowId:42,tabId:1});
    chrome.tabs.onActivated.emit({windowId:7,tabId:99});
    chrome.tabs.onCreated.emit({...created,url:''});
    chrome.tabs.onActivated.emit({windowId:42,tabId:4});
    created.url='chrome://newtab/';
    chrome.tabs.onUpdated.emit(created.id,{url:created.url},created);
    chrome.tabs.onUpdated.emit(created.id,{url:created.url},created);
    await tick();
    assert.deepEqual([...timers.values()],[50]);
    await [...timers.keys()][0]();
    assert.deepEqual(moves,[[[4],1]]);
});

test('ordinary sites take no positioning calls and stale, pinned or already placed New Tab pages are left alone',async t=>{
    const {chrome,timers}=await worker(t);
    const blank={id:4,windowId:42,groupId:-1,index:0,url:'chrome://newtab/'};
    const other={...blank,id:2,index:1,url:'https://example.org/'};
    let calls=0;
    chrome.tabs.move=async()=>{calls++;};
    chrome.tabs.onCreated.emit(other);
    await tick();
    assert.equal(timers.size,0);
    for (const current of [[],[blank],[{...blank,pinned:true},other],[{...blank,pendingUrl:'https://a.com/'},other]]) {
        chrome.tabs.query=async()=>current;
        chrome.tabs.onCreated.emit(blank);
        const fn=[...timers.keys()][0];
        timers.clear();
        await fn();
    }
    assert.equal(calls,0);
});

test('URL updates and close events respect individual switches, batching a burst into one pass',async t=>{
    const {chrome,configure,reads,queries,timers}=await worker(t);
    const update=chrome.tabs.onUpdated.emit;
    update(1,{url:'https://example.com/'});
    await tick();
    assert.equal(timers.size,0);
    await configure({autoSortEnabled:true,autoSortOnTabCreate:false,autoSortOnTabClose:false});
    update(1,{url:'https://example.com/'});
    chrome.tabs.onCreated.emit({});
    chrome.tabs.onRemoved.emit(4);
    await tick();
    assert.equal(timers.size,0);
    await configure({autoSortOnTabCreate:true});
    update(1,{status:'complete'});
    await tick();
    assert.equal(timers.size,0);
    const baseline=reads();
    for(let n=0;n<1000;n++) update(n,{url:'https://example.com/'+n});
    await tick();
    assert.equal(reads(),baseline);
    assert.deepEqual([...timers.values()],[100]);
    const [fn]=timers.keys();
    fn();
    chrome.alarms.onAlarm.emit({name:'autoSortTimer'});
    await tick();
    assert.equal(queries(),1);
    await configure({autoSortOnTabClose:true});
    chrome.tabs.onRemoved.emit(42);
    await tick();
    assert.equal(timers.size,1);
    await configure({autoSortEnabled:false});
    assert.equal(timers.size,0);
});

test('direct action uses the popup window instead of the last-focused window',async t=>{
    const {chrome,configure}=await worker(t);
    await configure({sortBy:'title',autoSortEnabled:false,groupPosition:'start',sortGroupedTabs:true});
    let tabs=[
        {id:1,index:0,windowId:19,groupId:-1,url:'https://example.org/z',title:'Z'},
        {id:2,index:1,windowId:19,groupId:-1,url:'https://example.org/a',title:'A'}
    ];
    chrome.tabs.query=async ({windowId})=>{
        assert.equal(windowId,19);
        return tabs.map(tab=>({...tab}));
    };
    chrome.tabs.move=async (ids,{index})=>{
        const moved=tabs.filter(tab=>ids.includes(tab.id));
        tabs=tabs.filter(tab=>!ids.includes(tab.id));
        tabs.splice(index,0,...moved);
        tabs.forEach((tab,i)=>tab.index=i);
        return moved;
    };
    const result=await new Promise(resolve=>chrome.runtime.onMessage.emit(
        {type:'click_event',windowId:19},{id:'test'},resolve));
    assert.equal(result.message,'success');
    assert.deepEqual(tabs.map(tab=>tab.id),[2,1]);
});

test('tab and group changes trigger automatic sorting with the short debounce',async t=>{
    const {chrome,configure,timers}=await worker(t);
    await configure({autoSortEnabled:true,autoSortOnTabCreate:true,autoSortOnTabClose:true});
    chrome.tabGroups.onUpdated.emit({id:9,windowId:7});
    await tick();
    assert.deepEqual([...timers.values()],[100]);
    timers.clear();
    chrome.tabGroups.onRemoved.emit({id:9,windowId:7});
    await tick();
    assert.deepEqual([...timers.values()],[100]);
    timers.clear();
    await configure({autoSortOnTabCreate:false,autoSortOnTabClose:false});
    chrome.tabs.onMoved.emit({windowId:7});
    chrome.tabGroups.onUpdated.emit({id:9,windowId:7});
    chrome.tabGroups.onRemoved.emit({id:9,windowId:7});
    await tick();
    assert.equal(timers.size,0);
});

test('the worker serializes simultaneous direct actions and waits for tab I/O before confirming',async t=>{
    const {chrome}=await worker(t);
    let pending=0,peak=0,calls=0;
    chrome.tabs.query=async()=>{
        peak=Math.max(peak,++pending);
        await tick();
        pending--;
        calls++;
        return [];
    };
    const send=()=>new Promise(resolve=>chrome.runtime.onMessage.emit({type:'click_event'},{id:'test'},resolve));
    const results=await Promise.all([send(),send(),send()]);
    assert.equal(peak,1);
    assert.equal(calls,3);
    assert.ok(results.every(r=>r.message==='success'));
});
