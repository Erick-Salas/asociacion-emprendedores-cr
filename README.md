# Asociación de Emprendedores CR

Proyecto universitario que simula la plataforma de una asociación de emprendedores. Todo corre **localmente** en una sola computadora, con dominios ficticios que no existen en internet.

**Versión:** 1.1.0

---

## Contenido

1. [Descripción general](#descripción-general)
2. [Novedades de la versión 1.1.0](#novedades-de-la-versión-110)
3. [Arquitectura](#arquitectura)
4. [Tecnologías](#tecnologías)
5. [Estructura del repositorio](#estructura-del-repositorio)
6. [Requisitos previos](#requisitos-previos)
7. [Instalación y configuración (una sola vez)](#instalación-y-configuración-una-sola-vez)
8. [Cómo ejecutar el proyecto localmente](#cómo-ejecutar-el-proyecto-localmente)
9. [Guía de uso](#guía-de-uso)
10. [Pruebas realizadas](#pruebas-realizadas)
11. [Seguridad](#seguridad)
12. [Solución de problemas](#solución-de-problemas)
13. [Limitaciones conocidas](#limitaciones-conocidas)
14. [Historial de versiones](#historial-de-versiones)

---

## Descripción general

El sistema tiene tres componentes:

| Componente | Descripción | Dirección |
|---|---|---|
| **Sitio de clientes** | Los clientes inician sesión únicamente con su cuenta de Google y ven una etiqueta de bienvenida. | `https://www.asociaciondeemprendedorescr.com` |
| **Sitio de empleados** | Los colaboradores inician sesión con correo y contraseña. En su primer ingreso deben cambiar la contraseña provisional, y cada rol accede solo a su propia página. | `https://www.empleados.asociaciondeemprendedorescr.com` |
| **App de escritorio (Java)** | Permite registrar usuarios en la base de datos del sitio de empleados: correo de empresa (`@asociaciondeemprendedorescr.com`), contraseña provisional y rol (empleado, administrador o emprendedor). | Aplicación Swing |

Los dominios son ficticios. Se resuelven en la propia computadora mediante el archivo `hosts` de Windows, y se sirven con HTTPS local gracias a Caddy.

## Novedades de la versión 1.1.0

| Cambio | Requerimiento | Descripción |
|---|---|---|
| **C-01** | 7.5 | **Cambio de contraseña en el primer ingreso.** Todo usuario registrado desde la app de escritorio queda con la contraseña provisional marcada como pendiente de cambio (columna `debe_cambiar_clave`). Al iniciar sesión por primera vez es dirigido a `/cambiar-clave` y no puede acceder a ninguna otra página hasta definir una contraseña nueva. |
| **C-02** | 7.6 | **Control de acceso por rol.** Cada rol tiene su propia página (`/empleado`, `/administrador`, `/emprendedor`). Tras iniciar sesión, el usuario es dirigido a la que le corresponde. Si intenta abrir la de otro rol, el servidor responde con un mensaje de **acceso denegado (HTTP 403)**. |

**Reglas de la nueva contraseña:** entre 8 y 72 caracteres, con al menos una letra y un número, y distinta de la contraseña provisional.

## Arquitectura

```
Navegador
   │  https://www.asociaciondeemprendedorescr.com
   │  https://www.empleados.asociaciondeemprendedorescr.com
   ▼
archivo hosts  ──►  127.0.0.1
   ▼
Caddy (proxy inverso, HTTPS local)
   ├──►  sitio-clientes   (Node.js, puerto 3000) ──► Google OAuth 2.0
   └──►  sitio-empleados  (Node.js, puerto 3001) ──┐
                                                   ▼
                                          MySQL: asociacion_db
                                                   ▲
                                                   │
                         App de escritorio Java ───┘
```

**Flujo del sitio de empleados:**

```
Inicio de sesión ──► ¿primer ingreso? ──sí──► /cambiar-clave ──► página del rol
                          │ no
                          ▼
                    página del rol:  /empleado  |  /administrador  |  /emprendedor
                    (otro rol  ──►  403, acceso denegado)
```

## Tecnologías

- **Node.js** con **Express** (sitios web)
- **Passport** (`passport-google-oauth20`) para el inicio de sesión con Google
- **express-session** para las sesiones
- **MySQL 8** como base de datos
- **bcrypt** (`bcryptjs` en Node y `jBCrypt` en Java) para guardar las contraseñas
- **Java** con **Swing** y **Maven** (app de escritorio)
- **Caddy** como proxy inverso con certificados locales
- **Git** y **GitHub Desktop** para el control de versiones

## Estructura del repositorio

```
asociacion-emprendedores-cr/
├── sitio-clientes/                 # Sitio 1: login con Google (puerto 3000)
├── sitio-empleados/                # Sitio 2: login con correo y contraseña (puerto 3001)
├── app-escritorio/                 # App Java para registrar usuarios
├── base-de-datos/
│   ├── schema.sql                  # Instalación nueva: crea la base completa
│   └── migracion-001-cambio-clave.sql   # Base existente de la v1.0.0: agrega debe_cambiar_clave
├── Caddyfile                       # Configuración de dominios locales
└── README.md
```

## Requisitos previos

| Programa | Versión recomendada |
|---|---|
| Node.js | LTS |
| JDK | 17 o superior |
| IntelliJ IDEA (o IDE con soporte Maven) | Reciente |
| MySQL Community Server y Workbench | 8.x |
| Caddy | 2.x |
| Git / GitHub Desktop | Reciente |
| Navegador | Chrome o Edge |

Verificación en PowerShell:

```powershell
node -v
npm -v
java -version
mysql --version
caddy version
```

Además se necesita una **cuenta de Google** para configurar las credenciales OAuth.

## Instalación y configuración (una sola vez)

### 1. Clonar el repositorio

Desde GitHub Desktop (**File → Clone repository**) o con Git:

```powershell
git clone https://github.com/_[usuario]_/asociacion-emprendedores-cr.git
cd asociacion-emprendedores-cr
```

Para usar la versión 1.1.0 (la actual), basta con quedarse en la rama `main`.

### 2. Base de datos

Abre MySQL Workbench, conéctate a **Local instance MySQL80** con el usuario `root` y elige **una** de estas dos opciones:

**Opción A: instalación nueva (no existe la base `asociacion_db`)**

1. Abre `base-de-datos/schema.sql` con **File → Open SQL Script…**
2. Cambia la contraseña de ejemplo (`cambia_esta_clave`) del usuario `app_user` por una propia.
3. Ejecútalo completo con el rayo amarillo. Crea la base `asociacion_db`, la tabla `usuarios` y el usuario `app_user` con permisos limitados (`SELECT`, `INSERT`, `UPDATE`).

**Opción B: ya tienes la base de la versión 1.0.0**

1. Abre una pestaña de consulta y ejecuta `base-de-datos/migracion-001-cambio-clave.sql`. Agrega la columna `debe_cambiar_clave`.
2. **No** ejecutes `schema.sql` otra vez: fallaría porque la base ya existe.
3. Los usuarios que ya existían quedarán con el cambio de contraseña pendiente, así que la próxima vez que entren se les pedirá definir una nueva.

Estructura de la tabla `usuarios`:

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | INT | Llave primaria, autoincremental |
| `email` | VARCHAR(150) | Único |
| `password_hash` | VARCHAR(100) | Hash bcrypt |
| `rol` | ENUM | `empleado`, `administrador`, `emprendedor` |
| `debe_cambiar_clave` | BOOLEAN | Verdadero mientras el usuario no cambie su contraseña provisional |
| `fecha_creacion` | TIMESTAMP | Fecha de registro |

### 3. Dominios ficticios (archivo hosts)

Abre el Bloc de notas **como administrador** y edita `C:\Windows\System32\drivers\etc\hosts`. Agrega:

```
127.0.0.1 www.asociaciondeemprendedorescr.com
127.0.0.1 www.empleados.asociaciondeemprendedorescr.com
```

Luego limpia la caché DNS:

```powershell
ipconfig /flushdns
```

### 4. Certificado local de Caddy

Desde PowerShell **como administrador**, en la raíz del repositorio:

```powershell
caddy start
caddy trust
```

> Caddy debe estar corriendo **antes** de ejecutar `caddy trust`. Este comando instala el certificado local una sola vez. Se recomienda Chrome o Edge para probar.

### 5. Credenciales de Google (sitio de clientes)

1. Entra a [console.cloud.google.com](https://console.cloud.google.com) y crea un proyecto.
2. Configura la **pantalla de consentimiento de OAuth** como **Externo**, en modo **Testing**, y agrega como usuarios de prueba las cuentas de Google que vayan a iniciar sesión.
3. Crea un **ID de cliente de OAuth** de tipo *Aplicación web* con este URI de redireccionamiento autorizado:

```
https://www.asociaciondeemprendedorescr.com/auth/google/callback
```

4. Copia el ID y el secreto del cliente para el siguiente paso.

> Google puede rechazar dominios ficticios. Si ocurre, registra también `http://localhost:3000/auth/google/callback` como URI autorizado, usa `BASE_URL=http://localhost:3000` en el `.env` y entra al sitio por `http://localhost:3000`.

### 6. Variables de entorno

Cada sitio tiene un archivo `.env.example`. Cópialo como `.env` y completa los valores. **Los archivos `.env` no se suben a GitHub.**

**`sitio-clientes/.env`**

```
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
SESSION_SECRET=
BASE_URL=https://www.asociaciondeemprendedorescr.com
```

**`sitio-empleados/.env`**

```
DB_HOST=localhost
DB_USER=app_user
DB_PASSWORD=
DB_NAME=asociacion_db
SESSION_SECRET=
BASE_URL=https://www.empleados.asociaciondeemprendedorescr.com
```

`DB_PASSWORD` es la contraseña que definiste para `app_user`. `SESSION_SECRET` debe ser una cadena larga y aleatoria, distinta en cada sitio.

### 7. Instalar dependencias de los sitios

```powershell
cd sitio-clientes
npm install
cd ..\sitio-empleados
npm install
cd ..
```

### 8. Configurar la app de escritorio

1. Dentro de `app-escritorio`, copia `config.properties.example` como `config.properties` y completa los datos:

```
db.host=localhost
db.port=3306
db.name=asociacion_db
db.user=app_user
db.password=
```

2. Abre la carpeta `app-escritorio` en IntelliJ IDEA y carga el proyecto Maven (**Reload All Maven Projects**). El archivo `config.properties` tampoco se sube a GitHub.

## Cómo ejecutar el proyecto localmente

Con la instalación ya hecha, estos son los pasos cada vez que quieras usar el sistema. Se necesitan **cuatro cosas en marcha**.

### Inicio rápido

| Paso | Qué | Comando o acción | Terminal |
|---|---|---|---|
| 1 | MySQL | Debe estar activo el servicio `MySQL80`. Verifica con `Get-Service MySQL80`; si está detenido, `Start-Service MySQL80` (como administrador) | PowerShell |
| 2 | Caddy | En la raíz del repositorio: `caddy start` | PowerShell como administrador |
| 3 | Sitio de clientes | `cd sitio-clientes` y luego `node server.js` | Terminal propia (déjala abierta) |
| 4 | Sitio de empleados | `cd sitio-empleados` y luego `node server.js` | Otra terminal propia (déjala abierta) |
| 5 | App de escritorio | Ejecutar `Main.java` desde IntelliJ, o el `.jar` (ver abajo) | IntelliJ o PowerShell |

Los mensajes esperados al iniciar cada sitio son:

```
Sitio de clientes en el puerto 3000 (https://www.asociaciondeemprendedorescr.com)
Sitio de empleados en el puerto 3001 (https://www.empleados.asociaciondeemprendedorescr.com)
```

### Ejecutar la app de escritorio

**Desde IntelliJ:** abre `Main.java` y presiona el triángulo verde junto a `main`. Si no encuentra `config.properties`, en **Run → Edit Configurations** pon el **Working directory** en la carpeta `app-escritorio`.

**Con el `.jar`:** se genera en IntelliJ con **Maven → registro-usuarios → Lifecycle → package**. Luego, desde la carpeta `app-escritorio` (donde está `config.properties`):

```powershell
java -jar target\registro-usuarios-1.0.jar
```

### Abrir los sitios

Con todo en marcha, abre en Chrome o Edge:

- Clientes: `https://www.asociaciondeemprendedorescr.com`
- Colaboradores: `https://www.empleados.asociaciondeemprendedorescr.com`

### Detener el sistema

1. En cada terminal de Node, presiona `Ctrl + C`.
2. Detén Caddy con `caddy stop`.
3. Cierra la app de escritorio.

### Después de cambiar el código

Node no recarga solo: detén el sitio con `Ctrl + C` y vuelve a ejecutar `node server.js`.

### Primera prueba completa (recomendada)

1. En la app de escritorio, registra un usuario por rol, por ejemplo `empleado1@`, `admin1@` y `emprendedor1@` (todos con el dominio `asociaciondeemprendedorescr.com`).
2. Entra al sitio de empleados con `empleado1@` y su contraseña provisional. Debe pedirte cambiarla.
3. Define la contraseña nueva y comprueba que llegas a la página `/empleado`.
4. Escribe `/administrador` en la barra de direcciones. Debe aparecer el acceso denegado.
5. Entra al sitio de clientes e inicia sesión con una cuenta de Google autorizada.

## Guía de uso

### Sitio de clientes

1. Entra a `https://www.asociaciondeemprendedorescr.com`.
2. Presiona **Iniciar sesión con Google** y elige una cuenta autorizada.
3. Se muestra la etiqueta **"Bienvenido, _[nombre]_"**.
4. **Cerrar sesión** regresa a la pantalla de inicio.

### Registrar un usuario (app de escritorio)

1. Abre la aplicación.
2. Escribe el correo de empresa (debe terminar en `@asociaciondeemprendedorescr.com`).
3. Escribe la contraseña provisional (mínimo 8 caracteres).
4. Elige el rol: empleado, administrador o emprendedor.
5. Presiona **Registrar usuario**.
6. Comunica la contraseña provisional al colaborador por un canal distinto al correo de su cuenta. El usuario queda obligado a cambiarla en su primer ingreso.

### Sitio de empleados

1. Entra a `https://www.empleados.asociaciondeemprendedorescr.com`.
2. Escribe el correo y la contraseña de un usuario registrado desde la app de escritorio.
3. Si los datos son incorrectos, se muestra **"Correo o contraseña incorrectos."**
4. **Primer ingreso:** se muestra la pantalla **Cambiar contraseña**. Escribe la contraseña actual (la provisional), la nueva y su confirmación. Hasta completar este paso no se puede entrar a ninguna otra página.
5. **Ingresos siguientes:** se llega directamente a la página del rol:

| Rol | Página | Contenido |
|---|---|---|
| empleado | `/empleado` | Portal del empleado |
| administrador | `/administrador` | Panel de administración |
| emprendedor | `/emprendedor` | Portal del emprendedor |

6. Si un usuario intenta abrir la página de otro rol, ve el mensaje **"Acceso denegado"** (HTTP 403) y un botón **Ir a mi página**.
7. Desde su página, el usuario puede volver a **Cambiar contraseña** o **Cerrar sesión**.

## Pruebas realizadas

| Prueba | Resultado |
|---|---|
| Login con Google con cuenta autorizada | Muestra la bienvenida |
| Acceso directo a `/bienvenida` sin sesión | Redirige al inicio |
| Registro de usuario válido en la app Java | Se guarda con hash bcrypt y cambio de contraseña pendiente |
| Registro con correo fuera del dominio de la asociación | Rechazado por la app |
| Registro con correo duplicado | Mensaje de usuario ya existente |
| Contraseña provisional menor a 8 caracteres | Rechazada por la app |
| Login de empleados con credenciales correctas (primer ingreso) | Redirige a `/cambiar-clave` |
| Acceso a otra página con el cambio pendiente | Redirige a `/cambiar-clave` |
| Cambio con contraseña actual incorrecta, confirmación distinta, largo inválido, sin letra o número, o igual a la provisional | Muestra el error correspondiente |
| Cambio de contraseña válido | Redirige a la página del rol; `debe_cambiar_clave` queda en 0 |
| Segundo ingreso con la contraseña nueva | Entra directo a la página del rol |
| Ingreso con la contraseña provisional anterior | "Correo o contraseña incorrectos." |
| Login de empleados con contraseña incorrecta o correo inexistente | Muestra el mismo error |
| Cada rol inicia sesión | Llega a su propia página |
| Cada rol abre las páginas de los otros dos roles (6 combinaciones) | 403, acceso denegado |
| Acceso a las páginas por rol sin sesión | Redirige al inicio |
| Cerrar sesión y presionar "atrás" | No muestra contenido protegido |

## Seguridad

- Las contraseñas se almacenan con **hash bcrypt**, nunca en texto plano.
- La contraseña provisional **debe cambiarse en el primer ingreso**; mientras tanto no se concede acceso a las páginas del sistema.
- El control de acceso por rol se valida **en el servidor** con el rol guardado en la sesión.
- Las consultas SQL usan **parámetros** (`?`) para evitar inyección SQL.
- La aplicación usa un usuario de base de datos con **permisos limitados**, no `root`.
- Los mensajes de error del login no revelan si el correo existe.
- Las sesiones usan cookies `httpOnly` y `secure`, y se regeneran al iniciar sesión.
- Las páginas protegidas no se guardan en la caché del navegador.
- El texto mostrado en las páginas se escapa para evitar inyección de HTML.
- Las credenciales (`.env`, `config.properties`) están excluidas del repositorio mediante `.gitignore`.

## Solución de problemas

| Problema | Causa probable y solución |
|---|---|
| `caddy trust` falla con "connection refused" al puerto 2019 | Caddy no está corriendo. Ejecuta primero `caddy start`. |
| Error **502 Bad Gateway** | El servidor Node del sitio correspondiente no está corriendo, o falló al iniciar. Revisa la terminal. |
| El dominio no carga | Revisa el archivo `hosts`, ejecuta `ipconfig /flushdns` y reinicia el navegador. |
| Advertencia de certificado | Repite `caddy trust` como administrador. Usa Chrome o Edge. |
| `redirect_uri_mismatch` en Google | El URI del `.env` no coincide exactamente con el de Google Cloud. |
| `access_denied` en Google | La cuenta no está en la lista de usuarios de prueba. |
| `ECONNREFUSED` o `Access denied` en MySQL | Servicio detenido o contraseña de `app_user` incorrecta en el `.env` o `config.properties`. |
| `Unknown column 'debe_cambiar_clave'` | No se ejecutó la migración en una base de la v1.0.0. Ejecuta `base-de-datos/migracion-001-cambio-clave.sql`. |
| Un usuario no puede entrar a una página y ve 403 | La página no corresponde a su rol. Revisa su rol con `SELECT email, rol FROM usuarios;`. |
| Todo redirige a `/cambiar-clave` | El usuario aún tiene el cambio pendiente: debe completar el cambio de contraseña. |
| `EADDRINUSE` | El puerto 3000 o 3001 ya está en uso por otro `node server.js`. |
| La app Java no encuentra `config.properties` | Ejecuta desde la carpeta `app-escritorio` (o ajusta el *Working directory* en IntelliJ). |
| Cambié el código y no se refleja | Detén el sitio con `Ctrl + C` y vuelve a ejecutar `node server.js`. |

## Limitaciones conocidas

- El proyecto está pensado para correr **solo en un entorno local**; no está preparado para producción.
- Los dominios son ficticios y solo funcionan en la computadora donde se configuró el archivo `hosts`.
- El sitio de clientes depende de que Google acepte la configuración OAuth con un dominio ficticio y de que el usuario esté en la lista de usuarios de prueba.
- Las páginas por rol (`/empleado`, `/administrador`, `/emprendedor`) están diferenciadas y protegidas, pero su contenido es básico: las opciones funcionales propias de cada rol quedan para próximos requerimientos.
- No existe restablecimiento de contraseña: si un colaborador la olvida, requiere intervención manual en la base de datos.
- La aplicación de escritorio solo registra usuarios; no los edita, desactiva ni elimina.
- Las sesiones se guardan en la memoria del servidor y se pierden al reiniciarlo.

## Historial de versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 1.0.0 | [fecha] | Sitio de clientes con Google, sitio de empleados con correo y contraseña, y app de escritorio para registrar usuarios |
| 1.1.0 | [fecha] | C-01: cambio obligatorio de la contraseña provisional en el primer ingreso. C-02: páginas por rol y control de acceso con respuesta 403 |