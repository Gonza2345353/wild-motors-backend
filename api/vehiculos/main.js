const router = require('express').Router()
const fileupload = require('express-fileupload')
const path = require('path')
const fs = require('fs')
const db = require('../../db/index.js')
const middlewareSeg = require('../middlewareSeg.js')

const CARPETA_IMAGENES = path.join(__dirname, '../../imagenes/vehiculos')

const GALERIA = [
  { campo: 'imagen_frontal_3_4', vista: 'frontal_34', orden: 1 },
  { campo: 'imagen_trasera_3_4', vista: 'trasera_34', orden: 2 },
  { campo: 'imagen_lateral', vista: 'lateral', orden: 3 },
  { campo: 'imagen_frontal', vista: 'frontal', orden: 4 },
  { campo: 'imagen_trasera', vista: 'trasera', orden: 5 },
  { campo: 'imagen_interior', vista: 'interior', orden: 6 },
]

router.use(fileupload({
  createParentPath: true,
  limits: { fileSize: 5 * 1024 * 1024 },
  abortOnLimit: true,
  responseOnLimit: 'la imagen supera los 5 MB',
}))


function buscarId(tabla, columna, nombre) {
  const sql = `SELECT ${columna} AS id FROM ${tabla} WHERE nombre = ?`

  return db.query(sql, [nombre])
    .then(([filas]) => {
      if (filas.length === 0) {
        throw new Error(`"${nombre}" no existe en la tabla ${tabla}`)
      }
      return filas[0].id
    })
}

async function buscarIds(body) {
  return {
    marca_id: await buscarId('marca', 'marca_id', body.marca),
    tipo_id: await buscarId('tipo_vehiculo', 'tipo_id', body.tipo),
    transmision_id: await buscarId('transmision', 'transmision_id', body.transmision),
    traccion_id: await buscarId('traccion', 'traccion_id', body.traccion),
    motorizacion_id: await buscarId('motorizacion', 'motorizacion_id', body.motorizacion),
    color_id: await buscarId('color', 'color_id', body.color),
    estado_id: await buscarId('estado', 'estado_id', body.estado),
  }
}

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
    velocidad_max: body.velocidad_max,
  }
}

async function guardarArchivo(archivo, vehiculo_id, campo) {
  const extension = path.extname(archivo.name).toLowerCase()
  const ruta = `vehiculo_${vehiculo_id}/${Date.now()}_${campo}${extension}`

  await archivo.mv(path.join(CARPETA_IMAGENES, ruta))

  return ruta
}

async function guardarTextos(req, vehiculo_id) {
  const sql = 'INSERT INTO textos SET ?'

  await db.query(sql, {
    vehiculo_id: vehiculo_id,
    tipo: 'principal',
    titulo: req.body.titulo_principal,
    descripcion: req.body.texto_principal,
    orden: 1,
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
      vehiculo_id: vehiculo_id,
      tipo: 'secundario',
      titulo: texto.titulo,
      descripcion: texto.texto,
      url_imagen: url_imagen,
      orden: i + 2,
    })
  }
}

async function guardarGaleria(req, vehiculo_id) {
  for (const foto of GALERIA) {
    const archivo = req.files?.[foto.campo]

    if (!archivo) continue

    const url_imagen = await guardarArchivo(archivo, vehiculo_id, foto.campo)

    await db.query(
      'DELETE FROM imagenes_vehiculos WHERE vehiculo_id = ? AND tipo_vista = ?',
      [vehiculo_id, foto.vista]
    )

    await db.query('INSERT INTO imagenes_vehiculos SET ?', {
      vehiculo_id: vehiculo_id,
      url_imagen: url_imagen,
      tipo_vista: foto.vista,
      orden: foto.orden,
    })
  }
}

router.get('/', function (req, res) {

  const { tipo_id, marcas, precioMinimo, precioMaximo, motorizacion } = req.query

  let sql = `SELECT v.vehiculo_id, v.modelo, v.anio, v.precio, v.potencia_cv, v.cilindrada,
                      v.motor, v.kilometraje, v.aceleracion, v.velocidad_max,
                      m.nombre AS marca, t.nombre AS tipo, tr.nombre AS transmision,
                      tra.nombre AS traccion, mo.nombre AS motorizacion,
                      c.nombre AS color, e.nombre AS estado
               FROM vehiculos v
               INNER JOIN marca m ON v.marca_id = m.marca_id
               INNER JOIN tipo_vehiculo t ON v.tipo_id = t.tipo_id
               INNER JOIN transmision tr ON v.transmision_id = tr.transmision_id
               INNER JOIN traccion tra ON v.traccion_id = tra.traccion_id
               INNER JOIN motorizacion mo ON v.motorizacion_id = mo.motorizacion_id
               INNER JOIN color c ON v.color_id = c.color_id
               INNER JOIN estado e ON v.estado_id = e.estado_id
               WHERE 1 = 1`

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

  Promise.all([
    db.query(sql, valores),
    db.query('SELECT vehiculo_id, tipo, titulo, descripcion, url_imagen, orden FROM textos ORDER BY orden'),
    db.query('SELECT vehiculo_id, url_imagen, tipo_vista, orden FROM imagenes_vehiculos ORDER BY orden ASC'),
  ])
    .then((resultados) => {
      const [vehiculos] = resultados[0]
      const [textos] = resultados[1]
      const [imagenes] = resultados[2]

      for (const vehiculo of vehiculos) {
        vehiculo.textos = textos.filter((t) => t.vehiculo_id === vehiculo.vehiculo_id)
        vehiculo.imagenes = imagenes.filter((i) => i.vehiculo_id === vehiculo.vehiculo_id)
      }

      res.status(200).json(vehiculos)
    })
    .catch((error) => {
      console.error('Error al obtener los vehículos:', error)
      res.status(500).send('Error al obtener los vehículos')
    })

})


