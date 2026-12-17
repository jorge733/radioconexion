// Avisa por correo a los miembros aprobados que hay una edición nueva de la revista Conexión Positiva.
// Solo la administración puede llamarla, y cada edición se avisa una sola vez.
const { SITE_URL, escapeHtml, bearer, verifiedUser, isAdmin, readDoc, sendEmails, approvedMemberIds, writeDoc, emailLayout, button, onlyPost } = require('./_comunidad');

const EN_CURSO = -1;
const ESPERA_REINTENTO_MS = 10 * 60 * 1000;

const fechaLarga = iso => {
  const fecha = new Date(`${iso}T12:00:00Z`);
  return fecha.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

// El listado de ediciones publicado junto al sitio (el mismo que lee /revista).
async function buscarEdicion(request, fecha) {
  const host = request.headers['x-forwarded-host'] || request.headers.host;
  const base = host ? `https://${host}` : SITE_URL;
  const result = await fetch(`${base}/revista/ediciones/index.json`, { cache: 'no-store' });
  if (!result.ok) throw new Error(`index.json respondió ${result.status}.`);
  const { ediciones = [] } = await result.json();
  return ediciones.find(ed => ed.fecha === fecha) || null;
}

module.exports = async (request, response) => {
  if (!onlyPost(request, response)) return;
  try {
    const idToken = bearer(request);
    const user = await verifiedUser(idToken);
    if (!isAdmin(user)) return response.status(403).json({ error: 'Solo la administración puede hacer esto.' });

    const body = typeof request.body === 'string' ? JSON.parse(request.body || '{}') : (request.body || {});
    const fecha = String(body.fecha || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return response.status(400).json({ error: 'Edición no válida.' });

    const edicion = await buscarEdicion(request, fecha);
    if (!edicion) return response.status(404).json({ error: 'Esa edición todavía no está publicada en el sitio.' });

    // Candado: el documento revista/<fecha> se crea una sola vez. Solo se reintenta si el envío anterior
    // no llegó a nadie o quedó a medias hace más de 10 minutos.
    const path = `revista/${fecha}`;
    if (!await writeDoc(path, { notifiedAt: new Date(), sent: EN_CURSO }, idToken, { onlyIfNew: true })) {
      const previo = await readDoc(path, idToken);
      const enviados = Number(previo?.sent);
      const atascado = enviados === EN_CURSO && Date.now() - (previo?.notifiedAt || 0) > ESPERA_REINTENTO_MS;
      if (!previo || (enviados !== 0 && !atascado)) {
        return response.status(409).json({ error: 'Esta edición ya se avisó.', sent: Math.max(enviados, 0) });
      }
      await writeDoc(path, { notifiedAt: new Date(), sent: EN_CURSO }, idToken);
    }

    const ids = await approvedMemberIds(idToken);
    const contactos = (await Promise.all(ids.map(async uid => {
      const [member, contact] = await Promise.all([readDoc(`members/${uid}`, idToken), readDoc(`members/${uid}/private/contact`, idToken)]);
      return contact?.email && contact.revistaEmails !== false ? { email: contact.email, name: member?.name || '' } : null;
    }))).filter(Boolean);

    const enlace = `${SITE_URL}/revista?edicion=${fecha}`;
    const cuando = fechaLarga(fecha);
    const lista = (edicion.noticias || []).map((titulo, i) =>
      `<tr><td style="padding:8px 12px 8px 0;vertical-align:top;color:#c77f0d;font:600 18px Georgia,serif">${i + 1}</td><td style="padding:8px 0;border-bottom:1px solid #e2dac8;font-size:15px;line-height:1.4">${escapeHtml(titulo)}</td></tr>`).join('');

    const mensajes = contactos.map(contacto => ({
      to: contacto.email,
      subject: `Conexión Positiva N.º ${edicion.numero}: ${edicion.titular}`,
      html: emailLayout(`
        <p>Hola${contacto.name ? `, ${escapeHtml(contacto.name.split(' ')[0])}` : ''}:</p>
        <p>Ya está disponible la edición de hoy de <strong>Conexión Positiva</strong>, la revista de buenas noticias de Radio Conexión (${escapeHtml(cuando)}).</p>
        <a href="${enlace}" style="display:block;margin:20px auto;max-width:260px"><img src="${SITE_URL}/${edicion.portada}" width="260" alt="Portada: ${escapeHtml(edicion.titular)}" style="display:block;width:100%;height:auto;border:0;border-radius:6px"></a>
        <h1 style="margin:0 0 12px;font:600 22px/1.2 Georgia,serif">${escapeHtml(edicion.titular)}</h1>
        <p style="margin:0 0 4px;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:#545b53;font-weight:600">En esta edición</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${lista}</table>
        ${button(enlace, 'Leer la revista')}
        <p style="font-size:12px;color:#545b53">Recibes este correo porque eres miembro de la comunidad de Radio Conexión. Puedes desactivar el aviso de la revista en Comunidad → Mi perfil.</p>`, 'Revista Conexión Positiva'),
      text: `Ya está disponible Conexión Positiva N.º ${edicion.numero} (${cuando}): ${edicion.titular}.\n\n${(edicion.noticias || []).map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nLéela en ${enlace}\n\nPuedes desactivar este aviso en Comunidad → Mi perfil.`
    }));

    const sent = mensajes.length ? await sendEmails(mensajes) : 0;
    await writeDoc(path, { notifiedAt: new Date(), sent }, idToken);
    return response.status(200).json({ sent, total: mensajes.length });
  } catch (error) {
    console.error('Aviso de revista falló:', error.message);
    return response.status(500).json({ error: 'No se pudo enviar el aviso. Intenta de nuevo en unos minutos.' });
  }
};
