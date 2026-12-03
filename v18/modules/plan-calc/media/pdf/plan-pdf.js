/* Personal PDS plan. Both the landing and the standalone widget supply planData().
   Legal copy comes from the numbered, visible sections of the same page. */
(() => {
  "use strict";
  const ink = "#1C1F35", blue = "#0051FF", navy = "#283069", paper = "#F4F5FF", white = "#FFFFFF";
  const issuer = "АО «НПФ ГАЗФОНД пенсионные накопления»";
  window.buildPlanPdf = async function buildPlanPdf(D, mode) {
    if (!D.img.logo) throw new Error("Не загружен фирменный логотип");
    const notes = Array.from(document.querySelectorAll("[data-plan-note]"), node => ({
      title: node.querySelector("h3").textContent, body: node.querySelector("p").textContent,
      source: node.querySelector("a").textContent, url: node.querySelector("a").href
    }));
    if (notes.length !== 6) throw new Error("Не загружены условия расчёта");
    const mobile = mode === "phone", w = mobile ? 360 : 841.89, h = mobile ? 780 : 595.28;
    const m = mobile ? 22 : 40, width = w - 2*m, limit = h - 48;
    const doc = new window.jspdf.jsPDF({unit:"pt",format:[w,h],orientation:mobile?"portrait":"landscape",compress:true});
    for (const [weight,style] of [[500,"normal"],[700,"bold"]]) {
      const file = "Inter-"+weight+".ttf";
      doc.addFileToVFS(file,window["__PDF_FONT_"+weight]); doc.addFont(file,"Inter",style);
    }
    doc.setProperties({title:"Личный план долгосрочных сбережений",subject:D.dateTxt,author:issuer,creator:"Калькулятор ПДС · v18"});
    doc.setLanguage("ru-RU");
    let y = 0, pageCount = 1, sectionName = "";
    function fill(color){doc.setFillColor(color);}
    function panel(x,top,bw,bh,color,r=16){fill(color);doc.roundedRect(x,top,bw,bh,r,r,"F");}
    function style(size,bold){doc.setFont("Inter",bold?"bold":"normal");doc.setFontSize(size);}
    function wrap(value,size,bold,bw){style(size,bold);return doc.splitTextToSize(String(value).replace(/\u00a0/g," "),bw);}
    function text(value,x,top,bw,size=12,bold=false,color=ink){
      const lines=wrap(value,size,bold,bw), leading=size*1.35;
      doc.setTextColor(color); lines.forEach((s,i)=>doc.text(s,x,top+size+i*leading));
      return top+lines.length*leading;
    }
    function background(c){fill(c);doc.rect(0,0,w,h,"F");}
    function page(title,continued=false){
      doc.addPage([w,h],mobile?"portrait":"landscape");pageCount++;background(paper);sectionName=title;
      text("Цель миллион   /   Личный план",m,m,width*.72,10,true,blue);
      y=text(title+(continued?" · продолжение":""),m,m+24,width,mobile?24:31,true,ink)+18;
    }
    function room(height){if(y+height>limit)page(sectionName,true);}
    function paragraph(value){const sz=mobile?12:13;room(wrap(value,sz,false,width).length*sz*1.35+10);y=text(value,m,y,width,sz)+12;}
    function cardRow(items){
      const cols=mobile?1:items.length, gap=12,bw=(width-(cols-1)*gap)/cols;
      for(let i=0;i<items.length;i+=cols){
        const group=items.slice(i,i+cols), met=group.map(([label,value,detail])=>{
          const inner=bw-32, labelH=wrap(label,11,false,inner).length*14.85;
          let size=mobile?23:25;style(size,true);
          while(doc.getTextWidth(value)>inner && size>15){style(--size,true);}
          const valH=wrap(value,size,true,inner).length*size*1.35;
          const noteH=detail?wrap(detail,11,false,inner).length*14.85+5:0;
          return {size,h:16+labelH+6+valH+noteH+15};
        });
        const bh=Math.max(...met.map(x=>x.h));room(bh);
        group.forEach(([label,value,detail],col)=>{
          const x=m+col*(bw+gap);panel(x,y,bw,bh,white);
          let b=text(label,x+16,y+14,bw-32,11);b=text(value,x+16,b+6,bw-32,met[col].size,true,navy);
          if(detail)text(detail,x+16,b+5,bw-32,11);
        }); y+=bh+gap;
      }
    }
    function sub(title){room(60);y=text(title,m,y,width,17,true)+8;}
    function link(label,url,x,top,bw){
      const end=text(label,x,top,bw,11,true,blue);
      doc.link(x,top,bw,end-top+2,{url});return end;
    }
    function detail(title,body,source,url) {
      const bw=width-36, size=mobile?12:12.5;
      const bh=16+wrap(title,15,true,bw).length*20.25+7+wrap(body,size,false,bw).length*size*1.35+(url?25:0)+16;
      room(bh);panel(m,y,width,bh,white);
      let b=text(title,m+18,y+15,bw,15,true,navy);
      b=text(body,m+18,b+7,bw,size);if(url)link(source,url,m+18,b+8,bw);
      y+=bh+10;
    }
    // Cover follows the landing's blue hero, large goal and white result cards.
    background(paper);const heroHeight=mobile?264:290;
    fill(blue);doc.rect(0,0,w,heroHeight,"F");
    const logoH=mobile?49:55;
    doc.addImage(D.img.logo,"PNG",m,m,logoH*117/76,logoH);
    text(D.dateTxt,w-m-(mobile?106:144),m+8,mobile?106:144,11,false,white);
    const coverW=mobile?width:width-215;
    let b=text("Личный план долгосрочных сбережений",m,m+logoH+24,coverW,mobile?14:18,false,white);
    b=text("Цель "+D.rub(D.target),m,b+7,coverW,mobile?32:44,true,white);
    const reach=D.g?"По расчёту цель достижима "+D.gIn+", в "+D.gYear+" году.":"При этих параметрах цель не достигается за 40 лет.";
    text(reach,m,b+12,coverW,mobile?14:16,false,white);
    if(!mobile && D.img.cover){
      const r=D.img.coverRatio||1,iw=Math.min(175,175*r);
      doc.addImage(D.img.cover,"PNG",w-m-185,95,iw,iw/r);
    }
    y=heroHeight+18;sectionName="Ваши параметры";
    cardRow([["Личный взнос",D.rub(D.monthly),"ежемесячно"],["Стартовый взнос",D.rub(D.first),"однократно"],["К концу расчёта",D.rub(D.V),"ориентир на "+D.payYear+" год"]]);
    paragraph(D.chips.slice(D.first?2:1).join(" · ")+". Расчёт предварительный. Доходность 10 % годовых условна [2].");
    page("Из чего складывается сумма");
    const snap=D.hg||D.hp, asOf=D.g?"к моменту достижения цели":"к концу расчётного периода";
    paragraph("Оценка "+asOf+" — "+D.rub(snap.value)+".");
    cardRow([["Личные взносы",D.rub(snap.contrib)],["Господдержка [1]",D.rub(snap.cofin)]]);
    cardRow([["Возврат НДФЛ [3]",D.rub(snap.ded)],["Расчётный доход [2]",D.rub(snap.inc)]]);
    const bar=[[snap.contrib,navy],[snap.cofin,blue],[snap.ded,"#67A9FF"],[snap.inc,"#94E6FF"]];
    room(24);let x=m;
    for(const [amount,c] of bar){const part=snap.value?width*amount/snap.value:0;if(part>0){fill(c);doc.rect(x,y,part,9,"F");x+=part;}}
    y+=27;
    paragraph(D.reinvest?"В расчёте вы получаете вычет и самостоятельно вносите возвращённый НДФЛ на счёт.":"Возврат НДФЛ в расчёт накоплений не включён.");
    page("Сбережения по годам");
    paragraph("В таблице показана расчётная сумма к концу каждого года. Последняя строка соответствует концу выбранного периода.");
    const cols=mobile?1:2, split=Math.ceil(D.years.length/cols), colW=(width-12*(cols-1))/cols;
    for(let i=0;i<split;i++){
      room(35);for(let col=0;col<cols;col++){
        const row=D.years[i+col*split];if(!row)continue;
        const x=m+col*(colW+12);panel(x,y,colW,30,white,8);text(row.y,x+12,y+7,43,11,true,navy);
        const pct=Math.min(1,row.v/Math.max(1,D.V)), total=colW-(mobile?180:190);
        if(total>0&&pct>0){fill("#67A9FF");doc.rect(x+60,y+13,total*pct,4,"F");}
        style(12,true);const val=D.rub(row.v);text(val,x+colW-13-doc.getTextWidth(val),y+6,colW-60,12,true);
      }y+=35;
    }
    page("Если изменить взнос");
    paragraph("Сумма сбережений к "+D.payYear+" году при разных ежемесячных взносах. Возраст, доход и остальные параметры те же.");
    if (mobile) {
      for (const variant of D.scen) {
        const label=(variant.me?"Ваш взнос · ":"Взнос · ")+D.rub(variant.m)+" в месяц";
        room(77);panel(m,y,width,68,white);
        text(label,m+14,y+8,width-28,10);
        text(D.rub(variant.v),m+14,y+22,width-28,17,true,navy);
        text(variant.gTxt,m+14,y+47,width-28,10);
        y+=76;
      }
    } else for(let i=0;i<D.scen.length;i+=2)cardRow(D.scen.slice(i,i+2).map(s=>[(s.me?"Ваш вариант · ":"")+D.rub(s.m)+" в месяц",D.rub(s.v),s.gTxt]));
    if (mobile) room(136);
    sub("Как влияет доходность [2]");
    if (mobile) {
      room(96);panel(m,y,width,90,white);
      D.yields.forEach((s,i)=>{
        text(Math.round(s.r*100)+" % годовых",m+14,y+8+26*i,112,12);
        text(D.rub(s.v),m+137,y+8+26*i,width-148,12,true,navy);
      });y+=100;
    } else cardRow(D.yields.map(s=>[Math.round(s.r*100)+" % годовых",D.rub(s.v)]));
    page("Первый год и будущие выплаты");
    sub("Личные взносы за "+D.startYear+" год");
    cardRow([["Взносы по плану",D.rub(D.fy.own0)],["Господдержка [1]",D.rub(D.fy.gov0),"ориентир на следующий год"],["Возврат в плане [3]",D.rub(D.reinvest?D.fy.ded0:0)]]);
    sub("Когда можно обратиться за выплатой [4]");
    paragraph(D.now15?"Вы уже достигли возраста для обращения за выплатами. Для сопоставления сценариев план показывает ещё 15 лет накопления.":"По введённым параметрам основание для обращения за выплатой ожидается в "+D.payYear+" году.");
    cardRow([["При выплатах в течение 10 лет",D.rub(D.pay10)+" в месяц","Пример равномерного распределения суммы без будущего дохода."]]);
    page("Вопросы о вашем плане");
    detail("Можно ли пропустить взнос?","Да. Вы сами выбираете размер и периодичность личных взносов. Для господдержки учитывается их сумма за календарный год [1].");
    detail("Что произойдёт при изменении дохода?","Уровень софинансирования определяется за каждый год. Измените категорию дохода в калькуляторе, чтобы сравнить сценарии.");
    detail("Что будет с накоплениями?","На этапе накопления действует система гарантирования [5]. Условия выплат правопреемникам зависят в том числе от того, была ли назначена пожизненная выплата.");
    page("Ваш следующий шаг");
    detail("Проверьте условия договора","До заключения договора долгосрочных сбережений изучите правила фонда, условия выплат и порядок вступления договора в силу [4, 6].","Посмотреть условия программы","https://promo.gazfond-pn.ru/?v=landing-pds");
    room(40);panel(m,y,width,40,blue,12);text("Перейти к оформлению договора",m+18,y+9,width-36,14,true,white);doc.link(m,y,width,40,{url:D.contractUrl});y+=56;
    const qr=window.__PDF_QR;
    if(qr){room(104);panel(m,y,width,98,white); const side=72,unit=side/qr.rows.length;
      fill(ink);qr.rows.forEach((row,ry)=>Array.from(row).forEach((c,rx)=>{if(c==="1")doc.rect(m+13+rx*unit,y+13+ry*unit,unit+.05,unit+.05,"F");}));
      text("Покажите план близким",m+101,y+14,width-115,14,true,navy);
      link("Открыть калькулятор",qr.url,m+101,y+49,width-115);y+=112;
    }
    paragraph("Вопросы об условиях программы можно задать фонду по телефону 8 800 700-85-85. Звонок по России бесплатный.");
    page("Условия расчёта и сноски");
    paragraph(document.querySelector("[data-plan-intro]").textContent);
    for(const n of notes)detail(n.title,n.body,n.source,n.url);
    for(let n=1;n<=pageCount;n++){
      doc.setPage(n);doc.setDrawColor("#BEBEBE");doc.line(m,h-34,w-m,h-34);
      text(issuer+" · лицензия Банка России № 430",m,h-30,width-45,mobile?8:9);
      style(9,true);doc.setTextColor(navy);doc.text(n+" / "+pageCount,w-m,h-18,{align:"right"});
    }
    return doc.output("blob");
  };
})();
