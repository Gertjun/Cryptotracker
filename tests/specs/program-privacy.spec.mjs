import {test,expect} from '@playwright/test';
import {openApp,seedTransactions,chartReady} from './helpers.mjs';

test('WP8.4: alle vijf grafiekmodi maskeren bedragen en markers ook in zoom',async({page})=>{
  const errors=await openApp(page);
  await seedTransactions(page);
  for(const mode of ['total','ptotal','profit','assets','pct']){
    await page.evaluate(mode=>{settings.pView=mode;settings.privacy=true;settings.pMarkers=true;settings.pRange='30';location.hash='';render()},mode);
    await chartReady(page);
    const plot=page.locator('#pchart .pc-plot');
    await expect(plot).toHaveAttribute('aria-label',/bedragen verborgen/);
    await plot.focus();
    await plot.press('Home');
    await expect(plot).toHaveAttribute('aria-valuetext',/bedragen verborgen$/);
    await expect(page.locator('#heroVal')).toHaveText('Bedragen verborgen');
    await expect(page.locator('#heroSub')).toHaveText('Persoonlijke gegevens verborgen');
    await expect(page.locator('#pchart .pc-axis')).toBeHidden();
    await expect(page.locator('#pchart .pdot,#view [data-act=pfmarkers]')).toHaveCount(0);
    await expect(page.locator('#plegend b')).toHaveCount(0);
    await expect(page.locator('#pperiod')).not.toContainText('Rendement');
    await page.locator('#view [data-act=pzoom]').click();
    const zoom=page.locator('#zoom');
    await expect(zoom).toBeVisible();
    const zp=zoom.locator('#pzchart .pc-plot');
    await expect(zp).toHaveAttribute('aria-label',/bedragen verborgen/);
    await zp.focus();
    await zp.press('Home');
    await expect(zp).toHaveAttribute('aria-valuetext',/bedragen verborgen$/);
    await expect(zoom.locator('#pzInfo')).toContainText('Bedragen verborgen');
    await expect(zoom.locator('#pzInfo b')).toHaveCount(0);
    await expect(zoom.locator('#pzchart .pc-axis')).toBeHidden();
    await expect(zoom.locator('.pdot,[data-act=pfmarkers]')).toHaveCount(0);
    await zp.press('End');
    await expect(zp).toHaveAttribute('aria-valuetext',/bedragen verborgen$/);
    await zoom.getByRole('button',{name:'Sluiten',exact:true}).click();
    await expect(zoom).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('WP8.5: absolute winst/verlies behoudt valuta, gerealiseerd resultaat en onbekende punten',async({page})=>{
  const errors=await openApp(page);
  const rows=await page.evaluate(()=>{
    const oldUnit=settings.unit,oldPrivacy=settings.privacy,oldFx=fx;
    const t=Date.now(),pts=[[t-2*864e5,900,1000,20],[t-864e5,null,1000,20],[t,1300,1000,40]];
    const el=document.createElement('div');
    try{
      fx={btcEur:50000,btcUsd:60000,ts:t};settings.privacy=false;
      return ['EUR','USD','BTC'].flatMap(unit=>{
        settings.unit=unit;
        return [false,true].map(big=>inUnit(()=>{
          const g=paintAssets(el,{pts},{big,profit:true});
          const labels=[0,1,2].map(i=>{const legend=document.createElement('div');legend.innerHTML=assetLegend(g,i);return legend.textContent});
          return {unit,big,values:g.S[0].v,labels,unknown:signed(g.S[0].v[1])};
        }));
      });
    }finally{settings.unit=oldUnit;settings.privacy=oldPrivacy;fx=oldFx}
  });
  for(const row of rows){
    expect(row.values).toEqual([-80,null,340]);
    expect(row.unknown).toBe('–');
    expect(row.labels[1]).toBe('Winst/verlies –');
    const currency=row.unit==='EUR'?'€':row.unit==='USD'?'$':'₿';
    expect(row.labels[0]).toContain(currency);
    expect(row.labels[2]).toContain(currency);
    expect(row.labels[0]).toContain('−');
    expect(row.labels[2]).toContain('+');
    const expected=row.unit==='EUR'?'340,00':row.unit==='USD'?'408,00':'0,0068';
    expect(row.labels[2]).toContain(expected);
  }
  expect(errors).toEqual([]);
});
