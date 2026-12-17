// Reacciones y comentarios de cada edición de la revista.
// Las reacciones a la edición se cuentan a la vista de todos (sin nombres); reaccionar y comentar es para
// miembros aprobados de la comunidad, igual que en los episodios. Los comentarios solo los ven los miembros.
import {
  db, watchUser, signIn, isAdminUser, escapeHtml, avatarHtml, friendlyError,
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, query, orderBy,
  serverTimestamp, arrayUnion, arrayRemove
} from './community-core.js';

// Reacciones a la edición completa (lista de uid por reacción en revistaEdiciones/{fecha}).
const REACCIONES_EDICION = [
  ['hearts', '❤️', 'Me encantó'],
  ['smiles', '😊', 'Me alegró el día'],
  ['ideas', '💡', 'Me inspiró'],
  ['claps', '👏', 'Aplausos']
];
// Reacciones a cada comentario (las mismas de los episodios).
const REACCIONES_COMENTARIO = [['hearts', '❤️', 'Me encanta'], ['claps', '👏', 'Aplausos']];

const $ = id => document.getElementById(id);
const estado = { fecha: null, user: null, member: null, edicion: {}, comentarios: [], reportados: new Set() };

const aprobado = () => Boolean(estado.user && (estado.member?.status === 'approved' || isAdminUser(estado.user)));

const fechaHora = timestamp => {
  const date = timestamp?.toDate ? timestamp.toDate() : null;
  if (!date) return 'ahora';
  return date.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }) + ', ' + date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
};

function avisoReacciones(texto) {
  $('reacciones-aviso').textContent = texto || '';
}

// ---------- Reacciones a la edición ----------
function pintarReacciones() {
  const uid = estado.user?.uid;
  $('revista-reacciones').innerHTML = REACCIONES_EDICION.map(([campo, emoji, nombre]) => {
    const lista = estado.edicion[campo] || [];
    const mia = Boolean(uid && lista.includes(uid));
    return `<button type="button" class="revista-reaccion" data-reaccion="${campo}" aria-pressed="${mia}"
        aria-label="${nombre}: ${lista.length}">
        <span class="revista-reaccion__emoji" aria-hidden="true">${emoji}</span>
        <span class="revista-reaccion__nombre">${nombre}</span>
        <span class="revista-reaccion__cantidad" aria-hidden="true">${lista.length}</span>
      </button>`;
  }).join('');
}

async function cargarReacciones() {
  try {
    const snap = await getDoc(doc(db, 'revistaEdiciones', estado.fecha));
    estado.edicion = snap.exists() ? snap.data() : {};
  } catch (error) {
    console.error(error);
    estado.edicion = {};
  }
  pintarReacciones();
}

async function reaccionar(boton) {
  if (!estado.user) {
    avisoReacciones('Para reaccionar, entra con tu cuenta de la comunidad (más abajo).');
    $('opiniones-entrar')?.focus();
    return;
  }
  if (!aprobado()) {
    avisoReacciones('Podrás reaccionar cuando tu solicitud a la comunidad esté aprobada.');
    return;
  }
  const campo = boton.dataset.reaccion;
  const uid = estado.user.uid;
  const agregar = !(estado.edicion[campo] || []).includes(uid);
  boton.disabled = true;
  try {
    await setDoc(doc(db, 'revistaEdiciones', estado.fecha), { [campo]: agregar ? arrayUnion(uid) : arrayRemove(uid) }, { merge: true });
    const lista = estado.edicion[campo] || [];
    estado.edicion[campo] = agregar ? [...lista, uid] : lista.filter(item => item !== uid);
    avisoReacciones(agregar ? '¡Gracias por tu reacción!' : '');
    pintarReacciones();
    $('revista-reacciones').querySelector(`[data-reaccion="${campo}"]`)?.focus();
  } catch (error) {
    console.error(error);
    avisoReacciones(friendlyError(error));
    boton.disabled = false;
  }
}

// ---------- Comentarios ----------
function pintarCantidad() {
  const n = estado.comentarios.length;
  $('comentarios-cantidad').textContent = aprobado() && n ? `(${n})` : '';
}

