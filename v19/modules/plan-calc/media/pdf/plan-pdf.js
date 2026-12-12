(function () {
  "use strict";
  const C = {
    ink:"#1C1F35", navy:"#283069", blue:"#0051FF", sky:"#67A9FF", ice:"#94E6FF", orange:"#FF7D4A",
    white:"#FFFFFF", paper:"#F4F5FF", line:"#DFE3F3", muted:"#515A77", light:"#E5EDFF", peach:"#FFF0E8"
  };
  function coverBg(w, h, phone) {
    var k = 1.6, c = document.createElement("canvas"); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    var x = c.getContext("2d"); x.fillStyle = "#F4F5FF"; x.fillRect(0, 0, c.width, c.height);
    var spots = phone
      ? [[0.9, 0.45, 0.75, "103,169,255", 0.22], [0.1, 1.0, 0.66, "255,125,74", 0.18], [1.0, 0.9, 0.62, "0,81,255", 0.14]]
      : [[0.85, 0.18, 0.45, "103,169,255", 0.22], [1.0, 0.7, 0.4, "0,81,255", 0.16], [0.7, 1.0, 0.45, "255,125,74", 0.2]];
    spots.forEach(function (s) {
      var R = s[2] * c.width, g = x.createRadialGradient(s[0] * c.width, s[1] * c.height, 0, s[0] * c.width, s[1] * c.height, R);
      g.addColorStop(0, "rgba(" + s[3] + "," + s[4] + ")"); g.addColorStop(0.7, "rgba(" + s[3] + ",0)");
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    });
    return c.toDataURL("image/jpeg", 0.9);
  }

  window.buildPlanPdf = async function (D, mode) {
    if (!D.img.logo) throw new Error("Не загружен логотип фонда");
    const notes = Array.from(document.querySelectorAll("[data-plan-note]"), el => ({
      title: el.querySelector("h3").textContent, text: el.querySelector("p").textContent,
      url: el.querySelector("a").href, source: el.querySelector("a").textContent
    }));
    if (notes.length !== 6) throw new Error("Не загружены условия расчёта");
    const intro = document.querySelector("[data-plan-intro]").textContent;
    var jsPDF = window.jspdf.jsPDF, phone = mode === "phone";
    var G = phone ? { w: 360, h: 780, m: 20 } : { w: 841.89, h: 595.28, m: 38 };
    var W = G.w - G.m * 2, pages = 6, pageNo = 0;
    var doc = new jsPDF({ unit: "pt", format: [G.w, G.h], orientation: phone ? "portrait" : "landscape", compress: true });
    doc.addFileToVFS("Inter-500.ttf", window.__PDF_FONT_500); doc.addFont("Inter-500.ttf", "Inter", "normal");
    doc.addFileToVFS("Inter-700.ttf", window.__PDF_FONT_700); doc.addFont("Inter-700.ttf", "Inter", "bold");
    doc.setProperties({ title: "Личный план · Цель миллион", subject: "Предварительный расчёт программы долгосрочных сбережений", author: "by Musa Musaev", creator: "by Musa Musaev" });
    var rub = D.rub;
    doc.setLanguage("ru");
    doc.setProperties({ title:"Личный план долгосрочных сбережений", subject:"Предварительный расчёт от " + D.dateTxt });
    for (const [weight, style] of [[500, "normal"], [700, "bold"]]) {
      const file = "InterDisplay-" + weight + ".ttf";
      doc.addFileToVFS(file, window["__PDF_DISPLAY_" + weight]);
      doc.addFont(file, "InterDisplay", style);
    }
    const {w,h,m} = G, R = w-m, A = D.hp, S = D.hg, yr = D.startYear;
    const calc = window.__PDF_QR.url.split("#")[0]+"#calc";
    const clean = s => String(s).replace(/[\u00a0\u202f]/g," ").replace(/[\u2010-\u2015]/g,"-").trim();
    const money = n => clean(rub(Math.round(n)));
    const upper = str => str.charAt(0).toUpperCase()+str.slice(1);
    const dateFor = n => {
      if(!n) return "Больше 40 лет";
      const i=D.startMonth+n-1;
      return "янв. февр. март апр. май июнь июль авг. сент. окт. нояб. дек.".split(" ")[i%12]+" "+(yr+Math.floor(i/12));
    };
    const monthCount = D.months || D.pmYears * 12;
    const goalDate = D.gDate || dateFor(D.g);
    const payDate = D.payDate || dateFor(monthCount+1);
    const cut = D.years[D.years.length-1].date || dateFor(monthCount);
    const duration = n => {
      const y=Math.floor(n/12), t=n%12;
      return [y ? y+" "+D.plural(y,["год","года","лет"]) : "",t?t+" мес.":""].filter(Boolean).join(" ");
    };
    function fill(c){ doc.setFillColor(c); }
    function stroke(c){ doc.setDrawColor(c); }
    function font(size,bold){ doc.setFont(size>=16 ? "InterDisplay" : "Inter",bold?"bold":"normal"); doc.setFontSize(size); }
    function tw(s,size,bold){ font(size,bold);return doc.getTextWidth(clean(s)); }
    function line(x,y,x2,y2,c=C.line,thickness=0.7){
      stroke(c);doc.setLineWidth(thickness);doc.line(x,y,x2,y2);
    }
    function rr(x, y, w, h, r, c) { fill(c); doc.roundedRect(x, y, w, h, Math.min(r, h / 2, w / 2), Math.min(r, h / 2, w / 2), "F"); }
    function img(url, x, y, w, h, fmt) { if (url) try { doc.addImage(url, fmt || "PNG", x, y, w, h, undefined, "FAST"); } catch (e) {} }
    function fitImg(url, ratio, x, y, box) { if (!url) return; var w = box, h = box; if (ratio > 1) h = box / ratio; else w = box * ratio; img(url, x + (box - w) / 2, y + (box - h) / 2, w, h); }
    function dot(x, y, r, c) { fill(c); doc.circle(x, y, r, "F"); }
    function rect(x,y,b,d,c){if(b>0 && d>0){fill(c);doc.rect(x,y,b,d,"F");}}
    function text(s,x,y,size=11,b=false,c=C.ink,align="left",max=W){
      s=clean(s);
      if(!s)return 0;
      while(tw(s,size,b)>max && size>6)size-=0.25;
      font(size,b);doc.setTextColor(c);doc.text(s,x,y+size*0.81,{align});
      return doc.getTextWidth(s);
    }
    const end=(s,x,y,size,b,c,max)=>text(s,x,y,size,b,c,"right",max);
    function wrap(s,max,size,b=false){
      font(size,b);
      const words=clean(s).replace(/(\d) (?=\d{3}\b|₽|%)/g,"$1\u00a0").replace(/(^| )(в|с|и|на|от|к|за|до|по|не|из|о|для) /gi,"$1$2\u00a0").split(/ +/);
      const lines=[];
      let cur="";
      words.forEach(token=>{
        const next=cur ? cur+" "+token : token;
        if(cur && doc.getTextWidth(next.replace(/\u00a0/g," "))>max){ lines.push(cur); cur=token; }
        else cur=next;
      });
      if(cur) lines.push(cur);
      return lines;
    }
    function para(s,x,y,max,size=11,c=C.muted,b=false,lead=1.33){
      const lines=wrap(s,max,size,b);
      lines.forEach((s,i)=>text(s,x,y+size*lead*i,size,b,c,"left",max+0.3));
      return y+lines.length*size*lead;
    }
    function link(label,url,x,y,size=11,max=W){
      const len=text(label,x,y,size,true,C.blue,"left",max);
      line(x,y+size+2,x+len,y+size+2,C.sky);
      doc.link(x,y-3,len,size+8,{url});
    }
    function marked(s,no,x,y,size=11,bold=false,max=W,c=C.ink){
      const dx=text(s,x,y,size,bold,c,"left",max-7);
      text(no,x+dx+2.5,y-1,Math.min(8,size*0.63),true,C.blue);
      doc.link(x,y-2,dx+8,size+5,{pageNumber:[0,3,4,2,5,5,6][no]});
    }
    function footnotes(ids){
      const sz=phone?8.7:8.25, lh=1.22, gap=18, two=!phone&&ids.length===2;
      const col=two?(W-gap)/2:W;
      const list=ids.map(n=>notes[n-1]);
      const heights=list.map(note=>wrap(note.text,col,sz).length*sz*lh+sz+10);
      let y=h-(phone?38:43)-(two?Math.max(...heights):heights.reduce((s,n)=>s+n,0));
      const top=y-11;
      line(m,top,R,top);
      list.forEach((note,i)=>{
        const x=m+(two?i*(col+gap):0);
        text(note.title,x,y,sz,true,C.navy,"left",col*0.71);
        const sw=Math.min(tw(note.source,sz,true),col*0.28);
        end(note.source,x+col,y,sz,true,C.blue,col*0.28);
        doc.link(x+col-sw-2,y-2,sw+3,sz+4,{url:note.url});
        para(note.text,x,y+sz+4,col,sz,C.muted,false,lh);
        if(!two)y+=heights[i];
      });
      return top;
    }
    function page(title,ids=[]){
      if(pageNo++)doc.addPage([w,h],phone?"portrait":"landscape");
      rect(0,0,w,h,C.white);
      const lh=phone?30:37,ly=phone?13:14;
      doc.addImage(D.img.logo,"PNG",m,ly,lh*D.img.logoRatio,lh,"logo","FAST");
      doc.link(m,ly,lh*D.img.logoRatio,lh,{url:"https://gazfond-pn.ru/"});
      if(!phone){
        line(m+78,17,m+78,47);
        text("Личный план ПДС",m+94,17,14,true,C.navy);
        text("Программа долгосрочных сбережений",m+94,36,9.3,false,C.muted);
      }
      end(phone?"Личный план ПДС":D.dateTxt,R,phone?14:24,phone?11:10,true,C.navy);
      if(phone)end(D.dateTxt,R,30,9,false,C.muted);
      const fy=h-(phone?21:24);
      text(phone?"ГАЗФОНД пенсионные накопления":"АО «НПФ ГАЗФОНД пенсионные накопления»   /   Лицензия Банка России № 430",m,fy,phone?8:8.5,false,C.muted);
      end("0"+pageNo+"  /  0"+pages,R,fy,9,true,C.navy);
      const step=phone?W/6:16;
      for(let i=0;i<6;i++){
        const x=phone?m+i*step:R-126-(6-i)*step;
        rect(x,phone?56:28,step-3,3,i+1===pageNo?C.orange:i<pageNo?C.blue:C.line);
        doc.link(x,phone?50:20,step-2,15,{pageNumber:i+1});
      }
      if(title)text(title,m,phone?77:75,phone?24:29,true,C.ink,"left",W);
      return ids.length?footnotes(ids):fy-14;
    }
    function asset(k,x,y,side){fitImg(D.img[k],D.img[k+"Ratio"],x,y,side);}
    const colors=[C.navy,C.blue,C.sky,C.ice];
    function bar4(x,y,b,d,s){
      let cursor=x;
      [s.contrib,s.cofin,s.ded,s.inc].forEach((v,i)=>{
        const bw=b*v/(s.value||1);
        rect(cursor,y,bw,d,colors[i]);cursor+=bw;
      });
    }
    function button(x, y, w, h, label, url, sub) {
      rr(x, y, w, h, h / 2, C.blue);
      text(label,x+w/2,y+h/2-7,14,true,C.white,"center",w-24);
      doc.link(x, y, w, h, { url: url });
    }
    function qr(x, y, size) {
      if (!window.__PDF_QR) return;
      var rows = window.__PDF_QR.rows, n = rows.length, cell = size / n;
      fill(C.white); doc.rect(x - cell * 4, y - cell * 4, size + cell * 8, size + cell * 8, "F");
      fill(C.ink);
      rows.forEach(function (r, ry) { for (var rx = 0; rx < n; rx++) if (r.charAt(rx) === "1") doc.rect(x + rx * cell, y + ry * cell, cell + 0.15, cell + 0.15, "F"); });
      doc.link(x, y, size, size, { url: window.__PDF_QR.url });
    }
    function cover(){
      page();
      const top=phone?69:68,bottom=phone?415:351;
      img(coverBg(w,bottom-top,phone),0,top,w,bottom-top,"JPEG");
      if(phone)asset("column",R-156,200,210);
      else asset("column",R-336,47,310);
      text("Моя цель",m,phone?95:108,phone?19:25,true,C.navy);
      text(money(D.target),m,phone?125:146,phone?48:71,true,C.blue,"left",phone?W:505);
      const covered = D.first >= D.target;
      const when=covered?"Цель покрыта стартовым взносом":"Расчётный срок до цели";
      text(when,m,phone?211:246,phone?12:14,false,C.muted);
      text(D.g?upper(goalDate):"Больше 40 лет",m,phone?234:268,phone?23:27,true,C.ink,"left",phone?188:444);
      if(D.g)text(covered?"В первый месяц":duration(D.g),m,phone?266:305,phone?12:14,false,C.muted,"left",phone?180:450);
      else para("Попробуйте увеличить взнос или снизить цель.",m,phone?271:305,phone?160:450,12);
      if(phone) {
        text("Взнос в месяц",m,327,12,false,C.muted);
        text(money(D.monthly),m,348,24,true,C.blue,"left",174);
      }
      const result = D.now15?"Выплаты по возрасту":"Обращение за выплатами";
      const val=D.now15?"Уже доступны":upper(payDate);
      const facts=[["Взнос в месяц",money(D.monthly)],[result,val],["Прогноз на "+cut,money(A.value)]];
      if(phone)facts.shift();
      facts.forEach(([label,v],i)=>{
        const x=m+(phone?0:i*W/3), y=phone?434+68*i:378;
        if(!phone&&i)line(x-13,y,x-13,y+54);
        if(phone&&i)line(m,y-12,R,y-12);
        if(label===result)marked(label,4,x,y,phone?11.8:12,false,W/3+135,C.muted);
        else text(label,x,y,phone?11.8:12,false,C.muted);
        text(v,x,y+20,phone?23:24,true,i===facts.length-1?C.blue:C.navy,"left",phone?W:W/3-24);
      });
      const reason=!D.monthly?(covered?"Стартовый взнос покрывает цель. Прогноз рассчитан без ежемесячных взносов. Срок выплат зависит от условий договора.":"По расчёту цель достижима без ежемесячных взносов. Доходность не гарантирована. Срок выплат зависит от условий договора."):covered?"Для цели достаточно стартового взноса. В прогнозе учтены и ежемесячные взносы. Срок выплат зависит от условий договора.":D.now15?"Расчёт на 15 лет предполагает, что вы продолжаете копить и не оформляете выплаты.":!D.g||D.g>monthCount?
        "К дате обращения за выплатами цель ещё не достигнута. Расчёт до цели предполагает, что вы продолжаете копить.":
        "Достижение цели само по себе не даёт права получить всю сумму. Для выплат важны возраст и срок договора.";
      const t=phone?570:453;
      rr(m,t,W,phone?70:45,13,C.paper);
      para(reason,m+14,t+(phone?12:14),W-28,phone?11.6:11.5,C.navy,true,1.3);
      const setup=D.chips.slice(D.first?2:1).join(", ")+(D.first?". Стартовый взнос "+money(D.first):"");
      let y=para(upper(setup)+". Доходность 10 % годовых взята для примера.",m,phone?650:510,W,phone?10.3:10,C.muted);
      para(intro,m,y+(phone?7:6),W,phone?8.4:8.1,C.muted,false,1.2);
    }
    function sources(){
      const bottom=page("Из чего сложится сумма",[3]);
      const rows=[
        ["own","Ваши взносы","contrib",0],
        ["gov","Господдержка","cofin",1],
        ["tax","Вычет на счёте","ded",3],
        ["growth","Доход фонда","inc",2]
      ];
      const first=D.g?S:A, compare=!!D.g && D.g!==monthCount;
      const label=D.first>=D.target?"В конце первого месяца":D.g?"При достижении цели":"На конец расчёта";
      const at=D.g?goalDate:cut;
      const top=phone?121:126, b=phone?W:310;
      rr(m,top,b,phone?114:288,19,C.paper);
      const x=m+(phone?16:21);
      text(label,x,top+(phone?15:23),phone?12:14,true,C.navy);
      text(money(first.value),x,top+(phone?36:55),phone?28:32,true,C.blue,"left",b-42);
      text(upper(at),x,top+(phone?72:100),phone?11:12,false,C.muted);
      bar4(x,top+(phone?94:138),b-(x-m)*2,phone?8:16,first);
      const share=(Math.round(first.contrib/first.value*1000)/10).toString().replace(".",",");
      if(!phone){
        text(share+" %",x,top+182,34,true,C.navy);
        para("от расчётной суммы составят ваши личные взносы.",x,top+227,b-42,11.4);
      }
      const tx=phone?m:m+344,bw=R-tx,sy=phone?259:top+4;
      const cols=compare?2:1,colW=phone?92:118;
      const numStart=R-colW*(cols-1);
      end(compare?upper(goalDate):upper(at),numStart,sy,phone?10.4:11,true,C.blue,colW-3);
      if(compare)end(upper(cut),R,sy,phone?10.4:11,true,C.navy,colW-3);
      text("Источник",tx,sy,phone?10.4:11,true,C.muted);
      const rh=phone?39:51;
      rows.concat([["","Итого","value",0]]).forEach(([key,name,id,no],i)=>{
        const y=sy+22+rh*i;
        line(tx,y,R,y);
        const yy=y+rh/2-(phone?5.5:6.5);
        if(key){
          if(phone)dot(tx+4,yy+5,3.8,colors[i]);
          else {asset(key,tx,y+6,37);dot(tx+49,yy+6,4.2,colors[i]);}
        }
        const lx=tx+(key?(phone?14:61):0),max=bw-cols*colW-(lx-tx)-2;
        if(no)marked(name,no,lx,yy,phone?10.8:12.2,false,max);
        else text(name,lx,yy,phone?11:12.6,i===4,C.ink,"left",max);
        const size=phone?11.4:13;
        end(money(first[id]),numStart,yy,size,true,i===4?C.blue:C.ink,colW-7);
        if(compare)end(money(A[id]),R,yy,size,true,C.navy,colW-7);
      });
      const tax=D.reinvest?"Вычет учтён, если вы сами внесёте его на счёт.":D.deductionSkipped&&!D.now15?
        "Вычет не учтён. Для него до обращения за выплатами должно пройти не менее "+D.minDeductionYears+" лет.":"Возврат налога в накоплениях не учтён.";
      const why=!D.monthly?"Ежемесячных взносов в расчёте нет.":D.first>=D.target?"В первом месяце учтены стартовый и ежемесячный взносы.":!D.g?"При текущем взносе цель выходит за пределы 40 лет.":D.g>monthCount?
        "Дата цели позже конца расчёта. Чтобы её достичь, нужно продолжить взносы.":"Взнос за последний месяц учтён целиком, поэтому итог может превысить цель.";
      const summary=phone?share+" % суммы составят ваши взносы. "+tax+" "+why:why+" "+tax+" Суммы округлены до рубля.";
      para(summary,m,phone?494:439,W,phone?11.3:11.5,C.muted);
    }
    function roadmap(){
      const step=D.stepMonths, short=step<12, Y=short?D.checkpoints:D.years, n=Y.length;
      const title=({1:"По месяцам",3:"Каждые три месяца",6:"Каждые полгода",12:"Накопления по годам"})[step];
      const bottom=page(title,[1]);
      const summary=(short?"Взносы и сумма на счёте с начала накоплений.":"Итоги на конец каждого календарного года.")+" Расчёт по "+cut+" года включительно.";
      para(summary,m,phone?115:113,W,phone?11.3:11.5);
      const top=phone?159:154, tx=phone?m:m+390, tableW=R-tx;
      const targetIndex=Y.findIndex(a=>a.v>=D.target);
      const tableH=bottom-top-(phone?74:n<12?75:33), rh=Math.min(phone?44:36,tableH/n);
      function graph(x,y,width,height){
        const scale=A.value;
        const maxN=Y.length;
        const dx=width/maxN,bar=Math.min(43,dx*0.68);
        [0,0.25,0.5,0.75,1].forEach(t=>line(x,y+height*(1-t),x+width,y+height*(1-t)));
        Y.forEach((v,i)=>{
          const a=x+dx*(i+0.5), high=height*v.v/scale, own=height*v.contrib/scale;
          rect(a-bar/2,y+height-high,bar,high,C.sky);
          rect(a-bar/2,y+height-own,bar,own,C.blue);
          if(i===targetIndex)dot(a,y+height-high-5,4.3,C.orange);
          if(i===0||i===n-1||(i%4===0&&i<n-2)){
            const label=short?dateFor(v.months):v.y;
            text(label,a,y+height+9,8.5,false,C.muted,"center");
          }
        });
      }
      if(!phone){
        rr(m,top,357,bottom-top-19,17,C.paper);
        text(money(A.value),m+19,top+18,25,true,C.blue,"left",314);
        text("Прогноз на "+cut,m+19,top+53,11,false,C.muted);
        graph(m+21,top+85,315,bottom-top-175);
        dot(m+23,bottom-45,4,C.blue);text("Взносы",m+32,bottom-50,10,false,C.navy);
        dot(m+92,bottom-45,4,C.sky);text("Прочие источники",m+101,bottom-50,10,false,C.navy);
        if(targetIndex>=0){dot(m+221,bottom-45,4,C.orange);text(short?"Цель":"Год цели",m+231,bottom-50,10,false,C.navy);}
      }
      const v1=R-(phone?108:119);
      text("Период",tx,top,10,true,C.muted);
      end("Ваши взносы",v1,top,10,true,C.muted);
      end("На счёте",R,top,10,true,C.muted);
      Y.forEach((row,i)=>{
        const a=top+20+i*rh,t=a+rh/2-5.3,isGoal=i===targetIndex,isLast=i===n-1;
        if(isGoal||isLast)rr(tx-6,a,tableW+12,rh,5,isGoal?C.peach:C.light);
        else line(tx,a,R,a);
        const dt=(row.date||String(row.y)).split(" ");
        const period=short||dt.length===2&&dt[0]!=="декабрь"?dateFor(row.months):String(row.y);
        text(period,tx,t,10.6,isGoal||isLast,C.navy,"left",58);
        if(phone&&isGoal){
          text("Цель",tx+64,t,9.5,true,C.navy,"left",v1-tx-156);
        }else if(phone){
          const width=v1-tx-155;
          rect(tx+62,t+2,width,6,C.line);
          rect(tx+62,t+2,width*row.v/A.value,6,isGoal?C.orange:C.blue);
        } else if(isGoal||isLast)text(isGoal?"Цель":"Итог",tx+68,t,10,true,C.navy);
        end(money(row.contrib),v1,t,10.5,false,C.muted,phone?86:100);
        end(money(row.v),R,t,11,true,isLast?C.blue:C.navy,phone?103:115);
      });
      const hint="Господдержка по вашему доходу";
      if(phone||n<12){
        const y=top+20+n*rh+9;
        marked(hint,1,tx,y,11,true,tableW);
        text(D.cofinRatio,tx,y+17,11.7,true,C.blue);
        if(bottom-y>106)para("Показаны все взносы с начала накоплений. В итог входят господдержка, возврат налога и расчётный доход, если они учтены в вашем плане.",tx,y+49,tableW,10.6);
      }else marked("Государство добавляет "+D.cofinRatio,1,R-230,115,10,true,230,C.blue);
    }
    function scenarios(){
      const bottom=page("Если изменить условия",[2]);
      const bw=phone?W:(W-18)/2;
      para("Сравните суммы на "+cut+". В каждом примере меняется только один параметр.",m,phone?115:115,W,phone?11.2:12);
      const top=phone?151:153;
      const right=phone?m:m+bw+18, top2=phone?367:top;
      const pad=phone?12:18;
      const rh=phone?31:43;
      rr(m,top,bw,phone?202:266,17,C.paper);
      rr(right,top2,bw,phone?184:266,17,C.paper);
      text("Взнос в месяц",m+pad,top+16,phone?16:18,true,C.navy);
      marked("Доходность за год",2,right+pad,top2+16,phone?16:18,true,bw-2*pad,C.navy);
      const cols=[m+pad,m+bw*(phone?0.596:0.61),m+bw-pad];
      text("Взнос",cols[0],top+50,10,false,C.muted);
      end("На счёте",cols[1],top+50,10,false,C.muted);
      end("Дата цели",cols[2],top+50,10,false,C.muted);
      D.scen.forEach((s,i)=>{
        const y=top+66+i*rh,t=y+(rh-11)/2;
        if(s.me)rr(m+5,y,bw-10,rh,9,C.blue);
        const c=s.me?C.white:C.navy;
        text(money(s.m),cols[0],t,11.4,true,c,"left",bw*0.25);
        end(money(s.v),cols[1],t,11.4,true,c,bw*0.3);
        end(s.g?dateFor(s.g):"Больше 40 лет",cols[2],t,11,false,c,bw*0.34);
      });
      const rates=D.yields.concat([{r:0,v:D.noInc}]);
      const barW=bw-(phone?184:201);
      rates.forEach((q,i)=>{
        const t=top2+(phone?52:65)+i*rh,x=right+pad;
        text(Math.round(q.r*100)+" %",x,t,12,true,i===0?C.blue:C.navy);
        rr(x+42,t+1,barW,10,5,C.line);
        rr(x+42,t+1,barW*q.v/rates[0].v,10,5,i===0?C.blue:i===3?C.muted:C.sky);
        end(money(q.v),right+bw-pad,t,11.6,true,i===0?C.blue:C.navy,phone?106:119);
      });
      const why="Если вносить по "+money(D.monthly+1000)+", к концу расчёта на счёте будет на "+money(D.plus.add)+" больше.";
      const call=phone?566:439;
      text("Ещё 1 000 ₽ в месяц",m,call,phone?14:15,true,C.blue);
      para(why,phone?m:m+180,call+(phone?22:2),phone?W:W-180,phone?11:11.5,C.ink);
    }
    function payouts(){
      const bottom=page("Как получать деньги",[4,5]);
      const sub=D.now15?"Вы достигли возраста для обращения за выплатами. Пример ниже предполагает ещё 15 лет накоплений.":
        "Обратиться за выплатами можно ориентировочно с "+payDate.replace(/^([^ ]+)/,m=>({"январь":"января","февраль":"февраля","март":"марта","апрель":"апреля","май":"мая","июнь":"июня","июль":"июля","август":"августа","сентябрь":"сентября","октябрь":"октября","ноябрь":"ноября","декабрь":"декабря"})[m]||m)+". Уточните точную дату в фонде.";
      para(sub,m,phone?115:115,W,phone?11.4:12);
      const b=phone?W:(W-18)/2,top=phone?162:157,x2=phone?m:m+b+18,y2=phone?346:top;
      rr(m,top,b,phone?169:268,18,C.blue);
      const left=m+(phone?16:22),bb=b-2*(left-m);
      text("Если разделить сумму на 10 лет",left,top+(phone?16:24),phone?13:15,true,C.white);
      text(money(A.value/120),left,top+(phone?45:61),phone?31:38,true,C.white,"left",bb);
      text("в месяц",left,top+(phone?81:108),phone?12:15,false,C.white);
      line(left,top+(phone?108:148),left+bb,top+(phone?108:148),C.sky);
      para("Пример для суммы "+money(A.value)+" за 120 месяцев. Без учёта дохода за время выплат. Фактический размер определит фонд.",left,top+(phone?119:170),bb,phone?10.3:12.3,C.white);
      marked("Варианты выплат",4,x2,y2+3,phone?15:19,true,b-4);
      para("Можно выбрать выплаты на определённый срок или пожизненно. Порядок и условия указаны в договоре.",x2,y2+(phone?28:37),b,phone?11.4:12.8);
      const yy=y2+(phone?79:123);
      rr(x2,yy,b,phone?99:145,16,C.paper);
      const ss=phone?55:76,lx=x2+(phone?14:19);
      asset("shield",x2+b-ss-9,yy+12,ss);
      marked("До 2,8 млн ₽",5,lx,yy+(phone?14:25),phone?20:25,true,b-ss-35,C.blue);
      para("Базовая гарантия АСВ по всем договорам в одном фонде на этапе накопления.",lx,yy+(phone?42:66),b-ss-34,phone?10.4:12,C.navy);
    }
    function start(){
      const bottom=page("С чего начать",[6]);
      const top=phone?127:139,bw=phone?W:385;
      const steps=[
        ["Проверьте условия договора","Войдите через Госуслуги и проверьте данные в анкете перед подписанием."],
        ["Сделайте первый взнос",!D.monthly?money(D.first)+" на старте. В этом плане нет ежемесячных взносов.":money(D.monthly+D.first)+(D.first?" с учётом стартовой суммы":" в первый месяц")+". Дальше по "+money(D.monthly)+" в месяц."],
        ["Проверьте зачисление",D.startMonth===11 && D.daysLeft<=7
          ? "Проверьте дату в личном кабинете. Если деньги поступят в январе, расчёт изменится."
          : !D.monthly ? "Убедитесь в личном кабинете, что деньги поступили на счёт ПДС." : "Убедитесь в личном кабинете, что деньги поступили. При желании подключите автоплатёж."]
      ];
      steps.forEach(([label,txt],i)=>{
        const y=top+i*(phone?76:86),cx=m+(phone?13:15);
        dot(cx,y+12,phone?12:14,C.light);
        text(i+1,cx,y+6.6,12,true,C.blue,"center");
        const x=m+(phone?35:42);
        if(i===2)marked(label,6,x,y+1,phone?13.5:15,true,bw-46);
        else text(label,x,y+1,phone?13.5:15,true);
        para(txt,x,y+(phone?23:27),bw-44,phone?11.1:12.3);
      });
      const x=phone?m:m+412, y=phone?365:top-13,b=R-x,f=D.fy;
      rr(x,y,b,phone?145:185,17,C.paper);
      asset("clock",x+b-66,y+10,52);
      const p=phone?14:18;
      text("Ваши взносы за "+yr+" год",x+p,y+p,phone?12:13,true,C.navy);
      text(money(f.own0),x+p,y+p+24,phone?24:28,true,C.blue,"left",b-88);
      const gov=f.gov0?"За эти взносы государство может добавить "+money(f.gov0)+" в "+(yr+1)+" году.":
        f.own0<2000?"До минимального годового взноса для господдержки не хватает "+money(2000-f.own0)+".":"Господдержка за этот год выходит за пределы срока расчёта.";
      const tax=f.ded0?" Ещё "+money(f.ded0)+" можно внести из суммы вычета после его получения.":"";
      para(gov+tax,x+p,y+(phone?72:87),b-2*p,phone?10.7:12,C.navy);
      const by=phone?526:416;
      button(m,by,bw,phone?45:49,"Оформить через Госуслуги",D.contractUrl);
      if(!phone) {
        qr(x+16,347,106);
        text("Изменить расчёт",x+144,354,16,true,C.navy);
        para("Откройте калькулятор по ссылке или наведите камеру на QR-код.",x+144,381,b-144,11.5);
        link("Открыть калькулятор",calc,x+144,432,11.8);
      }else link("Изменить расчёт",calc,m,596,12.4);
      const t=phone?596:383;
      const len=end("8 800 700-85-85",phone?R:m+bw,t,phone?12.4:13,true,C.blue);
      doc.link((phone?R:m+bw)-len,t-3,len,19,{url:"tel:88007008585"});
      if(!phone)text("Вопросы по договору",m,t,12,false,C.muted);
    }
    cover(); sources(); roadmap(); scenarios(); payouts(); start();
    return doc.output("blob");
  };
})();
