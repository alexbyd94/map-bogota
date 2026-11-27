-- =============================================================================
-- 01_init.sql  —  PostGIS setup para Bogotá Arriendos
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;
CREATE EXTENSION IF NOT EXISTS hstore;

CREATE TABLE usuarios (
    id                       SERIAL PRIMARY KEY,
    google_id                TEXT UNIQUE,
    telefono                 TEXT UNIQUE,
    telefono_verificado_en   TIMESTAMPTZ,
    email                    TEXT,
    nombre                   TEXT,
    foto_url                 TEXT,
    interes_cliente          TEXT CHECK (interes_cliente IN (
                                 'arrendar',
                                 'publicar_arriendo',
                                 'comprar',
                                 'vender',
                                 'ambas'
                             )),
    terminos_version         TEXT,
    terminos_aceptados_en    TIMESTAMPTZ,
    privacidad_version       TEXT,
    privacidad_aceptada_en   TIMESTAMPTZ,
    marketing_email          BOOLEAN NOT NULL DEFAULT FALSE,
    marketing_whatsapp       BOOLEAN NOT NULL DEFAULT FALSE,
    marketing_actualizado_en TIMESTAMPTZ,
    creado_en                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (google_id IS NOT NULL OR telefono IS NOT NULL)
);

CREATE TABLE casas (
    id          SERIAL PRIMARY KEY,
    usuario_id  INTEGER REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre      VARCHAR(200) NOT NULL,
    direccion   TEXT NOT NULL DEFAULT '',
    descripcion TEXT NOT NULL DEFAULT '',
    ubicacion   GEOGRAPHY(POINT, 4326) NOT NULL,
    tipo        VARCHAR(30) NOT NULL DEFAULT 'casa'
                CHECK (tipo IN (
                    'apartamento',
                    'habitacion',
                    'apartaestudio',
                    'casa'
                )),
    operacion   VARCHAR(10) NOT NULL DEFAULT 'arriendo'
                CHECK (operacion IN ('arriendo', 'venta')),
    precio      BIGINT NOT NULL CHECK (precio > 100),
    telefono    VARCHAR(30) NOT NULL DEFAULT '',
    fotos       JSONB NOT NULL DEFAULT '[]'::jsonb
                CHECK (jsonb_typeof(fotos) = 'array'),
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_casas_ubicacion
    ON casas USING GIST (ubicacion);

CREATE INDEX idx_casas_tipo
    ON casas (tipo);

CREATE INDEX idx_casas_operacion
    ON casas (operacion);

CREATE INDEX idx_casas_usuario
    ON casas (usuario_id);

CREATE TABLE permisos_publicacion (
    usuario_id        INTEGER PRIMARY KEY
                      REFERENCES usuarios(id) ON DELETE CASCADE,
    max_publicaciones INTEGER
                      CHECK (max_publicaciones IS NULL OR max_publicaciones >= 1),
    concedido_por     INTEGER
                      REFERENCES usuarios(id) ON DELETE SET NULL,
    concedido_en      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expira_en         TIMESTAMPTZ
);

CREATE TABLE consent_records (
    id            BIGSERIAL PRIMARY KEY,
    usuario_id    INTEGER NOT NULL
                  REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo          TEXT NOT NULL CHECK (tipo IN (
                      'terminos',
                      'tratamiento_datos',
                      'marketing_email',
                      'marketing_whatsapp'
                  )),
    aceptado      BOOLEAN NOT NULL,
    version       TEXT NOT NULL,
    registrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip            INET,
    user_agent    TEXT
);

CREATE INDEX idx_consent_records_usuario_fecha
    ON consent_records (usuario_id, registrado_en DESC);

CREATE TABLE auditoria_publicaciones (
    id             BIGSERIAL PRIMARY KEY,
    casa_id        BIGINT NOT NULL,
    accion         TEXT NOT NULL,
    realizada_por  INTEGER
                   REFERENCES usuarios(id) ON DELETE SET NULL,
    propietario_id INTEGER
                   REFERENCES usuarios(id) ON DELETE SET NULL,
    realizada_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    detalle        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE outbox_events (
    id              BIGSERIAL PRIMARY KEY,
    event_type      TEXT NOT NULL,
    aggregate_id    BIGINT NOT NULL,
    payload         JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at    TIMESTAMPTZ,
    attempts        INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error      TEXT
);

CREATE INDEX idx_outbox_events_pending
    ON outbox_events (next_attempt_at, id)
    WHERE processed_at IS NULL;
