
const router = require('express').Router()
const fileupload = require('express-fileupload')
const path = require('path')
const fs = require('fs')
const db = require('../../db/index.js')
const middlewareSeg = require('../middlewareSeg.js')

const CARPETA_IMAGENES = path.join(__dirname, '../../imagenes/vehiculos')

const GALERIA = [
  { campo: 'imagen_frontal_3_4', vista: 'frontal_34' },
  { campo: 'imagen_trasera_3_4', vista: 'trasera_34' },
  { campo: 'imagen_lateral', vista: 'lateral' },
  { campo: 'imagen_frontal', vista: 'frontal' },
  { campo: 'imagen_trasera', vista: 'trasera' },
  { campo: 'imagen_interior', vista: 'interior' }
]

router.use(fileupload({
  createParentPath: true,
  limits: { fileSize: 5 * 1024 * 1024 },
  abortOnLimit: true,
  responseOnLimit: 'La imagen supera los 5 MB'
}))

// Validar imágenes
function validarArchivos(req, res, next) {
  const permitidos = ['.png', '.jpg', '.jpeg', '.webp']
  const tipos = ['image/png', 'image/jpeg', 'image/webp']

  for (const archivo of Object.values(req.files || {}).flat()) {
    const extension = path.extname(archivo.name).toLowerCase()

    if (!permitidos.includes(extension) || !tipos.includes(archivo.mimetype)) {
      return res.status(400).send('Formato de imagen no permitido')
    }
  }

  next()
}

// Buscar ID de una opción
async function buscarId(tabla, columna, nombre) {
  const [filas] = await db.query(
    `SELECT ${columna} AS id FROM ${tabla} WHERE nombre = ?`,
    [nombre]
  )

  if (!filas.length) throw new Error(`No existe: ${nombre}`)

  return filas[0].id
}

// Obtener IDs de las opciones
async function buscarIds(body) {
  const [marca_id, tipo_id, transmision_id, traccion_id, motorizacion_id, color_id, estado_id] =
    await Promise.all([
      buscarId('marca', 'marca_id', body.marca),
      buscarId('tipo_vehiculo', 'tipo_id', body.tipo),
      buscarId('transmision', 'transmision_id', body.transmision),
      buscarId('traccion', 'traccion_id', body.traccion),
      buscarId('motorizacion', 'motorizacion_id', body.motorizacion),
      buscarId('color', 'color_id', body.color),
      buscarId('estado', 'estado_id', body.estado)
    ])

  return {
    marca_id,
    tipo_id,
    transmision_id,
    traccion_id,
    motorizacion_id,
    color_id,
    estado_id
  }
}

// Preparar datos del vehículo
function datosDelAuto(body) {
  const cilindrada = body.cilindrada === '' || body.cilindrada == null
    ? null
    : Number(body.cilindrada)

  if (cilindrada !== null && (!Number.isInteger(cilindrada) || cilindrada < 50 || cilindrada > 10000)) {
    throw new Error('La cilindrada debe ser un número entero entre 50 y 10000 cc')
  }

  return {
    modelo: body.modelo,
    anio: body.anio,
    precio: body.precio,
    potencia_cv: body.potencia_cv,
    cilindrada: body.motorizacion === 'Eléctrico' ? null : cilindrada,
    motor: body.motor,
    kilometraje: body.kilometraje,
    aceleracion: body.aceleracion,
    velocidad_max: body.velocidad_max
  }
}

// Guardar una imagen
async function guardarArchivo(archivo, vehiculo_id, campo) {
  const extension = path.extname(archivo.name).toLowerCase()
  const ruta = `vehiculo_${vehiculo_id}/${Date.now()}_${campo}${extension}`

  await archivo.mv(path.join(CARPETA_IMAGENES, ruta))

  return ruta
}

