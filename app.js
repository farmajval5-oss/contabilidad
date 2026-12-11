/* Sistema contable Farma Jval — plataforma web (Supabase) */
{
const CFG = { url: 'https://cpkqwwexdamfbvozzrtt.supabase.co', key: 'sb_publishable_lzMlAhDnEsJc0BkNM_0THg_ibXiMWhg' };
const tipoEnlace = new URLSearchParams(location.hash.slice(1)).get('type'); // invite / recovery
const sb = supabase.createClient(CFG.url, CFG.key);

// ---------------- Utilidades ----------------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const m = v => nf.format(+v || 0);
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s]/g, '')); return isNaN(n) ? 0 : Math.round(n * 100) / 100; };
const r2 = v => Math.round((+v || 0) * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fdate = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const ini = () => `${S.anio}-${pad(S.mes)}-01`;
const fin = () => { const d = new Date(S.anio, S.mes, 0); return `${S.anio}-${pad(S.mes)}-${pad(d.getDate())}`; };
const ITBIS = 0.18;

const S = { yo: null, anio: 0, mes: 0, suc: null, cuentas: [], sucursales: [], bancos: [], suplidores: [], clientes: [], pred: {}, empresa: {}, tasas: [], cambio: [] };
// Tasa vigente a una fecha (tabla tasas, Ley 30-26 incluida)
const tasa = (clave, fecha) => { const f = fecha || hoy(); const t = S.tasas.filter(x => x.clave === clave && x.desde <= f).sort((a, b) => b.desde < a.desde ? -1 : 1)[0]; return t ? +t.tasa : 0; };
const tasaCambio = (mon, fecha) => { if (!mon || mon === 'DOP') return 1; const f = fecha || hoy(); const t = S.cambio.filter(x => x.moneda === mon && x.fecha <= f).sort((a, b) => b.fecha < a.fecha ? -1 : 1)[0]; return t ? +t.tasa : 0; };
const pct = v => (Math.round(v * 10000) / 100) + '%';
const puedeEscribir = () => S.yo && ['admin', 'contador', 'auxiliar'].includes(S.yo.rol);
const esAdmin = () => S.yo?.rol === 'admin';

function toast(msg, tipo) {
  const d = document.createElement('div'); d.textContent = msg; if (tipo === 'e') d.className = 'e';
  $('#toast').append(d); setTimeout(() => d.remove(), tipo === 'e' ? 9000 : 4000);
}
const ERRORES = [
  [/compras_ncf_formato/, 'El NCF no es válido. Debe ser B + 10 dígitos (ej. B0100001234) o E + 12 dígitos (ej. E310000001234).'],
  [/ventas_ncf_formato/, 'El NCF de la venta no es válido para un comprobante emitido.'],
  [/compras_ncf_mod_nc/, 'Una nota de crédito debe indicar el NCF de la factura que modifica.'],
  [/compras_suplidor_id_ncf_key/, 'Esta factura (NCF) ya está registrada para este suplidor.'],
  [/suplidores_rnc_formato/, 'El RNC debe tener 9 dígitos y la cédula 11 dígitos, sin guiones.'],
  [/suplidores_rnc_cedula_key|clientes_rnc_cedula_key/, 'Ya existe un registro con ese RNC o cédula.'],
  [/ventas_check/, 'Las formas de cobro deben sumar el total de la venta (monto + ITBIS).'],
  [/row-level security|permission denied/, 'No tiene permiso para hacer esta operación.'],
  [/cuentas_codigo_key/, 'Ya existe una cuenta con ese código.'],
];
function err(e) {
  const t = e?.message || String(e);
  const f = ERRORES.find(([re]) => re.test(t));
  toast(f ? f[1] : t, 'e'); console.error(e);
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
async function rpc(fn, args) { return q(sb.rpc(fn, args)); }
function descargar(nombre, texto, tipo = 'text/csv;charset=utf-8') {
  const b = new Blob(['﻿' + texto], { type: tipo }); const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = nombre; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const csv = filas => filas.map(f => f.map(v => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
const sucNombre = id => S.sucursales.find(s => s.id === id)?.codigo || '';
const cuentaTxt = c => c ? `${c.codigo} — ${c.nombre}` : '';
const cuentaPorId = id => S.cuentas.find(c => c.id === id);
const cuentaDeTexto = t => { const cod = String(t || '').split(' — ')[0].trim(); return S.cuentas.find(c => c.codigo === cod); };
const hojas = filtro => S.cuentas.filter(c => c.acepta_movimiento && c.activa && (!filtro || filtro(c)));
const datalistCuentas = (id, filtro) => `<datalist id="${id}">${hojas(filtro).map(c => `<option value="${esc(cuentaTxt(c))}">`).join('')}</datalist>`;

// ---------- Validaciones dominicanas ----------
const NCF_TIPOS = { '01': 'Crédito fiscal', '02': 'Consumo', '03': 'Nota de débito', '04': 'Nota de crédito', '11': 'Comprobante de compras', '12': 'Registro único de ingresos', '13': 'Gastos menores', '14': 'Regímenes especiales', '15': 'Gubernamental', '16': 'Exportaciones', '17': 'Pagos al exterior', '31': 'Crédito fiscal electrónica', '32': 'Consumo electrónica', '33': 'Nota de débito electrónica', '34': 'Nota de crédito electrónica', '41': 'Compras electrónico', '43': 'Gastos menores electrónico', '44': 'Regímenes especiales electrónico', '45': 'Gubernamental electrónico', '46': 'Exportación electrónico', '47': 'Pagos al exterior electrónico' };
function ncfInfo(v) {
  const n = String(v || '').trim().toUpperCase();
  let x = /^B(\d{2})\d{8}$/.exec(n), e = false;
  if (!x) { x = /^E(\d{2})\d{10}$/.exec(n); e = !!x; }
  if (!x || !NCF_TIPOS[x[1]]) return { ok: false, n };
  return { ok: true, n, tipo: x[1], e, nombre: NCF_TIPOS[x[1]], nc: x[1] === '04' || x[1] === '34' };
}
function rncValido(r) { // dígito verificador del RNC (9 dígitos)
  if (!/^\d{9}$/.test(r)) return false;
  const p = [7, 9, 8, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < 8; i++) s += +r[i] * p[i];
  const res = s % 11; const dv = res === 0 ? 2 : res === 1 ? 1 : 11 - res; return dv === +r[8];
}
function cedulaValida(c) { // algoritmo de la JCE (Luhn)
  if (!/^\d{11}$/.test(c)) return false;
  let s = 0; for (let i = 0; i < 10; i++) { let d = +c[i] * (i % 2 ? 2 : 1); if (d > 9) d -= 9; s += d; }
  return (10 - (s % 10)) % 10 === +c[10];
}
const docValido = d => d.length === 9 ? rncValido(d) : d.length === 11 ? cedulaValida(d) : false;
const TIPOS_606 = { 1: 'Gastos de personal', 2: 'Gastos por trabajos, suministros y servicios', 3: 'Arrendamientos', 4: 'Gastos de activos fijos', 5: 'Gastos de representación', 6: 'Otras deducciones admitidas', 7: 'Gastos financieros', 8: 'Gastos extraordinarios', 9: 'Compras y gastos que forman parte del costo de venta', 10: 'Adquisiciones de activos', 11: 'Gastos de seguros' };
const FORMAS_PAGO = { 1: 'Efectivo', 2: 'Cheque / transferencia / depósito', 3: 'Tarjeta crédito/débito', 4: 'Compra a crédito', 5: 'Permuta', 6: 'Nota de crédito', 7: 'Mixto' };
const RET_ISR = { 1: 'Alquileres', 2: 'Honorarios por servicios', 3: 'Otras rentas', 4: 'Otras rentas presuntas (2%)', 5: 'Intereses a personas jurídicas', 6: 'Intereses a personas físicas', 7: 'Proveedores del Estado', 8: 'Juegos telefónicos', 9: 'Subsector ganadería de carne bovina' };
const TIPO_INGRESO = { 1: 'Ingresos por operaciones', 2: 'Ingresos financieros', 3: 'Ingresos extraordinarios', 4: 'Arrendamientos', 5: 'Venta de activo depreciable', 6: 'Otros ingresos' };
const opts = (o, sel) => Object.entries(o).map(([k, v]) => `<option value="${k}" ${String(sel) === k ? 'selected' : ''}>${k} — ${esc(v)}</option>`).join('');

// ---------------- Modal ----------------
function modal(titulo, cuerpo, botones, opciones = {}) {
  const md = $('#modal');
  md.innerHTML = `<div class="mbox ${opciones.sm ? 'sm' : ''}"><div class="mhead"><h3>${esc(titulo)}</h3><button class="btn s" data-x aria-label="Cerrar">✕</button></div>
    <div class="mbody">${cuerpo}</div><div class="mfoot">${botones || ''}<button class="btn" data-x>Cerrar</button></div></div>`;
  md.classList.add('on');
  $$('[data-x]', md).forEach(b => b.onclick = cerrarModal);
  const first = $('input,select,textarea', md); if (first) setTimeout(() => first.focus(), 30);
  return md;
}
const cerrarModal = () => { $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) cerrarModal(); });
function confirmar(texto, conMotivo) {
  return new Promise(res => {
    const md = modal('Confirmar', `<p>${esc(texto)}</p>${conMotivo ? '<div class="f"><label for="cfMot">Motivo (obligatorio)</label><input id="cfMot"></div>' : ''}`,
      '<button class="btn p" id="cfOk">Confirmar</button>', { sm: 1 });
    $('#cfOk', md).onclick = () => { const mot = conMotivo ? $('#cfMot').value.trim() : true; if (conMotivo && !mot) return toast('Indique el motivo', 'e'); cerrarModal(); res(mot); };
    $$('[data-x]', md).forEach(b => b.addEventListener('click', () => res(null)));
  });
}

// ---------------- Autenticación ----------------
const lMsg = t => { $('#lMsg').textContent = t || ''; };
$('#fLogin').onsubmit = async e => {
  e.preventDefault(); lMsg('Entrando…');
  const { error } = await sb.auth.signInWithPassword({ email: $('#lEmail').value.trim(), password: $('#lPass').value });
  if (error) lMsg(/Invalid login/.test(error.message) ? 'Correo o contraseña incorrectos.' : error.message);
};
$('#lOlvido').onclick = async e => {
  e.preventDefault(); const email = $('#lEmail').value.trim();
  if (!email) return lMsg('Escriba su correo arriba y vuelva a pulsar "Olvidé mi contraseña".');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  lMsg(error ? error.message : 'Le enviamos un correo con el enlace para crear una nueva contraseña.');
};
$('#fNueva').onsubmit = async e => {
  e.preventDefault();
  const a = $('#nPass').value, b = $('#nPass2').value;
  if (a !== b) return lMsg('Las contraseñas no coinciden.');
  const { error } = await sb.auth.updateUser({ password: a });
  if (error) return lMsg(error.message);
  lMsg(''); $('#nPass').dataset.listo = 1; history.replaceState(null, '', location.pathname + '#panel'); iniciar();
};
$('#salir').onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location.hash = ''; location.reload(); };
$('#menu').onclick = () => $('#nav').classList.toggle('open');

function mostrarLogin(nueva) {
  $('#app').classList.remove('on'); $('#login').style.display = '';
  $('#fLogin').style.display = nueva ? 'none' : ''; $('#fNueva').style.display = nueva ? '' : 'none';
}

sb.auth.onAuthStateChange((ev, ses) => {
  if (ev === 'PASSWORD_RECOVERY') return mostrarLogin(true);
  if (ev === 'SIGNED_IN' && (tipoEnlace === 'invite' || tipoEnlace === 'recovery')) return mostrarLogin(true);
  if (ev === 'SIGNED_IN' && !S.yo) setTimeout(iniciar, 0);
  if (ev === 'SIGNED_OUT') mostrarLogin(false);
});

let iniciando = false;
async function iniciar() {
  if (iniciando) return; iniciando = true;
  try { await iniciar2(); } finally { iniciando = false; }
}
async function iniciar2() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return mostrarLogin(false);
  if (tipoEnlace === 'invite' || tipoEnlace === 'recovery') { if (!$('#nPass').dataset.listo) { $('#nPass').dataset.listo = 1; return mostrarLogin(true); } }
  try {
    const yo = (await rpc('usuarios_lista')).find(u => u.user_id === session.user.id);
    if (!yo || !yo.activo) {
      mostrarLogin(false); $('#fLogin').style.display = 'none';
      $('#lMsg').innerHTML = `Su usuario (${esc(session.user.email)}) todavía no está autorizado. La administradora debe aprobarlo en Configuración → Usuarios. <br><br><a href="#" id="lOut">Salir</a>`;
      $('#lOut').onclick = async ev => { ev.preventDefault(); await sb.auth.signOut(); location.reload(); };
      return;
    }
    S.yo = yo;
    await cargarMaestros();
    $('#login').style.display = 'none'; $('#app').classList.add('on');
    $('#quien').textContent = `${yo.nombre} · ${yo.rol}`;
    $('#navConfig').style.display = esAdmin() ? '' : 'none';
    prepararCabecera();
    if (!location.hash || location.hash.includes('access_token')) history.replaceState(null, '', location.pathname + '#panel');
    render();
  } catch (e) { err(e); }
}

async function cargarMaestros() {
  const [cu, su, ba, sp, cl, pr, em, ta, tc] = await Promise.all([
    q(sb.from('cuentas').select('*').order('codigo')),
    q(sb.from('sucursales').select('*').order('id')),
    q(sb.from('cuentas_bancarias').select('*').order('nombre')),
    q(sb.from('suplidores').select('*').order('nombre')),
    q(sb.from('clientes').select('*').order('nombre')),
    q(sb.from('cuentas_predeterminadas').select('*')),
    q(sb.from('empresa').select('*').maybeSingle()),
    q(sb.from('tasas').select('*')).catch(() => []),
    q(sb.from('tasas_cambio').select('*').order('fecha', { ascending: false }).limit(400)).catch(() => []),
  ]);
  Object.assign(S, { cuentas: cu, sucursales: su, bancos: ba, suplidores: sp, clientes: cl, empresa: em || {}, tasas: ta, cambio: tc });
  S.pred = Object.fromEntries(pr.map(p => [p.clave, p.cuenta_id]));
}

function prepararCabecera() {
  const d = new Date();
  const guard = (() => { try { return JSON.parse(localStorage.getItem('fj_periodo') || 'null'); } catch { return null; } })();
  S.anio = guard?.anio || d.getFullYear(); S.mes = guard?.mes || d.getMonth() + 1; S.suc = guard?.suc ?? null;
  $('#selSuc').innerHTML = `<option value="">Ambas sucursales</option>` + S.sucursales.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('');
  $('#selMes').innerHTML = MESES.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
  $('#selSuc').value = S.suc ?? ''; $('#selMes').value = S.mes; $('#selAnio').value = S.anio;
  const cambio = () => {
    S.suc = $('#selSuc').value ? +$('#selSuc').value : null; S.mes = +$('#selMes').value; S.anio = +$('#selAnio').value || d.getFullYear();
    try { localStorage.setItem('fj_periodo', JSON.stringify({ anio: S.anio, mes: S.mes, suc: S.suc })); } catch { }
    render();
  };
  $('#selSuc').onchange = cambio; $('#selMes').onchange = cambio; $('#selAnio').onchange = cambio;
}

// ---------------- Enrutador ----------------
const VISTAS = {};
const TITULOS = { panel: 'Panel', compras: 'Compras y gastos', cxp: 'Cuentas por pagar', ventas: 'Ventas', bancos: 'Bancos y caja', terceros: 'Suplidores y clientes', asientos: 'Asientos contables', reportes: 'Estados financieros', impuestos: 'Impuestos DGII', catalogo: 'Catálogo de cuentas', config: 'Configuración' };
window.addEventListener('hashchange', () => { if (S.yo) render(); });
async function render() {
  let v = location.hash.slice(1); if (!VISTAS[v] || (v === 'config' && !esAdmin())) v = 'panel';
  $$('#nav a[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  $('#nav').classList.remove('open');
  $('#titulo').textContent = TITULOS[v];
  const main = $('#vista'); main.innerHTML = '<div class="empty">Cargando…</div>';
  try { await VISTAS[v](main); } catch (e) { main.innerHTML = '<div class="empty">No se pudo cargar esta pantalla.</div>'; err(e); }
}
const filtroSuc = qy => S.suc ? qy.eq('sucursal_id', S.suc) : qy;
const etiquetaPeriodo = () => `${MESES[S.mes - 1]} ${S.anio}${S.suc ? ' · ' + sucNombre(S.suc) : ''}`;

// ================= PANEL =================
function vencimientos() {
  // Obligaciones del período seleccionado, que vencen el mes siguiente
  let a = S.anio, mm = S.mes + 1; if (mm > 12) { mm = 1; a++; }
  const habil = dia => { const d = new Date(a, mm - 1, dia); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); return d; };
  const tercerHabil = () => { let n = 0; const d = new Date(a, mm - 1, 1); while (true) { if (d.getDay() !== 0 && d.getDay() !== 6) { n++; if (n === 3) return d; } d.setDate(d.getDate() + 1); } };
  const f = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return [
    ['TSS (nómina)', tercerHabil(), 'Seguridad social del mes'],
    ['IR-17', habil(10), 'Retenciones de ISR a suplidores y asalariados (IR-3)'],
    ['Formato 606', habil(15), 'Compras de bienes y servicios'],
    ['Formato 609', habil(15), 'Solo si hubo pagos al exterior'],
    ['Anticipo ISR', habil(15), 'Si aplica a la empresa'],
    ['IT-1', habil(20), 'Declaración y pago del ITBIS'],
  ].map(([n, d, t]) => ({ n, f: f(d), t, d }));
}
VISTAS.panel = async main => {
  const p = await rpc('panel', { p_anio: S.anio, p_mes: S.mes, p_sucursal: S.suc });
  const util = p.ingresos - p.costos - p.gastos;
  const dias = new Date(S.anio, S.mes, 0).getDate();
  const porDia = Object.fromEntries((p.ventas_dias || []).map(x => [x.d, +x.v]));
  const max = Math.max(1, ...Object.values(porDia).map(Math.abs));
  const totV = Object.values(porDia).reduce((a, b) => a + b, 0);
  main.innerHTML = `
    ${p.periodo_cerrado ? '<div class="note w">Este período está cerrado. No se pueden registrar ni anular movimientos en él.</div>' : ''}
    <div class="kpis">
      <div class="kpi main"><span>Utilidad del mes</span><b>RD$ ${m(util)}</b></div>
      <div class="kpi"><span>Ingresos</span><b>${m(p.ingresos)}</b></div>
      <div class="kpi"><span>Costo de ventas</span><b>${m(p.costos)}</b></div>
      <div class="kpi"><span>Gastos</span><b>${m(p.gastos)}</b></div>
      <div class="kpi"><span>Efectivo y bancos (hoy)</span><b>${m(p.efectivo_bancos)}</b></div>
      <div class="kpi"><span>Cuentas por pagar</span><b>${m(p.cxp_total)}</b>${p.cxp_vencida > 0 ? `<span class="pill b">Vencido ${m(p.cxp_vencida)}</span>` : ''}</div>
    </div>
    <div class="cols">
      <div class="card"><h3>Ventas por día · ${esc(etiquetaPeriodo())} <span class="muted" style="font-weight:400">· total RD$ ${m(totV)}</span></h3>
        ${totV === 0 && !Object.keys(porDia).length ? '<div class="empty">Aún no hay ventas registradas en este mes.</div>' : `
        <div class="bars">${Array.from({ length: dias }, (_, i) => { const v = porDia[i + 1] || 0; return `<div class="${v < 0 ? 'neg' : ''}" style="height:${Math.abs(v) / max * 100}%" title="Día ${i + 1}: RD$ ${m(v)}"></div>`; }).join('')}</div>
        <div class="dias">${Array.from({ length: dias }, (_, i) => `<span>${(i + 1) % 5 === 0 || i === 0 ? i + 1 : ''}</span>`).join('')}</div>`}
      </div>
      <div class="card"><h3>Vencimientos DGII / TSS</h3>
        <p class="muted" style="margin-top:-6px;font-size:13px">Obligaciones de ${MESES[S.mes - 1]}, que vencen el mes siguiente. Si cae en fin de semana se corre al lunes; verifique feriados.</p>
        <table>${vencimientos().map(v => `<tr><td><b>${v.n}</b><div class="hint">${esc(v.t)}</div></td><td class="n">${v.f}</td></tr>`).join('')}</table>
        ${S.empresa.emisor_electronico ? '<div class="note" style="margin-top:12px">Como emisor electrónico con facturación 100% e-CF, Farma Jval no envía los formatos 607 ni 608. El 606 sí es obligatorio.</div>' : ''}
      </div>
    </div>`;
};

// ================= COMPRAS =================
VISTAS.compras = async main => {
  const data = await q(filtroSuc(sb.from('compras').select('*, suplidores(nombre,rnc_cedula)').gte('fecha_comprobante', ini()).lte('fecha_comprobante', fin())).order('fecha_comprobante', { ascending: false }).order('id', { ascending: false }));
  const pinta = filtro => {
    const f = (filtro || '').toLowerCase();
    const rows = data.filter(c => !f || (c.ncf + ' ' + c.suplidores?.nombre + ' ' + c.suplidores?.rnc_cedula).toLowerCase().includes(f));
    const tot = rows.filter(c => c.estado !== 'anulada').reduce((a, c) => { const s = c.es_nota_credito ? -1 : 1; a.t += s * c.total_facturado; a.i += s * c.itbis_facturado; return a; }, { t: 0, i: 0 });
    $('#lista').innerHTML = rows.length ? `<div class="tbl"><table class="stack"><thead><tr><th>Fecha</th><th>Suplidor</th><th>NCF</th><th>Suc.</th><th class="n">Monto</th><th class="n">ITBIS</th><th class="n">Retenciones</th><th>Estado</th><th></th></tr></thead><tbody>
      ${rows.map(c => `<tr><td>${fdate(c.fecha_comprobante)}</td><td>${esc(c.suplidores?.nombre)}<div class="hint">${esc(c.suplidores?.rnc_cedula)}</div></td>
        <td>${esc(c.ncf)}${c.es_nota_credito ? `<div class="hint">Modifica ${esc(c.ncf_modificado)}</div>` : ''}</td><td>${sucNombre(c.sucursal_id)}</td>
        <td class="n">${c.es_nota_credito ? '-' : ''}${m(c.total_facturado)}</td><td class="n">${m(c.itbis_facturado)}</td><td class="n">${m(+c.itbis_retenido + +c.isr_retenido)}</td>
        <td>${estadoPill(c.estado, c.es_nota_credito)}</td>
        <td><button class="btn s" data-as="${c.asiento_id}">Asiento</button> ${c.estado !== 'anulada' && puedeEscribir() ? `<button class="btn s d" data-an="${c.asiento_id}">Anular</button>` : ''}</td></tr>`).join('')}
      <tr class="tot"><td colspan="4">Total del período (sin anuladas)</td><td class="n">${m(tot.t)}</td><td class="n">${m(tot.i)}</td><td colspan="3"></td></tr></tbody></table></div>`
      : '<div class="empty">No hay compras registradas en este período.</div>';
    accionesAsiento($('#lista'));
  };
  main.innerHTML = `<div class="tool"><input type="search" id="buscar" placeholder="Buscar suplidor, RNC o NCF"><span class="sp"></span>
    ${puedeEscribir() ? '<button class="btn p" id="nueva">+ Registrar compra o gasto</button>' : ''}</div><div id="lista"></div>`;
  pinta(); $('#buscar').oninput = e => pinta(e.target.value);
  $('#nueva')?.addEventListener('click', () => formCompra());
};
const estadoPill = (e, nc) => nc ? '<span class="pill g">Nota de crédito</span>' : ({ pendiente: '<span class="pill w">Pendiente</span>', parcial: '<span class="pill w">Pago parcial</span>', pagada: '<span class="pill">Pagada</span>', anulada: '<span class="pill b">Anulada</span>', registrada: '<span class="pill">Registrada</span>' }[e] || esc(e));

function formCompra() {
  const sucDef = S.suc || S.sucursales[0]?.id;
  const md = modal('Registrar compra o gasto (606)', `
    ${datalistCuentas('dlGasto', c => ['activo', 'costo', 'gasto'].includes(c.tipo))}
    <datalist id="dlSup">${S.suplidores.filter(s => s.activo).map(s => `<option value="${esc(s.rnc_cedula + ' — ' + s.nombre)}">`).join('')}</datalist>
    <div class="g3">
      <div class="f" style="grid-column:span 2"><label for="cSup">Suplidor (RNC o nombre)</label><input id="cSup" list="dlSup" autocomplete="off" placeholder="Escriba para buscar…"><div class="hint" id="hSup"><a href="#" id="nuevoSup">+ Crear suplidor nuevo</a></div></div>
      <div class="f"><label for="cSuc">Sucursal</label><select id="cSuc">${S.sucursales.map(s => `<option value="${s.id}" ${s.id === sucDef ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select></div>
    </div>
    <div class="g4">
      <div class="f"><label for="cNcf">NCF / e-NCF</label><input id="cNcf" autocomplete="off" style="text-transform:uppercase"><div class="hint" id="hNcf"></div></div>
      <div class="f" id="wMod" style="display:none"><label for="cMod">NCF que modifica</label><input id="cMod" style="text-transform:uppercase"></div>
      <div class="f"><label for="cFecha">Fecha del comprobante</label><input id="cFecha" type="date" value="${hoy()}"></div>
      <div class="f"><label for="cVence">Vence (opcional)</label><input id="cVence" type="date"></div>
    </div>
    <div class="g2">
      <div class="f"><label for="cTipo">Tipo de bienes y servicios (606)</label><select id="cTipo">${opts(TIPOS_606, 9)}</select></div>
      <div class="f"><label for="cCta">Cuenta contable del gasto o compra</label><input id="cCta" list="dlGasto" autocomplete="off"><div class="hint" id="hCta">Vacío = la del suplidor, o Inventario de mercancía.</div></div>
    </div>
    <div class="g4">
      <div class="f"><label for="cBien">Monto en bienes</label><input id="cBien" class="n" inputmode="decimal" value="0.00"></div>
      <div class="f"><label for="cServ">Monto en servicios</label><input id="cServ" class="n" inputmode="decimal" value="0.00"></div>
      <div class="f"><label for="cItbis">ITBIS facturado <a href="#" id="c18">18%</a></label><input id="cItbis" class="n" inputmode="decimal" value="0.00"></div>
      <div class="f"><label for="cFp">Forma de pago</label><select id="cFp">${opts(FORMAS_PAGO, 4)}</select></div>
    </div>
    <div class="g4"><div class="f"><label for="cMon">Moneda de la factura</label><select id="cMon"><option>DOP</option><option>USD</option><option>EUR</option></select></div>
      <div class="f" id="wTc" style="display:none"><label for="cTc">Tasa de cambio</label><input id="cTc" class="n tc" inputmode="decimal"></div>
      <div class="f" id="wTcH" style="display:none;grid-column:span 2"><div class="note" style="margin:22px 0 0">Escriba los montos en la moneda de la factura. El sistema los convierte a pesos para el 606 y la contabilidad, y guarda la deuda en la moneda original.</div></div></div>
    <div class="card" style="margin:4px 0 12px;padding:14px">
      <div class="g3">
        <div class="f"><label class="chk"><input type="checkbox" id="cMixto"> Uso mixto: ITBIS sujeto a proporcionalidad (Art. 349)</label><div class="hint">Marque en gastos comunes (luz, alquiler, mantenimiento) porque la farmacia vende exento y gravado.</div></div>
        <div class="f"><label for="cCosto">ITBIS llevado al costo</label><input id="cCosto" class="n" inputmode="decimal" value="0.00"><div class="hint">ITBIS no deducible (ej. de compras de medicamentos exentos si lo cobraron).</div></div>
        <div class="f"><label for="cOtros">ISC / otros impuestos / propina</label><div class="g3"><input id="cIsc" class="n" title="ISC" value="0.00"><input id="cOtrosI" class="n" title="Otros impuestos" value="0.00"><input id="cProp" class="n" title="Propina legal 10%" value="0.00"></div></div>
      </div>
      <h3 style="margin:6px 0 8px;font-size:14px">Retenciones</h3>
      <div class="g4">
        <div class="f"><label for="cSrvPF">Tipo de servicio</label><select id="cSrvPF"><option value="">No aplica</option><option value="prof">Honorarios profesionales</option><option value="alq">Alquiler</option><option value="otro">Otros servicios</option></select></div>
        <div class="f"><label for="cRitbis">ITBIS retenido</label><input id="cRitbis" class="n" value="0.00"></div>
        <div class="f"><label for="cTret">Tipo retención ISR</label><select id="cTret"><option value="">—</option>${opts(RET_ISR)}</select></div>
        <div class="f"><label for="cRisr">ISR retenido</label><input id="cRisr" class="n" value="0.00"></div>
      </div>
      <div id="hRet" class="note" style="margin:0">Elija el suplidor y el NCF para ver la regla de retención que aplica.</div>
    </div>
    <div class="f"><label for="cDesc">Descripción</label><input id="cDesc" maxlength="200"></div>
    <div class="sum"><span>Total factura</span><b id="tTot">0.00</b><span>− Retenciones</span><b id="tRet">0.00</b><span>Neto a pagar al suplidor</span><b id="tNeto">0.00</b><span>ITBIS por adelantar</span><b id="tAdel">0.00</b></div>
  `, '<button class="btn p" id="cGuardar">Registrar y contabilizar</button>');

  const sup = () => { const v = $('#cSup').value; const r = v.split(' — ')[0].trim(); return S.suplidores.find(s => s.rnc_cedula === r) || S.suplidores.find(s => s.nombre.toLowerCase() === v.toLowerCase()); };
  const reglas = () => {
    const s = sup(), n = ncfInfo($('#cNcf').value), serv = num($('#cServ').value), it = num($('#cItbis').value), tipo = $('#cSrvPF').value;
    const fe = $('#cFecha').value, tA = tasa('isr_ret_alquiler_pf', fe), tH = tasa('isr_ret_servicios_pf', fe), t2 = tasa('isr_ret_presunta', fe), t30 = tasa('itbis_ret_pj_servicios', fe);
    const box = $('#hRet');
    if (!s || !n.ok) { box.className = 'note'; box.textContent = 'Elija el suplidor y el NCF para ver la regla de retención que aplica.'; return; }
    let txt = '', rIt = 0, rIsr = 0, tRet = '';
    if (s.tipo_id === 2) { // persona física
      if (serv > 0 || tipo) {
        rIt = it; txt = 'Persona física que presta servicios: se retiene el 100% del ITBIS (Norma 02-05). ';
        if (tipo === 'alq') { rIsr = r2(serv * tA); tRet = '1'; txt += `Alquiler: retener ${pct(tA)} de ISR (Art. 309; Ley 30-26 desde 1/7/2026).`; }
        else if (tipo === 'otro') { rIsr = r2(serv * t2); tRet = '4'; txt += `Otros servicios no profesionales: retener ${pct(t2)} de ISR (Norma 07-2007).`; }
        else { rIsr = r2(serv * tH); tRet = '2'; txt += `Honorarios profesionales: retener ${pct(tH)} de ISR (Art. 309; Ley 30-26 desde 1/7/2026).`; }
      } else txt = 'Persona física vendiendo bienes: normalmente no lleva retención.';
    } else { // persona jurídica
      if (n.e) txt = 'Empresa emisora electrónica facturando con e-CF: NO se retiene ITBIS (Norma General 02-2026, vigente desde 16/09/2026). Las retenciones de ISR que correspondan siguen igual.';
      else if (tipo === 'prof') { rIt = r2(it * t30); txt = 'Empresa con NCF tradicional por servicios profesionales liberales: retener 30% del ITBIS (Norma 02-05).'; }
      else txt = 'Empresa: por regla general no se retiene ISR. Si son servicios profesionales con NCF tradicional (serie B), elija "Honorarios profesionales" para retener 30% del ITBIS.';
    }
    box.className = 'note' + (rIt || rIsr ? ' w' : '');
    box.innerHTML = esc(txt) + ((rIt || rIsr) ? ` <a href="#" id="aplRet">Aplicar: ITBIS ${m(rIt)} · ISR ${m(rIsr)}</a>` : '');
    $('#aplRet')?.addEventListener('click', ev => { ev.preventDefault(); $('#cRitbis').value = m(rIt); $('#cRisr').value = m(rIsr); $('#cTret').value = tRet; totales(); });
  };
  const totales = () => {
    const t = num($('#cBien').value) + num($('#cServ').value) + num($('#cItbis').value) + num($('#cIsc').value) + num($('#cOtrosI').value) + num($('#cProp').value);
    const ret = num($('#cRitbis').value) + num($('#cRisr').value);
    $('#tTot').textContent = m(t); $('#tRet').textContent = m(ret); $('#tNeto').textContent = m(t - ret);
    $('#tAdel').textContent = m(num($('#cItbis').value) - num($('#cCosto').value));
  };
  const chNcf = () => {
    const n = ncfInfo($('#cNcf').value), h = $('#hNcf');
    $('#wMod').style.display = n.nc ? '' : 'none';
    if (!$('#cNcf').value.trim()) { h.className = 'hint'; h.textContent = ''; }
    else if (!n.ok) { h.className = 'hint b'; h.textContent = 'Formato no válido'; }
    else if (['02', '32'].includes(n.tipo)) { h.className = 'hint w'; h.textContent = n.nombre + ': no sustenta costo ni crédito de ITBIS. Pida factura de crédito fiscal.'; }
    else { h.className = 'hint ok'; h.textContent = n.nombre + (n.e ? ' (electrónico)' : ''); }
    reglas();
  };
  const chSup = () => {
    const s = sup();
    if (s) {
      $('#hSup').innerHTML = `${s.tipo_id === 2 ? 'Persona física' : 'Persona jurídica'}${s.es_emisor_electronico ? ' · emisor electrónico' : ''} · crédito ${s.dias_credito} días`;
      if (s.cuenta_gasto_id && !$('#cCta').value) $('#cCta').value = cuentaTxt(cuentaPorId(s.cuenta_gasto_id));
      if (!$('#cVence').value || $('#cVence').dataset.auto) venceAuto();
    }
    reglas();
  };
  const venceAuto = () => { const s = sup(); if (!s || !$('#cFecha').value) return; const v = new Date($('#cFecha').value + 'T12:00'); v.setDate(v.getDate() + (s.dias_credito || 0));
    $('#cVence').value = `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`; $('#cVence').dataset.auto = 1; };
  $('#cFecha').addEventListener('change', () => { if (!$('#cVence').value || $('#cVence').dataset.auto) venceAuto(); });
  $('#cVence').addEventListener('change', () => delete $('#cVence').dataset.auto);
  $('#cSup').addEventListener('change', chSup); $('#cNcf').addEventListener('input', chNcf);
  $('#cSrvPF').onchange = reglas; $('#cFecha').addEventListener('change', reglas);
  const chMon = () => { const mo = $('#cMon').value, ext = mo !== 'DOP'; $('#wTc').style.display = $('#wTcH').style.display = ext ? '' : 'none';
    if (ext && !num($('#cTc').value)) $('#cTc').value = tasaCambio(mo, $('#cFecha').value) || ''; };
  $('#cMon').onchange = chMon;
  $('#nuevoSup').onclick = ev => { ev.preventDefault(); formSuplidor(null, s => { formCompra(); setTimeout(() => { $('#cSup').value = s.rnc_cedula + ' — ' + s.nombre; chSup(); }, 50); }); };
  $('#c18').onclick = ev => { ev.preventDefault(); $('#cItbis').value = m((num($('#cBien').value) + num($('#cServ').value)) * ITBIS); totales(); reglas(); };
  $$('input.n', md).forEach(i => { i.addEventListener('input', totales); i.addEventListener('blur', () => { i.value = m(num(i.value)); totales(); }); });
  $('#cServ').addEventListener('input', reglas); $('#cItbis').addEventListener('input', reglas);
  $('#cTipo').onchange = () => { if (['1', '2', '3'].includes($('#cTipo').value) && !$('#cCta').value) $('#hCta').textContent = 'Recuerde elegir la cuenta de gasto (6xxx).'; };

  $('#cGuardar').onclick = async () => {
    const s = sup(), n = ncfInfo($('#cNcf').value);
    if (!s) return toast('Elija un suplidor de la lista (o créelo).', 'e');
    if (!n.ok) return toast('Revise el NCF.', 'e');
    if (n.nc && !ncfInfo($('#cMod').value).ok) return toast('Indique el NCF de la factura que modifica la nota de crédito.', 'e');
    const cta = $('#cCta').value.trim() ? cuentaDeTexto($('#cCta').value) : null;
    if ($('#cCta').value.trim() && !cta) return toast('La cuenta contable no existe. Elíjala de la lista.', 'e');
    const it = num($('#cItbis').value), costo = num($('#cCosto').value);
    const p = {
      suplidor_id: s.id, sucursal_id: +$('#cSuc').value, ncf: n.n, ncf_modificado: n.nc ? $('#cMod').value.trim().toUpperCase() : null,
      tipo_bienes_servicios: +$('#cTipo').value, fecha_comprobante: $('#cFecha').value, fecha_vencimiento: $('#cVence').value || null,
      cuenta_gasto_id: cta?.id || null, monto_bienes: num($('#cBien').value), monto_servicios: num($('#cServ').value),
      itbis_facturado: it, itbis_llevado_costo: costo, itbis_proporcionalidad: $('#cMixto').checked ? r2(it - costo) : 0,
      itbis_retenido: num($('#cRitbis').value), isr_retenido: num($('#cRisr').value), tipo_retencion_isr: $('#cTret').value ? +$('#cTret').value : null,
      isc: num($('#cIsc').value), otros_impuestos: num($('#cOtrosI').value), propina_legal: num($('#cProp').value),
      forma_pago: +$('#cFp').value, descripcion: $('#cDesc').value.trim() || null, moneda: $('#cMon').value, tasa_cambio: 1,
    };
    if (p.moneda !== 'DOP') {
      const tc = parseFloat(String($('#cTc').value).replace(/,/g, '')); if (!(tc > 0)) return toast('Indique la tasa de cambio.', 'e');
      p.tasa_cambio = tc; for (const k of ['monto_bienes', 'monto_servicios', 'itbis_facturado', 'itbis_llevado_costo', 'itbis_proporcionalidad', 'itbis_retenido', 'isr_retenido', 'isc', 'otros_impuestos', 'propina_legal']) p[k] = r2(p[k] * tc);
    }
    if (p.monto_bienes + p.monto_servicios <= 0) return toast('Indique el monto en bienes o servicios.', 'e');
    if (p.isr_retenido > 0 && !p.tipo_retencion_isr) return toast('Indique el tipo de retención de ISR.', 'e');
    $('#cGuardar').disabled = true;
    try { await rpc('registrar_compra', { p }); toast('Compra registrada y contabilizada.'); cerrarModal(); render(); }
    catch (e) { err(e); $('#cGuardar').disabled = false; }
  };
  totales();
}

// ================= SUPLIDORES Y CLIENTES =================
VISTAS.terceros = async main => {
  await cargarMaestros();
  main.innerHTML = `<div class="tabs"><button data-t="s" class="on">Suplidores</button><button data-t="c">Clientes (ARS, empresas, Estado)</button></div><div id="tt"></div>`;
  const tab = t => {
    $$('.tabs button', main).forEach(b => b.classList.toggle('on', b.dataset.t === t));
    const lista = t === 's' ? S.suplidores : S.clientes;
    $('#tt').innerHTML = `<div class="tool"><input type="search" id="bT" placeholder="Buscar nombre o RNC"><span class="sp"></span>${puedeEscribir() ? `<button class="btn p" id="nT">+ ${t === 's' ? 'Nuevo suplidor' : 'Nuevo cliente'}</button>` : ''}</div><div id="lT"></div>`;
    const pinta = f => {
      f = (f || '').toLowerCase(); const rows = lista.filter(x => !f || (x.nombre + ' ' + (x.rnc_cedula || '')).toLowerCase().includes(f));
      $('#lT').innerHTML = rows.length ? `<div class="tbl"><table class="stack"><thead><tr><th>RNC / Cédula</th><th>Nombre</th>${t === 's' ? '<th>Tipo</th><th>Crédito</th><th>Cuenta por defecto</th>' : '<th>Tipo</th>'}<th>Estado</th><th></th></tr></thead><tbody>
        ${rows.map(x => `<tr><td>${esc(x.rnc_cedula)}</td><td>${esc(x.nombre)}</td>${t === 's' ? `<td>${x.tipo_id === 2 ? 'Persona física' : 'Empresa'}${x.es_emisor_electronico ? ' <span class="pill">e-CF</span>' : ''}</td><td>${x.dias_credito} días</td><td>${esc(cuentaTxt(cuentaPorId(x.cuenta_gasto_id)))}</td>` : `<td>${x.es_ars ? '<span class="pill">ARS</span>' : 'Cliente'}</td>`}
        <td>${x.activo ? '<span class="pill">Activo</span>' : '<span class="pill g">Inactivo</span>'}</td><td>${puedeEscribir() ? `<button class="btn s" data-e="${x.id}">Editar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hay registros todavía.</div>';
      $$('[data-e]', main).forEach(b => b.onclick = () => (t === 's' ? formSuplidor : formCliente)(lista.find(x => x.id === +b.dataset.e), () => render()));
    };
    pinta(); $('#bT').oninput = e => pinta(e.target.value);
    $('#nT')?.addEventListener('click', () => (t === 's' ? formSuplidor : formCliente)(null, () => render()));
  };
  $$('.tabs button', main).forEach(b => b.onclick = () => tab(b.dataset.t)); tab('s');
};
function formSuplidor(s, alGuardar) {
  const md = modal(s ? 'Editar suplidor' : 'Nuevo suplidor', `${datalistCuentas('dlG2', c => ['activo', 'costo', 'gasto'].includes(c.tipo))}${datalistCuentas('dlCxp', c => c.tipo === 'pasivo')}
    <div class="g2"><div class="f"><label for="sRnc">RNC (9 dígitos) o cédula (11 dígitos)</label><input id="sRnc" inputmode="numeric" value="${esc(s?.rnc_cedula)}"><div class="hint" id="hRnc"></div></div>
    <div class="f"><label for="sNom">Nombre o razón social</label><input id="sNom" value="${esc(s?.nombre)}"></div></div>
    <div class="g3"><div class="f"><label for="sTel">Teléfono</label><input id="sTel" value="${esc(s?.telefono)}"></div>
    <div class="f"><label for="sMail">Correo</label><input id="sMail" type="email" value="${esc(s?.correo)}"></div>
    <div class="f"><label for="sDias">Días de crédito</label><input id="sDias" type="number" min="0" value="${s?.dias_credito ?? 30}"></div></div>
    <div class="g2"><div class="f"><label for="sCta">Cuenta de gasto/compra por defecto</label><input id="sCta" list="dlG2" value="${esc(cuentaTxt(cuentaPorId(s?.cuenta_gasto_id)))}"><div class="hint">Ej. 1201 Inventario para droguerías; 6002-05 para la luz.</div></div>
    <div class="f"><label for="sCxp">Cuenta por pagar (solo si no es la general)</label><input id="sCxp" list="dlCxp" value="${esc(cuentaTxt(cuentaPorId(s?.cuenta_cxp_id)))}"><div class="hint">Ej. 2755 para Almacenes Gurabo (relacionada).</div></div></div>
    <label class="chk f"><input type="checkbox" id="sEcf" ${s?.es_emisor_electronico ? 'checked' : ''}> Es emisor electrónico (factura con e-CF)</label>
    <div class="g2"><label class="chk f"><input type="checkbox" id="sRel" ${s?.es_relacionada ? 'checked' : ''}> Parte relacionada (DIOR)</label><div class="f"><input id="sRelT" placeholder="Tipo de vínculo (ej. mismo accionista)" value="${esc(s?.relacion)}"></div></div>
    ${s ? `<label class="chk f"><input type="checkbox" id="sAct" ${s.activo ? 'checked' : ''}> Activo</label>` : ''}`,
    '<button class="btn p" id="sOk">Guardar</button>', { sm: 0 });
  const chk = () => { const r = $('#sRnc').value.replace(/\D/g, ''); const h = $('#hRnc');
    if (!r) h.textContent = ''; else if (r.length !== 9 && r.length !== 11) { h.className = 'hint b'; h.textContent = 'Debe tener 9 u 11 dígitos'; }
    else if (!docValido(r)) { h.className = 'hint w'; h.textContent = 'El dígito verificador no coincide; revise el número.'; }
    else { h.className = 'hint ok'; h.textContent = r.length === 9 ? 'RNC válido (empresa)' : 'Cédula válida (persona física)'; } };
  $('#sRnc').oninput = chk; chk();
  $('#sOk').onclick = async () => {
    const r = $('#sRnc').value.replace(/\D/g, '');
    const g = $('#sCta').value.trim() ? cuentaDeTexto($('#sCta').value) : null, x = $('#sCxp').value.trim() ? cuentaDeTexto($('#sCxp').value) : null;
    if ($('#sCta').value.trim() && !g) return toast('Cuenta de gasto no válida', 'e');
    if ($('#sCxp').value.trim() && !x) return toast('Cuenta por pagar no válida', 'e');
    if (!$('#sNom').value.trim()) return toast('Indique el nombre', 'e');
    const p = { rnc_cedula: r, tipo_id: r.length === 11 ? 2 : 1, nombre: $('#sNom').value.trim(), telefono: $('#sTel').value.trim() || null, correo: $('#sMail').value.trim() || null,
      dias_credito: +$('#sDias').value || 0, cuenta_gasto_id: g?.id || null, cuenta_cxp_id: x?.id || null, es_emisor_electronico: $('#sEcf').checked, es_relacionada: $('#sRel').checked, relacion: $('#sRelT').value.trim() || null };
    if (s) p.activo = $('#sAct').checked;
    try {
      const row = s ? (await q(sb.from('suplidores').update(p).eq('id', s.id).select()))[0] : (await q(sb.from('suplidores').insert(p).select()))[0];
      await cargarMaestros(); cerrarModal(); toast('Suplidor guardado.'); alGuardar?.(row);
    } catch (e) { err(e); }
  };
}
function formCliente(c, alGuardar) {
  modal(c ? 'Editar cliente' : 'Nuevo cliente', `<div class="g2"><div class="f"><label for="kRnc">RNC o cédula</label><input id="kRnc" inputmode="numeric" value="${esc(c?.rnc_cedula)}"></div>
    <div class="f"><label for="kNom">Nombre</label><input id="kNom" value="${esc(c?.nombre)}"></div></div>
    <label class="chk f"><input type="checkbox" id="kArs" ${c?.es_ars ? 'checked' : ''}> Es una ARS (las ventas a crédito van a Cuentas por cobrar ARS)</label>
    <div class="g2"><div class="f"><label for="kDias">Días de crédito</label><input id="kDias" type="number" min="0" value="${c?.dias_credito ?? 30}"></div><div class="f"><label class="chk" style="margin-top:24px"><input type="checkbox" id="kRel" ${c?.es_relacionada ? 'checked' : ''}> Parte relacionada</label></div></div>
    ${c ? `<label class="chk f"><input type="checkbox" id="kAct" ${c.activo ? 'checked' : ''}> Activo</label>` : ''}`, '<button class="btn p" id="kOk">Guardar</button>', { sm: 1 });
  $('#kOk').onclick = async () => {
    const r = $('#kRnc').value.replace(/\D/g, '') || null;
    if (r && r.length !== 9 && r.length !== 11) return toast('RNC de 9 o cédula de 11 dígitos', 'e');
    if (!$('#kNom').value.trim()) return toast('Indique el nombre', 'e');
    const p = { rnc_cedula: r, tipo_id: r ? (r.length === 11 ? 2 : 1) : null, nombre: $('#kNom').value.trim(), es_ars: $('#kArs').checked, dias_credito: +$('#kDias').value || 0, es_relacionada: $('#kRel').checked };
    if (c) p.activo = $('#kAct').checked;
    try { const row = c ? (await q(sb.from('clientes').update(p).eq('id', c.id).select()))[0] : (await q(sb.from('clientes').insert(p).select()))[0];
      await cargarMaestros(); cerrarModal(); toast('Cliente guardado.'); alGuardar?.(row); } catch (e) { err(e); }
  };
}

// ================= CUENTAS POR PAGAR =================
VISTAS.cxp = async main => {
  const data = await q(filtroSuc(sb.from('v_cxp_pendientes').select('*')).order('vence'));
  const tramo = d => d <= 0 ? 'Al día' : d <= 30 ? '1–30' : d <= 60 ? '31–60' : d <= 90 ? '61–90' : 'Más de 90';
  const tramos = ['Al día', '1–30', '31–60', '61–90', 'Más de 90'];
  const sum = Object.fromEntries(tramos.map(t => [t, 0])); data.forEach(c => sum[tramo(c.dias_vencida)] += +c.saldo);
  const total = data.reduce((a, c) => a + +c.saldo, 0);
  main.innerHTML = `<div class="kpis">${tramos.map(t => `<div class="kpi ${t === 'Al día' ? '' : ''}"><span>${t === 'Al día' ? 'Por vencer' : 'Vencido ' + t + ' días'}</span><b>${m(sum[t])}</b></div>`).join('')}<div class="kpi main"><span>Total por pagar</span><b>${m(total)}</b></div></div>
    <div class="tool"><input type="search" id="bC" placeholder="Buscar suplidor o NCF"><span class="sp"></span><button class="btn" id="xC">Exportar CSV</button></div><div id="lC"></div>
    <p class="muted" style="font-size:13px">Incluye todas las fechas (no solo el mes elegido). Las notas de crédito del suplidor ya están descontadas.</p>`;
  const pinta = f => {
    f = (f || '').toLowerCase(); const rows = data.filter(c => !f || (c.suplidor + ' ' + c.ncf + ' ' + c.rnc_cedula).toLowerCase().includes(f));
    $('#lC').innerHTML = rows.length ? `<div class="tbl"><table class="stack"><thead><tr><th>Suplidor</th><th>NCF</th><th>Fecha</th><th>Vence</th><th>Antigüedad</th><th class="n">Neto</th><th class="n">Pagado</th><th class="n">Saldo</th><th></th></tr></thead><tbody>
      ${rows.map(c => `<tr><td>${esc(c.suplidor)}</td><td>${esc(c.ncf)}</td><td>${fdate(c.fecha_comprobante)}</td><td>${fdate(c.vence)}</td><td>${c.dias_vencida > 0 ? `<span class="pill ${c.dias_vencida > 30 ? 'b' : 'w'}">${c.dias_vencida} días</span>` : '<span class="pill">Al día</span>'}</td>
        <td class="n">${m(c.monto_neto)}</td><td class="n">${m(c.pagado)}</td><td class="n"><b>${m(c.saldo)}</b>${c.moneda && c.moneda !== 'DOP' ? `<div class="hint">${esc(c.moneda)} ${m(c.saldo_moneda)}</div>` : ''}</td><td>${puedeEscribir() ? `<button class="btn s p" data-p="${c.compra_id}">Pagar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hay facturas pendientes de pago.</div>';
    $$('[data-p]', main).forEach(b => b.onclick = () => formPago(data.find(c => c.compra_id === +b.dataset.p)));
  };
  pinta(); $('#bC').oninput = e => pinta(e.target.value);
  $('#xC').onclick = () => descargar(`cxp_${hoy()}.csv`, csv([['Suplidor', 'RNC', 'NCF', 'Fecha', 'Vence', 'Dias vencida', 'Neto', 'Pagado', 'Saldo'], ...data.map(c => [c.suplidor, c.rnc_cedula, c.ncf, c.fecha_comprobante, c.vence, c.dias_vencida, c.monto_neto, c.pagado, c.saldo])]));
};
function formPago(c) {
  if (!S.bancos.filter(b => b.activa).length) return toast('Primero registre una cuenta bancaria o caja en "Bancos y caja".', 'e');
  const ext = c.moneda && c.moneda !== 'DOP';
  modal('Registrar pago a suplidor', `<p><b>${esc(c.suplidor)}</b> · ${esc(c.ncf)} · saldo RD$ ${m(c.saldo)}${ext ? ` · <b>${esc(c.moneda)} ${m(c.saldo_moneda)}</b> (tasa factura ${c.tasa_cambio})` : ''}</p>
    <div class="g2"><div class="f"><label for="pBco">Pagado desde</label><select id="pBco">${S.bancos.filter(b => b.activa).map(b => `<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></div>
    <div class="f"><label for="pFec">Fecha</label><input id="pFec" type="date" value="${hoy()}"></div>
    <div class="f"><label for="pMon" id="lpMon">Monto</label><input id="pMon" class="n" value="${m(ext ? c.saldo_moneda : c.saldo)}"></div>
    <div class="f"><label for="pMet">Método</label><select id="pMet"><option value="transferencia">Transferencia</option><option value="cheque">Cheque</option><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option></select></div>
    <div class="f" id="wpTc"><label for="pTc">Tasa de cambio del pago</label><input id="pTc" class="n"></div></div>
    <div class="f"><label for="pRef">Referencia (núm. de cheque o transferencia)</label><input id="pRef"></div>
    <label class="chk f"><input type="checkbox" id="pItf" checked> Registrar el impuesto de <span id="pItfT"></span> a cheques y transferencias (lo descuenta el banco)</label>
    <div class="note">Pagos en efectivo de más de RD$ 50,000 pueden no ser aceptados como gasto deducible por la DGII: prefiera transferencia o cheque.</div>`,
    '<button class="btn p" id="pOk">Registrar pago</button>', { sm: 1 });
  const banco = () => S.bancos.find(b => b.id === +$('#pBco').value);
  const upd = () => { const b = banco(), mon = ext ? c.moneda : (b.moneda !== 'DOP' ? b.moneda : null);
    $('#wpTc').style.display = mon ? '' : 'none'; $('#lpMon').textContent = mon ? `Monto en ${mon}` : 'Monto';
    if (mon && !num($('#pTc').value)) $('#pTc').value = tasaCambio(mon, $('#pFec').value) || '';
    const ap = b.tipo === 'banco' && ['cheque', 'transferencia'].includes($('#pMet').value); $('#pItf').checked = ap; $('#pItf').disabled = !ap;
    $('#pItfT').textContent = pct(tasa('itf', $('#pFec').value)); };
  $('#pBco').onchange = upd; $('#pMet').onchange = upd; $('#pFec').onchange = upd; upd();
  $('#pOk').onclick = async () => {
    const monto = num($('#pMon').value); if (monto <= 0) return toast('Monto inválido', 'e');
    const mon = $('#wpTc').style.display !== 'none', tc = parseFloat(String($('#pTc').value).replace(/,/g, ''));
    if (mon && !(tc > 0)) return toast('Indique la tasa de cambio.', 'e');
    $('#pOk').disabled = true;
    try { await rpc('registrar_pago', { p_compra: c.compra_id, p_cuenta_bancaria: +$('#pBco').value, p_fecha: $('#pFec').value, p_monto: mon ? r2(monto * tc) : monto, p_metodo: $('#pMet').value, p_referencia: $('#pRef').value,
        p_monto_moneda: mon ? monto : null, p_tasa: mon ? tc : null, p_itf: $('#pItf').checked });
      toast('Pago registrado.'); cerrarModal(); render(); } catch (e) { err(e); $('#pOk').disabled = false; }
  };
}

// ================= VENTAS =================
VISTAS.ventas = async main => {
  const data = await q(filtroSuc(sb.from('ventas').select('*, clientes(nombre,rnc_cedula)').gte('fecha_comprobante', ini()).lte('fecha_comprobante', fin())).order('fecha_comprobante', { ascending: false }).order('id', { ascending: false }));
  const ok = data.filter(v => v.estado !== 'anulada'); const sg = v => v.es_nota_credito ? -1 : 1;
  const t = ok.reduce((a, v) => { a.ex += sg(v) * v.monto_exento; a.gr += sg(v) * v.monto_gravado; a.it += sg(v) * v.itbis_facturado; return a; }, { ex: 0, gr: 0, it: 0 });
  main.innerHTML = `<div class="kpis"><div class="kpi main"><span>Ventas netas (sin ITBIS)</span><b>${m(t.ex + t.gr)}</b></div><div class="kpi"><span>Exentas (medicamentos)</span><b>${m(t.ex)}</b></div><div class="kpi"><span>Gravadas</span><b>${m(t.gr)}</b></div><div class="kpi"><span>ITBIS facturado</span><b>${m(t.it)}</b></div></div>
    <div class="tool"><span class="muted">Registre el cierre diario de cPOS por sucursal y, aparte, cada factura E31 a empresas o ARS.</span><span class="sp"></span>${puedeEscribir() ? '<button class="btn p" id="nV">+ Registrar venta</button>' : ''}<button class="btn" id="xV">Libro de ventas (CSV)</button></div>
    <div id="lV"></div>`;
  $('#lV').innerHTML = data.length ? `<div class="tbl"><table class="stack"><thead><tr><th>Fecha</th><th>Suc.</th><th>Comprobante</th><th>Cliente</th><th class="n">Exento</th><th class="n">Gravado</th><th class="n">ITBIS</th><th class="n">Total</th><th>Estado</th><th></th></tr></thead><tbody>
    ${data.map(v => { const n = ncfInfo(v.ncf); return `<tr><td>${fdate(v.fecha_comprobante)}</td><td>${sucNombre(v.sucursal_id)}</td><td>${v.ncf ? esc(v.ncf) + `<div class="hint">${esc(n.nombre || '')}</div>` : '<span class="muted">Resumen consumo</span>'}</td><td>${esc(v.clientes?.nombre || 'Consumidor final')}</td>
      <td class="n">${m(sg(v) * v.monto_exento)}</td><td class="n">${m(sg(v) * v.monto_gravado)}</td><td class="n">${m(sg(v) * v.itbis_facturado)}</td><td class="n"><b>${m(sg(v) * (+v.monto_facturado + +v.itbis_facturado))}</b></td>
      <td>${v.estado === 'anulada' ? '<span class="pill b">Anulada</span>' : v.es_nota_credito ? '<span class="pill g">Nota de crédito</span>' : '<span class="pill">Registrada</span>'}</td>
      <td><button class="btn s" data-as="${v.asiento_id}">Asiento</button> ${v.estado !== 'anulada' && puedeEscribir() ? `<button class="btn s d" data-an="${v.asiento_id}">Anular</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">No hay ventas registradas en este período.</div>';
  accionesAsiento($('#lV'));
  $('#nV')?.addEventListener('click', formVenta);
  $('#xV').onclick = () => descargar(`libro_ventas_${S.anio}${pad(S.mes)}.csv`, csv([['Fecha', 'Sucursal', 'RNC/Cedula', 'Cliente', 'NCF', 'NCF modificado', 'Tipo ingreso', 'Exento', 'Gravado', 'ITBIS', 'ITBIS retenido terceros', 'ISR retenido terceros', 'Efectivo', 'Cheque/Transf.', 'Tarjeta', 'Credito', 'Bonos', 'Permuta', 'Otras', 'Estado'],
    ...data.map(v => [v.fecha_comprobante, sucNombre(v.sucursal_id), v.clientes?.rnc_cedula || '', v.clientes?.nombre || 'Consumidor final', v.ncf || '', v.ncf_modificado || '', v.tipo_ingreso, sg(v) * v.monto_exento, sg(v) * v.monto_gravado, sg(v) * v.itbis_facturado, v.itbis_retenido_terceros, v.isr_retenido_terceros, v.efectivo, v.cheque_transferencia, v.tarjeta, v.venta_credito, v.bonos, v.permuta, v.otras_formas, v.estado])]));
};
function formVenta() {
  const sucDef = S.suc || S.sucursales[0]?.id;
  const md = modal('Registrar venta', `
    <datalist id="dlCli">${S.clientes.filter(c => c.activo).map(c => `<option value="${esc((c.rnc_cedula || '') + ' — ' + c.nombre)}">`).join('')}</datalist>
    <div class="g3"><div class="f"><label for="vTipo">Tipo</label><select id="vTipo">
      <option value="resumen">Cierre diario consumo (E32 / cPOS)</option><option value="31">Factura de crédito fiscal (E31)</option><option value="45">Gubernamental (E45)</option><option value="44">Regímenes especiales (E44)</option><option value="34">Nota de crédito (E34)</option></select></div>
      <div class="f"><label for="vSuc">Sucursal</label><select id="vSuc">${S.sucursales.map(s => `<option value="${s.id}" ${s.id === sucDef ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select></div>
      <div class="f"><label for="vFec">Fecha</label><input id="vFec" type="date" value="${hoy()}"></div></div>
    <div class="g3" id="wDoc" style="display:none"><div class="f" style="grid-column:span 2"><label for="vCli">Cliente</label><input id="vCli" list="dlCli" autocomplete="off"><div class="hint"><a href="#" id="nCli">+ Crear cliente</a></div></div>
      <div class="f"><label for="vNcf">e-NCF</label><input id="vNcf" style="text-transform:uppercase"><div class="hint" id="hVn"></div></div>
      <div class="f" id="wVmod" style="display:none"><label for="vMod">e-NCF que modifica</label><input id="vMod" style="text-transform:uppercase"></div></div>
    <div class="g3"><div class="f"><label for="vEx">Ventas exentas (medicamentos)</label><input id="vEx" class="n" value="0.00"></div>
      <div class="f"><label for="vGr">Ventas gravadas</label><input id="vGr" class="n" value="0.00"></div>
      <div class="f"><label for="vIt">ITBIS <a href="#" id="v18">18% de gravadas</a></label><input id="vIt" class="n" value="0.00"></div></div>
    <h3 style="font-size:14px;margin:4px 0 8px">Cobro</h3>
    <div class="g4"><div class="f"><label for="vEf">Efectivo</label><input id="vEf" class="n" value="0.00"></div><div class="f"><label for="vTa">Tarjeta</label><input id="vTa" class="n" value="0.00"></div>
      <div class="f"><label for="vCh">Cheque / transferencia</label><input id="vCh" class="n" value="0.00"></div><div class="f"><label for="vCr">A crédito</label><input id="vCr" class="n" value="0.00"></div></div>
    <div class="g4" id="wRet" style="display:none"><div class="f"><label for="vRit">ITBIS que nos retienen</label><input id="vRit" class="n" value="0.00"></div><div class="f"><label for="vRisr">ISR que nos retienen</label><input id="vRisr" class="n" value="0.00"></div>
      <div class="f"><label for="vFret">Fecha de la retención</label><input id="vFret" type="date"></div><div class="f"><label for="vTi">Tipo de ingreso</label><select id="vTi">${opts(TIPO_INGRESO, 1)}</select></div></div>
    <div class="note" id="vNota">El cierre diario es el total del día que reporta cPOS para la sucursal (todas las facturas de consumo E32).</div>
    <div class="sum"><span>Total venta</span><b id="vTot">0.00</b><span>Suma de cobros</span><b id="vCob">0.00</b><span>Diferencia</span><b id="vDif">0.00</b></div>
    <div class="f"><button class="btn s" id="vResto">Poner la diferencia en efectivo</button></div>`, '<button class="btn p" id="vOk">Registrar y contabilizar</button>');
  const tot = () => num($('#vEx').value) + num($('#vGr').value) + num($('#vIt').value);
  const cob = () => ['vEf', 'vTa', 'vCh', 'vCr'].reduce((a, i) => a + num($('#' + i).value), 0);
  const upd = () => { $('#vTot').textContent = m(tot()); $('#vCob').textContent = m(cob()); const d = r2(tot() - cob()); $('#vDif').textContent = m(d); $('#vDif').style.color = d ? 'var(--bad)' : ''; };
  const chTipo = () => {
    const t = $('#vTipo').value; $('#wDoc').style.display = t === 'resumen' ? 'none' : ''; $('#wVmod').style.display = t === '34' ? '' : 'none'; $('#wRet').style.display = ['31', '45', '44'].includes(t) ? '' : 'none';
    $('#vNota').innerHTML = { resumen: 'El cierre diario es el total del día que reporta cPOS para la sucursal (todas las facturas de consumo E32).', '31': 'Factura de crédito fiscal a una empresa o ARS. Si la ARS paga después, ponga el total en "A crédito".', '45': 'Venta al Estado: si Farma Jval factura con E45 y es emisor electrónico, la entidad no debe retenerle el 5% de ISR.', '44': 'Venta a entidades de regímenes especiales (zonas francas, ONG, etc.): normalmente exenta de ITBIS.', '34': 'Nota de crédito por devolución: escriba los montos en positivo; el sistema los resta de las ventas.' }[t];
  };
  $('#vTipo').onchange = chTipo;
  $('#v18').onclick = e => { e.preventDefault(); $('#vIt').value = m(num($('#vGr').value) * ITBIS); upd(); };
  $('#vResto').onclick = () => { $('#vEf').value = m(num($('#vEf').value) + tot() - cob()); upd(); };
  $('#vNcf').oninput = () => { const n = ncfInfo($('#vNcf').value), h = $('#hVn'); h.className = 'hint ' + (n.ok ? 'ok' : 'b'); h.textContent = $('#vNcf').value ? (n.ok ? n.nombre : 'Formato no válido') : ''; };
  $('#nCli').onclick = e => { e.preventDefault(); formCliente(null, () => toast('Cliente creado. Vuelva a abrir "Registrar venta".')); };
  $$('input.n', md).forEach(i => { i.addEventListener('input', upd); i.addEventListener('blur', () => { i.value = m(num(i.value)); upd(); }); });
  $('#vOk').onclick = async () => {
    const t = $('#vTipo').value; let cli = null, ncf = null, mod = null;
    if (t !== 'resumen') {
      const v = $('#vCli').value, r = v.split(' — ')[0].trim(); cli = S.clientes.find(c => c.rnc_cedula === r) || S.clientes.find(c => c.nombre.toLowerCase() === v.toLowerCase());
      if (!cli && t !== '34') return toast('Elija el cliente de la lista (o créelo).', 'e');
      const n = ncfInfo($('#vNcf').value); if (!n.ok) return toast('Revise el e-NCF.', 'e'); ncf = n.n;
      if (n.tipo !== t && !(t === '34' && n.tipo === '04')) return toast(`El e-NCF no corresponde al tipo elegido (${t}).`, 'e');
      if (t === '34') { if (!ncfInfo($('#vMod').value).ok) return toast('Indique el e-NCF que modifica.', 'e'); mod = $('#vMod').value.trim().toUpperCase(); }
    }
    if (tot() <= 0) return toast('Indique los montos de la venta.', 'e');
    if (Math.abs(tot() - cob()) > 0.009) return toast('Las formas de cobro deben sumar el total de la venta.', 'e');
    const p = { sucursal_id: +$('#vSuc').value, cliente_id: cli?.id || null, fecha_comprobante: $('#vFec').value, ncf, ncf_modificado: mod, tipo_ingreso: +$('#vTi').value || 1,
      monto_exento: num($('#vEx').value), monto_gravado: num($('#vGr').value), itbis_facturado: num($('#vIt').value),
      itbis_retenido_terceros: num($('#vRit').value), isr_retenido_terceros: num($('#vRisr').value), fecha_retencion: $('#vFret').value || null,
      efectivo: num($('#vEf').value), tarjeta: num($('#vTa').value), cheque_transferencia: num($('#vCh').value), venta_credito: num($('#vCr').value),
      descripcion: t === 'resumen' ? 'Cierre diario cPOS' : null };
    if ((p.itbis_retenido_terceros + p.isr_retenido_terceros) > p.venta_credito) return toast('Las retenciones solo aplican sobre la parte a crédito.', 'e');
    $('#vOk').disabled = true;
    try { await rpc('registrar_venta', { p }); toast('Venta registrada y contabilizada.'); cerrarModal(); render(); } catch (e) { err(e); $('#vOk').disabled = false; }
  };
  chTipo(); upd();
}

// ================= BANCOS Y CAJA =================
VISTAS.bancos = async main => {
  await cargarMaestros();
  const activas = S.bancos.filter(b => b.activa);
  const saldos = await Promise.all(activas.map(b => rpc('saldo_libros_banco', { p_cuenta_bancaria: b.id, p_corte: fin() })));
  main.innerHTML = `<div class="tool"><span class="muted">Saldos en libros al ${fdate(fin())}</span><span class="sp"></span>${esAdmin() ? '<button class="btn" id="nB">+ Cuenta bancaria o caja</button>' : ''}${puedeEscribir() && activas.length ? '<button class="btn p" id="nM">+ Movimiento</button>' : ''}</div>
    ${activas.length ? `<div class="kpis">${activas.map((b, i) => `<div class="kpi"><span>${esc(b.nombre)}${b.ultimos_digitos ? ' ··' + esc(b.ultimos_digitos) : ''}${b.moneda !== 'DOP' ? ' · ' + esc(b.moneda) + ' (en RD$)' : ''}</span><b>${m(saldos[i])}</b><span>${esc(cuentaTxt(cuentaPorId(b.cuenta_contable_id)))}</span></div>`).join('')}</div>` : '<div class="note w">Aún no hay cuentas bancarias registradas. La administradora debe crearlas (ej. "BHD 2001" ligada a la cuenta 1001-10).</div>'}
    <div class="tabs"><button class="on" data-t="m">Movimientos del mes</button><button data-t="c">Conciliación bancaria</button></div><div id="bt"></div>`;
  $('#nB')?.addEventListener('click', formBanco); $('#nM')?.addEventListener('click', formMovimiento);
  const tab = async t => {
    $$('.tabs button', main).forEach(b => b.classList.toggle('on', b.dataset.t === t));
    if (t === 'm') {
      const mv = await q(filtroSuc(sb.from('movimientos_bancarios').select('*').gte('fecha', ini()).lte('fecha', fin())).order('fecha', { ascending: false }));
      $('#bt').innerHTML = mv.length ? `<div class="tbl"><table class="stack"><thead><tr><th>Fecha</th><th>Cuenta</th><th>Tipo</th><th>Descripción</th><th>Referencia</th><th class="n">Monto</th><th></th></tr></thead><tbody>
        ${mv.map(x => `<tr><td>${fdate(x.fecha)}</td><td>${esc(S.bancos.find(b => b.id === x.cuenta_bancaria_id)?.nombre)}</td><td>${esc(x.tipo.replace(/_/g, ' '))}</td><td>${esc(x.descripcion)}</td><td>${esc(x.referencia)}</td><td class="n">${['deposito', 'transferencia_entrada', 'interes'].includes(x.tipo) ? '' : '-'}${m(x.monto)}</td><td><button class="btn s" data-as="${x.asiento_id}">Asiento</button></td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty">No hay depósitos, cargos ni transferencias registrados este mes. Los pagos a suplidores aparecen en el libro mayor del banco.</div>';
      accionesAsiento($('#bt'));
    } else {
      if (!activas.length) return $('#bt').innerHTML = '';
      $('#bt').innerHTML = `<div class="g3"><div class="f"><label for="kB">Cuenta</label><select id="kB">${activas.map(b => `<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></div>
        <div class="f"><label for="kSb">Saldo según estado del banco al ${fdate(fin())}</label><input id="kSb" class="n"></div><div class="f"><label>&nbsp;</label><button class="btn p" id="kG">Guardar conciliación</button></div></div><div id="kR"></div>`;
      const ver = async () => {
        const b = S.bancos.find(x => x.id === +$('#kB').value), cod = cuentaPorId(b.cuenta_contable_id).codigo;
        const [lib, conc, may] = await Promise.all([rpc('saldo_libros_banco', { p_cuenta_bancaria: b.id, p_corte: fin() }),
          q(sb.from('conciliaciones').select('*').eq('cuenta_bancaria_id', b.id).eq('anio', S.anio).eq('mes', S.mes).maybeSingle()),
          rpc('libro_mayor', { p_codigo: cod, p_desde: ini(), p_hasta: fin(), p_sucursal: null })]);
        if (conc) $('#kSb').value = m(conc.saldo_estado_banco);
        const dif = conc ? +conc.saldo_estado_banco - +lib : null;
        $('#kR').innerHTML = `<div class="kpis"><div class="kpi"><span>Saldo en libros</span><b>${m(lib)}</b></div><div class="kpi"><span>Saldo en banco</span><b>${conc ? m(conc.saldo_estado_banco) : '—'}</b></div><div class="kpi ${dif ? '' : 'main'}"><span>Diferencia</span><b>${dif === null ? '—' : m(dif)}</b></div></div>
          ${dif ? '<div class="note w">La diferencia normalmente son cheques en tránsito, depósitos en tránsito o cargos bancarios no registrados. Registre los cargos como "Movimiento" y vuelva a guardar.</div>' : ''}
          <h3 style="font-size:15px">Movimientos en libros del mes</h3><div class="tbl"><table><thead><tr><th>Fecha</th><th>Asiento</th><th>Descripción</th><th class="n">Entrada</th><th class="n">Salida</th><th class="n">Saldo</th></tr></thead><tbody>
          ${may.map(x => `<tr${x.numero ? '' : ' class="sec"'}><td>${fdate(x.fecha)}</td><td>${x.numero ?? ''}</td><td>${esc(x.descripcion)}</td><td class="n">${x.debito ? m(x.debito) : ''}</td><td class="n">${x.credito ? m(x.credito) : ''}</td><td class="n">${m(x.saldo)}</td></tr>`).join('')}</tbody></table></div>`;
        $('#kG').onclick = async () => {
          try { await q(sb.from('conciliaciones').upsert({ cuenta_bancaria_id: b.id, anio: S.anio, mes: S.mes, saldo_estado_banco: num($('#kSb').value), saldo_libros: lib }, { onConflict: 'cuenta_bancaria_id,anio,mes' }));
            toast('Conciliación guardada.'); ver(); } catch (e) { err(e); }
        };
      };
      $('#kB').onchange = ver; ver();
    }
  };
  $$('.tabs button', main).forEach(b => b.onclick = () => tab(b.dataset.t)); tab('m');
};
function formBanco() {
  modal('Nueva cuenta bancaria o caja', `${datalistCuentas('dlBk', c => c.tipo_quickbooks === 'Bank')}
    <div class="g2"><div class="f"><label for="bNom">Nombre</label><input id="bNom" placeholder="BHD 2001"></div><div class="f"><label for="bTipo">Tipo</label><select id="bTipo"><option value="banco">Banco</option><option value="caja">Caja</option></select></div>
    <div class="f"><label for="bBco">Banco</label><input id="bBco" placeholder="BHD, Popular…"></div><div class="f"><label for="bDig">Últimos 4 dígitos</label><input id="bDig" maxlength="4" inputmode="numeric"></div></div>
    <div class="f"><label for="bCta">Cuenta contable</label><input id="bCta" list="dlBk"><div class="hint">Ej. 1001-10 Bco BHD, 1001-11 Bco Popular, 101 Caja General.</div></div>
    <div class="g2"><div class="f"><label for="bSuc">Sucursal (opcional)</label><select id="bSuc"><option value="">Ambas</option>${S.sucursales.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('')}</select></div>
    <div class="f"><label for="bMon">Moneda</label><select id="bMon"><option>DOP</option><option>USD</option><option>EUR</option></select><div class="hint">Para dólares, use una cuenta contable en US$ (grupo 1002).</div></div></div>`, '<button class="btn p" id="bOk">Guardar</button>', { sm: 1 });
  $('#bOk').onclick = async () => {
    const c = cuentaDeTexto($('#bCta').value); if (!c) return toast('Elija la cuenta contable de la lista', 'e');
    if (!$('#bNom').value.trim()) return toast('Indique el nombre', 'e');
    try { await q(sb.from('cuentas_bancarias').insert({ nombre: $('#bNom').value.trim(), tipo: $('#bTipo').value, banco: $('#bBco').value.trim() || null, ultimos_digitos: $('#bDig').value.trim() || null, cuenta_contable_id: c.id, sucursal_id: $('#bSuc').value ? +$('#bSuc').value : null, moneda: $('#bMon').value }));
      if ($('#bMon').value !== 'DOP' && c.moneda !== $('#bMon').value) await q(sb.from('cuentas').update({ moneda: $('#bMon').value }).eq('id', c.id));
      cerrarModal(); toast('Cuenta creada.'); render(); } catch (e) { err(e); }
  };
}
function formMovimiento() {
  const sucDef = S.suc || S.sucursales[0]?.id;
  modal('Movimiento bancario o de caja', `${datalistCuentas('dlMv')}
    <div class="g2"><div class="f"><label for="mB">Cuenta</label><select id="mB">${S.bancos.filter(b => b.activa).map(b => `<option value="${b.id}">${esc(b.nombre)}</option>`).join('')}</select></div>
    <div class="f"><label for="mT">Tipo</label><select id="mT"><option value="deposito">Depósito</option><option value="retiro">Retiro / pago</option><option value="transferencia_entrada">Transferencia recibida</option><option value="transferencia_salida">Transferencia enviada</option><option value="cargo_bancario">Cargo o comisión bancaria</option><option value="interes">Interés ganado</option></select></div>
    <div class="f"><label for="mF">Fecha</label><input id="mF" type="date" value="${hoy()}"></div><div class="f"><label for="mM">Monto</label><input id="mM" class="n" value="0.00"></div>
    <div class="f"><label for="mS">Sucursal</label><select id="mS">${S.sucursales.map(s => `<option value="${s.id}" ${s.id === sucDef ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select></div><div class="f"><label for="mR">Referencia</label><input id="mR"></div></div>
    <div class="g2" id="wmTc" style="display:none"><div class="f"><label for="mTc">Tasa de cambio</label><input id="mTc" class="n"></div><div class="hint" style="margin-top:26px">El monto se escribe en la moneda de la cuenta.</div></div>
    <div class="f"><label for="mD">Descripción</label><input id="mD"></div>
    <div class="f"><label for="mC">Contrapartida (cuenta)</label><input id="mC" list="dlMv"><div class="hint" id="hMc">Depósito de ventas en efectivo: 101 Caja General. Liquidación de tarjetas: 11102 Cardnet.</div></div>
    <label class="chk f" id="wmItf" style="display:none"><input type="checkbox" id="mItf" checked> Registrar el impuesto de 0.20% (transferencia a terceros; desmarque si es entre cuentas propias)</label>`,
    '<button class="btn p" id="mOk">Registrar</button>', { sm: 0 });
  const updM = () => { const t = $('#mT').value, b = S.bancos.find(x => x.id === +$('#mB').value);
    $('#hMc').textContent = t === 'cargo_bancario' ? 'Vacío = 6007-01 Cargos bancarios. Para el impuesto a cheques y transferencias use 6007-02.' : t === 'interes' ? 'Vacío = 4601 Intereses.' : 'Depósito de ventas en efectivo: 101 Caja General. Liquidación de tarjetas: 11102 Cardnet.';
    $('#wmItf').style.display = ['retiro', 'transferencia_salida'].includes(t) && b?.tipo === 'banco' ? '' : 'none';
    $('#wmTc').style.display = b && b.moneda !== 'DOP' ? '' : 'none'; if (b && b.moneda !== 'DOP' && !num($('#mTc').value)) $('#mTc').value = tasaCambio(b.moneda, $('#mF').value) || ''; };
  $('#mT').onchange = updM; $('#mB').onchange = updM; updM();
  $('#mOk').onclick = async () => {
    const t = $('#mT').value, c = $('#mC').value.trim() ? cuentaDeTexto($('#mC').value) : null;
    if ($('#mC').value.trim() && !c) return toast('Contrapartida no válida', 'e');
    if (!c && !['cargo_bancario', 'interes'].includes(t)) return toast('Indique la cuenta contrapartida', 'e');
    const p = { cuenta_bancaria_id: +$('#mB').value, sucursal_id: +$('#mS').value, fecha: $('#mF').value, tipo: t, monto: num($('#mM').value), referencia: $('#mR').value, descripcion: $('#mD').value.trim() || null, cuenta_contrapartida_id: c?.id || null,
      aplicar_itf: $('#wmItf').style.display !== 'none' && $('#mItf').checked };
    if (p.monto <= 0) return toast('Monto inválido', 'e');
    if ($('#wmTc').style.display !== 'none') { const tc = parseFloat(String($('#mTc').value).replace(/,/g, '')); if (!(tc > 0)) return toast('Indique la tasa de cambio.', 'e'); p.monto_moneda = p.monto; p.tasa_cambio = tc; p.monto = r2(p.monto * tc); }
    try { await rpc('registrar_movimiento', { p }); cerrarModal(); toast('Movimiento registrado.'); render(); } catch (e) { err(e); }
  };
}

// ================= ASIENTOS =================
function accionesAsiento(cont) {
  $$('[data-as]', cont).forEach(b => b.onclick = () => verAsiento(+b.dataset.as));
  $$('[data-an]', cont).forEach(b => b.onclick = () => anular(+b.dataset.an));
}
async function verAsiento(id) {
  if (!id) return;
  try {
    const a = await q(sb.from('asientos').select('*, asiento_lineas(*, cuentas(codigo,nombre))').eq('id', id).single());
    const l = a.asiento_lineas.sort((x, y) => (y.debito - x.debito) || x.id - y.id);
    const td = l.reduce((s, x) => s + +x.debito, 0), tc = l.reduce((s, x) => s + +x.credito, 0);
    modal(`Asiento núm. ${a.numero}`, `<p><b>${esc(a.descripcion)}</b><br><span class="muted">${fdate(a.fecha)} · ${esc(sucNombre(a.sucursal_id))} · origen: ${esc(a.origen)}</span> ${a.estado === 'anulado' ? `<span class="pill b">Anulado: ${esc(a.motivo_anulacion)}</span>` : '<span class="pill">Contabilizado</span>'}</p>
      <div class="tbl"><table><thead><tr><th>Cuenta</th><th>Detalle</th><th class="n">Débito</th><th class="n">Crédito</th></tr></thead><tbody>
      ${l.map(x => `<tr><td>${esc(x.cuentas.codigo)} — ${esc(x.cuentas.nombre)}</td><td>${esc(x.descripcion)}</td><td class="n">${+x.debito ? m(x.debito) : ''}</td><td class="n">${+x.credito ? m(x.credito) : ''}</td></tr>`).join('')}
      <tr class="tot"><td colspan="2">Totales</td><td class="n">${m(td)}</td><td class="n">${m(tc)}</td></tr></tbody></table></div>`);
  } catch (e) { err(e); }
}
async function anular(id) {
  const mot = await confirmar('Al anular, el asiento deja de contar en los reportes y su documento queda anulado. Esta acción no se puede deshacer; si fue un error, registre de nuevo.', true);
  if (!mot) return;
  try { await rpc('anular_asiento', { p_asiento: id, p_motivo: mot }); toast('Anulado.'); render(); } catch (e) { err(e); }
}
VISTAS.asientos = async main => {
  const data = await q(filtroSuc(sb.from('asientos').select('*, asiento_lineas(debito)').gte('fecha', ini()).lte('fecha', fin())).order('numero', { ascending: false }));
  main.innerHTML = `<div class="tool"><select id="aO" style="width:auto"><option value="">Todos los orígenes</option>${['manual', 'compra', 'pago', 'venta', 'cobro', 'banco', 'caja_chica', 'nomina', 'impuesto', 'exterior', 'depreciacion', 'activo', 'costo_ventas', 'revaluacion', 'apertura', 'cierre'].map(o => `<option>${o}</option>`).join('')}</select><input type="search" id="aQ" placeholder="Buscar descripción"><span class="sp"></span>${puedeEscribir() ? '<button class="btn p" id="aN">+ Asiento manual</button>' : ''}</div><div id="aL"></div>`;
  const pinta = () => {
    const o = $('#aO').value, f = $('#aQ').value.toLowerCase();
    const rows = data.filter(a => (!o || a.origen === o) && (!f || a.descripcion.toLowerCase().includes(f)));
    $('#aL').innerHTML = rows.length ? `<div class="tbl"><table class="stack"><thead><tr><th>Núm.</th><th>Fecha</th><th>Suc.</th><th>Descripción</th><th>Origen</th><th class="n">Monto</th><th>Estado</th><th></th></tr></thead><tbody>
      ${rows.map(a => `<tr><td>${a.numero}</td><td>${fdate(a.fecha)}</td><td>${sucNombre(a.sucursal_id)}</td><td>${esc(a.descripcion)}</td><td>${esc(a.origen)}</td><td class="n">${m(a.asiento_lineas.reduce((s, x) => s + +x.debito, 0))}</td>
        <td>${a.estado === 'anulado' ? '<span class="pill b">Anulado</span>' : '<span class="pill">OK</span>'}</td><td><button class="btn s" data-as="${a.id}">Ver</button> ${a.estado === 'contabilizado' && puedeEscribir() && ['manual', 'banco', 'cierre', 'apertura', 'cobro', 'nomina', 'impuesto', 'exterior', 'depreciacion', 'costo_ventas', 'revaluacion'].includes(a.origen) ? `<button class="btn s d" data-an="${a.id}">Anular</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hay asientos en este período.</div>';
    accionesAsiento($('#aL'));
  };
  pinta(); $('#aO').onchange = pinta; $('#aQ').oninput = pinta;
  $('#aN')?.addEventListener('click', formAsiento);
};
function formAsiento() {
  const sucDef = S.suc || S.sucursales[0]?.id;
  const md = modal('Asiento manual', `${datalistCuentas('dlAs')}
    <div class="g3"><div class="f"><label for="asF">Fecha</label><input id="asF" type="date" value="${hoy()}"></div><div class="f"><label for="asS">Sucursal</label><select id="asS">${S.sucursales.map(s => `<option value="${s.id}" ${s.id === sucDef ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select></div>
    <div class="f"><label for="asD">Descripción</label><input id="asD" placeholder="Ej. Depreciación de diciembre"></div></div>
    <div class="tbl"><table><thead><tr><th style="width:45%">Cuenta</th><th>Detalle</th><th class="n" style="width:130px">Débito</th><th class="n" style="width:130px">Crédito</th><th></th></tr></thead><tbody id="asL"></tbody>
    <tfoot><tr class="tot"><td colspan="2"><button class="btn s" id="asMas">+ Línea</button></td><td class="n" id="asTD">0.00</td><td class="n" id="asTC">0.00</td><td></td></tr></tfoot></table></div>
    <div class="hint" id="asH" style="margin-top:8px"></div>`, '<button class="btn p" id="asOk">Contabilizar</button>');
  const linea = () => { const tr = document.createElement('tr'); tr.innerHTML = `<td><input list="dlAs" class="lc"></td><td><input class="ld"></td><td><input class="n ldb" value=""></td><td><input class="n lcr" value=""></td><td><button class="btn s d" aria-label="Quitar">✕</button></td>`;
    $('#asL').append(tr); $('button', tr).onclick = () => { tr.remove(); upd(); }; $$('input.n', tr).forEach(i => { i.oninput = upd; i.onblur = () => { if (i.value) i.value = m(num(i.value)); upd(); }; }); };
  const upd = () => { const d = $$('.ldb', md).reduce((a, i) => a + num(i.value), 0), c = $$('.lcr', md).reduce((a, i) => a + num(i.value), 0);
    $('#asTD').textContent = m(d); $('#asTC').textContent = m(c); const h = $('#asH'); const df = r2(d - c);
    h.className = 'hint ' + (df ? 'b' : 'ok'); h.textContent = df ? `Diferencia: ${m(df)} — el asiento debe cuadrar.` : (d ? 'El asiento cuadra.' : ''); };
  linea(); linea(); $('#asMas').onclick = linea;
  $('#asOk').onclick = async () => {
    const lineas = []; for (const tr of $$('#asL tr', md)) {
      const t = $('.lc', tr).value.trim(), d = num($('.ldb', tr).value), c = num($('.lcr', tr).value); if (!t && !d && !c) continue;
      const cta = cuentaDeTexto(t); if (!cta) return toast(`Cuenta no válida: ${t || '(vacía)'}`, 'e');
      if (!cta.acepta_movimiento) return toast(`La cuenta ${cta.codigo} es de agrupación; use una subcuenta.`, 'e');
      if ((d > 0) === (c > 0)) return toast('Cada línea lleva débito o crédito, no ambos.', 'e');
      lineas.push({ cuenta: cta.codigo, debito: d, credito: c, descripcion: $('.ld', tr).value.trim() || null });
    }
    if (lineas.length < 2) return toast('Un asiento necesita al menos dos líneas.', 'e');
    if (!$('#asD').value.trim()) return toast('Indique la descripción.', 'e');
    try { await rpc('crear_asiento_manual', { p_fecha: $('#asF').value, p_sucursal: +$('#asS').value, p_descripcion: $('#asD').value.trim(), p_lineas: lineas }); cerrarModal(); toast('Asiento contabilizado.'); render(); } catch (e) { err(e); }
  };
}

// ================= ESTADOS FINANCIEROS =================
VISTAS.reportes = async main => {
  main.innerHTML = `<div class="tabs"><button data-t="er" class="on">Estado de resultado</button><button data-t="bg">Balance general</button><button data-t="bz">Balanza de comprobación</button><button data-t="my">Libro mayor</button><button data-t="fe">Flujo de efectivo</button></div>
    <div class="tool"><label for="rD" style="margin:0">Desde</label><input id="rD" type="date" value="${ini()}" style="width:auto"><label for="rH" style="margin:0">Hasta</label><input id="rH" type="date" value="${fin()}" style="width:auto"><span id="rExtra"></span><span class="sp"></span><button class="btn" id="rX">Exportar CSV</button><button class="btn" id="rP">Imprimir</button></div><div id="rR"></div>`;
  let tab = 'er', filas = [];
  $('#rP').onclick = () => window.print();
  const titulo = t => `<h3 style="margin:0 0 4px">${esc(S.empresa.razon_social || 'Farma Jval')}${S.empresa.rnc ? ' · RNC ' + esc(S.empresa.rnc) : ''}</h3><p class="muted" style="margin:0 0 12px">${t} · ${S.suc ? esc(S.sucursales.find(s => s.id === S.suc)?.nombre) : 'Consolidado (ambas sucursales)'} · Valores en RD$</p>`;
  const correr = async () => {
    const d = $('#rD').value, h = $('#rH').value, R = $('#rR'); R.innerHTML = '<div class="empty">Calculando…</div>';
    if (tab === 'er') {
      const er = await rpc('estado_resultado', { p_desde: d, p_hasta: h, p_sucursal: S.suc });
      const sec = s => er.filter(x => x.seccion.startsWith(s)); const tot = s => sec(s).reduce((a, x) => a + +x.monto, 0);
      const ing = tot('1'), cos = tot('2'), gas = tot('3');
      const bloque = (n, s, t) => `<tr class="sec"><td colspan="2">${n}</td></tr>${sec(s).map(x => `<tr><td>${esc(x.codigo)} ${esc(x.cuenta)}</td><td class="n">${m(x.monto)}</td></tr>`).join('') || '<tr><td class="muted">Sin movimientos</td><td></td></tr>'}<tr class="tot"><td>Total ${n.toLowerCase()}</td><td class="n">${m(t)}</td></tr>`;
      R.innerHTML = `<div class="card">${titulo(`Estado de resultado del ${fdate(d)} al ${fdate(h)}`)}<div class="tbl" style="max-height:none"><table>${bloque('Ingresos', '1', ing)}${bloque('Costo de ventas', '2', cos)}
        <tr class="tot"><td>Utilidad bruta</td><td class="n">${m(ing - cos)}</td></tr>${ing ? `<tr><td class="muted">Margen bruto</td><td class="n muted">${(100 * (ing - cos) / ing).toFixed(1)}%</td></tr>` : ''}
        ${bloque('Gastos', '3', gas)}<tr class="tot"><td>Utilidad (pérdida) antes de ISR</td><td class="n">${m(ing - cos - gas)}</td></tr></table></div></div>`;
      filas = [['Seccion', 'Codigo', 'Cuenta', 'Monto'], ...er.map(x => [x.seccion, x.codigo, x.cuenta, x.monto]), ['', '', 'Utilidad antes de ISR', r2(ing - cos - gas)]];
    } else if (tab === 'bg') {
      const bg = await rpc('balance_general', { p_corte: h, p_sucursal: S.suc });
      const sec = s => bg.filter(x => x.seccion === s); const tot = s => sec(s).reduce((a, x) => a + +x.saldo, 0);
      const a = tot('Activo'), p = tot('Pasivo'), c = tot('Patrimonio');
      const bloque = n => `<tr class="sec"><td colspan="2">${n}</td></tr>${sec(n).filter(x => +x.saldo !== 0).map(x => `<tr><td>${esc(x.codigo)} ${esc(x.cuenta)}</td><td class="n">${m(x.saldo)}</td></tr>`).join('')}<tr class="tot"><td>Total ${n.toLowerCase()}</td><td class="n">${m(tot(n))}</td></tr>`;
      R.innerHTML = `<div class="card">${titulo(`Balance general al ${fdate(h)}`)}${Math.abs(a - p - c) > 0.01 ? `<div class="note b">El balance no cuadra por ${m(a - p - c)}. Revise los saldos iniciales.</div>` : '<div class="note">Activo = Pasivo + Patrimonio ✓</div>'}
        <div class="tbl" style="max-height:none"><table>${bloque('Activo')}${bloque('Pasivo')}${bloque('Patrimonio')}<tr class="tot"><td>Pasivo + patrimonio</td><td class="n">${m(p + c)}</td></tr></table></div>
        <p class="hint">Cuentas compensatorias (depreciación acumulada, ITBIS adelantado) aparecen en negativo dentro de su grupo.</p></div>`;
      filas = [['Seccion', 'Codigo', 'Cuenta', 'Saldo'], ...bg.map(x => [x.seccion, x.codigo, x.cuenta, x.saldo])];
    } else if (tab === 'bz') {
      const bz = await rpc('balanza', { p_desde: d, p_hasta: h, p_sucursal: S.suc });
      const td = bz.reduce((a, x) => a + +x.debitos, 0), tc = bz.reduce((a, x) => a + +x.creditos, 0);
      R.innerHTML = `<div class="card">${titulo(`Balanza de comprobación del ${fdate(d)} al ${fdate(h)}`)}<div class="tbl"><table class="stack"><thead><tr><th>Código</th><th>Cuenta</th><th class="n">Saldo inicial</th><th class="n">Débitos</th><th class="n">Créditos</th><th class="n">Saldo final</th></tr></thead><tbody>
        ${bz.map(x => `<tr><td>${esc(x.codigo)}</td><td>${esc(x.cuenta)}</td><td class="n">${m(x.saldo_inicial)}</td><td class="n">${m(x.debitos)}</td><td class="n">${m(x.creditos)}</td><td class="n">${m(x.saldo_final)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Sin movimientos</td></tr>'}
        <tr class="tot"><td colspan="3">Totales ${Math.abs(td - tc) < 0.01 ? '✓ cuadra' : '✗ NO CUADRA'}</td><td class="n">${m(td)}</td><td class="n">${m(tc)}</td><td></td></tr></tbody></table></div></div>`;
      filas = [['Codigo', 'Cuenta', 'Tipo', 'Saldo inicial', 'Debitos', 'Creditos', 'Saldo final'], ...bz.map(x => [x.codigo, x.cuenta, x.tipo, x.saldo_inicial, x.debitos, x.creditos, x.saldo_final])];
    } else if (tab === 'fe') {
      const fe = await rpc('flujo_efectivo', { p_desde: d, p_hasta: h, p_sucursal: S.suc });
      const secs = ['Actividades de operación', 'Actividades de inversión', 'Actividades de financiamiento'];
      const tot = s => fe.filter(x => x.seccion === s).reduce((a, x) => a + +x.monto, 0);
      R.innerHTML = `<div class="card">${titulo(`Estado de flujo de efectivo (método indirecto) del ${fdate(d)} al ${fdate(h)}`)}<div class="tbl" style="max-height:none"><table>
        ${secs.map(s => `<tr class="sec"><td colspan="2">${s}</td></tr>${fe.filter(x => x.seccion === s).map(x => `<tr><td>${x.codigo ? esc(x.codigo) + ' ' : ''}${esc(x.concepto)}</td><td class="n">${m(x.monto)}</td></tr>`).join('') || '<tr><td class="muted">Sin movimientos</td><td></td></tr>'}<tr class="tot"><td>Efectivo neto de ${s.toLowerCase().replace('actividades de ', '')}</td><td class="n">${m(tot(s))}</td></tr>`).join('')}
        ${fe.filter(x => x.seccion === 'Resumen').map(x => `<tr class="tot"><td>${esc(x.concepto)}</td><td class="n">${m(x.monto)}</td></tr>`).join('')}</table></div>
        <p class="hint">Las cuentas se clasifican en operación, inversión o financiamiento desde el Catálogo (campo "Flujo de efectivo"). Los asientos de cierre no se incluyen.</p></div>`;
      filas = [['Seccion', 'Codigo', 'Concepto', 'Monto'], ...fe.map(x => [x.seccion, x.codigo, x.concepto, x.monto])];
    } else {
      const c = cuentaDeTexto($('#rC')?.value);
      if (!c) { R.innerHTML = '<div class="empty">Elija una cuenta para ver su libro mayor.</div>'; filas = []; return; }
      const my = await rpc('libro_mayor', { p_codigo: c.codigo, p_desde: d, p_hasta: h, p_sucursal: S.suc });
      R.innerHTML = `<div class="card">${titulo(`Libro mayor ${esc(cuentaTxt(c))} del ${fdate(d)} al ${fdate(h)}`)}<div class="tbl"><table class="stack"><thead><tr><th>Fecha</th><th>Asiento</th><th>Descripción</th><th>Suc.</th><th class="n">Débito</th><th class="n">Crédito</th><th class="n">Saldo</th></tr></thead><tbody>
        ${my.map(x => `<tr${x.numero ? '' : ' class="sec"'}><td>${fdate(x.fecha)}</td><td>${x.numero ? `<a href="#" data-n="${x.numero}">${x.numero}</a>` : ''}</td><td>${esc(x.descripcion)}${x.detalle ? `<div class="hint">${esc(x.detalle)}</div>` : ''}</td><td>${esc(x.sucursal || '')}</td><td class="n">${x.debito ? m(x.debito) : ''}</td><td class="n">${x.credito ? m(x.credito) : ''}</td><td class="n">${m(x.saldo)}</td></tr>`).join('')}</tbody></table></div></div>`;
      $$('[data-n]', R).forEach(a => a.onclick = async e => { e.preventDefault(); const r = await q(sb.from('asientos').select('id').eq('numero', +a.dataset.n).single()); verAsiento(r.id); });
      filas = [['Fecha', 'Asiento', 'Descripcion', 'Detalle', 'Sucursal', 'Debito', 'Credito', 'Saldo'], ...my.map(x => [x.fecha, x.numero, x.descripcion, x.detalle, x.sucursal, x.debito, x.credito, x.saldo])];
    }
  };
  $$('.tabs button', main).forEach(b => b.onclick = () => {
    tab = b.dataset.t; $$('.tabs button', main).forEach(x => x.classList.toggle('on', x === b));
    $('#rD').style.display = $('label[for=rD]').style.display = tab === 'bg' ? 'none' : '';
    if (tab === 'fe' && $('#rD').value === ini()) $('#rD').value = `${S.anio}-01-01`;
    $('#rExtra').innerHTML = tab === 'my' ? `${datalistCuentas('dlMy')}<input id="rC" list="dlMy" placeholder="Cuenta…" style="width:280px">` : '';
    $('#rC')?.addEventListener('change', () => correr().catch(err)); correr().catch(err);
  });
  $('#rD').onchange = () => correr().catch(err); $('#rH').onchange = () => correr().catch(err);
  $('#rX').onclick = () => filas.length && descargar(`${tab}_${$('#rH').value}.csv`, csv(filas));
  await correr();
};

// ================= IMPUESTOS DGII =================
VISTAS.impuestos = async main => {
  const [res, r606, cerrado] = await Promise.all([
    rpc('resumen_impuestos', { p_anio: S.anio, p_mes: S.mes }),
    q(sb.from('v_reporte_606').select('*').eq('periodo', `${S.anio}${pad(S.mes)}`).order('fecha_comprobante')),
    q(sb.from('asientos').select('id').eq('origen', 'cierre').eq('estado', 'contabilizado').like('descripcion', `Proporcionalidad ITBIS ${pad(S.mes)}/${S.anio}%`)),
  ]);
  const v = Object.fromEntries(res.map(x => [x.concepto, +x.monto]));
  const itbisPagar = v['ITBIS facturado en ventas'] - v['ITBIS pagado en compras (adelantado)'] - v['ITBIS deducible por proporcionalidad'] - v['ITBIS que nos retuvieron'];
  const per = `${S.anio}${pad(S.mes)}`;
  main.innerHTML = `<div class="note w">Resultados de ${MESES[S.mes - 1]} ${S.anio} para toda la empresa (la DGII declara por RNC, no por sucursal). Úselos como borrador: el contador valida antes de presentar. Saldos a favor de meses anteriores no están incluidos.</div>
    <div class="kpis"><div class="kpi main"><span>${itbisPagar >= 0 ? 'ITBIS a pagar (IT-1)' : 'Saldo a favor ITBIS'}</span><b>${m(Math.abs(itbisPagar))}</b></div>
      <div class="kpi"><span>ITBIS retenido a suplidores (IT-1)</span><b>${m(v['ITBIS retenido a suplidores'])}</b></div>
      <div class="kpi"><span>ISR retenido a suplidores (IR-17)</span><b>${m(v['ISR retenido a suplidores'])}</b></div>
      <div class="kpi"><span>Factor de proporcionalidad</span><b>${(v['Factor de proporcionalidad'] * 100).toFixed(2)}%</b></div></div>
    <div class="cols"><div class="card"><h3>Borrador IT-1 / IR-17</h3><table>${res.map(x => `<tr><td>${esc(x.concepto)}<div class="hint">${esc(x.nota)}</div></td><td class="n">${x.concepto.startsWith('Factor') ? (x.monto * 100).toFixed(2) + '%' : m(x.monto)}</td></tr>`).join('')}
      <tr class="tot"><td>ITBIS a pagar (saldo a favor si es negativo)</td><td class="n">${m(itbisPagar)}</td></tr></table></div>
      <div class="card"><h3>Proporcionalidad (Art. 349)</h3><p style="font-size:14px">La farmacia vende medicamentos exentos y productos gravados. El ITBIS de gastos comunes solo se descuenta en la proporción de ventas gravadas; el resto pasa a gasto (cuenta 6002-99).</p>
        ${cerrado.length ? '<div class="note">El ajuste de este mes ya está contabilizado.</div>' : puedeEscribir() ? `<button class="btn p" id="iAj">Contabilizar ajuste del mes (${m(v['ITBIS sujeto a proporcionalidad'] - v['ITBIS deducible por proporcionalidad'])})</button><p class="hint">Hágalo al cierre del mes, cuando estén todas las ventas y compras.</p>` : ''}</div></div>
    <div class="card" style="margin-top:16px"><div class="tool" style="margin:0 0 10px"><h3 style="margin:0">Formato 606 · ${per} · ${r606.length} registros</h3><span class="sp"></span><button class="btn" id="i606c">Copiar para la plantilla DGII</button><button class="btn p" id="i606x">Descargar 606 (CSV)</button></div>
      ${!S.empresa.rnc ? '<div class="note w">Falta el RNC de la empresa en Configuración.</div>' : ''}
      <p class="hint">Columnas en el orden de la herramienta "Formato de Envío 606" de la DGII. Pegue desde la columna A de la hoja de detalle, valide y genere el TXT con la herramienta. Vence el ${vencimientos()[2].f}.</p>
      ${r606.length ? `<div class="tbl"><table class="stack"><thead><tr><th>RNC</th><th>Suplidor</th><th>Tipo</th><th>NCF</th><th>Fecha</th><th class="n">Servicios</th><th class="n">Bienes</th><th class="n">ITBIS</th><th class="n">ITBIS ret.</th><th class="n">ISR ret.</th><th>Pago</th></tr></thead><tbody>
      ${r606.map(x => `<tr><td>${esc(x.rnc_cedula)}</td><td>${esc(x.suplidor)}</td><td>${x.tipo_bienes_servicios}</td><td>${esc(x.ncf)}</td><td>${fdate(x.fecha_comprobante.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'))}</td><td class="n">${m(x.monto_servicios)}</td><td class="n">${m(x.monto_bienes)}</td><td class="n">${m(x.itbis_facturado)}</td><td class="n">${m(x.itbis_retenido)}</td><td class="n">${m(x.isr_retenido)}</td><td>${x.forma_pago}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hay compras en este período.</div>'}
      ${S.empresa.emisor_electronico ? '<div class="note" style="margin-top:12px">Formato 607 y 608: como emisor electrónico con facturación 100% e-CF, no está obligado a remitirlos. Si emitió algún NCF tradicional (serie B), consulte con su contador.</div>' : ''}</div>`;
  const fila606 = x => { const fc = x.fecha_comprobante, fp = x.fecha_pago || ''; const n = v => (+v ? (+v).toFixed(2) : '');
    return [x.rnc_cedula, x.tipo_id, x.tipo_bienes_servicios, x.ncf, x.ncf_modificado || '', fc.slice(0, 6), fc.slice(6), fp.slice(0, 6), fp.slice(6), n(x.monto_servicios), n(x.monto_bienes), n(x.total_facturado), n(x.itbis_facturado), n(x.itbis_retenido), n(x.itbis_proporcionalidad), n(x.itbis_llevado_costo), n(x.itbis_por_adelantar), '', x.tipo_retencion_isr || '', n(x.isr_retenido), '', n(x.isc), n(x.otros_impuestos), n(x.propina_legal), x.forma_pago]; };
  const cab = ['RNC o Cedula', 'Tipo Id', 'Tipo Bienes y Servicios', 'NCF', 'NCF Modificado', 'Fecha Comprobante AAAAMM', 'Fecha Comprobante DD', 'Fecha Pago AAAAMM', 'Fecha Pago DD', 'Monto Servicios', 'Monto Bienes', 'Total Monto Facturado', 'ITBIS Facturado', 'ITBIS Retenido', 'ITBIS sujeto a Proporcionalidad', 'ITBIS llevado al Costo', 'ITBIS por Adelantar', 'ITBIS percibido', 'Tipo Retencion ISR', 'Monto Retencion Renta', 'ISR Percibido', 'Impuesto Selectivo', 'Otros Impuestos', 'Propina Legal', 'Forma de Pago'];
  $('#i606x').onclick = () => descargar(`606_${S.empresa.rnc || 'RNC'}_${per}.csv`, csv([cab, ...r606.map(fila606)]));
  $('#i606c').onclick = async () => { try { await navigator.clipboard.writeText(r606.map(x => fila606(x).join('\t')).join('\n')); toast('Copiado. Péguelo en la plantilla 606 de la DGII.'); } catch { toast('El navegador no permitió copiar. Use "Descargar 606".', 'e'); } };
  $('#iAj')?.addEventListener('click', async () => { if (!await confirmar('Se registrará el asiento de ITBIS no deducible al último día del mes.')) return;
    try { const r = await rpc('ajustar_proporcionalidad', { p_anio: S.anio, p_mes: S.mes }); toast(r ? 'Ajuste contabilizado.' : 'No hay ITBIS no deducible este mes.'); render(); } catch (e) { err(e); } });
};

// ================= CATÁLOGO =================
VISTAS.catalogo = async main => {
  await cargarMaestros();
  main.innerHTML = `<div class="tool"><input type="search" id="kq" placeholder="Buscar código o nombre"><label class="chk" style="margin:0"><input type="checkbox" id="kin"> Ver inactivas</label><span class="sp"></span>${esAdmin() ? '<button class="btn p" id="kn">+ Nueva cuenta</button><button class="btn" id="kp">Cuentas automáticas</button>' : ''}</div><div id="kl"></div>`;
  const pinta = () => {
    const f = $('#kq').value.toLowerCase(), inact = $('#kin').checked;
    const rows = S.cuentas.filter(c => (inact || c.activa) && (!f || (c.codigo + ' ' + c.nombre).toLowerCase().includes(f)));
    $('#kl').innerHTML = `<div class="tbl"><table><thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Naturaleza</th><th>Uso</th><th></th></tr></thead><tbody>
      ${rows.map(c => `<tr${c.acepta_movimiento ? '' : ' class="sec"'}><td>${esc(c.codigo)}</td><td style="padding-left:${10 + (c.nivel - 1) * 18}px">${esc(c.nombre)}</td><td>${esc(c.tipo)}</td><td>${esc(c.naturaleza)}</td><td>${c.acepta_movimiento ? 'Movimiento' : 'Agrupación'}${c.activa ? '' : ' <span class="pill g">Inactiva</span>'}</td><td>${esAdmin() ? `<button class="btn s" data-k="${c.id}">Editar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-k]', main).forEach(b => b.onclick = () => formCuenta(S.cuentas.find(c => c.id === +b.dataset.k)));
  };
  pinta(); $('#kq').oninput = pinta; $('#kin').onchange = pinta;
  $('#kn')?.addEventListener('click', () => formCuenta(null));
  $('#kp')?.addEventListener('click', formPred);
};
function formCuenta(c) {
  modal(c ? `Editar cuenta ${c.codigo}` : 'Nueva cuenta', `${c ? '' : `<datalist id="dlPad">${S.cuentas.map(x => `<option value="${esc(cuentaTxt(x))}">`).join('')}</datalist>
    <div class="g2"><div class="f"><label for="ckC">Código</label><input id="ckC" placeholder="6002-32"></div><div class="f"><label for="ckP">Cuenta padre</label><input id="ckP" list="dlPad"><div class="hint">Hereda tipo y naturaleza del padre.</div></div></div>`}
    <div class="f"><label for="ckN">Nombre</label><input id="ckN" value="${esc(c?.nombre)}"></div>
    <div class="g2"><div class="f"><label for="ckMo">Moneda</label><select id="ckMo">${['DOP', 'USD', 'EUR'].map(x => `<option ${x === (c?.moneda || 'DOP') ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="f"><label for="ckFl">Flujo de efectivo</label><select id="ckFl">${[['', 'Automático'], ['efectivo', 'Efectivo'], ['resultado', 'Resultado'], ['operacion', 'Operación'], ['inversion', 'Inversión'], ['financiamiento', 'Financiamiento']].map(([k, n]) => `<option value="${k}" ${k === (c?.flujo || '') ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
    <label class="chk f"><input type="checkbox" id="ckNd" ${c?.no_deducible ? 'checked' : ''}> Gasto no deducible para el ISR (se suma en la conciliación fiscal)</label>
    <label class="chk f"><input type="checkbox" id="ckRe" ${c?.es_relacionada ? 'checked' : ''}> Cuenta con partes relacionadas (DIOR)</label>
    ${c ? `<label class="chk f"><input type="checkbox" id="ckA" ${c.activa ? 'checked' : ''}> Activa</label><label class="chk f"><input type="checkbox" id="ckM" ${c.acepta_movimiento ? 'checked' : ''}> Acepta movimientos (desmarque si es de agrupación)</label>` : ''}`,
    '<button class="btn p" id="ckOk">Guardar</button>', { sm: 1 });
  $('#ckOk').onclick = async () => {
    try {
      const extra = { moneda: $('#ckMo').value, flujo: $('#ckFl').value || null, no_deducible: $('#ckNd').checked, es_relacionada: $('#ckRe').checked };
      if (c) await q(sb.from('cuentas').update({ nombre: $('#ckN').value.trim(), activa: $('#ckA').checked, acepta_movimiento: $('#ckM').checked, ...extra }).eq('id', c.id));
      else {
        const p = cuentaDeTexto($('#ckP').value); if (!p) return toast('Elija la cuenta padre', 'e');
        if (!$('#ckC').value.trim() || !$('#ckN').value.trim()) return toast('Código y nombre son obligatorios', 'e');
        await q(sb.from('cuentas').insert({ codigo: $('#ckC').value.trim(), nombre: $('#ckN').value.trim(), tipo: p.tipo, naturaleza: p.naturaleza, padre_codigo: p.codigo, nivel: p.nivel + 1, tipo_quickbooks: p.tipo_quickbooks, ...extra, flujo: extra.flujo || p.flujo }));
        if (p.acepta_movimiento) await q(sb.from('cuentas').update({ acepta_movimiento: false }).eq('id', p.id));
      }
      cerrarModal(); toast('Cuenta guardada.'); render();
    } catch (e) { err(e); }
  };
}
async function formPred() {
  const pr = await q(sb.from('cuentas_predeterminadas').select('*').order('clave'));
  modal('Cuentas que usa el sistema en los asientos automáticos', `${datalistCuentas('dlPr')}<div class="tbl" style="max-height:60vh"><table><thead><tr><th>Uso</th><th>Cuenta</th></tr></thead><tbody>
    ${pr.map(p => `<tr><td>${esc(p.descripcion || p.clave)}</td><td><input list="dlPr" data-c="${esc(p.clave)}" value="${esc(cuentaTxt(cuentaPorId(p.cuenta_id)))}"></td></tr>`).join('')}</tbody></table></div>`, '<button class="btn p" id="prOk">Guardar cambios</button>');
  $('#prOk').onclick = async () => {
    try { for (const i of $$('[data-c]')) { const c = cuentaDeTexto(i.value); if (!c) return toast(`Cuenta no válida en: ${i.dataset.c}`, 'e');
        const o = pr.find(p => p.clave === i.dataset.c); if (o.cuenta_id !== c.id) await q(sb.from('cuentas_predeterminadas').update({ cuenta_id: c.id }).eq('clave', o.clave)); }
      await cargarMaestros(); cerrarModal(); toast('Cuentas automáticas actualizadas.'); } catch (e) { err(e); }
  };
}

// ================= CONFIGURACIÓN (administradora) =================
VISTAS.config = async main => {
  const [us, pend, per] = await Promise.all([rpc('usuarios_lista'), rpc('usuarios_pendientes'), q(sb.from('periodos').select('*').order('anio', { ascending: false }).order('mes', { ascending: false }))]);
  const meses = []; { let a = S.anio, mm = S.mes; for (let i = 0; i < 12; i++) { meses.push([a, mm]); mm--; if (!mm) { mm = 12; a--; } } }
  main.innerHTML = `<div class="cols"><div>
    <div class="card"><h3>Empresa</h3><div class="g2"><div class="f"><label for="eRs">Razón social</label><input id="eRs" value="${esc(S.empresa.razon_social)}"></div><div class="f"><label for="eRnc">RNC</label><input id="eRnc" inputmode="numeric" value="${esc(S.empresa.rnc)}"></div></div>
      <label class="chk f"><input type="checkbox" id="eEcf" ${S.empresa.emisor_electronico ? 'checked' : ''}> Emisor electrónico (facturación 100% e-CF)</label><button class="btn p" id="eOk">Guardar</button></div>
    <div class="card" style="margin-top:16px"><h3>Usuarios</h3>
      ${pend.length ? `<div class="note w">Usuarios esperando autorización:</div><table>${pend.map(p => `<tr><td>${esc(p.email)}</td><td><input placeholder="Nombre" data-pn="${p.user_id}"></td><td><select data-pr="${p.user_id}"><option value="contador">Contador(a)</option><option value="auxiliar">Auxiliar</option><option value="consulta">Solo consulta</option><option value="admin">Administrador(a)</option></select></td><td><button class="btn s p" data-pa="${p.user_id}">Autorizar</button></td></tr>`).join('')}</table>` : ''}
      <table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Activo</th></tr></thead><tbody>${us.map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.email)}</td><td><select data-ur="${u.user_id}" ${u.user_id === S.yo.user_id ? 'disabled' : ''}>${['admin', 'contador', 'auxiliar', 'consulta'].map(r => `<option ${u.rol === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td><td><input type="checkbox" data-ua="${u.user_id}" ${u.activo ? 'checked' : ''} ${u.user_id === S.yo.user_id ? 'disabled' : ''} style="width:18px"></td></tr>`).join('')}</tbody></table>
      <p class="hint">Para agregar a alguien: en Supabase → Authentication → Users → "Invite user". Cuando cree su contraseña aparecerá aquí para autorizarlo.</p></div></div>
    <div class="card"><h3>Cierre de períodos</h3><p class="hint" style="margin-top:-6px">Un mes cerrado no admite registros ni anulaciones. Ciérrelo después de presentar el IT-1 y el 606.</p>
      <table>${meses.map(([a, mm]) => { const c = per.find(p => p.anio === a && p.mes === mm)?.cerrado; return `<tr><td>${MESES[mm - 1]} ${a}</td><td>${c ? '<span class="pill g">Cerrado</span>' : '<span class="pill">Abierto</span>'}</td><td><button class="btn s ${c ? '' : 'p'}" data-cp="${a}-${mm}-${c ? 0 : 1}">${c ? 'Reabrir' : 'Cerrar'}</button></td></tr>`; }).join('')}</table></div></div>`;
  $('#eOk').onclick = async () => { const r = $('#eRnc').value.replace(/\D/g, ''); if (r && !docValido(r)) toast('Advertencia: el RNC no pasa la verificación.', 'e');
    try { await q(sb.from('empresa').update({ razon_social: $('#eRs').value.trim(), rnc: r || null, emisor_electronico: $('#eEcf').checked, actualizado_en: new Date().toISOString() }).eq('id', 1)); await cargarMaestros(); toast('Datos de la empresa guardados.'); } catch (e) { err(e); } };
  $$('[data-pa]').forEach(b => b.onclick = async () => { const id = b.dataset.pa, n = $(`[data-pn="${id}"]`).value.trim(); if (!n) return toast('Escriba el nombre', 'e');
    try { await q(sb.from('usuarios').insert({ user_id: id, nombre: n, rol: $(`[data-pr="${id}"]`).value })); toast('Usuario autorizado.'); render(); } catch (e) { err(e); } });
  $$('[data-ur]').forEach(s => s.onchange = async () => { try { await q(sb.from('usuarios').update({ rol: s.value }).eq('user_id', s.dataset.ur)); toast('Rol actualizado.'); } catch (e) { err(e); render(); } });
  $$('[data-ua]').forEach(s => s.onchange = async () => { try { await q(sb.from('usuarios').update({ activo: s.checked }).eq('user_id', s.dataset.ua)); toast(s.checked ? 'Usuario activado.' : 'Usuario desactivado.'); } catch (e) { err(e); render(); } });
  $$('[data-cp]').forEach(b => b.onclick = async () => { const [a, mm, c] = b.dataset.cp.split('-').map(Number);
    if (!await confirmar(c ? `¿Cerrar ${MESES[mm - 1]} ${a}? Nadie podrá registrar ni anular en ese mes.` : `¿Reabrir ${MESES[mm - 1]} ${a}?`)) return;
    try { await rpc('cerrar_periodo', { p_anio: a, p_mes: mm, p_cerrar: !!c }); toast(c ? 'Período cerrado.' : 'Período reabierto.'); render(); } catch (e) { err(e); } });
};

window.FJ = { sb, S, $, $$, esc, m, num, r2, pad, hoy, fdate, MESES, ini, fin, tasa, tasaCambio, pct, toast, err, q, rpc, descargar, csv, sucNombre, cuentaTxt, cuentaPorId,
  cuentaDeTexto, hojas, datalistCuentas, ncfInfo, docValido, TIPOS_606, opts, modal, cerrarModal, confirmar, VISTAS, TITULOS, render, filtroSuc, etiquetaPeriodo,
  puedeEscribir, esAdmin, cargarMaestros, verAsiento, accionesAsiento, ERRORES, vencimientos };
setTimeout(iniciar, 0);
}
