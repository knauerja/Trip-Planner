// Trip Planner: the screens and what happens when you tap things.
// Ported from the claude.ai prototype (reference.html).
// Money math lives in money.js. Saving and loading lives in store.js.
// The ?v=__VERSION__ on imports is replaced with the release number when GitHub
// publishes the site (.github/workflows/deploy.yml), so phones never mix old and new files.
import { settle, houseCalc as houseMath, payUrls, PART_NAMES, r2, expensesFor } from './money.js?v=__VERSION__';
import * as backend from './store.js?v=__VERSION__';

// The name people see for the app. Also set in index.html (title, home-screen label, link preview)
// and manifest.webmanifest. The project itself is "Trip Planner" (see README).
const APP_NAME='Beach Week';
/* Type of trip: changes the banner picture and the colors. No theme saved means Beach. */
const THEMES=[['beach','Beach'],['winter','Winter cabin'],['summer','Summer cabin / camping'],['city','City']];
const THEME_IDS=THEMES.map(t=>t[0]);
const themeOf=s=>THEME_IDS.includes(s?.theme)?s.theme:'beach';
const themeOptions=cur=>THEMES.map(([v,l])=>`<option value="${v}"${v===cur?' selected':''}>${l}</option>`).join('');
/* How the group eats dinner. 'cook' (the default): each night has makers who cook at the house.
   'out': each night is a restaurant plan (place, time, link, who booked it), and Groceries
   leaves the tab bar. 'mix': each night can be either; the dinner's Edit form has a switch. */
const MEALS=[['cook','Mostly cooking in'],['out','Mostly eating out'],['mix','A mix of both']];
const mealsOf=s=>['out','mix'].includes(s?.meals)?s.meals:'cook';
const mealsPicker=(id,cur)=>`<label>How are you eating dinner? <span class="hint">cooking in, eating out, or both</span><select id="${id}">${MEALS.map(([v,l])=>`<option value="${v}"${v===cur?' selected':''}>${l}</option>`).join('')}</select></label>`;
/* Who splits costs: 'household' (the default: a couple or family pays together) or 'person'
   (everyone pays their own way, like four friends on a weekend). Same math either way; it
   changes the words ("Which household are you?" or "Who are you?") and, for people, skips
   the adults and kids questions since each one is a single adult. */
const byPerson=()=>S.settings?.splitBy==='person';
const HH=(household,person)=>byPerson()?person:household;
const splitPicker=(id,cur)=>`<label>Splitting costs by<select id="${id}"><option value="household"${cur!=='person'?' selected':''}>Households: each couple or family pays together</option><option value="person"${cur==='person'?' selected':''}>Person: everyone pays their own way</option></select></label>`;
/* Where the group is staying. Only changes words: "House info" or "Hotel info", the Money
   tab for the lodging cost, the door code label, and so on. 'house' is the default. */
const STAYS={
  house:{label:'A rental (house, apartment, condo)',noun:'House',lower:'house',field:'House',name:'House or rental name',item:'House rental',
    code:'Door code',codePh:'Door or lockbox code',notes:'house rules, trash day, checkout chores'},
  hotel:{label:'A hotel',noun:'Hotel',lower:'hotel',field:'Hotel',name:'Hotel name',item:'Hotel',
    code:'Room number',codePh:'e.g. 412',notes:'parking, breakfast hours, front desk number'},
  friends:{label:'With friends or family',noun:'Place',lower:'place',field:'Staying with',name:"e.g. Aunt Sue's",item:'Place to stay',
    code:'Door code',codePh:'Door or garage code',notes:'house rules, parking, anything the hosts asked'},
};
const stayOf=s=>STAYS[s?.stay]?s.stay:'house';
const ST=()=>STAYS[stayOf(S.settings)];
const stayPicker=(id,cur)=>`<label>Where are you staying?<select id="${id}" data-stay="1">${Object.entries(STAYS).map(([v,x])=>`<option value="${v}"${v===cur?' selected':''}>${x.label}</option>`).join('')}</select></label>`;
const themePicker=(id,cur)=>`<label>Type of trip <span class="hint">changes the banner picture and colors</span><select id="${id}">${themeOptions(cur)}</select></label>`;
// The browser bar color on phones follows the banner's sky.
const THEME_BAR={beach:['#0e6e6e','#0e6e6e'],winter:['#c9dcea','#0f2236'],summer:['#7a3f2c','#2c2030'],city:['#2c6cbd','#12142a']};
function applyTheme(t){
  t=THEME_IDS.includes(t)?t:'beach';
  if(t==='beach')delete document.body.dataset.theme;else document.body.dataset.theme=t;
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=THEME_BAR[t][matchMedia('(prefers-color-scheme: dark)').matches?1:0];
}
import { SECTIONS, SECTION_KEYS, guessSection, guessPackGroup, normalizeItem, sectionLabel } from './grocery.js?v=__VERSION__';
import { tallyDates, rankDates, scorePlace, rankPlaces, travelFor, isRidingWith, ridersFor, groupTrips } from './plan.js?v=__VERSION__';
import { tripRecap } from './recap.js?v=__VERSION__';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const today=()=>{const d=new Date();return iso(d)};
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const pd=s=>{const[y,m,d]=String(s||'').split('-').map(Number);return y&&m&&d?new Date(y,m-1,d):null};
const fmtDate=s=>{const d=pd(s);return d?(d.getMonth()+1)+'/'+d.getDate():''};
const WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const fmtDay=s=>{const d=pd(s);return d?WD[d.getDay()].slice(0,3)+' '+(d.getMonth()+1)+'/'+d.getDate():''};
const fmtTime=t=>{if(!t)return'';const[h,m]=String(t).split(':').map(Number);if(isNaN(h))return esc(t);return((h%12)||12)+':'+String(m||0).padStart(2,'0')+(h<12?' AM':' PM')};
const COLORS=['#2a7fd4','#2e9e5b','#e08a1e','#8a5cd6','#14a3a3','#d64f8a','#7a8a2e','#c0392b'];
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const parseAmt=v=>{const n=Number(String(v).replace(/[$,\s]/g,''));return isFinite(n)&&n>0?r2(n):null};

let readOnly=false,view='mine',editing=null,draft=null,nextDraft=null,method='purchase',editDay=null,editArr=null,armed=null,pending=false;
const practice=backend.mode==='practice';
const blankS=()=>({settings:null,expenses:[],payments:[],dinners:[],items:[],travel:[],food:[],ideas:[],places:[],dateOpts:[],profiles:[],ready:false,stale:false,missing:false});
let S=blankS();
let trip='';            // the open trip's secret; '' on the home page
let closeTrip=()=>{};
let me='';              // which household this device belongs to, remembered per trip
const meKey=()=>'tp:me:'+trip,qKey=()=>'tp:qdone:'+trip,pinKey=()=>'tp:pin:'+trip;
let pinState='none';      // 'none' (no PIN), 'ok' (this device has it), or 'missing'/'wrong'/'locked' (view only)

const households=()=>(S.settings&&Array.isArray(S.settings.households)?S.settings.households:[]).filter(c=>c&&c.id);
const nameOf=id=>id==='all'?'Everyone':id==='takeout'?'Takeout':(households().find(c=>c.id===id)||{}).name||'(removed)';
const colorOf=id=>{const i=households().findIndex(c=>c.id===id);return COLORS[(i<0?0:i)%COLORS.length]};
const dotOf=id=>id==='all'||id==='takeout'?'':`<span class="dot" style="--c:${colorOf(id)}"></span>`;
const chipOf=id=>`<span class="chip">${dotOf(id)}${esc(nameOf(id))}</span>`;
/** A packing item the whole group sees. Household-only items (kind 'personal') and groceries are not. */
const isShared=x=>x.kind!=='grocery'&&x.kind!=='personal';
const whoArr=x=>Array.isArray(x.who)?x.who.filter(Boolean):x.who?[x.who]:[];
function tripDays(){const a=pd(S.settings?.start),b=pd(S.settings?.end);if(!a||!b||b<a)return[];const out=[];for(let d=new Date(a);d<=b&&out.length<31;d.setDate(d.getDate()+1))out.push(iso(d));return out}
const band=(title,c,sub)=>`<div class="band" style="--c:var(--${c});--d:var(--${c}D)"><h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>`;
const optsHouseholds=(sel,extra)=>(extra||'')+households().map(c=>`<option value="${esc(c.id)}" ${sel===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
const houseExp=()=>S.expenses.find(e=>e.house);
const profOf=id=>S.profiles.find(p=>p.id===id)||{};
const PAY=[['venmo','Venmo','@username'],['cashapp','Cash App','$cashtag'],['paypal','PayPal','paypal.me name'],['zelle','Zelle','phone or email'],['apple','Apple Cash','phone number']];
function payLinks(to,amt,note){
  const p=profOf(to).pay||{};
  const out=payUrls(p,amt,note).map(u=>`<a class="paybtn ${esc(u.kind)}" href="${esc(u.url)}" target="_blank" rel="noopener">${u.label}</a>`);
  for(const[k,label] of [['zelle','Zelle'],['apple','Apple Cash']]){const t=String(p[k]||'').trim();if(t)out.push(`<button class="paybtn" data-act="copy" data-v="${esc(t)}">${label}: ${esc(t)} · Copy</button>`)}
  return out.length?`<div class="paylinks">${out.join('')}</div>`:`<div class="hint">${esc(nameOf(to))} hasn't added a way to get paid yet.</div>`;
}
/* ---------- "Did you send it?" ----------
   Tapping a pay button (or copying a Zelle/Apple Cash number) remembers which payment it was.
   When the person comes back to Beach Week, it asks whether they sent it, so one tap records it.
   Nothing is marked paid without a yes: the app can't see inside Venmo, Cash App or PayPal. */
let sentAsk=null;
document.addEventListener('click',ev=>{
  const b=ev.target.closest('.paybtn');if(!b||readOnly||!trip)return;
  const box=b.closest('.why,.mcard'),m=box&&box.querySelector('[data-act=markpaid],[data-act=hpay]');if(!m)return;
  const d=m.dataset,house=d.act==='hpay',to=house?houseExp()?.paidBy:d.t;if(!to)return;
  sentAsk={trip,house,from:house?d.c:d.f,to,amt:Number(d.a),at:Date.now()};
});
function askIfSent(){
  const q=sentAsk;if(!q||document.visibilityState!=='visible')return;
  if(q.trip!==trip||Date.now()-q.at>3*3600e3){sentAsk=null;return}   // a different trip, or hours later
  if(Date.now()-q.at<1500)return;                                       // they haven't actually left yet
  sentAsk=null;
  let t=$('#sentask');
  if(!t){document.body.insertAdjacentHTML('beforeend','<div id="sentask" class="sentask" role="dialog" aria-live="polite"></div>');t=$('#sentask')}
  t.innerHTML=`<p>Did you send <b>${money(q.amt)}</b> to <b>${esc(nameOf(q.to))}</b>?</p><div class="bar" style="margin:0"><button type="button" class="b" data-sent="yes">Yes, mark as paid</button><button type="button" class="b ghost" data-sent="no">Not yet</button></div>`;
  t.classList.add('show');
  t.onclick=async e=>{const a=e.target.closest('[data-sent]');if(!a)return;t.classList.remove('show');
    if(a.dataset.sent!=='yes')return;
    const id=newId();
    try{await store.put('payments',id,{from:q.from,to:q.to,amount:q.amt,date:today(),note:q.house?ST().noun:'Settled up',...(q.house?{house:true}:{}),createdAt:Date.now()});
      showUndo(`Marked ${money(q.amt)} to ${nameOf(q.to)} as paid`,async()=>{await store.del('payments',id);render()})}
    catch(err){alertNote('That didn\'t save. Tap "Mark as paid" to try again.')}};
}
document.addEventListener('visibilitychange',askIfSent);
window.addEventListener('focus',askIfSent);
const crewOf=id=>{if(byPerson())return{ad:1,kd:0};const p=profOf(id);return{ad:Number(p.adults)||0,kd:Number(p.kids)||0}};
function headcount(){let ad=0,kd=0,known=0;households().forEach(c=>{const x=crewOf(c.id);if(x.ad||x.kd)known++;ad+=x.ad;kd+=x.kd});return{ad,kd,known}}
function needsList(){return households().map(c=>({c,n:String(profOf(c.id).needs||'').trim()})).filter(x=>x.n)}
const ids=()=>households().map(c=>c.id);
/** Who owes who, leaving out the house. */
const calcEx=()=>settle(ids(),S.expenses,S.payments);
/** Total of every expense that has a payer and shares, house included. */
const expTotal=()=>S.expenses.filter(e=>ids().includes(e.paidBy)&&ids().some(i=>Number((e.shares||{})[i])>0)).reduce((s,e)=>s+(Number(e.amount)||0),0);

function banner(){
  let h=updateNote();
  if(practice)h+='<div class="note">Practice mode: this trip is saved only in this browser on this device. Nobody else can see it yet.</div>';
  if(readOnly)h+=`<div class="note"><b>View only.</b> ${pinState==='locked'?'Too many wrong PINs. Try again in 15 minutes.':'This trip has an edit PIN. Enter it to make changes and see the '+ST().lower+' info.'}${pinState==='locked'?'':'<form id="pinf" class="add" style="grid-template-columns:minmax(0,1fr) auto;margin:8px 0 0"><input id="pinIn" type="password" inputmode="numeric" autocomplete="off" placeholder="Edit PIN" aria-label="Edit PIN" required><button class="b small" type="submit">Unlock</button></form>'}</div>`;
  if(S.stale)h+='<div class="note warn">Can\'t reach the shared trip right now. What you see may be out of date.</div>';
  return h;
}
const meBar=()=>readOnly?'':`<div class="me${me?'':' pickme'}"><label for="meSel" style="display:inline">${HH("I'm with","I'm")}</label><select id="meSel"><option value="">${HH('Pick your household','Pick your name')}</option>${optsHouseholds(me)}</select></div>`;


/* ---------- Home (crew form and house info, used below) ---------- */
let editCrew=false;
function crewForm(p){const pay=p.pay||{};return`<form class="box" id="crewf"><h3>${HH('Your crew','About you')}</h3>${byPerson()?'<input type="hidden" id="cAd" value="1"><input type="hidden" id="cKd" value="0"><input type="hidden" id="cAges" value="">':`<div class="two"><label>Adults<input id="cAd" type="number" min="0" max="20" inputmode="numeric" value="${esc(p.adults??2)}"></label><label>Kids<input id="cKd" type="number" min="0" max="20" inputmode="numeric" value="${esc(p.kids??0)}"></label></div><label>Kids' ages <span class="hint">optional, helps with tickets, cribs and car seats</span><input id="cAges" placeholder="e.g. 3, 7" value="${esc(p.ages||'')}"></label>`}<label>Food needs <span class="hint">allergies or things you don't eat, so whoever plans meals knows</span><input id="cNeeds" placeholder="Allergies or diets, if any" value="${esc(p.needs||'')}"></label><h3 style="margin-top:6px">How you like to get paid</h3><p class="hint" style="margin:-6px 0 0">Fill in any you use. Venmo, Cash App and PayPal get a button with the amount filled in.</p><div class="two">${PAY.map(([k,l,ph])=>`<label>${l}<input id="pay_${k}" value="${esc(pay[k]||'')}" placeholder="${ph}"></label>`).join('')}</div><div class="bar" style="margin:0"><button class="b small" type="submit">Save</button><button type="button" class="b ghost small" data-act="cancelcrew">Cancel</button></div></form>`}
/** Text with any https:// web addresses turned into links. Everything else stays plain text.
    The link shows a short label ("vrbo.com/4892235") and opens in a new tab. */
function linkify(text){
  return String(text||'').split(/(https:\/\/[^\s<>"']+)/).map((part,i)=>{
    if(i%2===0)return esc(part);
    const url=part.replace(/[.,;:!?)]+$/,''),tail=part.slice(url.length);
    const label=url.replace(/^https:\/\/(www\.)?/,'').replace(/[?#].*$/,'').replace(/\/$/,'');
    return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label.length>40?label.slice(0,38)+'…':label)}</a>${esc(tail)}`;
  }).join('');
}
function houseInfoHtml(){if(readOnly&&pinState!=='none')return'<p class="empty">'+ST().noun+' info is hidden until you enter the edit PIN.</p>';const hi=S.settings?.houseInfo||{},s0=S.settings||{};const rows=[];
  const add=(k,v,copy,links)=>{if(String(v||'').trim())rows.push(`<dt>${k}</dt><dd${links?' class="notes"':''}>${links?linkify(v):esc(v)}${copy?`<button class="copy" data-act="copy" data-v="${esc(v)}">Copy</button>`:''}</dd>`)};
  add('Address',s0.address,true);add('Check-in',hi.checkin);add('Checkout',hi.checkout);add(ST().code,hi.code);add('Wifi',hi.wifi);add('Wifi password',hi.wifiPw,true);add('Parking',hi.parking);add('Good to know',hi.notes,false,true);
  return rows.length?`<div class="mcard"><dl class="kv">${rows.join('')}</dl></div>`:`<p class="empty">No ${ST().lower} info yet.${readOnly?'':' <a href="#setup">Add it in Trip setup</a>.'}</p>`}
/* ---------- Home: changes with the calendar ----------
   Before the trip: "Getting ready"  (countdown, your to-dos, what the group still needs)
   During the trip: "Today"          (door code and wifi, tonight's dinner, today's plans, groceries)
   After the trip:  "That's a wrap"  (trip recap, then who owes what)
   Each part is its own small function, so it's easy to move things around. */

/** 'before', 'during' or 'after' the trip, from its dates. */
function tripPhase(){
  const s=S.settings||{},t=today();
  if(!s.start||t<s.start)return 'before';
  if(s.end&&t>s.end)return 'after';
  return 'during';
}
const daysBetween=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
/** Day 1 is check-in day. */
const dayNum=ds=>daysBetween(S.settings?.start,ds)+1;
const dinnerOf=d=>S.dinners.find(x=>x.id===d)||{};
/* Carpools: a household's travel can be mode 'ride' with rideWith = the household they ride
   with. Their times then follow that household's, so a change is made once. One level only:
   riding with someone who is themselves riding falls back to the rider's own (empty) times. */
const ownTravel=id=>S.travel.find(x=>x.id===id)||{id};
// The rules live in js/plan.js (tested); these just pass in this trip's data.
const travelOf=id=>travelFor(id,S.travel,ids());
const isRiding=id=>isRidingWith(id,S.travel,ids());
const ridersOf=id=>ridersFor(id,S.travel,ids());
/** "Getting in around 4:00 PM: Zac & Kara + Collin & Amy (carpooling)" lines for one day. */
function travelLines(ds){const comings=[],goings=[];
  for(const c of households()){if(isRiding(c.id))continue;const a=travelOf(c.id),fly=a.mode==='fly',rs=ridersOf(c.id);
    const who=esc([c.id,...rs].map(nameOf).join(' + '))+(rs.length?(fly?' (flying together)':' (carpooling)'):'');
    if(a.arriveDate===ds)comings.push(`${fly?'Landing':'Getting in'}${a.arriveTime?' around '+fmtTime(a.arriveTime):''}: ${who}`);
    if(a.departDate===ds)goings.push(`${fly?'Flying out':'Heading home'}${a.departTime?' around '+fmtTime(a.departTime):''}: ${who}`)}
  return{comings,goings}}
const rideOpts=(self,sel)=>households().filter(c=>c.id!==self&&ownTravel(c.id).mode!=='ride').map(c=>`<option value="${esc(c.id)}"${c.id===sel?' selected':''}>${esc(c.name)}</option>`).join('');
/** Is this night a dinner out? Each night can say so; otherwise the trip's setting decides. */
const isOut=r=>r.out!=null?!!r.out:mealsOf(S.settings)==='out';
/** Cooking nights nobody has signed up to make. Dinners out never "need makers". */
const openNights=()=>tripDays().slice(0,-1).filter(d=>{const r=dinnerOf(d);return !isOut(r)&&!r.chef});
/** A map search for the restaurant, near the house when the address is known. */
const mapUrl=place=>{const a=S.settings?.address||'';return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(place+(a?' near '+a:''))};
/** The links under a dinner out: map, and the reservation or menu link if there is one. */
const outLinks=r=>{const l=[];if(r.place)l.push(`<a href="${esc(mapUrl(r.place))}" target="_blank" rel="noopener">Map</a>`);if(String(r.link||'').startsWith('https://'))l.push(`<a href="${esc(r.link)}" target="_blank" rel="noopener">Reservation or menu</a>`);return l.join(' · ')};
/* Trips that mostly eat out also plan breakfast and lunch, on every day including checkout
   day. Kept on the day's dinner record as slots: {breakfast:{place,time,link,booked}, lunch:{...}}. */
const MEAL_SLOTS=[['breakfast','Breakfast'],['lunch','Lunch']];
const slotOf=(d,k)=>(dinnerOf(d).slots||{})[k]||{};
let editSlot=null;  // {d, k} while a breakfast or lunch Edit form is open
const bookedLine=r=>r.booked?`<div class="chips"><span class="m">Booked by</span> ${chipOf(r.booked)}</div>`:r.place?'<div class="m">Not booked yet</div>':'';
const plural=(n,one,many)=>n===1?one:(many||one+'s');
const card=(inner,extra='')=>`<div class="mcard"${extra}>${inner}</div>`;
const sec=(title,link,label)=>`<div class="sec"><h2>${title}</h2>${link?`<a href="${link}">${label}</a>`:''}</div>`;

function homeHeader(phase){
  const s=S.settings||{},t=today(),who=me?esc(nameOf(me)):'',notYou=me?' <a href="#mine" data-act="switchme">Not you?</a>':'';
  if(phase==='before'){
    const n=s.start?daysBetween(t,s.start):null;
    const title=n==null?'Getting ready':n===1?'Tomorrow!':`${n} days to go`;
    return band(title,'grn',`${who?who+': h':'H'}ere's what's left before the trip.${notYou}`);
  }
  if(phase==='during'){
    const n=daysBetween(s.start,t)+1,total=tripDays().length;
    return band(`Today, ${WD[pd(t).getDay()]}`,'grn',`Day ${n} of ${total}${who?' · '+who:''}.${notYou}`);
  }
  return band("That's a wrap",'grn',`Thanks for a great trip${who?', '+who:''}. Here's the recap and where the money stands.${notYou}`);
}

function householdPicker(){
  // Shown first and in coral until someone picks, since most of the app depends on it.
  return `<div class="mcard pickme"><span class="starthere">Start here</span><div class="t">${HH('Which household are you?','Who are you?')}</div><div class="pickrow">${households().map(c=>`<button class="b small" data-act="pickme" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div><div class="hint">Tap yours. It's remembered on this device, so your to-dos and money show up.</div></div>`;
}

/** Money cards for this household: house installment, trip expenses, and money coming to them.
    showEven: also say "You're all square" when there's nothing. */
function moneyCards(showEven){
  let h='',any=false;const trip=S.settings?.name||'Trip',H=houseCalc();
  if(H&&H.host!==me){
    const r=H.rows.find(x=>x.c.id===me);
    if(r){const k=r.inst.findIndex(x=>x.owed>0.005);
      if(k>=0){any=true;const d=H.dates[k],late=d&&d<today();
        h+=card(`<div class="m">${ST().noun} · ${esc(H.names[k])}${d?` · ${late?'was due':'due'} ${fmtDay(d)}`:''}</div><div class="big ${late?'neg':''}">${money(r.inst[k].owed)} to ${esc(nameOf(H.host))}</div>${payLinks(H.host,r.inst[k].owed,trip+' '+ST().lower)}${readOnly?'':`<button class="b ghost small" data-act="hpay" data-c="${esc(me)}" data-a="${r.inst[k].owed}" style="margin-top:8px">Mark as paid</button>`}`);
      }else if(showEven)h+=card('<div class="m">'+ST().noun+'</div><div class="t pos">Paid in full</div>');}
  }
  if(H&&H.host===me){const left=H.rows.filter(r=>!r.isHost).reduce((s,r)=>s+Math.max(0,r.rem),0);
    if(left>0.005||showEven){any=true;h+=card(`<div class="m">${ST().noun} · you booked it</div><div class="big">${left>0.005?money(left)+' still coming back to you':'Everyone has paid you back'}</div><a href="#house">See who's paid</a>`)}}
  const k=calcEx(),list=method==='purchase'?k.pairs:k.fewest;
  for(const x of list.filter(x=>x.from===me)){any=true;
    h+=card(`<div class="m">Trip expenses</div><div class="big neg">${money(x.amt)} to ${esc(nameOf(x.to))}</div>${payLinks(x.to,x.amt,trip+' expenses')}${readOnly?'':`<button class="b ghost small" data-act="markpaid" data-f="${esc(me)}" data-t="${esc(x.to)}" data-a="${x.amt}" style="margin-top:8px">Mark as paid</button>`}`)}
  const owedMe=list.filter(x=>x.to===me);
  if(owedMe.length){any=true;h+=card(`<div class="m">Coming to you</div>${owedMe.map(x=>`<div class="t">${esc(nameOf(x.from))} owes you <span class="pos">${money(x.amt)}</span></div>`).join('')}`)}
  if(!any&&showEven)h+=card('<div class="t pos">You\'re all square.</div>');
  return h;
}

