// GPL-3.0, tongsun99, 2026-10-21 and 2026-12-14. Behavior regression tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import psl from '../src/vendor/psl.js';
import {BILIBILI_HOME_RULE} from '../src/dedupe-rules.js';
import {actionsFor, batchesFor, isNewTab, plan} from '../src/organizer.js';
import {defaults, readPreferences} from '../src/preferences.js';
import {applyPlan, placeNewTab} from '../src/tabs.js';

globalThis.psl = psl; // Browser builds expose this UMD dependency via self.
const tab = (id, url, title = '', extra = {}) => ({id, url, title, index:id - 1, pinned:false, groupId:-1, ...extra});
const state = (tabs, groups=[]) => ({windowId:1, tabs, batches:batchesFor(tabs, groups)});
const ids = result => result.target.map(t => t.id);
const sort = (tabs, settings={}) => plan(state(tabs), {...defaults, ...settings}, 'window', 'sort');

test('URL sort retains upstream public-suffix and component ordering', () => {
    const tabs = [tab(1,'https://z.co.uk/'), tab(2,'https://mail.a.co.uk/'), tab(3,'https://a.co.uk/z'), tab(4,'https://a.co.uk/a')];
    assert.deepEqual(ids(sort(tabs)), [2,4,3,1]);
});

test('only Chrome New Tab pages use the special position, until navigation starts', () => {
    for (const url of ['chrome://newtab/', 'chrome://new-tab-page/', 'chrome://new-tab-page-third-party/']) {
        assert.ok(isNewTab(tab(1,url)));
        assert.ok(isNewTab(tab(1,'','',{pendingUrl:url})));
        assert.ok(!isNewTab(tab(1,url,'',{pinned:true})));
        assert.ok(!isNewTab(tab(1,url,'',{splitViewId:42})));
        assert.ok(!isNewTab(tab(1,url,'',{pendingUrl:'https://example.org'})));
    }
    for (const url of ['about:blank','https://www.google.com/','https://newtab/','chrome://newtab-other/','chrome://settings/']) {
        assert.ok(!isNewTab(tab(1,url,'New Tab')));
    }
});

test('new tab positions survive all three sort modes and preserve existing deduplication', () => {
    const tabs=[tab(1,'https://b.com/','B'),tab(2,'chrome://newtab/','A'),tab(3,'chrome://newtab/','A'),
        tab(4,'https://a.com/','AA'),tab(5,'https://z.com/','Z')];
    for (const sortBy of ['url','title','custom']) {
        const prefs={...defaults,sortBy};
        const sites=sortBy==='custom'?[1,4,5]:[4,1,5];
        assert.deepEqual(ids(sort(tabs,prefs)),[...sites,2,3]);
        prefs.newTabPosition='afterCurrent';
        const next=sites.flatMap(id=>id===1?[1,2,3]:[id]);
        assert.deepEqual(ids(sort(tabs,prefs)),next);
        const combined=plan(state(tabs),prefs);
        assert.deepEqual(combined.pairs,[[2,3]]);
        assert.deepEqual(ids(combined),next.filter(id=>id!==2));
        assert.deepEqual(ids(plan(state(tabs),prefs,'window','dedupe')),[1,3,4,5]);
    }
    const pending=tab(6,'chrome://newtab/','',{pendingUrl:'https://a.com/'});
    assert.deepEqual(ids(sort([tabs[0],pending])),[6,1]);
});

test('new tab position is validated for existing and synced configurations',async () => {
    for (const [value,expected] of [[undefined,'end'],['other','end'],['end','end'],['afterCurrent','afterCurrent']]) {
        globalThis.chrome={storage:{sync:{get:async d=>({...d,newTabPosition:value})}}};
        assert.equal((await readPreferences()).newTabPosition,expected);
    }
});

