const router = require('express').Router()
const db = require('../../db/index.js')
const middlewareSeg = require('../middlewareSeg.js')

router.get('/', function (req, res) {

    const sql = `SELECT m.marca_id, m.nombre, m.descripcion, COUNT(v.vehiculo_id) AS cantidad_vehiculos
                 FROM marca m
                 LEFT JOIN vehiculos v ON v.marca_id = m.marca_id
                 GROUP BY m.marca_id, m.nombre, m.descripcion
                 ORDER BY m.nombre`

    db.query(sql)
        .then(([marcas]) => {
            res.status(200).json({ marcas: marcas })
        })
        .catch((error) => {
            console.error('Error al obtener las marcas:', error)
            res.status(500).send('Error al obtener las marcas')
        })

})

router.post('/', middlewareSeg({ rol: 'admin' }), function (req, res) {

    const { nombre, descripcion } = req.body
    const sql = 'INSERT INTO marca SET ?'

    db.query(sql, { nombre, descripcion })
        .then(([resultado]) => {
            res.status(201).json({ marca_id: resultado.insertId, nombre, descripcion })
        })
        .catch((error) => {
            console.error('Error al crear la marca:', error)
            res.status(500).send('Error al crear la marca')
        })

})

router.put('/:id', middlewareSeg({ rol: 'admin' }), function (req, res) {

    const { nombre, descripcion } = req.body
    const id = req.params.id
    const sql = 'UPDATE marca SET nombre = ?, descripcion = ? WHERE marca_id = ?'

    db.query(sql, [nombre, descripcion, id])
        .then(() => {
            res.status(200).json({ marca_id: Number(id), nombre, descripcion })
        })
        .catch((error) => {
            console.error('Error al actualizar la marca:', error)
            res.status(500).send('Error al actualizar la marca')
        })

})

router.delete('/:id', middlewareSeg({ rol: 'admin' }), function (req, res) {

    const id = req.params.id
    const sql = 'DELETE FROM marca WHERE marca_id = ?'

    db.query(sql, [id])
        .then(() => {
            res.status(200).json({ marca_id: Number(id) })
        })
        .catch((error) => {
            console.error('Error al eliminar la marca:', error)
            res.status(500).send('Error al eliminar la marca')
        })

})

module.exports = router