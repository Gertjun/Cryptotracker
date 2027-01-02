// PWA-Core v1.6.2 (#47): een apparaat met volle opslag mag na heropenen geen nieuwere gegevens op GitHub overschrijven.
import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';

const PASSWORD='synthetic full storage password 1';

test('Volle opslag en heropenen overschrijft geen nieuwere transacties op GitHub',async({browser,baseURL})=>{
  const appOrigin=new URL(baseURL).origin;
  let remote=null;
  const openDevice=async()=>{
    const context=await browser.newContext({baseURL});
    await context.route(url=>url.origin!==appOrigin,route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.host!=='api.github.com')return route.fulfill({json:{}});
      if(url.pathname==='/repos/synthetic/synthetic')return route.fulfill({json:{private:true,default_branch:'main'}});
      if(!url.pathname.includes('/contents/'))return route.fulfill({status:404,json:{}});
      if(request.method()==='GET')return remote
        ?route.fulfill({json:{sha:remote.sha,encoding:'base64',content:remote.content}})
        :route.fulfill({status:404,json:{}});
      const body=request.postDataJSON();
      if((remote?.sha??null)!==(body.sha??null))return route.fulfill({status:409,json:{}});
      remote={content:body.content,sha:createHash('sha1').update(body.content).digest('hex')};
      return route.fulfill({json:{content:{sha:remote.sha}}});
    });
    const page=await context.newPage();
    await page.goto('/index.html');
    return page;
  };
  const active=page=>page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);
  // Geeft de foutmelding van de synchronisatie terug, of null als die is geslaagd.
  const sync=page=>page.evaluate(async()=>{
    const {runtime,vault}=window.PWACoreV1;
    try{await runtime.syncNow(true);}catch(error){return String(error?.message||error);}
    return vault.getStorageStatus().lastError?.message??null;
  });
  const reopen=async page=>{
    await page.reload();
    await page.locator('#core-unlock-password').fill(PASSWORD);
    await page.locator('#core-unlock-form button[type=submit]').click();
    await active(page);
    return sync(page);
  };
  const count=page=>page.evaluate(()=>window.PWACoreV1.vault.getData().txs.length);
  const add=async(page,from,to)=>{
    await page.evaluate(async([from,to])=>{
      const {runtime,vault}=window.PWACoreV1,snapshot=window.CryptoPortfolioLegacy.snapshot();
      for(let i=from;i<to;i++)snapshot.data.txs.push({id:'t'+i,type:'buy',coinId:'bitcoin',sym:'BTC',name:'Bitcoin',
        qty:1,price:100,fee:0,date:'2026-01-01',created:i+1,mod:1700000000000+i,note:crypto.randomUUID()});
      await runtime.save(snapshot);
      await vault.flush();
    },[from,to]);
    expect(await sync(page)).toBeNull();
  };

  const full=await openDevice();
  await full.locator('#core-password').fill(PASSWORD);
  await full.locator('#core-password-confirm').fill(PASSWORD);
  await full.locator('[data-core-action=empty]').click();
  await active(full);
  await full.evaluate(()=>window.PWACoreV1.runtime.updateGitHub({owner:'synthetic',repo:'synthetic',token:'synthetic',branch:'main'}));
  await add(full,0,5);

  const other=await openDevice();
  await other.getByText('GitHub-instellingen',{exact:true}).click();
  for(const [key,value] of [['owner','synthetic'],['repo','synthetic'],['token','synthetic'],['branch','main']])
    await other.locator('#core-'+key).fill(value);
  await other.locator('#core-password').fill(PASSWORD);
  await other.locator('[data-core-action=import]').click();
  await active(other);
  expect(await sync(other)).toBeNull();
  expect(await sync(full)).toBeNull();
  expect([await count(full),await count(other)]).toEqual([5,5]);

  // Het eerste apparaat raakt vol terwijl het andere 400 transacties toevoegt.
  await full.evaluate(()=>{
    window.PWACoreV1.runtime.lock();
    let n=0;
    for(const size of [65536,4096,256])for(;;){
      try{localStorage.setItem('andere-app-'+n,'x'.repeat(size));n++;}catch{break;}
    }
  });
  await add(other,5,405);
  const newest=remote.sha;

  // Ophalen past niet: dat geeft een fout, ook na opnieuw openen, en GitHub blijft gelijk.
  expect(await reopen(full)).not.toBeNull();
  expect(remote.sha).toBe(newest);
  await reopen(full);
  expect(await sync(other)).toBeNull();
  expect(await count(other)).toBe(405);
  expect(remote.sha).toBe(newest);

  // Zodra er weer ruimte is, haalt het apparaat alles alsnog op.
  await full.evaluate(()=>{for(const key of Object.keys(localStorage))if(key.startsWith('andere-app-'))localStorage.removeItem(key);});
  expect(await reopen(full)).toBeNull();
  expect(await count(full)).toBe(405);
  expect(await sync(other)).toBeNull();
  expect(await count(other)).toBe(405);
});
