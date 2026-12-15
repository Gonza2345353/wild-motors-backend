# Wild Motors - Backend

API del sitio de **Wild Motors**, una concesionaria de autos deportivos. Se encarga de guardar y entregar los vehículos, las marcas y los usuarios, y de guardar las imágenes de cada auto.

## Tecnologías

- Node.js y Express 5
- MySQL, con la librería mysql2 (la conexión está en `db/index.js`)
- express-fileupload (subida de imágenes)
- jsonwebtoken (token de sesión) y bcrypt (contraseñas encriptadas)
- cors (permite que el frontend se conecte)
- dotenv (variables de entorno)
- nodemon (reinicia el servidor al guardar cambios)

## Requisitos

- Node.js instalado
- MySQL funcionando, con la base de datos del proyecto creada
- La carpeta del frontend (`Frontend`) al lado de esta (`Backend`): las imágenes se guardan dentro de `Frontend/src/imagenes/vehiculos`

## Instalación

```bash
npm install
```

Después creá un archivo `.env` en la raíz del backend con los datos de la base de datos (servidor, usuario, contraseña y nombre de la base) y la clave secreta del token. Los nombres de las variables son los que usa `db/index.js`.

## Ejecución

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Para programar: el servidor se reinicia solo al guardar |
| `npm start` | Para usarlo normalmente |

El servidor queda en `http://localhost:3000`.

## Base de datos

| Tabla | Para qué sirve |
|---|---|
| `vehiculos` | Datos principales de cada auto |
| `textos` | Texto principal y textos secundarios de cada auto |
| `imagenes_vehiculos` | Las 6 fotos de cada auto |
| `marca`, `tipo_vehiculo`, `transmision`, `traccion`, `motorizacion`, `color`, `estado` | Opciones que se pueden elegir al cargar un auto |
| `usuarios` | Usuarios registrados, su rol y si tienen acceso |
| `Consulta` | Consultas enviadas por los usuarios |

## Rutas

Todas empiezan con `http://localhost:3000/api`.

| Método | Ruta | Quién puede | Qué hace |
|---|---|---|---|
| GET | `/vehiculos` | Todos | Lista los autos con sus textos e imágenes. Acepta los filtros `tipo_id`, `marcas`, `precioMinimo`, `precioMaximo` y `motorizacion` |
| POST | `/vehiculos` | Admin | Crea un auto (formulario con imágenes) |
| PUT | `/vehiculos/:id` | Admin | Edita un auto |
| DELETE | `/vehiculos/:id` | Admin | Borra un auto, sus textos, sus fotos y su carpeta |
| GET | `/marcas` | Todos | Lista las marcas (`{ marcas: [...] }`) |
| POST, PUT, DELETE | `/marcas`, `/marcas/:id` | Admin | Crea, edita y borra marcas |
| GET | `/tipo-vehiculo` | Todos | Lista las categorías de vehículos |
| GET | `/usuarios` | Admin | Lista los usuarios que no son admin |
| POST | `/usuarios` | Todos | Registra un usuario |
| PUT | `/usuarios/acceso/:usuario_id` | Admin | Restringe (`0`) o devuelve (`1`) el acceso |

## Seguridad

- Las contraseñas se guardan encriptadas con bcrypt.
- Al iniciar sesión se entrega un token (jsonwebtoken), que el frontend envía en el encabezado `Authorization`.
- Las rutas de administrador usan `middlewareSeg({ rol: 'admin' })`.
- Un usuario con acceso restringido (`acceso = 0`) no debería poder entrar al sitio.

## Imágenes

- Se aceptan `png`, `jpg`, `jpeg` y `webp`, de hasta 5 MB cada una.
- Cada auto tiene su carpeta: `Frontend/src/imagenes/vehiculos/vehiculo_<id>/`.
- Un auto lleva 6 fotos (frontal 3/4, trasera 3/4, lateral, frontal, trasera e interior) y una foto por cada texto secundario.

## Cómo se guarda un auto

1. El formulario envía **nombres** (por ejemplo, "Rojo"); el backend busca su id en cada tabla de opciones.
2. Se guarda el auto, después sus textos y por último sus fotos.
3. Si algo falla al crear, se borra el auto para que no quede incompleto.
4. Los autos eléctricos no tienen cilindrada.

## Ramas

- `main`: versión estable.
- `testing`: pruebas antes de pasar los cambios a `main`.

## Autor

Gonzalo German Oliva - Programación 7°1