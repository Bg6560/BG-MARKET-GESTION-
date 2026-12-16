/* Partie « Site web » de l'appli Gestion (patron uniquement) : remplace l'admin Decap de bgmarket.ci.
   Lecture : fonction Netlify « contenu » (tout en une requête). Les changements s'accumulent dans une liste d'attente
   (gardée sur ce téléphone) puis partent en UNE publication = une seule mise en ligne Netlify.
   Prix, stock, visibilité, promos, avis, vidéos et page d'accueil : tout passe par cette liste. */
var SW_SITE='https://bgmarket.ci',SW_API=SW_SITE+'/.netlify/functions/';
var SW={d:null,ap:{},loc:{},att:{},vue:'accueil',arg:null,cat:'smartphones',q:'',f:'tous',per:7,fc:'attente',tr:null,st:null,brouillon:null};
try{SW.att=JSON.parse(localStorage.getItem('bgm_site_att')||'{}');}catch(e){SW.att={};}
var SW_EMPL=[['vedettes','Accueil · vedettes en vidéo'],['comment_commander','Comment commander'],['fiche_produit','Fiche du téléphone'],['presentation','Présentation BG-MARKET'],['promotions','Promotions']];
var SW_ETATS=[['neuf_scelle','Neuf scellé'],['neuf','Neuf'],['quasi_neuf','Quasi neuf'],['','Non précisé']];
var SW_DISPOS=[['','Automatique (selon le stock)'],['en_stock','En stock'],['sur_commande','Sur commande'],['epuise','Épuisé']];

