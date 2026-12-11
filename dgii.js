/* Formato 606 según la herramienta oficial de la DGII (Formato de Envío 606, NG 07-2018 y 05-2019, versión 2025).
   - Genera el TXT igual que la herramienta: encabezado 606|RNC|AAAAMM|registros y detalle separado por "|".
   - Copia para pegar en la celda B12 de la hoja "Herramienta Formato 606" (fechas en dos columnas AAAAMM y DD).
   - Códigos de tipo de bienes, retención y forma de pago con dos dígitos (01, 02...). */
{
const { sb, S, $, esc, pad, toast, q, descargar, csv, VISTAS, MESES } = window.FJ;
const original = VISTAS.impuestos;
const d2 = v => (v === null || v === undefined || v === '') ? '' : String(v).padStart(2, '0');
const n = v => (+v ? (+v).toFixed(2) : '');
const n0 = v => (+v || 0).toFixed(2);

// Columnas B..Z de la herramienta (la columna A es el número de línea)
const filaHerramienta = x => {
  const fc = x.fecha_comprobante, fp = x.fecha_pago || '';
  return [x.rnc_cedula, x.tipo_id, d2(x.tipo_bienes_servicios), x.ncf, x.ncf_modificado || '', fc.slice(0, 6), fc.slice(6), fp.slice(0, 6), fp.slice(6),
    n(x.monto_servicios), n(x.monto_bienes), n0(x.total_facturado), n0(x.itbis_facturado), n(x.itbis_retenido), n(x.itbis_proporcionalidad), n(x.itbis_llevado_costo),
    n0(x.itbis_por_adelantar), '', d2(x.tipo_retencion_isr), n(x.isr_retenido), '', n(x.isc), n(x.otros_impuestos), n(x.propina_legal), d2(x.forma_pago)];
};
// Línea del TXT: las fechas van unidas (AAAAMMDD), 23 campos
const lineaTxt = x => [x.rnc_cedula, x.tipo_id, d2(x.tipo_bienes_servicios), x.ncf, x.ncf_modificado || '', x.fecha_comprobante, x.fecha_pago || '',
  n(x.monto_servicios), n(x.monto_bienes), n0(x.total_facturado), n0(x.itbis_facturado), n(x.itbis_retenido), n(x.itbis_proporcionalidad), n(x.itbis_llevado_costo),
  n0(x.itbis_por_adelantar), '', d2(x.tipo_retencion_isr), n(x.isr_retenido), '', n(x.isc), n(x.otros_impuestos), n(x.propina_legal), d2(x.forma_pago)].join('|');

const CAB = ['RNC o Cédula', 'Tipo Id', 'Tipo Bienes y Servicios Comprados', 'NCF', 'NCF ó Documento Modificado', 'Fecha Comprobante (AAAAMM)', 'Fecha Comprobante (DD)',
  'Fecha Pago (AAAAMM)', 'Fecha Pago (DD)', 'Monto Facturado en Servicios', 'Monto Facturado en Bienes', 'Total Monto Facturado', 'ITBIS Facturado', 'ITBIS Retenido',
  'ITBIS sujeto a Proporcionalidad (Art. 349)', 'ITBIS llevado al Costo', 'ITBIS por Adelantar', 'ITBIS percibido en compras', 'Tipo de Retención en ISR',
  'Monto Retención Renta', 'ISR Percibido en compras', 'Impuesto Selectivo al Consumo', 'Otros Impuesto/Tasas', 'Monto Propina Legal', 'Forma de Pago'];

function revisar(r606) {
  const avisos = [];
  if (!S.empresa.rnc) avisos.push('Falta el RNC de la empresa en Configuración (va en el encabezado del archivo).');
  const sinPago = r606.filter(x => (+x.itbis_retenido || +x.isr_retenido) && !x.fecha_pago);
  if (sinPago.length) avisos.push(`${sinPago.length} factura(s) con retención no tienen fecha de pago (${sinPago.map(x => x.ncf).slice(0, 4).join(', ')}${sinPago.length > 4 ? '…' : ''}). La DGII exige la fecha de pago cuando hay retenciones: registre el pago antes de enviar.`);
  const nc = r606.filter(x => /^(B04|E34)/.test(x.ncf) && !x.ncf_modificado);
  if (nc.length) avisos.push(`${nc.length} nota(s) de crédito sin NCF modificado.`);
  return avisos;
}

VISTAS.impuestos = async main => {
  await original(main);
  const per = `${S.anio}${pad(S.mes)}`;
  const r606 = await q(sb.from('v_reporte_606').select('*').eq('periodo', per).order('fecha_comprobante'));
  const bx = $('#i606x'), bc = $('#i606c');
  if (!bx || !bc) return;
  // Botón TXT (archivo listo para la Oficina Virtual)
  const bt = document.createElement('button'); bt.className = 'btn p'; bt.id = 'i606t'; bt.textContent = 'Descargar TXT para la DGII';
  bx.className = 'btn'; bx.textContent = 'Descargar CSV'; bx.after(bt);
  const hint = [...main.querySelectorAll('.hint')].find(h => /Formato de Env/.test(h.textContent));
  if (hint) hint.innerHTML = `Igual a la herramienta oficial "Formato de Envío 606" (NG 07-2018 y 05-2019). <b>Opción 1:</b> "Descargar TXT para la DGII" genera el archivo <b>DGII_F_606_${esc(S.empresa.rnc || 'RNC')}_${per}.TXT</b> para subirlo en la Oficina Virtual. <b>Opción 2:</b> en la herramienta escriba RNC y período, pulse el botón de ingreso de datos, pegue lo copiado en la celda <b>B12</b>, valide y genere el TXT desde allí. Vence el ${window.FJ.vencimientos()[2].f}.`;
  const avisos = revisar(r606);
  if (avisos.length && hint) hint.insertAdjacentHTML('afterend', `<div class="note w" style="margin-top:8px">${avisos.map(esc).join('<br>')}</div>`);
  bx.onclick = () => descargar(`606_${S.empresa.rnc || 'RNC'}_${per}.csv`, csv([CAB, ...r606.map(filaHerramienta)]));
  bc.onclick = async () => {
    try { await navigator.clipboard.writeText(r606.map(x => filaHerramienta(x).join('\t')).join('\r\n')); toast(`Copiado: ${r606.length} línea(s). Péguelo en la celda B12 de la herramienta 606.`); }
    catch { toast('El navegador no permitió copiar. Use "Descargar CSV".', 'e'); }
  };
  bt.onclick = () => {
    if (!S.empresa.rnc) return toast('Primero registre el RNC de la empresa en Configuración.', 'e');
    if (!r606.length) return toast(`No hay compras en ${MESES[S.mes - 1]} ${S.anio}. Si no hubo compras, el 606 se presenta en cero desde la Oficina Virtual.`, 'e');
    const txt = [`606|${S.empresa.rnc}|${per}|${r606.length}`, ...r606.map(lineaTxt)].join('\r\n');
    const b = new Blob([txt], { type: 'text/plain' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = `DGII_F_606_${S.empresa.rnc}_${per}.TXT`; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast(avisos.length ? 'TXT generado. Revise los avisos antes de enviarlo.' : 'TXT generado.', avisos.length ? 'e' : undefined);
  };
};
}
