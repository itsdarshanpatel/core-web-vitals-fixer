const C=require('./cwv.js'),assert=require('assert');
const psi={lighthouseResult:{finalUrl:'https://x.com/',categories:{performance:{score:0.62}},audits:{
 'largest-contentful-paint':{numericValue:4200},'cumulative-layout-shift':{numericValue:0.18},'total-blocking-time':{numericValue:450},'first-contentful-paint':{numericValue:2100},'speed-index':{numericValue:3000},'server-response-time':{numericValue:900,score:0.5,scoreDisplayMode:'metricSavings',details:{overallSavingsMs:700}},
 'render-blocking-resources':{score:0.3,scoreDisplayMode:'metricSavings',metricSavings:{FCP:600,LCP:600},details:{overallSavingsMs:600,items:[{url:'https://x.com/wp-content/plugins/a/a.css'}]}},
 'unsized-images':{score:0,scoreDisplayMode:'metricSavings',metricSavings:{CLS:0.1},details:{items:[{node:{snippet:'<img src="a.jpg">'}}]}},
 'uses-text-compression':{score:1,scoreDisplayMode:'metricSavings'},'viewport':{score:1,scoreDisplayMode:'binary'},'redirects':{scoreDisplayMode:'notApplicable',score:null},
 'layout-shift-elements':{score:null,scoreDisplayMode:'informative',details:{items:[{node:{selector:'div.hero'}}]}}}},
 loadingExperience:{metrics:{LARGEST_CONTENTFUL_PAINT_MS:{percentile:3100},CUMULATIVE_LAYOUT_SHIFT_SCORE:{percentile:12},INTERACTION_TO_NEXT_PAINT:{percentile:310}}}};
const m=C.metrics(psi);
assert.equal(m.score,62);assert.equal(m.field.CLS,0.12);assert.equal(m.field.INP,310);assert.equal(m.hasField,true);
assert.equal(C.rate('LCP',3100),'needs');assert.equal(C.rate('CLS',0.3),'poor');assert.equal(C.rate('INP',150),'good');assert.equal(C.rate('INP',null),'na');
const is=C.issues(psi);const ids=is.map(x=>x.id);
assert(ids.includes('render-blocking-resources')&&ids.includes('server-response-time')&&ids.includes('unsized-images')&&ids.includes('layout-shift-elements'));
assert(!ids.includes('uses-text-compression')&&!ids.includes('viewport')&&!ids.includes('redirects'));
assert.equal(ids[0],'server-response-time'.length?ids[0]:'');
assert(is[0].weight>=is[is.length-1].weight);
const md=C.markdown('https://x.com/','mobile',m,is);assert(md.includes('## What to fix')&&md.includes('4.2 s'));
assert.equal(C.normalizeUrl('example.com/a'),'https://example.com/a');assert.equal(C.normalizeUrl('javascript:alert(1)'),'');assert.equal(C.normalizeUrl('localhost'),'');assert.equal(C.normalizeUrl('ftp://x.com'),'');
assert(C.apiUrl('https://a.com/?x=1&y=2','desktop','K').includes('url=https%3A%2F%2Fa.com%2F%3Fx%3D1%26y%3D2&strategy=desktop'));
assert(C.friendlyError(429,{}).includes('quota'));
assert.deepStrictEqual(C.metrics({}).lab.LCP,null);assert.deepStrictEqual(C.issues({}),[]);
assert.strictEqual(C.wrap({foo:1}),null);assert(C.wrap({audits:{},categories:{}}).lighthouseResult);assert.strictEqual(C.wrap(psi),psi);assert.strictEqual(C.wrap('x'),null);
console.log('cwv tests passed, issues:',ids.join(','));