/** Before the trip: things only this household can do. */
function yourTodos(){
  if(readOnly)return '';
  const p=profOf(me),a=travelOf(me),pay=p.pay||{};
  const todo=(text,button)=>card(`<div class="t">${text}</div><div class="bar" style="margin:8px 0 0">${button}</div>`);
  let h=moneyCards(false);
  if(!byPerson()&&p.adults==null&&p.kids==null)h+=todo(`Say who's coming, and any food needs, so ${mealsOf(S.settings)==='out'?'reservations fit everyone':'the cooks can plan'}.`,'<button class="b small" data-act="editcrew">Fill it in</button>');
  // Travel waits until the trip has dates.
  if(!a.arriveDate&&tripDays().length)h+=todo('Add when you\'re getting in, so everyone knows when to expect you.',`<button class="b small" data-act="gotravel">Add travel</button>`);
  if(!PAY.some(([k])=>String(pay[k]||'').trim()))h+=todo('Add how you like to get paid, so people can pay you back in one tap.','<button class="b small" data-act="editcrew">Add it</button>');
  return h?sec('Your to-dos')+h:sec('Your to-dos')+card('<div class="t pos">You\'re all set for now.</div>');
}

/** Before the trip: things anyone in the group can pick up. */
function groupNeeds(){
  let h='';
  const nights=openNights();
  if(nights.length)h+=card(`<div class="m" style="margin-bottom:4px">${nights.length} ${plural(nights.length,'dinner')} still ${plural(nights.length,'needs','need')} makers</div>${nights.map(d=>`<div class="row" style="padding:6px 0"><div class="t">${fmtDay(d)}</div><div class="a">${readOnly||!me?'':`<button class="b small" data-act="makeit" data-d="${esc(d)}">${HH("We'll make it","I'll make it")}</button>`}</div></div>`).join('')}`);
  const open=S.items.filter(x=>isShared(x)&&!whoArr(x).length).sort(byCreated);
  if(open.length)h+=card(`<div class="m" style="margin-bottom:4px">${open.length} packing ${plural(open.length,'item')} nobody's bringing yet</div>${open.slice(0,5).map(x=>`<div class="row" style="padding:6px 0"><div class="t">${esc(x.item)}</div><div class="a">${readOnly||!me?'':`<button class="b small" data-act="claim" data-id="${esc(x.id)}">I'll bring it</button>`}</div></div>`).join('')}${open.length>5?`<a href="#packing" data-act="goneeds">See all ${open.length}</a>`:''}`);
  const noTravel=households().filter(c=>c.id!==me&&!travelOf(c.id).arriveDate);
  if(noTravel.length&&tripDays().length)h+=card(`<div class="m">Still need to add travel</div><div class="t">${noTravel.map(c=>esc(c.name)).join(', ')}</div>`);
  return h?sec('The group still needs','#packing','Packing list').replace('<a href="#packing">','<a href="#packing" data-act="goneeds">')+h:'';
}

/** Before the trip: a short summary of what this household signed up for. */
function yourPlans(){
  const hc=headcount(),needs=needsList(),a=travelOf(me),drive=(a.via||a.mode||'drive')==='drive';
  const nights=tripDays().filter(d=>{const r=dinnerOf(d);return !isOut(r)&&r.chef===me});
  const bringing=S.items.filter(x=>isShared(x)&&whoArr(x).includes(me)).sort(byCreated);
  const everyone=S.items.filter(x=>isShared(x)&&whoArr(x).includes('all')).map(x=>x.item);
  let h=sec('What you signed up for');
  for(const d of nights){const r=dinnerOf(d);
    h+=card(`<div class="m">Dinner · ${fmtDay(d)}</div><div class="t">${r.dinner?esc(r.dinner):'Menu not set yet'}</div>${hc.ad||hc.kd?`<div class="m">For about ${hc.ad} ${plural(hc.ad,'adult')}${hc.kd?` and ${hc.kd} ${plural(hc.kd,'kid')}`:''}</div>`:''}${needs.length?`<div class="m">Food needs: ${needs.map(x=>esc(x.c.name)+': '+esc(x.n)).join('; ')}</div>`:''}`)}
  for(const d of tripDays()){
    const r=dinnerOf(d),booked=[];
    if(mealsOf(S.settings)==='out')for(const[k,l] of MEAL_SLOTS){const x=slotOf(d,k);if(x.booked===me)booked.push([l,x])}
    if(isOut(r)&&r.booked===me)booked.push(['Dinner out',r]);
    for(const[l,x] of booked)h+=card(`<div class="m">${l} · ${fmtDay(d)} · you booked it</div><div class="t">${esc(x.place||'Restaurant not picked yet')}${x.time?', '+fmtTime(x.time):''}</div>`)}
  if(!nights.length&&mealsOf(S.settings)!=='out'&&tripDays().length)h+=card(`<div class="m">You're not making a dinner yet.${tripDays().length?' <a href="#days">See the days</a>':''}</div>`);
  h+=card(bringing.length?`<div class="m" style="margin-bottom:6px">You're bringing</div><div class="taglist">${bringing.map(x=>`<span>${esc(x.item)}</span>`).join('')}</div>${everyone.length?`<div class="hint" style="margin-top:6px">Everyone brings their own: ${everyone.map(esc).join(', ')}.</div>`:''}${packedLine()}`:'<div class="m">You haven\'t signed up to bring anything yet. <a href="#packing">Packing list</a></div>'+packedLine());
  if(a.arriveDate)h+=card(`<div class="m">Getting there</div><div class="t">${a.via?(drive?'Riding':'Flying')+' with '+esc(nameOf(a.rideWith)):drive?'Driving':'Flying'}${drive&&a.from?' from '+esc(a.from):''}</div><div class="m">${drive?'Getting in':'Landing'} ${fmtDay(a.arriveDate)}${a.arriveTime?', '+fmtTime(a.arriveTime):''}${a.departDate?' · '+(drive?'heading home ':'flying out ')+fmtDay(a.departDate)+(a.departTime?', '+fmtTime(a.departTime):''):''}</div>`);
  return h;
}

/** Home: "3 of 12 packed", with a link to the household's packing checklist. */
function packedLine(){
  const{total,done}=ourPackingItems();
  return total?`<div class="m" style="margin-top:8px">${done} of ${total} packed · <a href="#packing" data-act="gotours">${HH('Our packing','My packing')}</a></div>`:`<div class="m" style="margin-top:8px"><a href="#packing" data-act="gotours">${HH('Our packing','My packing')}</a>: a checklist for ${HH('your household','you')}, including things only you need.</div>`;
}
/** During the trip: door code and wifi, first thing. */
function houseQuick(){
  if(readOnly&&pinState!=='none')return '';
  const hi=S.settings?.houseInfo||{},rows=[];
  // The door code is typed on a keypad, so it gets no Copy button.
  const add=(k,v,copy=true)=>{if(String(v||'').trim())rows.push(`<dt>${k}</dt><dd>${esc(v)}${copy?`<button class="copy" data-act="copy" data-v="${esc(v)}">Copy</button>`:''}</dd>`)};
  add(ST().code,hi.code,false);add('Wifi',hi.wifi);add('Wifi password',hi.wifiPw);
  return rows.length?card(`<dl class="kv">${rows.join('')}</dl><a href="#houseinfo" data-act="jumphouse" style="display:inline-block;margin-top:6px">All ${ST().lower} info</a>`):'';
}

/** During the trip: tonight's dinner (and tomorrow's, as a heads-up). */
function tonight(){
  const t=today(),days=tripDays(),last=days[days.length-1],hc=headcount(),needs=needsList();
  if(t===last){const out=S.settings?.houseInfo?.checkout;
    const meals=mealsOf(S.settings)==='out'?MEAL_SLOTS.map(([k,l])=>[l,slotOf(t,k)]).filter(([,x])=>x.place).map(([l,x])=>`<div class="m" style="margin-top:6px">${l}: ${esc(x.place)}${x.time?', '+fmtTime(x.time):''}</div>`).join(''):'';
    return sec('Today')+card(`<div class="t">Checkout day${out?': '+esc(out):''}</div><div class="m">Safe travels home.</div>${meals}`)}
  const r=dinnerOf(t),mine=me&&r.chef===me;
  let h=sec('Tonight','#days','Full agenda');
  if(mealsOf(S.settings)==='out'){
    const eats=MEAL_SLOTS.map(([k,l])=>[l,slotOf(t,k)]).filter(([,x])=>x.place);
    if(eats.length)h=sec('Eating today','#days','Full agenda')+card(eats.map(([l,x])=>{const links=outLinks(x);return `<div class="m">${l}</div><div class="t">${esc(x.place)}${x.time?', '+fmtTime(x.time):''}</div>${links?`<div class="m">${links}</div>`:''}`}).join('<div style="height:8px"></div>'))+sec('Tonight');
  }
  if(isOut(r)){const links=outLinks(r);
    h+=card(`<div class="m">Dinner out</div><div class="big">${r.place?esc(r.place):'Not picked yet'}</div>${r.time?`<div class="m">${fmtTime(r.time)}</div>`:''}${links?`<div class="m">${links}</div>`:''}${bookedLine(r)}${readOnly?'':`<div class="bar" style="margin:8px 0 0"><a class="b ghost small" href="#days">Change it</a></div>`}`)}
  else
  h+=card(`<div class="m">${mine?'You\'re cooking tonight':'Dinner'}</div><div class="big">${r.dinner?esc(r.dinner):'Not planned yet'}</div><div class="chips">${r.chef?chipOf(r.chef):'<span class="need">Needs makers</span>'}</div>${r.drink?`<div class="m">Drink: ${esc(r.drink)}</div>`:''}${hc.ad||hc.kd?`<div class="m">For about ${hc.ad} ${plural(hc.ad,'adult')}${hc.kd?` and ${hc.kd} ${plural(hc.kd,'kid')}`:''}</div>`:''}${needs.length?`<div class="m">Food needs: ${needs.map(x=>esc(x.c.name)+': '+esc(x.n)).join('; ')}</div>`:''}${!r.chef&&me&&!readOnly?`<div class="bar" style="margin:8px 0 0"><button class="b small" data-act="makeit" data-d="${esc(t)}">${HH("We'll make it","I'll make it")}</button></div>`:''}`);
  const i=days.indexOf(t),tm=days[i+1];
  if(tm&&tm!==last){const r2=dinnerOf(tm);if(isOut(r2))h+=`<p class="hint">Tomorrow: ${r2.place?esc(r2.place)+(r2.time?' at '+fmtTime(r2.time):''):'dinner out, place not picked'}</p>`;else h+=`<p class="hint">Tomorrow: ${r2.dinner?esc(r2.dinner):'dinner not planned'}${r2.chef?' · '+esc(nameOf(r2.chef)):' · needs makers'}</p>`}
  return h;
}

/** During the trip: today's plans, plus who's arriving or leaving. */
function todayPlans(){
  const t=today();
  const plans=S.ideas.filter(x=>x.day===t).sort((a,b)=>String(a.time||'99').localeCompare(String(b.time||'99')));
  const{comings,goings}=travelLines(t);
  let inner=plans.map(x=>`<div class="iitem" style="grid-template-columns:72px minmax(0,1fr)"><div class="tm">${x.time?fmtTime(x.time):''}</div><div><div class="t">${esc(x.title)}</div>${x.note?`<div class="m">${esc(x.note)}</div>`:''}</div></div>`).join('');
  if(!plans.length)inner+='<div class="m blank">Nothing planned. <a href="#ideas">See ideas</a></div>';
  for(const line of [...comings,...goings])inner+=`<div class="m" style="margin-top:6px">${line}</div>`;
  return sec('Today\'s plans','#days','Full agenda')+card(inner);
}

/** During the trip: add to the grocery list right here, see where it went, or open the list. */
let homeGroAdded='';  // the last item added from Home, for the "Added Limes to Produce" line
function shopAndSpend(){
  const left=S.items.filter(x=>x.kind==='grocery'&&!x.got).length;
  const add=readOnly||activeRun()?'':`<form class="add homegro" data-kind="grocery" style="grid-template-columns:minmax(0,1fr) auto;margin:8px 0 0"><input name="item" aria-label="Add to the grocery list" placeholder="Add to the grocery list" maxlength="80" required><input type="hidden" name="group" value=""><button class="b small" type="submit">Add</button></form>`;
  const added=homeGroAdded?`<div class="m" style="margin-top:6px">Added ${esc(homeGroAdded)} to ${esc(sectionLabel(sectionOf({item:homeGroAdded})))}.</div>`:'';
  const addedLine=activeRun()?'':added;
  return card(`<div class="t">${left?`${left} ${plural(left,'thing')} on the grocery list`:'The grocery list is empty'}</div>${add}${addedLine}${runStarter()}<div class="bar" style="margin:10px 0 0"><a class="b small" href="#groceries">Grocery list</a></div>`);
}

/** After the trip: what's left to do once everyone's square. */
/* ---------- Trip recap (Home, after the trip) ----------
   A keepsake: nights, dinners and who made them, the plans, the group's favorite idea and what
   was spent together. "Share as a picture" draws it for the group chat. The rules for what
   counts are in js/recap.js (tested). */
const recapData=()=>tripRecap({days:tripDays(),dinners:S.dinners,ideas:S.ideas,mealsOut:mealsOf(S.settings)==='out',ids:ids()});
const roundMoney=n=>'$'+Math.round(n).toLocaleString('en-US');
function recapStats(R){const n=households().length,spent=expTotal();
  const st=[[R.nights,plural(R.nights,'night')],[n,HH(plural(n,'household'),plural(n,'person','people'))]];
  if(R.meals.length)st.push([R.meals.length,plural(R.meals.length,'dinner')]);
  if(R.plans.length)st.push([R.plans.length,plural(R.plans.length,'plan')]);
  if(spent>0)st.push([roundMoney(spent),'spent together']);
  return st}
const mealLine=m=>m.out?'Out at '+m.title:(m.title||'Dinner')+(m.by?' ('+nameOf(m.by)+')':'');
function recapSection(){
  const R=recapData();
  let inner=`<div class="stats">${recapStats(R).map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
  // Day by day: each day once, with what the group did and that night's dinner.
  if(R.days.length)inner+=`<h3 class="rh">Day by day</h3>`+R.days.map(d=>{const m=d.meal;
    const items=d.plans.map(p=>`<li>${esc(p.title)}</li>`).join('')+(m?`<li class="din">${m.out?'Dinner out at '+esc(m.title):`Dinner: ${m.title?esc(m.title):'<span class="blank">not named</span>'}${m.by?' '+chipOf(m.by):''}`}</li>`:'');
    return `<div class="rday"><div class="rdh">${fmtDay(d.day)} <span class="m">· Day ${dayNum(d.day)}</span></div><ul>${items}</ul></div>`}).join('');
  if(R.favorite)inner+=`<h3 class="rh">Group favorite</h3><div>${esc(R.favorite.title)} <span class="m">· ${R.favorite.votes} ${plural(R.favorite.votes,'vote')}</span></div>`;
  inner+=`<div class="bar" style="margin:12px 0 0"><button class="b small" data-act="recappic">Share as a picture</button></div>`;
  return sec('Trip recap')+card(inner,' id="recap"');
}
/** Fit text into a width, cutting it with "…" if needed. */
function fitText(ctx,t,w){t=String(t);if(ctx.measureText(t).width<=w)return t;while(t&&ctx.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
/** Break text into at most max lines that fit a width; the last line gets "…" if cut. */
function wrapText(ctx,t,w,max){const words=String(t).split(' '),lines=[];let cur='';
  for(let i=0;i<words.length;i++){const next=cur?cur+' '+words[i]:words[i];
    if(ctx.measureText(next).width<=w||!cur){cur=next;continue}
    lines.push(cur);cur=words[i];if(lines.length===max-1){cur=words.slice(i).join(' ');break}}
  lines.push(fitText(ctx,cur,w));return lines.slice(0,max)}
/** The recap as a 1080 × 1350 picture, sized for a group text or Instagram. */
function drawRecap(){
  const R=recapData(),s=S.settings||{},W=1080,H=1350,P=72,F='-apple-system, system-ui, "Segoe UI", sans-serif';
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  const C={bg:'#faf5ec',ink:'#20303a',soft:'#62737c',card:'#ffffff',line:'#ebe2d2',sea1:'#5fc3cf',sea3:'#0f6f7a',sun:'#ffe08a',grn:'#e2efdc',yel:'#fdf0c8',lav:'#e6dff3'};
  x.fillStyle=C.bg;x.fillRect(0,0,W,H);
  // Header: the trip name on the app's sea colors, with a little sun.
  const g=x.createLinearGradient(0,0,0,330);g.addColorStop(0,C.sea1);g.addColorStop(1,C.sea3);x.fillStyle=g;x.fillRect(0,0,W,330);
  x.fillStyle=C.sun;x.beginPath();x.arc(W-140,110,52,0,Math.PI*2);x.fill();
  x.fillStyle='#ffffff';const tn=s.name||APP_NAME;let ts=76;do{x.font=`800 ${ts}px ${F}`}while(x.measureText(tn).width>W-P*2-140&&(ts-=4)>48);x.fillText(fitText(x,tn,W-P*2-140),P,170);
  const yr=String(s.start||'').slice(0,4),range=fmtRange(s.start,s.end);
  x.font=`500 40px ${F}`;x.fillText(fitText(x,[range&&range+(yr?', '+yr:''),s.place].filter(Boolean).join(' · '),W-P*2),P,240);
  // Stats in a row of tiles.
  const st=recapStats(R),gap=16,tw=(W-P*2-gap*(st.length-1))/st.length;let y=380;
  st.forEach(([v,l],i)=>{const tx=P+i*(tw+gap);x.fillStyle=C.card;x.beginPath();x.roundRect(tx,y,tw,150,24);x.fill();
    x.fillStyle=C.ink;x.textAlign='center';let vs=56;do{x.font=`800 ${vs}px ${F}`}while(x.measureText(String(v)).width>tw-20&&(vs-=2)>30);x.fillText(fitText(x,v,tw-20),tx+tw/2,y+80);
    x.fillStyle=C.soft;let fs=26;do{x.font=`500 ${fs}px ${F}`}while(x.measureText(l).width>tw-16&&--fs>18);x.fillText(fitText(x,l,tw-16),tx+tw/2,y+122);x.textAlign='left'});
  y+=210;
  const bottom=H-120;  // keep clear of the footer
  // Day by day, one block per day: the day on the left, what happened on the right (up to two lines).
  if(R.days.length){x.fillStyle=C.sea3;x.font=`800 34px ${F}`;x.fillText('Day by day',P,y);y+=54;
    const tw=W-P*2-190;let shown=0;
    for(const d of R.days){if(y+48>bottom-(R.favorite?100:0)){break}
      const m=d.meal,parts=[...d.plans.map(p=>p.title),...(m?[m.out?'Dinner out at '+m.title:'Dinner: '+mealLine(m)]:[])];
      x.fillStyle=C.soft;x.font=`600 30px ${F}`;x.fillText(fmtDay(d.day),P,y);
      x.fillStyle=C.ink;x.font=`500 32px ${F}`;
      const lines=wrapText(x,parts.join(' · '),tw,2);lines.forEach((l,i)=>x.fillText(l,P+190,y+i*42));
      y+=lines.length*42+18;shown++}
    if(shown<R.days.length){x.fillStyle=C.soft;x.font=`500 28px ${F}`;x.fillText(`+ ${R.days.length-shown} more ${plural(R.days.length-shown,'day')}`,P+190,y);y+=48}
    y+=24}
  if(R.favorite&&y+90<=bottom){x.fillStyle=C.sea3;x.font=`800 34px ${F}`;x.fillText('Group favorite',P,y);y+=54;
    x.fillStyle=C.ink;x.font=`500 32px ${F}`;x.fillText(fitText(x,`${R.favorite.title} (${R.favorite.votes} ${plural(R.favorite.votes,'vote')})`,W-P*2),P,y)}
  x.fillStyle=C.soft;x.font=`500 28px ${F}`;x.textAlign='center';x.fillText('Planned together with '+APP_NAME,W/2,H-60);
  return c;
}
/** Share the picture (phones), or save it (computers and older phones). */
async function shareRecap(){
  const c=drawRecap(),name=(S.settings?.name||'trip').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'trip';
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob)return;
  const file=new File([blob],name+'-recap.png',{type:'image/png'});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:S.settings?.name||APP_NAME});return}}
  catch(e){if(e&&e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act=recappic]');if(b)shareRecap()});

function afterLinks(){
  return sec('Wrapping up')+card(`<div class="m">Save a copy of everything, or start next year's trip with the same ${HH('households','people')} and packing list.</div><div class="bar" style="margin:8px 0 0"><a class="b ghost small" href="#setup">Back up or copy this trip</a></div>`);
}

function crewSection(){
  const p=profOf(me);let h=sec(HH('Your crew','About you'));
  if(editCrew&&!readOnly)return h+crewForm(p);
  const pay=p.pay||{},ways=PAY.filter(([k])=>String(pay[k]||'').trim()).map(([k,l])=>l+': '+esc(pay[k]));
  return h+card(`<dl class="kv">${byPerson()?'':`<dt>People</dt><dd>${p.adults!=null||p.kids!=null?`${Number(p.adults)||0} ${plural(Number(p.adults)||0,'adult')}${Number(p.kids)?`, ${Number(p.kids)} ${plural(Number(p.kids),'kid')}${p.ages?` (${esc(p.ages)})`:''}`:''}`:'<span class="blank">Not set</span>'}</dd>`}<dt>Food needs</dt><dd>${p.needs?esc(p.needs):'<span class="blank">None listed</span>'}</dd><dt>Get paid by</dt><dd>${ways.length?ways.join('<br>'):'<span class="blank">Not set, so others can\'t pay you in one tap</span>'}</dd></dl>${readOnly?'':'<div class="bar" style="margin:10px 0 0"><button class="b ghost small" data-act="editcrew">Edit</button></div>'}`);
}

function houseSection(){
  return `<div class="sec" id="houseinfo"><h2>${ST().noun} info</h2>${readOnly?'':'<a href="#setup">Edit</a>'}</div>`+houseInfoHtml();
}

function vMine(){
  const phase=tripPhase(),known=me&&households().some(c=>c.id===me);
  let h=banner()+(known?'':householdPicker())+homeHeader(phase)+runBanner('home')+receiptCard();
  if(phase==='before'){
    if(!S.settings?.start)h+=datesHome();
    if(deciding())h+=placesHome();
    if(known)h+=yourTodos();
    h+=groupNeeds()+quickExpense()+musicSection('before');
    if(known)h+=yourPlans()+crewSection();
    h+=houseSection();
  }else if(phase==='during'){
    h+=houseQuick()+tonight()+todayPlans()+(mealsOf(S.settings)==='out'?'':shopAndSpend())+quickExpense()+(mealsOf(S.settings)==='out'?'<p class="hint">Picking up snacks or drinks? <a href="#groceries">Grocery list</a></p>':'')+musicSection('during');
    if(known){const m=moneyCards(false);if(m)h+=sec('Money','#balances','All money')+m;h+=crewSection()}
    h+=houseSection();
  }else{
    h+=recapSection();
    if(known)h+=sec('Money','#balances','Settle up')+moneyCards(true)+quickExpense()+crewSection();
    else h+=card('<div class="m">'+HH('Pick your household','Pick your name')+' above to see what you owe or are owed.</div>');
    h+=musicSection('after')+afterLinks();
  }
  return h+homeScreenTip();
}
const tripLink=()=>location.origin+location.pathname+'#'+trip;
const updateNote=()=>updateReady?`<div class="note"><b>A new version of ${APP_NAME} is out.</b> <button class="b small" data-act="reloadapp" style="margin-left:6px">Reload</button></div>`:'';
/** On phones, a one-time tip about adding the trip to the home screen. */
function homeScreenTip(){
  let hidden=false;try{hidden=localStorage.getItem('tp:hidetip')==='1'}catch(e){}
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  if(hidden||standalone||!matchMedia('(pointer: coarse)').matches)return'';
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const how=ios?'In Safari, tap the Share button, then "Add to Home Screen."':'In Chrome, tap the ⋮ menu, then "Add to Home screen."';
  return `<div class="note" style="margin-top:22px"><b>Tip:</b> put this trip on your home screen so it opens like an app. ${how}${ios?' Copy the trip link first: the home screen app keeps its own list, so the first time you open it there, paste the link and pick your '+HH('household','name')+' again.':''}<div class="bar" style="margin:8px 0 0">${ios?`<button class="b small" data-act="copy" data-v="${esc(tripLink())}">Copy trip link</button>`:''}<button class="b ghost small" data-act="hidetip">Got it</button></div></div>`;
}

/* ---------- Days: one card per day ----------
   Each day shows who's arriving or leaving, the plans, and dinner, in the order the day happens.
   Sub-tabs: Days, Ideas (things to do, with up-votes) and Travel (everyone's travel details). */
let daysTab='days',addPlanDay=null,schedIdea=null,wantToday=false;
/** During the trip, open Days at today's card. Tried again when the trip finishes loading. */
function scrollToToday(){if(!wantToday||view!=='days')return;const el=document.getElementById('day-'+today());if(el){el.scrollIntoView();wantToday=false}}
const voteArr=x=>Array.isArray(x.votes)?x.votes:[];
const UP_ARROW='<svg class="uparrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2.5 13.5 8.5H10V13.5H6V8.5H2.5Z" fill="currentColor"/></svg>';
const linkOf=u=>{u=String(u||'');return u.startsWith('https://')?`<a href="${esc(u)}" target="_blank" rel="noopener">Open link</a>`:''};
const makerOpts=sel=>`<option value="">Not decided</option><option value="all" ${sel==='all'?'selected':''}>Everyone</option><option value="takeout" ${sel==='takeout'?'selected':''}>Takeout</option>`+optsHouseholds(sel);

