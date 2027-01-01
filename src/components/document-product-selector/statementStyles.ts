export const statementStyles=`
.st-view{position:fixed;inset:0;z-index:1000;background:#edf2f7;overflow:auto;color:var(--fu-ink,#1e293b);overscroll-behavior:contain}
.st-tools,.st-page header,.st-info,.st-totals,.st-page footer,.st-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.st-tools{position:sticky;top:0;background:white;padding:12px 22px;z-index:1;border-bottom:1px solid var(--fu-border)}
.st-tools span{flex:1;color:var(--fu-danger,#b33924)}
.st-page{box-sizing:border-box;width:297mm;padding:7mm 8mm 4mm;margin:16px auto;background:white;font:13px/1.35 Arial,"Microsoft YaHei",sans-serif;overflow-wrap:anywhere;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.st-page header{border-top:3px solid var(--fu-border,#cbd8e5);padding:8px 0}
.st-page header strong{font-size:23px;letter-spacing:2px;max-width:68%}
.st-page header b{border:1px solid currentColor;padding:4px 10px;font-size:14px}
.st-info{margin-bottom:9px}
.st-info b{max-width:41%;font-size:15px}
.st-page table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px}
.st-page :is(td,th){text-align:center;vertical-align:middle;border:1px solid #bac5d1;padding:0 3px}
.st-page th{font-weight:600;height:25px;background:var(--fu-table-head,#f3f7fb)}
.st-page thead tr:first-child th{color:var(--fu-primary,#143f6b);letter-spacing:2px}
.st-page td{height:51px}
.st-page tbody{border-bottom:1.5px solid #8997a8}
.st-page .st-alt{background:var(--fu-linen,#f3f7fb)}
.st-page .st-n{text-align:right;padding-right:5px}
.st-page img{width:45px;height:45px;object-fit:contain;margin:auto;display:block}
.st-page header b,.st-page thead tr:last-child th:last-child,.st-page .st-due,.st-totals div:last-child{color:var(--fu-danger,#b33924);font-weight:700}
.st-page .st-due{font-size:13px}
.st-qty{margin:11px 0}
.st-totals{gap:0;border:1px solid #bac5d1}
.st-totals div{display:flex;align-items:center;justify-content:space-between;flex:1;padding:8px 14px}
.st-totals div+div{border-left:1px solid #bac5d1}
.st-totals b{font-size:21px}
.st-page footer{margin:8px 0;line-height:1.5}
.st-page footer>div:first-child{max-width:67%}
.st-foot{border-top:1px solid #cbd8e5;color:#52667c;padding-top:6px;margin-top:8px;font-size:12px}
@media screen and (max-width:600px){
 .st-tools{left:0;max-width:100vw;box-sizing:border-box;flex-wrap:wrap;justify-content:flex-start;padding:10px 12px;gap:8px}
 .st-tools strong{flex:1;white-space:nowrap}
 .st-tools span{flex:0 0 100%;order:2;overflow-wrap:anywhere}
 .st-tools span:empty{display:none}
 .st-tools button{flex:none;white-space:nowrap}
}
@media print{
 @page{size:A4 landscape;margin:0}
 html:has(.st-view),body:has(.st-view){overflow:visible!important;height:auto!important;margin:0!important}
 body:has(.st-view)>:not(.st-view),.st-tools{display:none!important}
 .st-view{position:static;overflow:visible;background:white;--fu-primary:#143f6b;--fu-ink:#1e293b;--fu-border:#cbd8e5;--fu-linen:#f3f7fb;--fu-table-head:#f3f7fb}
 .st-page{margin:0;break-after:page}
 .st-page:last-child{break-after:auto}
}`;
