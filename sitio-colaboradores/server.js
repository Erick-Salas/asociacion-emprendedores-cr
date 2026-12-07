require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = 3001;
const BASE_URL = process.env.BASE_URL;

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 5
});

// Hash de relleno: se compara aunque el correo no exista, para que
// la respuesta tarde lo mismo y no revele qué correos están registrados
const HASH_FALSO = bcrypt.hashSync('relleno-no-valido', 10);

const LARGO_MIN_CLAVE = 8;
const LARGO_MAX_CLAVE = 72; // bcrypt ignora lo que pase de 72 bytes

// Una página distinta por cada rol
const PAGINAS_ROL = {
  empleado: {
    ruta: '/empleado',
    titulo: 'Portal del empleado',
    descripcion: 'Aquí encontrarás las herramientas de trabajo diario del colaborador.'
  },
  administrador: {
    ruta: '/administrador',
    titulo: 'Panel de administración',
    descripcion: 'Desde este panel se gestionan los usuarios y la configuración de la asociación.'
  },
  emprendedor: {
    ruta: '/emprendedor',
    titulo: 'Portal del emprendedor',
    descripcion: 'Aquí los emprendedores consultan los servicios y recursos de la asociación.'
  }
};

// Necesario porque Caddy va delante y termina el HTTPS
app.set('trust proxy', 1);

app.use(express.urlencoded({ extended: false }));
app.use(express.static('public'));

app.use(session({
  name: 'empleados.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: BASE_URL.startsWith('https')
  }
}));

// ---------- Utilidades ----------

