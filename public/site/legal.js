(function(){"use strict";
var q=new URLSearchParams(location.search),L=q.get("lang");
try{L=L||localStorage.getItem("omni_lang")}catch(e){}
L=L==="en"?"en":"ar";
var doc=document.documentElement,kind=doc.getAttribute("data-doc");
function wa(){return fetch("config.json",{cache:"no-store"}).then(function(r){return r.json()}).then(function(c){return c.configUrl?fetch(c.configUrl,{cache:"no-store"}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(x){return Object.assign({},c,x)}).catch(function(){return c}):c}).then(function(c){return c.whatsappNumber||""}).catch(function(){return""})}
function render(n){
  var D=window.LEGAL[kind][L];doc.lang=L;doc.dir=L==="ar"?"rtl":"ltr";document.title=D.title+" · Omnirent";
  var h='<h1>'+D.title+'</h1><p class="upd">'+D.updated+'</p><p class="lead">'+D.intro+'</p><nav class="toc" aria-label="'+(L==="ar"?"المحتويات":"Contents")+'"><ol>';
  D.sections.forEach(function(s,i){h+='<li><a href="#s'+(i+1)+'">'+s[0]+'</a></li>'});h+='</ol></nav>';
  D.sections.forEach(function(s,i){h+='<section id="s'+(i+1)+'"><h2>'+(i+1)+'. '+s[0]+'</h2>'+s[1].replace(/\{wa\}/g,n?'<span dir="ltr">'+n+'</span>':(L==="ar"?"رقم واتساب في صفحتنا الرئيسية":"the WhatsApp number on our home page"))+'</section>'});
  document.getElementById("doc").innerHTML=h;
  document.getElementById("other").textContent=L==="ar"?"English":"عربي";
  document.getElementById("home").textContent=L==="ar"?"الصفحة الرئيسية":"Home";
  document.getElementById("swap").href=(kind==="terms"?"privacy":"terms")+".html?lang="+L;
  document.getElementById("swap").textContent=kind==="terms"?(L==="ar"?"سياسة الخصوصية":"Privacy policy"):(L==="ar"?"الشروط":"Terms");
}
document.getElementById("other").onclick=function(){L=L==="ar"?"en":"ar";try{localStorage.setItem("omni_lang",L)}catch(e){}history.replaceState(null,"","?lang="+L);wa().then(render)};
render("");wa().then(render);
})();
