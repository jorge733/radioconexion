// Página para compartir una edición de la revista: /revista/AAAA-MM-DD (ver vercel.json).
// Las redes (WhatsApp, Facebook, X, Telegram, LinkedIn…) no ejecutan JavaScript, así que esta página les entrega
// el título, la descripción y la imagen de esa edición. A las personas las lleva de inmediato a /revista?edicion=.
const SITE_URL = process.env.SITE_URL || 'https://www.radioconexionweb.com';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fechaLarga(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} de ${MESES[m - 1]} de ${y}`;
}

const recortar = (texto, max) => (texto.length > max ? `${texto.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : texto);

// El listado de ediciones publicado junto al sitio (el mismo que lee /revista).
async function buscarEdicion(base, fecha) {
  const respuesta = await fetch(`${base}/revista/ediciones/index.json`, { cache: 'no-store' });
  if (!respuesta.ok) throw new Error(`index.json respondió ${respuesta.status}`);
  const { ediciones = [] } = await respuesta.json();
  return ediciones.find(ed => ed.fecha === fecha) || null;
}

function pagina(ed, base) {
  const compartir = `${base}/revista/${ed.fecha}`;
  const destino = `/revista?edicion=${ed.fecha}`;
  const titulo = `${ed.titular} · Conexión Positiva N.º ${ed.numero}`;
  const descripcion = recortar(
    `Revista de buenas noticias de Radio Conexión, ${fechaLarga(ed.fecha)}. ${(ed.noticias || []).join(' · ')}.`,
    300
  );
  const conOg = Boolean(ed.og);
  const imagen = `${base}/${conOg ? ed.og : ed.portada}`;
  const [ancho, alto] = conOg ? [1200, 630] : [1120, 1588];
  const alt = `Portada de Conexión Positiva N.º ${ed.numero}: ${ed.titular}`;

  return `<!DOCTYPE html>
<html lang="es-419">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · Radio Conexión</title>
<meta name="description" content="${esc(descripcion)}">
<meta name="robots" content="noindex, follow">
<link rel="icon" type="image/png" sizes="96x96" href="/assets/marca/logo-96.png">
<meta name="theme-color" content="#c77f0d">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Radio Conexión">
<meta property="og:locale" content="es_CL">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(compartir)}">
<meta property="og:image" content="${esc(imagen)}">
<meta property="og:image:secure_url" content="${esc(imagen)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${ancho}">
<meta property="og:image:height" content="${alto}">
<meta property="og:image:alt" content="${esc(alt)}">
<meta property="article:published_time" content="${esc(ed.fecha)}T08:00:00-03:00">
<meta property="article:section" content="Revista Conexión Positiva">
<meta name="twitter:card" content="${conOg ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descripcion)}">
<meta name="twitter:image" content="${esc(imagen)}">
<meta name="twitter:image:alt" content="${esc(alt)}">
<script>location.replace(${JSON.stringify(destino)});</script>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;text-align:center;font:16px/1.5 system-ui,sans-serif;background:#f7f3ea;color:#1d211d}a{color:#8a5605;font-weight:600}</style>
</head>
<body>
<p>Abriendo <strong>Conexión Positiva N.º ${esc(ed.numero)}</strong>…</p>
<p><a href="${esc(destino)}">Leer la revista</a></p>
</body>
</html>`;
}

module.exports = async (request, response) => {
  const fecha = String(request.query?.edicion || '');
  const host = request.headers['x-forwarded-host'] || request.headers.host;
  const base = host ? `https://${host}` : SITE_URL;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    response.setHeader('Cache-Control', 'no-store');
    return response.redirect(302, '/revista');
  }
  try {
    const edicion = await buscarEdicion(base, fecha);
    if (!edicion) {
      // Puede que la edición todavía no esté publicada: no lo guardamos en caché.
      response.setHeader('Cache-Control', 'no-store');
      return response.redirect(302, '/revista');
    }
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
    return response.status(200).send(pagina(edicion, base));
  } catch (error) {
    console.error('revista-compartir', error);
    response.setHeader('Cache-Control', 'no-store');
    return response.redirect(302, `/revista?edicion=${fecha}`);
  }
};
