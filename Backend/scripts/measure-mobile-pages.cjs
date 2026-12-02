// Local production-preview benchmark with synthetic API responses; no database access.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const base = 'http://127.0.0.1:4173';
const frontend = path.join(__dirname, '..', '..', 'Frontend');
const dist = path.join(frontend, 'dist');
const id = '65a000000000000000000001';
const full = (n) => ({
  _id: id.slice(0, -1) + String(n % 10),
  identification: { name: `Iglesia de prueba ${n}`, description: 'Comunidad cristiana que se reúne para servir y acompañar a sus vecinos. '.repeat(7), website: 'https://example.test', extraPublicText: 'Campo público auxiliar '.repeat(50) },
  location: { address: 'Avenida de prueba 123', commune: 'Ñuñoa', city: 'Santiago', coordinates: { type: 'Point', coordinates: [-70.6, -33.4] } },
  christianIdentity: { denomination: 'Evangélica', branch: 'Bautista', languages: ['Español'] },
  community: { activities: ['Jóvenes', 'Estudio bíblico', 'Deportes'], ministries: ['Bienvenida'], linkedCommunities: Array.from({ length: 4 }, (_, i) => ({ name: `Grupo ${i}`, description: 'Detalle público '.repeat(25) })) },
  meetings: [{ type: 'Culto', schedule: [{ day: 'Domingo', startTime: '11:00' }] }],
  doctrine: { characteristics: ['Santa Trinidad', 'Sola Scriptura'], officialStatement: 'Declaración pública '.repeat(30) },
  media: [{ type: 'image', category: 'banner', url: base + '/logo.webp' }],
  metadata: { dataStatus: 'published', testData: true },
});
const fullRows = Array.from({ length: 20 }, (_, i) => full(i + 1));
const cardRows = fullRows.map((c) => ({ _id: c._id, identification: { name: c.identification.name, description: c.identification.description.slice(0, 400) }, location: c.location, christianIdentity: { denomination: c.christianIdentity.denomination }, community: { activities: c.community.activities.slice(0, 2) }, meetings: [{ type: 'Culto', schedule: [{ day: 'Domingo', startTime: '11:00' }] }], media: c.media, metadata: c.metadata }));
const sessionUser={id:'session-test-user',name:'Usuario de prueba',username:'usuario_prueba',email:'prueba@example.test',role:'user',active:true,preferences:{},searchContext:{},criterionModes:{},answerStates:{},onboarding:{status:'completed',version:3,lastStep:3},profileRevision:0};
function responseFor(url) {
  const u = new URL(url), path = u.pathname.replace('/api', '');
  if (path === '/churches/search') {
    const limit=Number(u.searchParams.get('limit')||20),rows=u.searchParams.get('view') === 'card' ? cardRows : fullRows;
    return { data:rows.slice(0,limit), pagination: { page: Number(u.searchParams.get('page')||1), limit, total: 20, pages: Math.ceil(20/limit) } };
  }
  if (path.startsWith('/churches/')) return { data: full(1) };
  if (path.startsWith('/events')) return { data: [], pagination: { page: 1, limit: 12, total: 0, pages: 0 } };
  return { data: [], meta: { guest: true } };
}
async function main() {
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json','.woff2':'font/woff2'};
  let sessionSaveAttempts=0,sessionLogoutAttempts=0;
  const server=http.createServer((req,res)=>{const requestUrl=new URL(req.url,base);let pathname=decodeURIComponent(requestUrl.pathname);if(pathname==='/api/users/me'&&req.method==='GET'){const body=Buffer.from(JSON.stringify({data:sessionUser}));res.writeHead(200,{'Content-Type':'application/json','Content-Length':body.length,'Cache-Control':'no-store'});res.end(body);return;}if(pathname==='/api/users/me'&&req.method==='PATCH'){sessionSaveAttempts++;res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'Fallo simulado al guardar'}}));return;}if(pathname==='/api/auth/logout'){sessionLogoutAttempts++;res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'Fallo simulado al cerrar sesión'}}));return;}if(pathname.startsWith('/api/')){const data=Buffer.from(JSON.stringify(responseFor(requestUrl.href)));res.writeHead(200,{'Content-Type':'application/json','Content-Length':data.length,'Cache-Control':'no-store'});res.end(data);return;}if(pathname==='/')pathname='/index.html';let file=path.resolve(dist,'.'+pathname);if(!file.startsWith(dist+path.sep)){res.writeHead(400).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':pathname.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});res.end(data);});});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4173,'127.0.0.1',resolve);});
  const systemChrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  let browser;
  try {
    browser=await chromium.launch({ headless: true, ...(fs.existsSync(systemChrome) ? { executablePath: systemChrome, args: ['--headless=new'] } : {}) });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const routes = [
      ['Inicio', '/', '.landing-page'],
      ['Explorar', '/explorar', '.church-card'],
      ['Para ti', '/descubrir', '.discovery-card'],
      ['Ficha directa', '/iglesia/' + id, '.church-detail'],
    ];
    async function load(name, route, selector, cacheDisabled) {
      const page = await context.newPage(), cdp = await context.newCDPSession(page);
      await cdp.send('Network.setCacheDisabled', { cacheDisabled });
      let requests=0, apiRequests=0, apiBytes=0;const apiPaths=[],bodyTasks=[],apiInitiators=[];
      const failures=[],consoleErrors=[];page.on('requestfailed',r=>failures.push({url:r.url(),error:r.failure()?.errorText}));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
      cdp.on('Network.requestWillBeSent',event=>{if(event.request.url.endsWith('/api/churches/'+id))apiInitiators.push(event.initiator?.stack?.callFrames?.slice(0,5).map(x=>({file:x.url,line:x.lineNumber+1,function:x.functionName}))||[]);});
      await cdp.send('Network.enable');
      page.on('request',()=>requests++);
      page.on('response',res=>{if(!res.url().includes('/api/'))return;apiRequests++;apiPaths.push(new URL(res.url()).pathname+new URL(res.url()).search);bodyTasks.push(res.body().then(body=>{apiBytes+=body.length;}).catch(()=>{}));});
      const start=Date.now();
      await page.goto(base + '/#' + route, { waitUntil: 'domcontentloaded' });
      try{await page.locator(selector).first().waitFor({ state: 'visible', timeout: 12000 });}catch(e){console.error(JSON.stringify({screen:name,url:page.url(),apiPaths,failures,consoleErrors,body:(await page.locator('body').innerText()).slice(0,800)}));throw e;}
      const image=page.locator('main img').first();if(await image.count())await image.evaluate(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});}));
      const timeToContentMs=Date.now()-start;
      await Promise.all(bodyTasks);
      const transfer=await page.evaluate(()=>{const resources=performance.getEntriesByType('resource'),nav=performance.getEntriesByType('navigation')[0];return{bytes:resources.reduce((n,e)=>n+(e.transferSize||0),0)+(nav?.transferSize||0),networkRequests:resources.filter(e=>e.transferSize>0).length+(nav?.transferSize>0?1:0)}});
      await page.waitForTimeout(30);
      await page.close();
      return { screen:name,cache:cacheDisabled?'fría':'caliente',timeToContentMs,requests,networkRequests:transfer.networkRequests,transferredBytes:transfer.bytes,apiRequests,apiBytes,redundantApiRequests:apiPaths.length-new Set(apiPaths).size };
    }
    const results=[];
    for(const [name,route,selector] of routes)results.push(await load(name,route,selector,true));
    // Prime document and lazy route chunks, then measure the repeat visits from cache.
    for(const [name,route,selector] of routes)await load(name,route,selector,false);
    for(const [name,route,selector] of routes)results.push(await load(name,route,selector,false));
    const fullPayload=Buffer.byteLength(JSON.stringify(fullRows.slice(0,12))),cardPayload=Buffer.byteLength(JSON.stringify(cardRows.slice(0,12)));
    const authContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),tabs=await Promise.all([authContext.newPage(),authContext.newPage()]);
    for(const page of tabs)await page.addInitScript(({id})=>{sessionStorage.setItem('koinonia-session',JSON.stringify('test-only-token'));sessionStorage.setItem('koinonia-draft-'+id,JSON.stringify({values:{commune:'Ñuñoa'},states:{commune:'answered'},modes:{commune:'preferred'},dirty:['commune'],revision:0,flowVersion:3,step:0}));const originalFetch=window.fetch.bind(window);window.fetch=(input,init)=>{const url=typeof input==='string'?input:input.url;if(url.includes('/api/auth/logout')){window.__logoutNetworkFailures=(window.__logoutNetworkFailures||0)+1;return Promise.reject(new TypeError('Fallo de red simulado'));}return originalFetch(input,init);};},{id:sessionUser.id});
    await Promise.all(tabs.map(p=>p.goto(base+'/#/')));
    for(const page of tabs){const profile=page.getByRole('button',{name:'Mi perfil'});await profile.waitFor({state:'visible'});await profile.click();await page.getByRole('button',{name:'Cerrar sesión'}).waitFor({state:'visible'});}
    await tabs[0].getByRole('button',{name:'Cerrar sesión'}).click();
    await Promise.all(tabs.map(p=>p.waitForFunction(()=>!sessionStorage.getItem('koinonia-session'),null,{timeout:5000})));
    await new Promise(r=>setTimeout(r,150));const sessionTokens=await Promise.all(tabs.map(p=>p.evaluate(()=>sessionStorage.getItem('koinonia-session'))));
    const logoutCheck={twoTabsCleared:sessionTokens.every(x=>!x),simulatedSaveFailures:sessionSaveAttempts,simulatedLogoutNetworkFailure:(await tabs[0].evaluate(()=>window.__logoutNetworkFailures||0))===1,serverLogoutRequests:sessionLogoutAttempts};
    await authContext.close();
    console.log(JSON.stringify({ environment: 'Vite production build, synthetic API, mobile 390x844; local only',projectionComparison:{legacyFullChurchesBytes:fullPayload,cardProjectionBytes:cardPayload,savedBytes:fullPayload-cardPayload,savedPercent:Number((100*(fullPayload-cardPayload)/fullPayload).toFixed(1))},logoutCheck,results },null,2));
    await context.close();
  } finally { await browser?.close();server.close(); }
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
