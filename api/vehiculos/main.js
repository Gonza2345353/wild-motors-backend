const router = require('express').Router();
const fileupload = require('express-fileupload');
const path = require('path');
const fs = require('fs');
const db = require('../../db/index.js');
const middlewareSeg = require('../middlewareSeg.js');

const CARPETA_IMAGENES = path.join(__dirname, '../../../Frontend/src/imagenes/vehiculos');
const EXTENSIONES_PERMITIDAS = ['.png', '.jpg', '.jpeg', '.webp'];
const MAX_TEXTOS_SECUNDARIOS = 3;

const CAMPOS_AUTO = [
  'modelo', 'anio', 'precio', 'potencia_cv', 'cilindrada',
  'motor', 'kilometraje', 'aceleracion', 'velocidad_max',
];

const CATALOGOS = [
  { campo: 'marca', tabla: 'marca', columna: 'marca_id' },
  { campo: 'tipo', tabla: 'tipo_vehiculo', columna: 'tipo_id' },
  { campo: 'transmision', tabla: 'transmision', columna: 'transmision_id' },
  { campo: 'traccion', tabla: 'traccion', columna: 'traccion_id' },
  { campo: 'motorizacion', tabla: 'motorizacion', columna: 'motorizacion_id' },
  { campo: 'color', tabla: 'color', columna: 'color_id' },
  { campo: 'estado', tabla: 'estado', columna: 'estado_id' },
];

const GALERIA = [
  { campo: 'imagen_frontal_3_4', vista: 'frontal_34' },
  { campo: 'imagen_trasera_3_4', vista: 'trasera_34' },
  { campo: 'imagen_lateral', vista: 'lateral' },
  { campo: 'imagen_frontal', vista: 'frontal' },
  { campo: 'imagen_trasera', vista: 'trasera' },
  { campo: 'imagen_interior', vista: 'interior' },
];


router.use(fileupload({
  createParentPath: true,
  limits: { fileSize: 5 * 1024 * 1024 },
  abortOnLimit: true,
  responseOnLimit: 'la imagen supera los 5 MB',
}));

router.use((req, res, next) => {
  const archivos = Object.values(req.files || {});
  const hayInvalido = archivos.some(
    (archivo) => !EXTENSIONES_PERMITIDAS.includes(path.extname(archivo.name).toLowerCase())
  );

  if (hayInvalido) return res.status(400).send('formato de imagen no permitido');
  next();
});

async function buscarIds(conn, body) {
  const ids = {};

  for (const catalogo of CATALOGOS) {
    const nombre = body[catalogo.campo];
    const sql = `SELECT ${catalogo.columna} AS id FROM ${catalogo.tabla} WHERE nombre = ?`;
    const [filas] = await conn.query(sql, [nombre]);

    if (filas.length === 0) throw new Error(`${catalogo.campo} "${nombre}" no existe en la base de datos`);

    ids[catalogo.columna] = filas[0].id;
  }

  return ids;
}

function datosDelAuto(body) {
  const datos = {};

  for (const campo of CAMPOS_AUTO) {
    datos[campo] = body[campo] || null;
  }

  return datos;
}

// Cada auto tiene su carpeta de fotos: vehiculo_1, vehiculo_2...
function carpetaDe(vehiculo_id) {
  return `vehiculo_${vehiculo_id}`;
}

// Guarda una imagen en la carpeta del auto y devuelve su ruta (la que se guarda en la base)
async function guardarArchivo(archivo, carpeta, campo) {
  const extension = path.extname(archivo.name).toLowerCase();
  const nombre = `${Date.now()}_${campo}${extension}`; // ej: 1732400000000_imagen_lateral.jpg

  await archivo.mv(path.join(CARPETA_IMAGENES, carpeta, nombre));

  return `${carpeta}/${nombre}`;
}

// Guarda el texto principal y los secundarios (con la foto de cada secundario)
async function guardarTextos(conn, req, vehiculo_id, carpeta) {
  const secundarios = JSON.parse(req.body.textos_secundarios || '[]').slice(0, MAX_TEXTOS_SECUNDARIOS);

  // Primero se arma una sola lista con todos los textos
  const textos = [
    { tipo: 'principal', titulo: req.body.titulo_principal, descripcion: req.body.texto_principal },
  ];

  secundarios.forEach((t, i) => {
    textos.push({
      tipo: 'secundario',
      titulo: t.titulo,
      descripcion: t.texto,
      url_imagen: t.url_imagen, // la foto que ya tenía (viene del frontend al editar)
      numero: i + 1,            // el texto 1 usa la foto "imagen_texto_secundario_1", etc.
    });
  });

  // Después se guarda uno por uno
  let orden = 1;

  for (const texto of textos) {
    if (!texto.titulo) continue; // texto vacío: se ignora

    const campo = `imagen_texto_secundario_${texto.numero}`;
    const archivo = texto.numero && req.files && req.files[campo];

    if (archivo) texto.url_imagen = await guardarArchivo(archivo, carpeta, campo);

    await conn.query('INSERT INTO textos SET ?', {
      vehiculo_id: vehiculo_id,
      tipo: texto.tipo,
      titulo: texto.titulo,
      descripcion: texto.descripcion,
      url_imagen: texto.url_imagen || null,
      orden: orden++,
    });
  }
}

