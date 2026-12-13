// The inherited 1.9.0 distribution is kept unchanged as a regression oracle.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import original from '../src/psl.min.js';
import indexed from '../src/vendor/psl.js';

test('indexed lookup preserves wildcard, exception, Unicode and invalid hostname behavior', () => {
    for (const host of ['a.b.co.uk','m.example.com.','city.kawasaki.jp','hello.www.ck','a.b.ck',
        'xn--fiqs8s','食狮.公司.cn','例子.中国','x.github.io','localhost','127.0.0.1','[::1]','bad_domain','']) {
        assert.deepEqual(indexed.parse(host),original.parse(host),host);
    }
});

test('indexed results agree with psl 1.9.0 across the entire bundled suffix list', () => {
    const file=readFileSync(new URL('../src/vendor/psl.js',import.meta.url),'utf8');
    const rules=JSON.parse(file.match(/module\.exports=(\[[\s\S]*?\n\])/)[1]);
    assert.ok(rules.length>9000);
    for (const rule of rules) {
        const host='mail.example.'+rule.replace(/^(\*\.|!)/,'');
        assert.deepEqual(indexed.parse(host),original.parse(host),host);
    }
});
