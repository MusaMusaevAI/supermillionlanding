// Usage: from final-v24, node /path/to/og-layout.cjs
// Requires @napi-rs/canvas 0.1.100 and sharp 0.35.6, no network requests.
const {GlobalFonts,createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const css=fs.readFileSync('kit/gazfond.css','utf8');
const src=fs.readFileSync('index.html','utf8');
const clr=(t)=>css.match(new RegExp('--gf-color-'+t+': *(#[0-9a-f]{6})','i'))[1];
const headline = src.match(/class="gf-hero__title m-title"><span>(.*?)<\/span><span class="m-mega" id="heroMega">(.*?)<\/span><span class="m-tag">(.*?)<br><span class="gf-nowrap">(.*?)<\/span>/).slice(1).map(s=>s.replaceAll('&nbsp;','\xa0'));
const over=src.match(/class="gf-overline gf-overline--big">([^<]+)/)[1];
const logoSrc=src.match(/class="m-header-logo-white" src="([^"]+)/)[1];
const [c1,c2]=css.match(/--gf-gradient-hero: linear-gradient\(to bottom right, (#[A-F0-9]+) 0%, (#[A-F0-9]+) 100%/).slice(1);
for(const n of ['InterDisplay-Bold','InterDisplay-Medium','Inter-Medium']){
 if(!GlobalFonts.registerFromPath(path.resolve('kit/fonts/'+n+'.woff2'),n))throw Error(n);
}
async function compose(art){
const scale=3,w=1200,h=630,cv=createCanvas(w*scale,h*scale),g=cv.getContext('2d');
g.scale(scale,scale);
const dx=w*h*h/(w*w+h*h),dy=w*w*h/(w*w+h*h);
let b=g.createLinearGradient(w/2-dx,h/2-dy,w/2+dx,h/2+dy);
b.addColorStop(0,c1);b.addColorStop(1,c2);g.fillStyle=b;g.fillRect(0,0,w,h);
let mask=g.createLinearGradient(0,144,0,280);mask.addColorStop(0,clr('blue-primary'));mask.addColorStop(1,clr('blue-primary')+'00');g.fillStyle=mask;g.fillRect(0,0,w,h);
const logo=await loadImage(await sharp(logoSrc,{density:480}).png().toBuffer());
g.drawImage(logo,60,41,188,188*76/117);
function label(text,x,y,size,style='InterDisplay-Medium',color='white'){
 g.fillStyle=clr(color);g.font=(style.endsWith('Bold')?'700 ':'500 ')+size+'px "'+style+'"';g.fillText(text,x,y);
 if(x+g.measureText(text).width>693)throw Error('Text overflow: '+text);
}
label(over,70,226,28,'Inter-Medium','light-blue');
label(headline[0],68,299,53);
label(headline[1],68,425,126,'InterDisplay-Bold');
label(headline[2],70,502,45);
label(headline[3],70,554,45);
const filename='kit/assets/3d/primary/'+art+'.webp';
if(!src.includes('kit/assets/3d/primary/')||!src.includes('"'+art+'"'))throw Error(filename);
const icon=await loadImage(await sharp(filename).png().toBuffer());
g.drawImage(icon,642,62,545,545);
await sharp(cv.toBuffer('image/png')).resize(1200,630).jpeg({quality:95,chromaSubsampling:'4:4:4',mozjpeg:true}).toFile(path.join(__dirname,'og-million-v24.jpg'));
}
(async()=>{await compose('hourglass')})();
