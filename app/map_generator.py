import os
import json
from typing import Protocol, Sequence

class CasaLike(Protocol):

    id: int
    nombre: str
    direccion: str
    descripcion: str
    lat: float
    lng: float
    tipo: str
    precio: str
    operacion: str
    telefono: str
    fotos: list[str]

MAPLIBRE_JS  = "/static/libs/maplibre-gl.js"
MAPLIBRE_CSS = "/static/libs/maplibre-gl.css"

def build_map() -> str:

    MARTIN_PUBLIC = os.getenv("MARTIN_PUBLIC", "http://localhost:3000")
    OSRM_CAR_URL  = os.getenv("OSRM_CAR_URL",  "http://localhost:5010")
    OSRM_FOOT_URL = os.getenv("OSRM_FOOT_URL", "http://localhost:5011")
    

    return f"""
    <link href='{MAPLIBRE_CSS}' rel='stylesheet' />
    <script src='{MAPLIBRE_JS}'></script>
    <script src='/static/js/map-style.js'></script>
    <link rel='stylesheet' href='/static/css/map.css' />

    <div id="ml-map"></div>
    <h1 class="logo">habitta</h1>
    <div id="filtro-operacion">
    <button type="button" class="filtro-op activo"
            onclick="filtrarOperacion('arriendo')">Arriendo</button>
    <button type="button" class="filtro-op"
            onclick="filtrarOperacion('venta')">Compra</button>
    </div>
    
    <div id="toast"></div>
    <div id="overlay" onclick="cerrarTodo()"></div>

    <div id="zoom-info" class="zoom-info"></div>
    
        <button id="btn-locate" onclick="centrarUbicacion()" title="Mi ubicación">
        <img src="/static/img/location.svg" alt="Mi ubicación" width="22" height="22">
    </button>

    <button id="btn-add" onclick="abrirSheet()" title="Publicar nuevo">
        <img src="/static/img/add-house.svg" alt="">
        <span>Publicar nuevo</span>
    </button>

    <!-- Contenedor Desplegable para Múltiples Arriendos en un Edificio (Clúster) -->
    <div id="cluster-sheet" class="cluster-sheet">

        <div>
            <h3 id="cluster-title">Propiedades disponibles en este punto</h3>
            <button onclick="cerrarClusterSheet()">✕</button>
        </div>
        <div id="cluster-items-container" class="cluster-items-container"></div>
    </div>


    <div id="property-sheet"
     class="property-sheet"
     role="dialog"
     aria-modal="true"
     aria-label="Detalle del inmueble">
    <div id="property-card-container"></div>
</div>

    <!-- Bottom Sheet -->
    <div id="sheet">
        <div class="sheet-handle"></div>
        <div class="sheet-inner">

        <h2 id="titulo-publicacion">Publicar arriendo</h2>

<span class="field-label">¿Qué deseas publicar?</span>
<div class="operacion-grid">
    <button type="button" class="operacion-chip seleccionado"
            data-operacion="arriendo" onclick="seleccionarOperacion('arriendo')">
        Publicar arriendo
    </button>
    <button type="button" class="operacion-chip"
            data-operacion="venta" onclick="seleccionarOperacion('venta')">
        Publicar venta
    </button>
</div>

            <span class="field-label">Tipo de vivienda</span>
            <div class="tipo-grid">
                <div class="tipo-chip" data-tipo="apartamento"   onclick="selTipo(this)"><span class="icon"></span>Apartamento</div>
                <div class="tipo-chip" data-tipo="habitacion"    onclick="selTipo(this)"><span class="icon"></span>Habitación</div>
                <div class="tipo-chip" data-tipo="apartaestudio" onclick="selTipo(this)"><span class="icon"></span>Apartaestudio</div>
                <div class="tipo-chip" data-tipo="casa"          onclick="selTipo(this)"><span class="icon"></span>Casa</div>
            </div>

            <label class="field-label" for="inp-telefono">Número de contacto</label>
            <input id="inp-telefono" type="tel" placeholder="Ej: 300 123 4567" inputmode="tel">

            <label class="field-label" for="inp-precio">Precio</label>
            <input id="inp-precio" type="number" min="101" step="1000" placeholder="Ej: 1600000" inputmode="numeric">

            <div id="ubicacion-manual-wrap" class="ubicacion-manual-wrap">
                <label>
                    <input id="ubicacion-manual" type="checkbox" onchange="alternarUbicacionManual()">
                    Ingresar ubicación de la propiedad
                </label>
                <label class="field-label" for="inp-direccion">Dirección de la propiedad</label>
                <input id="inp-direccion" type="text" placeholder="Ej: Calle 80 # 15-20" oninput="actualizarBotonGuardar()">
                <div class="coords-row">
                    <div><label class="field-label" for="inp-lat">Latitud</label><input id="inp-lat" type="number" step="any" placeholder="4.65" oninput="actualizarBotonGuardar()"></div>
                    <div><label class="field-label" for="inp-lng">Longitud</label><input id="inp-lng" type="number" step="any" placeholder="-74.06" oninput="actualizarBotonGuardar()"></div>
                </div>
            </div>

            <label class="field-label" for="inp-descripcion">Descripción (opcional)</label>
            <textarea id="inp-descripcion" placeholder="Ej: 2 hab, cerca al parque, $1.200.000…"></textarea>

            <span class="field-label">Fotos (máx. 4)</span>
            <div class="fotos-grid">
                <div class="foto-slot" id="slot-0" onclick="clickFoto(0)">📷</div>
                <div class="foto-slot" id="slot-1" onclick="clickFoto(1)">📷</div>
                <div class="foto-slot" id="slot-2" onclick="clickFoto(2)">📷</div>
                <div class="foto-slot" id="slot-3" onclick="clickFoto(3)">📷</div>
            </div>
            <input type="file" id="foto-input" accept="image/*" onchange="onFotoSelected(event)">

            <div id="gps-status">
                <div class="dot"></div>
                <span id="gps-text">Obteniendo ubicación…</span>
            </div>

            <button id="btn-guardar" onclick="guardarArriendo()" disabled>Publicar arriendo</button>
        </div>
    </div>

    <script>
    const MARTIN    = "{MARTIN_PUBLIC}";
    const OSRM_CAR  = "{OSRM_CAR_URL}";
    const OSRM_FOOT = "{OSRM_FOOT_URL}";
    </script>
    <script src='/static/js/map.js'></script>
    """