test('current-tab placement respects the pinned boundary and falls back to the opener or recent tab on a cold start', async () => {
    const blank=tab(8,'chrome://newtab/');
    const pin=tab(1,'https://p.com/','',{pinned:true});
    const second=tab(2,'https://q.com/','',{pinned:true});
    const a=tab(3,'https://a.com/','',{lastAccessed:300});
    const b=tab(4,'https://b.com/','',{lastAccessed:100});
    const c=tab(5,'https://c.com/','',{lastAccessed:200});
    for (const [input,previous,index] of [
        [[pin,second,a,b,blank],pin.id,2],
        [[a,b,c,{...blank,openerTabId:b.id}],undefined,2],
        [[a,b,c,blank],undefined,1],
        [[blank,a,b,c],b.id,2]
    ]) {
        const moves=[];
        globalThis.chrome={tabs:{
            async query(){return input.map((t,index)=>({...t,index}));},
            async move(ids,options){moves.push([ids,options.index]);return [blank];}
        }};
        await placeNewTab({id:blank.id,windowId:1},previous,'afterCurrent');
        assert.deepEqual(moves,[[[blank.id],index]]);
    }
});

test('title ordering and fixed-tab exclusion are retained', () => {
    const tabs = [tab(1,'https://z.com/','Z',{pinned:true}),tab(2,'https://c.com/','C'),tab(3,'https://a.com/','A')];
    assert.deepEqual(ids(sort(tabs,{sortBy:'title'})), [1,3,2]);
});

test('custom order follows host appearance and within-host preference', () => {
    const original = [tab(1,'https://b.com/z'),tab(2,'https://a.com/'),tab(3,'https://b.com/a')];
    for (const groupFrom of ['leftToRight','rightToLeft']) {
        assert.deepEqual(ids(sort(original,{sortBy:'custom',groupFrom})),groupFrom === 'leftToRight' ? [1,3,2] : [2,1,3]);
    }
    assert.deepEqual(ids(sort(original,{sortBy:'custom',preserveOrderWithinGroups:false})),[3,1,2]);
});

test('decode only configured suspended tabs, or group them on the left', () => {
    const prefix = 'chrome-extension://' + defaults.tabSuspenderExtensionId + '/suspended.html#';
    const suspended = tab(2,prefix+'uri='+encodeURIComponent('https://z.com/'),'Z');
    const tabs = [tab(1,'https://a.com/','A'),suspended];
    assert.deepEqual(ids(sort(tabs)),[1,2]);
    assert.deepEqual(ids(sort(tabs,{sortBy:'title',groupSuspendedTabs:true})),[2,1]);
    const normal = tab(4,'https://example.com/' + 'x'.repeat(100) + '?foo=1&uri=https://z.com/');
    assert.deepEqual(ids(plan(state([suspended,normal,tab(5,'https://z.com/')]),defaults,'window','dedupe')),[4,5]);
});

test('highest ID wins over active older tab, preserving fragments and the group', () => {
    const groupId = 7;
    const tabs = [tab(4,'https://a.com/'),tab(1,'https://a.com/'),tab(5,'https://a.com/#other')];
    tabs.forEach(t=>t.groupId=groupId);
    tabs[1].active=true;
    const data = state(tabs,[{id:groupId,title:'Work'}]);
    const p=plan(data,defaults);
    assert.deepEqual(p.pairs,[[1,4]]);
    assert.deepEqual(ids(p),[4,5]);
    assert.ok(p.target.every(t=>t.groupId===groupId));
    assert.deepEqual(tabs.map(t=>t.id),[4,1,5]);
});

test('do not merge pending, invalid or unknown URLs', () => {
    const tabs=[tab(1,''),tab(2,''),tab(3,'?'),tab(4,'?'),tab(5,'about:blank','',{pendingUrl:'https://a.com/'}),tab(6,'about:blank')];
    assert.deepEqual(plan(state(tabs),defaults).pairs,[]);
});

