/* Sistema contable Farma Jval — módulos v3: CxC, caja chica, nómina, impuestos y TSS, activos fijos,
   pagos al exterior (609), conciliación con estado bancario, cierre mensual y anual, tasas y monedas */
{
const { sb, S, $, $$, esc, m, num, r2, pad, hoy, fdate, MESES, ini, fin, tasa, tasaCambio, pct, toast, err, q, rpc, descargar, csv, sucNombre, cuentaTxt, cuentaPorId,
  cuentaDeTexto, datalistCuentas, ncfInfo, docValido, TIPOS_606, opts, modal, cerrarModal, confirmar, VISTAS, TITULOS, render, filtroSuc, etiquetaPeriodo,
  puedeEscribir, esAdmin, cargarMaestros, verAsiento, accionesAsiento, ERRORES } = window.FJ;

ERRORES.push(
  [/caja_chica_gastos_ncf_check/, 'El NCF del gasto no es válido para caja chica (B01, B02, B11, B13, B14, B15 o su versión electrónica).'],
  [/caja_chica_gastos_check/, 'Si el gasto tiene NCF, elija el suplidor (para el 606).'],
  [/pagos_exterior_ncf_check/, 'El comprobante de pagos al exterior debe ser B17 o E47.'],
  [/nominas_sucursal_id_periodo_key/, 'Ya existe una nómina con ese período para esta sucursal.'],
  [/activos_fijos_codigo_key/, 'Ya existe un activo con ese código.'],
  [/activos_fijos_check/, 'Para activos depreciables indique vida útil y las cuentas de depreciación.'],
  [/extractos_cuenta_bancaria_id_anio_mes_key/, 'Ya hay un estado bancario cargado para esa cuenta y mes. Bórrelo para cargarlo de nuevo.'],
  [/extracto_lineas_linea_libro_id_key/, 'Esa línea de libros ya está punteada con otra partida del banco.'],
);

// ---------- Menú ----------
const ICO = {
  cxc: '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/><path d="M3 3l3 3"/>',
  cajachica: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a4 4 0 0 1 8 0v2M12 12v3"/>',
  conciliacion: '<path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  nomina: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6"/>',
  obligaciones: '<path d="M12 8v4l3 3M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/>',
  exterior: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  activos: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>',
  cierre: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  parametros: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
};
const NUEVAS = [
  ['cxc', 'Cuentas por cobrar', 'ventas'], ['cajachica', 'Caja chica', 'bancos'], ['conciliacion', 'Conciliación bancaria', 'bancos'],
  ['nomina', 'Nómina', 'terceros'], ['obligaciones', 'Pago de impuestos y TSS', 'impuestos'], ['exterior', 'Pagos al exterior (609)', 'impuestos'],
  ['activos', 'Activos fijos', 'catalogo', true], ['cierre', 'Cierre mensual y anual', 'catalogo', true], ['parametros', 'Tasas y monedas', 'catalogo', true],
];
for (const [v, t, desp, antes] of NUEVAS) {
  TITULOS[v] = t;
  const a = document.createElement('a'); a.href = '#' + v; a.dataset.v = v;
  a.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${ICO[v]}</svg>${esc(t)}`;
  const ref = document.querySelector(`#nav a[data-v="${desp}"]`);
  if (ref) { if (antes) ref.before(a); else { let x = ref; while (x.nextElementSibling?.dataset?.nuevo) x = x.nextElementSibling; x.after(a); } a.dataset.nuevo = 1; }
}

const sucOpts = sel => S.sucursales.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('');
const bancoOpts = (filtro) => S.bancos.filter(b => b.activa && (!filtro || filtro(b))).map(b => `<option value="${b.id}">${esc(b.nombre)}${b.moneda !== 'DOP' ? ' (' + b.moneda + ')' : ''}</option>`).join('');
const sucDef = () => S.suc || S.sucursales[0]?.id;
const finMes = (a, mm) => { const d = new Date(a, mm, 0); return `${a}-${pad(mm)}-${pad(d.getDate())}`; };
const kpi = (t, v, cls = '') => `<div class="kpi ${cls}"><span>${t}</span><b>${v}</b></div>`;
const tabla = (cab, filas, vacio = 'No hay registros.') => filas.length ? `<div class="tbl"><table class="stack"><thead><tr>${cab.map(c => `<th${c.startsWith('#') ? ' class="n"' : ''}>${esc(c.replace(/^#/, ''))}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>` : `<div class="empty">${vacio}</div>`;
const sinBancos = () => !S.bancos.filter(b => b.activa).length && (toast('Primero registre una cuenta bancaria en "Bancos y caja".', 'e'), true);
const tramo = d => d <= 0 ? 'Al día' : d <= 30 ? '1–30' : d <= 60 ? '31–60' : d <= 90 ? '61–90' : 'Más de 90';
const TRAMOS = ['Al día', '1–30', '31–60', '61–90', 'Más de 90'];

// ================= CUENTAS POR COBRAR =================
VISTAS.cxc = async main => {
  const data = await q(filtroSuc(sb.from('v_cxc_pendientes').select('*')).order('vence'));
  const sum = Object.fromEntries(TRAMOS.map(t => [t, 0])); data.forEach(c => sum[tramo(c.dias_vencida)] += +c.saldo);
  const total = data.reduce((a, c) => a + +c.saldo, 0);
  main.innerHTML = `<div class="kpis">${TRAMOS.map(t => kpi(t === 'Al día' ? 'Por vencer' : 'Vencido ' + t + ' días', m(sum[t]))).join('')}${kpi('Total por cobrar', m(total), 'main')}</div>
    <div class="tool"><input type="search" id="bX" placeholder="Buscar cliente o NCF"><span class="sp"></span>${puedeEscribir() ? '<button class="btn" id="xProv">Provisión incobrables</button>' : ''}<button class="btn" id="xX">Exportar CSV</button></div><div id="lX"></div>
    <p class="muted" style="font-size:13px">Facturas a crédito (ARS, empresas, Estado) con saldo, de todas las fechas. Las glosas y descuentos de ARS se registran al cobrar y van a la cuenta 4410.</p>`;
  const pinta = f => {
    f = (f || '').toLowerCase(); const rows = data.filter(c => !f || (c.cliente + ' ' + c.ncf + ' ' + c.rnc_cedula).toLowerCase().includes(f));
    $('#lX').innerHTML = tabla(['Cliente', 'NCF', 'Fecha', 'Vence', 'Antigüedad', '#Neto', '#Cobrado', '#Saldo', ''], rows.map(c => `<tr><td>${esc(c.cliente)}${c.es_ars ? ' <span class="pill">ARS</span>' : ''}</td><td>${esc(c.ncf)}</td><td>${fdate(c.fecha_comprobante)}</td><td>${fdate(c.vence)}</td>
      <td>${c.dias_vencida > 0 ? `<span class="pill ${c.dias_vencida > 60 ? 'b' : 'w'}">${c.dias_vencida} días</span>` : '<span class="pill">Al día</span>'}</td><td class="n">${m(c.monto_neto)}</td><td class="n">${m(c.cobrado)}</td><td class="n"><b>${m(c.saldo)}</b></td>
      <td>${puedeEscribir() ? `<button class="btn s p" data-c="${c.venta_id}">Cobrar</button> <button class="btn s d" data-k="${c.venta_id}">Castigar</button>` : ''}</td></tr>`), 'No hay facturas pendientes de cobro.');
    $$('[data-c]', main).forEach(b => b.onclick = () => formCobro(data.find(c => c.venta_id === +b.dataset.c)));
    $$('[data-k]', main).forEach(b => b.onclick = async () => { const c = data.find(x => x.venta_id === +b.dataset.k);
      const mot = await confirmar(`Castigar como incobrable el saldo de RD$ ${m(c.saldo)} de ${c.cliente} (${c.ncf}). Se usa la provisión si alcanza; el resto va a pérdida (6008-03).`, true);
      if (!mot) return; try { await rpc('castigar_cxc', { p_venta: c.venta_id, p_fecha: hoy(), p_motivo: mot }); toast('Saldo castigado.'); render(); } catch (e) { err(e); } });
  };
  pinta(); $('#bX').oninput = e => pinta(e.target.value);
  $('#xX').onclick = () => descargar(`cxc_${hoy()}.csv`, csv([['Cliente', 'RNC', 'NCF', 'Fecha', 'Vence', 'Dias vencida', 'Neto', 'Cobrado', 'Saldo'], ...data.map(c => [c.cliente, c.rnc_cedula, c.ncf, c.fecha_comprobante, c.vence, c.dias_vencida, c.monto_neto, c.cobrado, c.saldo])]));
  $('#xProv')?.addEventListener('click', () => {
    const vencido = sum['61–90'] + sum['Más de 90'];
    modal('Provisión para cuentas incobrables', `<p>Saldo vencido de más de 60 días: <b>RD$ ${m(vencido)}</b>. Registre la provisión que considere (un monto negativo la reduce).</p>
      <div class="g3"><div class="f"><label for="pvF">Fecha</label><input id="pvF" type="date" value="${fin()}"></div><div class="f"><label for="pvS">Sucursal</label><select id="pvS">${sucOpts(sucDef())}</select></div>
      <div class="f"><label for="pvM">Monto</label><input id="pvM" class="n" value="${m(vencido)}"></div></div>
      <div class="note">Para el ISR, la provisión deducible tiene límites (Art. 287 lit. g). El exceso se suma en la conciliación fiscal.</div>`, '<button class="btn p" id="pvOk">Registrar</button>', { sm: 1 });
    $('#pvOk').onclick = async () => { try { await rpc('provisionar_incobrables', { p_fecha: $('#pvF').value, p_sucursal: +$('#pvS').value, p_monto: num($('#pvM').value) }); cerrarModal(); toast('Provisión registrada.'); } catch (e) { err(e); } };
  });
};
function formCobro(c) {
  if (sinBancos()) return;
  modal('Registrar cobro', `<p><b>${esc(c.cliente)}</b> · ${esc(c.ncf)} · saldo RD$ ${m(c.saldo)}</p>
    <div class="g2"><div class="f"><label for="kbB">Depositado en</label><select id="kbB">${bancoOpts(b => b.moneda === 'DOP')}</select></div><div class="f"><label for="kbF">Fecha</label><input id="kbF" type="date" value="${hoy()}"></div>
    <div class="f"><label for="kbM">Monto recibido</label><input id="kbM" class="n" value="${m(c.saldo)}"></div><div class="f"><label for="kbD">Glosa o descuento aceptado</label><input id="kbD" class="n" value="0.00"><div class="hint">Lo que la ARS no paga y la farmacia acepta.</div></div></div>
    <div class="f"><label for="kbR">Referencia</label><input id="kbR" placeholder="Cheque, transferencia, relación de pago…"></div>
    <div class="sum"><span>Aplicado a la factura</span><b id="kbT"></b><span>Queda pendiente</span><b id="kbP"></b></div>`, '<button class="btn p" id="kbOk">Registrar cobro</button>', { sm: 1 });
  const upd = () => { const t = num($('#kbM').value) + num($('#kbD').value); $('#kbT').textContent = m(t); $('#kbP').textContent = m(c.saldo - t); };
  $('#kbM').oninput = upd; $('#kbD').oninput = upd; upd();
  $('#kbOk').onclick = async () => { $('#kbOk').disabled = true;
    try { await rpc('registrar_cobro', { p_venta: c.venta_id, p_cuenta_bancaria: +$('#kbB').value, p_fecha: $('#kbF').value, p_monto: num($('#kbM').value), p_descuento: num($('#kbD').value), p_referencia: $('#kbR').value });
      cerrarModal(); toast('Cobro registrado.'); render(); } catch (e) { err(e); $('#kbOk').disabled = false; } };
}

// ================= CAJA CHICA =================
VISTAS.cajachica = async main => {
  const [cajas, gastos, reps] = await Promise.all([q(sb.from('v_cajas_chicas').select('*').order('id')), q(sb.from('caja_chica_gastos').select('*, suplidores(nombre,rnc_cedula)').is('reposicion_id', null).order('fecha')),
    q(sb.from('caja_chica_reposiciones').select('*').gte('fecha', ini()).lte('fecha', fin()).order('fecha', { ascending: false }))]);
  const vis = cajas.filter(k => k.activa && (!S.suc || k.sucursal_id === S.suc));
  main.innerHTML = `${vis.map(k => `<div class="card" style="margin-bottom:16px"><div class="tool" style="margin:0 0 10px"><h3 style="margin:0">${esc(k.nombre)} <span class="muted" style="font-weight:400">· ${esc(cuentaTxt(cuentaPorId(k.cuenta_contable_id)))}${k.responsable ? ' · responsable: ' + esc(k.responsable) : ''}</span></h3><span class="sp"></span>
      ${puedeEscribir() ? `<button class="btn p" data-g="${k.id}">+ Gasto</button><button class="btn" data-r="${k.id}" ${+k.gastado ? '' : 'disabled'}>Reponer fondo</button>` : ''}${esAdmin() ? `<button class="btn" data-f="${k.id}">Fondo</button>` : ''}</div>
      <div class="kpis">${kpi('Fondo asignado', m(k.monto_fondo))}${kpi('Gastado sin reponer', m(k.gastado))}${kpi('Disponible en caja', m(k.disponible), +k.disponible < 0 ? '' : 'main')}${kpi('Saldo contable', m(k.saldo_contable))}</div>
      ${+k.saldo_contable !== +k.monto_fondo ? '<div class="note w">El saldo contable no coincide con el fondo asignado. Revise los saldos iniciales o use "Fondo" para ajustarlo.</div>' : ''}
      ${tabla(['Fecha', 'Beneficiario / suplidor', 'NCF', 'Concepto', 'Cuenta', '#Monto', '#ITBIS', ''], gastos.filter(g => g.caja_id === k.id).map(g => `<tr><td>${fdate(g.fecha)}</td><td>${esc(g.suplidores?.nombre || g.beneficiario || '')}</td><td>${esc(g.ncf || 'Sin NCF')}</td><td>${esc(g.descripcion)}</td>
        <td>${esc(cuentaPorId(g.cuenta_gasto_id)?.codigo)}</td><td class="n">${m(g.monto)}</td><td class="n">${m(g.itbis)}</td><td>${puedeEscribir() ? `<button class="btn s d" data-del="${g.id}">Quitar</button>` : ''}</td></tr>`), 'No hay gastos pendientes de reponer.')}</div>`).join('') || '<div class="empty">No hay cajas chicas activas para esta sucursal.</div>'}
    <div class="card"><h3>Reposiciones de ${esc(etiquetaPeriodo())}</h3>${tabla(['Fecha', 'Caja', 'Banco', 'Referencia', '#Total', '#Impuesto 0.20%', ''], reps.map(r => `<tr><td>${fdate(r.fecha)}</td><td>${esc(cajas.find(k => k.id === r.caja_id)?.nombre)}</td><td>${esc(S.bancos.find(b => b.id === r.cuenta_bancaria_id)?.nombre)}</td><td>${esc(r.referencia)}</td><td class="n">${m(r.total)}</td><td class="n">${m(r.itf)}</td><td><button class="btn s" data-as="${r.asiento_id}">Asiento</button></td></tr>`), 'Sin reposiciones este mes.')}
    <p class="hint">Al reponer, los gastos con NCF pasan al 606 del mes de la reposición con forma de pago "efectivo", y su ITBIS se adelanta si el comprobante lo permite.</p></div>`;
  accionesAsiento(main);
  $$('[data-g]', main).forEach(b => b.onclick = () => formGastoCaja(cajas.find(k => k.id === +b.dataset.g)));
  $$('[data-r]', main).forEach(b => b.onclick = () => formReponer(cajas.find(k => k.id === +b.dataset.r)));
  $$('[data-f]', main).forEach(b => b.onclick = () => formFondo(cajas.find(k => k.id === +b.dataset.f)));
  $$('[data-del]', main).forEach(b => b.onclick = async () => { if (!await confirmar('¿Quitar este gasto de la caja chica?')) return;
    try { await q(sb.from('caja_chica_gastos').delete().eq('id', +b.dataset.del)); toast('Gasto quitado.'); render(); } catch (e) { err(e); } });
};
function formGastoCaja(k) {
  const md = modal(`Gasto de ${k.nombre}`, `${datalistCuentas('dlCc', c => ['gasto', 'costo', 'activo'].includes(c.tipo))}
    <datalist id="dlSpC">${S.suplidores.filter(s => s.activo).map(s => `<option value="${esc(s.rnc_cedula + ' — ' + s.nombre)}">`).join('')}</datalist>
    <div class="g3"><div class="f"><label for="ccF">Fecha</label><input id="ccF" type="date" value="${hoy()}"></div><div class="f"><label for="ccN">NCF (si tiene)</label><input id="ccN" style="text-transform:uppercase"><div class="hint" id="hCcN">Vacío si es un gasto sin comprobante.</div></div>
    <div class="f"><label for="ccT">Tipo (606)</label><select id="ccT">${opts(TIPOS_606, 2)}</select></div></div>
    <div class="g2"><div class="f" id="wCcS"><label for="ccS">Suplidor</label><input id="ccS" list="dlSpC" placeholder="RNC o nombre"></div><div class="f" id="wCcB"><label for="ccB">Beneficiario</label><input id="ccB" placeholder="A quién se le pagó"></div></div>
    <div class="f"><label for="ccD">Concepto</label><input id="ccD" placeholder="Ej. Pasaje mensajero, agua, artículos de limpieza"></div>
    <div class="g3"><div class="f"><label for="ccC">Cuenta de gasto</label><input id="ccC" list="dlCc"></div><div class="f"><label for="ccM">Monto (sin ITBIS)</label><input id="ccM" class="n" value="0.00"></div><div class="f"><label for="ccI">ITBIS</label><input id="ccI" class="n" value="0.00"></div></div>
    <div class="sum"><span>Total pagado de la caja</span><b id="ccTot">0.00</b><span>Disponible después</span><b id="ccDisp"></b></div>`, '<button class="btn p" id="ccOk">Guardar gasto</button>');
  const upd = () => { const t = num($('#ccM').value) + num($('#ccI').value); $('#ccTot').textContent = m(t); $('#ccDisp').textContent = m(k.disponible - t);
    const n = ncfInfo($('#ccN').value), h = $('#hCcN'); if (!$('#ccN').value.trim()) { h.className = 'hint'; h.textContent = 'Vacío si es un gasto sin comprobante.'; } else if (!n.ok) { h.className = 'hint b'; h.textContent = 'Formato no válido'; } else { h.className = 'hint ok'; h.textContent = n.nombre; } };
  $$('input', md).forEach(i => i.addEventListener('input', upd)); upd();
  $('#ccOk').onclick = async () => {
    const n = $('#ccN').value.trim() ? ncfInfo($('#ccN').value) : null; if (n && !n.ok) return toast('Revise el NCF.', 'e');
    const sv = $('#ccS').value.trim(), s = sv ? S.suplidores.find(x => x.rnc_cedula === sv.split(' — ')[0].trim()) : null;
    if (n && !s) return toast('Con NCF, elija el suplidor de la lista (o créelo en Suplidores).', 'e');
    const c = cuentaDeTexto($('#ccC').value); if (!c) return toast('Elija la cuenta de gasto.', 'e');
    if (!$('#ccD').value.trim()) return toast('Indique el concepto.', 'e');
    if (num($('#ccM').value) <= 0) return toast('Indique el monto.', 'e');
    try { await q(sb.from('caja_chica_gastos').insert({ caja_id: k.id, fecha: $('#ccF').value, suplidor_id: s?.id || null, beneficiario: $('#ccB').value.trim() || null, ncf: n?.n || null,
        tipo_bienes_servicios: +$('#ccT').value, cuenta_gasto_id: c.id, monto: num($('#ccM').value), itbis: num($('#ccI').value), descripcion: $('#ccD').value.trim() }));
      cerrarModal(); toast('Gasto guardado.'); render(); } catch (e) { err(e); }
  };
}
function formReponer(k) {
  if (sinBancos()) return;
  modal(`Reponer ${k.nombre}`, `<p>Se repondrán <b>RD$ ${m(k.gastado)}</b> en gastos. Se emite un cheque o transferencia por ese monto para devolver la caja a su fondo de RD$ ${m(k.monto_fondo)}.</p>
    <div class="g2"><div class="f"><label for="rpB">Desde</label><select id="rpB">${bancoOpts(b => b.moneda === 'DOP' && b.tipo === 'banco')}</select></div><div class="f"><label for="rpF">Fecha</label><input id="rpF" type="date" value="${hoy()}"></div>
    <div class="f"><label for="rpM">Método</label><select id="rpM"><option value="cheque">Cheque</option><option value="transferencia">Transferencia</option><option value="efectivo">Efectivo</option></select></div><div class="f"><label for="rpR">Referencia</label><input id="rpR" placeholder="Núm. de cheque"></div></div>
    <label class="chk f"><input type="checkbox" id="rpI" checked> Registrar el impuesto de ${pct(tasa('itf'))} a cheques y transferencias</label>`, '<button class="btn p" id="rpOk">Reponer y contabilizar</button>', { sm: 1 });
  $('#rpOk').onclick = async () => { $('#rpOk').disabled = true;
    try { await rpc('reponer_caja', { p_caja: k.id, p_fecha: $('#rpF').value, p_cuenta_bancaria: +$('#rpB').value, p_metodo: $('#rpM').value, p_referencia: $('#rpR').value || null, p_itf: $('#rpI').checked });
      cerrarModal(); toast('Caja repuesta y contabilizada.'); render(); } catch (e) { err(e); $('#rpOk').disabled = false; } };
}
function formFondo(k) {
  modal(`Fondo de ${k.nombre}`, `<div class="g2"><div class="f"><label for="fdR">Responsable</label><input id="fdR" value="${esc(k.responsable)}"></div><div class="f"><label>&nbsp;</label><button class="btn" id="fdRok">Guardar responsable</button></div></div>
    <h3 style="font-size:15px">Aumentar o disminuir el fondo</h3><p class="hint">Fondo actual RD$ ${m(k.monto_fondo)}. Positivo = se entrega más efectivo a la caja; negativo = la caja devuelve efectivo al banco.</p>
    <div class="g3"><div class="f"><label for="fdM">Monto</label><input id="fdM" class="n"></div><div class="f"><label for="fdB">Banco</label><select id="fdB">${bancoOpts(b => b.moneda === 'DOP')}</select></div><div class="f"><label for="fdF">Fecha</label><input id="fdF" type="date" value="${hoy()}"></div></div>
    <label class="chk f"><input type="checkbox" id="fdSolo"> Solo fijar el monto del fondo, sin asiento (el saldo ya viene de los saldos iniciales)</label>`, '<button class="btn p" id="fdOk">Aplicar</button>', { sm: 1 });
  $('#fdRok').onclick = async () => { try { await q(sb.from('cajas_chicas').update({ responsable: $('#fdR').value.trim() || null }).eq('id', k.id)); toast('Guardado.'); } catch (e) { err(e); } };
  $('#fdOk').onclick = async () => { const mo = num($('#fdM').value); if (!mo) return toast('Indique el monto', 'e');
    try { if ($('#fdSolo').checked) await q(sb.from('cajas_chicas').update({ monto_fondo: mo }).eq('id', k.id));
      else await rpc('ajustar_fondo_caja', { p_caja: k.id, p_fecha: $('#fdF').value, p_cuenta_bancaria: +$('#fdB').value, p_monto: mo, p_metodo: 'cheque' });
      cerrarModal(); toast('Fondo actualizado.'); render(); } catch (e) { err(e); } };
}

// ================= NÓMINA =================
const NOM = [['sueldos', 'Sueldos'], ['horas_extras', 'Horas extras'], ['comisiones', 'Comisiones'], ['bonificaciones', 'Bonificaciones'], ['regalia', 'Regalía pascual'], ['vacaciones', 'Vacaciones'], ['otros_ingresos', 'Otros ingresos']];
const NOMD = [['afp_empleado', 'AFP empleado (2.87%)'], ['sfs_empleado', 'SFS empleado (3.04%)'], ['isr_retenido', 'ISR retenido (IR-3)'], ['infotep_empleado', 'Infotep empleado (0.5% bonif.)'], ['otros_descuentos', 'Otros descuentos (préstamos, etc.)']];
const NOMP = [['afp_patronal', 'AFP patronal (7.10%)'], ['sfs_patronal', 'SFS patronal (7.09%)'], ['srl', 'Riesgo laboral'], ['infotep_patronal', 'Infotep patronal (1%)']];
VISTAS.nomina = async main => {
  const data = await q(filtroSuc(sb.from('nominas').select('*')).gte('fecha', ini()).lte('fecha', fin()).order('fecha'));
  const t = k => data.reduce((a, n) => a + +n[k], 0);
  main.innerHTML = `<div class="note">Recursos Humanos calcula la nómina en su plataforma; aquí Contabilidad la registra con los totales de su reporte. Las retenciones quedan por pagar y se saldan en "Pago de impuestos y TSS".</div>
    <div class="kpis">${kpi('Total ingresos', m(t('total_ingresos')))}${kpi('Descuentos', m(t('total_descuentos')))}${kpi('Neto pagado o por pagar', m(t('neto')), 'main')}${kpi('Aportes patronales', m(t('aportes_patronales')))}${kpi('Costo total de nómina', m(t('total_ingresos') + t('aportes_patronales')))}</div>
    <div class="tool"><span class="muted">${esc(etiquetaPeriodo())}</span><span class="sp"></span>${puedeEscribir() ? '<button class="btn p" id="nN">+ Registrar nómina</button>' : ''}</div>
    ${tabla(['Fecha', 'Período', 'Suc.', 'Empleados', '#Ingresos', '#Descuentos', '#Neto', '#Patronal', 'Pago', ''], data.map(n => `<tr><td>${fdate(n.fecha)}</td><td>${esc(n.periodo)}</td><td>${sucNombre(n.sucursal_id)}</td><td>${n.empleados ?? ''}</td>
      <td class="n">${m(n.total_ingresos)}</td><td class="n">${m(n.total_descuentos)}</td><td class="n"><b>${m(n.neto)}</b></td><td class="n">${m(n.aportes_patronales)}</td>
      <td>${n.fecha_pago ? `<span class="pill">Pagada ${fdate(n.fecha_pago)}</span>` : '<span class="pill w">Por pagar</span>'}</td>
      <td><button class="btn s" data-as="${n.asiento_id}">Asiento</button> ${!n.fecha_pago && puedeEscribir() ? `<button class="btn s p" data-p="${n.id}">Pagar</button>` : ''}</td></tr>`), 'No hay nóminas registradas en este mes.')}`;
  accionesAsiento(main);
  $('#nN')?.addEventListener('click', formNomina);
  $$('[data-p]', main).forEach(b => b.onclick = () => { if (sinBancos()) return; const n = data.find(x => x.id === +b.dataset.p);
    modal('Pagar nómina', `<p><b>${esc(n.periodo)}</b> · neto RD$ ${m(n.neto)}</p><div class="g2"><div class="f"><label for="pnB">Desde</label><select id="pnB">${bancoOpts(x => x.moneda === 'DOP')}</select></div><div class="f"><label for="pnF">Fecha</label><input id="pnF" type="date" value="${n.fecha}"></div>
      <div class="f"><label for="pnM">Método</label><select id="pnM"><option value="transferencia">Transferencia / nómina electrónica</option><option value="cheque">Cheques</option><option value="efectivo">Efectivo</option></select></div></div>
      <label class="chk f"><input type="checkbox" id="pnI"> Registrar impuesto de ${pct(tasa('itf'))} (márquelo si el banco lo cobró en el pago de nómina)</label>`, '<button class="btn p" id="pnOk">Registrar pago</button>', { sm: 1 });
    $('#pnOk').onclick = async () => { try { await rpc('pagar_nomina', { p_nomina: n.id, p_cuenta_bancaria: +$('#pnB').value, p_fecha: $('#pnF').value, p_metodo: $('#pnM').value, p_itf: $('#pnI').checked }); cerrarModal(); toast('Pago de nómina registrado.'); render(); } catch (e) { err(e); } };
  });
};
function formNomina() {
  const campo = ([k, n]) => `<div class="f"><label for="n_${k}">${n}</label><input id="n_${k}" data-k="${k}" class="n" value="0.00"></div>`;
  const md = modal('Registrar nómina (totales del reporte de RR.HH.)', `${datalistCuentas('dlNd', c => ['activo', 'pasivo'].includes(c.tipo))}
    <div class="g4"><div class="f"><label for="nS">Sucursal</label><select id="nS">${sucOpts(sucDef())}</select></div><div class="f"><label for="nF">Fecha</label><input id="nF" type="date" value="${hoy() > fin() ? fin() : hoy()}"></div>
    <div class="f"><label for="nP">Período</label><input id="nP" value="${S.anio}-${pad(S.mes)} Q${new Date().getDate() > 15 ? 2 : 1}"><div class="hint">Ej. 2026-12 Q1 o 2026-12 mensual</div></div><div class="f"><label for="nE">Empleados</label><input id="nE" type="number" min="0"></div></div>
    <h3 style="font-size:14px;margin:6px 0">Ingresos de los empleados</h3><div class="g4">${NOM.map(campo).join('')}</div>
    <h3 style="font-size:14px;margin:6px 0">Descuentos a los empleados</h3><div class="g4">${NOMD.map(campo).join('')}<div class="f"><label for="nOd">Cuenta de otros descuentos</label><input id="nOd" list="dlNd" placeholder="Vacío = 1301 Ctas x cobrar empleados"></div></div>
    <h3 style="font-size:14px;margin:6px 0">Aportes del empleador</h3><div class="g4">${NOMP.map(campo).join('')}</div>
    <div class="f"><label for="nNo">Notas</label><input id="nNo"></div>
    <div class="sum"><span>Total ingresos</span><b id="nTi">0.00</b><span>Descuentos</span><b id="nTd">0.00</b><span>Neto a pagar</span><b id="nTn">0.00</b><span>Costo total empresa</span><b id="nTc">0.00</b></div>`, '<button class="btn p" id="nOk">Registrar y contabilizar</button>');
  const val = k => num($('#n_' + k).value); const sumar = l => l.reduce((a, [k]) => a + val(k), 0);
  const upd = () => { const i = sumar(NOM), d = sumar(NOMD), p = sumar(NOMP); $('#nTi').textContent = m(i); $('#nTd').textContent = m(d); $('#nTn').textContent = m(i - d); $('#nTc').textContent = m(i + p); };
  $$('input.n', md).forEach(x => { x.oninput = upd; x.onblur = () => { x.value = m(num(x.value)); upd(); }; });
  $('#nOk').onclick = async () => {
    const p = { sucursal_id: +$('#nS').value, fecha: $('#nF').value, periodo: $('#nP').value.trim(), empleados: +$('#nE').value || null, notas: $('#nNo').value.trim() || null };
    for (const [k] of [...NOM, ...NOMD, ...NOMP]) p[k] = val(k);
    if ($('#nOd').value.trim()) { const c = cuentaDeTexto($('#nOd').value); if (!c) return toast('Cuenta de otros descuentos no válida', 'e'); p.cuenta_otros_descuentos = c.id; }
    if (!p.periodo) return toast('Indique el período.', 'e');
    if (sumar(NOM) <= 0) return toast('Indique los ingresos de la nómina.', 'e');
    $('#nOk').disabled = true;
    try { await rpc('registrar_nomina', { p }); cerrarModal(); toast('Nómina registrada y contabilizada.'); render(); } catch (e) { err(e); $('#nOk').disabled = false; }
  };
}

// ================= PAGO DE IMPUESTOS Y TSS =================
const OBLIG = [['TSS', 'TSS (SFS, AFP, riesgo laboral, Infotep)', 'recargos_tss'], ['IR-3', 'IR-3 — ISR retenido a asalariados'], ['IR-17', 'IR-17 — Retenciones de ISR a terceros y al exterior'], ['IT-1', 'IT-1 — ITBIS (ventas − adelantos + retenido)'],
  ['IR-2', 'IR-2 — ISR anual de la sociedad'], ['ACTIVOS', 'Impuesto a los activos']];
VISTAS.obligaciones = async main => {
  const [saldos, pagos] = await Promise.all([Promise.all(OBLIG.map(([t]) => rpc('saldo_obligacion', { p_tipo: t, p_anio: S.anio, p_mes: S.mes }))),
    q(sb.from('pagos_impuestos').select('*, asientos(estado)').order('fecha', { ascending: false }).limit(60))]);
  const pagado = t => pagos.find(p => p.tipo === t && p.anio === S.anio && p.mes === S.mes && p.asientos?.estado === 'contabilizado');
  main.innerHTML = `<div class="note">Montos según los libros al ${fdate(fin())} (toda la empresa). Pagar salda las cuentas del impuesto hasta ese día; compárelos con el formulario de la DGII o la factura de la TSS antes de pagar.</div>
    <div class="tbl"><table class="stack"><thead><tr><th>Obligación de ${MESES[S.mes - 1]} ${S.anio}</th><th>Cuentas</th><th class="n">A pagar</th><th>Estado</th><th></th></tr></thead><tbody>
    ${OBLIG.map(([t, n], i) => { const tot = saldos[i].reduce((a, x) => a + +x.saldo, 0), pg = pagado(t);
      return `<tr><td><b>${esc(n)}</b></td><td>${saldos[i].map(x => `<div class="hint">${esc(x.codigo)} ${esc(x.cuenta)} ${S.sucursales.length > 1 ? '· ' + sucNombre(x.sucursal_id) : ''}: ${m(x.saldo)}</div>`).join('') || '<span class="muted">Sin saldo</span>'}</td>
        <td class="n"><b>${m(tot)}</b>${tot < 0 ? '<div class="hint">Saldo a favor</div>' : ''}</td><td>${pg ? `<span class="pill">Pagado ${fdate(pg.fecha)}</span>` : tot > 0 ? '<span class="pill w">Pendiente</span>' : ''}</td>
        <td>${!pg && tot > 0 && puedeEscribir() ? `<button class="btn s p" data-p="${t}" data-m="${tot}">Pagar</button>` : ''}</td></tr>`; }).join('')}
    <tr><td><b>Anticipo ISR</b><div class="hint">Cuota del mes (se acredita al ISR anual)</div></td><td></td><td></td><td></td><td>${puedeEscribir() ? '<button class="btn s" data-p="ANTICIPO" data-m="0">Registrar anticipo</button>' : ''}</td></tr></tbody></table></div>
    <div class="card" style="margin-top:16px"><h3>Últimos pagos</h3>${tabla(['Fecha', 'Tipo', 'Período', '#Monto', '#Recargos', '#Imp. 0.20%', 'Referencia', ''], pagos.map(p => `<tr><td>${fdate(p.fecha)}</td><td>${esc(p.tipo)}</td><td>${pad(p.mes)}/${p.anio}</td><td class="n">${m(p.monto)}</td><td class="n">${m(p.recargos)}</td><td class="n">${m(p.itf)}</td><td>${esc(p.referencia)}${p.asientos?.estado === 'anulado' ? ' <span class="pill b">Anulado</span>' : ''}</td><td><button class="btn s" data-as="${p.asiento_id}">Asiento</button></td></tr>`), 'Aún no hay pagos registrados.')}</div>`;
  accionesAsiento(main);
  $$('[data-p]', main).forEach(b => b.onclick = () => { if (sinBancos()) return; const t = b.dataset.p, mo = +b.dataset.m;
    modal(`Pagar ${t} de ${MESES[S.mes - 1]} ${S.anio}`, `${t === 'ANTICIPO' ? '<div class="f"><label for="oM">Monto del anticipo</label><input id="oM" class="n"></div>' : `<p>Monto según libros: <b>RD$ ${m(mo)}</b></p>`}
      <div class="g2"><div class="f"><label for="oB">Desde</label><select id="oB">${bancoOpts(x => x.moneda === 'DOP' && x.tipo === 'banco')}</select></div><div class="f"><label for="oF">Fecha de pago</label><input id="oF" type="date" value="${hoy()}"></div>
      <div class="f"><label for="oR">Recargos e intereses</label><input id="oR" class="n" value="0.00"></div><div class="f"><label for="oRef">Referencia / núm. de autorización</label><input id="oRef"></div></div>
      <label class="chk f"><input type="checkbox" id="oI"> Registrar impuesto de ${pct(tasa('itf'))} (márquelo solo si el banco lo cobró)</label>`, '<button class="btn p" id="oOk">Registrar pago</button>', { sm: 1 });
    $('#oOk').onclick = async () => { $('#oOk').disabled = true;
      try { await rpc('pagar_obligacion', { p_tipo: t, p_anio: S.anio, p_mes: S.mes, p_cuenta_bancaria: +$('#oB').value, p_fecha: $('#oF').value, p_recargos: num($('#oR').value), p_referencia: $('#oRef').value || null,
          p_monto: t === 'ANTICIPO' ? num($('#oM').value) : null, p_itf: $('#oI').checked }); cerrarModal(); toast('Pago registrado.'); render(); } catch (e) { err(e); $('#oOk').disabled = false; } };
  });
};

// ================= PAGOS AL EXTERIOR (609) =================
const SERV609 = { 1: ['Gastos de personal', ['Sueldos y salarios', 'Otros gastos de personal']], 2: ['Gastos por trabajos, suministros y servicios', ['Honorarios por servicios profesionales (personas morales)', 'Honorarios por servicios profesionales (personas físicas)', 'Seguridad, mensajería, transporte y otros servicios (personas físicas)', 'Seguridad, mensajería, transporte y otros servicios (personas morales)']],
  3: ['Arrendamientos', ['De inmuebles (a personas físicas)', 'De inmuebles (a personas morales)', 'Otros arrendamientos']], 4: ['Gastos de activos fijos', ['Reparación', 'Mantenimiento']],
  5: ['Gastos de representación', ['Relaciones públicas', 'Publicidad', 'Promociones', 'Otros gastos de representación']], 6: ['Gastos financieros', ['Por préstamos con bancos', 'Por préstamos con financieras', 'Por préstamos con personas físicas', 'Por préstamos con organismos internacionales', 'Otros gastos financieros']],
  7: ['Gastos de seguros', ['Gastos de seguros']], 8: ['Gastos por regalías y otros intangibles', ['Cesión / uso de marca', 'Transferencia de know-how', 'Cesión / uso de patente', 'Otras regalías']] };
VISTAS.exterior = async main => {
  const per = `${S.anio}${pad(S.mes)}`;
  const data = await q(sb.from('v_reporte_609').select('*').eq('periodo', per).order('fecha_retencion'));
  main.innerHTML = `<div class="note">Pagos a proveedores no residentes por servicios (software, publicidad en línea, licencias, asesorías). Llevan retención de ISR (${pct(tasa('isr_exterior'))} general; ${pct(tasa('isr_exterior_intangibles'))} regalías, software, publicidad digital y datos según Ley 30-26), se sustentan con comprobante de pagos al exterior (E47/B17) y se reportan en el 609 y en el IR-17. El 609 no se envía si no hubo pagos.</div>
    <div class="tool"><b>Formato 609 · ${per} · ${data.length} registros</b><span class="sp"></span><button class="btn" id="eC" ${data.length ? '' : 'disabled'}>Copiar para la plantilla DGII</button><button class="btn" id="eX" ${data.length ? '' : 'disabled'}>Descargar CSV</button>${puedeEscribir() ? '<button class="btn p" id="eN">+ Registrar pago al exterior</button>' : ''}</div>
    ${tabla(['Fecha pago', 'Proveedor', 'País', 'Servicio', 'Documento', 'NCF', '#Monto RD$', '#ISR retenido', ''], data.map(x => `<tr><td>${fdate(x.fecha_retencion.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'))}</td><td>${esc(x.razon_social)}<div class="hint">${esc(x.id_tributaria)}</div></td><td>${esc(x.pais)}</td><td>${x.tipo_servicio} · ${esc(x.detalle_servicio)}</td><td>${esc(x.numero_documento)}</td><td>${esc(x.ncf)}</td><td class="n">${m(x.monto)}</td><td class="n">${m(x.isr_retenido)}</td><td>${x.parte_relacionada === 1 ? '<span class="pill w">Relacionada</span>' : ''}</td></tr>`), 'No hay pagos al exterior en este mes.')}`;
  const cab = ['Razon social', 'Tipo ID tributaria', 'ID tributaria', 'Pais', 'Tipo servicio', 'Detalle servicio', 'Parte relacionada', 'Numero documento', 'Fecha documento', 'Monto facturado', 'Fecha retencion ISR', 'Renta presunta', 'ISR retenido'];
  const fila = x => [x.razon_social, x.tipo_id_tributaria, x.id_tributaria, x.pais, x.tipo_servicio, x.detalle_servicio, x.parte_relacionada, x.numero_documento, x.fecha_documento, (+x.monto).toFixed(2), x.fecha_retencion, (+x.renta_presunta).toFixed(2), (+x.isr_retenido).toFixed(2)];
  $('#eX').onclick = () => descargar(`609_${per}.csv`, csv([cab, ...data.map(fila)]));
  $('#eC').onclick = async () => { try { await navigator.clipboard.writeText(data.map(x => fila(x).join('\t')).join('\n')); toast('Copiado. Péguelo en la hoja de detalle de la herramienta 609.'); } catch { toast('No se pudo copiar; use Descargar CSV.', 'e'); } };
  $('#eN')?.addEventListener('click', formExterior);
};
function formExterior() {
  if (sinBancos()) return;
  const md = modal('Pago a proveedor del exterior', `${datalistCuentas('dlEx', c => ['gasto', 'costo', 'activo'].includes(c.tipo))}
    <div class="g3"><div class="f" style="grid-column:span 2"><label for="xR">Proveedor (razón social)</label><input id="xR"></div><div class="f"><label for="xS">Sucursal</label><select id="xS">${sucOpts(sucDef())}</select></div>
    <div class="f"><label for="xTi">Tipo</label><select id="xTi"><option value="2">Persona jurídica</option><option value="1">Persona física</option></select></div><div class="f"><label for="xId">ID tributaria (NIT / pasaporte)</label><input id="xId"></div><div class="f"><label for="xP">País (código ISO, ej. US)</label><input id="xP" maxlength="2" style="text-transform:uppercase" value="US"></div></div>
    <div class="g2"><div class="f"><label for="xT">Tipo de servicio</label><select id="xT">${Object.entries(SERV609).map(([k, v]) => `<option value="${k}">${k} — ${esc(v[0])}</option>`).join('')}</select></div><div class="f"><label for="xD">Detalle del servicio</label><select id="xD"></select></div></div>
    <div class="g4"><div class="f"><label for="xDoc">Núm. factura / contrato</label><input id="xDoc"></div><div class="f"><label for="xFd">Fecha del documento</label><input id="xFd" type="date" value="${hoy()}"></div><div class="f"><label for="xFp">Fecha de pago</label><input id="xFp" type="date" value="${hoy()}"></div>
    <div class="f"><label for="xN">Comprobante E47 / B17</label><input id="xN" style="text-transform:uppercase"></div></div>
    <div class="g4"><div class="f"><label for="xMo">Moneda</label><select id="xMo"><option>USD</option><option>EUR</option><option>DOP</option></select></div><div class="f"><label for="xMm">Monto facturado (moneda)</label><input id="xMm" class="n"></div><div class="f"><label for="xTc">Tasa</label><input id="xTc" class="n"></div><div class="f"><label>Monto en RD$</label><input id="xRd" class="n" disabled></div></div>
    <div class="g4"><div class="f"><label for="xRp">Renta presunta (base)</label><input id="xRp" class="n"><div class="hint">Normalmente el 100% del monto.</div></div><div class="f"><label for="xTr">% retención ISR</label><input id="xTr" class="n"><div class="hint">Regalías, software, publicidad en línea y datos: tasa reducida (Ley 30-26). Ajústela si no aplica.</div></div><div class="f"><label for="xIsr">ISR retenido</label><input id="xIsr" class="n"></div>
    <div class="f"><label class="chk" style="margin-top:24px"><input type="checkbox" id="xAs"> La farmacia asume el ISR</label></div></div>
    <div class="g3"><div class="f"><label for="xC">Cuenta de gasto</label><input id="xC" list="dlEx"></div><div class="f"><label for="xB">Pagado desde</label><select id="xB">${bancoOpts()}</select></div><div class="f"><label class="chk" style="margin-top:24px"><input type="checkbox" id="xRel"> Parte relacionada</label></div></div>`, '<button class="btn p" id="xOk">Registrar y contabilizar</button>');
  const tasaRet = () => { $('#xTr').value = pct(+$('#xT').value === 8 || $('#xD').value === 'Publicidad' ? tasa('isr_exterior_intangibles', $('#xFp').value) : tasa('isr_exterior', $('#xFp').value)).replace('%', ''); calc(); };
  const det = () => { $('#xD').innerHTML = SERV609[$('#xT').value][1].map(d => `<option>${esc(d)}</option>`).join(''); tasaRet(); };
  $('#xD').onchange = tasaRet;
  const calc = (manual) => { const mo = $('#xMo').value; if (mo === 'DOP') $('#xTc').value = '1'; else if (!num($('#xTc').value)) $('#xTc').value = tasaCambio(mo, $('#xFp').value) || '';
    const rd = r2(num($('#xMm').value) * (parseFloat($('#xTc').value) || 0)); $('#xRd').value = m(rd);
    if (manual !== 'rp') $('#xRp').value = m(rd); $('#xIsr').value = m(r2(num($('#xRp').value) * num($('#xTr').value) / 100)); };
  $('#xT').onchange = det; $('#xMo').onchange = () => { $('#xTc').value = ''; calc(); }; $('#xFp').onchange = det;
  ['#xMm', '#xTc', '#xTr'].forEach(s => $(s).oninput = () => calc()); $('#xRp').oninput = () => calc('rp'); det();
  $('#xOk').onclick = async () => {
    const c = cuentaDeTexto($('#xC').value); if (!c) return toast('Elija la cuenta de gasto.', 'e');
    if (!$('#xR').value.trim() || !$('#xDoc').value.trim()) return toast('Indique proveedor y número de documento.', 'e');
    const n = $('#xN').value.trim(); if (n && !/^(B17\d{8}|E47\d{10})$/i.test(n)) return toast('El comprobante debe ser B17 o E47.', 'e');
    const tc = parseFloat($('#xTc').value), mm = num($('#xMm').value); if (!(tc > 0) || mm <= 0) return toast('Indique monto y tasa.', 'e');
    const p = { sucursal_id: +$('#xS').value, fecha_documento: $('#xFd').value, fecha_pago: $('#xFp').value, razon_social: $('#xR').value.trim(), tipo_id_tributaria: +$('#xTi').value, id_tributaria: $('#xId').value.trim() || null,
      pais: $('#xP').value.trim().toUpperCase(), tipo_servicio: +$('#xT').value, detalle_servicio: $('#xD').value, parte_relacionada: $('#xRel').checked, numero_documento: $('#xDoc').value.trim(), ncf: n || null,
      moneda: $('#xMo').value, monto_moneda: mm, tasa_cambio: tc, monto: r2(mm * tc), renta_presunta: num($('#xRp').value), tasa_retencion: num($('#xTr').value) / 100, isr_retenido: num($('#xIsr').value),
      isr_asumido: $('#xAs').checked, cuenta_gasto_id: c.id, cuenta_bancaria_id: +$('#xB').value, metodo: 'transferencia' };
    $('#xOk').disabled = true;
    try { await rpc('registrar_pago_exterior', { p }); cerrarModal(); toast('Pago al exterior registrado.'); render(); } catch (e) { err(e); $('#xOk').disabled = false; }
  };
}

// ================= ACTIVOS FIJOS =================
const CATS = { 1: ['Categoría 1 — Edificaciones (5%)', '1501-01', '1601-01', '6004-01', 240], 2: ['Categoría 2 — Mobiliario, equipos de oficina, computadoras, vehículos livianos (25%)', '1502-01', '1602-01', '6004-02', 48],
  3: ['Categoría 3 — Otros activos: equipos, estantes, neveras, maquinaria (15%)', '153001', '1603', '6004-03', 84], 0: ['No depreciable — terrenos', '15801', '', '', 0] };
VISTAS.activos = async main => {
  const data = await q(filtroSuc(sb.from('v_activos_fijos').select('*')).order('codigo'));
  const act = data.filter(a => a.estado === 'activo'), t = k => act.reduce((s, a) => s + +a[k], 0);
  main.innerHTML = `<div class="kpis">${kpi('Costo de activos en uso', m(t('costo')))}${kpi('Depreciación acumulada', m(t('dep_acumulada')))}${kpi('Valor en libros', m(t('valor_libros')), 'main')}${kpi('Depreciación mensual', m(t('dep_mensual')))}</div>
    <div class="tool"><input type="search" id="aQ" placeholder="Buscar activo"><label class="chk" style="margin:0"><input type="checkbox" id="aB"> Ver dados de baja</label><span class="sp"></span>
      ${puedeEscribir() ? `<button class="btn" id="aDep">Depreciar ${MESES[S.mes - 1]} ${S.anio}</button><button class="btn p" id="aN">+ Nuevo activo</button>` : ''}</div><div id="aL"></div>
    <p class="hint">Depreciación contable en línea recta desde el mes siguiente a la compra. La depreciación fiscal (Art. 287) se calcula aparte en "Cierre mensual y anual".</p>`;
  const pinta = () => { const f = $('#aQ').value.toLowerCase(), b = $('#aB').checked;
    $('#aL').innerHTML = tabla(['Código', 'Descripción', 'Suc.', 'Cat.', 'Adquirido', '#Costo', '#Dep. acumulada', '#Valor libros', '#Dep. mensual', 'Estado', ''], data.filter(a => (b || a.estado === 'activo') && (!f || (a.codigo + ' ' + a.descripcion).toLowerCase().includes(f))).map(a => `<tr><td>${esc(a.codigo)}</td><td>${esc(a.descripcion)}</td><td>${sucNombre(a.sucursal_id)}</td><td>${a.categoria || '—'}</td><td>${fdate(a.fecha_adquisicion)}</td>
      <td class="n">${m(a.costo)}</td><td class="n">${m(a.dep_acumulada)}</td><td class="n">${m(a.valor_libros)}</td><td class="n">${m(a.dep_mensual)}</td><td>${a.estado === 'activo' ? '<span class="pill">En uso</span>' : `<span class="pill g">${esc(a.estado)} ${fdate(a.fecha_baja)}</span>`}</td>
      <td>${a.estado === 'activo' && puedeEscribir() ? `<button class="btn s d" data-b="${a.id}">Dar de baja</button>` : a.asiento_baja_id ? `<button class="btn s" data-as="${a.asiento_baja_id}">Asiento</button>` : ''}</td></tr>`), 'No hay activos fijos registrados.');
    accionesAsiento($('#aL'));
    $$('[data-b]', main).forEach(x => x.onclick = () => formBaja(data.find(a => a.id === +x.dataset.b))); };
  pinta(); $('#aQ').oninput = pinta; $('#aB').onchange = pinta;
  $('#aN')?.addEventListener('click', formActivo);
  $('#aDep')?.addEventListener('click', async () => { if (!await confirmar(`¿Contabilizar la depreciación de ${MESES[S.mes - 1]} ${S.anio}? Se hace un asiento por sucursal; los activos ya depreciados en el mes se omiten.`)) return;
    try { const n = await rpc('depreciar_mes', { p_anio: S.anio, p_mes: S.mes }); toast(n ? `Depreciación registrada para ${n} activo(s).` : 'No había activos por depreciar este mes.'); render(); } catch (e) { err(e); } });
};
function formActivo() {
  const md = modal('Nuevo activo fijo', `${datalistCuentas('dlAf', c => c.tipo === 'activo' && c.codigo.startsWith('15'))}${datalistCuentas('dlAd', c => c.codigo.startsWith('16'))}${datalistCuentas('dlAg', c => c.tipo === 'gasto')}
    <div class="g3"><div class="f"><label for="afC">Código</label><input id="afC" placeholder="AF-001"></div><div class="f" style="grid-column:span 2"><label for="afD">Descripción</label><input id="afD" placeholder="Nevera para vacunas marca X"></div></div>
    <div class="g2"><div class="f"><label for="afK">Categoría fiscal</label><select id="afK">${[2, 3, 1, 0].map(k => `<option value="${k}">${esc(CATS[k][0])}</option>`).join('')}</select></div><div class="f"><label for="afS">Sucursal</label><select id="afS">${sucOpts(sucDef())}</select></div></div>
    <div class="g4"><div class="f"><label for="afF">Fecha de adquisición</label><input id="afF" type="date" value="${hoy()}"></div><div class="f"><label for="afM">Costo</label><input id="afM" class="n"></div><div class="f"><label for="afV">Vida útil (meses)</label><input id="afV" type="number" min="1"></div><div class="f"><label for="afR">Valor residual</label><input id="afR" class="n" value="0.00"></div></div>
    <div class="g3"><div class="f"><label for="afA">Cuenta del activo</label><input id="afA" list="dlAf"></div><div class="f"><label for="afDa">Depreciación acumulada</label><input id="afDa" list="dlAd"></div><div class="f"><label for="afG">Gasto de depreciación</label><input id="afG" list="dlAg"></div></div>
    <div class="f"><label for="afI">Depreciación acumulada al pasar al sistema (si viene de QuickBooks)</label><input id="afI" class="n" value="0.00"><div class="hint">Solo para activos que ya tenían depreciación antes de empezar a usar esta plataforma.</div></div>
    <div class="note">Este registro es la ficha del activo. La compra se contabiliza aparte en "Compras y gastos" (tipo 606: 10 — Adquisiciones de activos) usando la cuenta del activo, o ya viene en los saldos iniciales.</div>`, '<button class="btn p" id="afOk">Guardar</button>');
  const pre = () => { const k = CATS[$('#afK').value]; $('#afA').value = cuentaTxt(S.cuentas.find(c => c.codigo === k[1])); $('#afDa').value = cuentaTxt(S.cuentas.find(c => c.codigo === k[2])); $('#afG').value = cuentaTxt(S.cuentas.find(c => c.codigo === k[3])); $('#afV').value = k[4] || '';
    $('#afDa').disabled = $('#afG').disabled = $('#afV').disabled = $('#afK').value === '0'; };
  $('#afK').onchange = pre; pre();
  $('#afOk').onclick = async () => {
    const k = +$('#afK').value, a = cuentaDeTexto($('#afA').value), d = cuentaDeTexto($('#afDa').value), g = cuentaDeTexto($('#afG').value);
    if (!a) return toast('Elija la cuenta del activo.', 'e'); if (k && (!d || !g)) return toast('Elija las cuentas de depreciación.', 'e');
    if (!$('#afD').value.trim() || num($('#afM').value) <= 0) return toast('Indique descripción y costo.', 'e');
    try { await q(sb.from('activos_fijos').insert({ codigo: $('#afC').value.trim() || null, descripcion: $('#afD').value.trim(), sucursal_id: +$('#afS').value, categoria: k, cuenta_activo_id: a.id, cuenta_dep_acum_id: k ? d.id : null, cuenta_gasto_dep_id: k ? g.id : null,
        fecha_adquisicion: $('#afF').value, costo: num($('#afM').value), valor_residual: num($('#afR').value), vida_util_meses: k ? +$('#afV').value : null, dep_acum_inicial: num($('#afI').value) }));
      cerrarModal(); toast('Activo registrado.'); render(); } catch (e) { err(e); }
  };
}
function formBaja(a) {
  modal(`Dar de baja: ${a.descripcion}`, `${datalistCuentas('dlBj', c => c.tipo === 'activo')}<p>Costo RD$ ${m(a.costo)} · depreciación acumulada RD$ ${m(a.dep_acumulada)} · valor en libros <b>RD$ ${m(a.valor_libros)}</b></p>
    <div class="g2"><div class="f"><label for="bjF">Fecha</label><input id="bjF" type="date" value="${hoy()}"></div><div class="f"><label for="bjV">Precio de venta (0 si se retira o se daña)</label><input id="bjV" class="n" value="0.00"></div></div>
    <div class="f"><label for="bjC">Cuenta donde entra el dinero</label><input id="bjC" list="dlBj" placeholder="Ej. 1001-10 Banco BHD"></div><div class="f"><label for="bjM">Motivo</label><input id="bjM"></div>
    <div class="hint">La diferencia contra el valor en libros va a ganancia (4901) o pérdida (6008-01). Si lo vende, emita la factura con su e-CF y regístrela en Ventas como ingreso por venta de activo.</div>`, '<button class="btn p d" id="bjOk">Dar de baja</button>', { sm: 1 });
  $('#bjOk').onclick = async () => { const v = num($('#bjV').value), c = $('#bjC').value.trim() ? cuentaDeTexto($('#bjC').value) : null;
    if (v > 0 && !c) return toast('Elija la cuenta donde entra el dinero.', 'e');
    try { await rpc('dar_baja_activo', { p_activo: a.id, p_fecha: $('#bjF').value, p_valor_venta: v, p_cuenta_cobro: c?.id || null, p_motivo: $('#bjM').value.trim() || null }); cerrarModal(); toast('Activo dado de baja.'); render(); } catch (e) { err(e); } };
}

// ================= CONCILIACIÓN BANCARIA CON ESTADO DEL BANCO =================
let XLSX_P = null;
const cargarXlsx = () => XLSX_P ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => { XLSX_P = null; no(new Error('No se pudo cargar el lector de Excel. Revise la conexión.')); }; document.head.append(s); });
const montoTxt = v => { if (typeof v === 'number') return r2(v); let s = String(v ?? '').trim(); if (!s) return 0; const neg = /^\(.*\)$/.test(s) || /-\s*$/.test(s) || /^-/.test(s);
  s = s.replace(/[()\s$RDUS-]/g, ''); if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); const n = parseFloat(s); return isNaN(n) ? 0 : r2(neg ? -n : n); };
const fechaTxt = (v, fmt) => { if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const s = String(v ?? '').trim(); let x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s); if (x) return `${x[1]}-${pad(+x[2])}-${pad(+x[3])}`;
  x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s); if (x) { const y = x[3].length === 2 ? '20' + x[3] : x[3]; const [d, mm] = fmt === 'mdy' ? [x[2], x[1]] : [x[1], x[2]]; return `${y}-${pad(+mm)}-${pad(+d)}`; } return null; };
VISTAS.conciliacion = async main => {
  await cargarMaestros();
  const bancos = S.bancos.filter(b => b.activa && b.tipo === 'banco');
  if (!bancos.length) { main.innerHTML = '<div class="empty">No hay cuentas bancarias registradas.</div>'; return; }
  let bId = +(sessionStorage.getItem('fj_conc_b') || bancos[0].id); if (!bancos.find(b => b.id === bId)) bId = bancos[0].id;
  main.innerHTML = `<div class="tool"><label for="cbB" style="margin:0">Cuenta</label><select id="cbB" style="width:auto">${bancos.map(b => `<option value="${b.id}" ${b.id === bId ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select><span class="muted">${MESES[S.mes - 1]} ${S.anio}</span><span class="sp"></span><span id="cbAcc"></span></div><div id="cbR"></div>`;
  $('#cbB').onchange = () => { sessionStorage.setItem('fj_conc_b', $('#cbB').value); render(); };
  const b = bancos.find(x => x.id === bId);
  const ext = await q(sb.from('extractos').select('*').eq('cuenta_bancaria_id', b.id).eq('anio', S.anio).eq('mes', S.mes).maybeSingle());
  if (!ext) return pantallaCarga(b);
  const [lin, lib, res] = await Promise.all([q(sb.from('extracto_lineas').select('*').eq('extracto_id', ext.id).order('fecha').order('id')),
    rpc('lineas_libro_banco', { p_cuenta_bancaria: b.id, p_anio: S.anio, p_mes: S.mes }), rpc('resumen_conciliacion', { p_extracto: ext.id })]);
  const conc = +res.saldo_banco + +res.depositos_transito - +res.cheques_circulacion - +res.banco_no_registrado_entradas + +res.banco_no_registrado_salidas;
  const dif = r2(conc - +res.saldo_libros);
  $('#cbAcc').innerHTML = puedeEscribir() ? '<button class="btn" id="cbAuto">Puntear automáticamente</button><button class="btn d" id="cbDel">Borrar estado cargado</button>' : '';
  let selB = null, selL = null;
  $('#cbR').innerHTML = `<div class="kpis">${kpi('Saldo según banco', m(res.saldo_banco))}${kpi('+ Depósitos en tránsito', m(res.depositos_transito))}${kpi('− Cheques/pagos en circulación', m(res.cheques_circulacion))}${kpi('∓ Partidas del banco sin registrar', m(+res.banco_no_registrado_salidas - +res.banco_no_registrado_entradas))}${kpi('Saldo conciliado', m(conc))}${kpi('Saldo en libros', m(res.saldo_libros))}${kpi('Diferencia', m(dif), dif ? '' : 'main')}</div>
    <div class="note ${dif ? 'w' : ''}">${res.punteadas} de ${res.lineas} partidas del banco punteadas. ${dif ? 'Puntee las partidas iguales y registre en libros los cargos, comisiones o depósitos que solo aparecen en el banco.' : 'La conciliación cuadra.'} Seleccione una partida del banco y una de libros con el mismo monto, y pulse "Puntear".</div>
    <div class="tool"><span class="sp"></span>${puedeEscribir() ? '<button class="btn p" id="cbP" disabled>Puntear selección</button>' : ''}</div>
    <div class="cols eq"><div class="card"><h3>Estado del banco</h3><div class="tbl" style="max-height:60vh"><table><thead><tr><th>Fecha</th><th>Descripción</th><th class="n">Monto</th><th></th></tr></thead><tbody>
      ${lin.map(x => `<tr data-xb="${x.id}" class="${x.linea_libro_id ? 'ok' : 'sel'}" style="${x.linea_libro_id ? 'opacity:.55' : 'cursor:pointer'}"><td>${fdate(x.fecha)}</td><td>${esc(x.descripcion)}${x.referencia ? `<div class="hint">${esc(x.referencia)}</div>` : ''}</td><td class="n">${m(x.monto)}</td>
        <td>${x.linea_libro_id ? (puedeEscribir() ? `<button class="btn s" data-qp="${x.id}">✓ Quitar</button>` : '✓') : puedeEscribir() ? `<button class="btn s" data-rg="${x.id}">Registrar</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3>Libros (${esc(cuentaTxt(cuentaPorId(b.cuenta_contable_id)))})</h3><div class="tbl" style="max-height:60vh"><table><thead><tr><th>Fecha</th><th>Asiento</th><th>Descripción</th><th class="n">Monto</th></tr></thead><tbody>
      ${lib.map(x => `<tr data-xl="${x.linea_id}" style="${x.extracto_linea_id ? 'opacity:.55' : 'cursor:pointer'}" ${x.extracto_linea_id ? 'data-hecho="1"' : ''}><td>${fdate(x.fecha)}${x.fecha < `${S.anio}-${pad(S.mes)}-01` ? ' <span class="pill w">anterior</span>' : ''}</td><td>${x.numero}</td><td style="font-size:13px">${esc(x.descripcion)}</td><td class="n" style="white-space:nowrap">${m(x.monto)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Sin movimientos en libros.</td></tr>'}</tbody></table></div></div></div>`;
  const marca = () => { $$('[data-xb]', main).forEach(r => r.style.background = +r.dataset.xb === selB ? '#e6f4ee' : ''); $$('[data-xl]', main).forEach(r => r.style.background = +r.dataset.xl === selL ? '#e6f4ee' : '');
    const p = $('#cbP'); if (p) { const xb = lin.find(x => x.id === selB), xl = lib.find(x => x.linea_id === selL); p.disabled = !(xb && xl); p.textContent = xb && xl && r2(xb.monto - xl.monto) ? `Puntear (diferencia ${m(xb.monto - xl.monto)})` : 'Puntear selección'; } };
  $$('[data-xb]', main).forEach(r => r.onclick = e => { if (e.target.closest('button') || lin.find(x => x.id === +r.dataset.xb).linea_libro_id) return; selB = +r.dataset.xb === selB ? null : +r.dataset.xb; marca(); });
  $$('[data-xl]', main).forEach(r => r.onclick = () => { if (r.dataset.hecho) return; selL = +r.dataset.xl === selL ? null : +r.dataset.xl; marca(); });
  $('#cbP')?.addEventListener('click', async () => { const xb = lin.find(x => x.id === selB), xl = lib.find(x => x.linea_id === selL);
    if (r2(xb.monto - xl.monto) && !await confirmar(`Los montos no son iguales (diferencia ${m(xb.monto - xl.monto)}). ¿Puntear de todas formas?`)) return;
    try { await q(sb.from('extracto_lineas').update({ linea_libro_id: selL }).eq('id', selB)); render(); } catch (e) { err(e); } });
  $$('[data-qp]', main).forEach(x => x.onclick = async () => { try { await q(sb.from('extracto_lineas').update({ linea_libro_id: null }).eq('id', +x.dataset.qp)); render(); } catch (e) { err(e); } });
  $$('[data-rg]', main).forEach(x => x.onclick = () => { const l = lin.find(y => y.id === +x.dataset.rg);
    modal('Registrar en libros una partida del banco', `${datalistCuentas('dlRg')}<p>${fdate(l.fecha)} · ${esc(l.descripcion)} · <b>${m(l.monto)}</b></p>
      <div class="f"><label for="rgC">Cuenta contrapartida</label><input id="rgC" list="dlRg" value="${esc(cuentaTxt(S.cuentas.find(c => c.codigo === (l.monto < 0 ? (/impuesto|dgii|0[.,]15|0[.,]20|ley/i.test(l.descripcion) ? '6007-02' : '6007-01') : '4601'))))}"><div class="hint">Comisiones: 6007-01 · impuesto a transferencias: 6007-02 · intereses ganados: 4601 · depósito de ventas: 101 · liquidación de tarjetas: 11102.</div></div>
      <div class="f"><label for="rgD">Descripción</label><input id="rgD" value="${esc(l.descripcion)}"></div>`, '<button class="btn p" id="rgOk">Registrar y puntear</button>', { sm: 1 });
    $('#rgOk').onclick = async () => { const c = cuentaDeTexto($('#rgC').value); if (!c) return toast('Elija la cuenta', 'e');
      try { await rpc('registrar_desde_extracto', { p_linea: l.id, p_cuenta_contrapartida: c.id, p_descripcion: $('#rgD').value }); cerrarModal(); toast('Registrado y punteado.'); render(); } catch (e) { err(e); } }; });
  $('#cbAuto')?.addEventListener('click', async () => { try { const n = await rpc('auto_puntear', { p_extracto: ext.id }); toast(`${n} partida(s) punteadas automáticamente.`); render(); } catch (e) { err(e); } });
  $('#cbDel')?.addEventListener('click', async () => { if (!await confirmar('¿Borrar el estado bancario cargado de este mes y su punteo? Los asientos registrados desde él se mantienen.')) return;
    try { await q(sb.from('extractos').delete().eq('id', ext.id)); toast('Estado borrado.'); render(); } catch (e) { err(e); } });
};
function pantallaCarga(b) {
  const R = $('#cbR');
  R.innerHTML = `<div class="card"><h3>Subir el estado del banco de ${MESES[S.mes - 1]} ${S.anio}</h3>
    <p class="hint">Descargue el estado de cuenta desde la banca en línea en Excel (.xlsx, .xls) o CSV y súbalo aquí. Luego indique qué columna es la fecha, la descripción y los montos.</p>
    ${puedeEscribir() ? `<div class="g3"><div class="f"><label for="upF">Archivo del banco</label><input id="upF" type="file" accept=".xlsx,.xls,.csv,.txt"></div><div class="f"><label for="upFmt">Formato de fecha</label><select id="upFmt"><option value="dmy">Día/mes/año</option><option value="mdy">Mes/día/año</option></select></div>
      <div class="f"><label for="upSf">Saldo final según el banco</label><input id="upSf" class="n"></div></div><div id="upMap"></div>` : '<div class="empty">Aún no se ha cargado el estado de este mes.</div>'}</div>`;
  let filas = [];
  $('#upF')?.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const X = await cargarXlsx(), buf = await f.arrayBuffer();
      const wb = /\.(csv|txt)$/i.test(f.name) ? X.read(new TextDecoder(/\uFFFD/.test(new TextDecoder('utf-8').decode(buf)) ? 'windows-1252' : 'utf-8').decode(buf), { type: 'string', raw: true })
        : X.read(buf, { type: 'array', cellDates: true });
      filas = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }).filter(r => r.some(c => String(c).trim() !== ''));
    } catch (ex) { return err(ex); }
    let h = filas.findIndex(r => r.filter(c => /fecha|date/i.test(String(c))).length && r.filter(c => String(c).trim()).length >= 3); if (h < 0) h = 0;
    const cab = filas[h].map((c, i) => String(c).trim() || `Columna ${i + 1}`);
    const busca = re => cab.findIndex(c => re.test(c));
    const sel = (id, n, re) => `<div class="f"><label for="${id}">${n}</label><select id="${id}"><option value="-1">—</option>${cab.map((c, i) => `<option value="${i}" ${i === busca(re) ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`;
    $('#upMap').innerHTML = `<div class="g4"><div class="f"><label for="upH">Fila de títulos</label><input id="upH" type="number" min="1" value="${h + 1}"></div>${sel('upCf', 'Fecha', /fecha|date/i)}${sel('upCd', 'Descripción', /descrip|concepto|detalle|transac/i)}${sel('upCr', 'Referencia', /refer|docum|n[uú]m|cheque/i)}</div>
      <div class="g4">${sel('upCdb', 'Débitos (salidas)', /d[eé]bito|retiro|cargo|salida|debit/i)}${sel('upCcr', 'Créditos (entradas)', /cr[eé]dito|dep[oó]sito|entrada|abono|credit/i)}${sel('upCm', 'o Monto con signo', /^monto$|importe|amount|valor/i)}
        <div class="f"><label class="chk" style="margin-top:24px"><input type="checkbox" id="upInv"> El monto viene al revés (positivo = salida)</label></div></div><div id="upPrev"></div><button class="btn p" id="upOk">Guardar estado bancario</button>`;
    const leer = () => { const hh = +$('#upH').value - 1, g = id => +$(id).value, fmt = $('#upFmt').value; const cf = g('#upCf'), cd = g('#upCd'), cr = g('#upCr'), cdb = g('#upCdb'), ccr = g('#upCcr'), cm = g('#upCm');
      return filas.slice(hh + 1).map(r => { const fe = cf >= 0 ? fechaTxt(r[cf], fmt) : null; let mo = cm >= 0 ? montoTxt(r[cm]) : (ccr >= 0 ? Math.abs(montoTxt(r[ccr])) : 0) - (cdb >= 0 ? Math.abs(montoTxt(r[cdb])) : 0);
        if ($('#upInv').checked) mo = -mo; return { fecha: fe, descripcion: cd >= 0 ? String(r[cd]).trim() : null, referencia: cr >= 0 ? String(r[cr]).trim() || null : null, monto: r2(mo) }; }).filter(x => x.fecha && x.monto); };
    const prev = () => { const l = leer(), ent = l.filter(x => x.monto > 0).reduce((a, x) => a + x.monto, 0), sal = l.filter(x => x.monto < 0).reduce((a, x) => a - x.monto, 0);
      const fuera = l.filter(x => !x.fecha.startsWith(`${S.anio}-${pad(S.mes)}`)).length;
      $('#upPrev').innerHTML = `<div class="note ${fuera ? 'w' : ''}">${l.length} movimientos · entradas ${m(ent)} · salidas ${m(sal)}${fuera ? ` · ${fuera} con fecha fuera de ${MESES[S.mes - 1]} (revise el formato de fecha)` : ''}</div>
        ${tabla(['Fecha', 'Descripción', 'Referencia', '#Monto'], l.slice(0, 8).map(x => `<tr><td>${fdate(x.fecha)}</td><td>${esc(x.descripcion)}</td><td>${esc(x.referencia)}</td><td class="n">${m(x.monto)}</td></tr>`))}`; };
    $$('#upMap select, #upMap input, #upFmt').forEach(x => x.onchange = prev); prev();
    $('#upOk').onclick = async () => { const l = leer(); if (!l.length) return toast('No se encontraron movimientos. Revise las columnas.', 'e');
      if (!$('#upSf').value.trim()) return toast('Indique el saldo final según el banco.', 'e');
      $('#upOk').disabled = true;
      try { const x = (await q(sb.from('extractos').insert({ cuenta_bancaria_id: b.id, anio: S.anio, mes: S.mes, archivo: f.name, saldo_final: montoTxt($('#upSf').value) }).select()))[0];
        for (let i = 0; i < l.length; i += 500) await q(sb.from('extracto_lineas').insert(l.slice(i, i + 500).map(y => ({ ...y, extracto_id: x.id }))));
        const n = await rpc('auto_puntear', { p_extracto: x.id }); toast(`Estado cargado: ${l.length} movimientos, ${n} punteados automáticamente.`); render();
      } catch (ex) { err(ex); $('#upOk').disabled = false; } };
  });
}

// ================= CIERRE MENSUAL Y ANUAL =================
VISTAS.cierre = async main => {
  const A = S.anio, M = S.mes, F = fin();
  const [sm, costos, cf, df, aj, rel] = await Promise.all([rpc('saldos_moneda', { p_corte: F }), Promise.all(S.sucursales.map(s => rpc('calculo_costo_ventas', { p_anio: A, p_mes: M, p_sucursal: s.id, p_inventario_final: null }))),
    rpc('conciliacion_fiscal', { p_anio: A, p_mitad_adiciones: true }), rpc('depreciacion_fiscal', { p_anio: A, p_mitad_adiciones: true }), q(sb.from('ajustes_fiscales').select('*').eq('anio', A).order('id')), rpc('reporte_relacionadas', { p_anio: A })]);
  const ajPend = sm.reduce((a, x) => a + Math.abs(+x.ajuste || 0), 0);
  const isr = +cf.isr_liquidado, act = +cf.impuesto_activos, mayor = Math.max(isr, act);
  main.innerHTML = `<h2 style="font-size:18px;margin:0 0 10px">Cierre de ${MESES[M - 1]} ${A}</h2>
    <div class="cols"><div class="card"><h3>1. Revaluación de moneda extranjera</h3>${sm.length ? tabla(['Cuenta', 'Suc.', '#Saldo moneda', '#Saldo RD$', 'Tasa', '#Ajuste'], sm.map(x => `<tr><td>${esc(x.codigo)} ${esc(x.cuenta)}</td><td>${sucNombre(x.sucursal_id)}</td><td class="n">${esc(x.moneda)} ${m(x.saldo_moneda)}</td><td class="n">${m(x.saldo_dop)}</td><td>${x.tasa ?? '<span class="pill b">Falta</span>'}</td><td class="n">${m(x.ajuste)}</td></tr>`)) + (puedeEscribir() && ajPend >= 0.01 ? '<button class="btn p" id="cRv">Contabilizar revaluación</button>' : '<p class="hint">Sin ajuste pendiente.</p>') : '<p class="muted">No hay cuentas en moneda extranjera con saldo.</p>'}
      <p class="hint">Use la tasa de cierre del Banco Central (regístrela en "Tasas y monedas").</p></div>
    <div class="card"><h3>2. Depreciación del mes</h3><p>Contabiliza la depreciación de todos los activos en uso.</p>${puedeEscribir() ? '<button class="btn p" id="cDp">Depreciar ' + MESES[M - 1] + '</button>' : ''}<p class="hint">Si ya está hecha, no se repite.</p></div></div>
    <div class="card" style="margin-top:16px"><h3>3. Costo de ventas (inventario físico)</h3><p class="hint">Costo = inventario inicial + compras de mercancía − inventario final contado. Las compras van a la cuenta de inventario (1201) durante el mes.</p>
      <div class="tbl"><table><thead><tr><th>Sucursal</th><th class="n">Inventario inicial</th><th class="n">Compras del mes</th><th class="n">Otras salidas</th><th class="n">Disponible</th><th class="n">Inventario final contado</th><th class="n">Costo de ventas</th><th></th></tr></thead><tbody>
      ${S.sucursales.map((s, i) => { const c = costos[i], reg = c.registrado; return `<tr><td>${esc(s.nombre)}</td><td class="n">${m(c.inventario_inicial)}</td><td class="n">${m(c.compras)}</td><td class="n">${m(c.otras_salidas)}</td><td class="n">${m(c.disponible)}</td>
        <td class="n">${reg?.asiento_id ? m(reg.inventario_final) : `<input class="n" data-if="${s.id}" style="width:140px">`}</td><td class="n" id="cv${s.id}">${reg ? m(reg.costo) : ''}</td>
        <td>${reg?.asiento_id ? `<button class="btn s" data-as="${reg.asiento_id}">Asiento</button>` : puedeEscribir() ? `<button class="btn s p" data-cv="${s.id}">Registrar</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div></div>
    <div class="card" style="margin-top:16px"><h3>4. Impuestos y cierre del mes</h3><p>Contabilice el ajuste de proporcionalidad del ITBIS en <a href="#impuestos">Impuestos DGII</a>, concilie los bancos en <a href="#conciliacion">Conciliación bancaria</a>, y cierre el mes en <a href="#config">Configuración</a> después de presentar el IT-1 y el 606.</p></div>

    <h2 style="font-size:18px;margin:26px 0 10px">Ejercicio fiscal ${A}</h2>
    ${cf.cierre ? `<div class="note">Ejercicio cerrado el ${fdate(cf.cierre.fecha)} · resultado RD$ ${m(cf.cierre.utilidad)} · reserva legal RD$ ${m(cf.cierre.reserva_legal)}${cf.cierre.aplicado_asiento_id ? ' · resultado aplicado a utilidades acumuladas' : ''}</div>` : ''}
    <div class="cols eq"><div class="card"><h3>Conciliación fiscal (borrador IR-2)</h3><table>
      <tr><td>Resultado contable del ejercicio</td><td class="n">${m(cf.utilidad_contable)}</td></tr>
      <tr class="sec"><td colspan="2">Más: gastos no deducibles</td></tr>${cf.no_deducibles.map(x => `<tr><td>${esc(x.codigo)} ${esc(x.cuenta)}</td><td class="n">${m(x.monto)}</td></tr>`).join('') || '<tr><td class="muted">Ninguno marcado en el catálogo</td><td></td></tr>'}
      <tr><td>Más: depreciación contable</td><td class="n">${m(cf.depreciacion_contable)}</td></tr><tr><td>Menos: depreciación fiscal (Art. 287)</td><td class="n">(${m(cf.depreciacion_fiscal)})</td></tr>
      <tr class="sec"><td colspan="2">Otros ajustes ${puedeEscribir() ? '<a href="#" id="cAj" style="font-weight:400">+ agregar</a>' : ''}</td></tr>${cf.ajustes.map(x => `<tr><td>${esc(x.concepto)} ${puedeEscribir() ? `<a href="#" data-dj="${x.id}">quitar</a>` : ''}</td><td class="n">${m(x.monto)}</td></tr>`).join('')}
      <tr class="tot"><td>Renta neta imponible</td><td class="n">${m(cf.renta_neta_imponible)}</td></tr>
      <tr><td>ISR liquidado (${pct(cf.tasa_isr)})</td><td class="n">${m(isr)}</td></tr>
      <tr><td>Impuesto a los activos (1% de ${m(cf.activos_imponibles)})</td><td class="n">${m(act)}</td></tr>
      <tr class="tot"><td>Impuesto del ejercicio (el mayor)</td><td class="n">${m(mayor)}</td></tr>
      <tr><td>Menos: anticipos pagados (1902)</td><td class="n">(${m(cf.anticipos_pagados)})</td></tr><tr><td>Menos: retenciones que le hicieron</td><td class="n">(${m(cf.retenciones)})</td></tr>
      <tr class="tot"><td>${mayor - cf.anticipos_pagados - cf.retenciones >= 0 ? 'ISR a pagar estimado' : 'Saldo a favor estimado'}</td><td class="n">${m(Math.abs(mayor - cf.anticipos_pagados - cf.retenciones))}</td></tr></table>
      <p class="hint">Borrador para el contador: no incluye pérdidas compensables, ajuste por inflación ni exenciones especiales; agréguelos como "otros ajustes". El ISR se registra antes de cerrar el ejercicio.</p>
      ${esAdmin() && !cf.cierre ? `<button class="btn" id="cIsr">Registrar ISR del ejercicio (${m(isr >= act ? isr : 0)} ISR · ${m(act > isr ? act : 0)} activos)</button>` : ''}</div>
    <div class="card"><h3>Depreciación fiscal ${A}</h3>${tabla(['Categoría', '#Base inicial', '#Adiciones', '#Retiros', '#Base', '#Depreciación', '#Base final'], df.map(x => `<tr><td>${esc(x.concepto)}</td><td class="n">${x.categoria > 1 && puedeEscribir() ? `<input class="n" data-bf="${x.categoria}" value="${m(x.base_inicial)}" style="width:120px">` : m(x.base_inicial)}</td><td class="n">${m(x.adiciones)}</td><td class="n">${m(x.retiros)}</td><td class="n">${m(x.base_depreciable)}</td><td class="n"><b>${m(x.depreciacion)}</b></td><td class="n">${x.categoria > 1 ? m(x.base_final) : ''}</td></tr>`))}
      <p class="hint">Cat. 2 y 3 se deprecian como una sola cuenta por categoría (saldo decreciente); las compras del año suman 50% este año y 50% el próximo. La base inicial del primer año sale del IR-2 anterior. Cat. 1 se calcula por activo.</p>
      ${puedeEscribir() ? '<button class="btn" id="cBf">Guardar bases iniciales</button> <button class="btn" id="cBn">Pasar bases finales al ' + (A + 1) + '</button>' : ''}</div></div>
    <div class="card" style="margin-top:16px"><h3>Cierre del ejercicio ${A}</h3>
      <p>Cierra ingresos, costos y gastos al 31/12 contra "Utilidad del período" (3009), separa la reserva legal (5% de la utilidad hasta llegar al 10% del capital, Ley 479-08) y cierra los 12 meses. Cuando la asamblea apruebe los estados, aplique el resultado a utilidades acumuladas (3004) o pérdidas acumuladas (3005).</p>
      ${esAdmin() ? (cf.cierre ? `${cf.cierre.aplicado_asiento_id ? '' : '<button class="btn p" id="cApl">Aplicar resultado (asamblea)</button> '}<button class="btn d" id="cReab">Reabrir ejercicio</button>` : `<label class="chk f"><input type="checkbox" id="cRes" checked> Separar reserva legal</label><button class="btn p" id="cCer">Cerrar ejercicio ${A}</button>`) : '<p class="hint">Solo la administradora puede cerrar el ejercicio.</p>'}</div>
    <div class="card" style="margin-top:16px"><div class="tool" style="margin:0 0 8px"><h3 style="margin:0">Operaciones con partes relacionadas ${A} (insumo DIOR, Formato 632)</h3><span class="sp"></span><button class="btn" id="cRx" ${rel.length ? '' : 'disabled'}>Exportar CSV</button></div>
      ${tabla(['Tipo', 'RNC / cuenta', 'Nombre', 'Vínculo', 'Concepto', '#Monto'], rel.map(x => `<tr><td>${esc(x.tipo)}</td><td>${esc(x.rnc)}</td><td>${esc(x.nombre)}</td><td>${esc(x.relacion)}</td><td>${esc(x.concepto)}</td><td class="n">${m(x.monto)}</td></tr>`), 'No hay operaciones con relacionadas. Marque los suplidores, clientes y cuentas relacionadas (ej. Almacenes Gurabo, Grupo Mylk, accionistas).')}
      <p class="hint">La DIOR se presenta 60 días después del vencimiento del IR-2. Las operaciones deben estar a valor de mercado (precios de transferencia, Art. 281).</p></div>`;
  accionesAsiento(main);
  $('#cRv')?.addEventListener('click', async () => { try { await rpc('revaluar_moneda', { p_corte: F }); toast('Revaluación contabilizada.'); render(); } catch (e) { err(e); } });
  $('#cDp')?.addEventListener('click', async () => { try { const n = await rpc('depreciar_mes', { p_anio: A, p_mes: M }); toast(n ? `Depreciación de ${n} activo(s) contabilizada.` : 'No había activos por depreciar.'); } catch (e) { err(e); } });
  $$('[data-if]', main).forEach(i => i.oninput = () => { const s = +i.dataset.if, c = costos[S.sucursales.findIndex(x => x.id === s)]; $('#cv' + s).textContent = i.value.trim() ? m(c.disponible - num(i.value)) : ''; });
  $$('[data-cv]', main).forEach(b => b.onclick = async () => { const s = +b.dataset.cv, v = $(`[data-if="${s}"]`).value; if (!v.trim()) return toast('Escriba el inventario final contado.', 'e');
    if (!await confirmar(`Registrar costo de ventas de ${sucNombre(s)} con inventario final RD$ ${m(num(v))}?`)) return;
    try { await rpc('registrar_costo_ventas', { p_anio: A, p_mes: M, p_sucursal: s, p_inventario_final: num(v), p_notas: null }); toast('Costo de ventas registrado.'); render(); } catch (e) { err(e); } });
  $('#cAj')?.addEventListener('click', ev => { ev.preventDefault();
    modal('Ajuste fiscal', `<div class="f"><label for="ajC">Concepto</label><input id="ajC" placeholder="Ej. Pérdida compensable 2025, exceso de provisión…"></div><div class="g2"><div class="f"><label for="ajS">Efecto</label><select id="ajS"><option value="1">Suma a la renta</option><option value="-1">Resta de la renta</option></select></div><div class="f"><label for="ajM">Monto</label><input id="ajM" class="n"></div></div>`, '<button class="btn p" id="ajOk">Agregar</button>', { sm: 1 });
    $('#ajOk').onclick = async () => { try { await q(sb.from('ajustes_fiscales').insert({ anio: A, concepto: $('#ajC').value.trim(), signo: +$('#ajS').value, monto: num($('#ajM').value) })); cerrarModal(); render(); } catch (e) { err(e); } }; });
  $$('[data-dj]', main).forEach(a => a.onclick = async ev => { ev.preventDefault(); try { await q(sb.from('ajustes_fiscales').delete().eq('id', +a.dataset.dj)); render(); } catch (e) { err(e); } });
  $('#cBf')?.addEventListener('click', async () => { try { await q(sb.from('bases_fiscales').upsert($$('[data-bf]', main).map(i => ({ anio: A, categoria: +i.dataset.bf, base_inicial: num(i.value) })), { onConflict: 'anio,categoria' })); toast('Bases guardadas.'); render(); } catch (e) { err(e); } });
  $('#cBn')?.addEventListener('click', async () => { try { await rpc('guardar_base_fiscal_siguiente', { p_anio: A, p_mitad_adiciones: true }); toast(`Bases iniciales de ${A + 1} guardadas.`); } catch (e) { err(e); } });
  $('#cIsr')?.addEventListener('click', async () => { if (!await confirmar(`Registrar al 31/12/${A}: ISR RD$ ${m(isr >= act ? isr : 0)} e impuesto a los activos RD$ ${m(act > isr ? act : 0)}. Verifique con el contador antes.`)) return;
    try { await rpc('registrar_isr_ejercicio', { p_anio: A, p_isr: isr >= act ? isr : 0, p_activos: act > isr ? act : 0 }); toast('ISR registrado.'); render(); } catch (e) { err(e); } });
  $('#cCer')?.addEventListener('click', async () => { if (!await confirmar(`¿Cerrar el ejercicio ${A}? Se cierran las cuentas de resultados y los 12 meses. Antes: registre depreciación, costo de ventas, revaluación, proporcionalidad e ISR.`)) return;
    try { const r = await rpc('cerrar_ejercicio', { p_anio: A, p_reserva: $('#cRes').checked }); toast(`Ejercicio cerrado. Resultado ${m(r.utilidad)}; reserva legal ${m(r.reserva_legal)}.`); render(); } catch (e) { err(e); } });
  $('#cApl')?.addEventListener('click', () => { modal('Aplicar resultado del ejercicio', `<div class="f"><label for="apF">Fecha del acta de asamblea</label><input id="apF" type="date" value="${A + 1}-04-30"></div>`, '<button class="btn p" id="apOk">Aplicar</button>', { sm: 1 });
    $('#apOk').onclick = async () => { try { await rpc('aplicar_resultado', { p_anio: A, p_fecha: $('#apF').value }); cerrarModal(); toast('Resultado aplicado.'); render(); } catch (e) { err(e); } }; });
  $('#cReab')?.addEventListener('click', async () => { const mot = await confirmar(`Reabrir el ejercicio ${A}: se anula el asiento de cierre y se reabren los 12 meses.`, true); if (!mot) return;
    try { await rpc('reabrir_ejercicio', { p_anio: A, p_motivo: mot }); toast('Ejercicio reabierto.'); render(); } catch (e) { err(e); } });
  $('#cRx')?.addEventListener('click', () => descargar(`relacionadas_${A}.csv`, csv([['Tipo', 'RNC o cuenta', 'Nombre', 'Vinculo', 'Concepto', 'Monto'], ...rel.map(x => [x.tipo, x.rnc, x.nombre, x.relacion, x.concepto, x.monto])])));
};

// ================= TASAS Y MONEDAS =================
const NOM_TASA = { itf: 'Impuesto a cheques y transferencias', itbis: 'ITBIS', isr_sociedades: 'ISR sociedades', impuesto_activos: 'Impuesto a los activos', isr_ret_servicios_pf: 'Retención ISR servicios a personas físicas',
  isr_ret_alquiler_pf: 'Retención ISR alquileres', isr_ret_otras_rentas: 'Retención ISR otras rentas', isr_ret_presunta: 'Retención ISR 2% presunta', isr_exterior: 'Retención ISR pagos al exterior',
  isr_exterior_intangibles: 'Retención ISR exterior: regalías, software, publicidad digital', itbis_ret_pf: 'Retención ITBIS a personas físicas', itbis_ret_pj_servicios: 'Retención ITBIS servicios PJ (serie B)',
  reserva_legal: 'Reserva legal (% de la utilidad)', reserva_legal_tope: 'Reserva legal (tope sobre capital)', anticipo: 'Anticipo ISR' };
VISTAS.parametros = async main => {
  await cargarMaestros();
  const hoyT = Object.keys(NOM_TASA).map(k => [k, tasa(k)]);
  main.innerHTML = `<div class="cols"><div class="card"><h3>Tasas de cambio</h3><p class="hint" style="margin-top:-6px">Tasa del Banco Central (RD$ por unidad). Se usa como sugerencia en compras, pagos y para la revaluación de cierre.</p>
      ${puedeEscribir() ? `<div class="g4"><div class="f"><label for="tcM">Moneda</label><select id="tcM"><option>USD</option><option>EUR</option></select></div><div class="f"><label for="tcF">Fecha</label><input id="tcF" type="date" value="${hoy()}"></div><div class="f"><label for="tcT">Tasa</label><input id="tcT" class="n"></div><div class="f"><label>&nbsp;</label><button class="btn p" id="tcOk">Guardar</button></div></div>` : ''}
      ${tabla(['Fecha', 'Moneda', '#Tasa', ''], S.cambio.slice(0, 30).map(t => `<tr><td>${fdate(t.fecha)}</td><td>${esc(t.moneda)}</td><td class="n">${(+t.tasa).toFixed(4)}</td><td>${esAdmin() ? `<button class="btn s d" data-dc="${t.moneda}|${t.fecha}">Quitar</button>` : ''}</td></tr>`), 'Aún no hay tasas registradas.')}</div>
    <div class="card"><h3>Tasas de impuestos vigentes hoy</h3>${tabla(['Concepto', '#Tasa'], hoyT.map(([k, v]) => `<tr><td>${esc(NOM_TASA[k])}</td><td class="n">${pct(v)}</td></tr>`))}
      <h3 style="font-size:15px;margin-top:16px">Historial y cambios por ley</h3>${tabla(['Concepto', 'Desde', '#Tasa', 'Nota'], S.tasas.slice().sort((a, b) => (a.clave + a.desde < b.clave + b.desde ? -1 : 1)).map(t => `<tr><td>${esc(NOM_TASA[t.clave] || t.clave)}</td><td>${fdate(t.desde)}</td><td class="n">${pct(+t.tasa)}</td><td class="hint">${esc(t.descripcion)}</td></tr>`))}
      ${esAdmin() ? `<h3 style="font-size:15px;margin-top:16px">Agregar una tasa nueva (cuando cambie la ley)</h3><div class="g4"><div class="f"><label for="txK">Concepto</label><select id="txK">${Object.entries(NOM_TASA).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></div><div class="f"><label for="txD">Vigente desde</label><input id="txD" type="date"></div><div class="f"><label for="txT">Tasa (%)</label><input id="txT" class="n"></div><div class="f"><label for="txN">Nota / base legal</label><input id="txN"></div></div><button class="btn p" id="txOk">Agregar</button>` : ''}
      <p class="hint">La Ley 30-26 subió el impuesto a cheques y transferencias de 0.15% a 0.20% desde el 3/7/2026 y las retenciones de ISR a personas físicas de 10% a 15% desde el 1/7/2026; confirme con su contador las fechas exactas que aplican a la empresa.</p></div></div>`;
  $('#tcOk')?.addEventListener('click', async () => { const t = parseFloat($('#tcT').value.replace(/,/g, '')); if (!(t > 0)) return toast('Tasa inválida', 'e');
    try { await q(sb.from('tasas_cambio').upsert({ moneda: $('#tcM').value, fecha: $('#tcF').value, tasa: t }, { onConflict: 'moneda,fecha' })); toast('Tasa guardada.'); render(); } catch (e) { err(e); } });
  $$('[data-dc]', main).forEach(b => b.onclick = async () => { const [mo, f] = b.dataset.dc.split('|'); try { await q(sb.from('tasas_cambio').delete().eq('moneda', mo).eq('fecha', f)); render(); } catch (e) { err(e); } });
  $('#txOk')?.addEventListener('click', async () => { if (!$('#txD').value || !$('#txT').value.trim()) return toast('Indique fecha y tasa', 'e');
    try { await q(sb.from('tasas').insert({ clave: $('#txK').value, desde: $('#txD').value, tasa: num($('#txT').value) / 100, descripcion: $('#txN').value.trim() || null })); toast('Tasa agregada.'); render(); } catch (e) { err(e); } });
};
}