function daysTabs(){
  const nights=openNights().length,ideas=S.ideas.filter(x=>!x.day).length;
  const noTravel=households().filter(c=>!travelOf(c.id).arriveDate).length;
  const tab=(k,label,n,warn)=>`<button role="tab" aria-selected="${daysTab===k}" class="${daysTab===k?'on':''}" data-act="dtab" data-t="${k}">${label}${n?` <span class="cnt${warn?'':' n'}">${n}</span>`:''}</button>`;
  return `<div class="ptabs pl" role="tablist" aria-label="Agenda">${tab('days','Days',nights,true)}${tab('ideas','Ideas',ideas)}${tab('travel','Travel',noTravel)}</div>`;
}

function vDays(){
  let h=banner()+daysTabs();
  if(daysTab==='ideas')return h+ideasList();
  if(daysTab==='travel')return h+travelList();
  const days=tripDays(),hc=headcount(),nd=needsList();
  const mode=mealsOf(S.settings);
  let sub=`Who's arriving, what's planned, and ${mode==='out'?'where you\'re eating':mode==='mix'?'dinner each night':'who\'s making dinner'}.`;
  if(hc.ad||hc.kd)sub+=` Dinner is for about ${hc.ad} ${plural(hc.ad,'adult')}${hc.kd?` and ${hc.kd} ${plural(hc.kd,'kid')}`:''}${hc.known<households().length?` (${hc.known} of ${households().length} ${HH('households','people')} have said)`:''}.`;
  h+=band('Agenda','lav',sub);
  if(nd.length)h+=`<div class="note"><b>Food needs:</b> ${nd.map(x=>esc(x.c.name)+': '+esc(x.n)).join('; ')}</div>`;
  if(!days.length)return h+(S.dateOpts.length
    ?`<p class="empty">No dates yet. The group is voting on ${S.dateOpts.length} ${plural(S.dateOpts.length,'option')}.</p><a class="b" href="#dates">See the dates poll</a>`
    :'<p class="empty">No dates yet. Set them in Trip setup, or add a few options for the group to vote on.</p><div class="bar"><a class="b" href="#setup">Set the dates</a><a class="b ghost" href="#dates" data-act="adddates">Vote on dates</a></div>');
  for(const ds of days)h+=dayCard(ds,ds===days[days.length-1]);
  return h;
}

function dayCard(ds,isLast){
  const d=pd(ds),t=today(),isToday=ds===t,isPast=ds<t;
  const plans=S.ideas.filter(x=>x.day===ds).sort((a,b)=>String(a.time||'99').localeCompare(String(b.time||'99')));
  const here=a=>households().some(c=>c.id===a.id);
  const{comings,goings}=travelLines(ds);
  let h=`<div class="iday${isToday?' today':''}${isPast?' past':''}" id="day-${ds}"><div class="dh"><h3>${WD[d.getDay()]}${isToday?' <span class="todaytag">Today</span>':''}</h3><span class="hint">Day ${dayNum(ds)} · ${d.getMonth()+1}/${d.getDate()}</span></div>`;
  for(const line of [...comings,...goings])h+=`<div class="tline">${line}</div>`;
  if(mealsOf(S.settings)==='out')for(const[k,l] of MEAL_SLOTS)h+=slotBlock(ds,k,l);
  for(const x of plans)h+=`<div class="iitem"><div class="tm">${x.time?fmtTime(x.time):''}</div><div><div class="t">${esc(x.title)}</div>${x.note?`<div class="m">${esc(x.note)}</div>`:''}${x.link&&String(x.link).startsWith('https://')?`<div class="m">${linkOf(x.link)}</div>`:''}</div>${readOnly?'':`<button class="x" data-act="unsched" data-id="${esc(x.id)}" aria-label="Take ${esc(x.title)} off this day">×</button>`}</div>`;
  if(!readOnly)h+=addPlanDay===ds?`<form class="sched" id="dayadd" data-d="${ds}"><input id="daTitle" placeholder="What's the plan?" required aria-label="Plan"><input id="daTime" type="time" aria-label="Time (optional)"><button class="b small" type="submit">Add</button><button type="button" class="b ghost small" data-act="canceladd">Cancel</button></form>`:`<button class="addday" data-act="addplan" data-d="${ds}">+ Add a plan</button>`;
  h+=isLast?checkoutBlock():dinnerBlock(ds);
  return h+'</div>';
}

function checkoutBlock(){
  const out=S.settings?.houseInfo?.checkout;
  return `<div class="dinblk"><div class="tm">Checkout</div><div class="t">${out?esc(out):'Checkout day'}</div></div>`;
}

/** Breakfast or lunch out, on a day's card. */
function slotBlock(ds,k,label){
  const r=slotOf(ds,k);
  if(editSlot&&editSlot.d===ds&&editSlot.k===k&&!readOnly)
    return `<form class="dinblk slotf" id="slotf" data-d="${esc(ds)}" data-k="${k}" style="display:grid;gap:10px;grid-template-columns:1fr"><div class="tm">${label}</div><label>Restaurant<input id="sPlace" placeholder="Where are you eating?" value="${esc(r.place||'')}" maxlength="80"></label><div class="two"><label>Time <span class="hint">optional</span><input id="sTime2" type="time" value="${esc(r.time||'')}"></label><label>Booked by<select id="sBooked"><option value="">Not booked yet</option>${optsHouseholds(r.booked||'')}</select></label></div><label>Reservation or menu link <span class="hint">optional</span><input id="sLink" inputmode="url" placeholder="https://" value="${esc(r.link||'')}"></label><div class="bar" style="margin:0"><button class="b small" type="submit">Save</button><button type="button" class="b ghost small" data-act="cancelslot">Cancel</button></div></form>`;
  const links=outLinks(r),btn=readOnly?'':`<button class="b ghost small" data-act="editslot" data-d="${esc(ds)}" data-k="${k}">${r.place?'Edit':'Add'}</button>`;
  // Nothing planned yet: one short line, so empty days don't get long. Breakfast and lunch
  // are often walk-ins, so there's no "Not booked yet" line, only "Booked by" when someone did.
  if(!r.place)return `<div class="dinblk slot"><div class="tm">${label}</div><div class="slotrow"><span class="blank">Not planned</span>${btn}</div></div>`;
  return `<div class="dinblk slot"><div class="tm">${label}</div><div><div class="t">${esc(r.place)}</div>${r.time?`<div class="m">${fmtTime(r.time)}</div>`:''}${links?`<div class="m">${links}</div>`:''}${r.booked?bookedLine(r):''}${btn?`<div class="bar" style="margin:8px 0 0">${btn}</div>`:''}</div></div>`;
}
let editKind=null;  // while a dinner's Edit form is open: 'cook' or 'out'
function dinnerBlock(ds){
  const r=dinnerOf(ds),out=isOut(r),mode=mealsOf(S.settings);
  if(editDay===ds&&!readOnly){
    const k=editKind||(out?'out':'cook');
    // The cooking / eating-out switch shows when the trip eats out at all, or this night already is.
    const sw=mode!=='cook'||out?`<div class="dinkind" role="group" aria-label="Dinner plan">${[['cook','Cooking in'],['out','Eating out']].map(([v,l])=>`<button type="button" class="b small${k===v?'':' ghost'}" aria-pressed="${k===v}" data-act="dinkind" data-k="${v}">${l}</button>`).join('')}</div>`:'';
    const fields=k==='out'
      ?`<label>Restaurant<input id="dPlace" placeholder="Where are you eating?" value="${esc(r.place||'')}" maxlength="80"></label><div class="two"><label>Time <span class="hint">optional</span><input id="dTime" type="time" value="${esc(r.time||'')}"></label><label>Booked by<select id="dBooked"><option value="">Not booked yet</option>${optsHouseholds(r.booked||'')}</select></label></div><label>Reservation or menu link <span class="hint">optional</span><input id="dLink" inputmode="url" placeholder="https://" value="${esc(r.link||'')}"></label>`
      :`<label>Makers<select id="dChef">${makerOpts(r.chef||'')}</select></label><label>Meal<input id="dDinner" placeholder="What's for dinner?" value="${esc(r.dinner||'')}"></label><label>Fun drink<input id="dDrink" placeholder="A drink to go with it" value="${esc(r.drink||'')}"></label>`;
    return `<form class="dinblk" id="dayf" data-d="${esc(ds)}" data-k="${k}" style="display:grid;gap:10px;grid-template-columns:1fr">${sw}${fields}<div class="bar" style="margin:0"><button class="b small" type="submit">Save</button><button type="button" class="b ghost small" data-act="cancelday">Cancel</button></div></form>`;
  }
  const edit=readOnly?'':`<div class="bar" style="margin:8px 0 0"><button class="b ghost small" data-act="editday" data-d="${esc(ds)}">Edit</button></div>`;
  if(out){const links=outLinks(r);
    return `<div class="dinblk"><div class="tm">Dinner out</div><div><div class="t">${r.place?esc(r.place):'<span class="blank">Restaurant not picked yet</span>'}</div>${r.time?`<div class="m">${fmtTime(r.time)}</div>`:''}${links?`<div class="m">${links}</div>`:''}${bookedLine(r)}${edit}</div></div>`}
  const makeIt=!r.chef&&me&&!readOnly?`<button class="b small" data-act="makeit" data-d="${esc(ds)}">${HH("We'll make it","I'll make it")}</button>`:'';
  return `<div class="dinblk"><div class="tm">Dinner</div><div><div class="t">${r.dinner?esc(r.dinner):'<span class="blank">Not planned yet</span>'}</div>${r.drink?`<div class="m">Drink: ${esc(r.drink)}</div>`:''}<div class="chips">${r.chef?chipOf(r.chef):'<span class="need">Needs makers</span>'}</div>${makeIt||!readOnly?`<div class="bar" style="margin:8px 0 0">${makeIt}${readOnly?'':`<button class="b ghost small" data-act="editday" data-d="${esc(ds)}">Edit</button>`}</div>`:''}</div></div>`;
}

function ideasList(){
  let h=band('Ideas','yel','Things to do. Vote up the ones you\'re into, then add the winners to a day.');
  const list=S.ideas.filter(x=>!x.day).sort((a,b)=>voteArr(b).length-voteArr(a).length||(a.createdAt||0)-(b.createdAt||0));
  if(!list.length)h+=`<p class="empty">No ideas yet.${readOnly?'':' Suggest one below.'}</p>`;
  const days=tripDays();
  for(const x of list){const v=voteArr(x),mine=me&&v.includes(me);
    h+=`<div class="idea"><div class="it"><div class="t">${esc(x.title)}</div>${x.note?`<div class="m">${esc(x.note)}</div>`:''}<div class="m">${x.by?'Suggested by '+esc(nameOf(x.by)):''}${x.link&&String(x.link).startsWith('https://')?(x.by?' · ':'')+linkOf(x.link):''}</div></div>
    <button class="vote${mine?' on':''}" data-act="vote" data-id="${esc(x.id)}" ${readOnly?'disabled':''} aria-pressed="${!!mine}" aria-label="Vote for ${esc(x.title)}, ${v.length} ${plural(v.length,'vote')}">${UP_ARROW}<b>${v.length}</b></button>
    ${readOnly?'':schedIdea===x.id?`<form class="sched" data-id="${esc(x.id)}"><select id="sDay" aria-label="Which day">${days.map(d=>`<option value="${d}">${fmtDay(d)}</option>`).join('')}</select><input id="sTime" type="time" aria-label="Time (optional)"><button class="b small" type="submit">Add to day</button><button type="button" class="b ghost small" data-act="cancelsched">Cancel</button></form>`:`<div class="acts">${days.length?`<button class="b ghost small" data-act="sched" data-id="${esc(x.id)}">Add to a day</button>`:''}<button class="x" data-act="del" data-col="ideas" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">×</button></div>`}</div>`}
  // The suggestion form goes below the list, so the ideas themselves come first.
  if(!readOnly)h+=`<form class="box" id="ideaf" style="margin-top:18px"><label>Suggest something to do<input id="iTitle" placeholder="Something to do" required></label><div class="two"><label>Details <span class="hint">optional</span><input id="iNote" placeholder="Details, if any"></label><label>Link <span class="hint">optional</span><input id="iLink" inputmode="url" placeholder="https://"></label></div><div class="bar" style="margin:0"><button class="b small" type="submit">Add idea</button>${me?'':'<span class="hint">Pick your household on Home so your name shows on it.</span>'}</div></form>`;
  return h;
}

/* ---------- Packing & Groceries ---------- */
const unclaimedPacking=()=>S.items.filter(x=>isShared(x)&&!whoArr(x).length).length;
function grouped(list){const order=[],m={};for(const x of list){const g=(x.group||'').trim()||'Other';if(!m[g]){m[g]=[];order.push(g)}m[g].push(x)}return order.map(g=>[g,m[g]])}
const byCreated=(a,b)=>(a.createdAt||0)-(b.createdAt||0);
const DEF_CATS=['Fun & games','Kitchen items','House items'];
// Hotels rarely need kitchen or house gear, so they start with these instead.
const STAY_CATS=['Fun & games','Snacks & drinks','Shared stuff'];
const defCats=stay=>stay==='hotel'?STAY_CATS:DEF_CATS;
/** The packing category for a new item, guessed from its name (see js/grocery.js). Only one
    of the starting categories, and only if the trip still has it; otherwise none. */
function guessPackCat(name){const g=guessPackGroup(name),cats=packCats();
  const tries={fun:['Fun & games'],kitchen:['Kitchen items','Snacks & drinks'],house:['House items','Shared stuff']}[g]||[];
  return tries.find(c=>cats.includes(c))||''}
function packCats(){const base=Array.isArray(S.settings?.packGroups)&&S.settings.packGroups.length?S.settings.packGroups:defCats(stayOf(S.settings));const out=[...base];
  S.items.forEach(x=>{if(isShared(x)){const g=(x.group||'').trim()||'Other';if(!out.includes(g))out.push(g)}});return out}
/* Packing has two views:
   - Our packing: this household's checklist (see "Our packing" below).
   - Everyone's list: an Add box at the top, then one row of filters (All, Needs someone,
     each category) and the items under category headings. */
let packView='ours',packFilter='all';  // packFilter: 'all', 'needs', or a category name
try{packView=localStorage.getItem('tp:packView')||'ours'}catch(e){}
let packTab='';try{packTab=localStorage.getItem('packTab')||''}catch(e){}  // the category new items go into
let addingCat=false,pendingEditArr=null;
function vPacking(){
  let h=banner();
  const knowMe=me&&households().some(c=>c.id===me),view=knowMe&&packView==='ours'?'ours':'all';
  if(!knowMe)h+=meBar();  // once a household is picked, "Not you?" on Home changes it
  if(knowMe){
    const o=ourPackingItems(),unpacked=o.total-o.done,open=unclaimedPacking();
    h+=`<div class="seg listswitch" role="group" aria-label="Packing views"><button data-act="packview" data-v="ours" class="${view==='ours'?'on':''}" aria-pressed="${view==='ours'}">${HH('Our packing','My packing')}${unpacked?` <span class="cnt n">${unpacked}</span>`:''}</button><button data-act="packview" data-v="all" class="${view==='all'?'on':''}" aria-pressed="${view==='all'}">Everyone's list${open?` <span class="cnt">${open}</span>`:''}</button></div>`;
  }
  return h+(view==='ours'?ourPacking():everyonesList());
}
function everyonesList(){
  const list=S.items.filter(isShared).sort(byCreated),cats=packCats();
  const inCat=g=>list.filter(x=>((x.group||'').trim()||'Other')===g),openIn=g=>inCat(g).filter(x=>!whoArr(x).length).length;
  const open=list.filter(x=>!whoArr(x).length).length;
  // One row of filters: All, Needs someone (only when something does), then each category.
  const filters=[['all','All',0],...(open?[['needs','Needs someone',open]]:[]),...cats.map(g=>[g,g,openIn(g)])];
  if(!filters.some(([k])=>k===packFilter))packFilter='all';
  let h=band('Everyone\'s list','blu',open?`${open} ${plural(open,'item')} still ${plural(open,'needs','need')} someone. Tap "I'll bring it" to claim.`:'Everything has someone bringing it.');
  if(!readOnly){
    // Add an item at the top. The category picker follows the filter, or the last category used.
    const addTo=cats.includes(packFilter)?packFilter:cats.includes(packTab)?packTab:cats[0];
    h+=`<form class="add packadd" data-kind="packing"><input name="item" aria-label="New item" placeholder="Add an item" required><select name="group" id="packCat" class="g" aria-label="Category">${cats.map(g=>`<option ${g===addTo?'selected':''}>${esc(g)}</option>`).join('')}</select><button class="b small" type="submit">Add</button></form>`;
  }
  h+=`<div class="chiprow" role="tablist" aria-label="Show">${filters.map(([k,l,n])=>`<button role="tab" aria-selected="${k===packFilter}" class="chipf${k===packFilter?' on':''}" data-act="packfilter" data-v="${esc(k)}">${esc(l)}${n?` <span class="cnt">${n}</span>`:''}</button>`).join('')}${readOnly?'':'<button class="chipf newcat" data-act="newcat">+ New category</button>'}</div>`;
  if(addingCat&&!readOnly)h+=`<form class="add" id="catf" style="grid-template-columns:minmax(0,1fr) auto auto"><input id="catName" aria-label="New category name" placeholder="New category name" required><button class="b small" type="submit">Add category</button><button type="button" class="b ghost small" data-act="cancelcat">Cancel</button></form>`;
  const showCats=packFilter==='all'||packFilter==='needs'?cats:[packFilter];
  for(const g of showCats){
    const all=inCat(g),items=packFilter==='needs'?all.filter(x=>!whoArr(x).length):all,n=openIn(g);
    if(packFilter==='needs'&&!items.length)continue;
    h+=`<div class="grp">${esc(g)}${n?` <span class="cnt">${n}</span>`:''}</div>`;
    for(const x of items){const w=whoArr(x),mine=me&&w.includes(me);
      if(editPack===x.id&&!readOnly){h+=packEditForm(x,cats);continue}
      h+=`<div class="row"><div><div class="t">${esc(x.item)}</div><div class="chips">${w.length?w.map(chipOf).join(''):'<span class="need">Nobody yet</span>'}</div></div><div class="a">${readOnly||w.includes('all')?'':mine?`<button class="b small claim on" data-act="claim" data-id="${esc(x.id)}" aria-pressed="true" aria-label="You're bringing ${esc(x.item)}. Tap to stop.">✓ Bringing</button>`:w.length?`<button class="b small claim join" data-act="claim" data-id="${esc(x.id)}" aria-label="Bring ${esc(x.item)} too">+ Me too</button>`:`<button class="b small claim" data-act="claim" data-id="${esc(x.id)}">+ I'll bring it</button>`}${readOnly?'':`<button class="b ghost small" data-act="editpack" data-id="${esc(x.id)}" aria-label="Edit ${esc(x.item)}">Edit</button>`}</div></div>`}
    if(!all.length)h+=`<div class="row"><div class="m blank">Nothing here yet.</div><div class="a">${readOnly||cats.length<2?'':`<button class="b ghost small" data-act="rmcat" data-g="${esc(g)}">Remove category</button>`}</div></div>`;
  }
  return h;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='packview'){packView=b.dataset.v;try{localStorage.setItem('tp:packView',packView)}catch(e){}render()}
  else if(a==='packfilter'){packFilter=b.dataset.v;render()}
  else if(a==='goneeds'){packView='all';packFilter='needs'}  // Home's "See all"; the link then opens Packing
});
document.addEventListener('submit',ev=>{if(ev.target.classList.contains('homegro'))homeGroAdded=ev.target.querySelector('[name=item]').value.trim()},true);
// Remember the category picked for new items.
document.addEventListener('change',ev=>{if(ev.target.id==='packCat'){packTab=ev.target.value;try{localStorage.setItem('packTab',packTab)}catch(e){}}});
/* ---------- Quick expenses ----------
   Home's "Paid for something?" card: what, amount, Add. Paid by this household, split evenly
   across every household. "More options" opens the full form (custom splits, other payer, date).
   After a store run, the shopper is offered the same thing with "Groceries · <store>" filled in. */
let homeExpAdded='';   // "Added Kayaks, $120.00, split evenly." shown under the form
let runReceipt=null;   // { store } after the shopper taps Done, until they add it or say no thanks
let receiptMsg='';
const evenShares=()=>Object.fromEntries(households().map(c=>[c.id,1]));
const knowMe=()=>!!me&&households().some(c=>c.id===me);

function quickExpense(){
  if(readOnly||!knowMe())return '';
  const n=households().length;
  return sec('Paid for something?')+card(`<div class="m">Paid by ${esc(nameOf(me))}, split evenly across all ${n} ${plural(n,HH('household','person'),HH('households','people'))}.</div>
    ${mealsOf(S.settings)==='cook'?'':`<div class="qpick">${['Uber','Dinner','Drinks','Coffee','Tickets'].map(t=>`<button type="button" class="b ghost small" data-act="qexpfill" data-v="${t}">${t}</button>`).join('')}</div>`}
    <form class="qexp"><input name="what" aria-label="What was it?" placeholder="What was it?" maxlength="80" required><input name="amt" inputmode="decimal" aria-label="Amount" placeholder="$0.00" required><button class="b small" type="submit">Add</button></form>
    ${homeExpAdded?`<div class="m" style="margin-top:6px">${esc(homeExpAdded)}</div>`:''}
    <div class="bar" style="margin:8px 0 0"><button class="b ghost small" data-act="quickexp">More options</button><a class="b ghost small" href="#balances">Settle up</a></div>`);
}

/** After a store run: "Add this run as an expense?" */
function receiptCard(){
  if(receiptMsg)return card(`<div class="t pos">${esc(receiptMsg)}</div>`);
  if(!runReceipt||readOnly||!knowMe())return '';
  const item='Groceries'+(runReceipt.store?' · '+runReceipt.store:'');
  return `<div class="mcard run">${CART_ICON}<div class="t">Add this run as an expense?</div><div class="m">Paid by ${esc(nameOf(me))}, split evenly. Type the total from the receipt.</div>
    <form class="qexp rexp"><input name="what" aria-label="What was it?" value="${esc(item)}" maxlength="80" required><input name="amt" inputmode="decimal" aria-label="Total" placeholder="$0.00" required><button class="b small" type="submit">Add</button></form>
    <div class="bar" style="margin:8px 0 0"><button class="b ghost small" data-act="receiptno">No thanks</button></div></div>`;
}

document.addEventListener('submit',async ev=>{
  const f=ev.target;if(!f.classList.contains('qexp'))return;
  const what=f.querySelector('[name=what]').value.trim(),amtBox=f.querySelector('[name=amt]'),amt=parseAmt(amtBox.value);
  if(!what)return;
  if(!amt)return amtCheck(amtBox,'45.00');
  if(!knowMe())return alertNote('Pick your '+HH('household','name')+' first (on Home), so the app knows who paid.');
  const receipt=f.classList.contains('rexp');
  await store.put('expenses',newId(),{item:what,amount:amt,paidBy:me,date:today(),shares:evenShares(),createdAt:Date.now()});
  const msg=`Added ${what}, ${money(amt)}, split evenly.`;
  if(receipt){runReceipt=null;receiptMsg=msg}else homeExpAdded=msg;
  render();
});
document.addEventListener('change',ev=>{
  const sel=ev.target;if(!sel.dataset?.stay)return;
  const x=STAYS[sel.value]||STAYS.house,pre=sel.id.replace('Stay','');
  const label=$('#'+pre+'PlaceL'),box=$('#'+pre+'Place');
  if(label)label.textContent=pre==='t'||x.field==='Staying with'?x.field:x.noun+' name';
  if(box)box.placeholder=x.name;
});
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='receiptno'){runReceipt=null;render()}
  // "Uber", "Dinner"...: fill in what it was, then go straight to the amount.
  if(b.dataset.act==='qexpfill'){const f=b.closest('.mcard')?.querySelector('form.qexp');if(!f)return;f.querySelector('[name=what]').value=b.dataset.v;f.querySelector('[name=amt]').focus()}
});

/* ---------- Store runs: "I'm heading to the store" ----------
   One household at a time can be "at the store." Saved in the trip settings as
     storeRun: { by: household id, store: 'Harris Teeter', startedAt: ms, until: ms }
   Everyone else sees it at the top of Home and Groceries, with a box to add things; the
   shopper sees anything added since they left marked "New." A run ends when the shopper
   taps Done, or by itself after 2 hours. */
const RUN_MS=2*60*60*1000;
let runForm=false;  // the "Which store?" box is open
function activeRun(){
  const r=S.settings?.storeRun;
  return r&&r.by&&Date.now()<(Number(r.until)||0)&&households().some(c=>c.id===r.by)?r:null;
}
// Items someone else added after the shopper left. (Things the shopper adds themselves aren't "new" to them.)
const isNewSinceRun=(x,r)=>r&&r.by===me&&!x.got&&x.addedBy!==me&&(Number(x.createdAt)||0)>(Number(r.startedAt)||0);
const minutesAgo=ms=>{const m=Math.max(0,Math.round((Date.now()-ms)/60000));return m<1?'just now':m===1?'1 minute ago':m<60?`${m} minutes ago`:'over an hour ago'};

/** The "Which store?" box, or the button that opens it. */
function runStarter(){
  if(readOnly)return '';
  const r=activeRun();
  if(r)return '';
  if(runForm)return `<form class="add runf" style="grid-template-columns:minmax(0,1fr) auto auto;margin:8px 0 0"><input id="runStore" aria-label="Which store? (optional)" placeholder="Which store? (optional)" maxlength="40" value="${esc(S.settings?.lastStore||'')}"><button class="b small" type="submit">Go</button><button type="button" class="b ghost small" data-act="runcancel">Cancel</button></form>`;
  return `<button class="b ghost small runbtn" data-act="runstart">${CART_ICON}I'm heading to the store</button>`;
}
const CART_ICON='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4.5h2.2l2.3 10.5h10l2.2-7.5H6.4"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/></svg>';

