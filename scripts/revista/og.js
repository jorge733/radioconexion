#!/usr/bin/env node
/*
 * Imagen para compartir (Open Graph, 1200 × 630) de cada edición de la revista "Conexión Positiva".
 *
 *   node scripts/revista/og.js            crea las que falten, según revista/ediciones/index.json
 *   node scripts/revista/og.js --todas    las vuelve a crear todas
 *
 * Crea revista/og/AAAA-MM-DD.jpg a partir de la portada (revista/portadas/AAAA-MM-DD.jpg) y deja la imagen de la
 * última edición en las etiquetas de revista.html, para que al compartir /revista se vea la portada del día.
 * generar.js la llama sola al publicar una edición.
 *
 * Necesita Playwright con Chromium.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = path.join(ROOT, 'revista');
const SITIO = 'https://www.radioconexionweb.com';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const archivo = rel => pathToFileURL(path.join(ROOT, rel)).href;

function fechaLarga(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dia = DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dia} ${d} de ${MESES[m - 1]} de ${y}`;
}

// ed: { fecha, numero, titular, noticias: [títulos] } (como en index.json)
function plantilla(ed) {
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Inter:wght@500;600;700&display=block" rel="stylesheet">
<style>
* { box-sizing: border-box; margin: 0; }
html, body { width: 1200px; height: 630px; }
body { position: relative; overflow: hidden; display: flex; align-items: center; gap: 64px; padding: 0 72px 0 88px;
  background: #1b2420; color: #f7f3ea; font-family: 'Inter', system-ui, sans-serif; }
body::before { content: ''; position: absolute; width: 900px; height: 900px; right: -320px; top: -260px; border-radius: 50%;
  background: radial-gradient(circle, #4b4628 0%, #34372a 34%, #1b2420 68%); }
body::after { content: ''; position: absolute; inset: 22px; border: 2px solid rgba(232, 176, 74, .45); pointer-events: none; }
.portada { position: relative; flex: none; height: 520px; aspect-ratio: 148 / 210; border-radius: 6px;
  transform: rotate(-3deg); box-shadow: 0 28px 60px rgba(0, 0, 0, .55), 0 0 0 1px rgba(255, 255, 255, .08); }
.texto { position: relative; display: grid; gap: 22px; min-width: 0; }
.logo { height: 58px; width: auto; justify-self: start; }
.volanta { font: 700 17px/1.3 'Inter', sans-serif; letter-spacing: .18em; text-transform: uppercase; color: #e8b04a; }
h1 { font: 600 58px/1.06 'Fraunces', Georgia, serif; letter-spacing: -.01em; text-wrap: balance; }
.pie { font: 500 22px/1.4 'Inter', sans-serif; color: #c9cdc3; }
.pie b { color: #f7f3ea; font-weight: 600; }
</style></head>
<body>
  <img class="portada" src="${archivo(`revista/portadas/${ed.fecha}.jpg`)}" alt="">
  <div class="texto">
    <img class="logo" src="${archivo('assets/marca/logo-horizontal-oscuro.png')}" alt="">
    <p class="volanta">Revista Conexión Positiva · N.º ${esc(ed.numero)}</p>
    <h1>${esc(ed.titular)}</h1>
    <p class="pie"><b>${ed.noticias?.length || 5} buenas noticias</b> · ${esc(fechaLarga(ed.fecha))}</p>
  </div>
</body></html>`;
}

async function generarOg(browser, ed) {
  fs.mkdirSync(path.join(DIR, 'og'), { recursive: true });
  const html = path.join(DIR, 'og', `.${ed.fecha}.html`);
  fs.writeFileSync(html, plantilla(ed));
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  try {
    await page.goto(pathToFileURL(html).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // El titular no puede pasarse del alto de la imagen.
    const sobra = await page.$eval('.texto', el => el.getBoundingClientRect().height > 560);
    if (sobra) console.warn(`Aviso: el titular de ${ed.fecha} es largo y puede verse apretado en la imagen para compartir.`);
    const destino = path.join(DIR, 'og', `${ed.fecha}.jpg`);
    await page.screenshot({ path: destino, type: 'jpeg', quality: 86 });
    return destino;
  } finally {
    await page.close();
    fs.rmSync(html, { force: true });
  }
}

// Deja la imagen de la última edición en las etiquetas Open Graph de revista.html.
function actualizarPagina(ultima) {
  const archivoHtml = path.join(ROOT, 'revista.html');
  let html = fs.readFileSync(archivoHtml, 'utf8');
  const imagen = `${SITIO}/revista/og/${ultima.fecha}.jpg`;
  const alt = `Portada de Conexión Positiva N.º ${ultima.numero}: ${ultima.titular}`;
  const poner = (atributo, nombre, valor) => {
    const patron = new RegExp(`(<meta ${atributo}="${nombre.replace(/[.:]/g, '\\$&')}" content=")[^"]*(">)`);
    if (!patron.test(html)) throw new Error(`No encontré <meta ${atributo}="${nombre}"> en revista.html`);
    html = html.replace(patron, `$1${esc(valor)}$2`);
  };
  poner('property', 'og:image', imagen);
  poner('property', 'og:image:secure_url', imagen);
  poner('property', 'og:image:width', '1200');
  poner('property', 'og:image:height', '630');
  poner('property', 'og:image:alt', alt);
  poner('name', 'twitter:image', imagen);
  poner('name', 'twitter:image:alt', alt);
  fs.writeFileSync(archivoHtml, html);
}

async function generarTodas({ todas = false, browser } = {}) {
  const { ediciones = [] } = JSON.parse(fs.readFileSync(path.join(DIR, 'ediciones', 'index.json'), 'utf8'));
  const pendientes = ediciones.filter(ed => todas || !fs.existsSync(path.join(DIR, 'og', `${ed.fecha}.jpg`)));
  if (pendientes.length) {
    const propio = !browser;
    if (propio) browser = await require('playwright').chromium.launch();
    try {
      for (const ed of pendientes) {
        await generarOg(browser, ed);
        console.log(`Imagen para compartir: revista/og/${ed.fecha}.jpg`);
      }
    } finally {
      if (propio) await browser.close();
    }
  }
  if (ediciones[0]) actualizarPagina(ediciones[0]);
  return pendientes.length;
}

module.exports = { generarOg, generarTodas, actualizarPagina };

if (require.main === module) {
  generarTodas({ todas: process.argv.includes('--todas') }).catch(error => {
    console.error(error);
    process.exit(1);
  });
}
