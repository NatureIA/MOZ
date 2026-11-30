'use strict';
const $=s=>document.querySelector(s), root=$('#app');let me=null,view='trips',selected=null,cat=null,tripPage=0,poll=null,watch=null,tracking=null,sending=false,seenNotice=null,toastTimer=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('pt-BR'):'—';
const hours=v=>Number(v||0).toFixed(1)+' h';
const duration=v=>{if(v==null||!Number.isFinite(Number(v)))return '—';const sec=Math.max(0,Math.floor(Number(v))),h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return h+'h '+String(m).padStart(2,'0')+'min '+String(s).padStart(2,'0')+'s'};
const num=(v,n=1)=>Number(v||0).toFixed(n);
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,6500)}
async function apiRaw(path,body,method='POST'){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);try{const opt={credentials:'same-origin',cache:'no-store',headers:{'X-MOZ-Request':'1'}};if(body!==undefined){opt.method=method;if(body instanceof FormData)opt.body=body;else{opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}}opt.signal=controller.signal;const r=await fetch('/api'+path,opt);if(!r.ok){let j;try{j=await r.json()}catch{}const e=new Error(j?.error||({401:'Sessão inválida ou credenciais incorretas.',403:'Acesso não autorizado.',404:'Registro não encontrado.',409:'Registro em conflito. Atualize e tente novamente.',429:'Muitas tentativas. Aguarde.'}[r.status]||'Falha na comunicação.'));e.status=r.status;throw e}const raw=await r.text();if(!raw.trim())return null;try{return JSON.parse(raw)}catch{throw new Error('O servidor retornou uma resposta inesperada. Tente novamente.')} }catch(e){if(e.name==='AbortError')throw new Error('O servidor demorou para responder. Tente novamente.');if(e instanceof TypeError)throw new Error('Não foi possível conectar ao MOZ. Verifique sua conexão.');throw e}finally{clearTimeout(timer)}}
const OFFLINE_CACHE='moz-driver-offline-v1';
function offlineRead(){try{return JSON.parse(localStorage.getItem(OFFLINE_CACHE)||'null')}catch{return null}}
function offlineWrite(value){try{localStorage.setItem(OFFLINE_CACHE,JSON.stringify(value))}catch{}}
function offlineClear(){try{localStorage.removeItem(OFFLINE_CACHE)}catch{}}
function offlineKey(path){return path==='/driver/tracking'||/^\/trips\?page=\d+$/.test(path)||/^\/trips\/[0-9a-f-]{36}$/i.test(path);}
function offlineStore(path,value){let c=offlineRead();if(path==='/me'||path==='/login'){if(value?.role==='driver'&&value.identityVerified){if(c?.user?.id!==value.id)c={user:value,data:{}};c.user=value;offlineWrite(c);}else offlineClear();return;}
 if(me?.role!=='driver'||c?.user?.id!==me.id||!offlineKey(path))return;
 if(path.startsWith('/trips/')&&value?.trip){value={...value,events:(value.events||[]).slice(-50),pods:(value.pods||[]).slice(-30)};}
 c.data[path]=value;offlineWrite(c);}
async function api(path,body,method='POST'){try{
 if(body===undefined&&!navigator.onLine)throw new Error('Sem conexão.');
 const r=await apiRaw(path,body,method);if(body===undefined||path==='/login')offlineStore(path,r);return r;
 }catch(e){if(body!==undefined)throw e;if(e.status===401||e.status===403){if(path==='/me')offlineClear();throw e;}
 if(e.status&&e.status!==503)throw e;const c=offlineRead();if(path==='/me'&&c?.user?.role==='driver')return c.user;
 if(me?.role==='driver'&&c?.user?.id===me.id&&offlineKey(path)&&Object.prototype.hasOwnProperty.call(c.data,path))return c.data[path];throw e;}}
const panel=(title,body)=>'<section class="panel"><h2>'+esc(title)+'</h2>'+body+'</section>';
const field=(n,label,type='text',extra='')=>'<label>'+esc(label)+'<input name="'+n+'" type="'+type+'" '+extra+'></label>';
const select=(n,label,opts,extra='')=>'<label>'+esc(label)+'<select name="'+n+'" '+extra+'>'+opts.map(x=>'<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>').join('')+'</select></label>';
const checkbox=(n,label)=>'<label><input type="checkbox" name="'+n+'">'+esc(label)+'</label>';
const submit=t=>'<button class="primary" type="submit">'+esc(t)+'</button>';
const btn=(t,id,cls='')=>'<button type="button" id="'+id+'" class="'+cls+'">'+esc(t)+'</button>';
const form=(id,content,button)=>'<form id="'+id+'">'+content+submit(button)+'</form>';
const data=f=>Object.fromEntries(new FormData(f));
const n=(x,k,def)=>Number(x[k]||def);
function wire(id,fn){const f=document.getElementById(id);if(f)f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('[type=submit]');if(b.disabled)return;const old=b.textContent, status=f.querySelector('.form-feedback');b.disabled=true;b.textContent=id==='auth'?'Aguarde…':'Salvando…';f.setAttribute('aria-busy','true');if(status){status.hidden=true;status.textContent=''}try{await fn(data(f),f)}catch(err){if(status){status.textContent=err.message||'Não foi possível concluir o acesso.';status.hidden=false;status.focus()}else toast(err.message)}finally{b.disabled=false;b.textContent=old;f.removeAttribute('aria-busy')}})}
function on(id,fn){const e=document.getElementById(id);if(e)e.onclick=async()=>{try{await fn()}catch(err){toast(err.message)}}}
function login(register=false,prefill='',stage='lookup'){
 stopGps(true);offlineClear();me=null;root.dataset.mode='auth';$('#session').hidden=true;
 const lookup=register&&stage==='lookup',create=register&&stage==='create';
 const cpfField=field('cpf','CPF','text','required inputmode="numeric" maxlength="14" autocomplete="username"');
 const body=lookup?form('auth',cpfField,'Continuar')+'<p>Informe seu CPF. Se já tiver conta, você entrará com a senha existente.</p>'+btn('Já tenho conta','switch'):
 create?form('auth',field('name','Nome completo','text','required maxlength="160" autocomplete="name"')+cpfField+field('phone','Celular com DDD','tel','required autocomplete="tel"')+field('password','Crie uma senha de pelo menos 10 caracteres','password','required minlength="10" maxlength="128" autocomplete="new-password"'),'Criar conta')+'<p>Sua conta será liberada automaticamente após o cadastro.</p>'+btn('Já tenho conta','switch'):
 form('auth',field('login','E-mail ou CPF','text','required autocomplete="username"')+field('password','Senha','password','required autocomplete="current-password"'),'Entrar')+btn('Sou motorista — criar conta gratuita','switch');
 root.innerHTML='<div class="auth-shell"><aside class="auth-visual" aria-label="MOZ"><div class="auth-mark">MOZ<span>.</span></div><p>Gestão logística</p><div class="auth-rule"></div><dl><dt>Operações</dt><dd>Viagens e etapas</dd><dt>Monitoramento</dt><dd>Localização e eventos</dd><dt>Entregas</dt><dd>Comprovantes e histórico</dd></dl></aside><section class="auth-form"><div class="login">'+panel(register?'Cadastro gratuito de motorista':'Entrar no MOZ',body)+'<p class="auth-note">Acesso de operador, cliente autorizado ou motorista.</p></div></section></div>';
 const f=$('#auth');if(prefill){const input=f.elements[register?'cpf':'login'];input.value=prefill;if(create)input.readOnly=true;}
 const feedback=document.createElement('div');feedback.className='form-feedback';feedback.setAttribute('role','alert');feedback.tabIndex=-1;feedback.hidden=true;f.append(feedback);
 const enterAccount=async credentials=>{const user=await api('/login',credentials);if(!user?.id||!user?.role)throw new Error('Não foi possível confirmar a sessão.');me=user;try{await enter()}catch(e){if(!root.querySelector('#auth')){login();const f=root.querySelector('.form-feedback');f.textContent='A sessão foi recebida, mas não foi possível abrir a operação: '+e.message;f.hidden=false;f.focus()}else throw e}};
 const askPassword=cpf=>{login(false,cpf);const feedback=$('#auth .form-feedback');feedback.textContent='CPF já cadastrado. Informe sua senha para entrar.';feedback.hidden=false;$('#auth [name=password]').focus()};
 wire('auth',async x=>{if(lookup){const r=await api('/driver-account',{cpf:x.cpf});if(r.exists)askPassword(x.cpf);else{login(true,x.cpf,'create');$('#auth [name=name]').focus()}return}
 if(create){try{await api('/register-driver',x)}catch(e){if(e.status===409&&/CPF já cadastrado/i.test(e.message)){askPassword(x.cpf);return}throw e}
 try{await enterAccount({login:x.cpf,password:x.password});toast('Conta criada e liberada automaticamente.')}catch(e){login(false,x.cpf);const message=$('#auth .form-feedback');message.textContent='Conta criada. Entre com a senha definida no cadastro.';message.hidden=false;}return}
 await enterAccount(x)});
 on('switch',()=>login(!register));
}
let live=null,liveTimer=null;
let liveBusy=false,livePending=false,lastLiveRefresh=0;
function scheduleLive(){livePending=true;if(liveBusy||liveTimer)return;const delay=Math.max(0,3000-(Date.now()-lastLiveRefresh));liveTimer=setTimeout(()=>{liveTimer=null;runLiveRefresh()},delay);}
async function runLiveRefresh(){
 if(liveBusy||!livePending)return;livePending=false;liveBusy=true;lastLiveRefresh=Date.now();const owner=me?.id;
 try{if(!me||!navigator.onLine)return;await notices(view==='notices').catch(()=>{});if(me?.id===owner&&view==='trips'&&!selected&&$('#tripRows'))await trips(true);else if(me?.id===owner&&view==='macro'&&$('#fleetMap'))await macro(true);}catch{}finally{liveBusy=false;if(livePending)scheduleLive()}
}
async function startLive(){if(!window.signalR||!me)return;if(live)await live.stop().catch(()=>{});live=new signalR.HubConnectionBuilder().withUrl('/hubs/events').withAutomaticReconnect().build();live.on('changed',()=>{if(me?.role==='driver')syncTracking().catch(()=>{});scheduleLive()});await live.start().catch(()=>{});}

