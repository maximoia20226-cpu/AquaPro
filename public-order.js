(()=>{
 const $=s=>document.querySelector(s),params=new URLSearchParams(location.search),type=params.get('tipo')==='recarga'?'refill':'sale';
 const config=window.AQUAPRO_SUPABASE_CONFIG,configured=config?.url&&config?.anonKey&&!String(config.url).includes('TU-PROYECTO');
 const form=$('#orderForm'),notice=$('#notice'),submit=$('#submitBtn');
 let client=null;
 $('#formTitle').textContent=type==='refill'?'Solicitar una recarga':'Realizar una compra';
 $('#itemHint').textContent=type==='refill'?'Selecciona cuántos botellones deseas recargar.':'Selecciona los productos que deseas comprar.';
 document.querySelectorAll('input[name="delivery"]').forEach(r=>r.addEventListener('change',()=>{const d=document.querySelector('input[name="delivery"]:checked').value;$('#addressWrap').hidden=d!=='delivery';$('#address').required=d==='delivery'}));
 function show(t,error=false){notice.textContent=t;notice.classList.toggle('error',error);notice.style.display='block'}
 if(!configured){submit.disabled=true;show('Autoservicio pendiente de configuración: AquaPro debe conectar Supabase antes de recibir solicitudes.',true)}
 form.addEventListener('submit',async e=>{e.preventDefault();if(!configured)return;
  const items=[['19',$('#qty19').value],['11',$('#qty11').value],['5',$('#qty5').value]].filter(x=>Number(x[1])>0).map(x=>({size:x[0],qty:Math.min(100,Math.floor(Number(x[1])))}));
  if(!items.length&&!$('#other').value.trim())return show('Selecciona al menos un producto o indica otra presentación.',true);
  if(!$('#name').value.trim()||!$('#phone').value.trim())return show('Completa tu nombre y teléfono.',true);
  const delivery=document.querySelector('input[name="delivery"]:checked').value;if(delivery==='delivery'&&!$('#address').value.trim())return show('Escribe la dirección de entrega.',true);
  const data={type,customer:{name:$('#name').value.trim(),phone:$('#phone').value.trim(),document:$('#document').value.trim(),email:$('#email').value.trim(),address:delivery==='delivery'?$('#address').value.trim():''},items:items.concat($('#other').value.trim()?[{size:'Otra: '+$('#other').value.trim(),qty:1}]:[]),delivery,payment_method:$('#payment').value,currency:$('#currency').value,container:$('#container').value,transfer_reference:$('#reference').value.trim(),notes:$('#notes').value.trim(),status:'pending',source:'public-qr'};
  submit.disabled=true;submit.textContent='Enviando solicitud…';
  try{if(!client)client=window.supabase.createClient(config.url,config.anonKey);const {error}=await client.from('qr_orders').insert(data);if(error)throw error;form.reset();$('#addressWrap').hidden=true;show('¡Solicitud recibida! AquaPro se comunicará contigo para confirmar disponibilidad, precio y entrega.');submit.textContent='Solicitud enviada';}
  catch(err){console.error(err);show('No se pudo enviar la solicitud. Inténtalo de nuevo o comunícate con AquaPro.',true);submit.disabled=false;submit.textContent='Enviar solicitud a AquaPro'}
 });
})();