/** The strip shown while someone is at the store. where: 'home' or 'groceries'. */
function runBanner(where){
  const r=activeRun();if(!r)return '';
  const at=r.store?` at ${esc(r.store)}`:' at the store';
  if(r.by===me){
    const fresh=S.items.filter(x=>x.kind==='grocery'&&isNewSinceRun(x,r)).length;
    const got=S.items.filter(x=>x.kind==='grocery'&&x.got).length;
    return `<div class="mcard run">${CART_ICON}<div class="t">You're shopping${at}</div><div class="m">${fresh?`<b>${fresh} new ${plural(fresh,'item')}</b> added since you left, marked New.`:'Anything people add shows up here, marked New.'}</div><div class="bar" style="margin:8px 0 0">${where==='home'?'<a class="b small" href="#groceries">Open the list</a>':''}${got&&!readOnly?`<button class="b small" data-act="runend" data-clear="1">Done, clear the ${got} I got</button>`:''}<button class="b ghost small" data-act="runend" data-clear="0">Done shopping</button></div></div>`;
  }
  const add=readOnly||where!=='home'?'':`<form class="add homegro" data-kind="grocery" style="grid-template-columns:minmax(0,1fr) auto;margin:8px 0 0"><input name="item" aria-label="Add something for them to get" placeholder="Add something for them to get" maxlength="80" required><input type="hidden" name="group" value=""><button class="b small" type="submit">Add</button></form>`;
  const added=where==='home'&&homeGroAdded?`<div class="m" style="margin-top:6px">Added ${esc(homeGroAdded)}. They'll see it on their list.</div>`:'';
  return `<div class="mcard run">${CART_ICON}<div class="t">${esc(nameOf(r.by))} ${/&| and /.test(nameOf(r.by))?'are':'is'}${at}</div><div class="m">Started ${minutesAgo(Number(r.startedAt))}. ${where==='home'?'Need anything?':'Anything you add shows up on their list.'}</div>${add}${added}</div>`;
}

document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='runstart'){
    if(!me||!households().some(c=>c.id===me)){alertNote('Pick your '+HH('household','name')+' first (on Home), so everyone knows who\'s shopping.');return}
    if(activeRun()){render();return}
    runForm=true;render();$('#runStore')?.focus();
  }
  else if(a==='runcancel'){runForm=false;render()}
  else if(a==='runend'){
    const r=activeRun();if(!r||r.by!==me)return;
    b.disabled=true;
    runReceipt={store:r.store||''};receiptMsg='';
    if(b.dataset.clear==='1')for(const x of S.items.filter(x=>x.kind==='grocery'&&x.got))await store.del('items',x.id);
    await saveSettings({...S.settings,storeRun:null});
  }
});
// While a run is on, refresh once a minute so "started N minutes ago" and the 2-hour cutoff stay current.
setInterval(()=>{if(trip&&S.settings?.storeRun)soft()},60000);
document.addEventListener('submit',async ev=>{
  if(!ev.target.classList.contains('runf'))return;
  if(activeRun()){runForm=false;render();return}  // someone else just started one
  const storeName=$('#runStore').value.trim(),now=Date.now();
  runForm=false;
  await saveSettings({...S.settings,storeRun:{by:me,store:storeName,startedAt:now,until:now+RUN_MS},lastStore:storeName||S.settings?.lastStore||''});
});

/* ---------- Grocery sections ----------
   Items are shown under store sections (Produce, Dairy & eggs, ...) so the list follows the
   store. Each item's section comes from, in order:
     1. a section someone picked for this item (item.section),
     2. what the trip learned when someone moved an item with this name before
        (settings.grocerySections: { "liquid iv": "drinks" }),
     3. the built-in word list in js/grocery.js.
   Checked items move to "In the cart" at the bottom. */
let editGro=null;
function sectionOf(x){
  if(SECTION_KEYS.includes(x.section))return x.section;
  const learned=(S.settings?.grocerySections||{})[normalizeItem(x.item)];
  return SECTION_KEYS.includes(learned)?learned:guessSection(x.item);
}
function groRow(x){
  if(editGro===x.id&&!readOnly){const sec=sectionOf(x);
    return `<form class="box groedit" data-id="${esc(x.id)}" style="margin:6px 0"><label>Item<input id="geName" value="${esc(x.item)}" maxlength="80" required></label><label>Section<select id="geSec">${SECTIONS.map(([k,l])=>`<option value="${k}" ${k===sec?'selected':''}>${esc(l)}</option>`).join('')}</select></label><div class="bar" style="margin:0"><button class="b small" type="submit">Save</button><button type="button" class="b ghost small" data-act="cancelgro">Cancel</button><button type="button" class="b danger small" data-act="del" data-col="items" data-id="${esc(x.id)}">Remove</button></div></form>`}
  return `<div class="row" style="padding:0"><label class="chk${x.got?' got':''}" style="border:0"><input type="checkbox" data-act="got" data-id="${esc(x.id)}" ${x.got?'checked':''} ${readOnly?'disabled':''} aria-label="Got it: ${esc(x.item)}"><span>${esc(x.item)}${isNewSinceRun(x,activeRun())?' <b class="newtag">New</b>':''}</span></label><div class="a">${readOnly?'':`<button class="b ghost small" data-act="editgro" data-id="${esc(x.id)}" aria-label="Edit ${esc(x.item)}">Edit</button>`}</div></div>`;
}
function vGroceries(){
  let h=banner();const list=S.items.filter(x=>x.kind==='grocery').sort(byCreated),left=list.filter(x=>!x.got),cart=list.filter(x=>x.got);
  h+=band('Grocery list','pnk',list.length?`${left.length} of ${list.length} left to grab`:'A running list of what to buy, for the big morning run or a quick stop. Check things off at the store.');
  h+=runBanner('groceries')+receiptCard()+runStarter();
  if(!readOnly)h+=`<form class="add" data-kind="grocery" style="grid-template-columns:minmax(0,1fr) auto"><input name="item" aria-label="New grocery item" placeholder="Add a grocery item" required><input type="hidden" name="group" value=""><button class="b small" type="submit">Add</button></form>`;
  for(const[key,label] of SECTIONS){const items=left.filter(x=>sectionOf(x)===key);if(items.length)h+=`<div class="grp">${esc(label)}</div>`+items.map(groRow).join('')}
  if(cart.length){h+='<div class="grp">In the cart</div>'+cart.map(groRow).join('');if(!readOnly)h+='<div class="bar"><button class="b ghost small" data-act="cleargot">Clear checked items</button></div>'}
  if(!list.length)h+='<p class="empty">No groceries yet.</p>';
  return h;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='editgro'){editGro=b.dataset.id;render();$('#geName')?.focus()}
  else if(a==='cancelgro'){editGro=null;render()}
});
document.addEventListener('submit',async ev=>{
  const f=ev.target;if(!f.classList.contains('groedit'))return;
  const x=S.items.find(i=>i.id===f.dataset.id);if(!x)return;
  const name=$('#geName').value.trim(),sec=$('#geSec').value;if(!name)return;
  const moved=sec!==sectionOf(x);
  editGro=null;
  await store.put('items',x.id,{...strip(x),item:name,section:sec});
  // Remember the move for the whole trip, so the next item with this name goes there too.
  if(moved||sec!==guessSection(name)){const learned={...(S.settings?.grocerySections||{})};learned[normalizeItem(name)]=sec;await saveSettings({...S.settings,grocerySections:learned})}
  render();
});

/* ---------- Getting there ---------- */
/** The Travel sub-tab of Days: everyone's travel details, sorted by arrival. */
function travelList(){
  let h=band('Getting there','pch','Who\'s driving or flying, and when everyone gets in.');
  const cs=households();if(!cs.length)return h+'<a class="b" href="#setup">'+HH('Add households','Add people')+'</a>';
  const rec=id=>travelOf(id);
  const n=m=>cs.filter(c=>(rec(c.id).mode||'drive')===m).length,dr=n('drive'),fl=n('fly'),ri=cs.filter(c=>isRiding(c.id)).length;
  h+=`<p class="sub">${dr===cs.length?'Everyone is driving in.':fl===cs.length?'Everyone is flying in.':[dr?dr+' driving':'',fl?fl+' flying':'',ri?ri+' riding with someone':''].filter(Boolean).join(', ')+'.'}</p>`;
  const key=a=>String((a.arriveDate||'9999')+(a.arriveTime||'99'));
  for(const c of [...cs].sort((a,b)=>key(rec(a.id)).localeCompare(key(rec(b.id))))){const a=rec(c.id),drive=(a.via||a.mode||'drive')==='drive',own=ownTravel(c.id);
    if(editArr===c.id&&!readOnly){const mode=own.mode||'drive',ro=rideOpts(c.id,own.rideWith);
      h+=`<form class="box" id="arrf" data-id="${esc(c.id)}" style="border-left:6px solid ${colorOf(c.id)}"><h3>${esc(c.name)}</h3>
      <div class="seg" role="group" aria-label="How they're getting there"><button type="button" data-act="tmode" data-m="drive" class="${mode==='drive'?'on':''}">Driving</button><button type="button" data-act="tmode" data-m="fly" class="${mode==='fly'?'on':''}">Flying</button>${ro?`<button type="button" data-act="tmode" data-m="ride" class="${mode==='ride'?'on':''}">Riding with</button>`:''}</div>
      <input type="hidden" id="tMode" value="${esc(mode)}">
      <label id="rideWrap" ${mode==='ride'?'':'hidden'}>Riding with<select id="tRide">${ro}</select><span class="hint">Their times are used, so a change only needs to be made once.</span></label>
      <label id="fromWrap" ${mode!=='drive'?'hidden':''}>Driving from<input id="tFrom" placeholder="City or town" value="${esc(own.from||'')}"></label>
      <div class="two" id="timesWrap" ${mode==='ride'?'hidden':''}><label><span id="arrLbl">${mode==='fly'?'Lands':'Gets in'}</span><input id="aDate" type="date" value="${esc(own.arriveDate||S.settings?.start||'')}"></label><label>Time<input id="aTime" type="time" value="${esc(own.arriveTime||'')}"></label><label><span id="depLbl">${mode==='fly'?'Flies out':'Heads home'}</span><input id="lDate" type="date" value="${esc(own.departDate||S.settings?.end||'')}"></label><label>Time<input id="lTime" type="time" value="${esc(own.departTime||'')}"></label></div>
      <label>Note <span class="hint">seats in the car, stops on the way, flight number</span><input id="aNote" placeholder="Anything to share" value="${esc(own.note||'')}"></label>
      <div class="bar" style="margin:0"><button class="b small" type="submit">Save</button><button type="button" class="b ghost small" data-act="cancelarr">Cancel</button></div></form>`;continue}
    const inn=a.arriveDate||a.arriveTime?`${drive?'Gets in':'Lands'} ${fmtDay(a.arriveDate)}${a.arriveTime?', '+fmtTime(a.arriveTime):''}`:'Arrival not set';
    const out=a.departDate||a.departTime?`${drive?'heads home':'flies out'} ${fmtDay(a.departDate)}${a.departTime?', '+fmtTime(a.departTime):''}`:'';
    const rs=ridersOf(c.id),mode=a.via?(drive?'Riding with '+esc(nameOf(a.rideWith)):'Flying with '+esc(nameOf(a.rideWith))):drive?'Driving':'Flying';
    h+=`<div class="trip" style="--c:${colorOf(c.id)}"><h3>${esc(c.name)}<span>${mode}</span></h3>${rs.length?`<p class="hint">${drive?'Riding along':'Flying with them'}: ${rs.map(id=>esc(nameOf(id))).join(', ')}</p>`:''}<p>${drive&&a.from?'From '+esc(a.from)+' · ':''}${inn}${out?' · '+out:''}</p>${a.note?`<p class="hint">${esc(a.note)}</p>`:''}${readOnly?'':`<div class="bar" style="margin:8px 0 0"><button class="b ghost small" data-act="editarr" data-id="${esc(c.id)}">Edit</button></div>`}</div>`}
  return h;
}

