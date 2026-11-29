import {test,expect,type Locator} from '@playwright/test';
const preview='/tools/ui-preview/entries/ui-ux-pilot.html';

async function matrixValue(locator:Locator,key:'m31'|'m41'|'m43'){
  return locator.evaluate((element,k)=>{const t=getComputedStyle(element).transform;return t==='none'?0:new DOMMatrixReadOnly(t)[k];},key);
}
async function angleY(locator:Locator){
  return locator.evaluate(el=>{const t=getComputedStyle(el).transform;if(t==='none')return 0;const m=new DOMMatrixReadOnly(t);return Math.atan2(m.m31,m.m11)*180/Math.PI;});
}

test.describe('Fabric 首页精选作品 · 21st.dev Coverflow Carousel',()=>{
  test('使用上游组件默认构图、透视、间距、缩放和弹簧参数',async({page})=>{
    await page.setViewportSize({width:630,height:900});await page.goto(preview);
    const gallery=page.getByTestId('featured-gallery');
    await expect(page.getByTestId('theme-gallery-experiment')).toBeVisible();
    await expect(page.getByTestId('theme-gallery-phone')).toBeVisible();
    await expect(page.getByTestId('tge-family-featured')).toBeVisible();
    await expect(page.getByTestId('tge-family-carousel')).toBeVisible();
    await expect(page.getByTestId('tge-family-topics')).toBeVisible();
    await expect(gallery).toHaveAttribute('data-work-count','20');
    await expect(gallery).toHaveAttribute('data-real-image-count','3');
    await expect(gallery).toHaveAttribute('data-placeholder-count','17');
    await expect(gallery).toHaveAttribute('data-active-index','5');
    await expect(page.getByTestId('coverflow-carousel')).toBeVisible();
    await expect(page.getByTestId('coverflow-card')).toHaveCount(7);
    const carousel=page.getByTestId('coverflow-carousel');
    const left=page.locator('.fwc-coverflow-card[data-offset="-1"]');
    const right=page.locator('.fwc-coverflow-card[data-offset="1"]');
    const center=page.locator('.fwc-coverflow-card[data-active="true"]');
    await expect.poll(()=>angleY(left)).toBeGreaterThan(40);
    await expect.poll(()=>angleY(left)).toBeLessThan(50);
    await expect.poll(()=>angleY(right)).toBeLessThan(-40);
    await expect.poll(()=>angleY(right)).toBeGreaterThan(-50);
    expect(Math.abs(await angleY(center))).toBeLessThan(1);
    expect(await matrixValue(left,'m41')).toBeCloseTo(-220,0);
    expect(await matrixValue(right,'m41')).toBeCloseTo(220,0);
    expect(await matrixValue(left,'m43')).toBeCloseTo(-180,0);
    expect(await matrixValue(right,'m43')).toBeCloseTo(-180,0);
    expect(await carousel.evaluate(el=>getComputedStyle(el).perspective)).toBe('1200px');
    await expect(page.locator('.fwc-stage__background')).toHaveAttribute('src',/spring-gallery-background/);
    await expect(page.locator('.fwc-brand')).toContainText('Fabric');
    await page.screenshot({path:'artifacts/ui-ux-pilot/miniapp-featured-works-coverflow-630.png',fullPage:false});
    await page.setViewportSize({width:1440,height:1000});await page.goto(preview);
    await page.screenshot({path:'artifacts/ui-ux-pilot/miniapp-featured-works-coverflow-1440.png',fullPage:false});
    await page.setViewportSize({width:360,height:780});await page.goto(preview);
    await page.screenshot({path:'artifacts/ui-ux-pilot/miniapp-featured-works-coverflow-360.png',fullPage:false});
  });

  test('使用组件自带拖拽阈值和弹簧过渡切换作品',async({page})=>{
    await page.setViewportSize({width:390,height:844});await page.goto(preview);
    const gallery=page.getByTestId('featured-gallery');
    const center=page.locator('.fwc-coverflow-card[data-active="true"]');
    const box=await center.boundingBox();expect(box).not.toBeNull();
    const startX=box!.x+box!.width/2;const startY=box!.y+box!.height/2;
    await page.mouse.move(startX,startY);await page.mouse.down();
    await page.mouse.move(startX-120,startY,{steps:8});await page.mouse.up();
    await expect(gallery).toHaveAttribute('data-active-index','6');
    await page.screenshot({path:'artifacts/ui-ux-pilot/miniapp-featured-works-coverflow-drag-390.png',fullPage:false});
  });

  test('点击中心作品从底部弹出面料细节与成衣效果抽屉',async({page})=>{
    await page.setViewportSize({width:390,height:844});await page.goto(preview);
    const center=page.locator('.fwc-coverflow-card[data-active="true"]');
    await center.click();
    const drawer=page.getByTestId('featured-drawer');await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('tab')).toHaveCount(2);
    await expect(drawer.getByRole('tab',{name:'面料细节'})).toHaveAttribute('aria-selected','true');
    await drawer.getByRole('tab',{name:'成衣效果'}).click();
    await expect(drawer.getByRole('tab',{name:'成衣效果'})).toHaveAttribute('aria-selected','true');
    await page.screenshot({path:'artifacts/ui-ux-pilot/miniapp-featured-works-coverflow-drawer-390.png',fullPage:false});
    const handle=drawer.getByRole('button',{name:'调整抽屉高度'});
    const handleBox=await handle.boundingBox();expect(handleBox).not.toBeNull();
    await page.mouse.move(handleBox!.x+handleBox!.width/2,handleBox!.y+handleBox!.height/2);
    await page.mouse.down();await page.mouse.move(handleBox!.x+handleBox!.width/2,handleBox!.y+handleBox!.height/2+60,{steps:5});await page.mouse.up();
    await expect(drawer).toHaveClass(/is-short/);
    await handle.click();await expect(drawer).toHaveClass(/is-tall/);
    await drawer.locator('.fwc-drawer__media').click();await expect(page.getByTestId('featured-lightbox')).toBeVisible();
    await page.keyboard.press('Escape');await expect(page.getByTestId('featured-lightbox')).toHaveCount(0);
    await page.getByTestId('featured-drawer-scrim').click({position:{x:10,y:40}});await expect(drawer).toHaveCount(0);
  });

  test('减少动态效果时关闭 3D 与拖拽，保留键盘和按钮导航',async({page})=>{
    await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto(preview);
    const gallery=page.getByTestId('featured-gallery');const carousel=page.getByTestId('coverflow-carousel');
    expect(await carousel.evaluate(el=>getComputedStyle(el).perspective)).toBe('none');
    expect(Math.abs(await angleY(page.locator('.fwc-coverflow-card[data-offset="-1"]')))).toBeLessThan(1);
    await carousel.focus();await page.keyboard.press('ArrowRight');await expect(gallery).toHaveAttribute('data-active-index','6');
    await page.getByRole('button',{name:'下一件作品'}).click();await expect(gallery).toHaveAttribute('data-active-index','7');
  });

  test('键盘导航、首尾禁用状态和 360 / 375 / 390 宽度无横向溢出',async({page})=>{
    await page.setViewportSize({width:390,height:844});await page.goto(preview);
    const gallery=page.getByTestId('featured-gallery');const carousel=page.getByTestId('coverflow-carousel');
    await carousel.focus();await page.keyboard.press('ArrowRight');await expect(gallery).toHaveAttribute('data-active-index','6');
    await page.keyboard.press('ArrowLeft');await expect(gallery).toHaveAttribute('data-active-index','5');
    await page.goto(preview+'?featuredIndex=1');await expect(gallery).toHaveAttribute('data-active-index','1');
    await expect(page.getByRole('button',{name:'上一件作品'})).toBeDisabled();
    await page.getByRole('button',{name:'下一件作品'}).click();await expect(gallery).toHaveAttribute('data-active-index','2');
    await page.goto(preview+'?featuredIndex=20');await expect(gallery).toHaveAttribute('data-active-index','20');
    await expect(page.getByRole('button',{name:'下一件作品'})).toBeDisabled();
    for(const [width,height] of [[390,844],[375,812],[360,780]] as const){
      await page.setViewportSize({width,height});await page.goto(preview);
      const dimensions=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
      expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport+1);
      await expect(page.locator('.fwc-stage')).toBeVisible();
    }
  });

  test('原有主题轮播、作品墙、花型详情和选样册继续保留',async({page})=>{
    await page.setViewportSize({width:630,height:900});await page.goto(preview);
    await page.getByTestId('tge-family-carousel').click();await expect(page.getByTestId('circular-canvas')).toBeVisible();
    await expect.poll(()=>page.getByTestId('circular-canvas').getAttribute('data-ready')).toBe('true');
    await page.getByTestId('tge-family-topics').click();await expect(page.getByTestId('topic-entry-grid')).toBeVisible();
    await page.getByTestId('tge-family-collection').click();await expect(page.getByTestId('theme-collection-screen')).toBeVisible();
    await page.getByTestId('tge-family-detail').click();await expect(page.getByTestId('theme-detail-screen')).toBeVisible();
    await page.getByTestId('tge-bottom-sample').click();await expect(page.getByTestId('theme-selection-screen')).toBeVisible();
  });
});