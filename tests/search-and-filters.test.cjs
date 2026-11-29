const {test}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs');
const detect=require('../lib/detect.js');
const prose='Terms and Conditions are legally binding agreements between a service provider and its users. They establish data collection, intellectual property, payment terms and dispute resolution. '.repeat(5);
for(const url of ['https://search.brave.com/search?q=terms+and+conditions','https://www.google.com/search?q=privacy+policy','https://www.bing.com/search?q=terms','https://duckduckgo.com/?q=privacy','https://search.yahoo.com/search?p=terms','https://example.test/search?q=terms']){
 test('search results are never an agreement: '+url,()=>{
  const dom=new JSDOM(`<title>Terms and Conditions - Search</title><main><form role="search" action="/search"><input name="q"></form><h1>Terms and conditions</h1><p>${prose}</p><a href="https://service.test/terms">Terms of service</a></main><footer><a href="/privacy">Privacy Policy</a></footer>`,{url});
  const page=detect.inspect(dom.window.document,url);
  assert.equal(page.detection.isTC,false);assert.equal(page.links.length,0);assert.equal(detect.promptContext(dom.window.document,page).show,false);dom.window.close();
 });
}
test('a search company’s actual privacy policy remains readable',()=>{
 const url='https://www.google.com/privacy';const dom=new JSDOM(`<title>Privacy Policy</title><main><h1>Privacy Policy</h1><p>We collect your email address to run your account. You may delete it in settings at any time.</p></main>`,{url});
 assert.equal(detect.inspect(dom.window.document,url).detection.isTC,true);dom.window.close();
});
for(const title of ['What are Terms and Conditions?','Terms and Conditions Template','Privacy Policy Generator','Privacy Policy Explained'])test('explainer and template excluded: '+title,()=>{
 const dom=new JSDOM(`<title>${title}</title><main><h1>${title}</h1><p>${prose}</p></main>`,{url:'https://example.test/privacy-policy'});
 assert.equal(detect.inspect(dom.window.document,dom.window.location.href).detection.isTC,false);dom.window.close();
});
test('topic badges show real counts and filter all matching evidence without truncation',()=>{
 const dom=new JSDOM('<div id="root"></div>',{runScripts:'outside-only'});dom.window.chrome={runtime:{openOptionsPage(){}}};dom.window.eval(fs.readFileSync('lib/ui.js','utf8'));
 const points=Array.from({length:65},(_,i)=>({title:'Payment '+i,detail:'Refunds are not offered. Source '+i,category:'cancellationRefunds',severity:'medium'}));
 points.push({title:'Data use',detail:'We collect your email address.',category:'dataCollection',severity:'medium'});
 const root=dom.window.document.getElementById('root');dom.window.TCUI.render(root,{mode:'full',summary:{overallRisk:'medium',watchOutPoints:points,considerPoints:[]},sources:[]});
 assert.match(root.querySelector('.risk-points h3').textContent,/66 points/);
 root.querySelector('.topic-tag').click();assert.equal(root.querySelector('details').open,true);assert.equal(root.querySelectorAll('blockquote').length,65);assert.match(root.querySelector('.finding-count').textContent,/65 findings about payments/);
 [...root.querySelectorAll('.topic-filter')].find(el=>el.textContent==='Data (1)').click();assert.equal(root.querySelectorAll('blockquote').length,1);assert.match(root.querySelector('blockquote').textContent,/email/);
 [...root.querySelectorAll('.topic-filter')].find(el=>el.textContent==='All (66)').click();assert.equal(root.querySelectorAll('blockquote').length,66);dom.window.close();
});
