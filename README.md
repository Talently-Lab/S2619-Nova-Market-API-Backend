# NovaMarket API (Backend)

API REST del e-commerce **NovaMarket** (periféricos, accesorios y gadgets tecnológicos), desarrollada por el equipo de backend del grupo S2619 de Talently Lab.

- **API en producción:** https://s2619-nova-market-api-backend.onrender.com
- **Frontend en producción:** https://novamarketa.vercel.app

## Tecnologías

- Node.js 22 y Express 5
- PostgreSQL con TypeORM
- Autenticación con JWT y contraseñas cifradas con bcryptjs
- Despliegue en Render (API y base de datos)

## Qué incluye

- **Autenticación:** registro, inicio de sesión y consulta del usuario autenticado.
- **Roles:** `Usuario` y `Admin`, con middleware de autorización por rol.
- **Productos:** catálogo público con filtros, orden y paginación; gestión completa para Admin con borrado lógico (soft delete), estado de stock (`stock_status`) y publicación.
- **Pedidos:** creación de pedidos para usuarios y gestión de estados para Admin. El total se calcula siempre en el servidor y el stock se descuenta y se repone dentro de una transacción.

El carrito de compras queda fuera del backend: se maneja en el frontend.

## Requisitos

- Node.js 22 o superior
- Una base de datos PostgreSQL

## Instalación y ejecución local

```bash
git clone https://github.com/Talently-Lab/S2619-Nova-Market-API-Backend.git
cd S2619-Nova-Market-API-Backend
git checkout QA
npm install
```

Crea un archivo `.env` en la raíz del proyecto (no se sube al repositorio) con estas variables:

| Variable | Descripción | Ejemplo |
| --- | --- | --- |
| `PORT` | Puerto del servidor (por defecto 3000) | `3000` |
| `FRONTEND_URL` | Origen permitido por CORS, sin barra final | `http://localhost:5173` |
| `DATABASE_URL` | Cadena de conexión a PostgreSQL | `postgresql://usuario:clave@host/base` |
| `JWT_SECRET` | Secreto para firmar los tokens JWT | un valor largo y aleatorio |

Aplica las migraciones y levanta el servidor:

```bash
npm run migration:run
npm run dev
```

| Script | Descripción |
| --- | --- |
| `npm run dev` | Servidor con recarga automática (nodemon) |
| `npm start` | Servidor en modo producción |
| `npm run migration:run` | Ejecuta las migraciones pendientes |
| `npm test` | Ejecuta las pruebas |

## Endpoints

Las rutas protegidas esperan el encabezado `Authorization: Bearer <token>`. El token se obtiene en el login.

### Autenticación (`/api/auth`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Público | Registra un usuario nuevo |
| POST | `/api/auth/login` | Público | Inicia sesión y devuelve el token JWT |
| GET | `/api/auth/me` | Autenticado | Devuelve los datos del usuario autenticado |

### Productos (`/api/products`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/api/products` | Público | Lista productos con filtros, orden y paginación |
| GET | `/api/products/categories` | Público | Lista las categorías disponibles |
| GET | `/api/products/:id` | Público | Detalle de un producto |
| POST | `/api/products` | Admin | Crea un producto |
| PUT | `/api/products/:id` | Admin | Actualiza un producto |
| DELETE | `/api/products/:id` | Admin | Borrado lógico de un producto |

### Pedidos (`/api/orders`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | `/api/orders` | Autenticado | Crea un pedido a partir de los ítems |
| GET | `/api/orders/my` | Autenticado | Lista los pedidos del usuario autenticado |
| GET | `/api/orders` | Admin | Lista todos los pedidos, con filtro por estado y paginación |
| PATCH | `/api/orders/:id/status` | Admin | Cambia el estado de un pedido |

Ejemplo de cuerpo para crear un pedido (el servidor calcula precios y total):

```json
{
  "items": [
    { "code": "PROD-001", "quantity": 2 },
    { "code": "PROD-002", "quantity": 1 }
  ]
}
```

Estados de un pedido y transiciones permitidas:

```
pending   -> paid | cancelled
paid      -> shipped | cancelled
shipped   -> delivered
delivered -> (final)
cancelled -> (final)
```

Al cancelar un pedido se repone el stock de sus productos y se recalcula el estado de stock.

## Respuestas y errores

Las respuestas exitosas incluyen `status_code` y `status_description`. Los errores devuelven un objeto con el campo `error` y el código HTTP que corresponda:

| Código | Significado |
| --- | --- |
| 400 | Datos de entrada inválidos |
| 401 | Falta el token o no es válido |
| 403 | El rol del usuario no tiene permiso |
| 404 | Recurso no encontrado o no disponible |
| 409 | Conflicto (por ejemplo, código de producto duplicado) |
| 422 | Regla de negocio incumplida (stock insuficiente, transición de estado inválida) |

## Estructura del proyecto

```
src/
  config/        Configuración de la base de datos (TypeORM)
  controllers/   Controladores de cada recurso
  entities/      Entidades de TypeORM
  middlewares/   Autenticación, roles y manejo de errores
  migrations/    Migraciones de la base de datos
  models/        Acceso a datos
  routes/        Definición de rutas
  scripts/       Script para ejecutar migraciones
  services/      Lógica de negocio
  utils/         Utilidades
  app.js         Configuración de Express
  server.js      Arranque del servidor
```

## Equipo de backend

- Gabi: autenticación, base de datos, módulo de productos y despliegue.
- Christian Santibáñez Martínez: roles, módulo de pedidos y pruebas.
