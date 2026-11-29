import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {openApp} from './helpers.mjs';

test('CSV-export neutraliseert spreadsheet-formules in tekstvelden',async({page})=>{
  await openApp(page);
  await page.evaluate(()=>{
    data.txs=[
      {id:'formula-1',type:'deposit',amount:100,fee:0,date:'2026-11-19T08:00:00',acct:'@SUM(1,1)',note:'=HYPERLINK("https://example.com","click")',mod:1},
      {id:'formula-2',type:'withdraw',amount:20,fee:0,date:'2026-11-19T08:01:00',acct:'-cmd|/C calc',to:'+SUM(1,1)',note:'veilig',mod:2},
    ];
    location.hash='#transacties';render();
  });
  await expect(page.locator('#txOut')).toBeVisible();
  const btn=page.locator('[data-act=csvfiltered]');
  let downloads=0;
  page.on('download',()=>downloads++);
  const cancel=page.waitForEvent('dialog',{timeout:5000});
  const firstClick=btn.click();
  const first=await cancel;
  expect(first.type()).toBe('confirm');
  expect(first.message()).toContain('versleutelde PWA-Core-kluis');
  await first.dismiss();await firstClick;
  expect(await page.evaluate(()=>document.querySelector('#txOut')!==null)).toBe(true);
  expect(downloads).toBe(0);
  const downloadPromise=page.waitForEvent('download',{timeout:5000});
  const approval=page.waitForEvent('dialog',{timeout:5000});
  const secondClick=btn.click();
  const second=await approval;
  expect(second.message()).toContain('financiële gegevens');
  await second.accept();await secondClick;
  const download=await downloadPromise;
  const csv=await readFile(await download.path(),'utf8');
  expect(csv).toContain("'@SUM(1,1)");
  expect(csv).toContain("'=HYPERLINK");
  expect(csv).toContain("'-cmd|/C calc");
  expect(csv).toContain("'+SUM(1,1)");
  expect(csv).not.toContain(';=HYPERLINK');
});
