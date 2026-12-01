// ── Estado global ─────────────────────────────────────────────────────────────
let tipoSeleccionado = null;
let fotosData        = [null, null, null, null];
let fotoSlotActivo   = null;
let userLocation     = null;
let permiteUbicacionManual = false;
let markersMap       = {};
let targetCasa       = null;
let usuarioActualId = null;
let usuarioEsAdmin = false;
let operacionSeleccionada = 'arriendo';
let operacionFiltro = 'arriendo';

const TIPO_ICON  = { apartamento:'🏢', habitacion:'🛏', apartaestudio:'🏠', casa:'🏡' };
const TIPO_LABEL = { apartamento:'Apartamento', habitacion:'Habitación', apartaestudio:'Apartaestudio', casa:'Casa' };
const BOGOTA_BOUNDS = [
[-74.244, 4.456], // Suroeste - Bosa / Soacha
[-73.866, 4.836] // Noreste - Usaquén / La Calera
];
// ── Mapa ──────────────────────────────────────────────────────────────────────
const map = new maplibregl.Map({
    container: 'ml-map',
    style: buildStyle(MARTIN),
    center: [-74.057, 4.677],
    zoom: 14.2,
    minZoom: 10.33, 
    maxZoom: 17,
    maxBounds: BOGOTA_BOUNDS,
    renderWorldCopies: false, 
    pitch: 0,
    bearing: 0,
    attributionControl: true,
});


async function cargarUsuarioActual() {
    try {
        const res = await fetch('/auth/me');
        const user = await res.json();
        if (user.autenticado) {
            usuarioActualId = Number(user.id);
            usuarioEsAdmin = user.es_admin === true;
        }
    } catch (err) {
        usuarioActualId = null;
        usuarioEsAdmin = false;
    }
}


// registerPoiIcons(map),
// Sin zoom, sin brújula: el zoom debe ser con gestos de los dedos igual la brujula 
map.addControl(new maplibregl.NavigationControl({ showZoom: false, showCompass: true }));



const zoomInfo = document.getElementById('zoom-info');
// Zoom en pantalla
map.on('move', () => {
  zoomInfo.innerHTML = 'Zoom: ' + map.getZoom().toFixed(2);
 });


// Registro de eventos al cargar el mapa
map.on('load', async () => {
    // Cargar el icono SVG desde el servidor (se guardará en caché)
    loadCasaMarkerIcon(map);

    map.addSource('ruta', { type:'geojson', data:{ type:'FeatureCollection', features:[] } });
    map.addLayer({
        id: 'ruta-line', type: 'line', source: 'ruta',
        paint: { 'line-color':'#e63946', 'line-width':5, 'line-opacity':0.85 }
    });

    await cargarUsuarioActual();

//Para una vista previa con la foto, servidor debuelve etiquetas Open Graph para /?casa=ID
    await abrirCasaDesdeURL();
});

// 1. Clic en un Clúster (Varias propiedades en el mismo edificio)

map.on('click', 'casas-clusters', async (e) => {
    const features = map.queryRenderedFeatures(e.point, { layers: ['casas-clusters'] });
    if (!features.length) return;

    const clusterId = features[0].properties.cluster_id;
    const source = map.getSource('casas');

    try {
        const leafFeatures = await source.getClusterLeaves(clusterId, 50, 0);

        const container = document.getElementById('cluster-items-container');
        container.innerHTML = '';

        leafFeatures.forEach(f => {
            container.insertAdjacentHTML(
                'beforeend',
                generarTarjetaInmobiliaria(f.properties, f.geometry.coordinates)
            );
        });

        document.getElementById('cluster-sheet').style.display = 'block';
        document.getElementById('overlay').style.display = 'block';
    } catch (err) {
        console.error('getClusterLeaves falló:', err);
    }
});

// map.on('click', 'casas-clusters', (e) => {
//     const features = map.queryRenderedFeatures(e.point, { layers: ['casas-clusters'] });
//     if (!features.length) return;

//     const clusterId = features[0].properties.cluster_id;
//     const source = map.getSource('casas');

//     source.getClusterLeaves(clusterId, 50, 0, (err, leafFeatures) => {
//         if (err) return;

//         const container = document.getElementById('cluster-items-container');
//         container.innerHTML = '';


//         leafFeatures.forEach(f => {
//             const props = f.properties;
//             const coords = f.geometry.coordinates;