function pintarInvitacion() {
  const cuerpo = $('comentarios-cuerpo');
  if (!estado.user) {
    cuerpo.innerHTML = `
      <div class="revista-comentarios__invitacion">
        <p>Los comentarios y las reacciones son para los miembros de la comunidad de Radio Conexión. Entra con tu cuenta para leer lo que opinan los demás y dejar el tuyo.</p>
        <div class="revista-comentarios__botones">
          <button type="button" class="btn btn-primary btn-sm" id="opiniones-entrar">Entrar con Google</button>
          <a class="btn btn-ghost btn-sm" href="comunidad.html">Unirme a la comunidad</a>
        </div>
        <p class="alert" role="alert" id="opiniones-error"></p>
      </div>`;
    return;
  }
  const pendiente = estado.member?.status === 'pending';
  cuerpo.innerHTML = `
    <div class="revista-comentarios__invitacion">
      <p>${pendiente
        ? 'Tu solicitud para unirte a la comunidad está en revisión. Cuando la aprueben podrás comentar y reaccionar.'
        : estado.member?.status === 'rejected'
          ? 'Tu cuenta no tiene acceso a los comentarios de la comunidad.'
          : 'Para comentar y reaccionar, primero solicita tu ingreso a la comunidad. Es gratis.'}</p>
      ${pendiente || estado.member?.status === 'rejected' ? '' : '<div class="revista-comentarios__botones"><a class="btn btn-primary btn-sm" href="comunidad.html">Solicitar ingreso</a></div>'}
    </div>`;
}

function pintarComentarios() {
  const uid = estado.user.uid;
  const admin = isAdminUser(estado.user);
  pintarCantidad();
  $('comentarios-cuerpo').innerHTML = `
    <ul class="comment-list">
      ${estado.comentarios.length ? estado.comentarios.map(c => `
        <li class="comment">
          ${avatarHtml(c, 36)}
          <div class="comment__body">
            <p class="comment__meta"><strong>${escapeHtml(c.name)}</strong> <span class="muted small">${escapeHtml(fechaHora(c.createdAt))}</span></p>
            <p class="comment__text">${escapeHtml(c.text)}</p>
            <div class="comment__actions">
              ${REACCIONES_COMENTARIO.map(([campo, emoji, nombre]) => {
                const lista = c[campo] || [];
                return `<button type="button" class="reaction" data-reaccion-comentario="${campo}" data-comentario="${escapeHtml(c.id)}" aria-pressed="${lista.includes(uid)}" aria-label="${nombre}${lista.length ? `: ${lista.length}` : ''}">${emoji}${lista.length ? ` <span>${lista.length}</span>` : ''}</button>`;
              }).join('')}
              ${c.uid === uid || admin ? `<button type="button" class="link-btn small" data-borrar="${escapeHtml(c.id)}">Borrar</button>` : ''}
              ${c.uid !== uid
                ? (estado.reportados.has(c.id)
                  ? '<span class="muted small">Reportado. Gracias, lo revisaremos.</span>'
                  : `<button type="button" class="link-btn small link-btn--quiet" data-reportar="${escapeHtml(c.id)}">Reportar</button>`)
                : ''}
            </div>
          </div>
        </li>`).join('') : '<li class="muted small">Aún no hay comentarios. ¡Sé la primera persona en comentar esta edición!</li>'}
    </ul>
    ${estado.member?.status === 'approved' ? `
    <form class="comment-form" id="comentario-form" novalidate>
      <label class="sr-only" for="comentario-texto">Escribe un comentario sobre esta edición</label>
      <textarea id="comentario-texto" name="text" maxlength="500" rows="2" placeholder="¿Qué noticia te gustó más? Escribe un comentario…" required></textarea>
      <button type="submit" class="btn btn-primary btn-sm">Comentar</button>
    </form>
    <p class="alert" role="alert" id="comentario-error"></p>` : '<p class="muted small">Para comentar con tu nombre necesitas un perfil aprobado en la comunidad.</p>'}`;
}

async function cargarComentarios() {
  $('comentarios-cuerpo').innerHTML = '<p class="muted small">Cargando comentarios…</p>';
  try {
    const snap = await getDocs(query(collection(db, 'revistaEdiciones', estado.fecha, 'comentarios'), orderBy('createdAt', 'asc')));
    estado.comentarios = snap.docs.map(item => ({ id: item.id, ...item.data() }));
    pintarComentarios();
  } catch (error) {
    console.error(error);
    $('comentarios-cuerpo').innerHTML = `<p class="alert">${escapeHtml(friendlyError(error))}</p>`;
  }
}

