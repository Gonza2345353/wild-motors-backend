const router = require('express').Router()
const fileupload = require('express-fileupload')
const path = require('path')
const fs = require('fs')
const db = require('../../db/index.js')
const middlewareSeg = require('../middlewareSeg.js')

const CARPETA_IMAGENES = path.join(__dirname, '../../../Frontend/src/imagenes/vehiculos')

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

// ================= FUNCIONES DE AYUDA =================

// Busca el id de un nombre. Ej: en la tabla color, "Rojo" -> 10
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

// El formulario manda nombres, pero la tabla vehiculos guarda ids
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

// Los datos que se escriben directo en la tabla vehiculos
function datosDelAuto(body) {
  return {
    modelo: body.modelo,
    anio: body.anio,
    precio: body.precio,
    potencia_cv: body.potencia_cv,
    cilindrada: body.cilindrada || null, // los eléctricos no tienen
    motor: body.motor,
    kilometraje: body.kilometraje,
    aceleracion: body.aceleracion,
    velocidad_max: body.velocidad_max,
  }
}

// Guarda el archivo en la carpeta del auto y devuelve su ruta
async function guardarArchivo(archivo, vehiculo_id, campo) {
  const extension = path.extname(archivo.name).toLowerCase()
  const ruta = `vehiculo_${vehiculo_id}/${Date.now()}_${campo}${extension}`

  await archivo.mv(path.join(CARPETA_IMAGENES, ruta))

  return ruta
}

async function guardarTextos(req, vehiculo_id) {
  const sql = 'INSERT INTO textos SET ?'

  // Texto principal
  await db.query(sql, {
    vehiculo_id: vehiculo_id,
    tipo: 'principal',
    titulo: req.body.titulo_principal,
    descripcion: req.body.texto_principal,
    orden: 1,
  })

  // Textos secundarios (llegan como texto JSON)
  const secundarios = JSON.parse(req.body.textos_secundarios || '[]')

  for (let i = 0; i < secundarios.length; i++) {
    const texto = secundarios[i]
    const campo = `imagen_texto_secundario_${i + 1}`
    const archivo = req.files?.[campo]

    let url_imagen = texto.url_imagen || null // la que ya tenía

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

    if (!archivo) continue // esta foto no se cambió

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



// ================= RUTAS =================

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

  // Cada filtro que llega agrega una condición
  const valores = []

  if (tipo_id) {
    sql += ' AND v.tipo_id = ?'
    valores.push(tipo_id)
  }

  if (marcas) {
    sql += ' AND v.marca_id IN (?)' // ? con una lista se convierte en 1, 2, 3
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

  // Se hacen las 3 consultas y se espera a que terminen todas
  Promise.all([
    db.query(sql, valores),
    db.query('SELECT vehiculo_id, tipo, titulo, descripcion, url_imagen, orden FROM textos ORDER BY orden'),
    db.query('SELECT vehiculo_id, url_imagen, tipo_vista, orden FROM imagenes_vehiculos ORDER BY orden DESC'),
  ])
    .then((resultados) => {
      const [vehiculos] = resultados[0]
      const [textos] = resultados[1]
      const [imagenes] = resultados[2]

      // A cada auto se le agregan sus textos y sus fotos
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

      // Si el auto llegó a crearse, se borra para que no quede incompleto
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