// Guardar textos del vehículo
async function guardarTextos(req, vehiculo_id) {
  const sql = 'INSERT INTO textos SET ?'

  await db.query(sql, {
    vehiculo_id,
    tipo: 'principal',
    titulo: req.body.titulo_principal,
    descripcion: req.body.texto_principal,
    orden: 1
  })

  const secundarios = JSON.parse(req.body.textos_secundarios || '[]')

  for (let i = 0; i < secundarios.length; i++) {
    const texto = secundarios[i]
    const campo = `imagen_texto_secundario_${i + 1}`
    const archivo = req.files?.[campo]

    let url_imagen = texto.url_imagen || null

    if (archivo) {
      url_imagen = await guardarArchivo(archivo, vehiculo_id, campo)
    }

    await db.query(sql, {
      vehiculo_id,
      tipo: 'secundario',
      titulo: texto.titulo,
      descripcion: texto.texto,
      url_imagen,
      orden: i + 2
    })
  }
}

// Guardar galería
async function guardarGaleria(req, vehiculo_id) {
  for (let i = 0; i < GALERIA.length; i++) {
    const foto = GALERIA[i]
    const archivo = req.files?.[foto.campo]

    if (!archivo) continue

    const url_imagen = await guardarArchivo(archivo, vehiculo_id, foto.campo)

    await db.query(
      'DELETE FROM imagenes_vehiculos WHERE vehiculo_id = ? AND tipo_vista = ?',
      [vehiculo_id, foto.vista]
    )

    await db.query('INSERT INTO imagenes_vehiculos SET ?', {
      vehiculo_id,
      url_imagen,
      tipo_vista: foto.vista,
      orden: i + 1
    })
  }
}

// Consulta común de vehículos
const SQL_VEHICULO = `
  SELECT v.vehiculo_id, v.modelo, v.anio, v.precio,
         v.potencia_cv, v.cilindrada, v.motor,
         v.kilometraje, v.aceleracion, v.velocidad_max,
         m.nombre AS marca, t.nombre AS tipo,
         tr.nombre AS transmision, tra.nombre AS traccion,
         mo.nombre AS motorizacion, c.nombre AS color,
         e.nombre AS estado
  FROM vehiculos v
  INNER JOIN marca m ON v.marca_id = m.marca_id
  INNER JOIN tipo_vehiculo t ON v.tipo_id = t.tipo_id
  INNER JOIN transmision tr ON v.transmision_id = tr.transmision_id
  INNER JOIN traccion tra ON v.traccion_id = tra.traccion_id
  INNER JOIN motorizacion mo ON v.motorizacion_id = mo.motorizacion_id
  INNER JOIN color c ON v.color_id = c.color_id
  INNER JOIN estado e ON v.estado_id = e.estado_id
`

// Obtener vehículos y aplicar filtros
router.get('/', async (req, res) => {
  try {
    const { tipo_id, marcas, precioMinimo, precioMaximo, motorizacion } = req.query

    let sql = SQL_VEHICULO + ' WHERE 1 = 1'
    const valores = []

    if (tipo_id) {
      sql += ' AND v.tipo_id = ?'
      valores.push(tipo_id)
    }

    if (marcas) {
      sql += ' AND v.marca_id IN (?)'
      valores.push(marcas.split(',').filter(Boolean))
    }

    if (precioMinimo) {
      sql += ' AND v.precio >= ?'
      valores.push(precioMinimo)
    }

    if (precioMaximo) {
      sql += ' AND v.precio <= ?'
      valores.push(precioMaximo)
    }

    if (motorizacion && motorizacion !== 'todos') {
      sql += ' AND mo.nombre = ?'
      valores.push(motorizacion)
    }

    const [vehiculos] = await db.query(sql, valores)

    const [textos] = await db.query(
      'SELECT vehiculo_id, tipo, titulo, descripcion, url_imagen, orden FROM textos ORDER BY orden'
    )

    const [imagenes] = await db.query(
      'SELECT vehiculo_id, url_imagen, tipo_vista, orden FROM imagenes_vehiculos ORDER BY orden'
    )

    for (const vehiculo of vehiculos) {
      vehiculo.textos = textos.filter(t => t.vehiculo_id === vehiculo.vehiculo_id)
      vehiculo.imagenes = imagenes.filter(i => i.vehiculo_id === vehiculo.vehiculo_id)
    }

    res.json(vehiculos)
  } catch (error) {
    console.error('Error al obtener los vehículos:', error)
    res.status(500).send('Error al obtener los vehículos')
  }
})

