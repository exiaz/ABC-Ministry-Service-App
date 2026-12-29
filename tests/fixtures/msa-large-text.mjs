import assert from 'node:assert/strict';

// Native selects can clip a value without increasing the document's scrollWidth.
export async function checkLargeText(page,width,selector,check){
  const viewport=page.viewportSize();
  await page.setViewportSize({width,height:740});
  const before=await page.evaluate(()=>{
    const style=document.documentElement.style,previous=style.fontSize;
    style.fontSize='200%';
    return previous;
  });
  try{
    await page.evaluate(()=>document.fonts.ready);
    const clipped=await page.locator(selector).evaluateAll(selects=>{
      const ctx=document.createElement('canvas').getContext('2d');
      return selects.filter(select=>{
        const style=getComputedStyle(select);
        ctx.font=style.font;
        const available=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
        return [...select.options].some(option=>ctx.measureText(option.text).width>available);
      }).map(select=>select.id);
    });
    assert.ok(await page.locator(selector).count(),'expected select controls');
    assert.deepEqual(clipped,[],'options should fit with enlarged text at '+width+'px');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(check)await check();
  }finally{
    await page.evaluate(value=>{document.documentElement.style.fontSize=value;},before);
    await page.setViewportSize(viewport);
  }
}
