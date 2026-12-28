// PWA-Core v1.6.1: een wachtwoordwijziging tijdens een lopende opslag mag geen nieuwe gegevens overschrijven.
import {test,expect} from '@playwright/test';

const OLD='synthetic old password 123',NEW='synthetic new password 456';

test('Wachtwoord wijzigen tijdens een lopende opslag bewaart de nieuwste transactie',async({page})=>{
  await page.route('https://api.coingecko.com/**',r=>r.fulfill({json:{}}));
  await page.route('https://api.alternative.me/**',r=>r.fulfill({json:{data:[]}}));
  await page.route('https://api.github.com/**',r=>r.fulfill({status:404,json:{message:'Not Found'}}));
  await page.goto('/index.html');
  await page.locator('#core-password').fill(OLD);
  await page.locator('#core-password-confirm').fill(OLD);
  await page.locator('[data-core-action=empty]').click();
  await page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);

  await page.evaluate(async({OLD,NEW})=>{
    const {vault,runtime}=window.PWACoreV1;
    await vault.flush();
    // Houd de versleuteling van de opslag vast tot de wachtwoordwijziging is begonnen.
    const real=crypto.subtle.encrypt,waiting=[];
    let hold=true;
    crypto.subtle.encrypt=async function(...args){
      const result=await real.apply(crypto.subtle,args);
      if(hold)await new Promise(resolve=>waiting.push(resolve));
      return result;
    };
    try{
      const tx={id:'race-deposit',type:'deposit',amount:100,date:'2026-10-01',mod:Date.now()};
      const saving=vault.setData({...vault.getData(),txs:[tx]});
      const changing=runtime.changePassword(OLD,NEW);
      while(!vault.getSyncMeta().keyDirty)await new Promise(resolve=>setTimeout(resolve,5));
      hold=false;
      waiting.forEach(resolve=>resolve());
      await Promise.all([saving,changing]);
    }finally{crypto.subtle.encrypt=real;}
  },{OLD,NEW});

  // Heropenen leest uitsluitend wat werkelijk is opgeslagen.
  await page.reload();
  const unlock=async password=>{
    await page.locator('#core-unlock-password').fill(password);
    await page.locator('#core-unlock-form button[type=submit]').click();
  };
  await unlock(OLD);
  await expect(page.locator('#core-gate-error')).not.toBeEmpty();
  expect(await page.evaluate(()=>window.PWACoreV1.vault.isUnlocked())).toBe(false);
  await unlock(NEW);
  await page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);
  expect(await page.evaluate(()=>window.PWACoreV1.vault.getData().txs.map(t=>t.id))).toEqual(['race-deposit']);
});