// Obtener opciones
router.get('/opciones', async (req, res) => {
  try {
    const consultas = await Promise.all([
      db.query('SELECT marca_id AS id, nombre, descripcion AS des FROM marca ORDER BY nombre'),
      db.query('SELECT tipo_id AS id, nombre FROM tipo_vehiculo ORDER BY nombre'),
      db.query('SELECT color_id AS id, nombre FROM color ORDER BY nombre'),
      db.query('SELECT motorizacion_id AS id, nombre FROM motorizacion ORDER BY nombre'),
      db.query('SELECT transmision_id AS id, nombre FROM transmision ORDER BY nombre'),
      db.query('SELECT traccion_id AS id, nombre FROM traccion ORDER BY nombre'),
      db.query('SELECT estado_id AS id, nombre FROM estado ORDER BY nombre')
    ])

    const [marcas, tipos, colores, motorizaciones, transmisiones, tracciones, estados] =
      consultas.map(consulta => consulta[0])

    res.json({ marcas, tipos, colores, motorizaciones, transmisiones, tracciones, estados })
  } catch (error) {
    console.error('Error al consultar opciones:', error)
    res.status(500).send('Error al consultar opciones')
  }
})

// Obtener un vehículo por ID
router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).send('ID de vehículo inválido')
    }

    const [vehiculos] = await db.query(
      SQL_VEHICULO + ' WHERE v.vehiculo_id = ?',
      [id]
    )

    if (!vehiculos.length) {
      return res.status(404).send('Vehículo no encontrado')
    }

    const [textos] = await db.query(
      'SELECT tipo, titulo, descripcion, url_imagen, orden FROM textos WHERE vehiculo_id = ? ORDER BY orden',
      [id]
    )

    const [imagenes] = await db.query(
      'SELECT url_imagen, tipo_vista, orden FROM imagenes_vehiculos WHERE vehiculo_id = ? ORDER BY orden',
      [id]
    )

    vehiculos[0].textos = textos
    vehiculos[0].imagenes = imagenes

    res.json(vehiculos[0])
  } catch (error) {
    console.error('Error al consultar el vehículo:', error)
    res.status(500).send('Error al consultar el vehículo')
  }
})

// Crear vehículo
router.post('/', middlewareSeg({ rol: 'admin' }), validarArchivos, async (req, res) => {
  try {
    const ids = await buscarIds(req.body)

    const [resultado] = await db.query(
      'INSERT INTO vehiculos SET ?',
      { ...ids, ...datosDelAuto(req.body) }
    )

    const id = resultado.insertId

    await guardarTextos(req, id)
    await guardarGaleria(req, id)

    res.status(201).json({ vehiculo_id: id })
  } catch (error) {
    console.error('Error al crear el vehículo:', error)
    res.status(500).send('Error al crear el vehículo')
  }
})

// Editar vehículo
router.put('/:id', middlewareSeg({ rol: 'admin' }), validarArchivos, async (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).send('ID de vehículo inválido')
    }

    const ids = await buscarIds(req.body)

    await db.query(
      'UPDATE vehiculos SET ? WHERE vehiculo_id = ?',
      [{ ...ids, ...datosDelAuto(req.body) }, id]
    )

    await db.query('DELETE FROM textos WHERE vehiculo_id = ?', [id])

    await guardarTextos(req, id)
    await guardarGaleria(req, id)

    res.json({ vehiculo_id: id })
  } catch (error) {
    console.error('Error al actualizar el vehículo:', error)
    res.status(500).send('Error al actualizar el vehículo')
  }
})

// Eliminar vehículo
router.delete('/:id', middlewareSeg({ rol: 'admin' }), async (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).send('ID de vehículo inválido')
    }

    await db.query('DELETE FROM textos WHERE vehiculo_id = ?', [id])
    await db.query('DELETE FROM imagenes_vehiculos WHERE vehiculo_id = ?', [id])
    await db.query('DELETE FROM vehiculos WHERE vehiculo_id = ?', [id])

    await fs.promises.rm(
      path.join(CARPETA_IMAGENES, `vehiculo_${id}`),
      { recursive: true, force: true }
    )

    res.json({ mensaje: 'Vehículo eliminado correctamente' })
  } catch (error) {
    console.error('Error al eliminar el vehículo:', error)
    res.status(500).send('Error al eliminar el vehículo')
  }
})

module.exports = router