// Evita inyectar HTML con datos del usuario
function escapar(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pagina(titulo, contenido, claseExtra = '') {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapar(titulo)}</title>
  <link rel="stylesheet" href="/estilos.css">
</head>
<body>
  <main class="tarjeta ${claseExtra}">${contenido}</main>
</body>
</html>`;
}

// A dónde debe ir un usuario autenticado según su estado y su rol
function destinoDe(usuario) {
  if (usuario.debeCambiarClave) return '/cambiar-clave';
  const info = PAGINAS_ROL[usuario.rol];
  return info ? info.ruta : '/logout'; // rol desconocido: se cierra la sesión
}

function paginaLogin(error, email) {
  const bloqueError = error
    ? `<div class="error" role="alert">${escapar(error)}</div>`
    : '';
  return pagina('Portal de colaboradores', `
    <h1>Portal de colaboradores</h1>
    <p>Asociación de Emprendedores CR</p>
    ${bloqueError}
    <form method="POST" action="/login">
      <label for="email">Correo electrónico</label>
      <input type="email" id="email" name="email" value="${escapar(email || '')}" required autofocus>

      <label for="password">Contraseña</label>
      <input type="password" id="password" name="password" required>

      <button type="submit">Iniciar sesión</button>
    </form>
  `);
}

function paginaCambioClave(usuario, error) {
  const aviso = usuario.debeCambiarClave
    ? '<p class="aviso">Es tu primer inicio de sesión. Por seguridad, debes cambiar la contraseña provisional antes de continuar.</p>'
    : '';
  const bloqueError = error
    ? `<div class="error" role="alert">${escapar(error)}</div>`
    : '';
  const volver = usuario.debeCambiarClave
    ? ''
    : `<a class="boton-salir" href="${destinoDe(usuario)}">Volver</a>`;

  return pagina('Cambiar contraseña', `
    <h1>Cambiar contraseña</h1>
    <p>${escapar(usuario.email)}</p>
    ${aviso}
    ${bloqueError}
    <form method="POST" action="/cambiar-clave">
      <label for="actual">Contraseña actual</label>
      <input type="password" id="actual" name="actual" required autofocus autocomplete="current-password">

      <label for="nueva">Nueva contraseña</label>
      <input type="password" id="nueva" name="nueva" required autocomplete="new-password">

      <label for="confirmar">Confirmar nueva contraseña</label>
      <input type="password" id="confirmar" name="confirmar" required autocomplete="new-password">

      <p class="requisitos">Mínimo ${LARGO_MIN_CLAVE} caracteres, con al menos una letra y un número.</p>
      <button type="submit">Guardar contraseña</button>
    </form>
    ${volver}
    <a class="boton-salir" href="/logout">Cerrar sesión</a>
  `);
}

function paginaAccesoDenegado(usuario) {
  return pagina('Acceso denegado', `
    <h1>Acceso denegado</h1>
    <p>No tienes permiso para ver esta página con tu rol actual.</p>
    <a class="boton-salir" href="${destinoDe(usuario)}">Ir a mi página</a>
  `);
}

function validarNuevaClave(actual, nueva, confirmar) {
  if (!actual || !nueva || !confirmar) return 'Completa todos los campos.';
  if (nueva !== confirmar) return 'La nueva contraseña y su confirmación no coinciden.';
  if (nueva.length < LARGO_MIN_CLAVE) return `La nueva contraseña debe tener al menos ${LARGO_MIN_CLAVE} caracteres.`;
  if (nueva.length > LARGO_MAX_CLAVE) return `La nueva contraseña no puede superar los ${LARGO_MAX_CLAVE} caracteres.`;
  if (!/\p{L}/u.test(nueva) || !/\d/.test(nueva)) return 'La nueva contraseña debe incluir al menos una letra y un número.';
  if (nueva === actual) return 'La nueva contraseña debe ser distinta de la provisional.';
  return null;
}

// ---------- Middlewares de acceso ----------

// 1) Debe haber sesión
function requiereSesion(req, res, next) {
  if (!req.session.usuario) return res.redirect('/');
  // Evita que el botón "atrás" muestre páginas protegidas después de cerrar sesión
  res.set('Cache-Control', 'no-store');
  next();
}

// 2) Debe haber cambiado la contraseña provisional
function requiereClaveActualizada(req, res, next) {
  if (req.session.usuario.debeCambiarClave) return res.redirect('/cambiar-clave');
  next();
}

// 3) Debe tener el rol de la página
function requiereRol(rol) {
  return (req, res, next) => {
    if (req.session.usuario.rol === rol) return next();
    res.status(403).send(paginaAccesoDenegado(req.session.usuario));
  };
}

// ---------- Rutas ----------

// Pantalla de inicio de sesión
app.get('/', (req, res) => {
  if (req.session.usuario) return res.redirect(destinoDe(req.session.usuario));
  res.send(paginaLogin());
});

// Validación de credenciales
app.post('/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return res.status(400).send(paginaLogin('Debes ingresar correo y contraseña.', email));
  }

  try {
    const [filas] = await pool.execute(
      'SELECT id, email, password_hash, rol, debe_cambiar_clave FROM usuarios WHERE email = ?',
      [email]
    );
    const usuario = filas[0];

    const coincide = await bcrypt.compare(
      password,
      usuario ? usuario.password_hash : HASH_FALSO
    );

    if (!usuario || !coincide) {
      return res.status(401).send(paginaLogin('Correo o contraseña incorrectos.', email));
    }

    // Sesión nueva al iniciar sesión (previene fijación de sesión)
    req.session.regenerate((err) => {
      if (err) {
        console.error(err);
        return res.status(500).send(paginaLogin('Error del servidor. Intenta de nuevo.', email));
      }
      req.session.usuario = {
        id: usuario.id,
        email: usuario.email,
        rol: usuario.rol,
        debeCambiarClave: Boolean(usuario.debe_cambiar_clave)
      };
      // Primer inicio de sesión -> cambio de contraseña; si no, la página de su rol
      res.redirect(destinoDe(req.session.usuario));
    });
  } catch (error) {
    console.error(error);
    res.status(500).send(paginaLogin('Error del servidor. Intenta de nuevo.', email));
  }
});

// Página de cambio de contraseña
app.get('/cambiar-clave', requiereSesion, (req, res) => {
  res.send(paginaCambioClave(req.session.usuario));
});

app.post('/cambiar-clave', requiereSesion, async (req, res) => {
  const usuarioSesion = req.session.usuario;
  const actual = String(req.body.actual || '');
  const nueva = String(req.body.nueva || '');
  const confirmar = String(req.body.confirmar || '');

  const errorValidacion = validarNuevaClave(actual, nueva, confirmar);
  if (errorValidacion) {
    return res.status(400).send(paginaCambioClave(usuarioSesion, errorValidacion));
  }

  try {
    const [filas] = await pool.execute(
      'SELECT password_hash FROM usuarios WHERE id = ?',
      [usuarioSesion.id]
    );

    // Se vuelve a verificar la contraseña actual (la provisional)
    if (!filas[0] || !(await bcrypt.compare(actual, filas[0].password_hash))) {
      return res.status(401).send(paginaCambioClave(usuarioSesion, 'La contraseña actual es incorrecta.'));
    }

    const nuevoHash = await bcrypt.hash(nueva, 10);
    await pool.execute(
      'UPDATE usuarios SET password_hash = ?, debe_cambiar_clave = 0 WHERE id = ?',
      [nuevoHash, usuarioSesion.id]
    );

    req.session.usuario.debeCambiarClave = false;
    res.redirect(destinoDe(req.session.usuario));
  } catch (error) {
    console.error(error);
    res.status(500).send(paginaCambioClave(usuarioSesion, 'Error del servidor. Intenta de nuevo.'));
  }
});

// /panel se conserva como atajo hacia la página del rol
app.get('/panel', requiereSesion, (req, res) => {
  res.redirect(destinoDe(req.session.usuario));
});

// Una ruta protegida por cada rol: /empleado, /administrador y /emprendedor
Object.entries(PAGINAS_ROL).forEach(([rol, info]) => {
  app.get(
    info.ruta,
    requiereSesion,
    requiereClaveActualizada,
    requiereRol(rol),
    (req, res) => {
      res.send(pagina(info.titulo, `
        <h1 id="etiqueta-bienvenida">${escapar(info.titulo)}</h1>
        <p>${escapar(req.session.usuario.email)}</p>
        <p class="rol">Rol: ${escapar(rol)}</p>
        <p>${escapar(info.descripcion)}</p>
        <a class="boton-salir" href="/cambiar-clave">Cambiar contraseña</a>
        <a class="boton-salir" href="/logout">Cerrar sesión</a>
      `, `rol-${rol}`));
    }
  );
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('empleados.sid');
    res.redirect('/');
  });
});

app.listen(PORT, () => {
  console.log(`Sitio de empleados en el puerto ${PORT} (${BASE_URL})`);
});