const chrome='ui-ux-internal-chrome.html?';
const patterns='ui-ux-internal-patterns.html?dimensions&palette-demo';
const media=chrome+'media';
const pages=[
 ['samples','客户选样','ui-ux-scan-selection.html?directory&manyCandidates&batch','搜索林女士，进入选样明细，预览原图并看图选样。'],
 ['documents','单据',chrome+'documents','按客户、货号或品名筛选，查看明细和结清状态。'],
 ['patterns','花型库',patterns,'展开色系，选择多个色块，应用筛选并清空。'],
 ['products','产品库','ui-ux-internal-fabrics.html?products=1&catalogGrid=1&linkedImages=1&productWorkspace=1','切换看图与列表，查看货号、关联图片及详情。'],
 ['fabrics','面料库','ui-ux-internal-fabrics.html?','筛选品名，查看关联产品。'],
 ['customers','客户档案',chrome+'customers','搜索客户，打开编辑并取消。'],
 ['stats','统计',chrome+'stats','切换统计维度，查看排行与图片。'],
 ['cards','色卡库','ui-ux-internal-cards.html?','筛选色卡并切换展示方式。'],
 ['models','模特图库','ui-ux-model-gallery.html?','查看图库和上传入口。'],
 ['exhibition','小程序展厅','ui-ux-internal-cards.html?exhibition=1&view=featured&spotlightDeck=1&curateDemo=1','查看精选作品，调整排序。'],
 ['members','成员管理',chrome+'members','使用虚构资料测试成员编辑。'],
 ['company','公司资料',chrome+'company','编辑公司名称和签字栏，预览仅保存文字。']
];
export const modules=pages.map(([id,title,route,hint])=>({id,title,route,hint}));
export const templates=[
 ['table','标准列表',chrome+'documents','FilterBar · DataTable','按客户筛选，检查表头和操作。'],
 ['tiles','图片平铺',patterns+'&grid-review&gallery=1','TileGrid','打开缩略图，关闭原图后检查焦点。'],
 ['edit','新增编辑',chrome+'members','EditForm','新增模拟成员，修改姓名并保存。'],
 ['choice','选择弹窗',chrome+'documentPicker','ChoiceDialog','从产品库添加，勾选多项并完成选择。'],
 ['drawer','详情抽屉',chrome+'documents','DetailDrawer','展开单据明细，按 Esc 关闭。'],
 ['media','图片管理',media,'ImageManager','拖动图片排序，切换三类图片并上传或移除。'],
 ['stat','统计展示',chrome+'stats','StatCard · RankingTile','检查指标和排行，切换时间范围。']
].map(([id,title,route,source,hint])=>({id,title,route,source,hint}));
