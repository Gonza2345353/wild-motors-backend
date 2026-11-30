const router = require("express").Router();

const usuariosLoginRouter = require("./usuarios/Login.js");
const usuariosRouter = require("./usuarios/main.js");
const vehiculosRouter = require("./vehiculos/main.js");
const consultasRouter = require("./consultas/main.js");
const marcasRouter  = require("./marcas/main.js");
const adminRouter  = require("./Admin/main.js");
const tipo_vehiculo = require("./tipo-vehiculo/main.js");

router.use("/vehiculos", vehiculosRouter);
router.use("/consultas", consultasRouter);
router.use("/usuarios/login", usuariosLoginRouter);
router.use("/usuarios", usuariosRouter);
router.use("/marcas", marcasRouter);
router.use("/admin", adminRouter);
router.use("/tipo-vehiculo", tipo_vehiculo);

module.exports = router;