/* ---------- Money ---------- */
const moneyNav=()=>`<nav class="moneynav" aria-label="Money"><a href="#balances" class="${view==='balances'?'on':''}">Settle up</a><a href="#expenses" class="${view==='expenses'?'on':''}">Expenses</a><a href="#house" class="${view==='house'?'on':''}">${ST().noun}</a></nav>`;
function vBalances(){
  const k=calcEx(),cs=households();let h=banner()+moneyNav();
  if(!cs.length)return h+'<a class="b" href="#setup">'+HH('Add households','Add people')+'</a>';
  const list=method==='purchase'?k.pairs:k.fewest;
  if(k.unsplit)h+=`<div class="note warn">${k.unsplit} expense${k.unsplit>1?'s have':' has'} no shares or no payer, so ${k.unsplit>1?'they\'re':'it\'s'} left out. Fix it under Expenses.</div>`;
  h+=band('Settle up','mon','Who pays whom for everything except the '+ST().lower+', which has its own payment plan.');
  const HC=houseCalc();if(HC){const left=HC.rows.filter(r=>!r.isHost).reduce((s,r)=>s+Math.max(0,r.rem),0);if(left>0.005)h+=`<div class="note">${ST().noun}: ${money(left)} still owed to ${esc(nameOf(HC.host))}. <a href="#house">See the payment plan</a></div>`}
  h+=`<div class="seg" role="group" aria-label="How to settle"><button data-act="method" data-m="purchase" class="${method==='purchase'?'on':''}">Match purchases</button><button data-act="method" data-m="fewest" class="${method==='fewest'?'on':''}">Fewest payments</button></div>`;
  h+=`<p class="sub">${method==='purchase'?'Each payment goes to '+HH('the household that','whoever')+' bought the thing.':'Same totals, fewest Venmos. Payments may go to someone other than the buyer.'}</p>`;
  if(!list.length)h+=S.expenses.length?'<div class="done">Everyone is even. Nice work.</div>':'<p class="empty">Nothing owed yet. Add an expense to get started.</p>';
  // One card per paying household, with everyone they pay inside it. Yours comes first.
  const payers=[...new Set(list.map(p=>p.from))].map(f=>({f,rows:list.filter(p=>p.from===f)})).map(g=>({...g,total:r2(g.rows.reduce((t,p)=>t+p.amt,0))}))
    .sort((a,b)=>(b.f===me)-(a.f===me)||b.total-a.total);
  for(const g of payers){
    h+=`<div class="mcard paygrp" style="--c:${colorOf(g.f)}"><div class="payhead"><div class="who">${dotOf(g.f)}${esc(nameOf(g.f))}${g.f===me?' <span class="hint">(you)</span>':''}</div><div class="tot">pays ${money(g.total)}${g.rows.length>1?' total':''}</div></div>`;
    for(const p of g.rows)h+=`<div class="pay"><div class="who"><i>to</i> ${dotOf(p.to)}${esc(nameOf(p.to))}</div><div class="amt">${money(p.amt)}</div><div class="why">${payLinks(p.to,p.amt,(S.settings?.name||'Trip')+' expenses')}${readOnly?'':`<button class="b ghost small" data-act="markpaid" data-f="${esc(p.from)}" data-t="${esc(p.to)}" data-a="${p.amt}">Mark as paid</button>`}</div></div>`;
    h+='</div>';
  }
  h+=band(HH('Each household','Each person'),'mon',`Trip spending so far, not counting the house: ${money(k.total)}`)+'<div class="cards">';
  for(const c of cs){const b=k.bal[c.id];
    h+=`<div class="card" style="--c:${colorOf(c.id)}"><h3>${esc(c.name)}</h3><div class="bal ${b>0.005?'pos':b<-0.005?'neg':''}">${b>0.005?'Gets back '+money(b):b<-0.005?'Pays '+money(-b):'Even'}</div><dl><dt>Paid for the group</dt><dd>${money(k.paid[c.id])}</dd><dt>Their share</dt><dd>${money(k.share[c.id])}</dd><dt>Sent to others</dt><dd>${money(k.sent[c.id])}</dd><dt>Received</dt><dd>${money(k.recv[c.id])}</dd></dl><button class="b ghost small" data-act="expby" data-id="${esc(c.id)}" style="margin-top:8px">See ${c.id===me?'your':'their'} expenses</button></div>`}
  return h+'</div>'+paymentHistory();
}
/** Bottom of Settle up: money households have sent each other, and a way to record one. */
let payForm=false;
function paymentHistory(){
  const cs=households();if(cs.length<2)return '';
  let h=sec('History')+'<p class="sub" style="margin-top:0">Payments between '+HH('households','people')+', like a Venmo to pay someone back. "Mark as paid" adds them here. They don\'t count toward trip spending.</p>';
  if(!readOnly)h+=payForm?`<form class="box" id="pf"><h3>Record a payment</h3><div class="two"><label>From<select id="pFrom">${optsHouseholds(me||cs[0].id)}</select></label><label>To<select id="pTo">${optsHouseholds(cs.find(c=>c.id!==(me||cs[0].id))?.id)}</select></label><label>Amount ($)<input id="pAmt" inputmode="decimal" placeholder="0.00" required></label><label>Date<input id="pDate" type="date" value="${today()}"></label></div><label>Note <span class="hint">optional</span><input id="pNote" placeholder="What it was for"></label><div class="bar" style="margin:0"><button class="b" type="submit">Record payment</button><button type="button" class="b ghost" data-act="payformoff">Cancel</button></div></form>`
    :'<div class="bar"><button class="b ghost small" data-act="payformon">+ Record a payment</button></div>';
  const list=[...S.payments].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.createdAt||0)-(a.createdAt||0));
  if(!list.length)return h+'<p class="empty">No payments yet.</p>';
  for(const p of list)h+=`<div class="row"><div><div class="t">${esc(nameOf(p.from))} → ${esc(nameOf(p.to))}</div><div class="m">${fmtDate(p.date)}${p.house?' · '+ST().lower:''}${p.note?' · '+esc(p.note):''}</div></div><div class="a">${money(Number(p.amount)||0)}</div>${readOnly?'':`<div class="acts"><button class="b danger small" data-act="del" data-col="payments" data-id="${esc(p.id)}">Delete</button></div>`}</div>`;
  return h;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='payformon'){payForm=true;render();$('#pAmt')?.focus()}
  else if(b.dataset.act==='payformoff'){payForm=false;render()}
});
let planEdit=false;
function houseCalc(){
  const e=houseExp();if(!e)return null;
  const H=houseMath(ids(),e,S.payments);
  return{...H,e,dates:H.dueDates,rows:H.rows.map(r=>({...r,c:households().find(c=>c.id===r.id)}))};
}
function vHouse(){
  let h=banner()+moneyNav()+band(ST().noun,'mon','The '+ST().lower+', the payment plan, and who has paid back whoever booked it.');
  const H=houseCalc();
  if(!H)return h+`<p class="sub">Add the ${ST().lower} cost once here. Paybacks to whoever booked it are tracked on this screen, separate from Settle up.</p>${readOnly?'':'<button class="b" data-act="newhouse">Add the '+ST().lower+' cost</button>'}`;
  const{e,host,parts,dates,names,rows,next}=H,t=today();
  const owedAll=rows.filter(r=>!r.isHost).reduce((s,r)=>s+Math.max(0,r.rem),0);
  h+=`<p class="sub"><b>${esc(e.item)}</b>: ${money(Number(e.amount)||0)}, booked by ${esc(nameOf(host))}${parts>1?`, paid back in ${parts} payments`:''}.</p>`;
  if(next<0)h+=`<div class="done">Everyone has paid ${esc(nameOf(host))} back.</div>`;
  else{const who=rows.filter(r=>!r.isHost&&r.inst[next].owed>0.005),d=dates[next],late=d&&d<t;
    h+=`<div class="nextdue${late?' late':''}"><div class="k">${late?'Overdue':'Next due'}</div><div class="v">${esc(names[next])}${d?` · ${late?'was due':'due'} ${fmtDay(d)}`:' · no due date yet'}</div><div class="w">${who.length} ${who.length===1?HH('household','person'):HH('households','people')} still owe${who.length===1?'s':''} it. ${money(owedAll)} left in total.</div></div>`}
  if(planEdit&&!readOnly){h+=`<form class="box" id="planf"><h3>Payment plan</h3><div class="seg" role="group" aria-label="Number of payments">${[1,2,3].map(n=>`<button type="button" data-act="parts" data-n="${n}" class="${parts===n?'on':''}">${n===1?'One payment':n===2?'Two halves':'Three payments'}</button>`).join('')}</div><input type="hidden" id="plParts" value="${parts}"><div class="two">${PART_NAMES[parts].map((nm,k)=>`<label>${nm} due<input type="date" id="plD${k}" value="${esc(dates[k]||'')}"></label>`).join('')}</div><div class="bar" style="margin:0"><button class="b small" type="submit">Save plan</button><button type="button" class="b ghost small" data-act="cancelplan">Cancel</button></div></form>`}
  else if(!readOnly)h+=`<div class="bar"><button class="b ghost small" data-act="editplan">${parts>1||dates[0]?'Change payment plan':'Set up a payment plan'}</button></div>`;
  h+=`<div style="overflow-x:auto"><table class="htable"><thead><tr><th>${HH('Household','Person')}</th>${names.map((n,k)=>`<th class="n">${esc(n)}${dates[k]?`<br><span class="hint">${fmtDay(dates[k])}</span>`:''}</th>`).join('')}</tr></thead><tbody>`;
  for(const r of rows){h+=`<tr><td>${dotOf(r.c.id)} ${esc(r.c.name)}${r.isHost?'<br><span class="hint">booked it</span>':''}</td>`;
    r.inst.forEach((p,k)=>{const late=dates[k]&&dates[k]<t;
      h+=`<td class="n">${r.isHost||p.owed<=0.005?`<span class="status ok">Paid</span>`:readOnly?`<span class="status due">${money(p.owed)}</span>`:`<button class="status due${late?' late':''}" data-act="hpay" data-c="${esc(r.c.id)}" data-a="${p.owed}" aria-label="Mark ${esc(r.c.name)} paid ${money(p.owed)}">${money(p.owed)}</button>`}<div class="hint">of ${money(p.amt)}</div></td>`});
    h+='</tr>'}
  h+=`</tbody></table></div><p class="hint">Tap an amount to mark it paid. A payment counts toward the earliest unpaid part.</p>`;
  if(!readOnly){h+=`<form class="box" id="hpf"><h3>Record a different amount</h3><div class="two"><label>From<select id="hFrom">${households().filter(c=>c.id!==host).map(c=>`<option value="${esc(c.id)}" ${me===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label>Amount ($)<input id="hAmt" inputmode="decimal" placeholder="0.00" required></label><label>Date<input id="hDate" type="date" value="${today()}"></label></div><div class="bar" style="margin:0"><button class="b" type="submit">Record payment to ${esc(nameOf(host))}</button><button type="button" class="b ghost" data-act="editexp" data-id="${esc(e.id)}">Edit the ${ST().lower} cost</button></div></form>`}
  return h;
}
function sharesHtml(){
  const amt=Number(draft.amount)||0,cs=households();
  if(draft.mode==='even')return`<div class="evenly">${amt?`${HH('Each household','Each person')} pays <b>${money(amt/cs.length)}</b>`:`Split evenly across all ${cs.length} ${HH('households','people')}`}</div>`;
  const tot=cs.reduce((s,c)=>s+(draft.shares[c.id]||0),0);
  return households().map(c=>{const n=draft.shares[c.id]||0;return`<div class="sh"><div><span class="dot" style="--c:${colorOf(c.id)}"></span>${esc(c.name)}</div><div class="step"><button type="button" data-act="sh" data-id="${esc(c.id)}" data-d="-1" aria-label="Fewer shares for ${esc(c.name)}">−</button><output>${n}</output><button type="button" data-act="sh" data-id="${esc(c.id)}" data-d="1" aria-label="More shares for ${esc(c.name)}">+</button></div><div class="p">${!n?'sitting out':tot&&amt?money(amt*n/tot):''}</div></div>`}).join('');
}

function expenseForm(){
  return`<form class="box" id="ef"><h3>${draft.house?(editing?'Edit the '+ST().lower+' cost':'Add the '+ST().lower+' cost'):editing?'Edit expense':'New expense'}</h3>
  <label>What was it?<input id="fItem" placeholder="What was it?" value="${esc(draft.item)}" required></label>
  <div class="two"><label>Amount ($)<input id="fAmt" inputmode="decimal" value="${esc(draft.amount)}" placeholder="0.00" required></label>
  <label>${draft.house?'Booked by':'Paid by'}<select id="fPaid">${optsHouseholds(draft.paidBy)}</select></label>
  <label>Date<input id="fDate" type="date" value="${esc(draft.date)}"></label></div>
  <div class="shares"><div style="font-weight:600;font-size:14px">How should it be split?</div>
  <div class="seg" role="group" aria-label="How to split"><button type="button" data-act="mode" data-m="even" class="${draft.mode==='even'?'on':''}">Split evenly</button><button type="button" data-act="mode" data-m="custom" class="${draft.mode==='custom'?'on':''}">Custom split</button></div>
  ${draft.mode==='custom'?'<div class="hint">Starts with just whoever paid. Tap + for each '+HH('household','person')+' sharing it, and again for extra tickets (like an older kid).</div>':''}
  <div id="shareRows">${sharesHtml()}</div>
  ${draft.mode==='custom'?'<div class="bar"><button type="button" class="b ghost small" data-act="allone">Reset to 1 each</button></div>':''}</div>
  <div class="bar" style="margin:0"><button class="b" type="submit">${editing?'Save changes':draft.house?'Add the '+ST().lower+' cost':'Add expense'}</button><button type="button" class="b ghost" data-act="cancel">Cancel</button></div></form>`;
}
/* Expenses can be shown for one household: what they paid for and what they're in on, with
   their part of each. expBy is that household's id, or '' for everyone. */
let expBy='';
function expFilter(){
  const cs=households();if(cs.length<2)return'';
  const btn=(id,label)=>`<button class="b small${expBy===id?'':' ghost'}" data-act="expby" data-id="${esc(id)}" aria-pressed="${expBy===id}">${id?dotOf(id):''}${esc(label)}</button>`;
  return `<div class="hhfilter" role="group" aria-label="Show expenses for">${btn('','Everyone')}${cs.map(c=>btn(c.id,c.name+(c.id===me?' (you)':''))).join('')}</div>`;
}
/* Paid and share are kept apart everywhere on this screen:
   Paid  = what a household put down for the group (the full price of things they bought).
   Share = their part of the group's costs (what they owe for the trip).
   Paid minus share, adjusted for payments already sent, is what they get back or owe. */
const balWord=(b,you)=>b>0.005?(you?'You get back ':'Gets back ')+money(b):b<-0.005?(you?'You owe ':'Owes ')+money(-b):'All square';
function paidVsShare(ids,k){
  const anyPay=S.payments.some(p=>!p.house);
  let h=`<div class="mcard"><div class="t">Paid vs. share</div><div class="hint" style="margin:2px 0 8px"><b>Paid</b> is what each ${HH('household','person')} bought for the group. <b>Share</b> is their part of the costs. The difference is what they get back or owe.</div><div class="pvs"><span class="h p">Paid</span><span class="h s">Share</span><span class="h">Balance</span>`;
  for(const id of ids){const b=k.bal[id];
    h+=`<button class="pvsname" data-act="expby" data-id="${esc(id)}">${dotOf(id)} ${esc(nameOf(id))}${id===me?' <span class="hint">(you)</span>':''}</button><span class="paid">${money(k.paid[id])}</span><span class="share">${money(k.share[id])}</span><span class="${b>0.005?'pos':''}">${b>0.005?'gets '+money(b):b<-0.005?'owes '+money(-b):'even'}</span>`}
  return h+`</div><div class="hint" style="margin-top:8px">Not counting the ${ST().lower}.${anyPay?' Balance includes payments already sent.':''} Tap a name to see the details.</div></div>`;
}
function vExpenses(){
  let h=banner()+moneyNav()+band('Expenses','mon');
  if(!households().length)return h+'<a class="b" href="#setup">'+HH('Add households','Add people')+'</a>';
  if(draft)h+=expenseForm();else if(!readOnly)h+='<div class="bar"><button class="b" data-act="newexp">+ Add an expense</button></div>';
  const all=[...S.expenses].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.createdAt||0)-(a.createdAt||0));
  if(!all.length)return h+'<p class="empty">No expenses yet.</p>';
  const ids=households().map(c=>c.id),k=calcEx();
  if(expBy&&!ids.includes(expBy))expBy='';
  h+=expFilter();
  const whoLine=e=>{const sh=e.shares||{},inn=ids.filter(i=>Number(sh[i])>0);
    return inn.length===ids.length&&inn.every(i=>Number(sh[i])===Number(sh[ids[0]]))?'Everyone, evenly':inn.length?inn.map(i=>esc(nameOf(i))+(Number(sh[i])!==1?' ×'+esc(sh[i]):'')).join(', '):'<b class="neg">No one picked</b>'};
  const acts=e=>readOnly?'':`<div class="acts"><button class="b ghost small" data-act="editexp" data-id="${esc(e.id)}">Edit</button><button class="b danger small" data-act="del" data-col="expenses" data-id="${esc(e.id)}">Delete</button></div>`;
  const title=e=>`${e.house?'<span class="chip">'+ST().noun+'</span> ':''}${esc(e.item)}`;
  if(!expBy){
    if(ids.length>1)h+=paidVsShare(ids,k);
    for(const e of all)h+=`<div class="row"><div><div class="t">${title(e)}</div><div class="m">${fmtDate(e.date)} · paid by ${esc(nameOf(e.paidBy))} · ${whoLine(e)}</div></div><div class="a">${money(Number(e.amount)||0)}</div>${acts(e)}</div>`;
    return h+`<div class="total"><span>Total</span><span>${money(expTotal())}</span></div>`;
  }
  // One household: what they paid, then their share, as two separate lists.
  const you=expBy===me,nm=esc(nameOf(expBy)),mine=expensesFor(expBy,ids,all),b=k.bal[expBy];
  const paidRows=mine.rows.filter(r=>r.payer&&!r.e.house),shareRows=mine.rows.filter(r=>r.part>0&&!r.e.house),house=mine.rows.some(r=>r.e.house);
  h+=`<div class="pvstiles"><div class="tile paid"><span>${you?'You':nm} paid</span><b>${money(mine.paid)}</b><small>bought for the group</small></div><div class="tile share"><span>${you?'Your':'Their'} share</span><b>${money(mine.share)}</b><small>${you?'your':'their'} part of the costs</small></div></div>`;
  h+=card(`<div class="t">${balWord(b,you)}</div><div class="m">${money(mine.paid)} paid − ${money(mine.share)} share${k.sent[expBy]>0.005?' + '+money(k.sent[expBy])+' already sent':''}${k.recv[expBy]>0.005?' − '+money(k.recv[expBy])+' already received':''}. <a href="#balances">Settle up</a></div>`);
  h+=`<h3 class="rh"><span class="tag paid">Paid</span> ${you?'What you paid for':'What '+nm+' paid for'}</h3>`;
  if(!paidRows.length)h+=`<p class="empty">Nothing yet.</p>`;
  for(const r of paidRows)h+=`<div class="row"><div><div class="t">${title(r.e)}</div><div class="m">${fmtDate(r.e.date)} · ${whoLine(r.e)}</div></div><div class="a paid">${money(Number(r.e.amount)||0)}</div>${acts(r.e)}</div>`;
  if(paidRows.length)h+=`<div class="total"><span>Paid</span><span>${money(mine.paid)}</span></div>`;
  h+=`<h3 class="rh"><span class="tag share">Share</span> ${you?'Your':nm+"'s"} part of each expense</h3>`;
  if(!shareRows.length)h+=`<p class="empty">${you?"You aren't":nm+" isn't"} in on any expenses yet.</p>`;
  for(const r of shareRows){const sh=Number((r.e.shares||{})[expBy])||0;
    h+=`<div class="row"><div><div class="t">${title(r.e)}</div><div class="m">${fmtDate(r.e.date)} · ${money(Number(r.e.amount)||0)} paid by ${r.e.paidBy===expBy?(you?'you':nm):esc(nameOf(r.e.paidBy))}${sh!==1?' · '+sh+' shares':''}</div></div><div class="a share">${money(r.part)}</div></div>`}
  if(shareRows.length)h+=`<div class="total"><span>Share</span><span>${money(mine.share)}</span></div>`;
  if(house)h+=`<p class="hint">The ${ST().lower} has its own payment plan on the <a href="#house">${ST().noun}</a> tab.</p>`;
  return h;
}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act=expby]');if(!b)return;expBy=b.dataset.id||'';
  if(view==='expenses')render();else location.hash='#expenses'});

/* ---------- Setup ---------- */
function vSetup(){
  const cs=households(),used=new Set();
  S.expenses.forEach(e=>{used.add(e.paidBy);Object.keys(e.shares||{}).forEach(k=>{if(Number(e.shares[k])>0)used.add(k)})});
  S.payments.forEach(p=>{used.add(p.from);used.add(p.to)});
  let h=banner()+band('Trip setup','lav')+`<div class="mcard"><div class="m">Trip link. Anyone with it can open this trip.</div><div class="sharelink" style="margin:6px 0">${esc(tripLink())}</div><button class="b small" data-act="copy" data-v="${esc(tripLink())}">Copy trip link</button></div>`;
  if(readOnly)return h+band(HH('Households','People'),'lav')+cs.map(c=>`<div class="row"><div class="t">${dotOf(c.id)} ${esc(c.name)}</div></div>`).join('')+setupExtras();
  const s=S.settings||{};
  if(S.settings?.start&&S.dateOpts.length)h+=`<div class="mcard"><div class="m">The group voted on ${S.dateOpts.length} date ${plural(S.dateOpts.length,'option')}. <a href="#dates">See them</a></div></div>`;
  h+=deciding()?`<div class="mcard"><div class="t">Comparing places to stay</div><div class="m">${S.places.length} on the list. <a href="#places">See them</a></div><div class="bar" style="margin:8px 0 0"><button class="b ghost small" data-act="stopdeciding">We already have a place</button></div></div>`
    :`<div class="mcard"><div class="m">${S.places.length?`You compared ${S.places.length} ${plural(S.places.length,'place')} to stay. <a href="#places">See them</a>`:'Still picking where to stay? Make a shortlist everyone can vote on.'}</div>${S.places.length?'':'<div class="bar" style="margin:8px 0 0"><button class="b small" data-act="startdeciding">Compare places to stay</button></div>'}</div>`;
  h+=`<form class="box" id="tf"><label>Trip name<input id="tName" placeholder="Trip name" value="${esc(s.name||'')}"></label>${stayPicker('tStay',stayOf(s))}<label><span id="tPlaceL">${ST().field}</span><input id="tPlace" placeholder="${esc(ST().name)}" value="${esc(s.place||'')}"></label><label>Address<input id="tAddr" placeholder="Street, city, state" value="${esc(s.address||'')}"></label>${themePicker('tTheme',themeOf(s))}${mealsPicker('tMeals',mealsOf(s))}${splitPicker('tSplit',s.splitBy)}<div class="two"><label>Check-in<input id="tStart" type="date" value="${esc(s.start||'')}"></label><label>Checkout<input id="tEnd" type="date" value="${esc(s.end||'')}"></label></div><div class="bar" style="margin:0"><button class="b small" type="submit">Save trip details</button></div></form>`;
  h+=musicForm();
  const hi=s.houseInfo||{};
  h+=band(ST().noun+' info','lav','Shows on everyone\'s Home tab. Anyone with the trip link can see the '+ST().code.toLowerCase()+' and wifi password. Share the link only with your group, or turn on an edit PIN below to hide them from anyone without the PIN.');
  h+=`<form class="box" id="hif"><div class="two"><label>Check-in<input id="hiIn" placeholder="e.g. 4 pm" value="${esc(hi.checkin||'')}"></label><label>Checkout<input id="hiOut" placeholder="e.g. 10 am" value="${esc(hi.checkout||'')}"></label><label>${ST().code}<input id="hiCode" placeholder="${ST().codePh}" value="${esc(hi.code||'')}"></label><label>Parking<input id="hiPark" placeholder="Where to park" value="${esc(hi.parking||'')}"></label><label>Wifi name<input id="hiWifi" placeholder="Network name" value="${esc(hi.wifi||'')}"></label><label>Wifi password<input id="hiPw" placeholder="Wifi password" value="${esc(hi.wifiPw||'')}"></label></div><label>Good to know <span class="hint">${ST().notes}</span><textarea id="hiNotes" placeholder="Anything else to know">${esc(hi.notes||'')}</textarea></label><div class="bar" style="margin:0"><button class="b small" type="submit">Save ${ST().lower} info</button></div></form>`;
  h+=`<div class="bar"><button class="b ghost" data-act="openq">Open the welcome questionnaire</button><span class="hint">The questions each person sees the first time they open the trip.</span></div>`;
  h+=band(HH('Households','People'),'lav');
  h+=cs.map(c=>`<div class="row"><div><label class="hint" for="n_${esc(c.id)}">${dotOf(c.id)} ${HH('Household name','Name')}</label><input id="n_${esc(c.id)}" value="${esc(c.name)}"></div><div class="a"></div><div class="acts"><button class="b ghost small" data-act="rename" data-id="${esc(c.id)}">Save</button>${used.has(c.id)?'<span class="hint" style="align-self:center">Has money entries, can\'t remove</span>':`<button class="b danger small" data-act="rmhousehold" data-id="${esc(c.id)}">Remove</button>`}</div></div>`).join('');
  return h+`<form class="box" id="cf"><label>${HH('Add a household','Add a person')}<input id="cNew" placeholder="${HH('Household name','Name')}" required></label><div class="bar" style="margin:0"><button class="b small" type="submit">Add</button></div></form>`+setupExtras();
}


/* ---------- Welcome questionnaire ---------- */
let Q=null;
const qSkipped=()=>{try{return localStorage.getItem(qKey())==='1'}catch(e){return false}};
function maybeQuestionnaire(){if(Q||readOnly||qSkipped())return;if(!households().length||!tripDays().length||tripPhase()==='after')return;  // nothing to plan once the trip is over
  const a=S.travel.find(x=>x.id===me);if(me&&a&&a.onboarded)return;openQ()}
function openQ(){const a=S.travel.find(x=>x.id===me)||{},p=profOf(me);Q={step:me?1:0,me,adults:p.adults??(byPerson()?1:2),kids:byPerson()?0:p.kids??0,ages:p.ages||'',needs:p.needs||'',pay:{...(p.pay||{})},mode:a.mode||'drive',rideWith:a.rideWith||'',from:a.from||'',aDate:a.arriveDate||S.settings?.start||'',aTime:a.arriveTime||'',lDate:a.departDate||S.settings?.end||'',lTime:a.departTime||'',note:a.note||'',nights:[],meal:'',claims:[],adds:[],ideas:['','','']};Q.steps=qSteps();Q.step=me?1:0;renderQ()}
/* Which questions to ask. Steps with nothing to do are left out: no dinner question when
   every night has makers, and no packing question when everything is claimed. If the
   packing list is still empty (a brand-new trip), the packing question asks what the group
   should bring instead: a box to add what you're bringing. */
function qSteps(){
  const st=['who','crew','travel'];
  if(openNights().length)st.push('dinner');
  const shared=S.items.filter(isShared);
  if(shared.some(x=>!whoArr(x).length))st.push('items');else if(!shared.length)st.push('suggest');
  return [...st,'ideas','pay'];
}
function qSync(){if(!Q)return;const g=id=>$('#'+id);const map={qFrom:'from',qADate:'aDate',qATime:'aTime',qLDate:'lDate',qLTime:'lTime',qNote:'note',qMeal:'meal',qRide:'rideWith',qAd:'adults',qKd:'kids',qAges:'ages',qNeeds:'needs'};PAY.forEach(([k])=>{if(g('qp_'+k))Q.pay[k]=g('qp_'+k).value});for(const[k,v] of Object.entries(map))if(g(k))Q[v]=g(k).value;[0,1,2].forEach(i=>{if(g('qIdea'+i))Q.ideas[i]=g('qIdea'+i).value});
  // Something typed in the packing box but not added yet still counts.
  {const v=g('qOwn')?.value.trim();if(v&&!Q.adds.some(t=>normalizeItem(t)===normalizeItem(v)))Q.adds.push(v)}}
function renderQ(){
  const w=$('#qwrap');if(!Q){w.innerHTML='';document.body.style.overflow='';return}
  document.body.style.overflow='hidden';const s=Q.steps[Q.step],name=S.settings?.name||'the trip';let b='';
  if(s==='who')b=`<h2>Welcome to ${esc(name)}</h2><p class="lead">A few quick questions so the plan fills itself in. About two minutes. First, ${HH('which household are you','who are you')}?</p><div class="pick">${households().map(c=>`<button data-act="qme" data-id="${esc(c.id)}" class="${Q.me===c.id?'on':''}">${esc(c.name)}</button>`).join('')}</div>`;
  if(s==='crew'&&byPerson())b=`<h2>Any food needs?</h2><p class="lead">So whoever plans meals knows. Leave blank if none.</p><div class="grid"><label>Food needs <span class="hint">allergies or things you don't eat</span><input id="qNeeds" placeholder="Allergies or diets, if any" value="${esc(Q.needs)}"></label></div>`;
  else if(s==='crew')b=`<h2>Who's coming?</h2><p class="lead">${mealsOf(S.settings)==='out'?'Helps with reservation sizes':'Helps the cooks plan'}, and flags kid tickets, cribs and car seats.</p><div class="grid"><div class="two"><label>Adults<input id="qAd" type="number" min="0" max="20" inputmode="numeric" value="${esc(Q.adults)}"></label><label>Kids<input id="qKd" type="number" min="0" max="20" inputmode="numeric" value="${esc(Q.kids)}"></label></div><label>Kids' ages <span class="hint">optional</span><input id="qAges" placeholder="e.g. 3, 7" value="${esc(Q.ages)}"></label><label>Any food needs? <span class="hint">allergies or things you don't eat</span><input id="qNeeds" placeholder="Allergies or diets, if any" value="${esc(Q.needs)}"></label></div>`;
  if(s==='travel')b=`<h2>How are you getting there?</h2><p class="lead">So everyone knows when to expect you.</p><div class="pick"><button data-act="qmode" data-m="drive" class="${Q.mode==='drive'?'on':''}">Driving</button><button data-act="qmode" data-m="fly" class="${Q.mode==='fly'?'on':''}">Flying</button>${rideOpts(Q.me,'')?`<button data-act="qmode" data-m="ride" class="${Q.mode==='ride'?'on':''}">Riding with someone</button>`:''}</div>${Q.mode==='ride'?`<div class="grid"><label>Who are you riding with?<select id="qRide">${rideOpts(Q.me,Q.rideWith)}</select><span class="hint">You'll get in and head home when they do. They add the times.</span></label><label>Anything else? <span class="hint">optional</span><input id="qNote" placeholder="Anything to share" value="${esc(Q.note)}"></label></div>`:`<div class="grid">${Q.mode==='drive'?`<label>Driving from<input id="qFrom" placeholder="City or town" value="${esc(Q.from)}"></label>`:''}<div class="two"><label>${Q.mode==='fly'?'Landing':'Getting in'}<input id="qADate" type="date" value="${esc(Q.aDate)}"></label><label>Around what time?<input id="qATime" type="time" value="${esc(Q.aTime)}"></label><label>${Q.mode==='fly'?'Flying out':'Heading home'}<input id="qLDate" type="date" value="${esc(Q.lDate)}"></label><label>Time<input id="qLTime" type="time" value="${esc(Q.lTime)}"></label></div><label>Anything else? <span class="hint">optional</span><input id="qNote" placeholder="Anything to share" value="${esc(Q.note)}"></label></div>`}`;
  if(s==='dinner'){const open=openNights();
    b=`<h2>Want to make a dinner?</h2><p class="lead">${open.length?'These nights still need makers. Pick one, or skip this.':'Every night already has makers. Nice. Skip ahead.'}</p><div class="pick">${open.map(d=>`<button data-act="qnight" data-d="${d}" class="${Q.nights.includes(d)?'on':''}">${fmtDay(d)}</button>`).join('')}</div>${open.length?`<label>What might you make? <span class="hint">optional</span><input id="qMeal" placeholder="Meal idea, if you have one" value="${esc(Q.meal)}"></label>`:''}`}
  if(s==='items'){const items=S.items.filter(x=>isShared(x)&&!whoArr(x).length);const groups=grouped(items);
    b=`<h2>What can you bring?</h2><p class="lead">${items.length?'Nobody has claimed these yet. Tap anything you can cover.':'Everything is already claimed. You can add more later under Packing.'}</p>${groups.map(([g,its])=>`<div class="gh">${esc(g)}</div><div class="pick">${its.map(x=>`<button data-act="qclaim" data-id="${esc(x.id)}" class="${Q.claims.includes(x.id)?'on':''}">${esc(x.item)}</button>`).join('')}</div>`).join('')}`}
  if(s==='suggest')b=`<h2>Bringing anything for the group?</h2><p class="lead">The shared packing list is empty so far. Add anything you're bringing for everyone, and it goes on Everyone's list with your name on it.</p><form class="qown" id="qOwnF"><input id="qOwn" placeholder="Something you're bringing" aria-label="Something you're bringing" maxlength="80"><button class="b ghost">Add</button></form><p class="hint">Ideas: Bluetooth speaker, card games, board games, first aid kit, phone chargers, power strip.</p>${Q.adds.length?`<div class="pick">${Q.adds.map((t,i)=>`<button class="on" data-act="qadd" data-i="${i}" aria-label="Remove ${esc(t)}">${esc(t)} ×</button>`).join('')}</div>`:''}`;
  if(s==='pay')b=`<h2>How do you like to get paid?</h2><p class="lead">When someone owes you, they'll get a button that opens the app with the amount filled in. Add any you use.</p><div class="two">${PAY.map(([k,l,ph])=>`<label>${l}<input id="qp_${k}" value="${esc(Q.pay[k]||'')}" placeholder="${ph}"></label>`).join('')}</div>`;
  if(s==='ideas')b=`<h2>Any ideas for things to do?</h2><p class="lead">${mealsOf(S.settings)==='cook'?'':'Places to eat count too. '}They go on the Ideas board, where everyone can vote them up. Leave blank if nothing comes to mind.</p><div class="grid">${[0,1,2].map(i=>`<input id="qIdea${i}" value="${esc(Q.ideas[i])}" aria-label="Idea ${i+1}">`).join('')}</div>`;
  const last=Q.step===Q.steps.length-1;
  w.innerHTML=`<div class="qback" role="dialog" aria-modal="true" aria-label="Trip questionnaire"><div class="q"><div class="prog">${Q.steps.map((_,i)=>`<i class="${i<=Q.step?'on':''}"></i>`).join('')}</div>${b}<div class="foot"><button class="skip" data-act="qskip">${s==='who'?'Skip for now':'Finish later'}</button><div class="bar" style="margin:0">${Q.step>0?'<button class="b ghost" data-act="qback">Back</button>':''}<button class="b" data-act="${last?'qdone':'qnext'}" ${s==='who'&&!Q.me?'disabled':''}>${last?'Done':'Next'}</button></div></div></div></div>`;
  w.querySelector('.q').scrollTop=0;
}
async function finishQ(){
  qSync();const m=Q.me;if(!m){Q=null;renderQ();return}
  me=m;try{localStorage.setItem(meKey(),me);localStorage.setItem(qKey(),'1')}catch(e){}
  const a=S.travel.find(x=>x.id===m)||{};
  await store.put('travel',m,{...strip(a),mode:Q.mode,rideWith:Q.mode==='ride'?Q.rideWith:'',from:Q.mode==='drive'?Q.from.trim():'',arriveDate:Q.aDate,arriveTime:Q.aTime,departDate:Q.lDate,departTime:Q.lTime,note:Q.note.trim(),onboarded:true});
  {const old=profOf(m);await store.put('profiles',m,{...strip(old),adults:Math.max(0,Number(Q.adults)||0),kids:Math.max(0,Number(Q.kids)||0),ages:String(Q.ages).trim(),needs:String(Q.needs).trim(),pay:Object.fromEntries(PAY.map(([k])=>[k,String(Q.pay[k]||'').trim()]))})}
  for(const d of Q.nights){const r=S.dinners.find(x=>x.id===d)||{};if(r.chef)continue;await store.put('dinners',d,{...strip(r),dinner:r.dinner||Q.meal.trim(),drink:r.drink||'',plan:r.plan||'',chef:m})}
  for(const id of Q.claims){const x=S.items.find(i=>i.id===id);if(!x)continue;const w=whoArr(x);if(!w.includes(m))await store.put('items',x.id,{...strip(x),who:[...w,m]})}
  {const have=new Set(S.items.filter(isShared).map(x=>normalizeItem(x.item)));
   for(const t of Q.adds){if(have.has(normalizeItem(t)))continue;have.add(normalizeItem(t));
     await store.put('items',newId(),{item:t,kind:'packing',group:guessPackCat(t),who:[m],got:false,addedBy:m,createdAt:Date.now()})}}
  for(const t of Q.ideas.map(t=>t.trim()).filter(Boolean))await store.put('ideas',newId(),{title:t,note:'',link:'',by:m,votes:[m],day:'',time:'',createdAt:Date.now()});
  Q=null;renderQ();render();
}

/* ---------- When works? A dates poll ----------
   While the trip has no dates, Home opens with "When works?": date options anyone can add,
   and each household answers Works, Maybe or Can't. Best first: fewest can'ts, then most
   works, then most maybes. "Go with these dates" sets the trip's dates (with Undo), which
   ends the poll; Trip setup still links to it (#dates).
   Saved in the 'ideas' collection with kind 'dates':
     { kind:'dates', start, end, by, votes:{id: 1 works | 0 maybe | -1 can't}, createdAt } */
let addingDates=false;
// The ranking rules live in js/plan.js (tested).
const dateTally=x=>tallyDates(x,ids());
const sortedDates=()=>rankDates(S.dateOpts,ids());
function dateCard(x,best){
  const t=dateTally(x),mine=(x.votes||{})[me],a=pd(x.start),b=pd(x.end),nights=a&&b?Math.round((b-a)/864e5):0;
  const btn=(v,label)=>`<button class="b small${mine===v?'':' ghost'}" data-act="dvote" data-id="${esc(x.id)}" data-v="${v}" aria-pressed="${mine===v}" ${readOnly||!knowMe()?'disabled':''}>${label}</button>`;
  const line=(label,list,cls)=>list.length?`<div class="m"><span class="${cls||''}">${label}:</span> ${list.map(id=>esc(nameOf(id))).join(', ')}</div>`:'';
  const open=!S.settings?.start;
  return `<div class="mcard"><div class="t">${best?'<span class="chip booked">Best so far</span> ':''}${esc(fmtRange(x.start,x.end))}</div><div class="m">${a?WD[a.getDay()].slice(0,3):''} to ${b?WD[b.getDay()].slice(0,3):''} · ${nights} ${plural(nights,'night')}</div>
    ${open?`<div class="bar" style="margin:8px 0 0">${btn(1,'Works')}${btn(0,'Maybe')}${btn(-1,"Can't")}</div>`:''}
    ${line('Works',t.yes,'pos')}${line('Maybe',t.maybe)}${line("Can't",t.no,'neg')}${open?line('Not answered yet',t.none,'blank'):''}
    ${readOnly||!open?'':`<div class="bar" style="margin:8px 0 0"><button class="b small${best?'':' ghost'}" data-act="godates" data-id="${esc(x.id)}">Go with these dates</button><button class="x" data-act="del" data-col="ideas" data-id="${esc(x.id)}" aria-label="Remove ${esc(fmtRange(x.start,x.end))}">×</button></div>`}</div>`}
function datesList(){
  const list=sortedDates(),top=list[0],tt=top&&dateTally(top);
  let h=list.map(x=>dateCard(x,x===top&&list.length>1&&(tt.yes.length||tt.maybe.length))).join('');
  if(!readOnly&&!S.settings?.start)h+=addingDates?`<form class="box" id="datef"><div class="two"><label>Check-in<input id="dfStart" type="date" required></label><label>Checkout<input id="dfEnd" type="date" required></label></div><div class="bar" style="margin:0"><button class="b small" type="submit">Add these dates</button><button type="button" class="b ghost small" data-act="canceldates">Cancel</button></div></form>`
    :`<div class="bar"><button class="b ghost small" data-act="adddates">Add date option</button></div>`;
  return h;
}
function datesHome(){
  let h=sec('When works?');
  if(!S.dateOpts.length&&readOnly)return '';
  if(!S.dateOpts.length)h+=card(`<div class="m">No dates yet. Add a few options and everyone can say which ones work.</div>`);
  else if(!knowMe()&&!readOnly)h+=`<div class="note">${HH('Pick your household','Pick your name')} above to answer.</div>`;
  return h+datesList();
}
function vDates(){const open=!S.settings?.start;
  return banner()+band('When works?','grn',open?'Add date options, then everyone answers Works, Maybe or Can\'t.':`The options the group voted on. The trip is set for ${esc(fmtRange(S.settings.start,S.settings.end))}.`)
    +(open&&!knowMe()&&!readOnly?`<div class="note">${HH('Pick your household','Pick your name')} on <a href="#mine">Home</a> to answer.</div>`:'')
    +(open||S.dateOpts.length?datesList():'<p class="empty">No date options.</p>')}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b||readOnly)return;const a=b.dataset.act,x=S.dateOpts.find(d=>d.id===b.dataset.id);
  if(a==='adddates'){addingDates=true;if(b.tagName==='A')return;render();$('#dfStart')?.focus()}
  else if(a==='canceldates'){addingDates=false;render()}
  else if(a==='dvote'&&x){if(!knowMe())return alertNote(HH('Pick your household','Pick your name')+' first so your answer counts.');
    const v=Number(b.dataset.v),votes={...(x.votes||{})};if(votes[me]===v)delete votes[me];else votes[me]=v;
    // The whole votes object is sent, so taking an answer back (removing a key) sticks.
    await store.put('ideas',x.id,{...strip(x),votes})}
  else if(a==='godates'&&x){const old={start:S.settings?.start||'',end:S.settings?.end||''};
    await saveSettings({...S.settings,start:x.start,end:x.end});render();
    showUndo(`Set the trip for ${fmtRange(x.start,x.end)}`,async()=>{await saveSettings({...S.settings,...old});render()})}
});
document.addEventListener('submit',async ev=>{
  const f=ev.target;if(f.id!=='datef')return;ev.preventDefault();if(readOnly)return;
  const start=$('#dfStart').value,end=$('#dfEnd').value;if(!start||!end)return;
  if(end<start)return alertNote('Checkout needs to be on or after check-in.');
  if(S.dateOpts.some(d=>d.start===start&&d.end===end))return alertNote('Those dates are already on the list.');
  if(f.contains(document.activeElement))document.activeElement.blur();
  addingDates=false;await store.put('ideas',newId(),{kind:'dates',start,end,by:me||'',votes:knowMe()?{[me]:1}:{},createdAt:Date.now()});render();
});