//             const cardHTML = generarTarjetaInmobiliaria(props, coords);
//             container.insertAdjacentHTML('beforeend', cardHTML);
//         });

//         document.getElementById('cluster-sheet').style.display = 'block';
//         document.getElementById('overlay').style.display = 'block';
//     });
// });

// 2. Clic en un Marcador Individual
map.on('click', 'casas-individuales', (e) => {
    const feature = e.features[0];
    const coords = feature.geometry.coordinates.slice();
    const props = feature.properties;

    document.getElementById('property-card-container').innerHTML =
        generarTarjetaInmobiliaria(props, coords);

    document.getElementById('property-sheet').style.display = 'block';
    document.getElementById('overlay').style.display = 'block';
});

// Cambiar cursor sobre la capa Symbol
map.on('mouseenter', 'casas-clusters', () => { map.getCanvas().style.cursor = 'pointer'; });
map.on('mouseleave', 'casas-clusters', () => { map.getCanvas().style.cursor = ''; });
map.on('mouseenter', 'casas-individuales', () => { map.getCanvas().style.cursor = 'pointer'; });
map.on('mouseleave', 'casas-individuales', () => { map.getCanvas().style.cursor = ''; });

// Helper para generar el diseño de las tarjetas

function generarTarjetaInmobiliaria(props, coords) {
    let fotos = [];

    if (Array.isArray(props.fotos)) {
        fotos = props.fotos;
    } else {
        try {
            fotos = JSON.parse(props.fotos || '[]');
        } catch (error) {}
    }

    // const fotoUrl = fotos[0] || 'https://via.placeholder.com/640x420?text=Sin+imagen';
    const fotosGaleria = fotos.length
    ? fotos
    : ['https://via.placeholder.com/640x420?text=Sin+imagen'];

    const galeriaId = `galeria-${Number(props.id)}`;

    const imagenesGaleria = fotosGaleria.map((foto, indice) => `
        <img
            class="inmo-card-photo ${indice === 0 ? 'active' : ''}"
            src="${foto}"
            alt="Foto ${indice + 1} del inmueble">
    `).join('');

    const controlesGaleria = fotosGaleria.length > 1
        ? `
        <button class="inmo-card-gallery-arrow previous"
                type="button"
                onclick="moverFoto('${galeriaId}', -1)"
                aria-label="Foto anterior">‹</button>
        <span class="inmo-card-photo-counter">1/${fotosGaleria.length}</span>
        <button class="inmo-card-gallery-arrow next"
                type="button"
                onclick="moverFoto('${galeriaId}', 1)"
                aria-label="Foto siguiente">›</button>
      `
        : '';

    const operacion = props.operacion === 'venta' ? 'Venta' : 'Arriendo';
    const tipo = TIPO_LABEL[props.tipo] || 'Inmueble';
    const direccion = props.direccion || 'Bogotá, Colombia';
    const titulo = `${tipo} en ${operacion}`;
    const descripcion = props.descripcion || '';
    const precio = props.precio
        ? `$${Number(props.precio).toLocaleString('es-CO')}`
        : 'Precio no disponible';

    const puedeEliminar = usuarioEsAdmin ||
        (usuarioActualId !== null &&
         Number(props.propietario_id) === usuarioActualId);

    const botonEliminar = puedeEliminar
        ? `<button class="inmo-card-delete"
                   type="button"
                   onclick="eliminarCasa(${Number(props.id)})">
               Eliminar publicación
           </button>`
        : '';

    const botonCompartir = `<button class="inmo-card-share" type="button"
        onclick="compartirCasa(${Number(props.id)})">
    <img src="/static/img/send.svg" alt="" width="18" height="18">
    Compartir
</button>`;

    const botonQR = puedeEliminar
    ? `<button class="inmo-card-qr" type="button"
               onclick="imprimirQR(${Number(props.id)}, '${props.tipo}', '${props.operacion}')"
               title="Imprimir código QR">
           <img src="/static/img/qr-code.svg" alt="" width="18" height="18">
           QR
       </button>`
    : '';

    return `
        <article class="inmo-card">
            <div class="inmo-card-img-container" id="${galeriaId}">
            ${imagenesGaleria}
            ${controlesGaleria}
            <button class="inmo-card-close"
                type="button"
                onclick="cerrarFichaCasa()"
                aria-label="Cerrar">×</button>
            </div>

            <div class="inmo-card-body">
                <p class="inmo-card-location">${direccion}</p>
                <p class="inmo-card-price">${precio}</p>
                <h2 class="inmo-card-title">${titulo}</h2>
                ${descripcion
                    ? `<p class="inmo-card-description">${descripcion}</p>`
                    : ''}
       <div class="inmo-card-actions">${botonCompartir}${botonQR}${botonEliminar}</div>
            </div>
        </article>
    `;
}