test('regex deduplication preserves URLs, groups and nonmatching parameters', () => {
    const settings={...defaults,dedupeMode:'regex',dedupeRules:[BILIBILI_HOME_RULE]};
    const tabs=[tab(1,'https://www.bilibili.com/'),tab(3,'https://www.bilibili.com/?spm_id_from=333.1007.0.0'),
        tab(4,'https://www.bilibili.com/video/BV123/?p=1'),tab(5,'https://www.bilibili.com/video/BV123/?p=2'),
        tab(6,'https://www.bilibili.com/','',{groupId:7})];
    const p = plan(state(tabs,[{id:7}]),settings);
    assert.deepEqual(p.pairs,[[1,3]]);
    assert.deepEqual(ids(p).sort(),[3,4,5,6]);
    assert.equal(tabs[1].url,'https://www.bilibili.com/?spm_id_from=333.1007.0.0');
});

test('invalid synced rules and exact mode fall back to exact matches', () => {
    for (const dedupeMode of ['regex','exact']) {
        const p = plan(state([tab(1,'https://a.com/'),tab(2,'https://a.com/'),tab(3,'https://a.com/?x=1')]),
            {...defaults,dedupeMode,dedupeRules:[{pattern:'[',replacement:'',flags:''}]});
        assert.deepEqual(p.pairs,[[1,2]]);
    }
});

test('all 16 combinations of group and pin inclusion, three actions and isolated batch boundaries', () => {
    const list = [];
    const groups = [{id:1,title:'B'},{id:2,title:'A'}];
    for (const properties of [{pinned:true},{groupId:1},{groupId:2},{}]) {
        for (const s of ['z','z','a']) list.push(tab(list.length+1,'https://'+s+'.com/',s,properties));
    }
    const data = state(list,groups);
    const keys=['sortGroupedTabs','dedupeGroupedTabs','sortPinnedTabs','dedupePinnedTabs'];
    for (let n=0;n<16;n++) {
        const prefs = {...defaults};
        keys.forEach((k,i)=>prefs[k]=!!(n & (1<<i)));
        for (const scope of ['window','pinned','group-1','group-2']) {
            const allowed = actionsFor(scope,prefs);
            const pin = scope === 'pinned';
            assert.equal(allowed.sort, scope==='window' || !(pin?prefs.sortPinnedTabs:prefs.sortGroupedTabs));
            assert.equal(allowed.dedupe, scope==='window' || !(pin?prefs.dedupePinnedTabs:prefs.dedupeGroupedTabs));
            const preview=plan(data,prefs,scope,'inspect');
            for (const action of ['sort','dedupe','both']) {
                const result=plan(data,prefs,scope,action);
                assert.deepEqual(result.pairs, action==='sort'?[]:preview.pairs);
                for (const [i,batch] of data.batches.entries()) {
                    const includeSort = i===3 || (i===0?prefs.sortPinnedTabs:prefs.sortGroupedTabs);
                    const includeDedupe = i===3 || (i===0?prefs.dedupePinnedTabs:prefs.dedupeGroupedTabs);
                    const order = action!=='dedupe' && (scope==='window'?includeSort:scope===batch.key&&!includeSort);
                    const close = action!=='sort' && (scope==='window'?includeDedupe:scope===batch.key&&!includeDedupe);
                    const expected=(order?[3,1,2]:[1,2,3]).filter(id=>!close||id!==1).map(id=>id+i*3);
                    assert.deepEqual(ids(result).filter(id=>Math.floor((id-1)/3)===i),expected);
                }
                if (action==='dedupe') assert.deepEqual(ids(result),ids(result).sort((a,b)=>a-b));
            }
        }
    }
});

test('leaving groups separate preserves interleaved tab slots and untitled groups', () => {
    const a=tab(1,'https://z.com/'),b=tab(2,'https://m.com/','',{groupId:5}),c=tab(3,'https://a.com/');
    const data=state([a,b,c],[{id:5}]);
    assert.deepEqual(ids(plan(data,{...defaults,sortGroupedTabs:false})),[3,2,1]);
    assert.deepEqual(ids(plan(data,{...defaults,sortGroupsByName:false})),[3,2,1]);
    assert.deepEqual(ids(plan(data,defaults)),[2,3,1]);
});