/* ---------- Places to stay: a shortlist the group votes on ----------
   While a trip is "still picking a place" (settings.deciding), Home opens with the top few
   places and a link to the full list (#places). Each place: name, listing link, total price,
   bedrooms, sleeps, area, note, and a thumbs up or down from each household. The app shows
   the price per household (or person) and per night. "We booked this one" fills in the trip's
   place name, address and dates, adds the cost to the house payment plan, and ends deciding.
   Saved in the 'ideas' collection with kind 'place':
     { kind:'place', title, link, price, beds, sleeps, area, note, by, votes:{id: 1 | -1},
       status: '' | 'gone' | 'booked', createdAt } */
let editPlace=null,bookPlace=null,addingPlace=false;
const deciding=()=>!!S.settings?.deciding;
// Scoring and ranking live in js/plan.js (tested).
const placeScore=x=>scorePlace(x,ids());
const sortedPlaces=()=>rankPlaces(S.places,ids());
function placeForm(x){x=x||{};const id=x.id?'pe':'pn';
  return `<form class="box placef" id="${x.id?'placeEdit':'placeNew'}" ${x.id?`data-id="${esc(x.id)}"`:''}>
    <label>Name<input id="${id}Name" placeholder="e.g. Blue house on Ocean Blvd" required maxlength="80" value="${esc(x.title||'')}"></label>
    <label>Listing link <span class="hint">optional, like an Airbnb or VRBO page</span><input id="${id}Link" inputmode="url" placeholder="https://" value="${esc(x.link||'')}"></label>
    <div class="two"><label>Total price <span class="hint">for the whole stay</span><input id="${id}Price" inputmode="decimal" placeholder="$0.00" value="${x.price?esc(x.price):''}"></label><label>Where <span class="hint">optional</span><input id="${id}Area" placeholder="Area or town" maxlength="60" value="${esc(x.area||'')}"></label>
    <label>Bedrooms<input id="${id}Beds" type="number" min="0" max="50" inputmode="numeric" value="${esc(x.beds??'')}"></label><label>Sleeps<input id="${id}Sleeps" type="number" min="0" max="100" inputmode="numeric" value="${esc(x.sleeps??'')}"></label></div>
    <label>Notes <span class="hint">optional</span><input id="${id}Note" placeholder="Pool, parking, close to things, etc." maxlength="200" value="${esc(x.note||'')}"></label>
    <div class="bar" style="margin:0"><button class="b small" type="submit">${x.id?'Save':'Add place'}</button><button type="button" class="b ghost small" data-act="cancelplace">Cancel</button></div></form>`}
function bookForm(x){const s=S.settings||{},hx=houseExp();
  return `<form class="box" id="bookf" data-id="${esc(x.id)}"><div class="t">Booked ${esc(x.title)}?</div><p class="hint" style="margin:0">This fills in the trip's place and dates${hx?'':`, and adds the cost to the ${esc(ST().lower)} payment plan so everyone can pay back whoever booked it`}.</p>
    <div class="two"><label>Booked by<select id="bkBy">${optsHouseholds(me||households()[0]?.id)}</select></label><label>Final total<input id="bkPrice" inputmode="decimal" placeholder="$0.00" value="${x.price?esc(x.price):''}"></label>
    <label>Check-in<input id="bkStart" type="date" value="${esc(s.start||'')}"></label><label>Checkout<input id="bkEnd" type="date" value="${esc(s.end||'')}"></label></div>
    <label>Address <span class="hint">optional</span><input id="bkAddr" placeholder="Street, city, state" value="${esc(s.address||'')}"></label>
    ${hx?`<p class="hint" style="margin:0">There's already a ${esc(ST().lower)} cost under Money, so it's left as is.</p>`:''}
    <div class="bar" style="margin:0"><button class="b small" type="submit">We booked it</button><button type="button" class="b ghost small" data-act="cancelplace">Cancel</button></div></form>`}
function placeCard(x){
  if(editPlace===x.id&&!readOnly)return placeForm(x);
  if(bookPlace===x.id&&!readOnly)return bookForm(x);
  const sc=placeScore(x),mine=(x.votes||{})[me]||0,n=households().length,nights=Math.max(0,tripDays().length-1);
  const price=Number(x.price)||0,link=String(x.link||'').startsWith('https://')?`<a href="${esc(x.link)}" target="_blank" rel="noopener">Open listing</a>`:'';
  const facts=[x.area?esc(x.area):'',x.beds?`${esc(x.beds)} ${plural(Number(x.beds),'bedroom')}`:'',x.sleeps?`sleeps ${esc(x.sleeps)}`:''].filter(Boolean).join(' · ');
  const tag=x.status==='booked'?'<span class="chip booked">Booked</span> ':x.status==='gone'?'<span class="chip">No longer available</span> ':'';
  const vote=(v,label,count)=>`<button class="b small${mine===v?'':' ghost'}" data-act="pvote" data-id="${esc(x.id)}" data-v="${v}" aria-pressed="${mine===v}" aria-label="${v>0?'Like':'Not for us'}, ${count}" ${readOnly||!knowMe()?'disabled':''}>${label} ${count}</button>`;
  return `<div class="mcard place${x.status==='gone'?' gone':''}"><div class="t">${tag}${esc(x.title)}</div>${facts?`<div class="m">${facts}</div>`:''}
    ${price?`<div class="big">${money(price)}</div><div class="m">about ${money(price/(n||1))} per ${HH('household','person')}${nights?` · ${money(price/nights)} a night`:''}</div>`:''}
    ${x.note?`<div class="m">${esc(x.note)}</div>`:''}${link?`<div class="m">${link}</div>`:''}
    ${x.status==='booked'?'':`<div class="bar" style="margin:8px 0 0">${vote(1,'👍',sc.up)}${vote(-1,'👎',sc.down)}${sc.ups.length?`<span class="hint">${sc.ups.map(id=>esc(nameOf(id))).join(', ')}</span>`:''}</div>`}
    ${x.by?`<div class="hint" style="margin-top:6px">Added by ${esc(nameOf(x.by))}</div>`:''}
    ${readOnly||x.status==='booked'?'':`<div class="bar" style="margin:8px 0 0">${deciding()&&x.status!=='gone'?`<button class="b small" data-act="bookplace" data-id="${esc(x.id)}">We booked this one</button>`:''}<button class="b ghost small" data-act="editplace" data-id="${esc(x.id)}">Edit</button><button class="b ghost small" data-act="goneplace" data-id="${esc(x.id)}">${x.status==='gone'?'Available again':'No longer available'}</button><button class="x" data-act="del" data-col="ideas" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">×</button></div>`}</div>`}
/** Home, while deciding: the top three, and a way to add one. */
function placesHome(){
  const list=sortedPlaces().filter(x=>x.status!=='gone'),top=list.slice(0,3);
  let h=sec('Where should we stay?','#places',S.places.length?`See all ${S.places.length}`:'');
  if(!top.length)return h+card(`<div class="m">Nobody has added a place yet. Paste an Airbnb or VRBO link with the price, and everyone can vote.</div>${readOnly?'':'<div class="bar" style="margin:8px 0 0"><a class="b small" href="#places" data-act="addplace">Add a place</a></div>'}`);
  h+=top.map(placeCard).join('');
  if(!readOnly)h+=`<div class="bar"><a class="b ghost small" href="#places" data-act="addplace">Add a place</a></div>`;
  return h;
}
function vPlaces(){
  let h=banner()+band('Where should we stay?','grn',deciding()?`Add places you like, then thumbs up or down. Prices show per ${HH('household','person')}. When one is booked, tap "We booked this one."`:'The places the group compared.');
  if(!knowMe()&&!readOnly)h+=`<div class="note">${HH('Pick your household','Pick your name')} on <a href="#mine">Home</a> to vote.</div>`;
  h+=sortedPlaces().map(placeCard).join('')||'<p class="empty">No places yet.</p>';
  if(!readOnly)h+=addingPlace?placeForm():`<div class="bar"><button class="b" data-act="addplace">Add a place</button></div>`;
  return h;
}
const readPlace=pre=>({title:$('#'+pre+'Name').value.trim(),link:$('#'+pre+'Link').value.trim(),price:parseAmt($('#'+pre+'Price').value)||0,
  area:$('#'+pre+'Area').value.trim(),beds:$('#'+pre+'Beds').value===''?'':Number($('#'+pre+'Beds').value),sleeps:$('#'+pre+'Sleeps').value===''?'':Number($('#'+pre+'Sleeps').value),note:$('#'+pre+'Note').value.trim()});
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b||readOnly)return;const a=b.dataset.act,x=S.places.find(p=>p.id===b.dataset.id);
  if(a==='addplace'){addingPlace=true;editPlace=null;bookPlace=null;if(view!=='places')return;ev.preventDefault();render();$('#pnName')?.focus()}
  else if(a==='cancelplace'){addingPlace=false;editPlace=null;bookPlace=null;render()}
  else if(a==='editplace'&&x){editPlace=x.id;bookPlace=null;addingPlace=false;render();$('#peName')?.focus()}
  else if(a==='bookplace'&&x){bookPlace=x.id;editPlace=null;addingPlace=false;render()}
  else if(a==='goneplace'&&x)await store.put('ideas',x.id,{...strip(x),status:x.status==='gone'?'':'gone'});
  else if(a==='pvote'&&x){if(!knowMe())return alertNote(HH('Pick your household','Pick your name')+' first (on Home) so your vote counts.');
    const v=Number(b.dataset.v),votes={...(x.votes||{})};if(votes[me]===v)delete votes[me];else votes[me]=v;await store.put('ideas',x.id,{...strip(x),votes})}
  else if(a==='startdeciding'){await saveSettings({...S.settings,deciding:true});location.hash='#places'}
  // Turned on by mistake, or booked elsewhere: stop showing "Where should we stay?".
  else if(a==='stopdeciding'){await saveSettings({...S.settings,deciding:false});render()}
});
document.addEventListener('submit',async ev=>{
  const f=ev.target;if(!['placeNew','placeEdit','bookf'].includes(f.id))return;ev.preventDefault();if(readOnly)return;
  if(f.contains(document.activeElement))document.activeElement.blur();
  if(f.id==='placeNew'){const d=readPlace('pn');if(!d.title)return;addingPlace=false;
    await store.put('ideas',newId(),{kind:'place',...d,by:me||'',votes:knowMe()?{[me]:1}:{},status:'',createdAt:Date.now()});render();return}
  const x=S.places.find(p=>p.id===f.dataset.id);if(!x)return;
  if(f.id==='placeEdit'){const d=readPlace('pe');if(!d.title)return;editPlace=null;await store.put('ideas',x.id,{...strip(x),...d});render();return}
  // We booked this one.
  const by=$('#bkBy').value,price=parseAmt($('#bkPrice').value),start=$('#bkStart').value,end=$('#bkEnd').value,addr=$('#bkAddr').value.trim();
  if(!price&&!houseExp())return amtCheck($('#bkPrice'),'2400.00');
  if(start&&end&&end<start)return alertNote('Checkout needs to be on or after check-in.');
  bookPlace=null;
  await store.put('ideas',x.id,{...strip(x),status:'booked',price:price||x.price||0});
  if(!houseExp()&&price)await store.put('expenses',newId(),{item:x.title||ST().item,amount:price,paidBy:by,date:start||today(),shares:evenShares(),house:true,createdAt:Date.now()});
  await saveSettings({...S.settings,place:x.title,address:addr||S.settings?.address||'',start,end,deciding:false,bookedPlace:x.id});
  location.hash='#house';alertNote(`Booked ${x.title}. The cost is split evenly; change the split or the payment plan here.`);
});

/* ---------- Render + events ---------- */
function render(){
  pending=false;
  if(!trip)return renderHome();
  document.body.classList.remove('home');
  // Trips that mostly eat out keep Groceries off the tab bar (it's still linked from Home).
  document.body.classList.toggle('mealsout',S.ready&&!S.missing&&mealsOf(S.settings)==='out');
  applyTheme(S.ready&&!S.missing?themeOf(S.settings):myTrips().find(t=>t.secret===trip)?.theme);
  if(!S.ready){$('#main').innerHTML=S.stale?'<div class="note warn">Can\'t reach the trip right now. Check your internet connection. This page keeps trying.</div>':'<p class="empty">Loading the trip…</p>';return}
  if(S.missing)return renderMissing();
  const s=S.settings||{},name=s.name||APP_NAME;$('#tripName').textContent=name;document.title=name;
  const when=fmtRange(s.start,s.end);
  // Still deciding: say so instead of "Set up your trip to start".
  const status=!s.start&&deciding()?'Picking dates and a place to stay':!s.start?'Picking dates':deciding()?'Picking a place to stay':'';
  $('#tripSub').textContent=[s.place,s.address,when,status].filter(Boolean).join(' · ')||'Set up your trip to start';
  const tab=['balances','house','expenses','payments'].includes(view)?'money':['places','dates'].includes(view)?'mine':view;
  document.querySelectorAll('#tabs a').forEach(x=>x.classList.toggle('on',x.dataset.v===tab));
  {const open=openNights().length;$('#tabs a[data-v=days] .tl').innerHTML='Agenda'+(open?` <span class="cnt">${open}</span>`:'')}
  {const n=unclaimedPacking();$('#tabs a[data-v=packing] .tl').innerHTML='Packing'+(n?` <span class="cnt">${n}</span>`:'')}
  const V={dates:vDates,places:vPlaces,mine:vMine,days:vDays,packing:vPacking,groceries:vGroceries,balances:vBalances,house:vHouse,expenses:vExpenses,setup:vSetup};
  $('#main').innerHTML=(V[view]||vMine)();
  scrollToToday();
  if(!Q&&S.ready&&!S.stale)setTimeout(maybeQuestionnaire,0);
}
function rerenderShares(){const el=$('#shareRows');if(el)el.innerHTML=sharesHtml()}
const store={
  async put(col,id,data){if(readOnly)return;try{await backend.put(col,id,data)}catch(e){fail(e)}},
  async del(col,id){if(readOnly)return;try{await backend.del(col,id)}catch(e){fail(e)}}
};
function fail(e){console.error(e);alertNote(e&&e.code==='gone'?'Someone else just removed that, so your change wasn\'t saved.':String(e&&e.code).startsWith('pin_')?'That didn\'t save: this trip has an edit PIN, and this device doesn\'t have the current one.':'That didn\'t save. Try again in a moment.')}
/* ---------- Undo ----------
   Deleting takes one tap. A note at the bottom says what went and offers Undo for a few
   seconds, which saves the same records back (same ids, so claims and packed checks return). */
let undoTimer=0;
async function removeWithUndo(col,ids){
  const recs=ids.map(id=>[...(S[col]||[]),...(col==='ideas'?[...S.places,...S.dateOpts]:[])].find(x=>x.id===id)).filter(Boolean);
  if(!recs.length)return;
  // Close any edit form for what's going, and let go of the cursor so the screen redraws.
  editGro=null;editPack=null;if(editing&&ids.includes(editing)){editing=null;draft=null}
  document.activeElement?.blur?.();
  for(const r of recs)await store.del(col,r.id);
  render();
  const r=recs[0],text=recs.length>1?`Removed ${recs.length} items`
    :col==='payments'?`Removed the payment from ${nameOf(r.from)} to ${nameOf(r.to)}`:`Removed “${r.item||r.title||'item'}”`;
  showUndo(text,async()=>{for(const r of recs)await store.put(col,r.id,strip(r));render()});
}
function showUndo(text,undo){
  let t=$('#undo');
  if(!t){document.body.insertAdjacentHTML('beforeend','<div id="undo" class="undo" role="status" aria-live="polite"></div>');t=$('#undo')}
  t.innerHTML=`<span>${esc(text)}</span><button type="button" class="b small">Undo</button>`;
  t.classList.add('show');clearTimeout(undoTimer);
  const hide=()=>{t.classList.remove('show');clearTimeout(undoTimer)};
  t.querySelector('button').onclick=async()=>{hide();try{await undo()}catch(e){alertNote('That couldn\'t be put back. Try adding it again.')}};
  undoTimer=setTimeout(hide,7000);
}
function alertNote(t){const m=$('#main');m.querySelector('.tmp')?.remove();m.insertAdjacentHTML('afterbegin',`<div class="note warn tmp">${esc(t)}</div>`);window.scrollTo({top:0,behavior:'smooth'})}
// Every setting is written out, defaults included: saving only sends what changed, and a
// field left out would keep its old value (switching back to "Mostly cooking in" wouldn't stick).
const saveSettings=s=>store.put('settings','settings',{name:s.name||'',theme:THEME_IDS.includes(s.theme)?s.theme:undefined,place:s.place||'',address:s.address||'',playlist:s.playlist||'',music:s.music&&typeof s.music==='object'?s.music:undefined,grocerySections:s.grocerySections&&typeof s.grocerySections==='object'?s.grocerySections:undefined,storeRun:s.storeRun===null?null:s.storeRun&&typeof s.storeRun==='object'?s.storeRun:undefined,lastStore:typeof s.lastStore==='string'?s.lastStore:undefined,meals:mealsOf(s),splitBy:s.splitBy==='person'?'person':'household',stay:stayOf(s),deciding:!!s.deciding,bookedPlace:typeof s.bookedPlace==='string'?s.bookedPlace:undefined,start:s.start||'',end:s.end||'',households:s.households||[],packGroups:Array.isArray(s.packGroups)?s.packGroups:packCats(),houseInfo:s.houseInfo||{}});
const strip=x=>{const{id,...rest}=x;return rest};
const busy=()=>{if(draft||editDay||editSlot||editPlace||bookPlace||(addingPlace&&view==='places')||(addingDates&&!S.settings?.start&&['mine','dates'].includes(view))||editArr||addingCat||planEdit||schedIdea||addPlanDay||editCrew||editGro||editPack||runForm||payForm)return true;const el=document.activeElement;return!!(el&&el.closest&&el.closest('#main form')&&el.value)};
const soft=()=>{busy()?pending=true:render()};
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending&&!busy())render()},0));
const blankDraft=extra=>({item:'',amount:'',date:today(),paidBy:me||households()[0]?.id,mode:'even',shares:Object.fromEntries(households().map(c=>[c.id,1])),...extra});