async function comentar(form) {
  const texto = form.text.value.trim();
  const error = $('comentario-error');
  if (!texto) { error.textContent = 'Escribe algo antes de comentar.'; return; }
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    // Las reglas exigen el nombre y la foto del perfil de la comunidad.
    const comentario = {
      uid: estado.user.uid,
      name: estado.member.name,
      photoURL: estado.member.photoURL || '',
      text: texto.slice(0, 500),
      createdAt: serverTimestamp()
    };
    const ref = await addDoc(collection(db, 'revistaEdiciones', estado.fecha, 'comentarios'), comentario);
    estado.comentarios.push({ ...comentario, id: ref.id, createdAt: null });
    pintarComentarios();
  } catch (err) {
    console.error(err);
    error.textContent = friendlyError(err);
    boton.disabled = false;
  }
}

async function reaccionarComentario(boton) {
  const { reaccionComentario: campo, comentario: id } = boton.dataset;
  const c = estado.comentarios.find(item => item.id === id);
  if (!c) return;
  const uid = estado.user.uid;
  const agregar = !(c[campo] || []).includes(uid);
  boton.disabled = true;
  try {
    await updateDoc(doc(db, 'revistaEdiciones', estado.fecha, 'comentarios', id), { [campo]: agregar ? arrayUnion(uid) : arrayRemove(uid) });
    c[campo] = agregar ? [...(c[campo] || []), uid] : c[campo].filter(item => item !== uid);
    pintarComentarios();
  } catch (error) {
    console.error(error);
    alert(friendlyError(error));
    boton.disabled = false;
  }
}

async function reportar(boton) {
  if (!confirm('¿Reportar este comentario? La administración lo revisará. Quien lo escribió no sabrá que fuiste tú.')) return;
  const id = boton.dataset.reportar;
  boton.disabled = true;
  try {
    await setDoc(doc(db, 'reports', `${id}_${estado.user.uid}`), {
      reporterUid: estado.user.uid, edicion: estado.fecha, commentId: id, createdAt: serverTimestamp()
    });
    estado.reportados.add(id);
  } catch (error) {
    // Si ya existía un reporte tuyo, las reglas no permiten repetirlo.
    if (String(error?.code).includes('permission-denied')) estado.reportados.add(id);
    else { console.error(error); alert(friendlyError(error)); boton.disabled = false; return; }
  }
  pintarComentarios();
}

async function borrar(boton) {
  if (!confirm('¿Borrar este comentario?')) return;
  const id = boton.dataset.borrar;
  boton.disabled = true;
  try {
    await deleteDoc(doc(db, 'revistaEdiciones', estado.fecha, 'comentarios', id));
    estado.comentarios = estado.comentarios.filter(item => item.id !== id);
    pintarComentarios();
  } catch (error) {
    console.error(error);
    alert(friendlyError(error));
    boton.disabled = false;
  }
}

// ---------- Sesión ----------
async function alCambiarSesion(user) {
  estado.user = user;
  estado.member = null;
  estado.comentarios = [];
  if (user) {
    try {
      const snap = await getDoc(doc(db, 'members', user.uid));
      estado.member = snap.exists() ? snap.data() : null;
    } catch (error) {
      console.error(error);
    }
  }
  pintarReacciones();
  avisoReacciones('');
  pintarCantidad();
  if (aprobado()) await cargarComentarios();
  else pintarInvitacion();
}

export function iniciarOpiniones(edicion) {
  estado.fecha = edicion.fecha;
  $('opiniones').hidden = false;
  pintarReacciones();
  cargarReacciones();

  $('revista-reacciones').addEventListener('click', event => {
    const boton = event.target.closest('[data-reaccion]');
    if (boton) reaccionar(boton);
  });

  const cuerpo = $('comentarios-cuerpo');
  cuerpo.addEventListener('click', async event => {
    if (event.target.closest('#opiniones-entrar')) {
      try {
        await signIn();
      } catch (error) {
        console.error(error);
        $('opiniones-error').textContent = friendlyError(error);
      }
      return;
    }
    const reaccion = event.target.closest('[data-reaccion-comentario]');
    if (reaccion) return reaccionarComentario(reaccion);
    const reporte = event.target.closest('[data-reportar]');
    if (reporte) return reportar(reporte);
    const borrado = event.target.closest('[data-borrar]');
    if (borrado) return borrar(borrado);
  });
  cuerpo.addEventListener('submit', event => {
    if (event.target.id !== 'comentario-form') return;
    event.preventDefault();
    comentar(event.target);
  });

  watchUser(alCambiarSesion);
}
