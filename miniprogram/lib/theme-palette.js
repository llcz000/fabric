// These paper and ink pairs echo the supplied exhibition covers.
const palettes=new Map([
 ['几何秩序',['#eee1d6','#6d3e35']],
 ['田园碎花',['#e2eee8','#31564a']],
 ['浪漫花卉',['#f2e3e7','#6c3e57']],
 ['油彩花卉',['#efe6d4','#614a2d']],
 ['野性魅力',['#e7e5db','#414b3d']],
 ['摩登点域',['#f0e0da','#6b4141']],
 ['重构波西米亚',['#eae0d3','#634a32']],
 ['海岛假日',['#e0edf0','#315465']],
 ['花卉剪影',['#deebe3','#30554e']],
 ['都市烈焰',['#f3dedd','#7a3535']],
 ['多元格纹',['#e4e8f0','#414d6d']],
 ['度假条纹',['#e9eddf','#415842']],
 ['暗夜花园',['#e7e4ee','#4b3e60']],
 ['趣味涂鸦',['#d9ece7','#2d514c']],
 ['夏日水果',['#f7e5bc','#694619']],
 ['晕染肌理',['#ebdde5','#5f3d54']]
]);

function themePaletteStyle(title,backgroundColor){
 if(typeof backgroundColor==='string'&&/^#[0-9a-f]{6}$/i.test(backgroundColor)){
  const channels=[1,3,5].map(start=>{
   const v=parseInt(backgroundColor.slice(start,start+2),16)/255;
   return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);
  });
  const luminance=channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
  const ink=luminance>0.179?'#000000':'#ffffff';
  return '--theme-paper:'+backgroundColor+';--theme-title-ink:'+ink+';--theme-copy-ink:'+ink;
 }
 const colors=palettes.get(title);
 return colors ? '--theme-paper:'+colors[0]+';--theme-title-ink:'+colors[1] : '';
}

module.exports={themePaletteStyle};