document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='method'){method=b.dataset.m;render()}
  else if(a==='newexp'){editing=null;draft=blankDraft();render();$('#fItem')?.focus()}
  else if(a==='newhouse'){nextDraft=blankDraft({item:ST().item,house:true,date:S.settings?.start||today()});location.hash='#expenses'}
  else if(a==='editexp'){const e=S.expenses.find(x=>x.id===b.dataset.id);if(!e)return;const sh={...(e.shares||{})},even=households().every(c=>Number(sh[c.id])===1);
    const d={item:e.item||'',amount:String(e.amount??''),date:e.date||today(),paidBy:e.paidBy,mode:even?'even':'custom',shares:sh,house:!!e.house,id:e.id};
    if(view!=='expenses'){nextDraft=d;location.hash='#expenses';return}editing=e.id;draft=d;render();window.scrollTo({top:0,behavior:'smooth'})}
  else if(a==='cancel'){draft=null;editing=null;render()}
  else if(a==='sh'){syncDraft();const id=b.dataset.id;draft.shares[id]=Math.max(0,Math.min(20,(draft.shares[id]||0)+Number(b.dataset.d)));rerenderShares()}
  else if(a==='allone'){syncDraft();households().forEach(c=>draft.shares[c.id]=1);rerenderShares()}
  // Switching to a custom split starts with only the payer at 1, so you add who's sharing it.
  else if(a==='mode'){syncDraft();const was=draft.mode;draft.mode=b.dataset.m;if(draft.mode==='custom'&&was!=='custom')households().forEach(c=>draft.shares[c.id]=c.id===draft.paidBy?1:0);render()}
  else if(a==='del'){await removeWithUndo(b.dataset.col,[b.dataset.id])}
  else if(a==='markpaid'){b.disabled=true;b.textContent='Saving…';await store.put('payments',newId(),{from:b.dataset.f,to:b.dataset.t,amount:Number(b.dataset.a),date:today(),note:'Settled up',createdAt:Date.now()})}
  else if(a==='editday'){editDay=b.dataset.d;editKind=null;render();($('#dChef')||$('#dPlace'))?.focus()}
  else if(a==='editslot'){editSlot={d:b.dataset.d,k:b.dataset.k};editDay=null;render();$('#sPlace')?.focus()}
  else if(a==='cancelslot'){editSlot=null;render()}
  else if(a==='dinkind'){editKind=b.dataset.k;render()}
  else if(a==='cancelday'){editDay=null;editKind=null;render()}
  else if(a==='editarr'){editArr=b.dataset.id;render()}
  else if(a==='cancelarr'){editArr=null;render()}
  else if(a==='tmode'){const m=b.dataset.m;$('#tMode').value=m;b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));$('#fromWrap').hidden=m!=='drive';$('#rideWrap').hidden=m!=='ride';$('#timesWrap').hidden=m==='ride';$('#arrLbl').textContent=m==='fly'?'Lands':'Gets in';$('#depLbl').textContent=m==='fly'?'Flies out':'Heads home'}
  else if(a==='claim'){const x=S.items.find(i=>i.id===b.dataset.id);if(!x)return;if(!me){alertNote('Pick your '+HH('household','name')+' first, at the top of the list.');$('#meSel')?.focus();return}
    const w=whoArr(x);await store.put('items',x.id,{...strip(x),who:w.includes(me)?w.filter(i=>i!==me):[...w,me]})}
  else if(a==='got'){const x=S.items.find(i=>i.id===b.dataset.id);if(!x)return;await store.put('items',x.id,{...strip(x),got:b.checked})}
  else if(a==='cleargot'){await removeWithUndo('items',S.items.filter(x=>x.kind==='grocery'&&x.got).map(x=>x.id))}
  else if(a==='editplan'){planEdit=true;render()}
  else if(a==='cancelplan'){planEdit=false;render()}
  else if(a==='parts'){const n=Number(b.dataset.n),f=$('#planf');const keep=[0,1,2].map(k=>$('#plD'+k)?.value||'');$('#plParts').value=n;b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));f.querySelector('.two').innerHTML=PART_NAMES[n].map((nm,k)=>`<label>${nm} due<input type="date" id="plD${k}" value="${esc(keep[k])}"></label>`).join('')}
  else if(a==='hpay'){const key='hp'+b.dataset.c+b.dataset.a;if(armed!==key){armed=key;const o=b.textContent;b.textContent='Mark paid?';setTimeout(()=>{if(armed===key){armed=null;b.textContent=o}},3000);return}armed=null;const e=houseExp();if(!e)return;b.disabled=true;await store.put('payments',newId(),{from:b.dataset.c,to:e.paidBy,amount:Number(b.dataset.a),date:today(),note:ST().noun,house:true,createdAt:Date.now()})}
  else if(a==='dtab'){daysTab=b.dataset.t;render()}
  else if(a==='vote'){const x=S.ideas.find(i=>i.id===b.dataset.id);if(!x)return;if(!me){alertNote('Pick your '+HH('household','name')+' first (on Home) so your vote counts.');return}const v=voteArr(x);await store.put('ideas',x.id,{...strip(x),votes:v.includes(me)?v.filter(i=>i!==me):[...v,me]})}
  else if(a==='sched'){schedIdea=b.dataset.id;render()}
  else if(a==='cancelsched'){schedIdea=null;render()}
  else if(a==='unsched'){const x=S.ideas.find(i=>i.id===b.dataset.id);if(!x)return;await store.put('ideas',x.id,{...strip(x),day:'',time:''})}
  else if(a==='addplan'){addPlanDay=b.dataset.d;render();$('#daTitle')?.focus()}
  else if(a==='canceladd'){addPlanDay=null;render()}
  else if(a==='qme'){Q.me=b.dataset.id;renderQ()}
  else if(a==='qmode'){qSync();Q.mode=b.dataset.m;renderQ()}
  else if(a==='qnight'){qSync();const d=b.dataset.d;Q.nights=Q.nights.includes(d)?Q.nights.filter(x=>x!==d):[...Q.nights,d];renderQ()}
  else if(a==='qclaim'){const id=b.dataset.id;Q.claims=Q.claims.includes(id)?Q.claims.filter(x=>x!==id):[...Q.claims,id];b.classList.toggle('on')}
  else if(a==='qadd'){qSync();Q.adds.splice(Number(b.dataset.i),1);renderQ()}
  else if(a==='qnext'){qSync();if(Q.steps[Q.step]==='who'&&!Q.me)return;Q.step++;renderQ()}
  else if(a==='qback'){qSync();Q.step--;renderQ()}
  else if(a==='qskip'){qSync();if(Q.me&&Q.step>0){await finishQ();return}try{localStorage.setItem(qKey(),'1')}catch(e){}Q=null;renderQ()}
  else if(a==='qdone'){b.disabled=true;b.textContent='Saving…';await finishQ()}
  else if(a==='openq'){try{localStorage.removeItem(qKey())}catch(e){}openQ()}
  else if(a==='pickme'){me=b.dataset.id;try{localStorage.setItem(meKey(),me)}catch(e){}render()}
  else if(a==='switchme'){ev.preventDefault();me='';try{localStorage.removeItem(meKey())}catch(e){}render()}
  else if(a==='editcrew'){editCrew=true;render();$('#cAd')?.focus()}
  else if(a==='cancelcrew'){editCrew=false;render()}
  else if(a==='copy'){const v=b.dataset.v||'';try{await navigator.clipboard.writeText(v);const o=b.textContent;b.textContent='Copied';setTimeout(()=>b.textContent=o,1500)}catch(e){alertNote('Copy didn\'t work here. It\'s: '+v)}}
  else if(a==='newcat'){addingCat=true;render();$('#catName')?.focus()}
  else if(a==='cancelcat'){addingCat=false;render()}
  else if(a==='rmcat'){const g=b.dataset.g,key='cat'+g;if(armed!==key){armed=key;b.textContent='Tap again to remove '+g;return}armed=null;const cats=packCats().filter(x=>x!==g);packTab=cats[0]||'';await saveSettings({...S.settings,packGroups:cats})}
  else if(a==='rename'){const v=$('#n_'+CSS.escape(b.dataset.id))?.value.trim();if(!v)return;await saveSettings({...S.settings,households:households().map(c=>c.id===b.dataset.id?{...c,name:v}:c)})}
  else if(a==='rmhousehold'){const key='rm'+b.dataset.id;if(armed!==key){armed=key;b.textContent='Tap again to remove';return}armed=null;await saveSettings({...S.settings,households:households().filter(c=>c.id!==b.dataset.id)})}
});
function syncDraft(){if(!draft)return;const i=$('#fItem'),m=$('#fAmt'),p=$('#fPaid'),d=$('#fDate');if(i)draft.item=i.value;if(m)draft.amount=m.value;if(p)draft.paidBy=p.value;if(d)draft.date=d.value}
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&Q){Q=null;renderQ()}});
document.addEventListener('input',ev=>{if(ev.target.id==='fAmt'){syncDraft();rerenderShares()}});
document.addEventListener('change',ev=>{if(ev.target.id==='meSel'){me=ev.target.value;try{localStorage.setItem(meKey(),me)}catch(e){}render()}});
const amtCheck=(el,ex)=>{el.setCustomValidity('Enter an amount like '+ex);el.reportValidity();el.setCustomValidity('')};
document.addEventListener('submit',async ev=>{
  if(ev.target.id==='newtrip'||ev.target.id==='openlink')return;
  ev.preventDefault();const f=ev.target;
  // The add box on the questionnaire's "Bringing anything" question.
  if(f.id==='qOwnF'){const v=$('#qOwn').value.trim();if(!v||!Q)return;qSync();
    if(!Q.adds.some(t=>normalizeItem(t)===normalizeItem(v)))Q.adds.push(v);renderQ();$('#qOwn')?.focus();return}
  // Submitting by pressing Enter leaves the cursor in the form, which would hold off screen updates.
  if(f.contains(document.activeElement))document.activeElement.blur();
  if(f.id==='ef'){syncDraft();const amt=parseAmt(draft.amount);if(!amt)return amtCheck($('#fAmt'),'125.50');
    if(draft.mode==='even')draft.shares=Object.fromEntries(households().map(c=>[c.id,1]));
    if(!households().some(c=>draft.shares[c.id]>0))return alertNote('Give at least one '+HH('household','person')+' a share.');
    const id=editing||newId(),old=S.expenses.find(x=>x.id===id);
    const data={item:draft.item.trim()||'Expense',amount:amt,paidBy:draft.paidBy,date:draft.date||today(),shares:draft.shares,createdAt:old?.createdAt||Date.now()};
    if(draft.house){data.house=true;if(old){if(old.parts)data.parts=old.parts;if(old.dueDates)data.dueDates=old.dueDates}}const goHouse=draft.house;
    draft=null;editing=null;await store.put('expenses',id,data);if(goHouse)location.hash='#house'}
  else if(f.id==='pf'){const from=$('#pFrom').value,to=$('#pTo').value,amt=parseAmt($('#pAmt').value);
    if(from===to)return alertNote('Pick two different '+HH('households','people')+'.');if(!amt)return amtCheck($('#pAmt'),'109.00');
    payForm=false;await store.put('payments',newId(),{from,to,amount:amt,date:$('#pDate').value||today(),note:$('#pNote').value.trim(),createdAt:Date.now()});render()}
  else if(f.id==='hpf'){const e=houseExp(),amt=parseAmt($('#hAmt').value);if(!e)return;if(!amt)return amtCheck($('#hAmt'),'1200.00');
    await store.put('payments',newId(),{from:$('#hFrom').value,to:e.paidBy,amount:amt,date:$('#hDate').value||today(),note:ST().noun,house:true,createdAt:Date.now()})}
  else if(f.id==='tf'){
    await saveSettings({...(S.settings||{households:[]}),name:$('#tName').value.trim(),place:$('#tPlace').value.trim(),address:$('#tAddr').value.trim(),theme:$('#tTheme').value,meals:$('#tMeals').value,splitBy:$('#tSplit').value,stay:$('#tStay').value,start:$('#tStart').value,end:$('#tEnd').value})}
  else if(f.id==='planf'){const e=houseExp();if(!e)return;const n=Number($('#plParts').value)||1,dd=[...Array(n)].map((_,k)=>$('#plD'+k)?.value||'');planEdit=false;await store.put('expenses',e.id,{...strip(e),parts:n,dueDates:dd});render()}
  else if(f.id==='ideaf'){const t=$('#iTitle').value.trim(),l=$('#iLink').value.trim();if(!t)return;if(l&&!l.startsWith('https://'))return alertNote('Links need to start with https://');await store.put('ideas',newId(),{title:t,note:$('#iNote').value.trim(),link:l,by:me||'',votes:me?[me]:[],day:'',time:'',createdAt:Date.now()})}
  else if(f.classList.contains('sched')&&f.dataset.id){const x=S.ideas.find(i=>i.id===f.dataset.id);if(!x)return;schedIdea=null;await store.put('ideas',x.id,{...strip(x),day:$('#sDay').value,time:$('#sTime').value});render()}
  else if(f.id==='dayadd'){const t=$('#daTitle').value.trim();if(!t)return;const d=f.dataset.d;addPlanDay=null;await store.put('ideas',newId(),{title:t,note:'',link:'',by:me||'',votes:[],day:d,time:$('#daTime').value,createdAt:Date.now()});render()}
  else if(f.id==='crewf'){const pay={};PAY.forEach(([k])=>pay[k]=$('#pay_'+k).value.trim());const old=profOf(me);editCrew=false;await store.put('profiles',me,{...strip(old),adults:Math.max(0,Number($('#cAd').value)||0),kids:Math.max(0,Number($('#cKd').value)||0),ages:$('#cAges').value.trim(),needs:$('#cNeeds').value.trim(),pay});render()}
  else if(f.id==='hif'){await saveSettings({...S.settings,houseInfo:{checkin:$('#hiIn').value.trim(),checkout:$('#hiOut').value.trim(),code:$('#hiCode').value.trim(),parking:$('#hiPark').value.trim(),wifi:$('#hiWifi').value.trim(),wifiPw:$('#hiPw').value.trim(),notes:$('#hiNotes').value.trim()}});alertNote(ST().noun+' info saved.')}
  else if(f.id==='catf'){const v=$('#catName').value.trim();if(!v)return;const cats=packCats();addingCat=false;packTab=v;try{localStorage.setItem('packTab',v)}catch(e){}if(cats.some(c=>c.toLowerCase()===v.toLowerCase())){packTab=cats.find(c=>c.toLowerCase()===v.toLowerCase());render();return}await saveSettings({...S.settings,packGroups:[...cats,v]});render()}
  else if(f.id==='cf'){const v=$('#cNew').value.trim();if(!v)return;await saveSettings({...(S.settings||{}),households:[...households(),{id:'c'+newId(),name:v}]})}
  else if(f.id==='slotf'){const d=f.dataset.d,k=f.dataset.k,r0=S.dinners.find(x=>x.id===d)||{};
    const v={place:$('#sPlace').value.trim(),time:$('#sTime2').value,booked:$('#sBooked').value,link:$('#sLink').value.trim()};
    editSlot=null;await store.put('dinners',d,{...strip(r0),slots:{...(r0.slots||{}),[k]:v}});render()}
  else if(f.id==='dayf'){const d=f.dataset.d,r0=S.dinners.find(x=>x.id===d)||{},out=f.dataset.k==='out';
    // Both kinds of plan are kept, so switching a night back and forth loses nothing.
    const data=out?{...strip(r0),out:true,place:$('#dPlace').value.trim(),time:$('#dTime').value,booked:$('#dBooked').value,link:$('#dLink').value.trim()}
                  :{...strip(r0),out:false,chef:$('#dChef').value,dinner:$('#dDinner').value.trim(),drink:$('#dDrink').value.trim(),plan:r0.plan||''};
    // On a cooking trip, a night that was never switched stays unmarked.
    if(!out&&r0.out==null&&mealsOf(S.settings)!=='out')delete data.out;
    editDay=null;editKind=null;await store.put('dinners',d,data);render()}
  else if(f.id==='arrf'){const id=f.dataset.id,mode=$('#tMode').value;editArr=null;await store.put('travel',id,{...strip(ownTravel(id)),mode,rideWith:mode==='ride'?$('#tRide').value:'',from:mode==='drive'?$('#tFrom').value.trim():'',arriveDate:$('#aDate').value,arriveTime:$('#aTime').value,departDate:$('#lDate').value,departTime:$('#lTime').value,note:$('#aNote').value.trim()});render()}
  else if(f.dataset.kind){const it=f.querySelector('[name=item]').value.trim();if(!it)return;await store.put('items',newId(),{item:it,kind:f.dataset.kind,group:(f.querySelector('[name=group]')?.value||'').trim(),who:[],got:false,addedBy:me||'',createdAt:Date.now()})}
});



/* ---------- Opening a trip ---------- */
// Addresses look like  #<trip secret>/<screen>,  for example  #8fK2…/meals.
// The secret sits after the #, so browsers never send it to the web host.
// Links inside the app are plain  #meals  and get the trip added back here.
const VIEWS=['mine','days','packing','groceries','balances','house','expenses','setup','places','dates'];
// Older addresses still work: Dinners, Plans and Travel are now parts of Days.
const ALIAS={payments:'balances',agenda:'days',week:'days',meals:'days',plans:'days',itinerary:'days',ideas:'days',travel:'days',arrivals:'days',bring:'packing'};
const DAYS_TAB={ideas:'ideas',travel:'travel',arrivals:'travel'};
const M3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fmtRange(s,e){const a=pd(s),b=pd(e);if(!a||!b)return'';return M3[a.getMonth()]+' '+a.getDate()+'–'+(a.getMonth()===b.getMonth()?'':M3[b.getMonth()]+' ')+b.getDate()}

function parseHash(){
  let h='';try{h=decodeURIComponent(location.hash.slice(1))}catch(e){}
  const[a,b]=h.split('/');
  return backend.isSecret(a)?{secret:a,v:b||''}:{secret:'',v:a||''};
}
function openTripPage(secret){
  closeTrip();closeTrip=()=>{};trip=secret;S=blankS();Q=null;renderQ();me='';pinState='none';readOnly=false;
  if(!secret)return;
  created='';
  try{me=localStorage.getItem(meKey())||''}catch(e){}
  closeTrip=backend.openTrip(secret,
    snap=>{const first=!S.ready;Object.assign(S,snap,{ready:true,missing:false,stale:false});
      // Places to stay are saved with the ideas (kind 'place'), so no new storage was needed.
      S.places=S.ideas.filter(x=>x.kind==='place');S.dateOpts=S.ideas.filter(x=>x.kind==='dates');S.ideas=S.ideas.filter(x=>x.kind!=='place'&&x.kind!=='dates');rememberTrip();first?render():soft()},
    (status,detail)=>{if(status==='pin'){const was=readOnly;pinState=detail;readOnly=['missing','wrong','locked'].includes(detail);if(detail==='wrong'){try{localStorage.removeItem(pinKey())}catch(e){}}if(S.ready&&was!==readOnly)render()}
      else if(status==='missing'){S.missing=true;S.ready=true;render()}else if(status==='stale'){if(!S.stale){S.stale=true;S.ready?soft():render()}}else if(status==='ok'&&S.stale){S.stale=false;soft()}},
    (()=>{try{return localStorage.getItem(pinKey())||''}catch(e){return''}})());
}
function route(){
  let{secret,v}=parseHash();
  if(!secret&&trip&&VIEWS.includes(ALIAS[v]||v)){history.replaceState(null,'','#'+trip+'/'+v);secret=trip}
  if(secret!==trip)openTripPage(secret);
  if(ALIAS[v]==='days'||v==='days')daysTab=DAYS_TAB[v]||'days';
  const openPayForm=v==='payments';
  v=ALIAS[v]||v;view=VIEWS.includes(v)?v:'mine';
  draft=nextDraft;nextDraft=null;editing=draft&&draft.id?draft.id:null;if(draft)delete draft.id;
  editDay=null;editSlot=null;editPlace=null;bookPlace=null;editArr=pendingEditArr;pendingEditArr=null;schedIdea=null;addPlanDay=null;planEdit=false;addingCat=false;editCrew=false;editGro=null;editPack=null;homeGroAdded='';runForm=false;homeExpAdded='';receiptMsg='';payForm=openPayForm;
  wantToday=view==='days'&&daysTab==='days';
  render();window.scrollTo(0,0);if(draft)$('#fItem')?.focus();
  scrollToToday();
}
function renderMissing(){
  $('#tripName').textContent='Trip not found';$('#tripSub').textContent='';document.title='Trip not found';
  $('#main').innerHTML=`<p>We couldn't find a trip at this link. Check that you copied the whole link, or ask whoever sent it for a fresh copy.</p>${practice?'<p class="hint">In practice mode, trips only open in the browser they were started in.</p>':''}<a class="b" href="#">Go to your trips</a>`;
}

/* ---------- Trips this device remembers ---------- */
const TRIPS_KEY='tp:trips';
function myTrips(){try{const a=JSON.parse(localStorage.getItem(TRIPS_KEY)||'[]');return Array.isArray(a)?a.filter(t=>t&&backend.isSecret(t.secret)):[]}catch(e){return[]}}
function saveTrips(list){try{localStorage.setItem(TRIPS_KEY,JSON.stringify(list.slice(0,50)))}catch(e){}}
function remember(secret,s){saveTrips([{secret,name:s.name||'Trip',place:s.place||'',start:s.start||'',end:s.end||'',theme:themeOf(s)},...myTrips().filter(t=>t.secret!==secret)])}
function rememberTrip(){if(trip&&S.settings)remember(trip,S.settings)}

/* My Trips, sorted by the calendar: happening now, coming up, then past trips. Only the two most
   recent past trips show until "Show all" is tapped, so the page stays short over the years.
   The sorting rules are in js/plan.js (tested). */
let showAllPast=false;
const PAST_SHOWN=2;
const tripDates=t=>{const r=fmtRange(t.start,t.end)||(t.start?fmtDay(t.start):'');return r?r+(t.start?', '+t.start.slice(0,4):''):''};
const tripCard=(t,when)=>`<div class="trip" style="--c:var(--act)"><h3><a href="#${esc(t.secret)}" style="color:inherit">${esc(t.name)}</a><span>${esc(tripDates(t)||'Dates not set')}</span></h3>${t.place||when?`<p>${[t.place?esc(t.place):'',when].filter(Boolean).join(' · ')}</p>`:''}<div class="bar" style="margin:8px 0 0"><a class="b" href="#${esc(t.secret)}">Open</a><button class="b ghost small" data-act="forget" data-s="${esc(t.secret)}">Remove from this list</button></div></div>`;
function myTripsList(list){
  const t0=today(),g=groupTrips(list,t0);let h='';
  if(g.now.length){h+=band('Happening now','grn','');for(const t of g.now)h+=tripCard(t,'')}
  if(g.soon.length){h+=band('Coming up','blu','');
    for(const t of g.soon){const n=t.start?daysBetween(t0,t.start):null;h+=tripCard(t,n==null?'':n===1?'Tomorrow':`In ${n} days`)}}
  if(g.past.length){h+=band('Past trips','lav','');
    const shown=showAllPast?g.past:g.past.slice(0,PAST_SHOWN);
    for(const t of shown)h+=`<div class="pasttrip"><a href="#${esc(t.secret)}"><b>${esc(t.name)}</b><span>${esc([tripDates(t),t.place].filter(Boolean).join(' · '))}</span></a><button class="b ghost small" data-act="forget" data-s="${esc(t.secret)}" aria-label="Remove ${esc(t.name)} from this list">Remove</button></div>`;
    if(g.past.length>PAST_SHOWN)h+=`<div class="bar"><button class="b ghost small" data-act="allpast">${showAllPast?'Show fewer':`Show all ${g.past.length} past trips`}</button></div>`}
  return h+'<p class="hint">Trips opened on this device.</p>';
}
document.addEventListener('click',ev=>{if(ev.target.closest('[data-act=allpast]')){showAllPast=!showAllPast;renderHome()}});

