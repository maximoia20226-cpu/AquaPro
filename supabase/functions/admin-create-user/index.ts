// AquaPro · Edge Function: crear cuentas de empleados desde la app.
// Despliegue: Supabase Dashboard > Edge Functions > admin-create-user > Via Editor.
// Supabase inyecta SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY como variables de entorno.
// Verifica el JWT del solicitante y su ficha staff antes de usar la clave de servicio.

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)

  const authHeader = req.headers.get('Authorization') ?? ''
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const { data: { user } } = await caller.auth.getUser()
  if (!user) return json({ error: 'No autenticado' }, 401)

  const admin = createClient(url, service)
  const { data: me } = await admin.from('staff').select('*').eq('id', user.id).single()
  if (!me || !me.active) return json({ error: 'Cuenta sin autorización' }, 403)
  if (!me.is_super_admin && me.role !== 'admin') return json({ error: 'Sin permiso para crear usuarios' }, 403)

  let body: { email?: string; password?: string; name?: string; role?: string; business_id?: string; is_super_admin?: boolean }
  try { body = await req.json() } catch { return json({ error: 'JSON inválido' }, 400) }

  const email = String(body.email || '').trim().toLowerCase()
  const password = String(body.password || '')
  const name = String(body.name || '').trim() || email
  const role = ['admin', 'operator', 'cashier'].includes(String(body.role)) ? String(body.role) : 'operator'
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Correo inválido' }, 400)
  if (password.length < 6) return json({ error: 'La contraseña debe tener al menos 6 caracteres' }, 400)

  const businessId = me.is_super_admin ? (body.business_id || null) : me.business_id
  if (!businessId) return json({ error: 'Selecciona un local' }, 400)
  if (body.is_super_admin && !me.is_super_admin) return json({ error: 'Solo un super administrador puede crear otro' }, 403)

  const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) return json({ error: error.message }, 400)

  const { error: staffError } = await admin.from('staff').insert({
    id: created.user!.id,
    name,
    email,
    role: body.is_super_admin ? 'admin' : role,
    business_id: businessId,
    active: true,
    is_super_admin: !!body.is_super_admin,
  })
  if (staffError) {
    await admin.auth.admin.deleteUser(created.user!.id)
    return json({ error: staffError.message }, 400)
  }

  return json({ ok: true, id: created.user!.id })
})
