const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

// Registro del MegaAdmin (Solo debe usarse una vez vía Postman o si está vacía)
const setupFirstAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const checkAdmin = await pool.query('SELECT * FROM super_admins LIMIT 1');
    if (checkAdmin.rows.length > 0) {
      return res.status(403).json({ message: 'El super admin ya existe. Inicia sesión.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newAdmin = await pool.query(
      'INSERT INTO super_admins (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email',
      [name, email, hashedPassword]
    );

    res.status(201).json({ message: 'Super Admin creado con éxito', admin: newAdmin.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error en el servidor al configurar el admin' });
  }
};

// Login del MegaAdmin
const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const adminQuery = await pool.query('SELECT * FROM super_admins WHERE email = $1', [email]);
    if (adminQuery.rows.length === 0) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    const admin = adminQuery.rows[0];

    const validPassword = await bcrypt.compare(password, admin.password);
    if (!validPassword) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    const token = jwt.sign(
      { id: admin.id, superAdmin: true },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.json({
      message: 'Inicio de sesión exitoso',
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email
      }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error en el servidor al iniciar sesión' });
  }
};

// Verificación del Token para el dashboard
const verifySession = async (req, res) => {
  res.json({ message: 'Sesión válida', admin: req.admin });
};

module.exports = {
  setupFirstAdmin,
  loginAdmin,
  verifySession
};