async function enter(){if(!me)return;root.dataset.mode='workspace';root.dataset.role=me.role;$('#session').hidden=false;$('#noticeBtn').hidden=me.role==='global';$('#who').textContent=me.name+' · '+({global:'Administração',operator:'Operador',client:'Cliente',driver:'Motorista'}[me.role]||'');view=me.role==='global'?'global':me.role==='driver'?'trips':'macro';selected=null;tripPage=0;tripSearch='';tripStatus='';tripClient='';tripFrom='';tripTo='';seenNotice=null;noticePage=0;lastLiveRefresh=0;sidebarCollapsed=readSidebar();await render();clearInterval(poll);poll=setInterval(async()=>{if(!me)return;try{await syncTracking();await flush();if(navigator.onLine)scheduleLive();await flush()}catch{}},5000);await syncTracking();await flush();if(navigator.onLine){await notices(false).catch(()=>{});await startLive();await openPushDestination();initPush().catch(()=>{})}}
const sidebarIcons={
 macro:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
 trips:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11M15 9v11"/>',
 driverTrips:'<path d="M2 7h13v10H2zM15 10h4l3 4v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
 newTrip:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4m8-4v4M4 9h16m-8 3v6m-3-3h6"/>',
 catalog:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12m3-8h5m-5 4h5"/>',
 report:'<path d="M3 3v18h18M7 16v-4m5 4V8m5 8V5"/>',
 settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="white"/><circle cx="15" cy="12" r="2" fill="white"/><circle cx="10" cy="18" r="2" fill="white"/>',
 global:'<rect x="3" y="5" width="13" height="16" rx="1"/><path d="M16 10h5v11H3M7 9h5M7 13h5m-5 4h2"/>',
 drivers:'<circle cx="10" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0 1 7-7h2m4 4 2 2 5-5"/>',
 toggle:'<rect x="3" y="4" width="18" height="16" rx="2"/><path class="sidebar-chevron" d="m16 9-3 3 3 3"/><path d="M9 4v16"/>'
};
function sidebarIcon(name){return '<svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+sidebarIcons[name]+'</svg>';}
function navButton(label,id,icon){return '<button type="button" id="'+id+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+sidebarIcon(icon)+'<span class="nav-text">'+esc(label)+'</span></button>';}
let sidebarCollapsed=false;
function mobileSidebar(){return !!window.matchMedia?.('(max-width: 900px)').matches;}
function sidebarKey(){return 'moz-sidebar-collapsed:'+String(me?.id||'anonymous')+(mobileSidebar()?':mobile':'');}
function readSidebar(){try{const saved=localStorage.getItem(sidebarKey());return saved===null?mobileSidebar():saved==='1'}catch{return mobileSidebar()}}
function saveSidebar(){try{localStorage.setItem(sidebarKey(),sidebarCollapsed?'1':'0')}catch{}}
function resizeSidebarMap(){if(window.MozMaps)requestAnimationFrame(()=>MozMaps.resize());}
function applySidebar(workspace,collapsed){
 if(!workspace)return;sidebarCollapsed=!!collapsed;workspace.classList.toggle('sidebar-collapsed',sidebarCollapsed);
 const b=workspace.querySelector('#sidebarToggle');if(b){const label=sidebarCollapsed?'Expandir menu lateral':'Recolher menu lateral';b.setAttribute('aria-expanded',String(!sidebarCollapsed));b.setAttribute('aria-label',label);b.title=label;}
 const shade=workspace.querySelector('#sidebarBackdrop');if(shade)shade.hidden=sidebarCollapsed||!mobileSidebar();
}
function bindSidebar(workspace){
 applySidebar(workspace,sidebarCollapsed);const b=workspace?.querySelector('#sidebarToggle');if(!b)return;
 const close=()=>{applySidebar(workspace,true);saveSidebar();resizeSidebarMap();b.focus({preventScroll:true})};
 b.onclick=()=>{applySidebar(workspace,!sidebarCollapsed);saveSidebar();resizeSidebarMap();};
 const shade=workspace.querySelector('#sidebarBackdrop');if(shade)shade.onclick=close;
 workspace.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobileSidebar()&&!sidebarCollapsed){e.preventDefault();close()}});

}
const sidebarMedia=window.matchMedia?.('(max-width: 900px)');
sidebarMedia?.addEventListener?.('change',()=>{const workspace=document.querySelector('.workspace');if(workspace&&me){applySidebar(workspace,readSidebar());resizeSidebarMap()}});
function nav(){
 const start='<nav class="nav" id="sidebarNav" aria-label="Menu principal">';
 if(me.role==='global')return start+navButton('Operadores','navGlobal','global')+'</nav>';
 return start+(me.role==='driver'?navButton('Minhas viagens','navTrips','driverTrips'):'<div class="nav-group-label">Torre de controle</div>'+navButton('Visão macro','navMacro','macro')+navButton('Tracking de viagens','navTrips','trips'))+(me.role==='operator'?navButton('Programar viagem','navNew','newTrip')+navButton('Cadastros','navCat','catalog')+navButton('Configurações','navSettings','settings'):'')+(me.role!=='driver'?navButton('Indicadores','navReport','report'):'')+'</nav>';
}
async function render(){if(!me)return;if(window.MozMaps)MozMaps.clear();root.innerHTML='<div class="workspace"><aside class="side"><div class="sidebar-heading"><div class="side-label">Navegação</div><button type="button" id="sidebarToggle" aria-controls="sidebarNav" aria-expanded="true" aria-label="Recolher menu lateral" title="Recolher menu lateral">'+sidebarIcon('toggle')+'</button></div>'+nav()+'</aside><button type="button" id="sidebarBackdrop" class="sidebar-backdrop" aria-label="Recolher menu lateral" tabindex="-1" hidden></button><section class="main-area"><div class="page-heading"><div class="eyebrow">'+esc({global:'ADMINISTRAÇÃO',operator:'OPERAÇÕES',client:'ACOMPANHAMENTO',driver:'MOTORISTA'}[me.role])+'</div><h1>'+esc({global:'Operadores',catalog:'Cadastros',new:'Programar viagem',report:'Indicadores',settings:'Configurações',notices:'Notificações',detail:'Detalhes da viagem',macro:'Visão macro',trips:me.role==='driver'?'Minhas viagens':'Tracking de viagens'}[view]||'Operação')+'</h1></div><div id="content"></div></section></div>';bindSidebar(root.querySelector('.workspace'));for(const [id,v] of Object.entries({navGlobal:'global',navMacro:'macro',navTrips:'trips',navNew:'new',navCat:'catalog',navReport:'report',navSettings:'settings'})){const button=document.getElementById(id);if(button&&view===v){button.classList.add('active');button.setAttribute('aria-current','page')}on(id,async()=>{if(mobileSidebar()){sidebarCollapsed=true;saveSidebar()}view=v;selected=null;await render()})}try{if(view==='global')await global();else if(view==='catalog')await catalog();else if(view==='new')await newTrip();else if(view==='report')await report();else if(view==='settings'&&me.role==='operator')await operatorSettings();else if(view==='notices')await notices(true);else if(view==='detail')await detail();else if(view==='macro'&&me.role!=='driver')await macro();else await trips()}catch(e){$('#content').innerHTML=panel('Não foi possível carregar','<p>'+esc(e.message)+'</p>');if(e.status===401)login()}}
const content=(html)=>{if(window.MozMaps)MozMaps.clear();$('#content').innerHTML=html};
async function global(){const ts=await api('/tenants');content(panel('Criar operador logístico',form('tenant',field('name','Empresa','text','required')+field('adminName','Nome do responsável','text','required')+field('email','E-mail de acesso','email','required')+field('password','Senha inicial','password','required minlength="12"')+field('plan','Plano')+field('tripLimit','Limite de viagens ativas (0 = sem limite)','number','min="0" value="0"'),'Criar operador'))+panel('Operadores',ts.length?ts.map(t=>'<div class="trip"><div><strong>'+esc(t.name)+'</strong><p>'+esc(t.plan||'Sem plano definido')+' · '+(t.active?'Ativo':'Inativo')+'</p></div><button data-tenant="'+esc(t.id)+'" data-active="'+(!t.active)+'">'+(t.active?'Desativar':'Ativar')+'</button></div>').join(''):'<p>Nenhum operador cadastrado.</p>'));wire('tenant',async x=>{await api('/tenants',{...x,tripLimit:n(x,'tripLimit',0)});toast('Operador criado.');await global()});document.querySelectorAll('[data-tenant]').forEach(b=>b.onclick=async()=>{try{if(confirm('Confirmar alteração de acesso?')){await api('/tenants/'+b.dataset.tenant+'/active',{active:b.dataset.active==='true'});await global()}}catch(e){toast(e.message)}})}

const opts=(items)=>items.map(x=>[x.id,x.name]);
const clientOpts=items=>items.map(x=>[x.id,x.name+' — '+(x.cnpj||'CNPJ pendente')]);
const tripRef=t=>t.tripReference||t.container||'Não informado';
const clientLabel=t=>(t.clientName||'Cliente não localizado')+' · '+(t.clientCnpj||'CNPJ pendente');
async function catalog(){cat=await api('/catalog');const list=(xs,fmt)=>xs.length?xs.map(x=>'<div class="trip">'+fmt(x)+'</div>').join(''):'<p>Nenhum registro.</p>';
 content(panel('Clientes',form('clientForm',field('name','Razão social ou nome','text','required maxlength="160"')+field('cnpj','CNPJ','text','required maxlength="24" autocomplete="off"'),'Cadastrar cliente')+list(cat.clients,x=>'<div><strong>'+esc(x.name)+'</strong><p>'+esc(x.cnpj||'CNPJ pendente')+'</p></div>'+(!x.cnpj?'<button type="button" data-client-cnpj="'+esc(x.id)+'">Informar CNPJ</button>':'')))+panel('Motoristas',form('driverForm',field('name','Nome completo','text','required maxlength="160"')+field('cpf','CPF','text','required inputmode="numeric" maxlength="14" autocomplete="off"'),'Cadastrar motorista')+list(cat.drivers,x=>'<div><strong>'+esc(x.name)+'</strong><p>CPF '+esc(x.cpf)+'</p></div>')+'<p class="muted">Cadastro da operação. O motorista cria sua conta global e recebe demandas pelo CPF após conferência de identidade.</p>')+panel('Usuários de acesso',form('userForm',field('name','Nome','text','required')+field('email','E-mail','email','required')+field('password','Senha inicial','password','required minlength="12"')+select('role','Perfil',[['client','Cliente'],['operator','Operador']])+select('clientId','Cliente vinculado',[['','Nenhum'],...clientOpts(cat.clients)]),'Criar usuário')+list(cat.users,x=>'<span>'+esc(x.name)+' · '+esc(x.role)+' · '+esc(x.login)+'</span>'+(x.id===me.id?'':'<button data-user="'+esc(x.id)+'" data-active="'+(!x.active)+'">'+(x.active?'Desativar':'Ativar')+'</button>')))+panel('Frota e transportadoras',form('regForm',select('kind','Tipo',['Transportadora','Cavalo','Carreta','Veículo','Contêiner'].map(x=>[x,x]))+field('name','Nome/descrição','text','required')+field('reference','Identificador/placa','text','required'),'Cadastrar')+list(cat.registry,x=>esc(x.kind)+' · '+esc(x.name)+' · '+esc(x.reference)))+panel('Estabelecimentos e cercas',form('placeForm',field('name','Nome','text','required')+field('address','Endereço','text','required')+field('lat','Latitude','number','required step="any" min="-90" max="90"')+field('lon','Longitude','number','required step="any" min="-180" max="180"')+field('radius','Raio em metros','number','required min="10" max="10000" value="100"')+select('parentId','Cerca principal (opcional)',[['','Nenhuma'],...opts(cat.places)])+'<label>Polígono opcional (pares latitude, longitude em JSON)<textarea name="polygon" placeholder="[[lat,lon],[lat,lon],[lat,lon]]"></textarea></label>','Cadastrar cerca')+'<div id="fenceMap" class="live-map"></div><p class="muted">Clique no mapa para preencher latitude e longitude da cerca.</p>'+list(cat.places,x=>'<div><strong>'+esc(x.name)+'</strong><p>'+esc(x.address)+' · '+esc(x.lat)+', '+esc(x.lon)+' · '+(x.polygon?'Polígono':esc(x.radius)+' m')+'</p></div>')));
 if(window.MozMaps)MozMaps.fence('fenceMap',cat.places);wire('clientForm',async x=>{await api('/clients',x);await catalog()});wire('driverForm',async x=>{await api('/operator-drivers',x);await catalog()});document.querySelectorAll('[data-client-cnpj]').forEach(b=>b.onclick=async()=>{const cnpj=prompt('Informe o CNPJ desta empresa cliente:');if(!cnpj)return;try{await api('/clients/'+b.dataset.clientCnpj+'/cnpj',{cnpj});await catalog()}catch(e){toast(e.message)}});wire('userForm',async x=>{await api('/users',{...x,clientId:x.role==='client'?(x.clientId||null):null});await catalog()});wire('regForm',async x=>{await api('/registry',x);await catalog()});wire('placeForm',async x=>{await api('/places',{...x,lat:Number(x.lat),lon:Number(x.lon),radius:Number(x.radius),polygon:x.polygon||null,parentId:x.parentId||null});await catalog()});document.querySelectorAll('[data-user]').forEach(b=>b.onclick=async()=>{try{await api('/users/'+b.dataset.user+'/active',{active:b.dataset.active==='true'});await catalog()}catch(e){toast(e.message)}})}