function moverFoto(galeriaId, direccion) {
    const galeria = document.getElementById(galeriaId);
    if (!galeria) return;

    const imagenes = [...galeria.querySelectorAll('.inmo-card-photo')];
    if (imagenes.length < 2) return;

    const actual = imagenes.findIndex(imagen =>
        imagen.classList.contains('active')
    );

    const siguiente = (actual + direccion + imagenes.length) % imagenes.length;

    imagenes.forEach((imagen, indice) => {
        imagen.classList.toggle('active', indice === siguiente);
    });

    galeria.querySelector('.inmo-card-photo-counter').textContent =
        `${siguiente + 1}/${imagenes.length}`;
}

async function compartirCasa(id) {
    const url = `${location.origin}/?casa=${id}`;
    try {
        if (navigator.share) {
            await navigator.share({ title: 'Habitta', text: 'Mira este inmueble en Habitta', url });
            return;
        }
        await navigator.clipboard.writeText(url);
        showToast('🔗 Enlace copiado');
    } catch (err) {
        if (err.name === 'AbortError') return;   // el usuario cerró el menú
        window.prompt('Copia este enlace:', url);
    }
}

function imprimirQR(id, tipo, operacion) {
    const w = window.open('', '_blank');
    if (!w) { showToast('Permite las ventanas emergentes para imprimir.'); return; }

    const tipoTxt = TIPO_LABEL[tipo] || 'Inmueble';
    const opTxt   = operacion === 'venta' ? 'EN VENTA' : 'EN ARRIENDO';
    const colorOp = operacion === 'venta' ? '#1d3557' : '#e63946'; 

    w.document.write(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>QR ${tipoTxt} ${opTxt}</title>
<style>
  body { font-family: system-ui, sans-serif; text-align: center; margin: 0; padding: 48px 24px; }
  h1   { font-size: 2.2rem; color: #47b066; margin: 0 0 16px; }
  .op  { display: inline-block; padding: 8px 28px; border-radius: 999px;
         background: ${colorOp}; color: #fff; font-size: 1.8rem; font-weight: 800;
         letter-spacing: .06em; margin-bottom: 12px;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .tipo { font-size: 2.4rem; font-weight: 800; margin: 0 0 8px; color: #171717; }
  p    { font-size: 1.3rem; margin: 0 0 24px; color: #222; }
  img  { width: 380px; max-width: 90%; }
</style></head><body>
  <h1>habitta</h1>
  <div class="op">${opTxt}</div>
  <div class="tipo">${tipoTxt}</div>
  <p>Escanea para ver este inmueble</p>
  <img src="/casas/${id}/qr" alt="Código QR" onload="window.print()">
</body></html>`);
    w.document.close();
}

async function abrirCasaDesdeURL() {
    const id = Number(new URLSearchParams(location.search).get('casa'));
    if (!id) return;
    try {
        const res  = await fetch('/casas');
        const data = await res.json();
        const f = data.features.find(x => Number(x.properties.id) === id);
        if (!f) { showToast('Esta publicación ya no está disponible.'); return; }

        const coords = f.geometry.coordinates;
        if (f.properties.operacion !== operacionFiltro) filtrarOperacion(f.properties.operacion);
        map.flyTo({ center: coords, zoom: 16 });

        document.getElementById('property-card-container').innerHTML =
            generarTarjetaInmobiliaria(f.properties, coords);
        document.getElementById('property-sheet').style.display = 'block';
        document.getElementById('overlay').style.display = 'block';
    } catch (err) {
        console.error('No se pudo abrir la publicación compartida:', err);
    }
}


function cerrarClusterSheet(){
    document.getElementById('cluster-sheet').style.display = 'none';
    document.getElementById('overlay').style.display = 'none';
}

function cerrarFichaCasa() {
    document.getElementById('property-sheet').style.display = 'none';
    document.getElementById('overlay').style.display = 'none';
}

function cerrarTodo(){
    cerrarSheet();
    cerrarClusterSheet();
    cerrarFichaCasa();
}


// ── Sheet ─────────────────────────────────────────────────────────────────────
//
async function abrirSheet() {
    // Verificar si está autenticado
    const res = await fetch('/auth/me');
    const user = await res.json();
    console.log('autenticado:', user.autenticado);
    if (!user.autenticado) {
        // Guardar intención y redirigir a Google
         console.log('redirigiendo...');
        sessionStorage.setItem('pendiente_publicar', '1');
        window.location.href = '/auth/google';
        return;
    }
    <!-- aca va todo lo de habitaciones, garage y baños -->
    permiteUbicacionManual = user.limite_publicaciones === null || user.limite_publicaciones > 1;

    // Mostrar foto del usuario en el botón
    // if (user.foto) {
    //     document.getElementById('btn-add').innerHTML =
    //         `<img src="${user.foto}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;">`;
    // }

    _abrirSheetInterno();
}

function _abrirSheetInterno() {
    tipoSeleccionado = null;
    fotosData = [null,null,null,null];
    document.getElementById('inp-precio').value = '';
    seleccionarOperacion('arriendo');
    document.querySelectorAll('.tipo-chip').forEach(c => c.classList.remove('selected'));
    document.getElementById('inp-telefono').value = '';
    document.getElementById('inp-descripcion').value = '';
    document.getElementById('inp-direccion').value = '';
    document.getElementById('inp-lat').value = '';
    document.getElementById('inp-lng').value = '';
    document.getElementById('ubicacion-manual').checked = false;
    document.getElementById('ubicacion-manual-wrap').style.display = permiteUbicacionManual ? 'block' : 'none';
    [0,1,2,3].forEach(resetSlot);
    document.getElementById('btn-guardar').disabled = true;
    document.getElementById('btn-guardar').textContent = 'Publicar arriendo';
    alternarUbicacionManual();
    document.getElementById('sheet').style.display  = 'flex';
    document.getElementById('overlay').style.display = 'block';
}

function alternarUbicacionManual() {
    const manual = permiteUbicacionManual && document.getElementById('ubicacion-manual').checked;
    document.getElementById('gps-status').style.display = manual ? 'none' : 'flex';
    for (const id of ['inp-direccion', 'inp-lat', 'inp-lng']) {
        document.getElementById(id).disabled = !manual;
    }
    if (!manual) obtenerGPS();
    else actualizarBotonGuardar();
}

// Al cargar la página, verificar si venía a publicar
window.addEventListener('load', async () => {
    if (sessionStorage.getItem('pendiente_publicar')) {
        sessionStorage.removeItem('pendiente_publicar');
        const res = await fetch('/auth/me');
        const user = await res.json();
        if (user.autenticado) {
            permiteUbicacionManual = user.limite_publicaciones === null || user.limite_publicaciones > 1;
            _abrirSheetInterno();
        }
    }
});
function cerrarSheet() {
    document.getElementById("sheet").style.display  = "none";
    document.getElementById("overlay").style.display = "none";
}

// ── GPS ───────────────────────────────────────────────────────────────────────
function obtenerGPS() {
    const statusEl = document.getElementById('gps-status');
    const textEl   = document.getElementById('gps-text');
    statusEl.className = '';
    textEl.textContent  = 'Obteniendo ubicación…';

    if (!navigator.geolocation) {
        statusEl.classList.add('error');
        textEl.textContent = 'Tu navegador no soporta geolocalización';
        return;
    }

    navigator.geolocation.getCurrentPosition(
        pos => {
            userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            statusEl.classList.add('ok');
            textEl.textContent = 'Ubicación obtenida ✓';
            actualizarBotonGuardar();
        },
        err => {
            statusEl.classList.add('error');
            textEl.textContent = 'No se pudo obtener tu ubicación';
        },
        { enableHighAccuracy: true, timeout: 10000 }
    );
}

// ── Centrar el mapa en la ubicación actual ────────────────────────────────────
function centrarUbicacion() {
    if (!navigator.geolocation) {
        showToast('Este navegador no permite obtener la ubicación.');
        return;
    }

    const boton = document.getElementById('btn-locate');
    boton.disabled = true;
    boton.title = 'Buscando ubicación…';

    navigator.geolocation.getCurrentPosition(
        pos => {
            userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            map.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: 15 });
            boton.disabled = false;
            boton.title = 'Mi ubicación';
            actualizarBotonGuardar();
        },
        err => {
            boton.disabled = false;
            boton.title = 'Mi ubicación';
            if (err.code === err.PERMISSION_DENIED) {
                showToast('Permite el acceso a la ubicación en tu navegador para usar esta función.');
            } else if (err.code === err.TIMEOUT) {
                showToast('No se pudo obtener la ubicación a tiempo. Inténtalo de nuevo.');
            } else {
                showToast('No se pudo obtener tu ubicación. Revisa el GPS y los permisos del navegador.');
            }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
}

// ── Tipo de vivienda ─────────────────────────────────────────────────────────
function selTipo(el) {
    document.querySelectorAll('.tipo-chip').forEach(c => c.classList.remove('selected'));
    el.classList.add('selected');
    tipoSeleccionado = el.dataset.tipo;
    actualizarBotonGuardar();
}

function actualizarBotonGuardar() {
    const manual = permiteUbicacionManual && document.getElementById('ubicacion-manual').checked;
    const lat = document.getElementById('inp-lat').value;
    const lng = document.getElementById('inp-lng').value;
    const ubicacionLista = manual
        ? !!document.getElementById('inp-direccion').value.trim() && lat !== '' && lng !== ''
        : !!userLocation;
    document.getElementById('btn-guardar').disabled = !(tipoSeleccionado && ubicacionLista);
}

// ── Fotos ─────────────────────────────────────────────────────────────────────
function clickFoto(idx) {
    fotoSlotActivo = idx;
    const input = document.getElementById('foto-input');
    input.value = '';
    input.click();
}

function onFotoSelected(e) {
    const file = e.target.files[0];
    if (!file || fotoSlotActivo === null) return;
    const reader = new FileReader();
    reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX = 800;
            let w = img.width, h = img.height;
            if (w > MAX || h > MAX) {
                if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
                else       { w = Math.round(w * MAX / h); h = MAX; }
            }
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            const data = canvas.toDataURL('image/jpeg', 0.75);
            fotosData[fotoSlotActivo] = data;
            renderSlot(fotoSlotActivo, data);
        };
        img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
}

function renderSlot(idx, src) {
    const slot = document.getElementById('slot-'+idx);
    slot.innerHTML = `<img src="${src}"><button class="remove-foto" onclick="event.stopPropagation();quitarFoto(${idx})">✕</button>`;
    slot.onclick = () => clickFoto(idx);
}

function quitarFoto(idx) {
    fotosData[idx] = null;
    resetSlot(idx);
}

function resetSlot(idx) {
    const slot = document.getElementById('slot-'+idx);
    slot.innerHTML = '📷';
    slot.onclick = () => clickFoto(idx);
}

async function recargarCasas() {
    const res = await fetch('/casas');
    if (!res.ok) throw new Error('No se pudieron cargar las publicaciones.');

    const data = await res.json();
    data.features = data.features.filter(
        feature => feature.properties.operacion === operacionFiltro
    );
    map.getSource('casas').setData(data);
}

function filtrarOperacion(operacion) {
    operacionFiltro = operacion;
    document.querySelectorAll('.filtro-op').forEach(button => {
        button.classList.toggle(
            'activo',
            button.textContent.trim().toLowerCase() ===
                (operacion === 'venta' ? 'compra' : 'arriendo')
        );
    });
    recargarCasas();
}

function seleccionarOperacion(operacion) {
    operacionSeleccionada = operacion;
    document.querySelectorAll('.operacion-chip').forEach(button => {
        button.classList.toggle(
            'seleccionado',
            button.dataset.operacion === operacion
        );
    });

    const titulo = operacion === 'venta' ? 'Publicar venta' : 'Publicar arriendo';
    document.getElementById('titulo-publicacion').textContent = titulo;
    document.getElementById('btn-guardar').textContent = titulo;
}



// async function recargarCasas() {
//     const res = await fetch('/casas');
//     map.getSource('casas').setData(await res.json());
// }
// ── Guardar ───────────────────────────────────────────────────────────────────
// Un usuario qeu no sea root no puede agragar mas de (1) publicacion, debe contratar nuestros servicios
// para que un usuario publique debe validar su numero de telefono mediante un sms o whatsapp
function guardarArriendo() {
    const manual = permiteUbicacionManual && document.getElementById('ubicacion-manual').checked;
    if (!tipoSeleccionado || (!manual && !userLocation)) return;
    const telefono    = document.getElementById('inp-telefono').value.trim();
    const descripcion = document.getElementById('inp-descripcion').value.trim();
    const fotos       = fotosData.filter(Boolean);
    
    const precio = Number(document.getElementById('inp-precio').value);

    if (!Number.isInteger(precio) || precio <= 100_000) {
        showToast('Ingresa un precio mayor a 100.000.');
    return;
    }

    const payload = {
        nombre:      TIPO_LABEL[tipoSeleccionado] || tipoSeleccionado,
        descripcion,
        lat:         manual ? Number(document.getElementById('inp-lat').value) : userLocation.lat,
        lng:         manual ? Number(document.getElementById('inp-lng').value) : userLocation.lng,
        direccion:   manual ? document.getElementById('inp-direccion').value.trim() : '',
        tipo:        tipoSeleccionado,
        operacion: operacionSeleccionada,
        precio,
        telefono,
        fotos,
    };

    const btn = document.getElementById('btn-guardar');
    btn.disabled    = true;
    btn.textContent = 'Publicando…';

    fetch('/casas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    })
    .then(r => {
        if (r.status === 401) {
            showToast('Tu sesión expiró. Inicia sesión de nuevo.');
            setTimeout(() => { window.location.href = '/auth/google'; }, 1200);
            throw new Error('__sesion__');
        }
        return r;
    })
    .then(r => r.ok ? r.json() : r.json().then(e => { throw new Error(e.detail) }))
    .then(casa => {
        cerrarSheet();
        recargarCasas();
        map.flyTo({ center: [casa.lng, casa.lat], zoom: 15 });
        showToast('✅ Arriendo publicado'); // toca corregir porque tambien puede ser una venta o si yo administro esta publicacion debe destacar ya que yo soy el usuario root admin con capacidad para eliminar cualquier publicacion
    })
    .catch(err => {
        btn.disabled    = false;
        btn.textContent = 'Publicar arriendo';
        showToast('❌ ' + err.message);
    });
}


// ── Eliminar ──────────────────────────────────────────────────────────────────
function eliminarCasa(id) {
    if (!confirm('¿Eliminar este arriendo?')) return;
    fetch('/casas/' + id, { method: 'DELETE' })
        .then(r => {
            if (r.status === 401) {
                showToast('Tu sesión expiró. Inicia sesión de nuevo.');
                setTimeout(() => { window.location.href = '/auth/google'; }, 1200);
                throw new Error('__sesion__');
            }
            if (r.status === 204) {
                recargarCasas();
                return;
            }
            return r.json().catch(() => ({})).then(e => {
                throw new Error(e.detail || 'No se pudo eliminar la publicación.');
            });
        })
        .catch(err => {
            if (err.message !== '__sesion__') showToast('❌ ' + err.message);
        });
}
// toca añadir un contador para que se eliminen automáticamente cada 45 días
// toca añadir un contador para que se eliminen automatica mente cada 45 dias 

// ── WebSocket ─────────────────────────────────────────────────────────────────
// Porque estamos usando websockets??????

function conectarWS() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(proto + '://' + location.host + '/ws');

    ws.onmessage = e => {
        const msg = JSON.parse(e.data);

        if (msg.tipo === 'nuevo_pin') {
            const c = msg.casa;
            recargarCasas();
            showToast('🏠 Nuevo arriendo: ' + (TIPO_LABEL[c.tipo] || c.tipo));
        } else if (msg.tipo === 'pin_eliminado') {
            recargarCasas();
        }
    };
    ws.onclose = () => setTimeout(conectarWS, 3000);
    ws.onerror = () => ws.close();
}

conectarWS();

// Reposicionar sheet cuando el teclado virtual aparece (iOS/Android)
if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
        const sheet = document.getElementById('sheet');
        if (sheet.style.display === 'flex') {
            const offset = window.innerHeight - window.visualViewport.height;
            sheet.style.maxHeight = (window.visualViewport.height * 0.92) + 'px';
            sheet.style.bottom    = offset + 'px';
        }
    });
}

// ── Toast ─────────────────────────────────────────────────────────────────────
let toastTimer = null;
function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent   = msg;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.style.display = 'none', 3000);
}
