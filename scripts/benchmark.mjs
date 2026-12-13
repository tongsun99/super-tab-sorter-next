// CPU-only benchmark with deterministic synthetic tabs. No Chrome profile or network.
// Super Tab Sorter Next · GPL-3.0 · tongsun99, 2026-12-14.
import assert from 'node:assert/strict';
import psl from '../src/vendor/psl.js';
import {defaults} from '../src/preferences.js';
import {batchesFor, plan} from '../src/organizer.js';
globalThis.psl = psl;

export function fixture(count) {
    let seed = 314159;
    const tabs = Array.from({length:count}, (_, i) => {
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        return {id:i+1,index:i,groupId:-1,pinned:false,title:'Page '+i,
            url:'https://www.site'+(i%50)+'.com/p/'+seed+'?n='+i};
    });
    return {tabs,batches:batchesFor(tabs,[])};
}

export function median(fn) {
    for (let i=0;i<3;i++) fn();
    const times=[];
    for (let i=0;i<9;i++) {
        const start=performance.now();
        fn();
        times.push(performance.now()-start);
    }
    return +times.sort((a,b)=>a-b)[4].toFixed(2);
}

if (import.meta.main) {
    const results=[];
    for (const n of [100,1000,5000]) {
        const data=fixture(n);
        const run=action=>plan(data,defaults,'window',action);
        const sorted=run('sort');
        assert.equal(sorted.target.length,n);
        assert.deepEqual(sorted.target,run('both').target);
        results.push({tabs:n,sortMs:median(()=>run('sort')),bothMs:median(()=>run('both')),
            inspectMs:median(()=>run('inspect'))});
    }
    console.table(results);
}