router.get('/opciones', async (req, res) => {
  try {
    const consultas = await Promise.all([
      db.query('SELECT marca_id AS id, nombre FROM marca ORDER BY nombre'),
      db.query('SELECT tipo_id AS id, nombre FROM tipo_vehiculo ORDER BY nombre'),
      db.query('SELECT color_id AS id, nombre FROM color ORDER BY nombre'),
      db.query('SELECT motorizacion_id AS id, nombre FROM motorizacion ORDER BY nombre'),
      db.query('SELECT transmision_id AS id, nombre FROM transmision ORDER BY nombre'),
      db.query('SELECT traccion_id AS id, nombre FROM traccion ORDER BY nombre'),
      db.query('SELECT estado_id AS id, nombre FROM estado ORDER BY nombre')
    ])

    res.json({
      marcas: consultas[0][0],
      tipos: consultas[1][0],
      colores: consultas[2][0],
      motorizaciones: consultas[3][0],
      transmisiones: consultas[4][0],
      tracciones: consultas[5][0],
      estados: consultas[6][0]
    })

  } catch (error) {
    console.error('Error al consultar opciones:', error)
    res.status(500).send('Error al consultar opciones')
  }
})



router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id)

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).send('ID de vehículo inválido')
    }

    const consultas = await Promise.all([
      db.query(`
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
        WHERE v.vehiculo_id = ?
      `, [id]),

      db.query(
        'SELECT tipo, titulo, descripcion, url_imagen, orden FROM textos WHERE vehiculo_id = ? ORDER BY orden',
        [id]
      ),

      db.query(
        'SELECT url_imagen, tipo_vista, orden FROM imagenes_vehiculos WHERE vehiculo_id = ? ORDER BY orden',
        [id]
      )
    ])

    const [vehiculos] = consultas[0]
    const [textos] = consultas[1]
    const [imagenes] = consultas[2]

    if (vehiculos.length === 0) {
      return res.status(404).send('Vehículo no encontrado')
    }

    const vehiculo = vehiculos[0]

    vehiculo.textos = textos
    vehiculo.imagenes = imagenes

    res.status(200).json(vehiculo)

  } catch (error) {
    console.error('Error al consultar el vehículo:', error)
    res.status(500).send('Error al consultar el vehículo')
  }
})



router.post('/', middlewareSeg({ rol: 'admin' }), function (req, res) {

  let vehiculo_id

  buscarIds(req.body)
    .then((ids) => db.query('INSERT INTO vehiculos SET ?', { ...ids, ...datosDelAuto(req.body) }))
    .then(([resultado]) => {
      vehiculo_id = resultado.insertId
      return guardarTextos(req, vehiculo_id)
    })
    .then(() => guardarGaleria(req, vehiculo_id))
    .then(() => {
      res.status(201).json({ vehiculo_id })
    })
    .catch((error) => {
      console.error('Error al crear el vehículo:', error)

      if (vehiculo_id) borrarVehiculo(vehiculo_id).catch(console.error)

      res.status(500).send('Error al crear el vehículo')
    })

})

router.put('/:id', middlewareSeg({ rol: 'admin' }), function (req, res) {

  const id = Number(req.params.id)

  buscarIds(req.body)
    .then((ids) => db.query('UPDATE vehiculos SET ? WHERE vehiculo_id = ?', [
      { ...ids, ...datosDelAuto(req.body) },
      id,
    ]))
    .then(() => db.query('DELETE FROM textos WHERE vehiculo_id = ?', [id]))
    .then(() => guardarTextos(req, id))
    .then(() => guardarGaleria(req, id))
    .then(() => {
      res.status(200).json({ vehiculo_id: id })
    })
    .catch((error) => {
      console.error('Error al actualizar el vehículo:', error)
      res.status(500).send('Error al actualizar el vehículo')
    })

})

router.delete('/:id', middlewareSeg({ rol: 'admin' }), function (req, res) {

  const vehiculo_id = Number(req.params.id)

  return db.query('DELETE FROM textos WHERE vehiculo_id = ?', [vehiculo_id])
    .then(() => db.query('DELETE FROM imagenes_vehiculos WHERE vehiculo_id = ?', [vehiculo_id]))
    .then(() => db.query('DELETE FROM vehiculos WHERE vehiculo_id = ?', [vehiculo_id]))
    .then(() => {
      const carpeta = path.join(CARPETA_IMAGENES, `vehiculo_${vehiculo_id}`)
      fs.rmSync(carpeta, { recursive: true, force: true })

      res.status(200).json({ mensaje: 'Vehículo eliminado correctamente' })
    })
    .catch((error) => {
      console.error('Error al eliminar el vehículo:', error)
      res.status(500).send('Error al eliminar el vehículo')
    })

})

module.exports = router