// Guarda las fotos de la galería que se subieron (reemplaza la foto de esa vista si ya había una)
async function guardarGaleria(conn, req, vehiculo_id, carpeta) {
  for (let i = 0; i < GALERIA.length; i++) {
    const { campo, vista } = GALERIA[i];
    const archivo = req.files && req.files[campo];

    if (!archivo) continue;

    const url_imagen = await guardarArchivo(archivo, carpeta, campo);

    await conn.query(
      'DELETE FROM imagenes_vehiculos WHERE vehiculo_id = ? AND tipo_vista = ?',
      [vehiculo_id, vista]
    );
    await conn.query('INSERT INTO imagenes_vehiculos SET ?', {
      vehiculo_id: vehiculo_id,
      url_imagen: url_imagen,
      tipo_vista: vista,
      orden: i + 1,
    });
  }
}

// ============================================================
// 4) RUTAS
// ============================================================

// GET /api/vehiculos → todos los autos, cada uno con sus textos e imágenes
router.get('/', async (req, res, next) => {
  try {
    const sqlVehiculos = `
      SELECT v.vehiculo_id, m.nombre AS marca, t.nombre AS tipo,
      tr.nombre AS transmision, tra.nombre AS traccion,
      mo.nombre AS motorizacion, c.nombre AS color,
      e.nombre AS estado, v.modelo, v.anio, v.precio,
      v.potencia_cv, v.cilindrada, v.motor, v.kilometraje,
      v.aceleracion, v.velocidad_max
      FROM vehiculos v
      INNER JOIN marca m ON v.marca_id = m.marca_id
      INNER JOIN tipo_vehiculo t ON v.tipo_id = t.tipo_id
      INNER JOIN transmision tr ON v.transmision_id = tr.transmision_id
      INNER JOIN traccion tra ON v.traccion_id = tra.traccion_id
      INNER JOIN motorizacion mo ON v.motorizacion_id = mo.motorizacion_id
      INNER JOIN color c ON v.color_id = c.color_id
      INNER JOIN estado e ON v.estado_id = e.estado_id
    `;

    const [vehiculos] = await db.query(sqlVehiculos);
    const [textos] = await db.query('SELECT vehiculo_id, tipo, titulo, descripcion, url_imagen, orden FROM textos ORDER BY orden');
    const [imagenes] = await db.query('SELECT vehiculo_id, url_imagen, tipo_vista, orden FROM imagenes_vehiculos ORDER BY orden');

    for (const vehiculo of vehiculos) {
      vehiculo.textos = textos.filter(t => t.vehiculo_id === vehiculo.vehiculo_id);
      vehiculo.imagenes = imagenes.filter(i => i.vehiculo_id === vehiculo.vehiculo_id);
    }

    res.status(200).json(vehiculos);
  } catch (err) {
    next(err);
  }
});

// POST /api/vehiculos → agrega un auto (todo en una transacción: o se guarda todo o no se guarda nada)
router.post('/', middlewareSeg({ rol: 'admin' }), async (req, res, next) => {
  let conn;

  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const ids = await buscarIds(conn, req.body);
    const [resultado] = await conn.query('INSERT INTO vehiculos SET ?', { ...ids, ...datosDelAuto(req.body) });
    const vehiculo_id = resultado.insertId;

    await guardarTextos(conn, req, vehiculo_id, carpetaDe(vehiculo_id));
    await guardarGaleria(conn, req, vehiculo_id, carpetaDe(vehiculo_id));

    await conn.commit();
    res.status(201).json({ vehiculo_id });
  } catch (err) {
    if (conn) await conn.rollback();
    next(err);
  } finally {
    if (conn) conn.release();
  }
});

// PUT /api/vehiculos/:id → modifica un auto
router.put('/vehiculo:id', middlewareSeg({ rol: 'admin' }), async (req, res, next) => {
  const vehiculo_id = req.params.id;
  let conn;

  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const ids = await buscarIds(conn, req.body);
    await conn.query('UPDATE vehiculos SET ? WHERE vehiculo_id = ?', [
      { ...ids, ...datosDelAuto(req.body) },
      vehiculo_id,
    ]);

    // Los textos se borran y se vuelven a guardar con lo que mandó el formulario
    await conn.query('DELETE FROM textos WHERE vehiculo_id = ?', [vehiculo_id]);
    await guardarTextos(conn, req, vehiculo_id, carpetaDe(vehiculo_id));
    await guardarGaleria(conn, req, vehiculo_id, carpetaDe(vehiculo_id));

    await conn.commit();
    res.json({ vehiculo_id: Number(vehiculo_id) });
  } catch (err) {
    if (conn) await conn.rollback();
    next(err);
  } finally {
    if (conn) conn.release();
  }
});

// DELETE /api/vehiculos/:id → elimina un auto con sus textos, imágenes y carpeta
router.delete('/:id', middlewareSeg({ rol: 'admin' }), async (req, res, next) => {
  const vehiculo_id = req.params.id;
  let conn;

  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    await conn.query('DELETE FROM textos WHERE vehiculo_id = ?', [vehiculo_id]);
    await conn.query('DELETE FROM imagenes_vehiculos WHERE vehiculo_id = ?', [vehiculo_id]);
    await conn.query('DELETE FROM vehiculos WHERE vehiculo_id = ?', [vehiculo_id]);

    await conn.commit();

    fs.rmSync(path.join(CARPETA_IMAGENES, carpetaDe(vehiculo_id)), { recursive: true, force: true });
    res.send('ok');
  } catch (err) {
    if (conn) await conn.rollback();
    next(err);
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;