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
 await expect(page.getByRole('checkbox',{name:'选择色卡 G0626-F018',exact:true})).not.toBeChecked();
 await page.getByRole('button',{name:'更换首页封面 G0626-F018'}).click();
 const picker=page.getByRole('dialog',{name:'选择首页封面 · G0626-F018'});
 await picker.getByRole('radio',{name:/G0626-2-F018/}).check();
 await picker.getByRole('button',{name:'保存封面'}).click();
 await expect(picker).toHaveCount(0);
 await expect(page.getByRole('button',{name:'选择首页封面 G0626-F018'})).toHaveText('G0626-2');
 await page.getByRole('button',{name:'小程序展厅',exact:true}).click();
 await page.getByRole('button',{name:'首页排序'}).click();
 const order=page.getByRole('list',{name:'首页精选作品'});
 await page.getByRole('button',{name:'置顶 G0626-F018'}).click();
 await expect(order.getByRole('listitem').first()).toContainText('G0626-F018');
 await page.getByRole('button',{name:'保存排序'}).click();
 await expect(page.getByText('已保存首页顺序和展示数量')).toBeVisible();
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
