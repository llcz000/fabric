import {expect,test} from '@playwright/test';

const preview='/tools/ui-preview/entries/ui-ux-internal-cards.html?exhibition=1';

// AC-180
test('色卡库分配主题、筛选并换封面，展厅保存首页顺序',async({page})=>{
 await page.goto(preview);
 const table=page.getByRole('table');
 const featured=page.getByRole('combobox',{name:'筛选首页精选'});
 const theme=page.getByRole('combobox',{name:'筛选展出主题'});
 await theme.selectOption('1');
 await featured.selectOption('displayed');
 await expect(table.getByRole('row')).toHaveCount(2);
 await expect(table.getByText('G0886-F018',{exact:true})).toBeVisible();
 await theme.selectOption('');
 await featured.selectOption('');
 await page.getByRole('switch',{name:'首页精选 G0626-F018'}).click();
 const assignment=page.getByRole('dialog',{name:'分配主题并加入精选 · G0626-F018'});
 await assignment.getByRole('combobox').selectOption('1');
 await assignment.getByRole('button',{name:'加入首页精选'}).click();
 await expect(assignment).toHaveCount(0);
 await expect(page.getByRole('switch',{name:'首页精选 G0626-F018'})).toHaveAttribute('aria-checked','true');
 await expect(page.getByRole('checkbox',{name:'选择色卡 G0626-F018',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'更换首页封面 G0626-F018'}).click();
 const picker=page.getByRole('dialog',{name:'选择首页封面 · G0626-F018'});
 await picker.getByRole('radio',{name:/G0626-2-F018/}).check();
 await picker.getByRole('button',{name:'保存封面'}).click();
 await expect(picker).toHaveCount(0);
 await expect(page.getByRole('button',{name:'选择首页封面 G0626-F018'})).toHaveText('G0626-2');
 await page.getByRole('button',{name:'小程序展厅',exact:true}).click();
 await page.getByRole('button',{name:'首页排序'}).click();
 const order=page.getByRole('list',{name:'首页精选作品'});
 await order.getByRole('listitem').filter({hasText:'G0626-F018'}).dragTo(order.getByRole('listitem').first());
 await expect(order.getByRole('listitem').first()).toContainText('G0626-F018');
 await page.getByRole('button',{name:'保存排序'}).click();
 await expect(page.getByText('已保存首页顺序和展示数量')).toBeVisible();
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/featured-draggable-desktop.png'});
 await page.getByRole('button',{name:'色卡库',exact:true}).click();
 await featured.selectOption('displayed');
 await expect(table.getByRole('row')).toHaveCount(2);
 await expect(table.getByText('G0626-F018',{exact:true})).toBeVisible();
});

test('窄屏色卡筛选和封面选择可操作，Esc 返回原入口',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(preview);
 const trigger=page.getByRole('button',{name:'更换首页封面 G0886-F018'});
 await trigger.click();
 await expect(page.getByRole('dialog',{name:'选择首页封面 · G0886-F018'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await page.keyboard.press('Escape');
 await expect(trigger).toBeFocused();
});

test('切换色卡视图保留筛选和导出选择，只有导出模式能勾选',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto(preview+'&many=1');
 const bar=page.getByRole('search',{name:'色卡筛选'});
 const query=bar.getByRole('searchbox',{name:'查找色卡'});
 const card=page.getByRole('checkbox',{name:'选择色卡 G0886-F018',exact:true});
 await page.getByRole('button',{name:'平铺',exact:true}).click();
 const grid=page.getByRole('list',{name:'色卡平铺'});
 await expect(grid.getByRole('listitem')).toHaveCount(33);
 await page.evaluate(()=>scrollTo(0,600));
 await expect.poll(()=>bar.evaluate(el=>el.closest('.card-library-filters')!.getBoundingClientRect().top)).toBeCloseTo(0,0);
 await query.fill('G0886');
 await expect(grid.getByRole('listitem')).toHaveCount(1);
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/card-grid-narrow.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'导出 Excel',exact:true}).click();
 await card.check();
 await bar.getByRole('button',{name:'列表',exact:true}).click();
 await expect(card).toBeChecked();
 await expect(query).toHaveValue('G0886');
 await page.getByRole('button',{name:'取消导出',exact:true}).click();
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'导出 Excel',exact:true}).click();
 await expect(card).not.toBeChecked();
 await card.check();
 const downloaded=page.waitForEvent('download');
 await page.getByRole('button',{name:'下载 Excel',exact:true}).click();
 expect((await downloaded).suggestedFilename()).toBe('sample-cards.xlsx');
 await expect(card).toHaveCount(0);
});

test('主题使用本地图片上传并保存封面',async({page})=>{
 await page.route('**/preview-theme-cover-upload',route=>route.fulfill({status:204}));
 await page.goto(preview);
 await page.getByRole('button',{name:'小程序展厅',exact:true}).click();
 await page.getByRole('button',{name:'新增主题',exact:true}).click();
 const form=page.getByRole('dialog',{name:'新增主题',exact:true});
 await expect(form.getByRole('button',{name:'上传本地封面'})).toBeVisible();
 await form.getByRole('textbox',{name:'主题名称',exact:true}).fill('本地封面验证');
 await form.locator('input[type=file]').setInputFiles('tools/ui-preview/assets/miniapp/fabric-a.webp');
 await expect(form.getByText('fabric-a.webp',{exact:true})).toBeVisible();
 await expect(form.getByRole('img',{name:'主题封面'})).toBeVisible();
 await page.screenshot({path:'artifacts/miniapp-exhibition-review/theme-local-cover.png'});
 await form.getByRole('button',{name:'保存主题'}).click();
 await expect(page.getByText('主题已保存',{exact:true})).toBeVisible();
 await expect(page.getByRole('img',{name:'本地封面验证封面'})).toBeVisible();
});