function cpfDisplay(cpf){return String(cpf).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4')}
function reuseDriverFields(drivers){
 return '<div class="reuse-block"><h3>Motorista</h3><p class="muted">Selecione um motorista já utilizado ou informe os dados de um novo motorista.</p>'+select('driverChoice','Motorista já utilizado / cadastrado',[['','Informar novo motorista'],...drivers.map(d=>[d.cpf,d.name+' · CPF '+cpfDisplay(d.cpf)])])+'<div class="grid">'+field('driverName','Nome do motorista','text','required maxlength="160" autocomplete="off"')+field('driverCpf','CPF do motorista','text','required inputmode="numeric" maxlength="14" autocomplete="off"')+'</div></div>';
}
function reusePlateField(name,label,values){return field(name,label,'text','list="'+name+'Options" maxlength="160" autocomplete="off" placeholder="Selecione ou digite uma placa"')+'<datalist id="'+name+'Options">'+values.map(v=>'<option value="'+esc(v)+'"></option>').join('')+'</datalist>'}
function bindDriverReuse(form,drivers){
 const choice=form.elements.driverChoice,cpf=form.elements.driverCpf,name=form.elements.driverName;
 const digits=v=>String(v||'').replace(/\D/g,''),find=v=>drivers.find(d=>d.cpf===digits(v));
 const fill=d=>{choice.value=d.cpf;cpf.value=cpfDisplay(d.cpf);name.value=d.name;name.readOnly=true;cpf.readOnly=true;};
 choice.onchange=()=>{const d=find(choice.value);if(d)fill(d);else{cpf.readOnly=false;name.readOnly=false;cpf.value='';name.value='';name.focus()}};
 const fromCpf=()=>{if(cpf.readOnly)return;const d=find(cpf.value);if(d){fill(d)}else{choice.value='';name.readOnly=false}};
 cpf.addEventListener('change',fromCpf);cpf.addEventListener('blur',fromCpf);
}
function operationalFields(s){return '<div class="grid">'+[
 ['speedLimit','Limite de velocidade (km/h)',s.speedLimit,10,150,'Alerta de velocidade acima do limite.'],
 ['maxAccuracy','Margem de erro aceita do GPS (m)',s.maxAccuracy,5,200,'Quanto menor, mais restritiva a aceitação das posições.'],
 ['stopSeconds','Tempo mínimo de parada (s)',s.stopSeconds,30,3600,'Tempo necessário para identificar uma parada.'],
 ['gapSeconds','Tempo sem sinal GPS (s)',s.gapSeconds,30,3600,'Intervalo sem posição válida para sinalizar perda de comunicação.'],
 ['routeTolerance','Tolerância de desvio da rota (m)',s.routeTolerance,30,10000,'Distância aceita do corredor planejado, quando houver.']
 ].map(([name,label,value,min,max,help])=>'<div class="setting-field">'+field(name,label,'number','required value="'+esc(value)+'" min="'+min+'" max="'+max+'"')+'<small>'+esc(help)+'</small></div>').join('')+'</div>';}
async function operatorSettings(){
 const owner=me.id,s=await api('/operator-settings');if(me?.id!==owner||view!=='settings')return;
 content(panel('Padrões de rastreamento','<p>Configure uma vez. Os valores serão aplicados automaticamente às novas viagens. Viagens já criadas não serão alteradas.</p>'+form('settingsForm',operationalFields(s),'Salvar configurações')));
 wire('settingsForm',async x=>{await api('/operator-settings',{speedLimit:Number(x.speedLimit),maxAccuracy:Number(x.maxAccuracy),stopSeconds:Number(x.stopSeconds),gapSeconds:Number(x.gapSeconds),routeTolerance:Number(x.routeTolerance)});toast('Configurações salvas. Valem para as próximas viagens.');});
}
function tripSection(title,body){return '<fieldset class="trip-form-section"><legend>'+esc(title)+'</legend>'+body+'</fieldset>';}
async function newTrip(){const owner=me?.id;const [catalog,reuse,settings]=await Promise.all([api('/catalog'),api('/trip-options'),api('/operator-settings')]);if(view!=='new'||me?.id!==owner)return;cat=catalog;const reg=kind=>[['','Não informado'],...cat.registry.filter(x=>x.kind===kind).map(x=>[x.reference,x.name+' — '+x.reference])];if(!cat.clients.length||!cat.places.length){content(panel('Programação','<p>Cadastre ao menos um cliente e um estabelecimento primeiro.</p>'+btn('Abrir cadastros','goCat')));on('goCat',async()=>{view='catalog';await render()});return}
content(panel('Dados da viagem',form('tripForm',
 tripSection('1. Identificação','<div class="grid">'+field('tripReference','Código da viagem','text','required maxlength="160" autocomplete="off" placeholder="Ex.: 123456 ou número do contêiner"')+field('scheduled','Data e hora programada','datetime-local','required')+'</div>'+select('clientId','Empresa cliente (CNPJ)',[['','Selecione o cliente'],...clientOpts(cat.clients)],'required'))+
 tripSection('2. Motorista e veículo',reuseDriverFields(reuse.drivers)+select('carrier','Transportadora',reg('Transportadora'))+'<div class="reuse-block"><h3>Veículo</h3><p class="muted">Selecione ou digite as placas.</p><div class="grid">'+reusePlateField('tractor','Placa do cavalo',reuse.tractors)+reusePlateField('trailer','Placa da carreta',reuse.trailers)+'</div></div>')+
 tripSection('3. Origem, destino e etapas','<p>Escolha os locais de coleta e entrega. O destino exige comprovante.</p><div id="stages"></div>'+btn('Adicionar etapa','addStage'))+
 '<details class="advanced-trip" id="routeOptions"><summary>Rota planejada (opcional)</summary><p>Se desejar, desenhe o corredor no mapa.</p><div id="planMap" class="live-map"></div><label>Pontos da rota (latitude, longitude)<textarea name="plannedRoute" placeholder="[[lat,lon],[lat,lon]]"></textarea></label>'+btn('Limpar desenho','clearPlan')+'</details>'+
 '<details class="advanced-trip"><summary>Configurações de rastreamento (opcional)</summary><p>Por padrão, são usadas as configurações do operador. Ative a personalização somente se esta viagem exigir outros valores.</p>'+checkbox('customTracking','Personalizar apenas esta viagem')+'<fieldset id="tripOverrides" disabled>'+operationalFields(settings)+'</fieldset></details>','Programar viagem')));
 const routeOptions=$('#routeOptions');let routeReady=false;routeOptions.addEventListener('toggle',()=>{if(routeOptions.open&&window.MozMaps){if(!routeReady){MozMaps.plan('planMap',cat.places);routeReady=true}else MozMaps.resize()}});
 const custom=$('#tripForm [name=customTracking]');custom.onchange=()=>{$('#tripOverrides').disabled=!custom.checked;};
 bindDriverReuse($('#tripForm'),reuse.drivers);
 const add=(cargoRole='',kind='carregamento')=>{const el=document.createElement('div');el.className='stage';el.innerHTML=select('placeId','Estabelecimento',[['','Selecione o local'],...opts(cat.places)],'required')+field('label','Nome da etapa','text','required placeholder="Preenchido ao selecionar o local"')+select('cargoRole','Origem / destino da carga',[['','Outra etapa'],['origin','Origem — coleta da carga'],['destination','Destino — entrega da carga']])+select('kind','Tipo de etapa',['carregamento','descarga','retirada','entrega','retorno','espera'].map(x=>[x,x]))+field('slaMinutes','SLA de permanência (min; 0 = sem limite)','number','value="0" min="0"')+checkbox('requirePod','Exigir comprovante')+checkbox('finishOnPod','Avançar ao receber comprovante com localização válida')+'<button type="button" class="remove">Remover etapa</button>';$('#stages').append(el);el.querySelector('[name=cargoRole]').value=cargoRole;el.querySelector('[name=kind]').value=kind;const place=el.querySelector('[name=placeId]'),label=el.querySelector('[name=label]');let autoLabel='';place.onchange=()=>{const name=cat.places.find(p=>p.id===place.value)?.name||'';if(!label.value||label.value===autoLabel)label.value=name;autoLabel=name};const role=el.querySelector('[name=cargoRole]'),pod=el.querySelector('[name=requirePod]');const update=()=>{if(role.value==='destination')pod.checked=true;pod.disabled=role.value==='destination';};role.onchange=update;update();el.querySelector('.remove').onclick=()=>el.remove()};add('origin','carregamento');add('destination','entrega');on('addStage',()=>add());
 wire('tripForm',async(x,f)=>{const stages=[...f.querySelectorAll('.stage')].map(el=>{const val=k=>el.querySelector('[name='+k+']').value;const ck=k=>el.querySelector('[name='+k+']').checked;return{placeId:val('placeId'),label:val('label'),kind:val('kind'),cargoRole:val('cargoRole')||null,slaMinutes:Number(val('slaMinutes')),requirePod:ck('requirePod'),finishOnPod:ck('finishOnPod')}});const origin=stages.findIndex(z=>z.cargoRole==='origin'),destination=stages.findIndex(z=>z.cargoRole==='destination');if(origin<0||destination<=origin||stages.filter(z=>z.cargoRole==='origin').length!==1||stages.filter(z=>z.cargoRole==='destination').length!==1)throw new Error('Selecione uma origem e um destino, nessa ordem.');const {driverChoice,customTracking,...payload}=x;await api('/trips',{...payload,useOperatorDefaults:!f.elements.customTracking.checked,scheduled:new Date(x.scheduled).toISOString(),speedLimit:n(x,'speedLimit',80),maxAccuracy:n(x,'maxAccuracy',50),stopSeconds:n(x,'stopSeconds',180),gapSeconds:n(x,'gapSeconds',120),routeTolerance:n(x,'routeTolerance',200),plannedRoute:x.plannedRoute||null,stages});toast('Viagem programada.');view='trips';await render()})}
let tripSearch='',tripStatus='',tripClient='',tripFrom='',tripTo='',tripRequest=0;
let macroRequest=0,detailReturn='trips';
function macroCards(r){
 const vehicles=r.vehicles||[],stale=vehicles.filter(v=>v.stale).length,located=vehicles.length;
 return '<dl class="macro-metrics live-metrics">'+[['Veículos no mapa',located,'active','Em operação com localização conhecida'],['GPS atualizado',located-stale,'done','Posição dentro do intervalo esperado'],['Sem atualização GPS',stale,'stale','Última localização conhecida'],['Aguardando localização',r.withoutPosition,'pending','Ativados, sem coordenada registrada']].map(([k,v,state,sub])=>'<div class="macro-metric" data-metric="'+state+'"><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd><small>'+esc(sub)+'</small></div>').join('')+'</dl>';
}
async function macro(refresh=false){
 const request=++macroRequest,owner=me?.id,still=()=>me?.id===owner&&view==='macro'&&request===macroRequest;
 const r=await api('/control-tower');if(!still())return;
 const cards=macroCards(r),status=r.vehicles.length+' veículo(s) no mapa · '+r.withoutPosition+' aguardando a primeira localização';
 if(!refresh||!$('#fleetMap')){
 content('<section class="macro-layout"><div id="macroKpis">'+cards+'</div>'+panel('Localização das operações','<div class="macro-map-header"><div><strong>Monitoramento da frota ativa</strong><p id="macroStatus">'+esc(status)+'</p></div><div class="row"><span class="macro-live">Atualização automática</span>'+btn('Ver toda a frota','fitFleet')+'</div></div><div id="fleetMap" class="live-map macro-map"></div><div class="macro-map-footer"><span><i class="vehicle-key"></i>Posição recente</span><span><i class="vehicle-key stale"></i>Sem atualização GPS</span><span>Selecione a placa para abrir a viagem</span></div><p class="audit-note">Somente veículos em operação. GPS atualizado + sem atualização = veículos no mapa. Os que aguardam a primeira localização não aparecem até receberem coordenadas.</p><p class="muted" id="macroAsOf"></p>')+'</section>');
 }else{
 changeHtml($('#macroKpis'),cards);if($('#macroStatus').textContent!==status)$('#macroStatus').textContent=status;
 }
 const asOf='Consulta: '+date(r.asOf);if($('#macroAsOf').textContent!==asOf)$('#macroAsOf').textContent=asOf;
 on('fitFleet',()=>MozMaps.fitFleet('fleetMap'));if(window.MozMaps)MozMaps.fleet('fleetMap',r.vehicles,async id=>{if(me?.id!==owner||view!=='macro')return;detailReturn='macro';selected=id;view='detail';await render()});
}

function trackingCards(r){
 if(!r)return '';
 return '<dl class="macro-metrics tracking-metrics">'+[['Programadas',r.scheduled,'pending'],['Em operação',r.active,'active'],['Finalizadas',r.finalized,'done'],['Canceladas',r.cancelled,'cancel']].map(([k,v,state])=>'<div class="macro-metric" data-metric="'+state+'"><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl><p class="tracking-count-note">Indicadores do cliente, busca e período selecionados, considerando todos os status e páginas.</p>';
}
function changeHtml(el,html){if(el&&el.innerHTML!==html)el.innerHTML=html;}
function patchTripRows(container,html){
 const draft=document.createElement('template');draft.innerHTML=html;
 // The container holds either a driver list or the table and its scroll wrapper.
 const current=container.querySelector('tbody')||container.querySelector('.driver-list');
 const incoming=draft.content.querySelector('tbody')||draft.content.querySelector('.driver-list');
 if(!current||!incoming){changeHtml(container,html);return;}
 const keyed=new Map([...current.children].map(el=>[el.dataset.tripRow,el]));
 let cursor=current.firstElementChild;
 for(const next of [...incoming.children]){
  let row=keyed.get(next.dataset.tripRow);if(row){keyed.delete(next.dataset.tripRow);
   if(row.tagName==='TR'){for(let i=0;i<next.cells.length;i++){const cell=row.cells[i],fresh=next.cells[i];if(cell&&cell.innerHTML!==fresh.innerHTML){if(!cell.contains(document.activeElement))cell.innerHTML=fresh.innerHTML;}}}
   else if(row.innerHTML!==next.innerHTML&&!row.contains(document.activeElement))row.innerHTML=next.innerHTML;
  }else row=next;
  if(row!==cursor)current.insertBefore(row,cursor);cursor=row.nextElementSibling;
 }
 for(const row of keyed.values())row.remove();
}
function canActivateTrip(t,role){return role==='operator'&&t.status==='Programada'&&!t.finished&&!t.trackingActive&&!t.started;}
function activationButton(t,role){return canActivateTrip(t,role)?'<button type="button" class="primary activate-trip" data-activate-trip="'+esc(t.id)+'" aria-label="Ativar viagem '+esc(tripRef(t))+'">ATIVAR VIAGEM</button>':'';}
const activatingTrips=new Set();
function bindActivationButtons(scope,after){
 scope?.querySelectorAll('[data-activate-trip]').forEach(button=>{button.onclick=async()=>{
 const id=button.dataset.activateTrip,owner=me?.id;if(me?.role!=='operator'||activatingTrips.has(id))return;
 activatingTrips.add(id);const old=button.textContent;const peers=()=>[...scope.querySelectorAll('[data-activate-trip]')].filter(b=>b.dataset.activateTrip===id);
 for(const b of peers()){b.disabled=true;b.textContent='Ativando…';}
 try{await api('/trips/'+encodeURIComponent(id)+'/action',{action:'activate',message:null});
 if(me?.id!==owner)return;button.blur();toast('Viagem ativada. Rastreamento autorizado.');
 try{await after(id)}catch(e){toast('Viagem ativada. Atualize a tela para consultar o novo estado.')}
 }catch(e){if(me?.id===owner)toast(e.message)}
 finally{activatingTrips.delete(id);for(const b of peers()){b.disabled=false;b.textContent=old;}}
 };});
}
function bindTripButtons(){const scope=$('#tripRows');scope?.querySelectorAll('[data-trip]').forEach(b=>b.onclick=async()=>{detailReturn='trips';selected=b.dataset.trip;view='detail';await render()});bindActivationButtons(scope,async()=>{if(view==='trips')await trips(true)});}

function patchSelect(id,html){const el=document.getElementById(id);if(!el||document.activeElement===el)return;const next=document.createElement('template');next.innerHTML=html;const fresh=next.content.querySelector('#'+id);if(!fresh)return;const currentValue=el.value;const sig=s=>[...s.options].map(o=>o.value+'|'+o.text).join('\n');if(sig(el)!==sig(fresh)){el.replaceChildren(...fresh.options);if([...el.options].some(o=>o.value===currentValue))el.value=currentValue;else el.value=fresh.value;}}

async function trips(refresh=false){const request=++tripRequest,owner=me?.id,page=tripPage,client=tripClient,search=tripSearch,status=tripStatus,from=tripFrom,to=tripTo;const still=()=>me?.id===owner&&view==='trips'&&request===tripRequest&&page===tripPage&&client===tripClient&&search===tripSearch&&status===tripStatus&&from===tripFrom&&to===tripTo;
 const clients=me.role==='operator'?(await api('/catalog')).clients:[];if(!still())return;if(me.role==='operator'&&tripClient&&!clients.some(c=>c.id===tripClient)){tripClient='';return trips(refresh)};
 const params=new URLSearchParams({page:String(tripPage)});
 if(me.role==='operator'&&tripClient)params.set('clientId',tripClient);
 if(me.role!=='driver'){if(tripSearch.trim())params.set('search',tripSearch.trim());if(tripStatus)params.set('status',tripStatus);if(tripFrom)params.set('from',new Date(tripFrom+'T00:00:00').toISOString());if(tripTo){const end=new Date(tripTo+'T00:00:00');end.setDate(end.getDate()+1);params.set('to',end.toISOString())}}
 const r=await api('/trips?'+params);if(!still())return;
 if(me.role!=='driver'&&tripPage>0&&tripPage*100>=r.total){tripPage=Math.max(0,Math.ceil(r.total/100)-1);return trips(refresh)}
 const filtered=me.role==='driver'?r.items.filter(t=>(!tripStatus||t.status===tripStatus)&&(!tripSearch||[t.code,t.driverName,t.tractor,t.trailer,tripRef(t),t.carrier].join(' ').toLowerCase().includes(tripSearch.toLowerCase()))):r.items;
 const allStatuses=[...new Set([...(r.statuses||r.items.map(t=>t.status)),...(tripStatus&&tripStatus!=='__active'?[tripStatus]:[])])];
 const filters='<div class="tracking-filters"><div class="filterbar"><label>Buscar<input id="tripSearch" maxlength="160" placeholder="Código, motorista ou placa" value="'+esc(tripSearch)+'"></label><label>Status<select id="tripStatus"><option value="">Todos os status</option>'+(me.role!=='driver'?'<option value="__active" '+(tripStatus==='__active'?'selected':'')+'>Em operação (todas)</option>':'')+allStatuses.map(k=>'<option '+(k===tripStatus?'selected ':'')+'value="'+esc(k)+'">'+esc(k)+'</option>').join('')+'</select></label>'+(me.role==='operator'?'<label>Cliente<select id="tripClient"><option value="">Todos os clientes</option>'+clientOpts(clients).map(c=>'<option value="'+esc(c[0])+'" '+(tripClient===c[0]?'selected':'')+'>'+esc(c[1])+'</option>').join('')+'</select></label>':'')+'</div>'+(me.role!=='driver'?'<div class="filter-dates"><label>Programadas de<input id="tripFrom" type="date" value="'+esc(tripFrom)+'"></label><label>Até<input id="tripTo" type="date" value="'+esc(tripTo)+'"></label>'+btn('Limpar filtros','clearTripFilters')+'</div>':'')+'</div>';
 const badge=t=>'<span class="status" data-state="'+esc(t.status)+'">'+esc(t.status)+'</span>'+(!t.finished?'<small class="muted"> · '+(t.trackingActive?'Ativa':'Inativa')+'</small>':'');
 const open=t=>'<button class="open-trip" data-trip="'+esc(t.id)+'" aria-label="Abrir viagem '+esc(t.code)+'">Detalhes <span aria-hidden="true">›</span></button>';
 const rows=me.role==='driver'?'<div class="driver-list">'+filtered.map(t=>'<article class="driver-trip" data-trip-row="'+esc(t.id)+'"><div class="row spread"><strong>'+esc(t.code)+'</strong>'+badge(t)+'</div><h3>'+esc(tripRef(t))+'</h3><p>Programada: '+date(t.scheduled)+'</p><p>Placa: '+esc(t.tractor||'Não informada')+'</p>'+open(t)+'</article>').join('')+'</div>':'<div class="table-scroll" tabindex="0" role="region" aria-label="Lista de viagens"><table class="operation-table"><thead><tr><th scope="col">Código da viagem</th><th scope="col">Status</th><th scope="col">Motorista</th>'+(me.role==='operator'?'<th scope="col">Cliente / CNPJ</th>':'')+'<th scope="col">Cavalo / carreta</th><th scope="col">Programação</th><th scope="col">Último GPS</th><th scope="col">Distância</th><th scope="col">Ação</th></tr></thead><tbody>'+filtered.map(t=>'<tr data-trip-row="'+esc(t.id)+'"><th scope="row"><button class="trip-link" data-trip="'+esc(t.id)+'">'+esc(tripRef(t))+'</button><br><small>'+esc(t.code)+'</small></th><td data-label="Status"><div class="trip-state-actions">'+badge(t)+activationButton(t,me.role)+'</div></td><td data-label="Motorista">'+esc(t.driverName||'Pendente')+'</td>'+(me.role==='operator'?'<td data-label="Cliente / CNPJ">'+esc(t.clientName||'—')+'<br><small>'+esc(t.clientCnpj||'CNPJ pendente')+'</small></td>':'')+'<td data-label="Cavalo / carreta">'+esc(t.tractor||'—')+'<br><small>'+esc(t.trailer||'—')+'</small></td><td data-label="Programação">'+date(t.scheduled)+'</td><td data-label="Último GPS">'+date(t.lastFix)+'</td><td class="numeric" data-label="Distância">'+num(t.distanceKm)+' km</td><td class="trip-card-action" data-label="Ação">'+open(t)+'</td></tr>').join('')+'</tbody></table></div>';
 const cards=me.role==='driver'?'':trackingCards(r.summary);
 const resultText=filtered.length+' nesta página · '+r.total+' '+(me.role==='driver'?'no total':'resultado(s)')+' · Página '+(tripPage+1)+' de '+Math.max(1,Math.ceil(r.total/100)),empty=filtered.length?'':'<p class="empty-state">Nenhuma viagem disponível para os filtros.</p>';
 if(refresh&&$('#tripRows')){
  changeHtml($('#trackingKpis'),cards);
  const result=$('#tripResult');if(result&&result.textContent!==resultText)result.textContent=resultText;
  patchSelect('tripStatus',filters);patchSelect('tripClient',filters);
  patchTripRows($('#tripRows'),rows);changeHtml($('#tripEmpty'),empty);
  $('#prev').disabled=tripPage===0;$('#next').disabled=(tripPage+1)*100>=r.total;bindTripButtons();
  return;
 }
 content((me.role==='driver'?'':'<div id="trackingKpis">'+cards+'</div>')+'<div class="operations-layout tracking-only">'+panel(me.role==='driver'?'Demandas atribuídas':me.role==='client'?'Entregas autorizadas':'Viagens monitoradas',filters+(me.role==='operator'?'<div class="row tracking-actions">'+btn('Programar viagem','newFromTracking','primary')+'</div>':'')+'<p class="result-count" id="tripResult">'+resultText+'</p><div id="tripRows">'+rows+'</div><div id="tripEmpty">'+empty+'</div><div class="row pager">'+btn('Página anterior','prev')+btn('Próxima página','next')+'</div>')+'</div>');
 const applyFilters=()=>{const from=$('#tripFrom')?.value||'',to=$('#tripTo')?.value||'';if(from&&to&&from>to){toast('A data inicial deve ser anterior ou igual à final.');return}tripSearch=$('#tripSearch').value;tripStatus=$('#tripStatus').value;tripClient=$('#tripClient')?.value||'';tripFrom=from;tripTo=to;tripPage=0;trips(true).catch(e=>toast(e.message));};for(const id of ['tripSearch','tripStatus','tripClient','tripFrom','tripTo']){const el=document.getElementById(id);if(el)el.onchange=applyFilters}$('#tripSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyFilters()}};on('clearTripFilters',async()=>{tripSearch=tripStatus=tripClient=tripFrom=tripTo='';tripPage=0;await trips()});$('#prev').disabled=tripPage===0;$('#next').disabled=(tripPage+1)*100>=r.total;on('prev',async()=>{tripPage--;await trips(true)});on('next',async()=>{tripPage++;await trips(true)});on('newFromTracking',async()=>{view='new';selected=null;await render()});bindTripButtons()}
function routeSvg(fixes,stages){const all=[...fixes,...stages];if(!all.length)return '<p>Sem posições registradas.</p>';const xs=all.map(p=>p.lon),ys=all.map(p=>p.lat),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);const scale=Math.min(550/Math.max(maxX-minX,.00001),260/Math.max(maxY-minY,.00001));const x=p=>25+(p.lon-minX)*scale,y=p=>285-(p.lat-minY)*scale;const line=fixes.map(p=>x(p)+','+y(p)).join(' ');return '<svg class="map" viewBox="0 0 600 310" role="img" aria-label="Traçado das posições registradas, sem mapa cartográfico"><polyline points="'+line+'" fill="none" stroke="#17669b" stroke-width="3"/>'+stages.map(p=>'<circle cx="'+x(p)+'" cy="'+y(p)+'" r="6" fill="#a96916"><title>'+esc(p.label)+'</title></circle>').join('')+(fixes.length?'<circle cx="'+x(fixes.at(-1))+'" cy="'+y(fixes.at(-1))+'" r="7" fill="#16794f"/>':'')+'</svg><p class="muted">Traçado GPS registrado, sem mapa cartográfico ou cálculo de rota planejada. Linhas entre pontos não comprovam percurso em lacunas.</p>'}
function stopAuditPanel(a,error=''){
 if(!a)return panel('Auditoria de paradas','<p>'+esc(error||'Auditoria indisponível. Atualize a viagem.')+'</p>');
 const stops=a.stops||[];
 const row=(s,i)=>'<div class="trip"><div><strong>Parada '+(i+1)+' · '+esc(duration(s.durationSeconds))+'</strong><p>'+esc(s.stageLabel?'Pátio / etapa: '+s.stageLabel:'Fora de etapa registrada')+' · '+esc(s.state)+'</p><p>Início observado: '+date(s.start)+'<br>Última posição parada: '+date(s.lastEvidence)+(s.resumedAt?'<br>Retomada observada: '+date(s.resumedAt):'')+'</p><small>Latitude: '+esc(s.lat.toFixed(6))+' · Longitude: '+esc(s.lon.toFixed(6))+' · Precisão inicial: '+esc(num(s.accuracy,0))+' m</small></div><a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s.lat+','+s.lon)+'" target="_blank" rel="noopener noreferrer">Ver local</a></div>';
 return panel('Auditoria de paradas','<div class="grid">'+[['Tempo total da viagem (inclui pausas)',duration(a.elapsedSeconds)],['Movimento registrado',duration(a.movingSeconds)],['Paradas identificadas',String(stops.length)],['Paradas fora de etapa registrada',duration(a.routeStopSeconds)],['Paradas em pátio / etapa',duration(a.yardStopSeconds)],['Permanência em etapas',duration(a.yardPermanenceSeconds)],['Total de paradas identificadas',duration(a.stopSeconds)]].map(([k,v])=>'<div class="stat"><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div><p class="muted">Paradas inferidas por GPS a partir de '+esc(duration(a.minimumStopSeconds))+'. Duração medida entre posições paradas; intervalos sem evidência e rastreamento inativo não são somados. O total de paradas em pátio já integra o total de paradas e não deve ser somado novamente à permanência na etapa.</p><p class="muted">Última evidência GPS: '+date(a.lastEvidence)+'. Paradas em andamento são calculadas até a última posição válida.</p>'+(stops.length?stops.map(row).join(''):'<p>Nenhuma parada identificada nos dados disponíveis.</p>'));
}
function stageAuditTimes(z,a){const t=a?.stageTimes?.find(x=>x.id===z.id);if(!t)return '';return '<br>Permanência no local: '+esc(duration(t.permanenceSeconds))+(t.permanenceSeconds!=null&&!t.departed?' (até última posição dentro da cerca; saída não registrada)':'')+'<br>Tempo de atividade confirmada: '+esc(duration(t.workSeconds));}
function cargoEndpoints(stages){return panel('Origem e destino', ['origin','destination'].map(role=>{const z=stages.find(s=>s.cargoRole===role),title=role==='origin'?'Origem · coleta':'Destino · entrega';return '<div class="stage"><h3>'+title+'</h3>'+(z?'<p><strong>'+esc(z.label)+'</strong></p><p>'+esc(z.address||'Endereço não informado')+'</p><a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(z.lat+','+z.lon)+'" target="_blank" rel="noopener noreferrer">Abrir localização</a>':'<p class="muted">Não identificada na programação original.</p>')+'</div>'}).join(''))}
function tripStatusChip(t){return '<span class="status" data-state="'+esc(t.status)+'">'+esc(t.status)+'</span>'}
function infoFields(fields){return '<dl class="detail-fields">'+fields.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v??'—')+'</dd></div>').join('')+'</dl>'}
function stageName(z){return z?.cargoRole==='origin'?'Coleta / carregamento':z?.cargoRole==='destination'?'Entrega / descarga':z?.label||'Etapa'}
function cargoStage(d,a,role){const id=role==='origin'?a?.cargo?.originId:a?.cargo?.destinationId;return d.stages.find(z=>z.id===id)||d.stages.find(z=>z.cargoRole===role)}
function endpointCard(z,role){return '<div class="endpoint"><span class="endpoint-dot '+role+'"></span><div><small>'+ (role==='origin'?'ORIGEM · COLETA':'DESTINO · ENTREGA')+'</small><h3>'+esc(z?.label||'Não identificado')+'</h3><p>'+esc(z?.address||'Endereço não informado')+'</p>'+(z?'<a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(z.lat+','+z.lon)+'" target="_blank" rel="noopener noreferrer">Ver localização ↗</a>':'')+'</div></div>'}
function timingCards(t,a){
 const c=a?.cargo||{},metric=(label,value,sub,ongoing=false)=>'<div class="timing-card"><span>'+esc(label)+'</span><strong>'+esc(duration(value))+'</strong><small>'+esc((ongoing?'Em andamento · ':'')+sub)+'</small></div>';
 return '<div class="timing-grid">'+[
 metric('Tempo de coleta',c.loadingSeconds,c.loadingBasis||'Aguardando evidência',c.loadingOngoing),
 metric('Tempo de viagem',c.travelSeconds,'Saída da coleta → chegada ao destino',c.travelOngoing),
 metric('Paradas no trajeto',a?.travelStops,'Paradas identificadas por GPS'),
 metric('Tempo de descarga',c.unloadingSeconds,c.unloadingBasis||'Aguardando evidência',c.unloadingOngoing),
 metric('Carga + descarga',c.handlingSeconds,'Soma das permanências operacionais'),
 metric('Tempo total da operação',a?.elapsedSeconds,'Ativação → encerramento',!!t.trackingActive),
 metric('Em movimento',a?.movingSeconds,'Movimento registrado pelo GPS'),
 metric('Total de paradas',a?.stopSeconds,'Inclui pátios e percurso')
 ].join('')+'</div><p class="audit-note">Coleta e descarga representam permanência operacional na cerca, não duração física comprovada do manuseio. Tempo de viagem inclui paradas e eventuais lacunas; não some os indicadores novamente. '+esc(c.endpointBasis||'')+'</p>';
}
function historyTimeline(d,a){
 const ev=d.events.map(e=>({...e,label:e.kind==='Programada'?'Viagem criada':e.kind==='Operação iniciada'?'Viagem iniciada pelo operador':e.kind==='Retomada'?'Viagem retomada':e.kind==='Finalizada'?'Viagem finalizada':e.kind}));
 if(!ev.some(e=>e.kind==='Programada')&&d.trip.created)ev.push({at:d.trip.created,label:'Viagem criada',message:'Registro de criação',source:'Sistema'});
 for(const e of ev){const s=d.stages.find(z=>z.id===e.stageId);if(s&&e.kind==='Chegada')e.label='Chegada · '+stageName(s);if(s&&e.kind==='Saída')e.label='Saída · '+stageName(s);if(e.kind==='Entrega comprovada')e.label='Entrega comprovada';}
 return '<ol class="trip-timeline">'+ev.sort((x,y)=>new Date(y.at)-new Date(x.at)).map(e=>'<li><span class="timeline-dot" data-kind="'+esc(e.kind||'')+'"></span><div><time>'+esc(date(e.at))+'</time><strong>'+esc(e.label)+'</strong><p>'+esc(e.message)+'</p><small>'+esc(e.source)+'</small></div></li>').join('')+'</ol>';
}
function proofGallery(d){
 if(!d.pods.length)return '<div class="blank-state"><strong>Nenhum comprovante recebido</strong><p>Os comprovantes enviados pelo motorista aparecerão aqui.</p></div>';
 return '<div class="proof-grid">'+d.pods.map(p=>{const url='/api/pods/'+encodeURIComponent(p.id),image=['image/jpeg','image/png','image/webp'].includes(p.contentType),stage=d.stages.find(z=>z.id===p.stageId);return '<article class="proof-card">'+(image?'<button type="button" class="proof-preview" data-proof="'+esc(p.id)+'" aria-label="Ampliar comprovante"><img loading="lazy" src="'+url+'?preview=true" alt="Comprovante da viagem '+esc(tripRef(d.trip))+'"><span>Ampliar imagem ↗</span></button>':'<div class="proof-document">Documento PDF</div>')+'<div class="proof-meta"><div class="row spread"><strong>'+esc(stage?.label||'Comprovante')+'</strong><span class="tag">'+(p.locationVerified?'Localização validada':'Não verificada')+'</span></div>'+infoFields([['Captura',date(p.captured)],['Recebimento',date(p.received)],['Localização',p.lat!=null&&p.lon!=null?Number(p.lat).toFixed(6)+', '+Number(p.lon).toFixed(6):'Não registrada']])+'<details><summary>Integridade do arquivo</summary><small class="proof-hash">SHA-256: '+esc(p.sha256)+'</small></details><a class="download-link" href="'+url+'" download>Baixar comprovante ↓</a></div></article>'}).join('')+'</div>';
}
function bindProofs(d){
 document.querySelectorAll('[data-proof]').forEach(b=>b.onclick=()=>{const pod=d.pods.find(p=>p.id===b.dataset.proof);if(!pod)return;const dialog=document.createElement('dialog');dialog.className='proof-dialog';const url='/api/pods/'+encodeURIComponent(pod.id);dialog.innerHTML='<div class="row spread"><strong>Comprovante · '+esc(tripRef(d.trip))+'</strong><button type="button" data-close>Fechar ×</button></div><img src="'+url+'?preview=true" alt="Comprovante ampliado"><a href="'+url+'" download>Baixar original ↓</a>';document.body.append(dialog);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.showModal()});
 document.querySelectorAll('.proof-preview img').forEach(img=>img.addEventListener('error',()=>{img.hidden=true;const b=img.closest('button');if(b)b.querySelector('span').textContent='Imagem indisponível · tente abrir'},{once:true}));
}
function detailStages(d,a){
 return '<div class="stage-cards">'+d.stages.map(z=>{const q=a?.stageTimes?.find(x=>x.id===z.id);return '<article class="stage-card"><div class="row spread"><h3>'+esc(z.label)+'</h3><span class="tag">'+esc(stageName(z))+'</span></div><p>'+esc(z.address)+' · cerca '+esc(z.radius)+' m</p>'+infoFields([['Chegada',date(z.arrived)],['Saída',date(z.departed)],['Fim operacional',date(q?.operationalEnd)],['Permanência',duration(q?.permanenceSeconds)],['Atividade confirmada',duration(q?.workSeconds)],['Evidência de término',q?.endBasis||'—']])+'</article>'}).join('')+'</div>';
}
function operatorControls(t){return me.role==='operator'&&!t.finished?panel('Gestão operacional','<div class="row spread"><p>Rastreamento '+(t.trackingActive?'ativo':'inativo')+'</p>'+activationButton(t,me.role)+'</div>'+form('operatorOcc',field('message','Ocorrência','text','required maxlength="1000"'),'Registrar ocorrência')+form('cancel',field('message','Motivo de cancelamento','text','required maxlength="1000"'),'Cancelar viagem')):''}
function operatorDetail(d,a,auditError){
 const t=d.trip,origin=cargoStage(d,a,'origin'),destination=cargoStage(d,a,'destination');
 return '<div class="detail-top"><div><div class="eyebrow">TORRE DE CONTROLE / VIAGEM</div><div class="row"><h1>'+esc(tripRef(t))+'</h1>'+tripStatusChip(t)+'</div><p class="detail-id">'+esc(t.code)+'</p></div><div class="row no-print">'+activationButton(t,me.role)+btn('Voltar','back')+btn('Atualizar','reload')+btn('Imprimir / PDF','print')+'</div></div>'+
 '<div class="detail-tabs no-print" role="tablist" aria-label="Seções da viagem">'+[['overview','Visão geral'],['audit','Auditoria de tempos'],['proof','Comprovantes ('+d.pods.length+')'],['management','Operação']].map(([k,v],i)=>'<button type="button" role="tab" data-detail-tab="'+k+'" aria-selected="'+(i===0)+'">'+esc(v)+'</button>').join('')+'</div>'+
 '<section class="detail-view" data-detail-view="overview">'+
 '<div class="detail-summary">'+panel('Dados da viagem',infoFields([['Motorista',t.driverName||'Pendente'],['Transportadora',t.carrier||'—'],['Cavalo',t.tractor],['Carreta',t.trailer],['Criada em',date(t.created)],['Programada para',date(t.scheduled)],['Ativada em',date(t.started)],['Encerrada em',date(t.finished)],...(me.role==='operator'?[['Empresa cliente',clientLabel(t)],['CPF do motorista',t.driverCpf]]:[])]))+panel('Origem e destino',endpointCard(origin,'origin')+endpointCard(destination,'destination'))+'</div>'+
 '<div id="detailTiming">'+timingCards(t,a)+'</div>'+
 '<div class="tracking-layout">'+panel('Rastreamento','<div class="map-toolbar"><span class="map-label">Histórico de percurso</span><span>'+esc(num(t.distanceKm))+' km · '+esc(num(t.maxSpeed,0))+' km/h máx.</span></div><div id="routeMap" class="live-map"></div><div class="map-legend"><span><i class="legend-gps"></i>Posições GPS originais</span><span><i class="legend-dash"></i>Rota planejada</span><span><i class="legend-stop"></i>Paradas</span><span><i class="legend-match"></i>Percurso viário estimado</span></div><p class="audit-note" id="routeEvidence">Pontos afastados ou separados por lacunas não são ligados artificialmente.</p><p>Última posição: '+esc(date(t.lastFix))+'</p>'+(t.gapAlerted?'<p class="warn">Perda de comunicação detectada.</p>':''))+panel('Histórico da viagem',historyTimeline(d,a))+'</div>'+panel('Comprovantes recentes',d.pods.length?proofGallery({...d,pods:d.pods.slice(-1)})+'<button type="button" id="allProofs">Ver todos os comprovantes</button>':'<p>Nenhum comprovante recebido.</p>')+'</section>'+
 '<section class="detail-view" data-detail-view="audit" hidden>'+panel('Tempos operacionais',timingCards(t,a)+(auditError?'<p class="warn">'+esc(auditError)+'</p>':''))+panel('Coleta, entrega e demais etapas',detailStages(d,a))+stopAuditPanel(a,auditError)+'</section>'+
 '<section class="detail-view" data-detail-view="proof" hidden>'+panel('Comprovantes da viagem',proofGallery(d))+'</section>'+
 '<section class="detail-view" data-detail-view="management" hidden>'+operatorControls(t)+panel('Etapas registradas',detailStages(d,a))+'</section>';
}
function bindDetailTabs(){
 on('allProofs',()=>document.querySelector('[data-detail-tab="proof"]')?.click());document.querySelectorAll('[data-detail-tab]').forEach(b=>b.onclick=()=>{const name=b.dataset.detailTab;document.querySelectorAll('[data-detail-tab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));document.querySelectorAll('[data-detail-view]').forEach(v=>v.hidden=v.dataset.detailView!==name);if(name==='overview'&&window.MozMaps)MozMaps.resize();});
}
let roadTraceGeneration=0;
async function loadRoadTrace(id,d,fixes,audit){
 const generation=++roadTraceGeneration,el=document.getElementById('routeEvidence'),mapElement=document.getElementById('routeMap');if(!el||!mapElement)return;
 const alive=()=>generation===roadTraceGeneration&&selected===id&&document.getElementById('routeMap')===mapElement;
 const draw=lines=>{if(alive())MozMaps.route('routeMap',fixes,d.stages,d.trip.gapSeconds,d.plan,audit?.stops||[],lines)};
 if(fixes.length<2){el.textContent='Sem posições suficientes para reconstruir o trajeto. GPS original preservado.';return}
 el.textContent='Reconstruindo o percurso pela malha viária. Pontos originais preservados.';
 // A configured, authorized matching service may provide additional coverage; the default is local.
 if(window.MozRoadMatch){try{
 const r=await MozRoadMatch.match(fixes,d.trip.gapSeconds,alive,(lines,matched,eligible)=>{if(alive()){draw(lines);el.textContent='Ajustando à malha viária: '+matched+' de '+eligible+' trechos analisados.'}});
 if(!alive())return;if(r.lines.length){draw(r.lines);el.textContent='Traçado viário estimado: '+r.matched+' de '+r.eligible+' trechos elegíveis ajustados.'+(r.limited||r.failed?' Cobertura parcial.':'')+' Trechos sem correspondência permanecem apenas como pontos GPS; lacunas não são interpoladas.';return}
 }catch{}}
 if(d.roadMatchingEnabled){try{const lines=[];let page=0,more=true;while(more&&page<128){const r=await api('/trips/'+id+'/road-trace?page='+page);if(!alive())return;lines.push(...(r.lines||[]));more=r.hasMore;page++;if(lines.length)draw(lines)}
 if(lines.length){el.textContent=(more?'Ajuste viário estimado parcial. ':'Ajuste viário estimado. ')+'Pontos GPS originais preservados; sem interpolação de lacunas.';return}
 }catch{}}
 if(alive())el.textContent='Não foi possível ajustar o trajeto à malha viária com confiança. Exibindo somente posições GPS originais, sem inventar um caminho.';
}
async function detail(){const id=selected;const d=await api('/trips/'+id);const t=d.trip,s=d.stages.find(z=>z.order===t.currentStage);let fixes=[],audit=null,auditError='';if(me.role!=='driver'){try{audit=await api('/trips/'+id+'/audit')}catch(e){auditError=e.message;}for(let page=0;page<100;page++){const batch=await api('/trips/'+id+'/fixes?page='+page);fixes.push(...batch);if(batch.length<1000)break;}}if(selected!==id)return;const active=!!t.trackingActive,driver=me.role==='driver';const pending=driver?await pendingProofs(id):[],localEnd=pending.some(x=>x.finish);const proofStages=active?d.stages.filter(z=>z.order>=t.currentStage&&(z.requirePod||z.id===s?.id&&z.arrived)):[];
 const act=driver&&!t.finished?(localEnd?'<p class="warn">Viagem encerrada no aparelho. '+(pending.some(z=>z.state==='review')?'Comprovante preservado; conferência necessária.':'Aguardando sincronização e validação do comprovante.')+'</p>':active?'<p id="gpsStatus" role="status">'+(navigator.onLine?'GPS autorizado pelo operador.':'Sem internet · GPS continua registrando localmente.')+'</p>':'<p id="gpsStatus">Viagem inativa. Aguardando ativação pelo operador.</p>')+(active&&!localEnd&&proofStages.length?'<form id="podForm">'+select('stageId','Etapa do comprovante',proofStages.map(z=>[z.id,z.label]))+'<label>Fotografe o comprovante<input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" required></label>'+submit('SALVAR COMPROVANTE')+'</form>':'')+(pending.length?'<p class="muted">'+pending.length+' comprovante(s) salvo(s) no aparelho.</p>':'')+form('occ',field('message','Registrar ocorrência','text','required maxlength="1000"'),'Enviar ocorrência'):'';
 if(!driver){content(operatorDetail(d,audit,auditError));bindDetailTabs();bindProofs(d);}else{content('<div class="row">'+btn('Voltar','back')+btn('Atualizar','reload')+(!driver?btn('Imprimir / salvar PDF','print'):'')+'</div>'+panel('Código da viagem: '+tripRef(t),'<p class="muted">ID MOZ: '+esc(t.code)+'</p><p>Programada: '+date(t.scheduled)+' · Iniciada: '+date(t.started)+' · Encerrada: '+date(t.finished)+'</p><span class="status">'+esc(t.status)+'</span><p>Motorista: '+esc(t.driverName||'Pendente')+' · Cavalo: '+esc(t.tractor)+' · Carreta: '+esc(t.trailer)+'</p><div class="grid"><div class="stat"><small>Distância registrada</small><strong>'+num(t.distanceKm)+' km</strong></div><div class="stat"><small>Velocidade máxima</small><strong>'+num(t.maxSpeed,0)+' km/h</strong></div><div class="stat"><small>Em movimento</small><strong>'+hours(t.movingSeconds/3600)+'</strong></div><div class="stat"><small>Parado</small><strong>'+hours(t.idleSeconds/3600)+'</strong></div></div><p>Última posição válida: '+date(t.lastFix)+'</p>'+(t.gapAlerted?'<p class="warn">Perda de comunicação detectada.</p>':'')+act)+cargoEndpoints(d.stages)+(me.role==='operator'?panel('Vinculação comercial','<p>'+esc(clientLabel(t))+'</p><p>CPF do motorista: '+esc(t.driverCpf)+'</p>'):'')+(me.role==='operator'&&!t.finished?panel('Ativação da viagem','<p>Rastreamento '+(active?'ativo':'inativo')+'.</p>'+(active?'<p>Viagem ativada. O rastreamento permanece autorizado até o encerramento ou cancelamento.</p>':btn('ATIVAR VIAGEM','toggleTracking','primary'))):'')+(me.role==='operator'&&!t.finished?panel('Gestão de ocorrência',form('operatorOcc',field('message','Ocorrência','text','required maxlength="1000"'),'Registrar ocorrência')+form('cancel',field('message','Motivo de cancelamento','text','required maxlength="1000"'),'Cancelar viagem')):'')+panel('Etapas',d.stages.map(z=>'<div class="stage"><h3>'+esc(z.label)+'</h3><p>'+esc(z.address)+' · '+esc(z.radius)+' m</p><p>Chegada: '+date(z.arrived)+'<br>Início confirmado: '+date(z.workStart)+'<br>Fim confirmado: '+date(z.workEnd)+'<br>Saída: '+date(z.departed)+stageAuditTimes(z,audit)+'</p><a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(z.lat+','+z.lon)+'" target="_blank" rel="noopener noreferrer">Abrir endereço</a></div>').join(''))+(!driver?stopAuditPanel(audit,auditError):'')+(!driver?panel('Auditoria de rota','<div id="routeMap" class="live-map"></div><p class="muted">Percurso registrado; lacunas de comunicação e inativações não são interpoladas. Marcadores vermelhos identificam paradas; marcadores dourados identificam etapas.</p>'):'')+panel('Comprovantes',d.pods.length?d.pods.map(p=>'<div class="trip"><div>'+esc(p.fileName)+'<p>'+date(p.captured)+' · '+(p.locationVerified?'Localização compatível':'Localização não verificada')+'</p><small>SHA-256: '+esc(p.sha256)+'</small></div><a href="/api/pods/'+esc(p.id)+'" download>Baixar</a></div>').join(''):'<p>Nenhum comprovante recebido.</p>')+panel('Histórico operacional',d.events.map(e=>'<div class="trip"><div><strong>'+esc(e.kind)+'</strong><p>'+esc(e.message)+'</p><small class="muted">'+date(e.at)+' · '+esc(e.source)+'</small></div></div>').join('')||'<p>Sem eventos.</p>'));}
 if(!driver&&window.MozMaps){MozMaps.route('routeMap',fixes,d.stages,t.gapSeconds,d.plan,audit?.stops||[]);loadRoadTrace(id,d,fixes,audit);}on('back',async()=>{view=me.role==='driver'?'trips':detailReturn;selected=null;await render()});on('reload',async()=>{const tab=document.querySelector('[data-detail-tab][aria-selected=true]')?.dataset.detailTab;await detail();if(tab)document.querySelector('[data-detail-tab="'+tab+'"]')?.click()});on('print',()=>window.print());const action=async(a,m)=>{const tab=document.querySelector('[data-detail-tab][aria-selected=true]')?.dataset.detailTab;await api('/trips/'+id+'/action',{action:a,message:m||null});await detail();if(tab)document.querySelector('[data-detail-tab="'+tab+'"]')?.click()};
 bindActivationButtons($('#content'),async activatedId=>{if(view==='detail'&&selected===activatedId){const tab=document.querySelector('[data-detail-tab][aria-selected=true]')?.dataset.detailTab;await detail();if(tab)document.querySelector('[data-detail-tab="'+tab+'"]')?.click()}});wire('occ',x=>action('occurrence',x.message));wire('operatorOcc',x=>action('occurrence',x.message));wire('cancel',async x=>{if(confirm('Cancelar esta viagem?'))await action('cancel',x.message)});
 wire('podForm',async(x,f)=>{const file=f.elements.file.files[0],stage=proofStages.find(z=>z.id===x.stageId);if(!file||!stage)return;if(file.size>20*1024*1024)throw new Error('Arquivo excede 20 MB.');
 const finish=stage.finishOnPod&&stage.order===d.stages.length-1;
 const item={id:crypto.randomUUID(),user:me.id,trip:id,type:'pod',captured:new Date().toISOString(),stageId:stage.id,finish,file,state:'pending'};
 if(window.MozNative){if(typeof window.MozNative.saveOfflineProof!=='function')throw new Error('Atualize o MOZ Driver para salvar comprovantes offline.');const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});if(!window.MozNative.saveOfflineProof(item.id,item.user,id,t.trackingSince,stage.id,item.captured,finish,base64))throw new Error('Não foi possível gravar o comprovante no armazenamento do aparelho.');}
 else{await queue(item);if(finish&&tracking===id)stopGps();}
 toast(finish?'Viagem encerrada no aparelho; confirmação após sincronização.':'Comprovante salvo no aparelho.');
 f.reset();await flush();await detail();});
 if((t.finished||!t.trackingActive)&&tracking===id&&!window.MozNative)stopGps();
}
let trackingEpoch=null,trackingCheck=false,permissionDeniedEpoch=null;
function stopGps(forceNative=false){if(forceNative&&window.MozNative){try{window.MozNative.stopTracking()}catch{}}if(watch!==null&&navigator.geolocation)navigator.geolocation.clearWatch(watch);watch=null;tracking=null;trackingEpoch=null;}
async function pendingProofs(id){let local=(await getQueue()).filter(q=>q.user===me?.id&&q.trip===id&&q.type==='pod');if(window.MozNative&&typeof window.MozNative.pendingProofs==='function'){try{local=local.concat(JSON.parse(window.MozNative.pendingProofs(me.id,id)))}catch{}}return local;}
async function syncTracking(){if(!me||me.role!=='driver'||!me.identityVerified){if(tracking)stopGps(true);return;}if(trackingCheck)return;trackingCheck=true;const owner=me.id;try{
 const a=await api('/driver/tracking');if(!me||me.id!==owner)return;
 if(!a?.tripId||!a.trackingSince||!a.offlineAllowed){if(tracking)stopGps();return;}
 const epoch=a.trackingSince;
 // Cache the activated demand before it is needed in an area without internet.
 const snapshot=offlineRead()?.data?.['/trips/'+a.tripId];if(navigator.onLine&&(!snapshot||snapshot.trip.trackingSince!==epoch||Date.now()-(window.mozLastOfflineSnapshot||0)>30000)){try{await api('/trips/'+a.tripId);window.mozLastOfflineSnapshot=Date.now();}catch{}}
 const pending=await pendingProofs(a.tripId);
 if(pending.some(z=>z.finish)&&!window.MozNative){if(tracking)stopGps();return;}
 if(tracking!==a.tripId||trackingEpoch!==epoch){stopGps();if(permissionDeniedEpoch===epoch)return;startGps(a.tripId,epoch);}
 if(window.MozNative&&tracking===a.tripId&&!document.hidden&&typeof window.MozNative.canStartAuthorizedTracking==='function'&&window.MozNative.canStartAuthorizedTracking(epoch)){window.MozNative.startAuthorizedTracking(a.tripId,owner,epoch);}
 }catch(e){if(e.status===403){stopGps(true);}/* A network failure does not revoke a previously activated trip. */}finally{trackingCheck=false;}}
function startGps(id,epoch){if(!me||me.role!=='driver')return;tracking=id;trackingEpoch=epoch;const owner=me.id;
 if(window.MozNative){if(document.hidden){tracking=null;trackingEpoch=null;return;}try{if(typeof window.MozNative.saveOfflineProof!=='function'){permissionDeniedEpoch=epoch;stopGps(true);toast('Atualize o aplicativo MOZ Driver para utilizar o modo offline.');return;}window.MozNative.startAuthorizedTracking(id,owner,epoch);}catch{stopGps(true);}return;}
 if(!navigator.geolocation){stopGps();return;}
 let last=0;watch=navigator.geolocation.watchPosition(async p=>{if(!me||me.id!==owner||tracking!==id||trackingEpoch!==epoch)return;if(p.timestamp<new Date(epoch).getTime()||p.timestamp-last<5000)return;last=p.timestamp;
 const fix={id:crypto.randomUUID(),at:new Date(p.timestamp).toISOString(),lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,speed:p.coords.speed===null?null:p.coords.speed*3.6,trackingSince:epoch};try{await queue({id:fix.id,user:owner,trip:id,type:'fix',fix});const g=$('#gpsStatus');if(g)g.textContent=(navigator.onLine?'GPS ativo':'GPS offline · armazenando no aparelho')+' · precisão '+Math.round(fix.accuracy)+' m';await flush()}catch(e){toast('Não foi possível salvar posição local. '+e.message)}},e=>{if(e.code===1){permissionDeniedEpoch=epoch;stopGps();}const g=$('#gpsStatus');if(g)g.textContent='GPS indisponível: confira as permissões do dispositivo.';},{enableHighAccuracy:true,maximumAge:0,timeout:20000});
}
const dbPromise=new Promise((resolve,reject)=>{const q=indexedDB.open('moz-local',1);q.onupgradeneeded=()=>q.result.createObjectStore('queue',{keyPath:'id'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
async function tx(mode,fn){const db=await dbPromise;return new Promise((resolve,reject)=>{const t=db.transaction('queue',mode);const req=fn(t.objectStore('queue'));t.oncomplete=()=>resolve(req.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
const queue=item=>tx('readwrite',s=>s.put(item));const remove=id=>tx('readwrite',s=>s.delete(id));const getQueue=()=>tx('readonly',s=>s.getAll());
async function flush(){if(sending||!me||me.role!=='driver'||!navigator.onLine)return;sending=true;const owner=me.id;try{
 const items=(await getQueue()).filter(q=>q.user===owner&&q.state!=='review').sort((a,b)=>new Date(a.fix?.at||a.captured)-new Date(b.fix?.at||b.captured));
 for(let i=0;i<items.length&&me?.id===owner;){const item=items[i];try{
 if(item.type==='fix'){const batch=[item];while(batch.length<100&&items[i+batch.length]?.type==='fix'&&items[i+batch.length].trip===item.trip)batch.push(items[i+batch.length]);const r=await api('/trips/'+item.trip+'/fixes',batch.map(x=>x.fix));const ids=[...(r.acceptedIds||[]),...(r.discardIds||[])];for(const q of batch)if(ids.includes(q.id))await remove(q.id);if(r.trackingActive===false&&tracking===item.trip)stopGps();if(ids.length<batch.length)break;i+=batch.length;}
 else{const f=new FormData();f.append('id',item.id);f.append('captured',item.captured);if(item.stageId)f.append('stageId',item.stageId);f.append('file',item.file);const r=await api('/trips/'+item.trip+'/pod',f);if(item.finish&&r.status!=='Finalizada'){await queue({...item,state:'review'});toast('Comprovante recebido; encerramento requer conferência.');}else{await remove(item.id);toast('Comprovante sincronizado.');}if(r.status==='Finalizada'&&tracking===item.trip)stopGps();i++;}
 }catch(e){if(item.type==='pod'&&(e.status===400||e.status===404)){await queue({...item,state:'review'});toast('Comprovante preservado no aparelho; '+e.message);i++;continue;}break;}
 }
 }finally{sending=false}}
let noticePage=0;
async function notices(show){if(!me||me.role==='global')return;const owner=me.id;const r=await api('/notices?page=0');if(me?.id!==owner)return;$('#count').textContent=r.unread;const newest=r.items[0];if(seenNotice!==null&&newest&&newest.id!==seenNotice){const idx=r.items.findIndex(e=>e.id===seenNotice);const fresh=(idx>=0?r.items.slice(0,idx):r.items).filter(e=>!e.read);if(fresh.length)toast(fresh.length===1?tripRef(fresh[0])+' · '+fresh[0].message:fresh.length+' novas atualizações operacionais. Consulte as notificações.');}seenNotice=newest?.id||'';if(!show)return;const page=noticePage===0?r:await api('/notices?page='+noticePage);if(me?.id!==owner||view!=='notices')return;const noticeHtml=panel('Notificações','<div class="row">'+btn('Ativar notificações no dispositivo','pushOn')+btn('Desativar neste dispositivo','pushOff')+'</div><p id="pushDeviceStatus" class="push-device-status" role="status">'+esc(pushStatusText)+'</p><p>'+r.unread+' não lida(s) · Página '+(noticePage+1)+'</p>'+(page.items.length?page.items.map(e=>'<div class="trip"><div><strong>'+esc(e.kind)+(e.read?'':' · NOVA')+'</strong><p>'+esc(e.message)+'</p><small>Código da viagem: '+esc(tripRef(e))+' · '+date(e.at)+'</small></div><button data-event="'+esc(e.id)+'" data-target="'+esc(e.tripId)+'">Abrir viagem</button></div>').join(''):'<p>Sem notificações.</p>')+'<div class="row pager">'+btn('Página anterior','noticePrev')+btn('Próxima página','noticeNext')+'</div>');const current=$('#content');if(current.dataset.noticeHtml===noticeHtml&&current.querySelector('#noticePrev'))return;current.dataset.noticeHtml=noticeHtml;content(noticeHtml);on('pushOn',enablePush);on('pushOff',()=>disablePush(true));$('#noticePrev').disabled=noticePage===0;$('#noticeNext').disabled=(noticePage+1)*100>=page.total;on('noticePrev',async()=>{noticePage--;await notices(true)});on('noticeNext',async()=>{noticePage++;await notices(true)});document.querySelectorAll('[data-event]').forEach(b=>b.onclick=async()=>{try{await api('/notices/'+b.dataset.event+'/read',{});detailReturn='trips';selected=b.dataset.target;view='detail';await render();await notices(false)}catch(e){toast(e.message)}})}
async function report(){const r=await api('/reports');content(panel('Indicadores consolidados','<div class="grid">'+[['Viagens',r.total],['Programadas',r.scheduled],['Em operação',r.active],['Finalizadas',r.finalized],['Distância registrada',num(r.distanceKm)+' km'],['Em movimento',hours(r.movingHours)],['Parado',hours(r.idleHours)]].map(([k,v])=>'<div class="stat"><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>'+'<div class="grid"><label>Programadas a partir de<input id="reportFrom" type="date"></label><label>Programadas até<input id="reportTo" type="date"></label></div>'+btn('Exportar viagens CSV','csvReport')+btn('Imprimir relatório','printReport')));on('printReport',()=>window.print());on('csvReport',async()=>{try{const p=new URLSearchParams();const from=document.getElementById('reportFrom').value,to=document.getElementById('reportTo').value;if(from)p.set('from',new Date(from+'T00:00:00').toISOString());if(to){const end=new Date(to+'T00:00:00');end.setDate(end.getDate()+1);p.set('to',end.toISOString())}if(from&&to&&from>to)throw new Error('Período inválido.');const r=await fetch('/api/reports/trips.csv?'+p,{credentials:'same-origin',cache:'no-store',headers:{'X-MOZ-Request':'1'}});if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.error||'Não foi possível exportar.')}const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download='moz-viagens.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){alert(e.message)}})}
$('#logout').onclick=async()=>{try{closePushInvite();await disablePush(false).catch(()=>{});await api('/logout',{});if(live)await live.stop().catch(()=>{});stopGps(true);clearInterval(poll);login()}catch(e){toast(e.message)}};
$('#noticeBtn').onclick=async()=>{if(!me||me.role==='global')return;view='notices';noticePage=0;await render()};
window.addEventListener('online',()=>{syncTracking().catch(()=>{});flush().catch(()=>{});if(me&&!live)startLive().catch(()=>{})});window.addEventListener('offline',()=>{if(tracking)toast('Sem internet. A viagem ativada continua com armazenamento local.');});window.addEventListener('visibilitychange',()=>{if(document.hidden&&tracking&&!window.MozNative)toast('O GPS web pode ser interrompido em segundo plano.');if(!document.hidden){syncTracking().catch(()=>{});flush().catch(()=>{})}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('/service-worker.js?v=23',{updateViaCache:'none'}).catch(()=>{});
(async()=>{if(location.protocol!=='https:'){root.innerHTML='<div class="auth-shell"><section class="auth-visual"><div class="auth-mark">MOZ<span>.</span></div><p>Gestão logística</p></section><section class="auth-form"><div class="login"><h2>Conexão segura necessária</h2><p>Por segurança, o acesso às operações exige HTTPS. Não informe credenciais em conexão não criptografada.</p><a href="https://moz.runasp.net/">Acessar conexão segura</a></div></section></div>';return}try{me=await api('/me');await enter()}catch{login()}})();

function keyBytes(key){const s=key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=');return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
let pushStatusText='Notificações externas: verificando dispositivo…',pushBusy=false;
const pushSupported=()=>window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const pushPreference=()=> 'moz-push-opt:'+String(me?.id||'');
function pushPref(){try{return localStorage.getItem(pushPreference())||''}catch{return ''}}
function setPushPref(v){try{localStorage.setItem(pushPreference(),v)}catch{}}
function pushStatus(text){pushStatusText=text;const e=document.getElementById('pushDeviceStatus');if(e)e.textContent=text;}
function closePushInvite(){document.getElementById('mozPushInvite')?.remove()}
function showPushInvite(install=false){
 if(!me||me.role==='global'||document.getElementById('mozPushInvite'))return;
 const box=document.createElement('aside');box.id='mozPushInvite';box.className='push-invite';box.setAttribute('aria-label','Notificações do MOZ');
 box.innerHTML='<div class="push-invite-title"><strong>Receba notificações fora do MOZ</strong><button type="button" id="pushInviteLater" aria-label="Agora não">×</button></div><p>'+(install?'No iPhone, adicione o MOZ à Tela de Início pelo Safari, abra pelo ícone e ative as notificações.':'Receba atualizações das viagens mesmo com o portal fechado ou enquanto estiver em outro aplicativo.')+'</p>'+(install?'':'<button type="button" class="primary" id="pushInviteAccept">Ativar notificações</button>')+'<p id="pushInviteFeedback" role="status"></p>';
 document.body.append(box);box.querySelector('#pushInviteLater').onclick=()=>{setPushPref('later');closePushInvite()};
 const accept=box.querySelector('#pushInviteAccept');if(accept)accept.onclick=async()=>{accept.disabled=true;try{await enablePush()}catch(e){const feedback=box.querySelector('#pushInviteFeedback');if(feedback)feedback.textContent=e.message;accept.disabled=false}};
}
async function pushRegistration(){
 const registration=await navigator.serviceWorker.register('/service-worker.js?v=23',{scope:'/',updateViaCache:'none'});
 if(registration.active)return registration;
 let timer;try{return await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('O serviço de notificações ainda não está pronto. Tente novamente.')),15000)})])}finally{clearTimeout(timer)}
}
async function registerPush(owner){
 if(me?.id!==owner)throw new Error('Sessão alterada.');
 const r=await pushRegistration(),k=await api('/push/key'),old=await r.pushManager.getSubscription();
 let sub=old;if(!sub)sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(k.publicKey)});
 const d=sub.toJSON();try{if(me?.id!==owner)throw new Error('Sessão alterada.');await api('/push/subscribe',{endpoint:d.endpoint,p256dh:d.keys.p256dh,auth:d.keys.auth,kinds:null})}catch(e){if(!old)await sub.unsubscribe().catch(()=>{});throw e}
 return sub;
}
async function enablePush(){
 if(!me||me.role==='global')return;
 if(!pushSupported())throw new Error('Notificações externas indisponíveis neste navegador. No iPhone, instale o MOZ na Tela de Início.');
 if(pushBusy)return;pushBusy=true;const owner=me.id;
 try{
 if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')throw new Error('Permissão não concedida. Autorize nas configurações do dispositivo.');
 await registerPush(owner);if(me?.id!==owner)return;
 setPushPref('on');pushStatus('Notificações externas ativadas neste dispositivo.');closePushInvite();toast('Notificações ativadas neste dispositivo.');
 }finally{pushBusy=false}
}
async function initPush(){
 if(!me||me.role==='global'||pushBusy)return;const owner=me.id,pref=pushPref();
 if(!pushSupported()){pushStatus('Notificações externas indisponíveis neste navegador. No iPhone, instale o MOZ na Tela de Início.');if(/iPhone|iPad|iPod/i.test(navigator.userAgent)&&!navigator.standalone&&pref!=='later'&&pref!=='off')showPushInvite(true);return}
 if(Notification.permission==='denied'){pushStatus('Notificações bloqueadas nas configurações do navegador ou dispositivo.');return}
 if(pref==='off'){pushStatus('Notificações externas desativadas neste dispositivo.');return}
 if(Notification.permission==='granted'){
 try{const r=await pushRegistration(),old=await r.pushManager.getSubscription();if(me?.id!==owner)return;
 if(old){const x=await api('/push/status',{endpoint:old.endpoint});if(me?.id!==owner)return;if(x.registered){pushStatus(x.retrying?'Notificações ativadas; servidor tentando reenviar.':'Notificações externas ativadas neste dispositivo.');return}}
 await registerPush(owner);if(me?.id===owner){setPushPref('on');pushStatus('Notificações externas ativadas neste dispositivo.')}return
 }catch{if(me?.id!==owner)return;pushStatus('Não foi possível registrar o dispositivo automaticamente.');}
 }else pushStatus('Notificações externas ainda não autorizadas.');
 if(me?.id===owner&&pref!=='later')showPushInvite();
}
async function disablePush(show){
 if(!pushSupported())return;const r=await navigator.serviceWorker.getRegistration(),sub=await r?.pushManager.getSubscription();
 if(sub){let error=null;try{await api('/push/unsubscribe',{endpoint:sub.endpoint})}catch(e){error=e}await sub.unsubscribe();if(error&&show)throw error}
 if(show){setPushPref('off');closePushInvite();pushStatus('Notificações externas desativadas neste dispositivo.');toast('Notificações desativadas neste dispositivo.')}
}
async function openPushDestination(){
 if(!me||me.role==='global'||new URL(location.href).searchParams.get('notifications')!=='1')return;
 const url=new URL(location.href);url.searchParams.delete('notifications');history.replaceState(null,'',url.pathname+url.search+url.hash);view='notices';selected=null;noticePage=0;await render();
}
if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='MOZ_OPEN_NOTICES'&&me&&me.role!=='global'){view='notices';selected=null;noticePage=0;render().catch(()=>{})}});