/* ---------- Home page ---------- */
let created='';   // secret of a trip just started on this page
const hhInput=(v='')=>`<input class="ntHH" value="${esc(v)}" placeholder="Name" aria-label="Name" maxlength="60">`;
function renderHome(){
  document.body.classList.add('home');applyTheme('beach');document.title=APP_NAME;
  $('#tripName').textContent=APP_NAME;
  $('#tripSub').textContent='Plan a group trip from one link. Dates, places, meals, packing and money. No accounts.';
  let h='';
  h+=updateNote();
  if(backend.configProblem)h+=`<div class="note warn"><b>Setup problem:</b> ${esc(backend.configProblem)}</div>`;
  if(practice)h+='<div class="note">Practice mode: trips you start here are saved only in this browser on this device.</div>';
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  const openBox=`<form class="box" id="openlink"><label>Have a trip link? Paste it here<input id="olLink" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Trip link" required></label><div class="bar" style="margin:0"><button class="b small" type="submit">Open the trip</button></div></form>`;
  const firstVisitHere=standalone&&!myTrips().length&&!created;
  if(firstVisitHere)h+=band('Open your trip','blu','The home screen app keeps its own list of trips, separate from Safari. Paste your trip link once and it will be remembered here.')+openBox;
  // Your trips come first: opening a trip is what people do most. Starting one is rare.
  const list=myTrips();
  if(list.length&&!created)h+=myTripsList(list);
  if(!firstVisitHere&&!created)h+=openBox;
  if(created){
    const link=location.origin+location.pathname+'#'+created;
    h+=band('Your trip is ready','grn','Send this link to your group. Anyone with it can see and change the trip, so share it only with them.');
    h+=`<div class="mcard"><div class="sharelink">${esc(link)}</div><div class="bar"><button class="b" data-act="copy" data-v="${esc(link)}">Copy link</button><a class="b ghost" href="#${esc(created)}">Open the trip</a></div></div>`;
  }else{
    h+=band('Start a trip','grn','Takes a minute. You can change all of this later.');
    h+=`<form class="box" id="newtrip"><label>Trip name<input id="ntName" placeholder="Trip name" required maxlength="80"></label>
    ${stayPicker('ntStay','house')}
    <label class="checkrow"><input type="checkbox" id="ntDeciding"> We're still picking a place to stay</label>
    <label><span id="ntPlaceL">House name</span> <span class="hint">optional</span><input id="ntPlace" placeholder="House or rental name" maxlength="80"></label>
    ${themePicker('ntTheme','beach')}
    ${mealsPicker('ntMeals','cook')}
    <div class="two"><label>Check-in<input id="ntStart" type="date"></label><label>Checkout<input id="ntEnd" type="date"></label></div>
    <p class="hint" style="margin:-4px 0 0">Not sure yet? Leave the dates blank and the group can vote on a few options.</p>
    ${splitPicker('ntSplit','household')}
    <div><div style="font-weight:600;font-size:14px">Who's going</div><div class="hint">One name per household or person, to match the choice above.</div></div>
    <div id="ntList" style="display:grid;gap:8px">${hhInput()}${hhInput()}${hhInput()}</div>
    <div class="bar" style="margin:0"><button type="button" class="b ghost small" data-act="nthh">+ Add another</button></div>
    <div class="bar" style="margin:0"><button class="b" type="submit">Start the trip</button></div></form>`;
  }
  $('#main').innerHTML=h;
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='nthh'){$('#ntList').insertAdjacentHTML('beforeend',hhInput());$('#ntList').lastElementChild.focus()}
  else if(a==='makeit'){if(!me||readOnly)return;const d=b.dataset.d,r=dinnerOf(d);if(r.chef)return;b.disabled=true;b.textContent='Saving…';
    const{id,...rest}=r;await store.put('dinners',d,{dinner:'',drink:'',plan:'',...rest,chef:me})}
  else if(a==='gotravel'){pendingEditArr=me;location.hash='#travel'}
  else if(a==='quickexp'){nextDraft=blankDraft();location.hash='#expenses'}
  else if(a==='jumphouse'){ev.preventDefault();document.getElementById('houseinfo')?.scrollIntoView({behavior:'smooth'})}
  else if(a==='reloadapp'){reloadForUpdate()}
  else if(a==='hidetip'){try{localStorage.setItem('tp:hidetip','1')}catch(e){}render()}
  else if(a==='forget'){const key='forget'+b.dataset.s;if(armed!==key){armed=key;b.textContent='Tap again. The trip itself stays.';return}armed=null;saveTrips(myTrips().filter(t=>t.secret!==b.dataset.s));renderHome()}
});
document.addEventListener('submit',ev=>{
  if(ev.target.id!=='openlink')return;ev.preventDefault();
  const text=$('#olLink').value.trim(),m=text.match(/#([A-Za-z0-9_-]{22,64})(?:[/?]|$)/)||text.match(/^([A-Za-z0-9_-]{22,64})$/);
  if(!m)return alertNote('That doesn\'t look like a trip link. Copy the whole link from the message it came in, then paste it here.');
  location.hash='#'+m[1];
});
document.addEventListener('submit',async ev=>{
  if(ev.target.id!=='newtrip')return;ev.preventDefault();
  const name=$('#ntName').value.trim(),place=$('#ntPlace').value.trim(),start=$('#ntStart').value,end=$('#ntEnd').value;
  const names=[...document.querySelectorAll('.ntHH')].map(i=>i.value.trim()).filter(Boolean);
  if(!name)return;
  if(start&&end&&end<start)return alertNote('Checkout needs to be on or after check-in.');
  if(!names.length)return alertNote('Add at least one name.');
  if(new Set(names.map(n=>n.toLowerCase())).size!==names.length)return alertNote('Two names are the same.');
  const settings={name,place,theme:$('#ntTheme').value,meals:$('#ntMeals').value==='cook'?undefined:$('#ntMeals').value,stay:$('#ntStay').value==='house'?undefined:$('#ntStay').value,deciding:$('#ntDeciding').checked?true:undefined,splitBy:$('#ntSplit').value==='person'?'person':undefined,address:'',playlist:'',start,end,households:names.map(n=>({id:'h'+newId(),name:n})),packGroups:[...defCats($('#ntStay').value)],houseInfo:{}};
  const btn=ev.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Starting…';
  try{created=await backend.createTrip(settings);remember(created,settings);renderHome();window.scrollTo(0,0)}
  catch(e){console.error(e);btn.disabled=false;btn.textContent='Start the trip';alertNote(e.code==='too_many_trips'?'A lot of trips were started from here in the last hour. Try again later.':'That didn\'t work. Check your connection and try again.')}
});

/* ---------- Our packing: one checklist for a household ----------
   "For the group": shared items this household signed up for, plus "everyone brings their own".
     Packed checkmarks are kept in the household's profile (profiles[id].packed = [item ids]),
     so both partners see the same progress, and other households don't see them.
   "Just for us": items with kind 'personal' and owner = the household. Other households never
     see them in the app. They're stored with the trip like everything else, so they aren't
     secret from someone digging through a backup; they're just kept out of everyone else's way. */
/** Rename a packing item (and, on Everyone's list, move it to another category). */
let editPack=null;
function packEditForm(x,cats){
  const g=cats&&cats.length?`<label>Category<select id="peCat">${cats.map(c=>`<option ${c===x.group?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`:'';
  return `<form class="box packedit" data-id="${esc(x.id)}" style="margin:6px 0"><label>Item<input id="peName" value="${esc(x.item)}" maxlength="80" required></label>${g}<div class="bar" style="margin:0"><button class="b small" type="submit">Save</button><button type="button" class="b ghost small" data-act="cancelpack">Cancel</button><button type="button" class="b danger small" data-act="del" data-col="items" data-id="${esc(x.id)}">Remove</button></div></form>`;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='editpack'){editPack=b.dataset.id;render();$('#peName')?.focus()}
  else if(a==='cancelpack'){editPack=null;render()}
});
document.addEventListener('submit',async ev=>{
  const f=ev.target;if(!f.classList.contains('packedit'))return;ev.preventDefault();
  const x=S.items.find(i=>i.id===f.dataset.id);const name=$('#peName').value.trim();
  editPack=null;
  if(x&&name){const cat=$('#peCat')?.value;await store.put('items',x.id,{...strip(x),item:name,...(cat?{group:cat}:{})})}
  render();
});
/** Can this device see this item? Everything except other households' "just for us" items. */
const visibleItem=x=>x.kind!=='personal'||x.owner===me;
const packedIds=()=>new Set(Array.isArray(profOf(me).packed)?profOf(me).packed:[]);
function ourPackingItems(){
  const pk=packedIds();
  const group=S.items.filter(x=>isShared(x)&&(whoArr(x).includes(me)||whoArr(x).includes('all'))).sort(byCreated).map(x=>({x,packed:pk.has(x.id),own:false}));
  const own=S.items.filter(x=>x.kind==='personal'&&x.owner===me).sort(byCreated).map(x=>({x,packed:!!x.got,own:true}));
  return{group,own,total:group.length+own.length,done:[...group,...own].filter(i=>i.packed).length};
}
function ourPacking(){
  const{group,own,total,done}=ourPackingItems();
  let h=band(HH('Our packing','My packing'),'blu',total?`${done} of ${total} packed. Check things off as they go in the car.`:'Everything '+HH('your household is','you\'re')+' bringing, in one place.');
  const row=i=>i.own&&editPack===i.x.id&&!readOnly?packEditForm(i.x):`<div class="row" style="padding:0"><label class="chk${i.packed?' got':''}" style="border:0"><input type="checkbox" data-act="${i.own?'got':'packed'}" data-id="${esc(i.x.id)}" ${i.packed?'checked':''} ${readOnly?'disabled':''} aria-label="Packed: ${esc(i.x.item)}"><span>${esc(i.x.item)}${!i.own&&whoArr(i.x).includes('all')?' <span class="hint">everyone brings their own</span>':''}</span></label><div class="a">${i.own&&!readOnly?`<button class="b ghost small" data-act="editpack" data-id="${esc(i.x.id)}" aria-label="Edit ${esc(i.x.item)}">Edit</button>`:''}</div></div>`;
  h+='<div class="grp">For the group</div>'+(group.length?group.map(row).join(''):'<p class="empty">Nothing yet. Tap "I\'ll bring it" on anything in the other tabs.</p>');
  h+='<div class="grp">'+HH('Just for us','Just for me')+'</div><p class="hint" style="margin:6px 2px">'+HH('Only your household sees','Only you see')+' these in the app. Handy for things like a pack\'n\'play or a baby monitor.</p>';
  h+=own.map(row).join('');
  if(!readOnly)h+='<form class="add" id="ownf" style="grid-template-columns:minmax(0,1fr) auto"><input id="ownItem" aria-label="Add something just for '+HH('your household','you')+'" placeholder="Add something just for '+HH('us','me')+'" maxlength="80" required><button class="b small" type="submit">Add</button></form>';
  return h;
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='packed'){if(!me||readOnly)return;const p=profOf(me),cur=Array.isArray(p.packed)?p.packed:[];
    const next=b.checked?[...new Set([...cur,b.dataset.id])]:cur.filter(id=>id!==b.dataset.id);
    await store.put('profiles',me,{...strip(p),packed:next})}
  else if(a==='gotours'){packView='ours';try{localStorage.setItem('tp:packView','ours')}catch(e){}}  // the link then opens Packing
});
document.addEventListener('submit',async ev=>{
  if(ev.target.id!=='ownf')return;
  const item=$('#ownItem').value.trim();if(!item||!me)return;
  await store.put('items',newId(),{item,kind:'personal',owner:me,group:'',who:[],got:false,createdAt:Date.now()});
});

/* ---------- Music ----------
   Stored in the trip settings as
     music: { request: 'https://… song request form', playlists: [{ name, spotify, apple }] }
   Older trips kept a single link in settings.playlist; it's used as the song request link. */
const safeLink=u=>{u=String(u||'').trim();return u.startsWith('https://')?u:''};
const MUSIC_APPS=[['spotify','Spotify'],['apple','Apple Music']];
function musicOf(){
  const s=S.settings||{},m=s.music&&typeof s.music==='object'?s.music:{};
  return{request:safeLink(m.request)||safeLink(s.playlist),playlists:(Array.isArray(m.playlists)?m.playlists:[]).filter(p=>p&&String(p.name||'').trim())};
}
const preferredApp=()=>{try{return localStorage.getItem('tp:musicapp')||''}catch(e){return''}};

/** Home: the playlists (once shared) and the song request link. */
function musicSection(phase){
  const m=musicOf(),ready=m.playlists.filter(p=>MUSIC_APPS.some(([k])=>safeLink(p[k])));
  // The app this device used last goes first.
  const pref=preferredApp(),apps=[...MUSIC_APPS].sort((a,b)=>(b[0]===pref)-(a[0]===pref));
  let inner=ready.map(p=>`<div class="row" style="padding:8px 0"><div class="t">${esc(p.name)}</div><div class="a" style="flex-wrap:wrap;justify-content:flex-end">${apps.filter(([k])=>safeLink(p[k])).map(([k,l])=>`<a class="paybtn${k===pref?' pref':''}" href="${esc(safeLink(p[k]))}" target="_blank" rel="noopener" data-act="musicapp" data-app="${k}">${l}</a>`).join('')}</div></div>`).join('');
  if(!ready.length&&m.playlists.length&&phase!=='after')inner+=`<div class="m">Playlists: ${m.playlists.map(p=>esc(p.name)).join(', ')}. They'll show up here once they're shared.</div>`;
  if(m.request&&phase!=='after')inner+=`<div class="bar" style="margin:${inner?'10px':'0'} 0 0"><a class="b${ready.length?' ghost':''} small" href="${esc(m.request)}" target="_blank" rel="noopener">Suggest songs for the playlists</a></div>`;
  return inner?sec('Music')+card(inner):'';
}

/** Trip setup: one playlist's name and links. */
const playlistRow=(p={})=>`<div class="plrow"><input class="plName" value="${esc(p.name||'')}" aria-label="Playlist name" placeholder="Playlist name" maxlength="60"><button type="button" class="x" data-act="plrm" aria-label="Remove this playlist">×</button><input class="plSpotify" value="${esc(p.spotify||'')}" aria-label="Spotify link" placeholder="Spotify link" inputmode="url"><input class="plApple" value="${esc(p.apple||'')}" aria-label="Apple Music link" placeholder="Apple Music link" inputmode="url"></div>`;
function musicForm(){
  const m=musicOf();
  return band('Music','lav','Shows on everyone\'s Home tab. Add the song request link now, and the playlist links when you\'re ready to share them.')+
    `<form class="box" id="musicf"><label>Song request link <span class="hint">optional, like a Google Form, starts with https://</span><input id="muReq" placeholder="https://" inputmode="url" value="${esc(m.request)}"></label>
    <div><div style="font-weight:600;font-size:14px">Playlists</div><div class="hint">Paste a link for each app you made it in. A playlist shows on Home once it has a link.</div></div>
    <div id="plRows" style="display:grid;gap:10px">${(m.playlists.length?m.playlists:[{}]).map(playlistRow).join('')}</div>
    <div class="bar" style="margin:0"><button type="button" class="b ghost small" data-act="pladd">+ Add a playlist</button></div>
    <div class="bar" style="margin:0"><button class="b small" type="submit">Save music</button></div></form>`;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='musicapp'){try{localStorage.setItem('tp:musicapp',b.dataset.app)}catch(e){}}  // the link still opens
  else if(a==='pladd'){$('#plRows').insertAdjacentHTML('beforeend',playlistRow());$('#plRows').lastElementChild.querySelector('input').focus()}
  else if(a==='plrm'){b.closest('.plrow').remove()}
});
document.addEventListener('submit',async ev=>{
  if(ev.target.id!=='musicf')return;
  const request=$('#muReq').value.trim();
  if(request&&!request.startsWith('https://'))return alertNote('The song request link needs to start with https://');
  const playlists=[];
  for(const r of document.querySelectorAll('#plRows .plrow')){
    const p={name:r.querySelector('.plName').value.trim(),spotify:r.querySelector('.plSpotify').value.trim(),apple:r.querySelector('.plApple').value.trim()};
    if(!p.name&&!p.spotify&&!p.apple)continue;
    if(!p.name)return alertNote('Give each playlist a name.');
    for(const[k,l] of MUSIC_APPS)if(p[k]&&!p[k].startsWith('https://'))return alertNote(`The ${l} link for ${p.name} needs to start with https://`);
    playlists.push(p);
  }
  await saveSettings({...S.settings,playlist:'',music:{request,playlists}});
  alertNote('Music saved.');
});

/* ---------- Trip setup extras: edit PIN, start a new trip from this one, back up ---------- */
function setupExtras(){
  let h='';
  if(!readOnly){
    h+=band('Edit PIN','lav',pinState==='ok'?'On. People without the PIN can look but can\'t change anything, and the '+ST().lower+' info is hidden from them.':'Off. Anyone with the link can make changes.');
    if(practice)h+='<p class="hint">The edit PIN works once the app is connected to the shared database.</p>';
    else h+=`<form class="box" id="pinset"><label>${pinState==='ok'?'New PIN':'Choose a PIN'} <span class="hint">6 to 12 digits. Share it only with people who should make changes.</span><input id="pinNew" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12" required></label><div class="bar" style="margin:0"><button class="b small" type="submit">${pinState==='ok'?'Change PIN':'Turn on edit PIN'}</button>${pinState==='ok'?'<button type="button" class="b ghost small" data-act="pinoff">Turn off edit PIN</button>':''}</div></form>`;
  }
  h+=band('Start a new trip from this one','lav','Copies the '+HH('households','people')+', their details, the packing list with nobody signed up, and each '+HH('household\'s','person\'s')+' own packing list, all unchecked. Leaves out money, meals, plans, travel and '+ST().lower+' info.');
  h+=`<form class="box" id="copyf"><label>New trip name<input id="cpName" placeholder="Trip name" required maxlength="80"></label>${stayPicker('cpStay',stayOf(S.settings))}<label><span id="cpPlaceL">${ST().field==='Staying with'?'Staying with':ST().noun+' name'}</span> <span class="hint">optional</span><input id="cpPlace" placeholder="${esc(ST().name)}" maxlength="80" value="${esc(S.settings?.place||'')}"></label>${themePicker('cpTheme',themeOf(S.settings))}${mealsPicker('cpMeals',mealsOf(S.settings))}${splitPicker('cpSplit',S.settings?.splitBy)}<div class="two"><label>Check-in<input id="cpStart" type="date"></label><label>Checkout<input id="cpEnd" type="date"></label></div><div class="bar" style="margin:0"><button class="b small" type="submit">Start the new trip</button></div></form>`;
  h+=band('Back up','lav','Download everything in this trip. CSV opens in Excel, Numbers or Google Sheets. JSON is a complete copy for safekeeping.');
  h+='<div class="bar"><button class="b ghost small" data-act="exportcsv">Download CSV</button><button class="b ghost small" data-act="exportjson">Download JSON</button></div>';
  return h;
}

function download(name,type,text){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;
  document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
const fileBase=()=>((S.settings?.name||'trip').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()||'trip')+'-'+today();
function tripJson(){
  const out={exportedFrom:'Trip Planner',exportedAt:new Date().toISOString(),settings:S.settings};
  for(const c of backend.COLLECTIONS.slice(1))out[c]=c==='items'?S.items.filter(visibleItem):c==='ideas'?[...S.ideas,...S.places,...S.dateOpts]:S[c];
  return JSON.stringify(out,null,2);
}
/** One spreadsheet cell. Text that a spreadsheet could run as a formula gets a leading ' so it stays text. */
function csvCell(v){
  let t=String(v??'');
  if(/^[=+\-@\t\r]/.test(t)&&!/^-?\d+(\.\d+)?$/.test(t))t="'"+t;
  return /[",\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;
}
function tripCsv(){
  const rows=[['Section','Date','What','Who','Amount','Details']],amt=v=>(Number(v)||0).toFixed(2),join=a=>a.filter(Boolean).join('; ');
  for(const c of households()){const p=profOf(c.id);rows.push([HH('Household','Person'),'',c.name,'','',join([p.adults!=null?`${Number(p.adults)||0} adults`:'',Number(p.kids)?`${p.kids} kids${p.ages?' ('+p.ages+')':''}`:'',p.needs?'Food needs: '+p.needs:''])])}
  for(const e of [...S.expenses].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))))
    rows.push([e.house?ST().noun:'Expense',e.date||'',e.item||'',nameOf(e.paidBy),amt(e.amount),'Split: '+households().filter(c=>Number((e.shares||{})[c.id])>0).map(c=>c.name+(Number(e.shares[c.id])!==1?' x'+e.shares[c.id]:'')).join(', ')]);
  for(const p of [...S.payments].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))))
    rows.push(['Payment',p.date||'',p.note||'',nameOf(p.from)+' to '+nameOf(p.to),amt(p.amount),p.house?ST().noun+' payment':'']);
  {for(const d of [...S.dinners].sort((a,b)=>a.id.localeCompare(b.id)))for(const[k,l] of MEAL_SLOTS){const x=(d.slots||{})[k];if(x&&x.place)rows.push([l,d.id,x.place,x.booked?nameOf(x.booked):'','',[x.time?fmtTime(x.time):'',x.link||''].filter(Boolean).join(' · ')])}}
  for(const d of [...S.dinners].sort((a,b)=>a.id.localeCompare(b.id)))
    if(isOut(d))rows.push(['Dinner out',d.id,d.place||'',d.booked?nameOf(d.booked):'','',[d.time?fmtTime(d.time):'',d.link||''].filter(Boolean).join(' · ')]);
    else rows.push(['Dinner',d.id,d.dinner||'',d.chef?nameOf(d.chef):'','',d.drink?'Drink: '+d.drink:'']);
  for(const f of S.food)rows.push([{breakfast:'Breakfast',lunch:'Lunch',snack:'Snack'}[f.meal]||'Food','',f.item||'',f.where||'','','']);
  for(const x of S.dateOpts){const t=dateTally(x);rows.push(['Dates option',x.start||'',fmtRange(x.start,x.end),x.by?nameOf(x.by):'','',join([t.yes.length?'Works: '+t.yes.map(nameOf).join(', '):'',t.maybe.length?'Maybe: '+t.maybe.map(nameOf).join(', '):'',t.no.length?"Can't: "+t.no.map(nameOf).join(', '):''])])}
  for(const x of S.places)rows.push(['Place to stay','',x.title||'',x.by?nameOf(x.by):'',x.price?amt(x.price):'',join([x.status==='booked'?'Booked':x.status==='gone'?'No longer available':'',x.link,x.area,x.beds?x.beds+' bedrooms':'',x.sleeps?'sleeps '+x.sleeps:'',x.note,placeScore(x).up?'Likes: '+placeScore(x).up:''])]);
  for(const x of S.ideas)rows.push([x.day?'Plan':'Idea',x.day||'',x.title||'',x.by?nameOf(x.by):'','',join([x.time?'Time: '+fmtTime(x.time):'',x.note,x.link,voteArr(x).length?'Votes: '+voteArr(x).length:''])]);
  for(const x of [...S.items].filter(visibleItem).sort(byCreated))
    rows.push([x.kind==='grocery'?'Grocery':x.kind==='personal'?'Packing (just us)':'Packing','',x.item||'',whoArr(x).map(nameOf).join(', '),'',join([isShared(x)?x.group:x.kind==='grocery'?sectionLabel(sectionOf(x)):'',x.got?'Done':''])]);
  for(const a0 of S.travel){const a=travelOf(a0.id);
    rows.push(['Travel',a.arriveDate||'',a.via?'Riding with '+nameOf(a.rideWith):a.mode==='fly'?'Flying':'Driving',nameOf(a.id),'',join([a.from?'From '+a.from:'',a.arriveTime?'Arrives '+fmtTime(a.arriveTime):'',a.departDate?'Leaves '+a.departDate+(a.departTime?' '+fmtTime(a.departTime):''):'',a.note])])}
  return '﻿'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
}

document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='exportjson')download(fileBase()+'.json','application/json',tripJson());
  else if(a==='exportcsv')download(fileBase()+'.csv','text/csv;charset=utf-8',tripCsv());
  else if(a==='pinoff'){
    if(armed!=='pinoff'){armed='pinoff';b.textContent='Tap again to turn it off';return}armed=null;
    b.disabled=true;
    try{await backend.setPin('');try{localStorage.removeItem(pinKey())}catch(e){}pinState='none';render();alertNote('The edit PIN is off. Anyone with the link can make changes.')}
    catch(e){console.error(e);render();alertNote('That didn\'t work. Try again in a moment.')}
  }
});
document.addEventListener('submit',async ev=>{
  const f=ev.target;
  if(f.id==='pinf'){
    const v=$('#pinIn').value.trim();if(!v)return;const btn=f.querySelector('button');btn.disabled=true;btn.textContent='Checking…';
    let r='';try{r=await backend.tryPin(v)}catch(e){r='error'}
    if(r==='ok'){try{localStorage.setItem(pinKey(),v)}catch(e){}pinState='ok';readOnly=false;render()}
    else if(r==='none'){pinState='none';readOnly=false;render()}
    else{render();alertNote(r==='locked'?'Too many wrong PINs. Try again in 15 minutes.':r==='error'?'Couldn\'t check the PIN. Try again in a moment.':'That PIN isn\'t right.')}
  }
  else if(f.id==='pinset'){
    const v=$('#pinNew').value.trim();if(!/^[0-9]{6,12}$/.test(v))return alertNote('The PIN needs to be 6 to 12 digits.');
    const btn=f.querySelector('[type=submit]');btn.disabled=true;
    try{await backend.setPin(v);try{localStorage.setItem(pinKey(),v)}catch(e){}pinState='ok';render();alertNote('The edit PIN is on. Share it with the people who should make changes.')}
    catch(e){console.error(e);render();alertNote(String(e.code).startsWith('pin_')?'This device doesn\'t have the current PIN, so it can\'t change it.':'That didn\'t work. Try again in a moment.')}
  }
  else if(f.id==='copyf'){
    const name=$('#cpName').value.trim(),place=$('#cpPlace').value.trim(),start=$('#cpStart').value,end=$('#cpEnd').value;
    if(!name)return;if(start&&end&&end<start)return alertNote('Checkout needs to be on or after check-in.');
    const hs=households().map(c=>({id:c.id,name:c.name})),ids=hs.map(c=>c.id);
    const settings={name,place,theme:$('#cpTheme').value,meals:$('#cpMeals').value==='cook'?undefined:$('#cpMeals').value,stay:$('#cpStay').value==='house'?undefined:$('#cpStay').value,splitBy:$('#cpSplit').value==='person'?'person':undefined,address:'',playlist:'',start,end,households:hs,packGroups:packCats(),houseInfo:{},grocerySections:S.settings?.grocerySections||{}};
    const docs=[
      ...S.profiles.filter(p=>ids.includes(p.id)).map(p=>{const{packed,...rest}=strip(p);return{c:'profiles',i:p.id,d:rest}}),
      ...S.items.filter(x=>x.kind==='personal'&&ids.includes(x.owner)).map(x=>({c:'items',i:newId(),d:{item:x.item,kind:'personal',owner:x.owner,group:'',who:[],got:false,createdAt:x.createdAt||Date.now()}})),
      ...S.items.filter(x=>isShared(x)).map(x=>({c:'items',i:newId(),d:{item:x.item,kind:'packing',group:x.group||'',who:whoArr(x).includes('all')?['all']:[],got:false,createdAt:x.createdAt||Date.now()}})),
    ];
    const btn=f.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Starting…';
    try{const secret=await backend.createTrip(settings,docs);remember(secret,settings);created=secret;location.hash=''}
    catch(e){console.error(e);btn.disabled=false;btn.textContent='Start the new trip';alertNote(e.code==='too_many_trips'?'A lot of trips were started from here in the last hour. Try again later.':'That didn\'t work. Try again in a moment.')}
  }
});

/* ---------- Picking up new releases ----------
   GitHub lets phones keep a saved copy of the page for up to 10 minutes, and closing the
   home-screen app doesn't clear it. So whenever the app opens or comes back on screen, it
   asks for the latest page. If a newer release is out, it reloads, or, if you're in the
   middle of typing something, shows a "Reload" note instead so nothing you typed is lost. */
const MY_VERSION=new URL(import.meta.url).searchParams.get('v')||'';
window.tripPlannerVersion=MY_VERSION;
let updateReady='';
async function checkForUpdate(){
  if(!/^[0-9a-f]{8}$/.test(MY_VERSION))return; // a copy on your own computer: nothing to compare
  let latest='';
  try{
    // cache:'reload' gets a fresh copy and also refreshes the saved one, so the reload below uses it.
    const html=await (await fetch(location.href.split('#')[0],{cache:'reload'})).text();
    latest=(html.match(/app\.js\?v=([0-9a-f]{8})/)||[])[1]||'';
  }catch(e){return}
  if(!latest||latest===MY_VERSION)return;
  let tried='';try{tried=sessionStorage.getItem('tp:reloadedFor')||''}catch(e){}
  if(tried!==latest&&!busy()&&!Q){try{sessionStorage.setItem('tp:reloadedFor',latest)}catch(e){}location.reload();return}
  if(updateReady!==latest){updateReady=latest;trip?soft():renderHome()}
}
function reloadForUpdate(){
  // Add the release number to the address, so the browser can't hand back its old saved copy.
  location.replace(location.pathname+'?u='+updateReady+location.hash);
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkForUpdate()});

// While someone is typing, hide the bottom tab bar on phones so it doesn't sit on top of the keyboard.
const isField=el=>el&&el.matches&&el.matches('input:not([type=checkbox]):not([type=radio]),textarea,select');
document.addEventListener('focusin',e=>{if(isField(e.target))document.body.classList.add('typing')});
document.addEventListener('focusout',e=>{if(!isField(e.relatedTarget))document.body.classList.remove('typing')});

// The home screen app opens at whatever link it was saved with, often a tab like Days.
// Start it on Home instead. (Not after an update reload, which keeps you where you were.)
{const{secret,v}=parseHash(),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 if(standalone&&secret&&v&&!/[?&]u=/.test(location.search))history.replaceState(null,'','#'+secret)}
window.addEventListener('hashchange',route);
route();
checkForUpdate();
