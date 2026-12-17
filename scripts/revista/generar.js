#!/usr/bin/env node
/*
 * Genera el PDF de una edición de la revista "Conexión Positiva".
 *
 *   node scripts/revista/generar.js revista/ediciones/2026-12-17.json
 *   node scripts/revista/generar.js revista/ediciones/2026-12-17.json --vista-previa carpeta/
 *     (además guarda cada página como imagen en esa carpeta, para revisarlas)
 *
 * Crea:
 *   revista/pdf/AAAA-MM-DD.pdf        la revista (8 páginas, tamaño A5)
 *   revista/portadas/AAAA-MM-DD.jpg   la portada en imagen, para el archivo
 *   revista/og/AAAA-MM-DD.jpg         la imagen para compartir en redes (1200 × 630, ver og.js)
 *   revista/ediciones/index.json      el listado de ediciones que lee /revista
 *
 * Necesita Playwright con Chromium (npm i -D playwright && npx playwright install chromium).
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { generarOg, actualizarPagina } = require('./og');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = path.join(ROOT, 'revista');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const FIRMA = { nombre: 'Santiago Benedetto Abarca', cargo: 'Locutor y propietario de Radio Conexión' };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fileUrl = rel => pathToFileURL(path.join(ROOT, rel)).href;

function fechaLarga(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  return `${DIAS[fecha.getUTCDay()]} ${d} de ${MESES[m - 1]} de ${y}`;
}

const ICONOS = {
  sol: '<circle cx="32" cy="32" r="11"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.6 13.6l5.7 5.7M44.7 44.7l5.7 5.7M13.6 50.4l5.7-5.7M44.7 19.3l5.7-5.7"/>',
  casa: '<path d="M10 30 32 12l22 18"/><path d="M16 26v26h32V26"/><path d="M27 52V40h10v12"/>',
  corazon: '<path d="M32 52S10 39 10 24a11 11 0 0 1 22-3 11 11 0 0 1 22 3c0 15-22 28-22 28Z"/>',
  hoja: '<path d="M14 50C14 26 28 14 52 12c0 24-12 38-36 38Z"/><path d="M14 50 36 28"/>',
  estrella: '<path d="m32 9 6.8 14.4 15.7 2-11.5 10.9 2.9 15.6L32 44.3 18.1 51.9 21 36.3 9.5 25.4l15.7-2Z"/>',
  onda: '<path d="M8 32h6l4-12 6 24 6-30 6 36 6-24 4 6h10"/>'
};
const icono = (nombre, clase = '') => `<svg class="ico ${clase}" viewBox="0 0 64 64" aria-hidden="true">${ICONOS[nombre] || ICONOS.estrella}</svg>`;

function plantilla(ed) {
  const fecha = fechaLarga(ed.fecha);
  const total = 3 + ed.noticias.length;
  const pie = n => `<footer class="pie"><span>Conexión Positiva · N.º ${ed.numero}</span><span>${esc(fecha)}</span><span>${n} / ${total}</span></footer>`;

  const portada = `
  <section class="pagina portada">
    <div class="portada__marco">
      <header class="cabecera">
        <img class="cabecera__logo" src="${fileUrl('assets/marca/logo-horizontal-oscuro.png')}" alt="">
        <div class="cabecera__meta"><span>Edición N.º ${ed.numero}</span><span>${esc(fecha)}</span></div>
      </header>
      <h1 class="cabezal">Conexión<br><em>Positiva</em></h1>
      <p class="lema">La revista diaria de buenas noticias de Radio Conexión</p>
      <div class="portada__tema">
        ${icono(ed.noticias[0].icono, 'ico--grande')}
        <h2>${esc(ed.portada.titular)}</h2>
        <p>${esc(ed.portada.bajada)}</p>
      </div>
      <ol class="portada__lista">
        ${ed.noticias.map((n, i) => `<li><span class="num">${i + 3}</span><span><b>${esc(n.seccion)}</b>${esc(n.titulo)}</span></li>`).join('')}
      </ol>
    </div>
  </section>`;

  const editorial = `
  <section class="pagina editorial">
    <p class="volanta">Editorial</p>
    <h2 class="titulo-seccion">Hoy elijo mirar<br><em>lo que funciona</em></h2>
    <p class="editorial__texto">${esc(ed.editorial)}</p>
    <div class="firma"><b>${esc(ed.firma?.nombre || FIRMA.nombre)}</b><span>${esc(ed.firma?.cargo || FIRMA.cargo)}</span></div>
    <h3 class="sumario__titulo">En esta edición</h3>
    <ol class="sumario">
      ${ed.noticias.map((n, i) => `<li>${icono(n.icono)}<div><span class="sumario__sec">${esc(n.seccion)} · pág. ${i + 3}</span><span class="sumario__tit">${esc(n.titulo)}</span></div></li>`).join('')}
    </ol>
    ${pie(2)}
  </section>`;

  const noticias = ed.noticias.map((n, i) => {
    const [primero, ...resto] = n.cuerpo;
    return `
  <section class="pagina noticia">
    <div class="noticia__banda">${icono(n.icono)}<span>${esc(n.seccion)}</span><span class="noticia__n">${String(i + 1).padStart(2, '0')} / ${String(ed.noticias.length).padStart(2, '0')}</span></div>
    <h2 class="noticia__titulo">${esc(n.titulo)}</h2>
    <p class="noticia__bajada">${esc(n.bajada)}</p>
    <div class="noticia__cuerpo">
      <p class="capitular">${esc(primero)}</p>
      ${resto.map(p => `<p>${esc(p)}</p>`).join('')}
    </div>
    ${icono(n.icono, 'marca-agua')}
    <aside class="dato"><span class="dato__cifra">${esc(n.dato)}</span><span class="dato__texto">${esc(n.datoTexto)}</span></aside>
    <p class="fuente"><b>Fuente:</b> ${esc(n.fuente)}${n.url ? ` · <a href="${esc(n.url)}">Leer la nota original</a>` : ''}</p>
    ${pie(i + 3)}
  </section>`;
  }).join('');

  const contra = `
  <section class="pagina contra">
    <div class="contra__onda">${icono('onda', 'ico--grande')}</div>
    <p class="volanta volanta--clara">Radio Conexión</p>
    <h2 class="contra__titulo">Conectados con<br><em>tus sentidos</em></h2>
    <p class="contra__texto">Periodismo positivo, música e historias que inspiran desde 2020. Mañana vuelve Conexión Positiva con cinco buenas noticias nuevas.</p>
    <ul class="contra__lista">
      <li><b>Lee todas las ediciones</b>radioconexionweb.com/revista</li>
      <li><b>Escucha los episodios</b>radioconexionweb.com/comunidad</li>
      <li><b>Síguenos</b>@radioconexionweb en Instagram</li>
    </ul>
    <img class="contra__logo" src="${fileUrl('assets/marca/logo-horizontal-oscuro.png')}" alt="">
  </section>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Conexión Positiva N.º ${ed.numero} · ${esc(fecha)}</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,500;1,9..144,600&family=Inter:wght@400;500;600;700&display=block" rel="stylesheet">
<style>
@font-face { font-family: 'Unica One'; src: url('${fileUrl('assets/fuentes/UnicaOne-Regular.ttf')}') format('truetype'); }
@page { size: 148mm 210mm; margin: 0; }
:root {
  --bg: #f7f3ea; --surface: #fffdf8; --surface-2: #f0e9da; --ink: #1d211d; --ink-2: #545b53; --line: #e2dac8;
  --accent: #c77f0d; --accent-ink: #8a5605; --accent-soft: #f6e6c0; --night: #1b2420; --on-night: #f7f3ea; --on-night-2: #c9cdc3;
  --display: 'Fraunces', Georgia, serif; --body: 'Inter', system-ui, sans-serif; --brand: 'Unica One', 'Inter', sans-serif;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 400 9.4pt/1.55 var(--body); color: var(--ink); background: #888; }
p { margin: 0; }
em { font-style: italic; color: var(--accent); font-weight: 500; }
a { color: var(--accent-ink); }
.pagina { position: relative; width: 148mm; height: 210mm; overflow: hidden; background: var(--bg); padding: 13mm 12mm 16mm; page-break-after: always; break-after: page; display: flex; flex-direction: column; }
.pagina:last-child { page-break-after: auto; break-after: auto; }
.ico { width: 1em; height: 1em; fill: none; stroke: currentColor; stroke-width: 3.4; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.pie { position: absolute; left: 12mm; right: 12mm; bottom: 7mm; display: flex; justify-content: space-between; padding-top: 2.2mm; border-top: .3mm solid var(--line); font: 600 6.4pt/1 var(--body); letter-spacing: .12em; text-transform: uppercase; color: var(--ink-2); }
.volanta { display: flex; align-items: center; gap: 2.5mm; margin-bottom: 4mm; font: 700 7pt/1 var(--body); letter-spacing: .18em; text-transform: uppercase; color: var(--accent-ink); }
.volanta::before { content: ''; width: 7mm; height: .7mm; background: currentColor; border-radius: 1mm; }
.volanta--clara { color: var(--accent); }

/* Portada */
.portada { background: var(--night); color: var(--on-night); padding: 8mm; }
.portada::before { content: ''; position: absolute; width: 150mm; height: 150mm; right: -70mm; top: 38mm; border-radius: 50%; background: radial-gradient(circle, #4b4628 0%, #34372a 35%, #1b2420 68%); }
.portada__marco { position: relative; flex: 1; display: flex; flex-direction: column; border: .5mm solid rgba(232,176,74,.55); padding: 7mm 7mm 6mm; }
.cabecera { display: flex; align-items: center; justify-content: space-between; padding-bottom: 4mm; border-bottom: .3mm solid rgba(247,243,234,.25); }
.cabecera__logo { height: 11mm; width: auto; }
.cabecera__meta { display: grid; text-align: right; gap: 1mm; font: 600 6.6pt/1.2 var(--body); letter-spacing: .14em; text-transform: uppercase; color: var(--on-night-2); }
.cabezal { margin: 6mm 0 0; font: 400 44pt/.9 var(--brand); letter-spacing: .01em; text-transform: uppercase; }
.cabezal em { color: #e8b04a; font-style: normal; font-weight: 400; }
.lema { margin-top: 2.5mm; padding-bottom: 4.5mm; border-bottom: .3mm solid rgba(247,243,234,.25); font: italic 500 10pt/1.3 var(--display); color: var(--on-night-2); }
.portada__tema { margin-top: 5mm; }
.portada__tema .ico--grande { width: 10mm; height: 10mm; color: #e8b04a; margin-bottom: 2.5mm; }
.portada__tema h2 { margin: 0; font: 600 22pt/1.06 var(--display); letter-spacing: -.01em; }
.portada__tema p { margin-top: 3mm; font-size: 8.8pt; line-height: 1.5; color: var(--on-night-2); max-width: 105mm; }
.portada__lista { margin: auto 0 0; padding: 3.5mm 0 0; list-style: none; display: grid; gap: 1.8mm; border-top: .3mm solid rgba(247,243,234,.25); }
.portada__lista li { display: flex; gap: 3mm; align-items: baseline; font-size: 8.4pt; line-height: 1.3; }
.portada__lista b { display: block; font: 700 6.2pt/1.4 var(--body); letter-spacing: .16em; text-transform: uppercase; color: #e8b04a; }
.portada__lista .num { flex: none; width: 6mm; font: 600 11pt/1 var(--display); color: #e8b04a; }

/* Editorial */
.titulo-seccion { margin: 0; font: 600 24pt/1.05 var(--display); letter-spacing: -.015em; }
.editorial__texto { margin-top: 6mm; font: 400 11pt/1.55 var(--display); }
.editorial__texto::first-letter { font-weight: 600; color: var(--accent); }
.firma { display: grid; gap: .8mm; margin-top: 5mm; padding-left: 4mm; border-left: .8mm solid var(--accent); font-size: 8pt; color: var(--ink-2); }
.firma b { color: var(--ink); font-size: 8.6pt; }
.sumario__titulo { margin: 9mm 0 3mm; font: 700 7pt/1 var(--body); letter-spacing: .18em; text-transform: uppercase; color: var(--accent-ink); }
.sumario { margin: 0; padding: 0; list-style: none; display: grid; gap: 0; border-top: .3mm solid var(--ink); }
.sumario li { display: flex; align-items: center; gap: 4mm; padding: 2.8mm 0; border-bottom: .3mm solid var(--line); }
.sumario .ico { width: 8mm; height: 8mm; padding: 1.6mm; border-radius: 50%; background: var(--accent-soft); color: var(--accent-ink); stroke-width: 4.5; }
.sumario__sec { display: block; font: 700 6.2pt/1.4 var(--body); letter-spacing: .14em; text-transform: uppercase; color: var(--ink-2); }
.sumario__tit { display: block; font: 600 10pt/1.25 var(--display); }

/* Noticia */
.noticia__banda { display: flex; align-items: center; gap: 2.5mm; margin: -13mm -12mm 7mm; padding: 4mm 12mm; background: var(--night); color: var(--on-night); font: 700 7pt/1 var(--body); letter-spacing: .18em; text-transform: uppercase; }
.noticia__banda .ico { width: 5mm; height: 5mm; color: #e8b04a; }
.noticia__n { margin-left: auto; color: var(--on-night-2); }
.noticia__titulo { margin: 0; font: 600 21pt/1.06 var(--display); letter-spacing: -.015em; }
.noticia__bajada { margin-top: 3.5mm; padding-bottom: 4mm; border-bottom: .3mm solid var(--ink); font: italic 500 10pt/1.42 var(--display); color: var(--ink-2); }
.noticia__cuerpo { margin-top: 4.5mm; column-count: 2; column-gap: 6mm; column-rule: .3mm solid var(--line); font-size: 9.8pt; line-height: 1.6; text-align: justify; hyphens: auto; }
.noticia__cuerpo p + p { margin-top: 2.6mm; }
.marca-agua { position: absolute; right: -10mm; bottom: 38mm; width: 62mm; height: 62mm; color: var(--accent); opacity: .09; stroke-width: 2.4; }
.dato { position: relative; }
.capitular::first-letter { float: left; margin: .6mm 1.6mm 0 0; font: 600 30pt/.8 var(--display); color: var(--accent); }
.dato { display: flex; align-items: center; gap: 4mm; margin-top: auto; padding: 4mm 5mm; border-radius: 3mm; background: var(--accent-soft); }
.dato__cifra { flex: none; font: 700 26pt/1 var(--display); color: var(--accent-ink); }
.dato__texto { font: 500 8.4pt/1.35 var(--body); }
.fuente { margin-top: 3mm; font-size: 6.8pt; line-height: 1.4; color: var(--ink-2); }

/* Contraportada */
.contra { background: var(--night); color: var(--on-night); justify-content: center; padding: 16mm 14mm; }
.contra__onda .ico--grande { width: 22mm; height: 22mm; color: #e8b04a; stroke-width: 2.6; margin-bottom: 6mm; }
.contra__titulo { margin: 0; font: 600 28pt/1.02 var(--display); }
.contra__titulo em { color: #e8b04a; }
.contra__texto { margin-top: 5mm; font-size: 10pt; line-height: 1.55; color: var(--on-night-2); }
.contra__lista { margin: 9mm 0 0; padding: 0; list-style: none; display: grid; gap: 3.5mm; }
.contra__lista li { display: grid; gap: .8mm; padding-left: 4mm; border-left: .8mm solid #e8b04a; font-size: 9pt; color: var(--on-night-2); }
.contra__lista b { color: var(--on-night); font-size: 8pt; letter-spacing: .12em; text-transform: uppercase; }
.contra__logo { margin-top: auto; height: 14mm; width: auto; align-self: flex-start; }
</style>
</head>
<body>${portada}${editorial}${noticias}${contra}</body>
</html>`;
}

function validar(ed, archivo) {
  const problemas = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ed.fecha || '')) problemas.push('"fecha" debe tener el formato AAAA-MM-DD');
  if (!ed.portada?.titular) problemas.push('falta "portada.titular"');
  if (!ed.editorial) problemas.push('falta "editorial"');
  if (!Array.isArray(ed.noticias) || ed.noticias.length !== 5) problemas.push('"noticias" debe tener exactamente 5 noticias');
  (ed.noticias || []).forEach((n, i) => {
    ['seccion', 'titulo', 'bajada', 'dato', 'datoTexto', 'fuente'].forEach(campo => {
      if (!n[campo]) problemas.push(`noticia ${i + 1}: falta "${campo}"`);
    });
    if (!Array.isArray(n.cuerpo) || n.cuerpo.length === 0) problemas.push(`noticia ${i + 1}: "cuerpo" debe ser una lista de párrafos`);
  });
  if (problemas.length) {
    console.error(`No se puede generar ${archivo}:\n- ${problemas.join('\n- ')}`);
    process.exit(1);
  }
}

function actualizarIndice() {
  const carpeta = path.join(DIR, 'ediciones');
  const ediciones = fs.readdirSync(carpeta)
    .filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map(f => JSON.parse(fs.readFileSync(path.join(carpeta, f), 'utf8')))
    .filter(ed => fs.existsSync(path.join(DIR, 'pdf', `${ed.fecha}.pdf`)))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .map(ed => ({
      fecha: ed.fecha,
      numero: ed.numero,
      titular: ed.portada.titular,
      noticias: ed.noticias.map(n => n.titulo),
      pdf: `revista/pdf/${ed.fecha}.pdf`,
      portada: `revista/portadas/${ed.fecha}.jpg`,
      og: `revista/og/${ed.fecha}.jpg`
    }));
  fs.writeFileSync(path.join(carpeta, 'index.json'), JSON.stringify({ actualizado: new Date().toISOString(), ediciones }, null, 2) + '\n');
  // La imagen de la última edición queda en las etiquetas para compartir de revista.html.
  if (ediciones[0]) actualizarPagina(ediciones[0]);
  return ediciones.length;
}

async function main() {
  const archivo = process.argv[2];
  const opcion = process.argv.indexOf('--vista-previa');
  const vistaPrevia = opcion > -1 ? path.resolve(process.argv[opcion + 1] || 'vista-previa') : null;
  if (!archivo) {
    console.error('Uso: node scripts/revista/generar.js revista/ediciones/AAAA-MM-DD.json');
    process.exit(1);
  }
  const ed = JSON.parse(fs.readFileSync(path.resolve(archivo), 'utf8'));
  if (!ed.numero) {
    const previas = fs.readdirSync(path.join(DIR, 'ediciones')).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f < `${ed.fecha}.json`);
    ed.numero = previas.length + 1;
  }
  validar(ed, archivo);

  fs.mkdirSync(path.join(DIR, 'pdf'), { recursive: true });
  fs.mkdirSync(path.join(DIR, 'portadas'), { recursive: true });
  const html = path.join(DIR, 'pdf', `.${ed.fecha}.html`);
  fs.writeFileSync(html, plantilla(ed));

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 560, height: 794 }, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(html).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);

    // Ninguna noticia puede salirse de su página.
    const desbordes = await page.$$eval('.pagina', paginas => paginas
      .map((p, i) => ({ i: i + 1, sobra: p.scrollHeight - p.clientHeight }))
      .filter(p => p.sobra > 1));
    if (vistaPrevia) {
      fs.mkdirSync(vistaPrevia, { recursive: true });
      const paginas = await page.$$('.pagina');
      for (let i = 0; i < paginas.length; i++) await paginas[i].screenshot({ path: path.join(vistaPrevia, `pagina-${i + 1}.png`) });
      console.log(`Vista previa: ${paginas.length} páginas en ${vistaPrevia}`);
    }
    if (desbordes.length) {
      console.error(`El texto no cabe en las páginas ${desbordes.map(d => d.i).join(', ')}. Acorta esos textos y vuelve a generar.`);
      process.exit(1);
    }

    await page.locator('.portada').screenshot({ path: path.join(DIR, 'portadas', `${ed.fecha}.jpg`), type: 'jpeg', quality: 82 });
    await page.pdf({ path: path.join(DIR, 'pdf', `${ed.fecha}.pdf`), preferCSSPageSize: true, printBackground: true });
    await generarOg(browser, { fecha: ed.fecha, numero: ed.numero, titular: ed.portada.titular, noticias: ed.noticias.map(n => n.titulo) });
  } finally {
    await browser.close();
    fs.rmSync(html, { force: true });
  }

  const total = actualizarIndice();
  console.log(`Listo: revista/pdf/${ed.fecha}.pdf (edición N.º ${ed.numero}). Ediciones publicadas: ${total}.`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