/* ---------- outils ---------- */
function swAuj(){return new Date().toISOString().slice(0,10);}
function swF(n){return (Number(n)||0).toLocaleString('fr-FR').replace(/ | /g,' ')+' F';}
function swSlug(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
function swNom(p){if(!p)return '';var m=p.marque||'',mo=p.modele||'';return p.categorie==='accessoires'||mo.indexOf(m)===0||(m==='Redmi'&&mo.indexOf('Redmi')===0)?mo:m==='Google Pixel'?'Google '+mo:m+' '+mo;}
function swId(f){return String(f||'').replace(/\.json$/,'');}
function swProd(id){return SW.d&&SW.d.produits.find(function(p){return swId(p._f)===id;});}
function swImg(nom){if(!nom)return '';var k=String(nom).split('/').pop().toLowerCase();return SW.loc[k]||(SW.ap[k]?SW_SITE+SW.ap[k]:'');}
function swPhoto(p){var c=(p.couleurs||[]).find(function(c){return (c.photos||[]).some(swImg);});return c?swImg(c.photos.find(swImg)):'';}
function swPromoActive(p){var a=swAuj();return p.actif&&(!p.debut||p.debut<=a)&&p.fin>=a;}
function swPromoDe(id){return (SW.d.promotions||[]).find(function(x){return x.produit===id&&swPromoActive(x);});}
function swVisible(p){return (p.statut||(p.visible===false?'brouillon':'publie'))==='publie';}
function swNbAtt(){return Object.keys(SW.att).length;}
function swTexte(o){var c=JSON.parse(JSON.stringify(o));Object.keys(c).forEach(function(k){if(k.charAt(0)==='_')delete c[k];});return JSON.stringify(c,null,2)+'\n';}
function swThumb(src,cls){return '<span class="sw-th '+(cls||'')+'">'+(src?'<img src="'+facQ(src)+'" alt="" loading="lazy">':UI_ICO.phone)+'</span>';}
function swSw(id,on,call){return '<button type="button" class="ui-switch'+(on?' on':'')+'" id="'+id+'" aria-pressed="'+!!on+'" onclick="this.classList.toggle(\'on\');this.setAttribute(\'aria-pressed\',this.classList.contains(\'on\'));'+(call||'')+'"></button>';}
function swOn(id){var b=document.getElementById(id);return !!(b&&b.classList.contains('on'));}
function swV(id){var e=document.getElementById(id);return e?String(e.value).trim():'';}
function swOpts(list,cur){return list.map(function(o){return '<option value="'+facQ(o[0])+'"'+(o[0]===cur?' selected':'')+'>'+esc(o[1])+'</option>';}).join('');}
function swField(lab,html,cls){return '<label class="ui-field '+(cls||'')+'"><span>'+lab+'</span>'+html+'</label>';}
function swIn(id,val,type,extra){return '<input id="'+id+'" type="'+(type||'text')+'" value="'+facQ(val==null?'':val)+'" '+(extra||'')+'>';}
function swCard(i,titre,corps,badge){return '<section class="ui-card ui-in" style="--i:'+i+'">'+(titre?'<div class="sw-ct"><h2>'+titre+'</h2>'+(badge||'')+'</div>':'')+corps+'</section>';}
function swTag(t,c){return '<span class="h-pill sw-tag '+(c||'')+'">'+esc(t)+'</span>';}
function swErr(code,st){
  if(code==='acces')return 'Accès refusé : seul le compte patron peut gérer le site.';
  if(code==='cle_absente')return 'La clé GitHub n\'est pas encore installée dans Netlify (étape à faire une seule fois).';
  if(st===404)return 'Le site n\'a pas encore la mise à jour qui le relie à l\'appli.';
  if(code==='verification')return 'Vérification du compte impossible pour le moment. Réessaie dans une minute.';
  return code?('Erreur du site : '+code):'Pas de connexion au site. Vérifie ton internet.';
}
async function swReq(fn,opt){
  var tk=await auth.currentUser.getIdToken();
  var r;try{r=await fetch(SW_API+fn,Object.assign({},opt||{},{headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'}}));}catch(e){throw new Error(swErr());}
  var d=await r.json().catch(function(){return {};});
  if(!r.ok)throw new Error(swErr(d.erreur,r.status)+(d.detail?' ('+d.detail+')':''));
  return d;
}

/* ---------- liste d'attente ---------- */
function swSave(){localStorage.setItem('bgm_site_att',JSON.stringify(SW.att));swBadge();}
function swMettre(chemin,obj,quoi){SW.att[chemin]={texte:swTexte(obj),quoi:quoi};swSave();}
function swBadge(){var n=swNbAtt();document.querySelectorAll('.sw-att-n').forEach(function(b){b.hidden=!n;b.textContent=n;});}
/* Remet les changements en attente par-dessus le contenu lu sur le site */
function swAppliquer(){
  var dossiers={produits:'src/data/produits/',promotions:'src/data/promotions/',avis:'src/data/avis/',videos:'src/data/videos/'};
  Object.keys(SW.att).forEach(function(ch){
    var a=SW.att[ch];if(a.sha)return;
    if(ch==='src/data/accueil.json'){if(a.texte)SW.d.accueil=JSON.parse(a.texte);return;}
    Object.keys(dossiers).forEach(function(k){
      if(ch.indexOf(dossiers[k])!==0)return;
      var f=ch.slice(dossiers[k].length),l=SW.d[k],i=l.findIndex(function(x){return x._f===f;});
      if(a.supprimer){if(i>=0)l.splice(i,1);return;}
      var o=JSON.parse(a.texte);o._f=f;if(i>=0)l[i]=o;else l.push(o);
    });
  });
}
async function swCharger(force){
  if(SW.d&&!force)return;
  var r=await Promise.all([swReq('contenu'),fetch(SW_SITE+'/apercus.json').then(function(r){return r.ok?r.json():{};}).catch(function(){return {};})]);
  SW.d=r[0];SW.ap=r[1]||{};swAppliquer();
}
/* Photo choisie → webp 1600 px max → déposée sur le dépôt (pas encore publiée) → renvoie le nom de fichier */
function swFichierImage(file,base){
  return new Promise(function(ok,ko){
    var fr=new FileReader();fr.onerror=function(){ko(new Error('Photo illisible'));};
    fr.onload=function(){var im=new Image();im.onerror=function(){ko(new Error('Format de photo non reconnu'));};im.onload=function(){
      var k=Math.min(1,1600/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);ok(c.toDataURL('image/webp',.88));};im.src=fr.result;};
    fr.readAsDataURL(file);
  }).then(function(url){return swDeposer(url,(swSlug(base)||'photo')+'-'+Date.now().toString(36)+'.webp','src/assets/'+(base.indexOf('affiche')===0||base.indexOf('banniere')===0||base.indexOf('miniature')===0?'medias':'produits')+'/');});
}
async function swDeposer(dataUrl,nom,dossier){
  showToast('Envoi de la photo…','i');
  var d=await swReq('contenu',{method:'POST',body:JSON.stringify({action:'fichier',chemin:dossier+nom,base64:dataUrl.split(',')[1]})});
  SW.att[d.chemin]={sha:d.sha,quoi:'Fichier '+nom};SW.loc[nom]=dataUrl.indexOf('data:image')===0?dataUrl:'';swSave();
  return nom;
}
function swFichierVideo(file,base){
  if(file.size>4*1024*1024)return Promise.reject(new Error('Vidéo trop lourde ('+Math.round(file.size/1048576)+' Mo). Maximum 4 Mo ici : pour une vidéo plus longue, mets-la sur YouTube et colle le lien.'));
  return new Promise(function(ok){var fr=new FileReader();fr.onload=function(){ok(fr.result);};fr.readAsDataURL(file);})
    .then(function(u){return swDeposer(u,(swSlug(base)||'video')+'-'+Date.now().toString(36)+'.mp4','public/videos/');});
}
function swChoisir(accept,fn){var i=document.createElement('input');i.type='file';i.accept=accept;i.onchange=function(){if(i.files[0])fn(i.files[0]);};i.click();}

/* ---------- navigation ---------- */
function renderSiteWeb(){swGo(SW.vue==='fiche'||SW.vue==='promo'||SW.vue==='video'||SW.vue==='avisf'?'accueil':SW.vue);}
function swGo(vue,arg){
  SW.vue=vue;SW.arg=arg;window.scrollTo(0,0);
  var mc=document.getElementById('main-content');if(!mc)return;
  if(!isBoss){mc.innerHTML='<div class="ui-page">'+lotEmpty(UI_ICO.phone,'Réservé au patron','Seul le compte patron peut modifier le site.')+'</div>';return;}
  if(!SW.d&&vue!=='stats'&&vue!=='commandes'){
    mc.innerHTML='<div class="ui-page">'+swHead('Site web','bgmarket.ci')+'<div class="ui-skel"></div><div class="ui-skel"></div><div class="ui-skel"></div></div>';
    swCharger().then(function(){if(SW.vue===vue)swGo(vue,arg);}).catch(function(e){var p=document.querySelector('#main-content .ui-page');if(p)p.innerHTML=swHead('Site web','bgmarket.ci')+lotErr(e,'swGo(\''+vue+'\')');});
    return;
  }
  ({accueil:swAccueil,commandes:swCommandes,stats:swStats,produits:swProduits,fiche:swFiche,ajouter:swAjouter,promos:swPromos,promo:swPromo,page:swPage,videos:swVideos,video:swVideo,avis:swAvis,avisf:swAvisF,publier:swPublier})[vue](mc,arg);
  swBadge();
}
function swHead(titre,sous,retour){
  return '<div class="ui-head">'+(retour?lotBack(retour):'')+'<div class="ui-head-txt"><h1>'+titre+'</h1><p class="ui-sub">'+sous+'</p></div>'+
    '<button type="button" class="sw-pub ui-press" onclick="swGo(\'publier\')" aria-label="Changements en attente">'+SW_ICO.up+'<span class="sw-att-n" hidden></span></button></div>';
}
var SW_ICO={
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>',
  globe:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
  cart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.5 11h11L21 7H6.2"/></svg>',
  tag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13l-7 7-9-9V4h7z"/><circle cx="8" cy="8" r="1.5"/></svg>',
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/></svg>',
  star:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  up2:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>'
};
if(typeof DSK_ICO==='object'&&!DSK_ICO.globe)DSK_ICO.globe=SW_ICO.globe;

/* ---------- tableau de bord du site ---------- */
function swAccueil(mc){
  var d=SW.d,n=swNbAtt(),i=0,promos=d.promotions.filter(swPromoActive).length,caches=d.produits.filter(function(p){return !swVisible(p);}).length;
  var tuiles=[['commandes','Commandes du site','Vendre, annuler, commander',SW_ICO.cart,'c-orange'],['stats','Statistiques','Visiteurs et clics',SW_ICO.chart,'c-turq'],
    ['produits','Produits',d.produits.length+' fiches',UI_ICO.phone,'c-blue'],['promos','Promotions',promos+' en cours',SW_ICO.tag,'c-orange'],
    ['page','Page d\'accueil','Vedettes, bannières',SW_ICO.home,'c-violet'],['videos','Vidéos',d.videos.length+' vidéos',SW_ICO.play,'c-turq'],
    ['avis','Avis clients',d.avis.length+' avis',SW_ICO.star,'c-warn'],['publier','Publier',n?n+' en attente':'Rien en attente',SW_ICO.up,'c-ok']];
  mc.innerHTML='<div class="ui-page">'+swHead('Site web','bgmarket.ci · géré depuis l\'appli')+
    (n?'<button type="button" class="sw-wait ui-press ui-in" onclick="swGo(\'publier\')"><b>'+n+' changement'+(n>1?'s':'')+' en attente</b><span>Publier en une seule mise à jour</span></button>':'')+
    '<div class="sw-kpis">'+[[d.produits.filter(swVisible).length,'En ligne'],[caches,'Cachés'],[promos,'Promos en cours']].map(function(k){return '<div class="dsk-kpi ui-in" style="--i:'+(i++)+'"><span class="sw-kl">'+k[1]+'</span><b class="sw-kv">'+k[0]+'</b></div>';}).join('')+'</div>'+
    '<div class="sw-tiles">'+tuiles.map(function(t){return '<button type="button" class="ui-card ui-press ui-in sw-tile" style="--i:'+(i++)+'" onclick="swGo(\''+t[0]+'\')"><span class="v2-ico '+t[4]+'">'+t[3]+'</span><b>'+t[1]+'</b><span>'+t[2]+'</span></button>';}).join('')+'</div></div>';
}

/* ---------- statistiques ---------- */
function swBarres(list,total,unite){
  if(!list.length)return '<p class="ui-muted">Pas encore de données.</p>';
  var max=Math.max.apply(null,list.map(function(x){return x.nb;}));
  return list.map(function(x,i){return '<div class="sw-bar"><div class="sw-bl"><span>'+esc(x.nom||'Direct')+'</span><b>'+x.nb+(unite||'')+(total?' · '+Math.round(x.nb*100/total)+' %':'')+'</b></div><i style="--w:'+(x.nb/max)+';--d:'+(i*60)+'ms"'+(i===0?' class="prem"':'')+'></i></div>';}).join('');
}
function swStats(mc){
  mc.innerHTML='<div class="ui-page">'+swHead('Statistiques','Qui visite le site, d\'où ils viennent, ce qu\'ils regardent','swGo(\'accueil\')')+
    '<div class="ui-segctl" style="margin-bottom:14px">'+[7,14,30].map(function(n){return '<button type="button" class="ui-press'+(SW.per===n?' on':'')+'" onclick="SW.per='+n+';SW.tr=null;swGo(\'stats\')">'+n+' jours</button>';}).join('')+'</div><div id="sw-stats"><div class="ui-skel"></div><div class="ui-skel"></div></div></div>';
  var el=document.getElementById('sw-stats');
  (SW.tr&&SW.tr.n===SW.per?Promise.resolve(SW.tr):swReq('trafic?jours='+SW.per).then(function(t){t.n=SW.per;SW.tr=t;return t;})).then(function(t){
    if(!document.getElementById('sw-stats'))return;
    var vues=t.jours.reduce(function(s,j){return s+j.vues;},0),bons=t.jours.reduce(function(s,j){return s+j.commandes;},0),
      vis=t.jours.reduce(function(s,j){return s+j.visites;},0),max=Math.max.apply(null,t.jours.map(function(j){return j.visiteurs;}).concat([1])),i=0;
    var jours=t.jours.slice(-14);
    el.innerHTML='<div class="sw-kpis">'+[[t.visiteursJournaliers,'Visiteurs'],[vues,'Pages vues'],[bons,'Bons de commande']].map(function(k){return '<div class="dsk-kpi ui-in" style="--i:'+(i++)+'"><span class="sw-kl">'+k[1]+'</span><b class="sw-kv">'+k[0].toLocaleString('fr-FR')+'</b></div>';}).join('')+'</div>'+
      swCard(i++,'Visiteurs jour par jour','<div class="h-week sw-week" style="grid-template-columns:repeat('+jours.length+',1fr)">'+jours.map(function(j,k){var auj=k===jours.length-1;return '<div class="h-bar'+(auj?' today':'')+'" title="'+j.visiteurs+' visiteurs"><em>'+j.visiteurs+'</em><i style="--h:'+Math.max(4,j.visiteurs*100/max)+'%;--d:'+(k*40)+'ms"></i><small>'+new Date(j.jour+'T12:00').toLocaleDateString('fr-FR',{weekday:'short'}).slice(0,3)+'</small></div>';}).join('')+'</div>')+
      swCard(i++,'D\'où viennent les visiteurs',swBarres(t.sources,vis))+
      swCard(i++,'Appareils utilisés',swBarres(t.appareils,vis))+
      swCard(i++,'Pages les plus vues',swBarres(t.pages.slice(0,8),0))+
      swCard(i++,'Téléphones les plus commandés',swBarres(t.produitsCommandes,0,' bon'+(t.produitsCommandes.length>1?'s':'')));
  }).catch(function(e){el.innerHTML=lotErr(e,'SW.tr=null;swGo(\'stats\')');});
}

/* ---------- commandes du site ---------- */
function swCommandes(mc){
  mc.innerHTML='<div class="ui-page">'+swHead('Commandes','Reçues depuis bgmarket.ci. Téléphone indisponible ? Annule la commande.','swGo(\'accueil\')')+
    '<div class="ui-segctl" id="sw-fc" style="margin-bottom:14px"></div><div id="sw-cmds"><div class="ui-skel"></div><div class="ui-skel"></div></div></div>';
  Promise.all([swReq('trafic?jours=30').then(function(t){t.n=30;SW.tr=t;return t;}),swReq('stock')]).then(function(r){SW.st=r[1];swCmdList(r[0].commandes);})
    .catch(function(e){var el=document.getElementById('sw-cmds');if(el)el.innerHTML=lotErr(e,'swGo(\'commandes\')');});
}
function swEtatCmd(ref){var s=SW.st||{};return (s.valides||{})[ref]?'vendu':(s.annulees||{})[ref]?'annulee':'attente';}
function swCmdList(cmds){
  var el=document.getElementById('sw-cmds');if(!el)return;
  var fs=[['attente','À traiter'],['vendu','Vendues'],['annulee','Annulées']],m=function(c,f){return f===swEtatCmd(c.ref);};
  SW._cmds=cmds;
  lotSeg(document.getElementById('sw-fc'),fs,SW.fc,'swFc',cmds,m);
  var l=cmds.filter(function(c){return m(c,SW.fc);});
  if(!l.length){el.innerHTML=lotEmpty(SW_ICO.cart,'Aucune commande ici','Les bons de commande du site apparaissent ici.');return;}
  el.innerHTML=l.map(function(c,i){var e=swEtatCmd(c.ref),r='\''+esc(c.ref)+'\'';
    return '<section class="ui-card ui-in" data-ref="'+esc(c.ref)+'" style="--i:'+Math.min(i,12)+'"><div class="sw-ct"><h2>'+esc(c.ref)+'</h2>'+swTag({vendu:'Vendu',annulee:'Annulée',attente:'À traiter'}[e],{vendu:'c-ok',annulee:'p-other',attente:'c-orange'}[e])+'</div>'+
      '<p class="ui-muted">'+new Date(c.h).toLocaleString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})+(c.zone?' · '+esc(c.zone):'')+'</p>'+
      c.art.map(function(a){return '<div class="sw-line"><span>'+a.qte+' × '+esc([a.nom,a.cap,a.coul].filter(Boolean).join(' · '))+'</span><b>'+swF(a.prix*a.qte||0)+'</b></div>';}).join('')+
      '<div class="sw-line sw-tot"><span>Total</span><b>'+swF(c.total)+'</b></div>'+
      (e==='annulee'?'<button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swCmdFaire('+r+',\'rouvrir\',this)">Remettre à traiter</button>'
        :swBoutonFiche(c.ref)+(e==='vendu'?swAvisHtml(c.ref)+'<button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swCmdFaire('+r+',\'annuler\',this)">Annuler la vente</button>'
        :'<div class="ui-btns2"><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swCmdFaire('+r+',\'refuser\',this)">Annuler la commande</button><button type="button" class="ui-btn ui-btn-primary ui-press" onclick="swCmdFaire('+r+',\'valider\',this)">Vendu</button></div>'))+'</section>';}).join('');
}
function swFc(f){SW.fc=f;swCmdList(SW._cmds||[]);}
/* valider = vendu · annuler = annuler une vente · refuser = commande annulée (téléphone indisponible) · rouvrir = la remettre à traiter */
function swCmdFaire(ref,action,b){
  var c=(SW._cmds||[]).find(function(x){return x.ref===ref;});if(!c)return;
  var q={annuler:'Annuler la vente '+ref+' ? La pièce revient dans le stock du site.',refuser:'Annuler la commande '+ref+' ? Elle quitte la liste « À traiter ». Le stock du site ne change pas.'}[action];
  if(q&&!confirm(q))return;
  b.disabled=true;
  swReq('stock',{method:'POST',body:JSON.stringify({action:action,ref:ref,art:c.art.map(function(a){return {nom:a.nom,qte:a.qte};})})})
    .then(function(r){return swReq('stock').then(function(st){
      SW.st=st;var inc=r.inconnus&&r.inconnus.length;
      showToast(inc?'Vendu. Article non reconnu dans le stock : '+r.inconnus.join(', '):{valider:'Vendu : stock du site mis à jour',annuler:'Vente annulée',refuser:'Commande annulée',rouvrir:'Commande remise à traiter'}[action],inc?'w':'s');swCmdList(SW._cmds);});})
    .catch(function(e){b.disabled=false;showToast(e.message,'e');});
}

/* Demande d'avis après une vente : message WhatsApp avec le lien de la fiche. Le numéro n'est enregistré nulle part. */
function swLocal(cle){try{return JSON.parse(localStorage.getItem(cle)||'{}')||{};}catch(e){return {};}}
function swLocalMettre(cle,ref,v){var o=swLocal(cle);o[ref]=v;localStorage.setItem(cle,JSON.stringify(o));}
function swAchetes(ref){var s=SW.st||{};return (((s.valides||{})[ref]||{}).art||[]).map(function(a){return (s.pages||{})[a.id];}).filter(function(p){return p&&p.url;});}
function swAvisHtml(ref){
  if(!swAchetes(ref).length)return '';
  return swField('Numéro du client (dans sa commande WhatsApp)','<input id="sw-tel-'+esc(ref)+'" type="tel" inputmode="tel" autocomplete="off" placeholder="07 00 00 00 00">')+
    '<button type="button" class="ui-btn ui-btn-wa ui-press" onclick="swDemanderAvis(\''+esc(ref)+'\',this)">'+UI_ICO.wa+(swLocal('bgm_site_avis')[ref]?'Redemander un avis':'Demander un avis')+'</button>';
}
function swAvisMsg(l){
  var un=l.length===1;
  return 'Bonjour 😊 C\'est BG-MARKET. Merci encore pour votre confiance !\n\n'+(un?'Alors, votre '+l[0].nom+', il vous plaît ?':'Alors, vos achats vous plaisent ?')+' Et notre accueil, la livraison, ça s\'est bien passé ?\n\nRacontez-nous ici, ça prend une minute :\n'+
    l.map(function(p){return (un?'':p.nom+' : ')+SW_SITE+p.url+'#donner-avis';}).join('\n')+'\n\nContent ou pas, dites-nous tout : votre avis nous aide à mieux vous servir 🙏';
}
function swDemanderAvis(ref,b){
  var brut=swV('sw-tel-'+ref),num=facWaNum(brut);
  if(brut&&!/^225\d{10}$/.test(num)){showToast('Le numéro doit avoir 10 chiffres','e');return;}
  swLocalMettre('bgm_site_avis',ref,1);b.lastChild.textContent='Redemander un avis';
  waSupplier(num,swAvisMsg(swAchetes(ref)));
}

/* Commande du site → fiche de commande de l'appli, déjà remplie, puis envoi au fournisseur.
   Le site n'enregistre ni le nom ni le numéro du client : ils viennent du message WhatsApp, collé ici. */
function swBoutonFiche(ref){
  var id=swLocal('bgm_site_fiches')[ref];
  return id?'<button type="button" class="ui-btn ui-btn-turq ui-press" onclick="goTab(\'commandes\');viewCmd(\''+esc(id)+'\')">Voir la fiche fournisseur</button>'
    :'<button type="button" class="ui-btn ui-btn-turq ui-press" onclick="swFicheCmd(\''+esc(ref)+'\')">Remplir la fiche fournisseur</button>';
}
function swFicheCmd(ref){
  var ov=facSupEnsure();
  document.getElementById('fs-body').innerHTML='<h3 id="fs-title">Fiche fournisseur · '+esc(ref)+'</h3><p class="fs-sub">Colle le message WhatsApp du client : son nom, son numéro et son adresse se remplissent tout seuls. Les téléphones et les prix viennent du site.</p>'+
    swField('Message du client (facultatif)','<textarea id="sw-msg" rows="6" placeholder="Bonjour BG-MARKET, voici ma commande…"></textarea>')+
    '<button type="button" class="ui-btn ui-btn-primary ui-press" onclick="swFicheRemplir(\''+esc(ref)+'\')">Remplir la fiche</button>'+
    '<button type="button" class="ui-btn ui-btn-ghost ui-press" style="margin-top:8px" onclick="facCloseSheet()">Fermer</button>';
  ov.classList.add('on');
}
function swLireMessage(txt){
  var l=function(k){var m=new RegExp('^[\\s*]*'+k+'\\s*:\\s*(.+)$','mi').exec(txt||'');return m?m[1].replace(/\*/g,'').trim():'';};
  var r=/BGM-\d{4}-\d{4}(-\d{3})?/.exec(txt||'');
  return {ref:r?r[0]:'',nom:l('Nom'),tel:l('T[ée]l[ée]phone'),zone:l('Livraison'),adresse:l('Adresse'),note:l('Pr[ée]cision')};
}
/* Produit de l'appli qui correspond exactement à l'article du site ; rien si plusieurs sont possibles */
function swTrouver(nom,stockage,ram,liste){
  var cle=function(s){return cfTokens(s);},fort=function(t){return cfSet(t.filter(function(x){return !cfWeak(x);}));},n=cle(nom);
  var ok=(liste||[]).filter(function(p){return fort(cle(p.marque+' '+p.modele))===fort(n)&&cfNorm(p.stockage)===cfNorm(stockage)&&(!ram||!p.ram||cfNorm(p.ram).replace(/ ?ram/,'')===cfNorm(ram));});
  if(ok.length>1){var ex=ok.filter(function(p){return cfSet(cle(p.marque+' '+p.modele))===cfSet(n);});if(ex.length)ok=ex;}
  return ok.length===1?ok[0]:null;
}
function swFicheRemplir(ref){
  var c=(SW._cmds||[]).find(function(x){return x.ref===ref;});if(!c)return;
  var cl=swLireMessage(swV('sw-msg'));
  if(cl.ref&&cl.ref!==ref){showToast('Ce message est celui de la commande '+cl.ref,'e');return;}
  facCloseSheet();v2Create('commande');
  var met=function(id,v){var e=document.getElementById(id);if(e&&v)e.value=v;};
  met('fc-nom',cl.nom);met('fc-tel',cl.tel);met('fc-qrt',cl.adresse);met('fc-notes','Réf. site '+ref+(cl.note?' · '+cl.note:''));
  if(/hors/i.test(cl.zone||c.zone||'')){toggleExp();met('fc-expv',cl.adresse.split(',')[0]);}
  cmdProducts=c.art.map(function(a){
    var p=newCmdProduct(),s=String(a.cap||'').match(/\d+\s*(?:go|gb|to|tb)/gi)||[],cap=function(x){var m=/(\d+)\s*(\w+)/.exec(x||'');return m?normCap(m[1],m[2]):'--';};
    p.name=a.nom;p.stockage=cap(s[0]);p.ram=cap(s[1]);p.couleur=a.coul||'';p.qty=a.qte||1;p.prix=a.prix||0;return p;});
  var mes=cmdProducts;renderCmdProducts();
  cmdApres=function(id){swLocalMettre('bgm_site_fiches',ref,id);waFournisseur(id);};
  ORDP.p.then(function(liste){
    if(cmdProducts!==mes)return;
    mes.forEach(function(p){
      if(p.pid)return;
      var t=swTrouver(p.name,p.stockage,p.ram==='--'?'':p.ram,liste),prix=p.prix;
      if(t){ordpPick('cmd',p.id,t.id);p.prix=prix;}   /* le prix que le client a vu sur le site */
    });
    renderCmdProducts();
  });
  if(!cl.nom||!cl.tel)showToast('Ajoute le nom et le numéro du client','i');
}

/* ---------- produits ---------- */
function swProduits(mc){
  mc.innerHTML='<div class="ui-page">'+swHead('Produits','Tous les téléphones et accessoires du site','swGo(\'accueil\')')+
    '<div class="ui-segctl" style="margin-bottom:12px">'+[['smartphones','Téléphones'],['accessoires','Accessoires']].map(function(c){return '<button type="button" class="ui-press'+(SW.cat===c[0]?' on':'')+'" onclick="SW.cat=\''+c[0]+'\';swGo(\'produits\')">'+c[1]+'</button>';}).join('')+'</div>'+
    lotSearch('Rechercher un modèle','Rechercher un produit','swPq')+
    '<div class="ui-choices sw-chips">'+[['tous','Tous'],['ligne','En ligne'],['caches','Cachés'],['promo','En promo']].map(function(f){return '<button type="button" class="ui-choice ui-press'+(SW.f===f[0]?' on':'')+'" onclick="SW.f=\''+f[0]+'\';swGo(\'produits\')">'+f[1]+'</button>';}).join('')+'</div>'+
    '<div id="sw-plist" class="ui-list"></div><button type="button" class="ui-btn ui-btn-primary ui-press sw-fab" onclick="swGo(\'ajouter\')">'+UI_ICO.plus+'Nouveau produit</button></div>';
  var s=document.querySelector('#main-content .ui-search input');if(s){s.value=SW.q;}
  swPlist();
}
function swPq(q){SW.q=q;swPlist();}
function swPlist(){
  var el=document.getElementById('sw-plist');if(!el)return;
  var l=SW.d.produits.filter(function(p){var id=swId(p._f);return p.categorie===SW.cat&&(SW.f==='tous'||(SW.f==='ligne'&&swVisible(p))||(SW.f==='caches'&&!swVisible(p))||(SW.f==='promo'&&swPromoDe(id)));});
  l=lotMatch(l.map(function(p){p._n=swNom(p);return p;}),SW.q,['_n','marque']).sort(function(a,b){return a._n.localeCompare(b._n);});
  if(!l.length){el.innerHTML=lotEmpty(UI_ICO.phone,'Aucun produit','Change le filtre ou la recherche.');return;}
  el.innerHTML=l.map(function(p,i){var id=swId(p._f),pr=swPromoDe(id),min=Math.min.apply(null,(p.capacites||[{prix:0}]).map(function(c){return c.prix;})),att=SW.att['src/data/produits/'+p._f];
    return '<button type="button" class="ui-row ui-press ui-in" style="--i:'+Math.min(i,12)+'" onclick="swGo(\'fiche\',\''+id+'\')">'+swThumb(swPhoto(p))+
      '<span class="ui-row-main"><b>'+esc(p._n)+'</b><span class="ui-muted">'+(pr?'<s>'+swF(pr.ancien_prix)+'</s> '+swF(pr.prix):'Dès '+swF(min))+(p.stock!=null&&p.stock!==''?' · stock '+p.stock:'')+'</span></span>'+
      (att?swTag('En attente','c-warn'):swVisible(p)?(pr?swTag('Promo','c-orange'):''):swTag('Caché','c-muted'))+'</button>';}).join('');
}
function swFiche(mc,id){
  var p=swProd(id);if(!p){swGo('produits');return;}
  SW.brouillon=JSON.parse(JSON.stringify(p));var b=SW.brouillon,i=0;
  mc.innerHTML='<div class="ui-page">'+swHead('Modifier',esc(swNom(p)),'swGo(\'produits\')')+
    '<div class="sw-hero ui-in">'+swThumb(swPhoto(p),'big')+'<div><b>'+esc(swNom(p))+'</b><span class="ui-muted">'+(p.categorie==='accessoires'?'Accessoire':'Téléphone')+' · '+(swVisible(p)?'en ligne':'caché')+'</span></div></div>'+
    swCard(i++,'Vente',
      (b.capacites||[]).map(function(c,k){return swField(esc(c.stockage+(c.ram?' · '+c.ram:'')),swIn('sw-px'+k,c.prix,'number','inputmode="numeric" min="1"'));}).join('')+
      '<div class="ui-field"><span>Stock (0 = « Épuisé », vide = pas suivi)</span><div class="sw-step"><button type="button" class="ui-press" onclick="swStep(-1)" aria-label="Moins">−</button>'+swIn('sw-stock',b.stock==null?'':b.stock,'number','inputmode="numeric" min="0"')+'<button type="button" class="ui-press" onclick="swStep(1)" aria-label="Plus">+</button></div></div>'+
      swField('Disponibilité','<select id="sw-dispo">'+swOpts(SW_DISPOS,b.disponibilite||'')+'</select>')+
      '<div class="ui-switch-row"><div><b>Visible sur le site</b><span>Caché = le client ne le voit pas</span></div>'+swSw('sw-vis',swVisible(b))+'</div>'+
      (p.categorie==='smartphones'?'<button type="button" class="ui-btn ui-btn-ghost ui-press" style="margin-top:14px" onclick="swGo(\'promo\',{produit:\''+id+'\'})">'+SW_ICO.tag+'Mettre en promotion</button>':''))+
    swCard(i++,'Informations',
      '<div class="ui-grid2">'+swField('État','<select id="sw-etat">'+swOpts(SW_ETATS,b.etat||'')+'</select>')+swField('Garantie',swIn('sw-gar',b.garantie||'','text','placeholder="Ex. 6 mois"'))+'</div>'+
      '<div class="ui-grid2">'+swField('Sortie (mois)',swIn('sw-sortie',b.sortie||'','month'))+swField('Série',swIn('sw-serie',b.serie||''))+'</div>')+
    swCard(i++,'Couleurs et photos','<div id="sw-coul"></div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swCoulAdd()">'+UI_ICO.plus+'Ajouter une couleur</button>')+
    swCard(i++,'Caractéristiques',Object.keys(b.caracteristiques||{}).map(function(k){return swField(esc(k.replace(/_/g,' ')),swIn('sw-car-'+k,b.caracteristiques[k]));}).join('')||'<p class="ui-muted">Aucune caractéristique sur cette fiche.</p>')+
    '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" onclick="swFicheOk()">Mettre en attente de publication</button></div>';
  swCoul();
}
function swStep(n){var e=document.getElementById('sw-stock');e.value=Math.max(0,(parseInt(e.value,10)||0)+n);}
function swCoul(){
  var el=document.getElementById('sw-coul');if(!el)return;
  el.innerHTML=(SW.brouillon.couleurs||[]).map(function(c,k){
    return '<div class="ui-sub"><div class="ui-sub-head"><span class="sw-dot" style="background:'+facQ(c.teinte)+'"></span><b style="flex:1">'+esc(c.nom)+'</b>'+swTag((c.photos||[]).length+' photo'+((c.photos||[]).length>1?'s':''))+'</div>'+
      '<div class="sw-gal">'+(c.photos||[]).map(function(ph,j){return '<span class="sw-ph">'+swThumb(swImg(ph))+'<button type="button" onclick="swPhDel('+k+','+j+')" aria-label="Retirer la photo">'+UI_ICO.x+'</button></span>';}).join('')+
      '<button type="button" class="sw-ph-add ui-press" onclick="swPhAdd('+k+')" aria-label="Ajouter une photo">'+UI_ICO.plus+'</button></div></div>';}).join('')||'<p class="ui-muted">Aucune couleur.</p>';
}
function swPhAdd(k){swChoisir('image/*',function(f){var c=SW.brouillon.couleurs[k];swFichierImage(f,swId(SW.arg)+'-'+c.nom).then(function(nom){c.photos=(c.photos||[]).concat(nom);swCoul();showToast('Photo ajoutée (en attente)','s');}).catch(function(e){showToast(e.message,'e');});});}
function swPhDel(k,j){SW.brouillon.couleurs[k].photos.splice(j,1);swCoul();}
function swCoulAdd(){var n=prompt('Nom de la couleur (ex. Noir minuit) ?');if(!n)return;var t=prompt('Teinte au format #RRGGBB (ex. #1B1D21) ?','#');if(!/^#[0-9a-fA-F]{6}$/.test(t||'')){showToast('Teinte invalide : il faut # suivi de 6 caractères','e');return;}SW.brouillon.couleurs=(SW.brouillon.couleurs||[]).concat({nom:n.trim(),teinte:t,photos:[]});swCoul();}
function swFicheOk(){
  var b=SW.brouillon,prix=(b.capacites||[]).map(function(c,k){return parseInt(swV('sw-px'+k),10);});
  if(prix.some(function(x){return !(x>0);})){showToast('Chaque capacité doit avoir un prix','e');return;}
  b.capacites.forEach(function(c,k){c.prix=prix[k];});
  var st=swV('sw-stock');b.stock=st===''?undefined:Math.max(0,parseInt(st,10)||0);if(b.stock===undefined)delete b.stock;
  b.disponibilite=swV('sw-dispo');b.statut=swOn('sw-vis')?'publie':'brouillon';delete b.visible;
  b.etat=swV('sw-etat');b.garantie=swV('sw-gar');b.sortie=swV('sw-sortie');b.serie=swV('sw-serie');
  Object.keys(b.caracteristiques||{}).forEach(function(k){b.caracteristiques[k]=swV('sw-car-'+k);});
  var i=SW.d.produits.findIndex(function(x){return x._f===b._f;});SW.d.produits[i]=b;
  swMettre('src/data/produits/'+b._f,b,'Fiche '+swNom(b));showToast('En attente de publication','s');swGo('produits');
}
function swAjouter(mc){
  var i=0;
  mc.innerHTML='<div class="ui-page">'+swHead('Nouveau produit','Il apparaît sur le site à la prochaine publication','swGo(\'produits\')')+
    swCard(i++,'Le produit',swField('Type','<select id="sw-n-cat"><option value="smartphones">Téléphone</option><option value="accessoires">Accessoire</option></select>')+
      '<div class="ui-grid2">'+swField('Marque',swIn('sw-n-marque','','text','placeholder="Ex. Samsung"'))+swField('Modèle',swIn('sw-n-modele','','text','placeholder="Ex. Galaxy S24"'))+'</div>'+
      '<div class="ui-grid2">'+swField('État','<select id="sw-n-etat">'+swOpts(SW_ETATS,'neuf_scelle')+'</select>')+swField('Garantie',swIn('sw-n-gar','','text','placeholder="Ex. 6 mois"'))+'</div>'+
      '<div class="ui-grid2">'+swField('Sortie (mois)',swIn('sw-n-sortie','','month'))+swField('Stock de départ',swIn('sw-n-stock','','number','min="0" inputmode="numeric"'))+'</div>')+
    swCard(i++,'Capacités et prix','<div id="sw-n-caps"></div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swCapAdd()">'+UI_ICO.plus+'Ajouter une capacité</button>')+
    swCard(i++,'Première couleur','<div class="ui-grid2">'+swField('Nom',swIn('sw-n-coul','','text','placeholder="Ex. Noir"'))+swField('Teinte',swIn('sw-n-teinte','#1B1D21','color'))+'</div>'+
      '<div class="sw-gal" id="sw-n-gal"></div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swNPh()">'+UI_ICO.plus+'Ajouter une photo</button><p class="ui-muted" style="margin-top:8px">Photos officielles du fabricant, de préférence sur fond transparent.</p>')+
    '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" onclick="swAjouterOk()">Mettre en attente de publication</button></div>';
  SW.nPh=[];SW.nCaps=[{stockage:'',ram:'',prix:''}];swCaps();
}
function swCaps(){var el=document.getElementById('sw-n-caps');if(el)el.innerHTML=SW.nCaps.map(function(c,k){return '<div class="ui-grid2 sw-cap">'+swField('Stockage',swIn('sw-c-s'+k,c.stockage,'text','placeholder="128 Go"'))+swField('Prix (F)',swIn('sw-c-p'+k,c.prix,'number','inputmode="numeric" min="1"'))+'</div>';}).join('');}
function swCapRead(){SW.nCaps=SW.nCaps.map(function(c,k){return {stockage:swV('sw-c-s'+k),prix:swV('sw-c-p'+k)};});}
function swCapAdd(){swCapRead();SW.nCaps.push({stockage:'',prix:''});swCaps();}
function swNPh(){swChoisir('image/*',function(f){swFichierImage(f,(swV('sw-n-marque')+'-'+swV('sw-n-modele')+'-'+swV('sw-n-coul'))).then(function(nom){SW.nPh.push(nom);document.getElementById('sw-n-gal').innerHTML=SW.nPh.map(function(n){return swThumb(swImg(n));}).join('');}).catch(function(e){showToast(e.message,'e');});});}
function swAjouterOk(){
  swCapRead();var marque=swV('sw-n-marque'),modele=swV('sw-n-modele'),cat=swV('sw-n-cat');
  if(!marque||!modele){showToast('Marque et modèle obligatoires','e');return;}
  var caps=SW.nCaps.filter(function(c){return c.stockage||c.prix;}).map(function(c){return {stockage:c.stockage,prix:parseInt(c.prix,10)};});
  if(!caps.length||caps.some(function(c){return !c.stockage||!(c.prix>0);})){showToast('Chaque capacité doit avoir un stockage et un prix','e');return;}
  var f=swSlug(marque+'-'+modele.replace(new RegExp('^'+marque.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*','i'),''))+'.json';
  if(SW.d.produits.some(function(p){return p._f===f;})){showToast('Ce produit existe déjà sur le site','e');return;}
  var coul=swV('sw-n-coul'),st=swV('sw-n-stock');
  var p={marque:marque,modele:modele,categorie:cat,serie:'',statut:'publie',demo:false,vedette:0,nouveaute:false,sortie:swV('sw-n-sortie'),etat:swV('sw-n-etat'),garantie:swV('sw-n-gar'),disponibilite:'',
    capacites:caps,couleurs:coul?[{nom:coul,teinte:swV('sw-n-teinte').toUpperCase(),photos:SW.nPh.slice()}]:[],caracteristiques:{},sources:'Ajouté depuis l\'appli Gestion le '+new Date().toLocaleDateString('fr-FR')+'.',_f:f};
  if(st!=='')p.stock=Math.max(0,parseInt(st,10)||0);
  SW.d.produits.push(p);swMettre('src/data/produits/'+f,p,'Nouveau produit '+swNom(p));showToast('Nouveau produit en attente de publication','s');swGo('fiche',swId(f));
}

/* ---------- promotions ---------- */
function swPromoEtat(x){var a=swAuj();return !x.actif?['Désactivée','c-muted']:x.fin<a?['Terminée','c-muted']:x.debut&&x.debut>a?['À venir','c-turq']:['En cours','c-orange'];}
function swPromos(mc){
  var l=SW.d.promotions.slice().sort(function(a,b){return (b.fin||'').localeCompare(a.fin||'');});
  mc.innerHTML='<div class="ui-page">'+swHead('Promotions','Prix barré, affiche et vidéo. Une promo s\'arrête seule à sa date de fin.','swGo(\'accueil\')')+'<div class="ui-list">'+
    (l.map(function(x,i){var p=swProd(x.produit),e=swPromoEtat(x);
      return '<button type="button" class="ui-row ui-press ui-in" style="--i:'+Math.min(i,12)+'" onclick="swGo(\'promo\',\''+esc(x._f)+'\')">'+swThumb(x.affiche?swImg(x.affiche):p?swPhoto(p):'')+
        '<span class="ui-row-main"><b>'+esc((p?swNom(p):x.produit)+' · '+x.capacite)+'</b><span class="ui-muted">'+swF(x.prix)+' <s>'+swF(x.ancien_prix)+'</s> · jusqu\'au '+new Date(x.fin+'T12:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short'})+'</span></span>'+swTag(e[0],e[1])+'</button>';}).join('')||lotEmpty(SW_ICO.tag,'Aucune promotion','Crée ta première promotion.'))+
    '</div><button type="button" class="ui-btn ui-btn-primary ui-press sw-fab" onclick="swGo(\'promo\',{})">'+UI_ICO.plus+'Nouvelle promotion</button></div>';
}
function swPromo(mc,arg){
  var x=typeof arg==='string'?JSON.parse(JSON.stringify(SW.d.promotions.find(function(y){return y._f===arg;})||{})):{titre:'',accroche:'',produit:(arg&&arg.produit)||'',capacite:'',ancien_prix:0,prix:0,debut:swAuj(),fin:'',actif:true,demo:false,affiche:'',video:'',video_lien:''};
  SW.brouillon=x;var i=0,tels=SW.d.produits.filter(function(p){return p.categorie==='smartphones';}).map(function(p){return [swId(p._f),swNom(p)];}).sort(function(a,b){return a[1].localeCompare(b[1]);});
  mc.innerHTML='<div class="ui-page">'+swHead(x._f?'Modifier la promotion':'Nouvelle promotion','Prix barré sur la fiche, le catalogue et la page Promotions','swGo(\'promos\')')+
    swCard(i++,'Le prix',swField('Téléphone','<select id="sw-p-prod" onchange="swPCaps()"><option value="">Choisir…</option>'+swOpts(tels,x.produit)+'</select>')+
      '<div id="sw-p-caps"></div><div class="ui-grid2">'+swField('Prix normal','<input id="sw-p-anc" readonly>')+swField('Prix promo',swIn('sw-p-prix',x.prix||'','number','inputmode="numeric" min="1" oninput="swPRem()"'))+'</div><p id="sw-p-rem" class="ui-muted"></p>'+
      '<div class="ui-grid2">'+swField('Début',swIn('sw-p-deb',x.debut,'date'))+swField('Fin',swIn('sw-p-fin',x.fin,'date'))+'</div>'+
      '<div class="ui-switch-row"><div><b>Promotion active</b><span>Désactiver pour l\'arrêter tout de suite</span></div>'+swSw('sw-p-act',x.actif)+'</div>')+
    swCard(i++,'Textes',swField('Titre',swIn('sw-p-tit',x.titre,'text','placeholder="Ex. Galaxy A14 à prix cassé"'))+swField('Accroche (facultatif)',swIn('sw-p-acc',x.accroche)))+
    swCard(i++,'Affiche et vidéo','<div class="ui-field"><span>Affiche publicitaire</span><div class="sw-gal" id="sw-p-aff">'+(x.affiche?swThumb(swImg(x.affiche),'big'):'')+'</div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swPAff()">'+(x.affiche?'Changer l\'affiche':'Ajouter une affiche')+'</button></div>'+
      '<div class="ui-field"><span>Vidéo publicitaire</span><p class="ui-muted" id="sw-p-vid">'+(x.video?esc(x.video):'Aucun fichier')+'</p><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swPVid()">Choisir une vidéo MP4 (4 Mo max)</button></div>'+
      swField('…ou lien YouTube',swIn('sw-p-yt',x.video_lien,'url','placeholder="https://youtu.be/…"')))+
    '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" onclick="swPromoOk()">Mettre en attente de publication</button>'+
    (x._f?'<button type="button" class="ui-btn ui-btn-danger ui-press" style="margin-top:10px" onclick="swPromoDel()">Supprimer la promotion</button>':'')+'</div>';
  swPCaps();
}
function swPCaps(){
  var p=swProd(swV('sw-p-prod')),el=document.getElementById('sw-p-caps');if(!el)return;
  if(!p){el.innerHTML='';swPRem();return;}
  var cur=SW.brouillon.capacite||p.capacites[0].stockage;
  el.innerHTML=swField('Capacité','<select id="sw-p-cap" onchange="swPRem()">'+swOpts(p.capacites.map(function(c){return [c.stockage,c.stockage+' · '+swF(c.prix)];}),cur)+'</select>');swPRem();
}
function swPRem(){
  var p=swProd(swV('sw-p-prod')),c=p&&p.capacites.find(function(c){return c.stockage===swV('sw-p-cap');}),anc=document.getElementById('sw-p-anc'),r=document.getElementById('sw-p-rem');
  if(anc)anc.value=c?swF(c.prix):'';var pr=parseInt(swV('sw-p-prix'),10);
  if(r)r.textContent=c&&pr>0?(pr<c.prix?'Remise de '+Math.round((c.prix-pr)*100/c.prix)+' % ('+swF(c.prix-pr)+' de moins)':'Le prix promo doit être plus bas que le prix normal'):'';
}
function swPAff(){swChoisir('image/*',function(f){swFichierImage(f,'affiche-'+swV('sw-p-prod')).then(function(n){SW.brouillon.affiche=n;document.getElementById('sw-p-aff').innerHTML=swThumb(swImg(n),'big');}).catch(function(e){showToast(e.message,'e');});});}
function swPVid(){swChoisir('video/mp4',function(f){swFichierVideo(f,'promo-'+swV('sw-p-prod')).then(function(n){SW.brouillon.video=n;document.getElementById('sw-p-vid').textContent=n;showToast('Vidéo ajoutée (en attente)','s');}).catch(function(e){showToast(e.message,'e');});});}
function swPromoOk(){
  var x=SW.brouillon,p=swProd(swV('sw-p-prod'));if(!p){showToast('Choisis le téléphone','e');return;}
  var c=p.capacites.find(function(c){return c.stockage===swV('sw-p-cap');}),pr=parseInt(swV('sw-p-prix'),10);
  if(!(pr>0&&pr<c.prix)){showToast('Le prix promo doit être plus bas que le prix normal','e');return;}
  var fin=swV('sw-p-fin'),deb=swV('sw-p-deb');if(!fin){showToast('Indique la date de fin','e');return;}if(deb&&deb>fin){showToast('Le début est après la fin','e');return;}
  var yt=swV('sw-p-yt');if(yt&&!/(youtu\.be\/|v=|shorts\/|embed\/)[\w-]{11}/.test(yt)){showToast('Lien YouTube non reconnu','e');return;}
  Object.assign(x,{produit:swId(p._f),capacite:c.stockage,ancien_prix:c.prix,prix:pr,debut:deb,fin:fin,actif:swOn('sw-p-act'),titre:swV('sw-p-tit')||swNom(p)+' en promotion',accroche:swV('sw-p-acc'),video_lien:yt});
  if(!x._f){x._f=swSlug(p.modele+'-'+c.stockage+'-'+fin)+'.json';if(SW.d.promotions.some(function(y){return y._f===x._f;}))x._f=x._f.replace('.json','-'+Date.now().toString(36)+'.json');SW.d.promotions.push(x);}
  else SW.d.promotions[SW.d.promotions.findIndex(function(y){return y._f===x._f;})]=x;
  swMettre('src/data/promotions/'+x._f,x,'Promo '+swNom(p)+' '+c.stockage);showToast('Promotion en attente de publication','s');swGo('promos');
}
function swPromoDel(){var x=SW.brouillon;if(!confirm('Supprimer cette promotion du site ?'))return;SW.d.promotions=SW.d.promotions.filter(function(y){return y._f!==x._f;});SW.att['src/data/promotions/'+x._f]={supprimer:true,quoi:'Supprimer la promo '+x.titre};swSave();swGo('promos');}

/* ---------- page d'accueil ---------- */
function swPage(mc){
  var a=SW.d.accueil,i=0;
  if(!SW.ved)SW.ved=(a.vedettes&&a.vedettes.length?a.vedettes.map(function(v){return swId(String(v).split('/').pop());}):SW.d.produits.filter(function(p){return p.vedette>0;}).sort(function(x,y){return x.vedette-y.vedette;}).map(function(p){return swId(p._f);}));
  mc.innerHTML='<div class="ui-page">'+swHead('Page d\'accueil','Le grand visuel, les vedettes, les bannières et les affiches','swGo(\'accueil\')')+
    swCard(i++,'Téléphones vedettes','<p class="ui-muted">L\'ordre du grand visuel de l\'accueil, 6 au maximum. Seuls les téléphones avec photo s\'affichent.</p><div id="sw-ved"></div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swVedAdd()">'+UI_ICO.plus+'Ajouter une vedette</button>')+
    swCard(i++,'Grand visuel',swField('Petit titre',swIn('sw-a-sur',a.hero_surtitre))+swField('Texte d\'accroche','<textarea id="sw-a-acc">'+esc(a.hero_accroche)+'</textarea>'))+
    swCard(i++,'Bannières','<div id="sw-ban"></div>')+
    swCard(i++,'Affiches','<p class="ui-muted">Sans affiche, la zone reste invisible pour les clients.</p><div id="sw-aff"></div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swAffAdd()">'+UI_ICO.plus+'Ajouter une affiche</button>')+
    swCard(i++,'Sections',[['section_videos','Vedettes en vidéo','Vidéos dont l\'emplacement est « Accueil »'],['section_comment_commander','Comment commander','Les étapes de commande sur WhatsApp'],['intro_logo','Générique du logo','Animation à l\'ouverture du site']].map(function(s){return '<div class="ui-switch-row"><div><b>'+s[1]+'</b><span>'+s[2]+'</span></div>'+swSw('sw-s-'+s[0],a[s[0]])+'</div>';}).join(''))+
    '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" onclick="swPageOk()">Mettre en attente de publication</button></div>';
  swVed();swBan();swAff();
}
function swVed(){var el=document.getElementById('sw-ved');if(!el)return;el.innerHTML=SW.ved.map(function(id,k){var p=swProd(id);return '<div class="sw-ved ui-in" style="--i:'+k+'"><span class="sw-num">'+(k+1)+'</span>'+swThumb(p?swPhoto(p):'')+'<b>'+esc(p?swNom(p):id)+'</b><button type="button" class="ui-press" onclick="swVedMv('+k+',-1)" aria-label="Monter"'+(k?'':' disabled')+'>'+SW_ICO.up2+'</button><button type="button" class="ui-press" onclick="swVedMv('+k+',1)" aria-label="Descendre"'+(k<SW.ved.length-1?'':' disabled')+'>'+SW_ICO.down+'</button><button type="button" class="ui-press" onclick="SW.ved.splice('+k+',1);swVed()" aria-label="Retirer">'+UI_ICO.x+'</button></div>';}).join('')||'<p class="ui-muted">Aucune vedette choisie.</p>';}
function swVedMv(k,d){var t=SW.ved[k];SW.ved[k]=SW.ved[k+d];SW.ved[k+d]=t;swVed();}
function swVedAdd(){
  if(SW.ved.length>=6){showToast('6 vedettes au maximum','w');return;}
  var l=SW.d.produits.filter(function(p){return p.categorie==='smartphones'&&swVisible(p)&&swPhoto(p)&&SW.ved.indexOf(swId(p._f))<0;}).sort(function(a,b){return swNom(a).localeCompare(swNom(b));});
  var el=document.getElementById('sw-ved');
  el.insertAdjacentHTML('beforeend','<div class="sw-pick ui-in">'+lotSearch('Rechercher','Rechercher un téléphone','swVedQ')+'<div class="ui-list" id="sw-pick-l"></div></div>');
  SW._pick=l;swVedQ('');
}
function swVedQ(q){var el=document.getElementById('sw-pick-l');if(!el)return;el.innerHTML=lotMatch(SW._pick.map(function(p){p._n=swNom(p);return p;}),q,['_n']).slice(0,8).map(function(p){return '<button type="button" class="ui-row ui-press" onclick="SW.ved.push(\''+swId(p._f)+'\');swVed()">'+swThumb(swPhoto(p))+'<span class="ui-row-main"><b>'+esc(p._n)+'</b></span></button>';}).join('');}
function swBan(){var el=document.getElementById('sw-ban');if(!el)return;el.innerHTML=(SW.d.accueil.bannieres||[]).map(function(b,k){return '<div class="ui-sub">'+(b.image?'<img class="sw-banimg" src="'+facQ(swImg(b.image))+'" alt="">':'')+swField('Titre',swIn('sw-b-t'+k,b.titre))+swField('Texte',swIn('sw-b-x'+k,b.texte))+'<div class="ui-grid2">'+swField('Bouton',swIn('sw-b-b'+k,b.bouton))+swField('Lien',swIn('sw-b-l'+k,b.lien))+'</div><div class="ui-switch-row" style="margin-bottom:10px"><div><b>Active</b></div>'+swSw('sw-b-a'+k,b.actif!==false)+'</div></div>';}).join('')||'<p class="ui-muted">Aucune bannière.</p>';}
function swAff(){var el=document.getElementById('sw-aff');if(!el)return;el.innerHTML=(SW.d.accueil.affiches||[]).map(function(b,k){return '<div class="sw-ved">'+swThumb(swImg(b.image))+'<b>'+esc(b.titre)+'</b><button type="button" class="ui-press" onclick="SW.d.accueil.affiches.splice('+k+',1);swAff()" aria-label="Retirer">'+UI_ICO.x+'</button></div>';}).join('');}
function swAffAdd(){var t=prompt('Titre de l\'affiche (ex. Promo de Noël) ?');if(!t)return;var l=prompt('Lien au clic','/promotions/');swChoisir('image/*',function(f){swFichierImage(f,'affiche-'+t).then(function(n){SW.d.accueil.affiches=(SW.d.accueil.affiches||[]).concat({titre:t,image:n,lien:l||'/promotions/'});swAff();}).catch(function(e){showToast(e.message,'e');});});}
function swPageOk(){
  var a=SW.d.accueil;a.vedettes=SW.ved.slice();a.hero_surtitre=swV('sw-a-sur');a.hero_accroche=swV('sw-a-acc');
  (a.bannieres||[]).forEach(function(b,k){b.titre=swV('sw-b-t'+k);b.texte=swV('sw-b-x'+k);b.bouton=swV('sw-b-b'+k);b.lien=swV('sw-b-l'+k);b.actif=swOn('sw-b-a'+k);});
  ['section_videos','section_comment_commander','intro_logo'].forEach(function(s){a[s]=swOn('sw-s-'+s);});
  swMettre('src/data/accueil.json',a,'Page d\'accueil');showToast('Page d\'accueil en attente de publication','s');swGo('accueil');
}

/* ---------- vidéos ---------- */
function swVideos(mc){
  mc.innerHTML='<div class="ui-page">'+swHead('Vidéos','Choisis où chaque vidéo apparaît sur le site','swGo(\'accueil\')')+'<div class="ui-list">'+
    (SW.d.videos.slice().sort(function(a,b){return (a.ordre||0)-(b.ordre||0);}).map(function(v,i){
      return '<button type="button" class="ui-row ui-press ui-in" style="--i:'+i+'" onclick="swGo(\'video\',\''+esc(v._f)+'\')">'+swThumb(swImg(v.miniature))+'<span class="ui-row-main"><b>'+esc(v.titre)+'</b><span class="ui-muted">'+((v.emplacements||[]).map(function(e){var o=SW_EMPL.find(function(x){return x[0]===e;});return o?o[1]:e;}).join(', ')||'Aucun emplacement')+'</span></span>'+swTag(v.statut==='publie'?'Publiée':'Brouillon',v.statut==='publie'?'c-ok':'c-muted')+'</button>';}).join('')||lotEmpty(SW_ICO.play,'Aucune vidéo','Ajoute ta première vidéo.'))+
    '</div><button type="button" class="ui-btn ui-btn-primary ui-press sw-fab" onclick="swGo(\'video\',\'\')">'+UI_ICO.plus+'Nouvelle vidéo</button></div>';
}
function swVideo(mc,f){
  var v=f?JSON.parse(JSON.stringify(SW.d.videos.find(function(x){return x._f===f;})||{})):{titre:'',description:'',emplacements:[],produit:'',fichier:'',youtube:'',miniature:'',format:'9:16',ordre:10,statut:'brouillon',demo:false};
  SW.brouillon=v;var tels=[['','Aucun']].concat(SW.d.produits.filter(function(p){return p.categorie==='smartphones';}).map(function(p){return [swId(p._f),swNom(p)];}).sort(function(a,b){return a[1].localeCompare(b[1]);}));
  swVideoForm(mc,v,0,tels,!!f);
}
function swVideoForm(mc,v,i,tels,edit){
  mc.innerHTML='<div class="ui-page">'+swHead(edit?'Modifier la vidéo':'Nouvelle vidéo','Elle s\'affiche aux emplacements cochés','swGo(\'videos\')')+
    swCard(i++,'La vidéo',swField('Titre',swIn('sw-v-tit',v.titre))+swField('Description (facultatif)','<textarea id="sw-v-desc">'+esc(v.description||'')+'</textarea>')+
      '<div class="ui-field"><span>Fichier MP4</span><p class="ui-muted" id="sw-v-fic">'+esc(v.fichier||'Aucun fichier')+'</p><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swVFic()">Choisir une vidéo MP4 (4 Mo max)</button></div>'+
      swField('…ou lien YouTube',swIn('sw-v-yt',v.youtube,'url','placeholder="https://youtu.be/…"'))+
      '<div class="ui-field"><span>Miniature</span><div class="sw-gal" id="sw-v-min">'+(v.miniature?swThumb(swImg(v.miniature),'big'):'')+'</div><button type="button" class="ui-btn ui-btn-ghost ui-press" onclick="swVMin()">Choisir une image</button></div>')+
    swCard(i++,'Où elle apparaît',SW_EMPL.map(function(e){var on=(v.emplacements||[]).indexOf(e[0])>=0;return '<div class="ui-switch-row"><div><b>'+e[1]+'</b></div>'+swSw('sw-v-e-'+e[0],on)+'</div>';}).join('')+
      swField('Téléphone associé','<select id="sw-v-prod">'+swOpts(tels,swId(String(v.produit||'').split('/').pop()))+'</select>'))+
    swCard(i++,'Réglages','<div class="ui-grid2">'+swField('Format','<select id="sw-v-for">'+swOpts([['9:16','Vertical 9:16'],['16:9','Horizontal 16:9'],['1:1','Carré 1:1']],v.format||'9:16')+'</select>')+swField('Ordre',swIn('sw-v-ord',v.ordre||10,'number'))+'</div>'+
      '<div class="ui-switch-row"><div><b>Publiée</b><span>Sinon elle reste en brouillon, invisible</span></div>'+swSw('sw-v-pub',v.statut==='publie')+'</div>')+
    '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" onclick="swVideoOk()">Mettre en attente de publication</button>'+
    (edit?'<button type="button" class="ui-btn ui-btn-danger ui-press" style="margin-top:10px" onclick="swVideoDel()">Supprimer la vidéo</button>':'')+'</div>';
}
function swVFic(){swChoisir('video/mp4',function(f){swFichierVideo(f,swV('sw-v-tit')||'video').then(function(n){SW.brouillon.fichier=n;document.getElementById('sw-v-fic').textContent=n;}).catch(function(e){showToast(e.message,'e');});});}
function swVMin(){swChoisir('image/*',function(f){swFichierImage(f,'miniature-'+(swV('sw-v-tit')||'video')).then(function(n){SW.brouillon.miniature=n;document.getElementById('sw-v-min').innerHTML=swThumb(swImg(n),'big');}).catch(function(e){showToast(e.message,'e');});});}
function swVideoOk(){
  var v=SW.brouillon,t=swV('sw-v-tit'),yt=swV('sw-v-yt');
  if(!t){showToast('Donne un titre à la vidéo','e');return;}
  if(!v.fichier&&!yt){showToast('Il faut un fichier MP4 ou un lien YouTube','e');return;}
  if(yt&&!/(youtu\.be\/|v=|shorts\/|embed\/)[\w-]{11}/.test(yt)){showToast('Lien YouTube non reconnu','e');return;}
  Object.assign(v,{titre:t,description:swV('sw-v-desc'),emplacements:SW_EMPL.filter(function(e){return swOn('sw-v-e-'+e[0]);}).map(function(e){return e[0];}),
    produit:swV('sw-v-prod'),youtube:yt,format:swV('sw-v-for'),ordre:parseInt(swV('sw-v-ord'),10)||10,statut:swOn('sw-v-pub')?'publie':'brouillon'});
  if(!v._f){v._f=swSlug(t)+'.json';if(SW.d.videos.some(function(x){return x._f===v._f;}))v._f=v._f.replace('.json','-'+Date.now().toString(36)+'.json');SW.d.videos.push(v);}
  else SW.d.videos[SW.d.videos.findIndex(function(x){return x._f===v._f;})]=v;
  swMettre('src/data/videos/'+v._f,v,'Vidéo '+t);showToast('Vidéo en attente de publication','s');swGo('videos');
}
function swVideoDel(){if(!confirm('Supprimer cette vidéo du site ?'))return;var j=SW.brouillon._f;SW.d.videos=SW.d.videos.filter(function(x){return x._f!==j;});SW.att['src/data/videos/'+j]={supprimer:true,quoi:'Supprimer la vidéo '+SW.brouillon.titre};swSave();swGo('videos');}

/* ---------- avis ---------- */
function swAvis(mc){
  mc.innerHTML='<div class="ui-page">'+swHead('Avis clients','Les avis affichés sur les fiches des téléphones','swGo(\'accueil\')')+'<div class="ui-list">'+
    (SW.d.avis.slice().sort(function(a,b){return (b.date||'').localeCompare(a.date||'');}).map(function(a,i){var p=swProd(swId(String(a.produit||'').split('/').pop()));
      return '<button type="button" class="ui-row ui-press ui-in" style="--i:'+i+'" onclick="swGo(\'avisf\',\''+esc(a._f)+'\')"><span class="sw-stars">'+'★★★★★'.slice(0,Number(a.note)||5)+'</span><span class="ui-row-main"><b>'+esc(a.nom)+(a.ville?' · '+esc(a.ville):'')+'</b><span class="ui-muted">'+esc(p?swNom(p):a.produit)+' — '+esc(String(a.commentaire||'').slice(0,60))+'…</span></span>'+swTag(a.statut==='masque'?'Masqué':'Publié',a.statut==='masque'?'c-muted':'c-ok')+'</button>';}).join('')||lotEmpty(SW_ICO.star,'Aucun avis','Ajoute le premier avis d\'un client.'))+
    '</div><button type="button" class="ui-btn ui-btn-primary ui-press sw-fab" onclick="swGo(\'avisf\',\'\')">'+UI_ICO.plus+'Nouvel avis</button></div>';
}
function swAvisF(mc,f){
  var a=f?JSON.parse(JSON.stringify(SW.d.avis.find(function(x){return x._f===f;})||{})):{demo:false,produit:'',nom:'',date:swAuj(),ville:'',note:'5',statut:'publie',achat_verifie:true,commentaire:'',reponse:''};
  SW.brouillon=a;var i=0,tels=SW.d.produits.map(function(p){return [swId(p._f),swNom(p)];}).sort(function(x,y){return x[1].localeCompare(y[1]);});
  mc.innerHTML='<div class="ui-page">'+swHead(f?'Modifier l\'avis':'Nouvel avis','Prénom ou initiales seulement, jamais de numéro','swGo(\'avis\')')+
    swCard(i++,'L\'avis',swField('Téléphone','<select id="sw-r-prod"><option value="">Choisir…</option>'+swOpts(tels,swId(String(a.produit||'').split('/').pop()))+'</select>')+
      '<div class="ui-grid2">'+swField('Prénom',swIn('sw-r-nom',a.nom,'text','placeholder="Ex. Awa K."'))+swField('Ville',swIn('sw-r-ville',a.ville,'text','placeholder="Ex. Cocody"'))+'</div>'+
      '<div class="ui-field"><span>Note</span><div class="sw-note" id="sw-r-note">'+[1,2,3,4,5].map(function(n){return '<button type="button" class="ui-press'+(n<=Number(a.note)?' on':'')+'" onclick="swNote('+n+')" aria-label="'+n+' étoile'+(n>1?'s':'')+'">★</button>';}).join('')+'</div></div>'+
      swField('Commentaire du client','<textarea id="sw-r-com">'+esc(a.commentaire)+'</textarea>')+swField('Date',swIn('sw-r-date',a.date,'date'))+
      '<div class="ui-switch-row"><div><b>Achat vérifié</b><span>Le client a bien acheté chez BG-MARKET</span></div>'+swSw('sw-r-ver',a.achat_verifie)+'</div>'+
      '<div class="ui-switch-row"><div><b>Afficher sur le site</b></div>'+swSw('sw-r-pub',a.statut!=='masque')+'</div>')+
    swCard(i++,'Réponse de BG-MARKET (facultatif)','<textarea id="sw-r-rep" class="sw-ta">'+esc(a.reponse||'')+'</textarea>')+
    '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" onclick="swAvisOk()">Mettre en attente de publication</button></div>';
}
function swNote(n){SW.brouillon.note=String(n);document.querySelectorAll('#sw-r-note button').forEach(function(b,k){b.classList.toggle('on',k<n);});}
function swAvisOk(){
  var a=SW.brouillon,prod=swV('sw-r-prod'),nom=swV('sw-r-nom'),com=swV('sw-r-com'),date=swV('sw-r-date');
  if(!prod||!nom||!com||!date){showToast('Téléphone, prénom, commentaire et date sont obligatoires','e');return;}
  Object.assign(a,{produit:prod,nom:nom,ville:swV('sw-r-ville'),commentaire:com,date:date,achat_verifie:swOn('sw-r-ver'),statut:swOn('sw-r-pub')?'publie':'masque',reponse:document.getElementById('sw-r-rep').value.trim()});
  if(!a.reponse)delete a.reponse;
  if(!a._f){a._f=swSlug(nom+'-'+prod+'-'+date)+'.json';SW.d.avis.push(a);}else SW.d.avis[SW.d.avis.findIndex(function(x){return x._f===a._f;})]=a;
  swMettre('src/data/avis/'+a._f,a,'Avis de '+nom);showToast('Avis en attente de publication','s');swGo('avis');
}

/* ---------- publication ---------- */
function swPublier(mc){
  var ch=Object.keys(SW.att),visibles=ch.filter(function(c){return !SW.att[c].sha;}),photos=ch.length-visibles.length;
  mc.innerHTML='<div class="ui-page">'+swHead('Publier','Tous les changements partent en une seule mise à jour du site','swGo(\'accueil\')')+
    (visibles.length?swCard(0,visibles.length+' changement'+(visibles.length>1?'s':'')+' en attente','<div class="ui-list">'+visibles.map(function(c,i){return '<div class="sw-line"><span>'+esc(SW.att[c].quoi||c)+'</span><button type="button" class="sw-x ui-press" onclick="swRetirer(\''+esc(c)+'\')" aria-label="Retirer ce changement">'+UI_ICO.x+'</button></div>';}).join('')+'</div>'+(photos?'<p class="ui-muted" style="margin-top:8px">+ '+photos+' photo'+(photos>1?'s':'')+' ou vidéo'+(photos>1?'s':'')+'</p>':''))+
      '<p class="ui-note">Le site se met à jour 2 à 5 minutes après la publication. Chaque publication utilise des crédits Netlify : regroupe tes changements.</p>'+
      '<button type="button" class="ui-btn ui-btn-primary ui-press sw-save" id="sw-go" onclick="swEnvoyer()">Publier (1 seule mise à jour)</button>'+
      '<button type="button" class="ui-btn ui-btn-ghost ui-press" style="margin-top:10px" onclick="swToutAnnuler()">Tout annuler</button>'
      :lotEmpty(SW_ICO.up,'Rien en attente','Tes changements apparaîtront ici avant d\'être publiés.'))+'</div>';
}
function swRetirer(c){delete SW.att[c];swSave();SW.d=null;SW.ved=null;showToast('Changement retiré','s');swGo('publier');}
function swToutAnnuler(){if(!confirm('Annuler tous les changements en attente ?'))return;SW.att={};swSave();SW.d=null;SW.ved=null;swGo('accueil');}
function swEnvoyer(){
  var b=document.getElementById('sw-go'),ch=Object.keys(SW.att);if(!ch.length)return;
  var quoi=ch.filter(function(c){return !SW.att[c].sha;}).map(function(c){return SW.att[c].quoi;});
  b.disabled=true;b.textContent='Publication…';
  swReq('contenu',{method:'POST',body:JSON.stringify({action:'publier',message:quoi.slice(0,3).join(', ')+(quoi.length>3?' et '+(quoi.length-3)+' autre(s)':''),
    fichiers:ch.map(function(c){var a=SW.att[c];return a.supprimer?{chemin:c,supprimer:true}:a.sha?{chemin:c,sha:a.sha}:{chemin:c,texte:a.texte};})})})
    .then(function(){SW.att={};swSave();SW.d=null;SW.ved=null;showToast('Publié ✅ Le site se met à jour dans 2 à 5 minutes','s');swGo('accueil');})
    .catch(function(e){b.disabled=false;b.textContent='Publier (1 seule mise à jour)';showToast(e.message,'e');});
}

/* ---------- styles (reprend le verre, les animations et les couleurs de l'appli) ---------- */
(function(){var s=document.createElement('style');s.textContent=
'.sw-pub{position:relative;width:46px;height:46px;border-radius:15px;border:1px solid var(--line-strong);background:var(--surface-2);color:var(--text);display:grid;place-items:center;cursor:pointer;flex-shrink:0}'+
'.sw-pub svg{width:22px;height:22px}.sw-att-n{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:99px;background:var(--orange);color:var(--on-orange);font-size:11px;font-weight:800;display:grid;place-items:center;animation:badgePop .4s cubic-bezier(.3,1.4,.5,1)}'+
'.sw-wait{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;padding:14px 16px;margin-bottom:12px;border-radius:18px;border:1px solid var(--orange);background:var(--orange-soft);color:var(--text);font-family:var(--font);text-align:left;cursor:pointer}'+
'.sw-wait b{font-size:15px}.sw-wait span{font-size:13px;color:var(--orange-ink);font-weight:600}'+
'.sw-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px}.sw-kl{font-size:12px;color:var(--muted);font-weight:600}.sw-kv{font-size:clamp(18px,5.4vw,26px);font-weight:800;font-variant-numeric:tabular-nums;animation:countUp .5s cubic-bezier(.2,.8,.2,1) both}'+
'.sw-tiles{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.sw-tile{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin:0!important;text-align:left;font-family:var(--font);color:var(--text);cursor:pointer}'+
'.sw-tile b{font-size:15px}.sw-tile>span:last-child{font-size:12px;color:var(--muted);font-weight:600}'+
'@media(min-width:900px){.sw-tiles{grid-template-columns:repeat(4,1fr)}}'+
'.sw-ct{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}.sw-ct h2{font-size:16px;font-weight:800;margin:0}.sw-tag{margin-top:0!important;flex-shrink:0}'+
'.sw-tag.c-muted{background:var(--surface-2);color:var(--muted)}.sw-tag.c-ok{background:var(--ok-soft);color:var(--ok)}'+
'.sw-th{width:48px;height:48px;border-radius:13px;background:var(--surface-2);display:grid;place-items:center;flex-shrink:0;overflow:hidden;color:var(--muted)}.sw-th img{width:100%;height:100%;object-fit:contain}.sw-th svg{width:20px;height:20px}'+
'.sw-th.big{width:72px;height:72px;border-radius:18px}'+
'.sw-hero{display:flex;align-items:center;gap:14px;margin-bottom:14px}.sw-hero b{display:block;font-size:18px}'+
'.sw-week{height:150px!important;margin-top:8px}.sw-week .h-bar em{font-style:normal;font-size:11px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}'+
'.sw-bar{margin-bottom:12px}.sw-bl{display:flex;justify-content:space-between;gap:12px;font-size:13px;margin-bottom:6px}.sw-bl b{color:var(--muted);font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}'+
'.sw-bar i{display:block;height:8px;border-radius:99px;background:var(--turq);opacity:.55;transform-origin:left;transform:scaleX(0);width:calc(var(--w)*100%);animation:swGrow .7s cubic-bezier(.2,.8,.2,1) forwards;animation-delay:var(--d)}'+
'.sw-bar i.prem{background:var(--orange);opacity:1}@keyframes swGrow{to{transform:scaleX(1)}}'+
'.sw-line{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px}.sw-line b{font-variant-numeric:tabular-nums;white-space:nowrap}'+
'.sw-tot{border-bottom:0;margin-bottom:12px}.sw-tot b{color:var(--orange-ink);font-size:16px}'+
'.sw-chips{margin:12px 0}.sw-fab{position:sticky;bottom:calc(84px + env(safe-area-inset-bottom));margin-top:14px;z-index:5;box-shadow:0 12px 30px -10px var(--orange)}'+
'.sw-save{margin-top:6px;position:sticky;bottom:calc(84px + env(safe-area-inset-bottom));z-index:5}'+
'@media(min-width:1100px){.sw-fab,.sw-save{bottom:16px}}'+
'.sw-step{display:grid;grid-template-columns:50px 1fr 50px;gap:8px}.sw-step button{height:50px;border-radius:14px;border:1px solid var(--line-strong);background:var(--surface-2);color:var(--text);font-size:22px;font-weight:700;cursor:pointer}.sw-step input{text-align:center;font-size:18px!important;font-weight:800}'+
'.sw-dot{width:18px;height:18px;border-radius:50%;border:1px solid var(--line-strong);flex-shrink:0;margin-right:10px}'+
'.sw-gal{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.sw-ph{position:relative}.sw-ph .sw-th{width:64px;height:64px}'+
'.sw-ph button{position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:0;background:var(--danger);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}.sw-ph button svg{width:12px;height:12px}'+
'.sw-ph-add{width:64px;height:64px;border-radius:13px;border:1.5px dashed var(--line-strong);background:none;color:var(--muted);display:grid;place-items:center;cursor:pointer}.sw-ph-add svg{width:22px;height:22px}'+
'.sw-ved{display:flex;align-items:center;gap:8px;padding:8px;border-radius:16px;background:var(--surface-2);margin-bottom:8px}.sw-ved b{flex:1;font-size:14px;line-height:1.3;min-width:0}'+
'.sw-ved>button{width:40px;height:44px;border-radius:12px;border:0;background:none;color:var(--muted);display:grid;place-items:center;cursor:pointer;flex-shrink:0}.sw-ved>button svg{width:18px;height:18px}.sw-ved>button:disabled{opacity:.25}'+
'.sw-num{width:26px;height:26px;border-radius:9px;background:var(--orange);color:var(--on-orange);font-size:13px;font-weight:800;display:grid;place-items:center;flex-shrink:0}.sw-ved .sw-th{width:40px;height:40px}'+
'.sw-pick{margin:10px 0;padding:10px;border-radius:16px;border:1px solid var(--line-strong)}.sw-banimg{width:100%;border-radius:12px;margin-bottom:10px;display:block}'+
'.sw-note{display:flex;gap:6px}.sw-note button{width:48px;height:48px;border-radius:13px;border:1px solid var(--line-strong);background:var(--field);color:var(--muted);font-size:22px;cursor:pointer;transition:transform .16s,color .2s}.sw-note button.on{color:var(--warn);border-color:var(--warn)}'+
'.sw-stars{color:var(--warn);font-size:13px;letter-spacing:1px;width:72px;flex-shrink:0}'+
'#app-page .sw-ta{width:100%;min-height:90px;padding:12px 14px;border-radius:14px;border:1px solid var(--line-strong);background:var(--field);color:var(--text);font-family:var(--font);font-size:15px;line-height:1.5}'+
'.sw-x{width:36px;height:36px;border-radius:10px;border:0;background:var(--surface-2);color:var(--muted);display:grid;place-items:center;cursor:pointer;flex-shrink:0}.sw-x svg{width:14px;height:14px}'+
'@media (prefers-reduced-motion:reduce){.sw-bar i{animation:none;transform:none}.sw-kv{animation:none}}';
document.head.appendChild(s);})();
