# Wild Motors - Backend

API de **Wild Motors**, una concesionaria de autos deportivos. Gestiona vehículos, marcas, usuarios y consultas, y guarda las fotos de cada auto.

## Tecnologías

- Node.js y Express 5
- MySQL con mysql2
- express-fileupload (subida de imágenes)
- jsonwebtoken (sesión) y bcrypt (contraseñas encriptadas)
- cors, dotenv y nodemon

## Requisitos

- Node.js 20 o superior
- MySQL funcionando, con la base de datos del proyecto creada

## Instalación

```bash
npm install
```

Creá un archivo `.env` en la carpeta del backend:

```env
PORT=3000
DB_HOST=localhost
DB_USER=tu_usuario
DB_PASS=tu_contraseña
DB_NAME=nombre_de_la_base
TOKEN_SECRET=una_clave_larga_y_secreta
SALT_ROUNDS=10
```

El frontend espera el puerto `3000`, y CORS solo permite `http://localhost:5173`.

## Ejecución

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Desarrollo: se reinicia al guardar |
| `npm start` | Ejecución normal |

## Estructura

```
index.js               Arranque, CORS e imágenes públicas
db/index.js            Conexión a MySQL
api/main.js            Une todas las rutas
api/middlewareSeg.js   Verifica token, rol y acceso
api/admin/             Resumen del panel
api/usuarios/          Registro, login y acceso
api/vehiculos/         Vehículos, opciones e imágenes
api/marcas/            Marcas
api/consultas/         Consultas
imagenes/vehiculos/    Fotos subidas (una carpeta por auto)
```

## Base de datos

| Tabla | Columnas que usa la API |
|---|---|
| `vehiculos` | `vehiculo_id`, `modelo`, `anio`, `precio`, `potencia_cv`, `cilindrada`, `motor`, `kilometraje`, `aceleracion`, `velocidad_max`, `marca_id`, `tipo_id`, `transmision_id`, `traccion_id`, `motorizacion_id`, `color_id`, `estado_id` |
| `textos` | `vehiculo_id`, `tipo` (principal o secundario), `titulo`, `descripcion`, `url_imagen`, `orden` |
| `imagenes_vehiculos` | `vehiculo_id`, `url_imagen`, `tipo_vista`, `orden` |
| `usuarios` | `usuario_id`, `nombre`, `correo`, `contrasena`, `rol` (cliente o admin), `acceso` (1 o 0) |
| `consulta` | `consulta_id`, `usuario_id`, `nombre`, `telefono`, `correo_electronico`, `asunto`, `mensaje`, `Fecha_creacion` |
| `marca` | `marca_id`, `nombre`, `descripcion` |
| `tipo_vehiculo`, `transmision`, `traccion`, `motorizacion`, `color`, `estado` | su id (`tipo_id`, `color_id`, etc.) y `nombre` |

Datos que el código da por hechos:

- `estado`: el id 1 es Disponible y el 2 Reservado.
- `motorizacion`: `Nafta`, `Híbrido`, `Eléctrico`.
- `tipo_vehiculo`: `SUV Deportivo`, `Sedán`, `Coupé`, `Descapotable`, `SuperDeportivo`.
- `usuarios`: `rol` debe valer `cliente` y `acceso` 1 por defecto.

Para crear un administrador, registrate desde la web y después ejecutá:

```sql
UPDATE usuarios SET rol = 'admin' WHERE correo = 'tu_correo';
```

## Rutas

Base: `http://localhost:3000/api`. Las rutas protegidas necesitan el token en el encabezado `Authorization` (sin `Bearer`). El token dura 2 horas.

| Método | Ruta | Acceso | Qué hace |
|---|---|---|---|
| POST | `/usuarios` | Público | Registra un usuario (`nombre`, `correo`, `contrasena`) |
| POST | `/usuarios/login` | Público | Inicia sesión y devuelve el token |
| GET | `/usuarios` | Admin | Lista los usuarios que no son admin |
| PUT | `/usuarios/acceso/:usuario_id` | Admin | Cambia el acceso (`acceso`: 0 o 1) |
| GET | `/vehiculos` | Público | Lista autos. Filtros: `tipo_id`, `marcas` (ids separados por coma), `precioMinimo`, `precioMaximo`, `motorizacion` |
| GET | `/vehiculos/opciones` | Público | Opciones para formularios y filtros |
| GET | `/vehiculos/:id` | Público | Un auto con textos e imágenes |
| POST | `/vehiculos` | Admin | Crea un auto (`multipart/form-data`) |
| PUT | `/vehiculos/:id` | Admin | Edita un auto |
| DELETE | `/vehiculos/:id` | Admin | Borra el auto y su carpeta de fotos |
| GET | `/marcas` | Público | Lista las marcas y cuántos autos tiene cada una |
| POST | `/marcas` | Admin | Crea una marca |
| PUT / DELETE | `/marcas/:id` | Admin | Edita o borra una marca |
| GET | `/consultas` | Logueado | El cliente ve las suyas; el admin, todas |
| POST | `/consultas` | Cliente | Envía una consulta |
| PUT / DELETE | `/consultas/:consulta_id` | Cliente | Edita (asunto y mensaje) o borra una propia |
| GET | `/admin` | Admin | Cantidades para el panel |

## Imágenes

- Formatos `png`, `jpg`, `jpeg` y `webp`, hasta 5 MB cada una.
- Se guardan en `imagenes/vehiculos/vehiculo_<id>/`. La base solo guarda la ruta, por ejemplo `vehiculo_19/foto.jpg`.
- Se ven en `http://localhost:3000/imagenes/vehiculos/<ruta>`.

## Autor

Gonzalo German Oliva - Programación 7°1