test('a New Tab page can cross an excluded group without moving the group or splitting from its source', async () => {
    const a=tab(1,'https://a.com/'),b=tab(2,'https://b.com/'),c=tab(3,'https://c.com/');
    const blank=tab(4,'chrome://newtab/'),group=tab(5,'https://d.com/','',{groupId:7});
    for (const [newTabPosition, initial, expected] of [
        ['end',[a,blank,group],[a,group,blank]],
        ['afterCurrent',[b,blank,group,a,c],[a,b,blank,group,c]]
    ]) {
        const settings={...defaults,sortGroupedTabs:false,newTabPosition};
        const data=state(initial), result=plan(data,settings,'window','sort');
        assert.deepEqual(result.target,expected);
        assert.deepEqual(plan(data,settings,'window','dedupe').target,initial);
        const current=[...initial];
        let calls=0;
        globalThis.chrome={tabs:{
            async move(ids,{index}){
                calls++;
                assert.ok(!ids.includes(group.id));
                return ids.map(id=>{
                    const [item]=current.splice(current.findIndex(t=>t.id===id),1);
                    current.splice(index===-1?current.length:index++,0,item);
                    return item;
                });
            },
            async query(){return current.map((tab,index)=>({...tab,index}));}
        }};
        await applyPlan(data,result);
        assert.deepEqual(current,expected);
        const before=calls;
        const sorted=state(current);
        await applyPlan(sorted,plan(sorted,settings,'window','sort'));
        assert.equal(calls,before);
    }
});

test('pin migration only inherits the old toggle when the independent preference is absent',async () => {
    for (const before of [{sortPinnedTabs:true},{sortPinnedTabs:false},{sortPinnedTabs:true,dedupePinnedTabs:false}]) {
        globalThis.chrome={storage:{sync:{get:async d=>({...d,...before})}}};
        const after=await readPreferences();
        assert.equal(after.dedupePinnedTabs, before.dedupePinnedTabs ?? before.sortPinnedTabs);
        assert.equal(after.toolbarAction,'direct');
        assert.equal(after.sortGroupedTabs,true);
    }
});

test('no moves when ordered and a single batched move for a changed contiguous run', async () => {
    for (const values of [[1,2,3,4],[4,3,2,1],[2,3,4,1],[1,3,4,2],[4,1,2,3],[2,4,1,3]]) {
        const tabs=values.map(id=>tab(id,'https://example.org/'+id));
        const data=state(tabs);
        let calls=0;
        globalThis.chrome={tabs:{
            async move(ids,{index}) {
                calls++;
                return ids.map(id=>{
                    const [one]=tabs.splice(tabs.findIndex(t=>t.id===id),1);
                    tabs.splice(index++,0,one);
                    return one;
                });
            },
            async query() {return tabs.map((t,index)=>({...t,index}));}
        }};
        await applyPlan(data,plan(data,defaults));
        assert.equal(calls,values.join('')==='1234'?0:1);
        assert.deepEqual(tabs.map(t=>t.id),[1,2,3,4]);
    }
});

test('address sorting parses each hostname once and the popup never parses a domain', t => {
    const calls=t.mock.method(psl,'parse');
    const data=state(Array.from({length:1000},(_,i)=>tab(i,'https://www.site'+(i%10)+'.org/'+i)));
    plan(data,defaults,'window','inspect');
    assert.equal(calls.mock.callCount(),0);
    plan(data,defaults);
    assert.equal(calls.mock.callCount(),10);
});

test('locales cover all UI strings, labels and manifest length limits', () => {
    const en = JSON.parse(fs.readFileSync(new URL('../src/_locales/en/messages.json',import.meta.url)));
    const zh = JSON.parse(fs.readFileSync(new URL('../src/_locales/zh_CN/messages.json',import.meta.url)));
    assert.deepEqual(Object.keys(en),Object.keys(zh));
    for (const file of ['options.html','popup.html','menu.js','popup.js','options.js','preview.js']) {
        const text=fs.readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
        for (const [,key] of text.matchAll(/(?:data-(?:i18n|label)="|\bt\(')(\w+)["']/g)) {
            assert.ok(en[key]?.message && zh[key]?.message, key);
        }
    }
    assert.ok(en.extensionDescription.message.length <= 132);
    assert.ok(zh.extensionDescription.message.length <= 132);
});
