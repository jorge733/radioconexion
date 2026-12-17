// Revista "Conexión Positiva": muestra el PDF de cada edición como un libro que se hojea.
// pdf.js dibuja cada página del PDF y StPageFlip (assets/vendor/page-flip) hace el efecto de hoja.
import * as pdfjs from './assets/vendor/pdfjs/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./assets/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

const PROPORCION = 148 / 210; // ancho / alto de una página (A5)
const $ = id => document.getElementById(id);
const el = {
  meta: $('edicion-meta'),
  titulo: $('edicion-titulo'),
  descargar: $('revista-descargar'),
  pantalla: $('revista-pantalla'),
  escenario: $('revista-escenario'),
  estado: $('revista-estado'),
  estadoTexto: $('revista-estado-texto'),
  libro: $('revista-libro'),
  controles: $('revista-controles'),
  anterior: $('revista-anterior'),
  siguiente: $('revista-siguiente'),
  pagina: $('revista-pagina'),
  sumario: $('revista-sumario'),
  lista: $('revista-lista'),
  archivo: $('archivo'),
  archivoLista: $('revista-archivo')
};

const SITIO = 'https://www.radioconexionweb.com';

// Opciones para compartir: enlaces a cada red, copiar el enlace y el menú del teléfono (Web Share) si existe.
function prepararCompartir(edicion) {
  // Cada edición tiene su dirección para compartir: muestra su propia portada y titular en las redes
  // (api/revista-compartir.js) y lleva a /revista?edicion=AAAA-MM-DD.
  const url = `${SITIO}/revista/${edicion.fecha}`;
  const texto = `Conexión Positiva N.º ${edicion.numero}: ${edicion.titular}. Cinco buenas noticias de Radio Conexión.`;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(texto);
  const enlaces = {
    'compartir-whatsapp': `https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`,
    'compartir-facebook': `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    'compartir-x': `https://x.com/intent/post?text=${t}&url=${u}`,
    'compartir-telegram': `https://t.me/share/url?url=${u}&text=${t}`,
    'compartir-linkedin': `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
    'compartir-correo': `mailto:?subject=${encodeURIComponent(`Conexión Positiva: ${edicion.titular}`)}&body=${encodeURIComponent(`${texto}\n\nLéela aquí: ${url}`)}`
  };
  Object.entries(enlaces).forEach(([id, href]) => { $(id).href = href; });

  const caja = $('revista-compartir');
  const aviso = $('compartir-aviso');
  const avisar = mensaje => {
    aviso.textContent = mensaje;
    clearTimeout(avisar.espera);
    avisar.espera = setTimeout(() => { aviso.textContent = ''; }, 4000);
  };

  $('compartir-copiar').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      avisar('¡Enlace copiado! Ya puedes pegarlo donde quieras.');
    } catch {
      window.prompt('Copia este enlace:', url);
    }
  });

  const datos = { title: `Conexión Positiva · ${edicion.titular}`, text: texto, url };
  const puedeCompartir = typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(datos));
  const compartirNativo = () => navigator.share(datos).catch(error => {
    if (error?.name !== 'AbortError') avisar('No se pudo abrir el menú para compartir. Usa una de las opciones de arriba.');
  });
  if (puedeCompartir) {
    $('compartir-mas').hidden = false;
    $('compartir-mas').addEventListener('click', compartirNativo);
  }

  // El botón de arriba abre el menú del teléfono; en el computador lleva a las opciones.
  const boton = $('revista-compartir-btn');
  boton.hidden = false;
  boton.addEventListener('click', () => {
    if (puedeCompartir && matchMedia('(pointer: coarse)').matches) return compartirNativo();
    caja.scrollIntoView({ behavior: 'smooth', block: 'center' });
    caja.focus({ preventScroll: true });
  });
  caja.hidden = false;
}

const fechaLarga = iso => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)));
};

function mostrarError(texto, pdf) {
  el.estado.classList.add('is-error');
  el.estadoTexto.textContent = texto;
  if (pdf) {
    const enlace = document.createElement('a');
    enlace.className = 'btn btn-primary btn-sm';
    enlace.href = pdf;
    enlace.textContent = 'Abrir el PDF';
    el.estado.append(enlace);
  }
}

// Tamaño del libro: que la página (o las dos páginas abiertas) quepa a lo ancho y a lo alto de la pantalla.
function medirLibro() {
  const pantallaCompleta = document.fullscreenElement === el.escenario;
  const ancho = el.escenario.clientWidth - (pantallaCompleta ? 32 : 0);
  const alto = window.innerHeight - (pantallaCompleta ? 32 : 150);
  const dosPaginas = ancho >= 600;
  const anchoPorAlto = Math.max(alto, 320) * PROPORCION * (dosPaginas ? 2 : 1);
  const final = Math.floor(Math.min(ancho, anchoPorAlto, dosPaginas ? 1120 : 560));
  el.libro.style.width = `${final}px`;
  return dosPaginas ? final / 2 : final;
}

async function dibujarPaginas(pdf, anchoPagina) {
  // Nitidez: al menos 900 px de ancho por página (pantallas de alta densidad), sin pasar de 1600.
  const anchoImagen = Math.min(Math.max(anchoPagina * (window.devicePixelRatio || 1), 900), 1600);
  const imagenes = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    el.estadoTexto.textContent = `Preparando la página ${n} de ${pdf.numPages}…`;
    const pagina = await pdf.getPage(n);
    const base = pagina.getViewport({ scale: 1 });
    const viewport = pagina.getViewport({ scale: anchoImagen / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await pagina.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    imagenes.push(canvas.toDataURL('image/jpeg', 0.9));
    pagina.cleanup();
  }
  return imagenes;
}

function textoPagina(libro, total) {
  const i = libro.getCurrentPageIndex();
  if (i === 0) return `Portada · 1 de ${total}`;
  if (libro.getOrientation() === 'portrait') return `Página ${i + 1} de ${total}`;
  if (i >= total - 1) return `Contraportada · ${total} de ${total}`;
  return `Páginas ${i + 1} y ${Math.min(i + 2, total)} de ${total}`;
}

function pintarSumario(edicion, libro) {
  el.lista.replaceChildren(...edicion.noticias.map((titulo, i) => {
    const li = document.createElement('li');
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.innerHTML = `<span class="revista__num">Pág. ${i + 3}</span>`;
    boton.append(document.createTextNode(titulo));
    boton.addEventListener('click', () => {
      libro.flip(i + 2);
      el.escenario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    li.append(boton);
    return li;
  }));
  el.sumario.hidden = false;
}

function pintarArchivo(ediciones, actual) {
  if (ediciones.length < 2) return;
  el.archivoLista.replaceChildren(...ediciones.map(ed => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'revista__tarjeta';
    a.href = `?edicion=${ed.fecha}`;
    if (ed.fecha === actual.fecha) a.setAttribute('aria-current', 'true');
    const img = document.createElement('img');
    img.src = ed.portada;
    img.alt = '';
    img.loading = 'lazy';
    img.width = 296;
    img.height = 420;
    const texto = document.createElement('span');
    texto.className = 'revista__tarjeta-texto';
    const fecha = document.createElement('span');
    fecha.className = 'muted small';
    fecha.textContent = `N.º ${ed.numero} · ${fechaLarga(ed.fecha)}`;
    const titular = document.createElement('strong');
    titular.textContent = ed.titular;
    texto.append(fecha, titular);
    a.append(img, texto);
    li.append(a);
    return li;
  }));
  el.archivo.hidden = false;
}

// Firebase (reacciones y comentarios) empieza a descargarse de inmediato, en paralelo con la revista.
const moduloOpiniones = import('./revista-comunidad.js');
moduloOpiniones.catch(() => {}); // el error se informa más abajo, al usarlo

async function iniciar() {
  let ediciones;
  try {
    const respuesta = await fetch('revista/ediciones/index.json', { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error(respuesta.status);
    ({ ediciones } = await respuesta.json());
  } catch (error) {
    el.titulo.textContent = 'La revista no está disponible';
    mostrarError('No pudimos cargar las ediciones. Intenta de nuevo en unos minutos.');
    return;
  }
  if (!ediciones?.length) {
    el.titulo.textContent = 'Muy pronto';
    mostrarError('Todavía no hay ediciones publicadas. ¡Vuelve mañana!');
    return;
  }

  const pedida = new URLSearchParams(location.search).get('edicion');
  const edicion = ediciones.find(ed => ed.fecha === pedida) || ediciones[0];
  const esHoy = edicion === ediciones[0];

  el.meta.textContent = `${esHoy ? 'Última edición' : 'Edición anterior'} · N.º ${edicion.numero} · ${fechaLarga(edicion.fecha)}`;
  el.titulo.textContent = edicion.titular;
  document.title = `${edicion.titular} · Conexión Positiva · Radio Conexión`;
  el.descargar.href = edicion.pdf;
  el.descargar.setAttribute('download', `conexion-positiva-${edicion.fecha}.pdf`);
  el.descargar.hidden = false;
  pintarArchivo(ediciones, edicion);
  prepararCompartir(edicion);
  // Reacciones y comentarios (Firebase) se cargan aparte, sin esperar a que se dibuje la revista.
  moduloOpiniones
    .then(modulo => modulo.iniciarOpiniones(edicion))
    .catch(error => console.error('No se pudieron cargar las reacciones y comentarios', error));

  if (!window.St?.PageFlip) {
    mostrarError('Tu navegador no puede mostrar la revista con efecto de hoja, pero puedes leerla en PDF.', edicion.pdf);
    return;
  }

  let imagenes;
  try {
    const pdf = await pdfjs.getDocument(edicion.pdf).promise;
    imagenes = await dibujarPaginas(pdf, medirLibro());
    pdf.destroy();
  } catch (error) {
    console.error(error);
    mostrarError('No pudimos abrir esta edición.', edicion.pdf);
    return;
  }

  const anchoPagina = medirLibro();
  const libro = new window.St.PageFlip(el.libro, {
    width: Math.round(anchoPagina),
    height: Math.round(anchoPagina / PROPORCION),
    size: 'stretch',
    minWidth: 200,
    maxWidth: 560,
    minHeight: 284,
    maxHeight: 795,
    showCover: true,
    usePortrait: true,
    drawShadow: true,
    maxShadowOpacity: 0.45,
    flippingTime: 800,
    mobileScrollSupport: true,
    swipeDistance: 24
  });
  // Cada hoja es una imagen normal (no un lienzo), así se ve nítida en pantallas de alta densidad.
  const hojas = imagenes.map((src, i) => {
    const hoja = document.createElement('div');
    hoja.className = 'revista__hoja';
    if (i === 0 || i === imagenes.length - 1) hoja.dataset.density = 'hard';
    const img = document.createElement('img');
    img.src = src;
    img.alt = i === 0 ? `Portada: ${edicion.titular}` : `Página ${i + 1}`;
    img.draggable = false;
    hoja.append(img);
    return hoja;
  });
  libro.loadFromHTML(hojas);
  el.estado.hidden = true;
  el.libro.classList.add('is-listo');

  const total = imagenes.length;
  const actualizar = () => {
    const i = libro.getCurrentPageIndex();
    el.pagina.textContent = textoPagina(libro, total);
    el.anterior.disabled = i === 0;
    el.siguiente.disabled = i >= total - (libro.getOrientation() === 'portrait' ? 1 : 2) && i !== 0;
  };
  libro.on('flip', actualizar);
  libro.on('changeOrientation', actualizar);
  el.anterior.addEventListener('click', () => libro.flipPrev());
  el.siguiente.addEventListener('click', () => libro.flipNext());
  el.controles.hidden = false;
  actualizar();
  pintarSumario(edicion, libro);

  document.addEventListener('keydown', event => {
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'ArrowRight') libro.flipNext();
    if (event.key === 'ArrowLeft') libro.flipPrev();
  });

  let espera;
  const reajustar = () => {
    clearTimeout(espera);
    espera = setTimeout(() => { medirLibro(); libro.update(); actualizar(); }, 120);
  };
  window.addEventListener('resize', reajustar);

  if (el.escenario.requestFullscreen) {
    el.pantalla.hidden = false;
    el.pantalla.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else el.escenario.requestFullscreen().catch(() => {});
    });
    document.addEventListener('fullscreenchange', () => {
      el.pantalla.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa';
      reajustar();
    });
  }
}

iniciar();
