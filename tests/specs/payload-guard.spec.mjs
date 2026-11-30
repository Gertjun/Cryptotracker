import {test,expect} from '@playwright/test';

const password='correct horse battery staple';

test.beforeEach(async({page})=>{
  await page.route('https://api.coingecko.com/**',r=>r.fulfill({json:{}}));
  await page.route('https://api.alternative.me/**',r=>r.fulfill({json:{data:[]}}));
  await page.route('https://api.github.com/**',r=>r.fulfill({status:404,json:{message:'Not Found'}}));
  await page.goto('/index.html');
  await expect(page.locator('#core-gate')).toBeVisible();
});

test('EA06 singleton refuses invalid writes without altering stored vault or revision',async({page})=>{
  await page.locator('#core-password').fill(password);
  await page.locator('#core-password-confirm').fill(password);
  await page.locator('[data-core-action=empty]').click();
  await page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);
  const result=await page.evaluate(async()=>{
    const v=window.PWACoreV1.vault;
    await v.flush();
    const before={raw:localStorage.getItem('cpt:vault'),revision:v.getRevision(),data:JSON.stringify(v.getData())};
    let rejected=false;
    try{await v.setData({...v.getData(),txs:[{id:'bad',type:'buy',qty:-1}]});}
    catch(e){rejected=e instanceof v.PayloadValidationError;}
    return {enabled:v.hasPayloadValidator(),rejected,unchanged:before.raw===localStorage.getItem('cpt:vault')&&before.revision===v.getRevision()&&before.data===JSON.stringify(v.getData()),unlocked:v.isUnlocked()};
  });
  expect(result).toEqual({enabled:true,rejected:true,unchanged:true,unlocked:true});
});

test('EA06 existing invalid encrypted vault remains locked and offers password-authorized encrypted recovery',async({page})=>{
  const original=await page.evaluate(async password=>{
    const {createVault}=await import('/js/core/vault-factory.js');
    const fixture=createVault({storagePrefix:'ea06-fixture',kdfIterations:100000});
    await fixture.create(password,{schema:1,v:1,txs:[{id:'bad',type:'buy',qty:-1}],deleted:[]});
    await fixture.flush();
    const raw=localStorage.getItem('ea06-fixture:vault');
    localStorage.setItem('cpt:vault',raw);
    return raw;
  },password);
  await page.reload();
  await page.locator('#core-unlock-password').fill(password);
  await page.locator('#core-unlock-form button[type=submit]').click();
  const recovery=page.locator('[data-core-action=invalid-recovery]');
  await expect(recovery).toBeVisible();
  expect(await page.evaluate(()=>window.PWACoreV1.vault.isUnlocked())).toBe(false);
  await page.locator('#core-unlock-password').fill('wrong synthetic password');
  await recovery.click();
  await expect(page.locator('#core-gate-error')).not.toBeEmpty();
  await expect(recovery).toBeEnabled();
  expect(await page.evaluate(()=>window.PWACoreV1.vault.isUnlocked())).toBe(false);
  await page.locator('#core-unlock-password').fill(password);
  const [download]=await Promise.all([page.waitForEvent('download'),recovery.click()]);
  expect(download.suggestedFilename()).toBe('crypto-portfolio-versleuteld-herstel.json');
  const stream=await download.createReadStream();
  const chunks=[];for await(const chunk of stream)chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString('utf8'))).toEqual(JSON.parse(original));
  expect(await page.evaluate(()=>localStorage.getItem('cpt:vault'))).toBe(original);
  expect(await page.evaluate(()=>window.PWACoreV1.vault.isUnlocked())).toBe(false);
});
