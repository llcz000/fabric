import {expect,type Locator} from '@playwright/test';

// Inspect rendered fields, including ones not named by an individual change request.
export async function checkFieldBaseline(scope:Locator){
 const fields=scope.locator('input:not([type=file],[type=hidden],[type=checkbox],[type=radio]), select, textarea, [aria-haspopup=listbox], button[aria-controls][aria-expanded], summary').filter({visible:true});
 const count=await fields.count();
 expect(count,'No visible controls were inspected').toBeGreaterThan(0);
 for(let i=0;i<count;i++){
  const field=fields.nth(i);
  const wrapper=field.locator('xpath=ancestor::*[@data-field-shell or contains(@class,"pattern-library-search")][1]');
  const composite=await wrapper.count()>0;
  const box=composite?wrapper:field;
  const name=await field.evaluate(e=>e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.textContent?.trim().slice(0,24)||e.tagName);
  const check=async(focused:boolean)=>{
   const style=()=>box.evaluate(e=>{
    const s=getComputedStyle(e);
    return [s.borderWidth,s.borderStyle,s.borderColor,s.borderRadius,s.outlineStyle,s.boxShadow];
   });
   await expect.poll(style,{message:name+' '+(focused?'focused':'idle'),timeout:1800}).toEqual(['1px','solid',focused?'rgb(0, 83, 218)':'rgb(195, 205, 221)','8px','none',focused?'rgba(0, 83, 218, 0.094) 0px 0px 0px 2px':'none']);
   if(composite)expect(await field.evaluate(e=>{
    const s=getComputedStyle(e);return [s.borderWidth,s.outlineStyle,s.boxShadow,s.backgroundColor];
   }),name+' inner').toEqual(['0px','none','none','rgba(0, 0, 0, 0)']);
  };
  await field.blur();
  await check(false);
  if(await field.isDisabled())continue;
  await field.hover();await check(false);
  await field.focus();
  await expect(field).toBeFocused();
  await check(true);
  await field.blur();
  await check(false);
 }
}
