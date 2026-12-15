// AquaPro: app funcional en modo local y sincronizada con Supabase.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const money=(n,c='USD')=>new Intl.NumberFormat('es-VE',{style:'currency',currency:c==='VES'?'VES':'USD',maximumFractionDigits:2}).format(Number(n)||0);
const today=()=>new Date().toISOString().slice(0,10);
const uid=()=>Math.random().toString(36).slice(2,10);
const defaults={
 settings:{brand:'AquaPro',rate:40,defaultCurrency:'USD',tax:0},
 products:[
  {id:'p19',name:'Botellón 19 litros',type:'Agua',size:'19 L',price:2.5,cost:1,stock:120,min:20,unit:'unidad'},
  {id:'p11',name:'Botellón 11 litros',type:'Agua',size:'11 L',price:2,cost:.8,stock:85,min:15,unit:'unidad'},
  {id:'p5',name:'Botella 5 litros',type:'Agua',size:'5 L',price:1,cost:.4,stock:160,min:30,unit:'unidad'},
  {id:'cap',name:'Tapa',type:'Insumo',size:'—',price:.05,cost:.02,stock:500,min:100,unit:'unidad'},
  {id:'seal',name:'Sello de seguridad',type:'Insumo',size:'—',price:.03,cost:.01,stock:300,min:80,unit:'unidad'}
 ],
 customers:[{id:'c1',name:'Cliente mostrador',phone:'',address:'',balance:0}],
 sales:[], refills:[], movements:[], expenses:[], production:[], cash:{open:false,opening:0,balance:0,openedAt:null,history:[]}, users:[{id:'u1',name:'Administrador',role:'Administrador',active:true}]
};
let db=load(),page='dashboard',modalAction=null;
let aquaSupabase=null,aquaUser=null,aquaProfile=null,qrChannel=null,cloudChannel=null,qrOrders=[],qrFirstSnapshot=true,cloudApplying=false;
let currentBusiness=null,businesses=[],isSuperAdmin=false,staffList=[];
function dbKey(){return currentBusiness?'aquapro_db_'+currentBusiness.id:'aquapro_db'}
function load(){
 try{
  const saved=JSON.parse(localStorage.getItem(dbKey())||'{}')||{};
  const data={...structuredClone(defaults),...saved};
  data.settings={...defaults.settings,...(saved.settings&&typeof saved.settings==='object'?saved.settings:{})};
  data.cash={...structuredClone(defaults.cash),...(saved.cash&&typeof saved.cash==='object'?saved.cash:{}),history:Array.isArray(saved.cash?.history)?saved.cash.history:[]};
  for(const key of ['products','customers','sales','refills','movements','expenses','production','users']){
   if(!Array.isArray(data[key])) data[key]=structuredClone(defaults[key]||[]);
  }
  return data;
 }catch(error){
  console.warn('AquaPro: se utilizarán datos iniciales porque el almacenamiento local no pudo leerse.',error);
  return structuredClone(defaults);
 }
}
function save(){localStorage.setItem(dbKey(),JSON.stringify(db));if(aquaSupabase&&aquaUser&&currentBusiness&&!cloudApplying)aquaSupabase.from('app_data').upsert({business_id:currentBusiness.id,data:db,updated_at:new Date().toISOString(),updated_by:aquaUser.id}).then(({error})=>{if(error){console.error('AquaPro cloud sync:',error);toast('Guardado localmente; falló la sincronización en nube')}})}
function toast(t){let e=$('#toast');e.textContent=t;e.classList.add('show');setTimeout(()=>e.classList.remove('show'),2400)}
function fmtDate(d){return new Date(d+'T12:00:00').toLocaleDateString('es-VE')}
function sum(a,k){return a.reduce((s,x)=>s+(Number(x[k])||0),0)}
function pageTitle(p){return ({dashboard:'Resumen general',sales:'Punto de venta',refills:'Control de recargas',customers:'Gestión de clientes',products:'Productos y servicios',inventory:'Control de inventario',production:'Producción y embotellado',cash:'Control de caja',expenses:'Gastos y egresos',reports:'Reportes y estadísticas',qr:'Autoservicio QR',users:'Usuarios y permisos',businesses:'Negocios y locales',settings:'Configuración'})[p]}
$('#today').textContent=new Date().toLocaleDateString('es-VE',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
function updateClock(){let e=$('#clock');if(e)e.textContent=new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'});}
updateClock();setInterval(updateClock,1000);
$('#year').textContent=new Date().getFullYear();
$('#nav').addEventListener('click',e=>{let b=e.target.closest('[data-page]');if(b)go(b.dataset.page)});
function go(p){page=p;$$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===p));const title=$('#pageTitle');if(title)title.textContent=pageTitle(p);window.scrollTo(0,0);render()}
function render(){
 const target=$('#page');
 if(!target)return;
 const pages={dashboard:dashboard,sales:salesPage,refills:refillsPage,customers:customersPage,products:productsPage,inventory:inventoryPage,production:productionPage,cash:cashPage,expenses:expensesPage,reports:reportsPage,qr:qrPage,users:usersPage,businesses:businessesPage,settings:settingsPage};
 const view=pages[page]||dashboard;
 try{
  target.innerHTML=view();
  if(page==='qr'){drawQRCodes();if(initAquaSupabase()&&aquaUser){const box=$('#qrAuthBox');if(box)box.innerHTML='<span class="pill good">Sesión de personal activa</span> <button class="btn ghost" id="qrLogout">Cerrar sesión</button>';listenQROrders()}}
 }catch(error){
  console.error('AquaPro no pudo dibujar el módulo:',page,error);
  target.innerHTML=`<section class="panel render-error"><h2>No se pudo cargar este módulo</h2><p>El sistema protegió la pantalla para evitar que quede vacía.</p><p class="render-error-detail">${String(error?.message||error)}</p><button class="btn primary" data-go="dashboard">Volver al inicio</button></section>`;
 }
}
function panel(title,body,extra=''){return `<section class="panel"><div class="panel-head"><h2>${title}</h2>${extra}</div>${body}</section>`}
function stats(items){return `<div class="stats">${items.map(x=>`<div class="stat"><span class="symbol">${x[3]}</span><div class="label">${x[0]}</div><div class="value">${x[1]}</div><div class="hint">${x[2]||''}</div></div>`).join('')}</div>`}
function dashboard(){
 let d=today(),s=db.sales.filter(x=>x.date===d),r=db.refills.filter(x=>x.date===d);
 let total=sum(s,'total')+sum(r,'total');
 let low=db.products.filter(p=>p.stock<=p.min);
 let waterProducts=db.products.filter(p=>p.type!=='Insumo').slice(0,4);
 let customers=db.customers.filter(c=>c.name!=='Cliente mostrador').slice(-3).reverse();
 let week=Array.from({length:7},(_,i)=>{let dt=new Date();dt.setDate(dt.getDate()-6+i);let key=dt.toISOString().slice(0,10);let v=[...db.sales,...db.refills].filter(x=>x.date===key).reduce((a,x)=>a+(x.currency==='VES'?x.total/Math.max(1,db.settings.rate):x.total),0);return {label:['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][dt.getDay()],value:v}});
 let max=Math.max(1,...week.map(x=>x.value));
 const customerRows=customers.length?customers.map((c,i)=>`<div class="aquapro-customer"><span class="aquapro-customer-avatar">${(c.name||'C').split(' ').map(v=>v[0]).slice(0,2).join('')}</span><div class="aquapro-customer-name"><b>${c.name}</b><small>${c.phone||'Sin teléfono'}</small></div><strong>Compras: ${db.sales.filter(s=>s.customer===c.id).length}</strong><span class="aquapro-vip">VIP</span></div>`).join(''):`<div class="empty">Tus clientes frecuentes aparecerán aquí.</div>`;
 const inventoryRows=waterProducts.slice(0,4).map(p=>`<div class="aquapro-inventory-row"><img src="assets/water-jug-3d.svg" alt=""><b>${p.name}</b><strong>${p.stock}</strong></div>`).join('');
 const productRows=db.products.filter(p=>p.type!=='Insumo').slice(0,3).map((p,i)=>`<div class="aquapro-product-row"><img src="assets/water-jug-3d.svg" alt=""><b>${p.name}</b><strong>${money(p.price)}</strong><span class="aquapro-qty">−　1　+</span></div>`).join('');
 const dayLabels=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
 return `<div class="aquapro-dashboard">
  <section class="aquapro-kpis">
   <article class="aquapro-kpi kpi-blue"><div class="kpi-icon">🛒</div><label>Ventas del Día</label><b>${money(total)}</b><small>↗ ${s.length+r.length?'+12.5%':'0%'} <span>${s.length+r.length} operaciones</span></small><i class="kpi-spark">⌁⌁⌁⌁⌁</i></article>
   <article class="aquapro-kpi kpi-cyan"><div class="kpi-icon">🚰</div><label>Recargas del Día</label><b>${r.reduce((a,x)=>a+x.qty,0)}</b><small>↗ +8.0% <span>Servicios atendidos</span></small><i class="kpi-spark">⌁⌁⌁⌁⌁</i></article>
   <article class="aquapro-kpi kpi-gold"><div class="kpi-icon">👥</div><label>Clientes Atendidos</label><b>${new Set([...s,...r].map(x=>x.customer).filter(Boolean)).size||customers.length}</b><small>↗ +9.1% <span>Clientes registrados</span></small><i class="kpi-spark">⌁⌁⌁⌁⌁</i></article>
   <article class="aquapro-kpi kpi-purple"><div class="kpi-icon">⬡</div><label>Stock en Inventario</label><b>${db.products.filter(p=>p.type!=='Insumo').reduce((a,p)=>a+p.stock,0)}</b><small>↗ +5.2% <span>Unidades disponibles</span></small><i class="kpi-spark">⌁⌁⌁⌁⌁</i></article>
  </section>
  <div class="aquapro-workspace">
   <section class="aquapro-pos">
    <header class="aquapro-section-title"><span>🛒</span><h2>Nueva Venta</h2><button class="aquapro-link" data-go="sales">Abrir punto de venta →</button></header>
    <div class="aquapro-pos-body">
     <div class="aquapro-pos-products">
      <div class="aquapro-tabs"><button class="selected">♟ Venta</button><button data-go="refills">💧 Recarga</button><button data-go="sales">♟ Mixto</button></div>
      <div class="aquapro-product-heading">Producto / Servicio <span>⌄</span></div>
      <div class="aquapro-product-list">${productRows||'<div class="empty">Agrega productos para comenzar.</div>'}</div>
      <div class="aquapro-pos-actions"><button class="red-action" data-go="sales">▤ Limpiar</button><button class="blue-action" data-go="sales">Ⅱ Pausar</button><button class="green-action" data-go="sales">% Descuento</button></div>
     </div>
     <div class="aquapro-jug-hero"><img src="assets/water-jug-splash.png" alt="Botellón AquaPro con salpicadura de agua"><span>AGUA PURIFICADA · AQUAPRO</span></div>
     <div class="aquapro-checkout">
      <div class="checkout-line"><span>Subtotal:</span><b>${money(total)}</b></div>
      <div class="checkout-line"><span>Descuento:</span><b>${money(0)}</b></div>
      <div class="checkout-line"><span>IVA (${db.settings.tax||0}%):</span><b>${money(total*(db.settings.tax||0)/100)}</b></div>
      <div class="checkout-total"><span>Total:</span><b>${money(total*(1+(db.settings.tax||0)/100))}</b></div>
      <button class="checkout-pay" data-go="sales">▣　Cobrar　❯</button>
     </div>
    </div>
   </section>
   <aside class="aquapro-quick">
    <header class="aquapro-section-title"><span class="gold-icon">⚡</span><h2>Acciones Rápidas</h2></header>
    <div class="aquapro-quick-grid">
     <button class="quick-blue" data-go="refills"><span>🚰</span><b>Registrar<br>Recarga</b></button>
     <button class="quick-gold" data-go="customers"><span>👥</span><b>Nuevo<br>Cliente</b></button>
     <button class="quick-green" data-go="products"><span>⬡</span><b>Agregar<br>Producto</b></button>
     <button class="quick-purple" data-go="reports"><span>▥</span><b>Ver<br>Reportes</b></button>
    </div>
   </aside>
  </div>
  <div class="aquapro-bottom">
   <section class="aquapro-lower-panel">
    <header class="aquapro-section-title"><span class="gold-icon">👥</span><h2>Clientes Frecuentes</h2><button class="aquapro-link" data-go="customers">Ver Todos →</button></header>
    <div class="aquapro-customer-list">${customerRows}</div>
   </section>
   <section class="aquapro-lower-panel">
    <header class="aquapro-section-title"><span class="gold-icon">⬡</span><h2>Inventario</h2><button class="aquapro-link" data-go="inventory">Ver Inventario →</button></header>
    <div class="aquapro-inventory-list">${inventoryRows||'<div class="empty">Sin productos registrados.</div>'}</div>
    <div class="aquapro-stock-note">${low.length?`⚠ ${low.length} productos con stock bajo`:'Existencias disponibles'}</div>
   </section>
   <section class="aquapro-lower-panel aquapro-sales-chart">
    <header class="aquapro-section-title"><span class="gold-icon">▥</span><h2>Resumen de Ventas</h2><span class="aquapro-period">7 Días　⌄</span></header>
    <div class="aquapro-chart-bars">${week.map(x=>`<div class="aquapro-chart-col"><b>${x.value?money(x.value):'—'}</b><div class="aquapro-chart-track"><i style="height:${Math.max(4,x.value/max*100)}%"></i></div><small>${x.label}</small></div>`).join('')}</div>
   </section>
  </div>
  ${low.length?`<div class="notice">⚠️ Atención: ${low.length} producto(s) alcanzaron su nivel mínimo de inventario. <button class="text-link" data-go="inventory">Revisar inventario →</button></div>`:''}
 </div>`;
}

function qrEscape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function supabaseConfigured(){return !!(window.AQUAPRO_SUPABASE_CONFIG?.url&&window.AQUAPRO_SUPABASE_CONFIG?.anonKey&&!String(window.AQUAPRO_SUPABASE_CONFIG.url).includes('TU-PROYECTO'))}
function initAquaSupabase(){if(!supabaseConfigured()||!window.supabase)return false;try{if(!aquaSupabase)aquaSupabase=window.supabase.createClient(window.AQUAPRO_SUPABASE_CONFIG.url,window.AQUAPRO_SUPABASE_CONFIG.anonKey,{auth:{persistSession:true,autoRefreshToken:true}});return true}catch(e){console.error(e);return false}}
function showAuthState(user){const open=$('#authOpen'),logout=$('#authLogout'),name=$('#userDisplay'),role=$('#userRole'),avatar=$('#userAvatar');if(open)open.hidden=!!user;if(logout)logout.hidden=!user;if(name)name.textContent=user?(user.email||'Personal AquaPro'):'Sin sesión';if(role)role.textContent=user?(isSuperAdmin?'Super administrador':(aquaProfile?.role||'Personal autorizado')):'Acceso local';if(avatar)avatar.textContent=user?(user.email||'AP').slice(0,2).toUpperCase():'AP'}
function updateBusinessUI(){const sel=$('#businessSelect');if(sel){sel.hidden=!(isSuperAdmin&&businesses.length>1);sel.innerHTML=businesses.map(b=>`<option value="${b.id}" ${currentBusiness?.id===b.id?'selected':''}>${b.name}</option>`).join('')}const navBtn=$('#navBusinesses');if(navBtn)navBtn.hidden=!isSuperAdmin;const label=$('#connectionLabel');if(label)label.textContent=aquaUser?('Supabase · '+(currentBusiness?.name||'sin local')):'Modo local'}
async function loadCloudData(){if(!aquaSupabase||!aquaUser)return;const {data:staff,error:staffError}=await aquaSupabase.from('staff').select('*').eq('id',aquaUser.id).maybeSingle();if(staffError||!staff||staff.active!==true){toast('Cuenta sin autorización. Solicita al administrador que registre tu usuario.');await aquaSupabase.auth.signOut();return}aquaProfile=staff;isSuperAdmin=!!staff.is_super_admin;const {data:list}=await aquaSupabase.from('businesses').select('*').order('name');businesses=list||[];if(isSuperAdmin){const saved=localStorage.getItem('aquapro_business');currentBusiness=businesses.find(b=>b.id===saved)||businesses[0]||null}else{currentBusiness=businesses.find(b=>b.id===staff.business_id)||null}showAuthState(aquaUser);updateBusinessUI();if(!currentBusiness){toast('Tu usuario no tiene un local asignado.');return}await loadBusinessCloudData()}
async function loadBusinessCloudData(){if(!aquaSupabase||!aquaUser||!currentBusiness)return;db=load();const {data:row,error:loadError}=await aquaSupabase.from('app_data').select('data').eq('business_id',currentBusiness.id).maybeSingle();if(loadError){console.error('AquaPro cloud load:',loadError);toast('No se pudo cargar Supabase: '+loadError.message);return}if(row?.data){applyCloudData(row.data);toast('Datos cargados desde Supabase')}else{const {error:initError}=await aquaSupabase.from('app_data').upsert({business_id:currentBusiness.id,data:db,updated_at:new Date().toISOString(),updated_by:aquaUser.id});if(initError){toast('No se pudo publicar la base inicial: '+initError.message);return}toast('Base inicial publicada en Supabase')}if(cloudChannel)aquaSupabase.removeChannel(cloudChannel);cloudChannel=aquaSupabase.channel('aquapro-app-data-'+currentBusiness.id).on('postgres_changes',{event:'*',schema:'public',table:'app_data',filter:'business_id=eq.'+currentBusiness.id},payload=>{const payloadData=payload.new?.data;if(payloadData){cloudApplying=true;applyCloudData(payloadData);cloudApplying=false}}).subscribe()}
async function switchBusiness(id){const next=businesses.find(b=>b.id===id);if(!next||next.id===currentBusiness?.id)return;currentBusiness=next;localStorage.setItem('aquapro_business',id);if(cloudChannel&&aquaSupabase){aquaSupabase.removeChannel(cloudChannel);cloudChannel=null}if(qrChannel&&aquaSupabase){aquaSupabase.removeChannel(qrChannel);qrChannel=null}qrOrders=[];updateBusinessUI();await loadBusinessCloudData();go('dashboard')}
async function refreshBusinesses(){if(!aquaSupabase||!aquaUser)return;const {data,error}=await aquaSupabase.from('businesses').select('*').order('name');if(error)return toast('No se pudieron cargar los locales: '+error.message);businesses=data||[];updateBusinessUI();if(page==='businesses')render()}
function applyCloudData(payload){const cloud=payload||{};db={...structuredClone(defaults),...cloud,settings:{...defaults.settings,...cloud.settings},cash:{...structuredClone(defaults.cash),...cloud.cash,history:Array.isArray(cloud.cash?.history)?cloud.cash.history:[]}};for(const k of ['products','customers','sales','refills','movements','expenses','production','users'])if(!Array.isArray(db[k]))db[k]=structuredClone(defaults[k]);localStorage.setItem(dbKey(),JSON.stringify(db));render()}
function startAuth(){
 if(!initAquaSupabase()){showAuthState(null);return}
 // La sesión se conserva solo si el usuario marcó "Recordarme".
 if(localStorage.getItem('aquapro_remember')!=='1')aquaSupabase.auth.signOut();
 const online=$('#loginOnline');if(online){const ok=supabaseConfigured();online.innerHTML='<i></i>'+(ok?'Sistema en línea':'Modo local');online.classList.toggle('offline',!ok)}
 aquaSupabase.auth.onAuthStateChange((_event,session)=>{
  aquaUser=session?.user||null;
  showAuthState(aquaUser);
  setTimeout(async()=>{
   if(aquaUser){await loadCloudData();if(aquaUser&&page==='qr')listenQROrders()}
   else{
    aquaProfile=null;currentBusiness=null;businesses=[];isSuperAdmin=false;updateBusinessUI();
    if(cloudChannel&&aquaSupabase){aquaSupabase.removeChannel(cloudChannel);cloudChannel=null}
    if(qrChannel&&aquaSupabase){aquaSupabase.removeChannel(qrChannel);qrChannel=null}
    qrOrders=[];
    if(page==='qr')render();
    const dialog=$('#authDialog');if(dialog&&!dialog.open)dialog.showModal();
   }
  },0);
 });
 aquaSupabase.auth.getSession();
}
async function signInMain(){if(!initAquaSupabase())return;const email=$('#authEmail').value.trim(),password=$('#authPassword').value,msg=$('#authMessage'),btn=$('#authSubmit');if(!email||!password){msg.textContent='Escribe correo y contraseña.';return}btn.disabled=true;msg.textContent='Validando credenciales…';try{localStorage.setItem('aquapro_remember',$('#authRemember')?.checked?'1':'0');const {error}=await aquaSupabase.auth.signInWithPassword({email,password});if(error)throw error;$('#authDialog').close();$('#authPassword').value='';msg.textContent='';}catch(e){msg.textContent='No se pudo iniciar sesión: '+(String(e.message||'').toLowerCase().includes('invalid login')?'correo o contraseña incorrectos':e.message)}finally{btn.disabled=false}}
function qrPage(){
 const baseUrl=location.href.split('#')[0].replace(/index\.html(?:\?.*)?$/,'').replace(/\?.*$/,'');
 return `<div class="qr-module"><section class="qr-hero"><div><span class="eyebrow">AQUAPRO · AUTOSERVICIO</span><h2>Dos códigos. Menos esperas. Más atención.</h2><p>Los clientes registran su compra o recarga desde su teléfono mientras el equipo continúa llenando botellones. Las solicitudes llegan a esta bandeja para validarlas y registrarlas.</p></div><div class="qr-hero-drop">💧</div></section>
 <div class="qr-card-grid"><section class="panel qr-code-card"><div class="qr-card-title"><span>🛒</span><div><h3>QR · Compras y ventas</h3><small>Para pedidos de botellones y productos</small></div></div><div class="qr-code" id="qrSaleCode"><span>Generando QR…</span></div><code id="qrSaleUrl"></code><button class="btn primary" data-qr-print="sale">Imprimir QR de ventas</button></section>
 <section class="panel qr-code-card"><div class="qr-card-title"><span>💧</span><div><h3>QR · Recargas</h3><small>Para solicitar recarga de botellones</small></div></div><div class="qr-code" id="qrRefillCode"><span>Generando QR…</span></div><code id="qrRefillUrl"></code><button class="btn primary" data-qr-print="refill">Imprimir QR de recargas</button></section></div>
 <section class="panel"><div class="panel-head"><div><h2>Solicitudes recibidas por QR</h2><span class="sub">Valida los datos y registra la operación para actualizar tus módulos.</span></div><div class="qr-tools"><button class="btn ghost" id="qrRefresh">Actualizar</button><button class="btn ghost" id="qrAlerts">Activar alertas</button></div></div>
 <div id="qrAuthBox" class="qr-auth"><h3>Acceso del personal</h3><p class="sub">Inicia sesión desde el botón de acceso de la barra superior. Solo el personal registrado y activo puede consultar las solicitudes.</p><p class="sub" id="qrAuthStatus">Las solicitudes se consultan de forma privada.</p></div>
 <div id="qrOrdersArea"><div class="empty">Conecta Supabase e inicia sesión para ver solicitudes de clientes.</div></div></section></div>`
}
function drawQRCodes(){const root=location.href.split('#')[0].replace(/index\.html(?:\?.*)?$/,'').replace(/\?.*$/,'');const slug=encodeURIComponent(currentBusiness?.slug||'aquapro');const sale=root+'pedido.html?tipo=venta&negocio='+slug,refill=root+'pedido.html?tipo=recarga&negocio='+slug;[['qrSaleCode','qrSaleUrl',sale],['qrRefillCode','qrRefillUrl',refill]].forEach(([id,urlId,url])=>{const box=document.getElementById(id),link=document.getElementById(urlId);if(!box||!link)return;box.innerHTML='';link.textContent=url;if(window.QRCode)new QRCode(box,{text:url,width:190,height:190,colorDark:'#061a32',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.H});else box.innerHTML='<span class="sub">No se cargó la librería QR. Revisa la conexión.</span>'})}
function listenQROrders(){if(!initAquaSupabase()||!aquaUser||!currentBusiness)return;if(qrChannel)aquaSupabase.removeChannel(qrChannel);qrFirstSnapshot=true;fetchQROrders();qrChannel=aquaSupabase.channel('aquapro-qr-orders-'+currentBusiness.id).on('postgres_changes',{event:'*',schema:'public',table:'qr_orders',filter:'business_id=eq.'+currentBusiness.id},()=>fetchQROrders()).subscribe()}
async function fetchQROrders(){if(!aquaSupabase||!aquaUser||!currentBusiness)return;const {data,error}=await aquaSupabase.from('qr_orders').select('*').eq('business_id',currentBusiness.id).order('created_at',{ascending:false}).limit(100);if(error){const area=$('#qrOrdersArea');if(area)area.innerHTML=`<div class="notice">No se pudieron consultar las solicitudes: ${qrEscape(error.message)}</div>`;return}const next=data||[];if(!qrFirstSnapshot){const known=new Set(qrOrders.map(x=>x.id));next.filter(x=>!known.has(x.id)&&x.status==='pending').forEach(x=>{toast('Nueva solicitud QR: '+(x.customer?.name||'Cliente'));if('Notification'in window&&Notification.permission==='granted')new Notification('Nueva solicitud AquaPro',{body:`${x.customer?.name||'Cliente'} · ${x.type==='refill'?'Recarga':'Venta'}`})})}qrFirstSnapshot=false;qrOrders=next;renderQROrders()}
function renderQROrders(){
 const area=$('#qrOrdersArea');if(!area)return;const pending=qrOrders.filter(x=>x.status==='pending');
 let html='<div class="qr-counts"><span>Pendientes <b>'+pending.length+'</b></span><span>Procesadas <b>'+(qrOrders.length-pending.length)+'</b></span></div>';
 if(!qrOrders.length){area.innerHTML=html+'<div class="empty">Todavía no hay solicitudes QR.</div>';return}
 html+='<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Cliente</th><th>Teléfono</th><th>Detalle</th><th>Entrega</th><th>Pago</th><th>Estado / acción</th></tr></thead><tbody>';
 for(const o of qrOrders){const date=o.created_at?new Date(o.created_at).toLocaleString('es-VE'):'Reciente';const items=(o.items||[]).map(i=>qrEscape(i.qty)+' × '+qrEscape(i.size)+' L').join('<br>');html+='<tr><td>'+date+'</td><td><span class="pill">'+(o.type==='refill'?'Recarga':'Venta')+'</span></td><td><b>'+qrEscape(o.customer?.name)+'</b><small class="qr-sub">'+qrEscape(o.customer?.email||'')+'</small></td><td>'+qrEscape(o.customer?.phone)+'</td><td>'+items+(o.notes?'<small class="qr-sub">'+qrEscape(o.notes)+'</small>':'')+'</td><td>'+(o.delivery==='delivery'?'Domicilio':'Retiro')+(o.customer?.address?'<small class="qr-sub">'+qrEscape(o.customer.address)+'</small>':'')+'</td><td>'+qrEscape(o.payment_method)+' · '+qrEscape(o.currency)+'</td><td>'+(o.status==='pending'?'<button class="btn primary" data-qr-process="'+o.id+'">Registrar</button>':'<span class="pill good">Procesada</span>')+'</td></tr>'}
 area.innerHTML=html+'</tbody></table></div>';
}
function processQROrder(id){
 const o=qrOrders.find(x=>x.id===id);if(!o)return;
 const existing=db.customers.find(c=>c.phone&&c.phone===o.customer?.phone),customerId=existing?.id||'C-'+uid(),customerNameValue=o.customer?.name||'Cliente QR';
 const itemFields=(o.items||[]).map((it,i)=>{const defaultPrice=o.type==='refill'?1.5:(db.products.find(p=>p.type!=='Insumo'&&String(p.size).includes(String(it.size)))?.price||0);return '<div class="form-grid"><div class="form-field"><label>'+qrEscape(it.qty)+' × '+qrEscape(it.size)+' L · Precio unitario USD</label><input class="field" name="price_'+i+'" type="number" min="0" step="0.01" value="'+defaultPrice+'" required></div><div class="form-field"><label>Cantidad</label><input class="field" value="'+(Number(it.qty)||1)+'" disabled></div></div>'}).join('');
 const fields='<div class="notice">Confirma precio y forma de pago antes de registrar. Esta acción actualiza los datos locales de AquaPro.</div><div class="form-field"><label>Cliente</label><input class="field" value="'+qrEscape(customerNameValue)+' · '+qrEscape(o.customer?.phone)+'" disabled></div><div class="form-grid"><div class="form-field"><label>Moneda</label><select name="currency"><option '+(o.currency==='USD'?'selected':'')+'>USD</option><option '+(o.currency==='VES'?'selected':'')+'>VES</option></select></div><div class="form-field"><label>Método de pago</label><select name="method">'+['Efectivo','Transferencia','Pago móvil','Tarjeta','Crédito'].map(x=>'<option '+(x===o.payment_method?'selected':'')+'>'+x+'</option>').join('')+'</select></div></div>'+itemFields;
 openModal('Confirmar solicitud QR',fields,async v=>{
  if((o.items||[]).some(i=>String(i.size).startsWith('Otra:'))){toast('La presentación personalizada requiere registro manual.');return}
  if(!existing)db.customers.push({id:customerId,name:customerNameValue,phone:o.customer?.phone||'',address:o.customer?.address||'',email:o.customer?.email||'',document:o.customer?.document||'',balance:0});
  const customer=existing?.id||customerId;let total=0;
  for(let i=0;i<(o.items||[]).length;i++){
   const it=o.items[i],qty=Number(it.qty)||1,price=Number(v['price_'+i]);if(!Number.isFinite(price)||price<0){toast('Precio inválido');return}const amount=price*qty*(v.currency==='VES'?db.settings.rate:1);total+=amount;
   if(o.type==='refill')db.refills.push({id:'R-'+Date.now().toString().slice(-6)+'-'+i,date:today(),customer,size:String(it.size),qty,price,total:amount,currency:v.currency,method:v.method,container:o.container||'Envase propio',source:'QR'});
   else {const product=db.products.find(p=>p.type!=='Insumo'&&String(p.size).includes(String(it.size)));if(!product){toast('No se encontró el producto '+it.size+' L; revisa el catálogo.');return}if(product.stock<qty){toast('Stock insuficiente para '+product.name);return}product.stock-=qty;db.sales.push({id:'V-'+Date.now().toString().slice(-6)+'-'+i,date:today(),customer,product:product.id,qty,total:amount,currency:v.currency,method:v.method,source:'QR'});db.movements.push({date:today(),product:product.id,kind:'Salida por venta QR',qty,note:'Solicitud QR'});}
  }
  if(v.method==='Crédito'){const c=db.customers.find(x=>x.id===customer);if(c)c.balance+=(v.currency==='VES'?total*db.settings.rate:total)}else if(db.cash.open&&v.currency==='USD')db.cash.balance+=total;
  save();try{const {error:updateError}=await aquaSupabase.from('qr_orders').update({status:'registered',registered_at:new Date().toISOString(),registered_by:aquaUser.id,registered_total:total,registered_currency:v.currency}).eq('id',id);if(updateError)throw updateError}catch(e){console.error(e);toast('Operación local guardada, pero no se pudo marcar la solicitud en Supabase. Revisa conexión.');return}
  toast('Solicitud QR registrada correctamente');render();
 });
}

function table(head,rows){if(!rows.length)return '<div class="empty">Todavía no hay registros.</div>';return `<div class="table-wrap"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v??''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
function customerName(id){return db.customers.find(c=>c.id===id)?.name||'Cliente mostrador'}
function toolbar(search,button,label){return `<div class="toolbar"><input class="field" id="search" placeholder="${search}"><button class="btn primary" id="add">${button||'+ Nuevo'}</button></div>`}
function customersPage(){return toolbar('Buscar cliente por nombre o teléfono','+ Nuevo cliente')+panel('Directorio de clientes',`<div id="tableArea">${customerTable()}</div>`)}
function customerTable(q=''){let a=db.customers.filter(c=>(c.name+c.phone).toLowerCase().includes(q.toLowerCase()));return table(['Cliente','Teléfono','Dirección','Saldo pendiente','Acción'],a.map(c=>[c.name,c.phone||'—',c.address||'—',money(c.balance),`<button class="btn ghost" data-edit-customer="${c.id}">Editar</button>`]))}
function productsPage(){return toolbar('Buscar producto o presentación','+ Agregar producto')+panel('Catálogo de productos y servicios',`<div id="tableArea">${productTable()}</div>`)}
function productTable(q=''){let a=db.products.filter(p=>(p.name+p.size+p.type).toLowerCase().includes(q.toLowerCase()));return table(['Producto','Tipo','Tamaño','Precio USD','Existencia','Mínimo','Acción'],a.map(p=>[p.name,p.type,p.size,money(p.price),p.stock,p.min,`<button class="btn ghost" data-edit-product="${p.id}">Editar</button>`]))}
function inventoryPage(){return panel('Movimientos de inventario',`<div class="toolbar"><button class="btn primary" id="movement">Registrar entrada / salida</button></div>${table(['Fecha','Producto','Movimiento','Cantidad','Detalle'],db.movements.slice().reverse().map(m=>[fmtDate(m.date),db.products.find(p=>p.id===m.product)?.name||'—',m.kind,m.qty,m.note||'—']))}`)+panel('Existencias actuales',productTable())}
function salesPage(){return `<div class="grid2"><div>${panel('Registrar venta',`<div class="form-field"><label>Cliente</label><select id="saleCustomer">${customerOptions()}</select></div><div class="form-grid"><div class="form-field"><label>Producto</label><select id="saleProduct">${productOptions()}</select></div><div class="form-field"><label>Cantidad</label><input class="field" id="saleQty" type="number" min="1" value="1"></div><div class="form-field"><label>Moneda</label><select id="saleCurrency"><option>USD</option><option>VES</option></select></div><div class="form-field"><label>Método de pago</label><select id="saleMethod"><option>Efectivo</option><option>Transferencia</option><option>Pago móvil</option><option>Tarjeta</option><option>Crédito</option></select></div></div><div class="metric-line"><span>Precio unitario</span><b id="saleUnit">$0.00</b></div><div class="metric-line"><span>Total</span><b id="saleTotal">$0.00</b></div><button class="btn primary" id="saveSale">Registrar venta</button>`)}
 </div><div>${panel('Resumen de ventas',`<div class="metric-line"><span>Operaciones registradas</span><b>${db.sales.length}</b></div><div class="metric-line"><span>Ventas acumuladas USD</span><b>${money(db.sales.filter(s=>s.currency==='USD').reduce((a,s)=>a+s.total,0))}</b></div><div class="metric-line"><span>Ventas acumuladas VES</span><b>${money(db.sales.filter(s=>s.currency==='VES').reduce((a,s)=>a+s.total,0),'VES')}</b></div><div class="notice">Las ventas descuentan automáticamente las unidades del inventario.</div>`)}</div></div>${panel('Historial de ventas',table(['Fecha','N°','Cliente','Total','Moneda','Pago'],db.sales.slice().reverse().map(s=>[fmtDate(s.date),s.id,customerName(s.customer),s.total.toFixed(2),s.currency,s.method])))}`}
function refillsPage(){return `<div class="grid2"><div>${panel('Registrar recarga de agua',`<div class="form-field"><label>Cliente</label><select id="refCustomer">${customerOptions()}</select></div><div class="form-grid"><div class="form-field"><label>Presentación / servicio</label><select id="refSize"><option value="19">Recarga botellón 19 L</option><option value="20">Recarga botellón 20 L</option><option value="11">Recarga botellón 11 L</option><option value="other">Otra presentación</option></select></div><div class="form-field"><label>Precio USD</label><input class="field" id="refPrice" type="number" step=".01" value="1.5"></div><div class="form-field"><label>Cantidad</label><input class="field" id="refQty" type="number" min="1" value="1"></div><div class="form-field"><label>Moneda</label><select id="refCurrency"><option>USD</option><option>VES</option></select></div><div class="form-field"><label>Método de pago</label><select id="refMethod"><option>Efectivo</option><option>Transferencia</option><option>Pago móvil</option><option>Tarjeta</option><option>Crédito</option></select></div><div class="form-field"><label>Envase del cliente</label><select id="refContainer"><option>Envase propio</option><option>Envase de la empresa</option><option>Envase nuevo</option></select></div></div><button class="btn primary" id="saveRefill">Registrar recarga</button>`)}
 </div><div>${panel('Resumen de recargas',`<div class="metric-line"><span>Total de recargas</span><b>${db.refills.length}</b></div><div class="metric-line"><span>Ingresos USD</span><b>${money(db.refills.filter(x=>x.currency==='USD').reduce((a,x)=>a+x.total,0))}</b></div><div class="notice">Cada recarga queda asociada al cliente y registra el tipo de envase utilizado.</div>`)}</div></div>${panel('Historial de recargas',table(['Fecha','Cliente','Presentación','Cantidad','Total','Moneda','Envase'],db.refills.slice().reverse().map(r=>[fmtDate(r.date),customerName(r.customer),r.size+' L',r.qty,r.total.toFixed(2),r.currency,r.container])))}`}
function customerOptions(){return db.customers.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}
function productOptions(){return db.products.filter(p=>p.type!=='Insumo').map(p=>`<option value="${p.id}">${p.name} — ${money(p.price)}</option>`).join('')}
function cashPage(){return panel('Caja del día',`${db.cash.open?`<div class="notice">Caja abierta desde ${db.cash.openedAt}. Saldo inicial: ${money(db.cash.opening)}</div><div class="metric-line"><span>Saldo inicial</span><b>${money(db.cash.opening)}</b></div><div class="metric-line"><span>Saldo actual calculado</span><b>${money(db.cash.balance)}</b></div><button class="btn gold" id="closeCash">Cerrar caja y generar arqueo</button>`:`<div class="form-field"><label>Monto inicial (USD)</label><input id="opening" class="field" type="number" min="0" step=".01" value="0"></div><button class="btn primary" id="openCash">Abrir caja</button>`}`)+panel('Historial de cierres',table(['Fecha','Apertura','Cierre','Diferencia'],db.cash.history.map(h=>[fmtDate(h.date),money(h.opening),money(h.closing),money(h.closing-h.expected)])))}
function expensesPage(){return toolbar('Buscar gasto o concepto','+ Registrar gasto')+panel('Registro de gastos',table(['Fecha','Concepto','Categoría','Monto','Moneda','Método'],db.expenses.slice().reverse().map(e=>[fmtDate(e.date),e.note,e.category,e.amount.toFixed(2),e.currency,e.method])))}
function productionPage(){return `<div class="grid2"><div>${panel('Registrar producción',`<div class="form-field"><label>Producto terminado</label><select id="prodProduct">${productOptions()}</select></div><div class="form-grid"><div class="form-field"><label>Unidades producidas</label><input id="prodQty" class="field" type="number" min="1" value="10"></div><div class="form-field"><label>Lote</label><input id="prodLot" class="field" placeholder="Ej. LOTE-001"></div></div><button class="btn primary" id="saveProduction">Registrar producción</button><p class="sub">La producción suma unidades al inventario del producto seleccionado.</p>`)}</div><div>${panel('Producción acumulada',`<div class="value">${sum(db.production,'qty')} unidades</div><span class="sub">Unidades registradas en producción</span>`)}</div></div>${panel('Historial de producción',table(['Fecha','Producto','Cantidad','Lote'],db.production.map(p=>[fmtDate(p.date),db.products.find(x=>x.id===p.product)?.name||'—',p.qty,p.lot||'—'])))}`}
function reportsPage(){let totalUsd=db.sales.filter(x=>x.currency==='USD').reduce((a,x)=>a+x.total,0)+db.refills.filter(x=>x.currency==='USD').reduce((a,x)=>a+x.total,0),totalVes=db.sales.filter(x=>x.currency==='VES').reduce((a,x)=>a+x.total,0)+db.refills.filter(x=>x.currency==='VES').reduce((a,x)=>a+x.total,0);return stats([['INGRESOS EN USD',money(totalUsd),'Ventas + recargas','＄'],['INGRESOS EN VES',money(totalVes,'VES'),'Ventas + recargas','Bs'],['GASTOS USD',money(sum(db.expenses.filter(x=>x.currency==='USD'),'amount')),'Gastos registrados','↘'],['CLIENTES',db.customers.length,'Base de clientes','♙']])+panel('Resumen del negocio',`<div class="metric-line"><span>Ventas registradas</span><b>${db.sales.length}</b></div><div class="metric-line"><span>Recargas registradas</span><b>${db.refills.length}</b></div><div class="metric-line"><span>Unidades producidas</span><b>${sum(db.production,'qty')}</b></div><div class="metric-line"><span>Movimientos de inventario</span><b>${db.movements.length}</b></div><div class="toolbar" style="margin-top:14px"><button class="btn primary" id="exportCsv">Exportar ventas CSV</button><button class="btn ghost" id="backup">Descargar respaldo JSON</button></div>`)}
function usersPage(){if(aquaUser&&aquaSupabase){refreshStaffList();return panel('Usuarios del sistema',`<p class="sub">Personal registrado en Supabase. Las cuentas se crean en Authentication y su ficha en la tabla staff.</p><div id="staffArea">${staffTable()}</div>`)}return toolbar('Buscar usuario','+ Nuevo usuario')+panel('Usuarios del sistema',table(['Nombre','Rol','Estado'],db.users.map(u=>[u.name,u.role,u.active?'Activo':'Inactivo'])))}
function esc2(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function businessName(id){return businesses.find(b=>b.id===id)?.name||'—'}
function staffTable(){if(!staffList.length)return '<div class="empty">Sin personal cargado todavía.</div>';return table(['Nombre','Correo','Rol','Local','Estado'],staffList.map(s=>[esc2(s.name),esc2(s.email||'—'),s.is_super_admin?'Super admin':esc2(s.role),esc2(businessName(s.business_id)),s.active?'Activo':'Inactivo']))}
async function refreshStaffList(){if(!aquaSupabase||!aquaUser)return;const {data,error}=await aquaSupabase.from('staff').select('*').order('name');if(error)return;staffList=data||[];const area=$('#staffArea');if(area)area.innerHTML=staffTable()}
function slugify(v){return String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,30)}
function businessesPage(){if(!isSuperAdmin)return panel('Negocios','<div class="notice">Solo el super administrador puede gestionar los locales.</div>');return `<div class="toolbar"><button class="btn primary" id="addBusiness">+ Nuevo local</button></div>`+panel('Locales del sistema',table(['Local','Código QR','Estado','Acciones'],businesses.map(b=>[esc2(b.name),'<code>'+esc2(b.slug)+'</code>',b.active?'Activo':'Inactivo',`<button class="btn ghost" data-enter-business="${b.id}">Entrar</button> <button class="btn ghost" data-toggle-business="${b.id}">${b.active?'Desactivar':'Activar'}</button>`]))+`<p class="sub">Cada local guarda sus propios productos, ventas, caja y personal. Los QR públicos usan pedido.html?tipo=venta&negocio=CÓDIGO.</p>`)}
function settingsPage(){return panel('Parámetros generales',`<div class="form-grid"><div class="form-field"><label>Nombre comercial</label><input id="setBrand" class="field" value="${db.settings.brand}"></div><div class="form-field"><label>Tasa de cambio (VES por USD)</label><input id="setRate" class="field" type="number" step=".01" value="${db.settings.rate}"></div><div class="form-field"><label>Moneda predeterminada</label><select id="setCurrency"><option ${db.settings.defaultCurrency==='USD'?'selected':''}>USD</option><option ${db.settings.defaultCurrency==='VES'?'selected':''}>VES</option></select></div><div class="form-field"><label>Impuesto (%)</label><input id="setTax" class="field" type="number" step=".01" value="${db.settings.tax}"></div></div><button class="btn primary" id="saveSettings">Guardar configuración</button><div class="notice" style="margin-top:15px">La tasa de cambio se utiliza para convertir precios y mostrar equivalencias. Actualízala según la tasa que aplique a tu negocio.</div><button class="btn ghost" id="backup">Descargar respaldo JSON</button> <button class="btn danger" id="reset">Restaurar datos de demostración</button>`)}
function openModal(title,fields,saveFn){$('#modalTitle').textContent=title;$('#modalBody').innerHTML=fields;modalAction=saveFn;$('#modal').showModal()}
function field(name,label,type='text',value='',extra=''){return `<div class="form-field"><label>${label}</label><input class="field" name="${name}" type="${type}" value="${value}" ${extra}></div>`}
function handleClick(e){
 let b=e.target.closest('button');if(!b)return;
 if(b.id==='authOpen'){if(!initAquaSupabase())return toast('Supabase no está configurado');$('#authMessage').textContent='';$('#authDialog').showModal();return}
 if(b.id==='authLogout'){if(!aquaSupabase)return toast('Supabase no está disponible');b.disabled=true;localStorage.removeItem('aquapro_remember');aquaSupabase.auth.signOut().then(()=>{aquaProfile=null;if(cloudChannel){aquaSupabase.removeChannel(cloudChannel);cloudChannel=null}if(qrChannel){aquaSupabase.removeChannel(qrChannel);qrChannel=null}qrOrders=[];toast('Sesión cerrada correctamente');showAuthState(null);const dialog=$('#authDialog');if(dialog&&!dialog.open)dialog.showModal()}).catch(e=>toast('No se pudo cerrar sesión: '+e.message)).finally(()=>{b.disabled=false});return}
 if(b.dataset.go){go(b.dataset.go);return}
 if(b.id==='addBusiness'&&isSuperAdmin){openModal('Nuevo local',field('name','Nombre del negocio')+field('slug','Código para el QR (opcional)','text',''),v=>{const name=String(v.name||'').trim();if(name.length<2)return toast('Escribe el nombre del local');const slug=slugify(v.slug||name);if(slug.length<2)return toast('Código inválido');aquaSupabase.from('businesses').insert({name,slug}).then(({error})=>{if(error)return toast('No se pudo crear el local: '+error.message);toast('Local creado');refreshBusinesses()})});return}
 if(b.dataset.enterBusiness){switchBusiness(b.dataset.enterBusiness);return}
 if(b.dataset.toggleBusiness){const biz=businesses.find(x=>x.id===b.dataset.toggleBusiness);if(biz)aquaSupabase.from('businesses').update({active:!biz.active}).eq('id',biz.id).then(({error})=>{if(error)return toast('No se pudo actualizar: '+error.message);toast('Local actualizado');refreshBusinesses()});return}
 if(b.id==='qrLogout'){if(qrChannel&&aquaSupabase){aquaSupabase.removeChannel(qrChannel);qrChannel=null}qrOrders=[];aquaSupabase?.auth.signOut().then(()=>{const label=$('#connectionLabel');if(label)label.textContent='Supabase · sesión cerrada';render()});return}
 if(b.id==='qrRefresh'){listenQROrders();toast('Solicitudes actualizadas');return}
 if(b.id==='qrAlerts'){if('Notification'in window)Notification.requestPermission().then(x=>toast(x==='granted'?'Alertas activadas':'Permiso de alertas no concedido'));else toast('Este navegador no admite notificaciones');return}
 if(b.dataset.qrProcess){processQROrder(b.dataset.qrProcess);return}
 if(b.dataset.qrPrint){const kind=b.dataset.qrPrint,url=location.href.split('#')[0].replace(/index\.html(?:\?.*)?$/,'').replace(/\?.*$/,'')+'pedido.html?tipo='+(kind==='refill'?'recarga':'venta')+'&negocio='+encodeURIComponent(currentBusiness?.slug||'aquapro');const w=window.open('','_blank');if(w){w.document.write(`<html><head><title>QR AquaPro</title><style>body{font-family:Arial;text-align:center;padding:40px;color:#123}img{width:300px;height:300px}h1{color:#087cf4}</style></head><body><h1>AquaPro</h1><h2>${kind==='refill'?'Solicita tu recarga':'Realiza tu compra'}</h2><div id=qr></div><p>Escanea para completar tu solicitud</p><script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script><script>new QRCode(document.getElementById('qr'),{text:${JSON.stringify(url)},width:300,height:300});setTimeout(()=>window.print(),700)<\/script></body></html>`);w.document.close()}return}
 if(b.id==='add'&&page==='customers')openModal('Nuevo cliente',field('name','Nombre completo')+field('phone','Teléfono')+field('address','Dirección'),v=>{db.customers.push({id:uid(),...v,balance:0});save();render();toast('Cliente registrado')});
 if(b.id==='add'&&page==='products')openModal('Nuevo producto',field('name','Nombre')+`<div class="form-field"><label>Tipo</label><select name="type"><option>Agua</option><option>Insumo</option><option>Servicio</option></select></div>`+field('size','Presentación / tamaño')+field('price','Precio USD','number','0','step=".01"')+field('cost','Costo USD','number','0','step=".01"')+field('stock','Existencia inicial','number','0')+field('min','Stock mínimo','number','0'),v=>{db.products.push({id:uid(),...v,price:+v.price,cost:+v.cost,stock:+v.stock,min:+v.min,unit:'unidad'});save();render();toast('Producto agregado')});
 if(b.dataset.editCustomer){let c=db.customers.find(x=>x.id===b.dataset.editCustomer);openModal('Editar cliente',field('name','Nombre', 'text',c.name)+field('phone','Teléfono','text',c.phone)+field('address','Dirección','text',c.address),v=>{Object.assign(c,v);save();render()})}
 if(b.dataset.editProduct){let p=db.products.find(x=>x.id===b.dataset.editProduct);openModal('Editar producto',field('name','Nombre','text',p.name)+field('size','Presentación','text',p.size)+field('price','Precio USD','number',p.price,'step=".01"')+field('cost','Costo USD','number',p.cost,'step=".01"')+field('stock','Existencia','number',p.stock)+field('min','Mínimo','number',p.min),v=>{Object.assign(p,{...v,price:+v.price,cost:+v.cost,stock:+v.stock,min:+v.min});save();render()})}
 if(b.id==='movement')openModal('Movimiento de inventario',`<div class="form-field"><label>Producto</label><select name="product">${productOptions()}</select></div><div class="form-field"><label>Tipo</label><select name="kind"><option>Entrada</option><option>Salida</option></select></div>`+field('qty','Cantidad','number','1','min="1"')+field('note','Motivo'),v=>{let p=db.products.find(x=>x.id===v.product),q=+v.qty;if(!p||q<1)return;if(v.kind==='Salida'&&p.stock<q){toast('Stock insuficiente');return}p.stock+=v.kind==='Entrada'?q:-q;db.movements.push({id:uid(),date:today(),...v,qty:q});save();render();toast('Movimiento registrado')});
 if(b.id==='add'&&page==='expenses')openModal('Registrar gasto',field('note','Concepto')+field('category','Categoría')+field('amount','Monto','number','0','step=".01"')+`<div class="form-field"><label>Moneda</label><select name="currency"><option>USD</option><option>VES</option></select></div><div class="form-field"><label>Método</label><select name="method"><option>Efectivo</option><option>Transferencia</option><option>Pago móvil</option></select></div>`,v=>{db.expenses.push({...v,id:uid(),date:today(),amount:+v.amount});save();render()});
 if(b.id==='openCash'){let n=+$('#opening').value;if(n<0)return;db.cash={...db.cash,open:true,opening:n,balance:n,openedAt:new Date().toLocaleString('es-VE')};save();render();toast('Caja abierta')}
 if(b.id==='closeCash'){let expected=db.cash.balance;db.cash.history.push({date:today(),opening:db.cash.opening,closing:expected,expected});db.cash.open=false;save();render();toast('Cierre de caja guardado')}
 if(b.id==='saveSale')saveSale();
 if(b.id==='saveRefill')saveRefill();
 if(b.id==='saveProduction'){let p=db.products.find(x=>x.id===$('#prodProduct').value),q=+$('#prodQty').value;if(!p||q<1)return;p.stock+=q;db.production.push({date:today(),product:p.id,qty:q,lot:$('#prodLot').value});save();render();toast('Producción registrada')}
 if(b.id==='saveSettings'){db.settings={brand:$('#setBrand').value,rate:+$('#setRate').value,defaultCurrency:$('#setCurrency').value,tax:+$('#setTax').value};save();toast('Configuración guardada')}
 if(b.id==='exportCsv')exportSales();
 if(b.id==='backup')backup();
 if(b.id==='reset'&&confirm('¿Restaurar los datos de demostración? Se perderán los datos locales actuales.')){db=structuredClone(defaults);save();render();toast('Datos restaurados')}
}
function saveSale(){let p=db.products.find(x=>x.id===$('#saleProduct').value),q=+$('#saleQty').value,c=$('#saleCurrency').value,m=$('#saleMethod').value,customer=$('#saleCustomer').value;if(!p||q<1)return toast('Verifica el producto y la cantidad');if(p.stock<q)return toast('No hay suficiente inventario');let base=p.price*q,total=c==='VES'?base*db.settings.rate:base;if(m==='Crédito'){let cl=db.customers.find(x=>x.id===customer);cl.balance+=total}p.stock-=q;db.sales.push({id:'V-'+Date.now().toString().slice(-6),date:today(),customer,product:p.id,qty:q,total,currency:c,method:m});if(db.cash.open&&m!=='Crédito'&&c==='USD')db.cash.balance+=total;db.movements.push({date:today(),product:p.id,kind:'Salida por venta',qty:q,note:'Venta'});save();render();toast('Venta registrada correctamente')}
function saveRefill(){let q=+$('#refQty').value,price=+$('#refPrice').value,c=$('#refCurrency').value,total=price*q;if(q<1||price<0)return toast('Verifica cantidad y precio');if(c==='VES')total*=db.settings.rate;let customer=$('#refCustomer').value,method=$('#refMethod').value;db.refills.push({id:'R-'+Date.now().toString().slice(-6),date:today(),customer,size:$('#refSize').value==='other'?'Personalizada':$('#refSize').value,qty:q,price,total,currency:c,method,container:$('#refContainer').value});if(db.cash.open&&method!=='Crédito'&&c==='USD')db.cash.balance+=total;save();render();toast('Recarga registrada')}
function backup(){let blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='AquaPro-respaldo-'+today()+'.json';a.click();URL.revokeObjectURL(a.href)}
function exportSales(){let rows=[['Fecha','Operacion','Cliente','Total','Moneda','Metodo'],...db.sales.map(s=>[s.date,'Venta',customerName(s.customer),s.total,s.currency,s.method]),...db.refills.map(s=>[s.date,'Recarga',customerName(s.customer),s.total,s.currency,s.method])];let csv=rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='AquaPro-ventas-'+today()+'.csv';a.click()}
document.addEventListener('click',handleClick);
$('#page').addEventListener('input',e=>{if(e.target.id==='search'){let q=e.target.value;if(page==='customers')$('#tableArea').innerHTML=customerTable(q);if(page==='products')$('#tableArea').innerHTML=productTable(q)}});
$('#page').addEventListener('change',e=>{if(e.target.id==='saleProduct'||e.target.id==='saleQty'||e.target.id==='saleCurrency'){let p=db.products.find(x=>x.id===$('#saleProduct').value);if(p){let c=$('#saleCurrency').value,unit=c==='VES'?p.price*db.settings.rate:p.price,total=unit*(+$('#saleQty').value||0);$('#saleUnit').textContent=money(unit,c);$('#saleTotal').textContent=money(total,c)}}});
$('#modalForm').addEventListener('submit',e=>{if(!modalAction)return;e.preventDefault();let v=Object.fromEntries(new FormData(e.target).entries());modalAction(v);modalAction=null;$('#modal').close()});
$('#authForm').addEventListener('submit',e=>{e.preventDefault();signInMain()});
$('#businessSelect')?.addEventListener('change',e=>switchBusiness(e.target.value));
$('#authTogglePass')?.addEventListener('click',()=>{const inp=$('#authPassword');if(inp)inp.type=inp.type==='password'?'text':'password'});
$('#authForgot')?.addEventListener('click',()=>toast('Pide al administrador que restablezca tu contraseña desde Supabase.'));
$('#authDialog').addEventListener('cancel',e=>{if(!aquaUser)e.preventDefault()});
go('dashboard');
startAuth();
