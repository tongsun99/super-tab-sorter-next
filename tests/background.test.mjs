// Super Tab Sorter Next · GPL-3.0 · tongsun99, 2026-12-14.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import psl from '../src/vendor/psl.js';
globalThis.psl = psl;

const tick = () => new Promise(resolve=>setImmediate(resolve));
async function worker(t) {
    const event = () => ({addListener(fn) {this.emit=fn;}});
    const manifest=JSON.parse(fs.readFileSync(new URL('../src/manifest.json',import.meta.url)));
    const prefs={}, timers=new Map(), intervals=[], alarms=[], icons=[];
    let reads=0, queries=0, alarm;
    const chrome=globalThis.chrome={
        runtime:{id:'test',onMessage:event(),onInstalled:event(),getManifest:()=>manifest,setUninstallURL(){}},
        action:{async setIcon(value){icons.push(value);}},
        tabs:{onCreated:event(),onUpdated:event(),onRemoved:event(),
            async query({windowId}){queries++;assert.equal(windowId,7);return [];}},
        windows:{async getLastFocused(){return {id:7};}},
        storage:{sync:{
            async get(initial){reads++;return {...initial,...prefs};},
            async set(settings){Object.assign(prefs,settings);}
        },onChanged:event()},
        alarms:{onAlarm:event(),async get(){return alarm;},async clear(){alarm=null;},
            async create(name,settings){alarms.push(settings.periodInMinutes);alarm=settings;}}
    };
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
    return {chrome,configure,prefs,icons,timers,intervals,alarms,reads:()=>reads,queries:()=>queries};
}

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

test('second intervals, minute rounding, and unchanged alarm deadlines',async t=>{
    const {configure,intervals,alarms}=await worker(t);
    for (const seconds of [5,59,60,61,3600]) await configure({autoSortEnabled:true,autoSortIntervalSeconds:seconds});
    await configure({language:'zh_CN'});
    assert.deepEqual(intervals,[5000,59000]);
    assert.deepEqual(alarms,[1,2,60]);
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
    assert.deepEqual([...timers.values()],[1000]);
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
