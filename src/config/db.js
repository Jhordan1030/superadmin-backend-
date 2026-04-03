const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

// Probar conexión e inicializar la tabla de super_admins si no existe.
const initDB = async () => {
  try {
    const res = await pool.query('SELECT NOW()');
    console.log('✅ Conectado a la base de datos (control-practicas) - Todo OK');

    // Crear la tabla exclusiva del super_admin (si no existe)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS super_admins (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('✅ Tabla super_admins lista.');
  } catch (err) {
    console.error('❌ Error conectando a la base de datos', err);
  }
};

module.exports = {
  pool,
  initDB
};
