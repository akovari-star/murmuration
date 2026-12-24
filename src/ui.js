const text={
 en:{
  brand:'The Living Sky',title:'Murmuration',
  lead:'At dusk, thousands of starlings gather above the water. Their shifting dance across the sky is called a murmuration.',
  body:'No bird leads the flock. Each starling follows the movements of about seven neighbors. A single turn can ripple through thousands of birds in seconds.',
  phones:'Headphones recommended',full:'Fullscreen · F',pause:'Pause · P',play:'Resume · P',skip:'Skip opening',camera:'Camera',
  eagle:'Summon eagle',blast:'Cannon',mute:'Mute · M',sound:'Sound on · M',hide:'Hide controls · H',settings:'Settings',close:'Close',
  count:'Flock size',quality:'Graphics',day:'Time of day',wind:'Wind',volume:'Volume',music:'Music',science:'Science view',speed:'Flight speed',reset:'Reset simulation',
  documentary:'Documentary',ground:'Lakeshore',bird:'Follow starling',eagleCam:'Follow eagle',free:'Free flight',aerial:'Aerial',
  low:'Economy',normal:'Balanced',high:'High',auto:'Automatic',alarm:'Alarm',directions:'Direction',links:'Neighbors',
  touchHint:'Touch and hold to fly · Drag to steer',freeHint:'Drag to look · WASD to fly · Q / E for height · Shift to accelerate · Scroll to glide',
  hidden:'Press H or tap the landscape to restore controls',blue:'Blue hour',gold:'Golden hour',dusk:'Dusk',
  waiting:'The eagle is already in flight',ended:'The eagle has left the lake',captured:'The eagle caught a starling',
  unavailable:'Fullscreen is unavailable in this browser',failed:'The scene could not start. Enable WebGL 2 and reload.'
 },
 hu:{
  brand:'Az élő égbolt',title:'Murmuráció',
  lead:'Alkonyatkor seregélyek ezrei gyűlnek össze a tó felett. A raj hullámzó égi táncát murmurációnak hívjuk.',
  body:'A rajnak nincs vezetője. Minden madár nagyjából hét szomszédja mozgásához igazodik. Ha egyikük irányt vált, a fordulat másodpercek alatt végigfuthat az egész rajon.',
  phones:'Fejhallgatóval még szebb az élmény',full:'Teljes képernyő · F',pause:'Szünet · P',play:'Folytatás · P',skip:'Bevezető átugrása',camera:'Kamera',
  eagle:'Sas jön',blast:'Ágyúdörrenés',mute:'Némítás · M',sound:'Hang be · M',hide:'Vezérlők elrejtése · H',settings:'Beállítások',close:'Bezárás',
  count:'Rajméret',quality:'Grafika',day:'Napszak',wind:'Szél',volume:'Hangerő',music:'Zene',science:'Tudományos nézet',speed:'Sebesség',reset:'Szimuláció újraindítása',
  documentary:'Dokumentumfilm',ground:'Tópart',bird:'Seregély követése',eagleCam:'Sas követése',free:'Szabad repülés',aerial:'Légifelvétel',
  low:'Takarékos',normal:'Kiegyensúlyozott',high:'Magas',auto:'Automatikus',alarm:'Riadalom',directions:'Irány',links:'Szomszédok',
  touchHint:'Tartsd az ujjad a képernyőn a repüléshez, húzással kormányozz.',freeHint:'Húzás – nézelődés · WASD – repülés · Q / E – magasság · Shift – gyorsítás · Görgetés – siklás',
  hidden:'A vezérlők visszahozásához nyomd meg a H gombot vagy koppints a tájra.',blue:'Kék óra',gold:'Aranyóra',dusk:'Alkonyat',
  waiting:'A sas már a levegőben van',ended:'A sas elhagyta a tavat',captured:'A sas elkapott egy seregélyt',
  unavailable:'A teljes képernyő itt nem érhető el',failed:'A jelenet nem indult el. Engedélyezd a WebGL 2-t és töltsd újra az oldalt.'
 }
}
const paths={
 full:'M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15',
 exit:'M9 3V9H3 M15 3V9H21 M21 15H15V21 M3 15H9V21',
 phones:'M3 15V12a9 9 0 0 1 18 0v3 M3 13q0-1 2-1h2v9H5q-2 0-2-2Z M21 13q0-1-2-1h-2v9h2q2 0 2-2Z',
 pause:'M7 5H9V19H7Z M15 5H17V19H15Z',play:'M6 4L20 12L6 20Z',skip:'M4 5L15 12L4 19Z M19 5V19',
 camera:'M3 6H14Q16 6 16 8V16Q16 18 14 18H3Q2 18 2 17V7Q2 6 3 6Z M16 10L22 7V17L16 14',
 eagle:'M1 4Q8 5 11 10L13 9L15 10Q18 6 23 5L19 12L14 14L15 19L10 20L11 14L6 12Z',
 blast:'M11 3L15 5L10 12L16 10L8 22L10 14L5 15Z M18 4L21 2 M18 15L21 17 M5 7L2 5',
 sound:'M3 9H7L12 5V19L7 15H3Z M16 9Q19 12 16 15 M19 6Q25 12 19 18',
 mute:'M3 9H7L12 5V19L7 15H3Z M16 9L22 15M22 9L16 15',
 options:'M3 6H11M15 6H21M3 12H6M10 12H21M3 18H14M18 18H21 M11 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M6 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M14 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 hide:'M3 3L21 21M10 5Q17 4 22 12Q21 14 19 16 M6 7Q3 9 2 12Q7 21 16 18 M10 10Q7 15 14 14',
 close:'M5 5L19 19 M19 5L5 19',reset:'M4 10A8.3 8.3 0 1 1 5 17 M3 4V10H9'
}
export const $=id=>document.getElementById(id)
export const modes=['documentary','ground','bird','eagle','free','aerial']
const modeLabel=m=>m==='eagle'?'eagleCam':m
function icon(el,name){
 el.querySelector('svg')?.remove()
 el.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="'+(name==='pause'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>')
}
function tip(el,title){el.title=title;el.setAttribute('aria-label',title)}
export function interfaceFor(state,actions){
 let lang='en'
 try{lang=localStorage.getItem('living-sky-language')||lang}catch{}
 let strings=text[lang]||text.en
 document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon))
 function setOptions(id,items){
  const el=$(id)
  el.replaceChildren()
  for(const [key,label] of items)el.add(new Option(label,key))
  el.value=state[id]
 }
 let timer
 function message(key){
  clearTimeout(timer)
  $('info').textContent=key?strings[key]:''
  timer=setTimeout(()=>$('info').textContent='',key==='freeHint'?7800:3200)
 }
 function panel(name){
  for(const [id,b] of [['cameras','camera'],['settings','options']]){
   const open=id===name&&$(id).hidden
   $(id).hidden=!open
   $(b).setAttribute('aria-expanded',open)
  }
  $('skip').hidden=!(state.opening&&$('settings').hidden&&$('cameras').hidden)
 }
 function refresh(){
  const m=state.mode
  $('camera').querySelector('span').textContent=strings[modeLabel(m)]
  ;[...$('cameras').children].forEach((el,i)=>el.setAttribute('aria-pressed',m===modes[i]))
  const paused=state.paused?'play':'pause',muted=state.volume===0
  icon($('pause'),paused);tip($('pause'),strings[paused])
  icon($('sound'),muted?'mute':'sound');tip($('sound'),strings[muted?'sound':'mute'])
  $('scienceKey').hidden=!state.science
  $('day').title=strings[state.day>.68?'gold':state.day>.33?'dusk':'blue']
  $('day').setAttribute('aria-valuetext',$('day').title)
  $('volume').value=state.volume*100
  document.body.classList.toggle('opening',state.opening)
  $('skip').hidden=!state.opening||!$('settings').hidden||!$('cameras').hidden
 }
 function localize(l){
  lang=l;strings=text[l]||text.en
  document.documentElement.lang=l
  document.title=strings.title+' — '+strings.brand
  document.querySelectorAll('[data-i]').forEach(el=>el.textContent=strings[el.dataset.i])
  document.querySelectorAll('[data-tip]').forEach(el=>tip(el,strings[el.dataset.tip]))
  tip($('eagle'),strings.eagle+' · Space')
  tip($('blast'),strings.blast+' · C')
  for(const lng of ['hu','en'])$(lng).setAttribute('aria-pressed',l===lng)
  $('cameras').replaceChildren()
  modes.forEach((mode,i)=>{
   const b=document.createElement('button')
   b.innerHTML=strings[modeLabel(mode)]+'<kbd>'+(i+1)+'</kbd>'
   b.onclick=()=>{actions.mode(mode);panel()}
   $('cameras').append(b)
  })
  setOptions('count',[1000,5000,10000,25000,50000].map(x=>[x,x.toLocaleString(l)]))
  setOptions('quality',['auto','low','normal','high'].map((m,i)=>[i-1,strings[m]]))
  setOptions('speed',[.25,.5,1,1.5,2].map(x=>[x,x.toLocaleString(l)+'×']))
  refresh()
 }
 localize(lang)
 for(const lng of ['hu','en'])$(lng).onclick=()=>{localize(lng);try{localStorage.setItem('living-sky-language',lng)}catch{}}
 $('full').onclick=async()=>{
  const doc=document.documentElement
  try{
   if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
   else await (doc.requestFullscreen||doc.webkitRequestFullscreen).call(doc)
  }catch{message('unavailable')}
 }
 document.addEventListener('fullscreenchange',()=>icon($('full'),document.fullscreenElement?'exit':'full'))
 $('options').onclick=()=>panel('settings')
 $('close').onclick=()=>panel()
 $('camera').onclick=()=>panel('cameras')
 $('sky').addEventListener('pointerdown',()=>{panel();if(state.clean)actions.hide()})
 for(const id of ['start','skip','eagle','blast','pause','reset','sound','hide'])$(id).onclick=()=>{panel();actions[id]()}
 for(const id of ['day','wind','volume','count','quality','speed','science','music']){
  $(id).oninput=()=>{
   const el=$(id)
   state[id]=el.type==='checkbox'?el.checked:Number(el.value)/(el.type==='range'?100:1)
   actions.setting(id)
   refresh()
  }
 }
 let sleep
 function wake(){
  if(!state.opening)return
  document.body.classList.add('awake')
  clearTimeout(sleep)
  sleep=setTimeout(()=>{
   if(!state.paused&&$('settings').hidden&&$('cameras').hidden&&!$('tools').matches(':hover'))document.body.classList.remove('awake')
  },3200)
 }
 for(const evt of ['pointermove','pointerdown','keydown','focusin'])window.addEventListener(evt,wake)
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
  if(e.code==='KeyF')return $('full').click()
  if(!state.started){
   if(e.code==='Enter'&&e.target===document.body)$('start').click()
   return
  }
  if(e.code==='Escape'){
   if(state.clean)actions.hide()
   else if(!$('settings').hidden||!$('cameras').hidden)panel()
   else if(state.opening)actions.skip()
   return
  }
  if(e.target.matches('select,input')&&e.code!=='KeyH'&&e.code!=='KeyC')return
  if(e.code==='Space'&&e.target.matches('button:focus-visible'))return
  const key=({KeyC:'blast',KeyP:'pause',Space:'eagle',KeyH:'hide',KeyM:'sound',KeyR:'reset'})[e.code]
  if(key){e.preventDefault();$(key).click()}
  if(/^Digit[1-6]$/.test(e.code)){actions.mode(modes[Number(e.code[5])-1]);panel()}
 })
 return {message,refresh,error:(err)=>{console.error(err);$('failure').textContent=strings.failed;$('failure').hidden=false}}
}
