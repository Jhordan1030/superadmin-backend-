const { Pool } = require('pg');

// Pool dedicado a la base de datos del Sistema Natación
const natacionPool = new Pool({
  host:     process.env.NATACION_DB_HOST,
  port:     parseInt(process.env.NATACION_DB_PORT) || 6543,
  database: process.env.NATACION_DB_NAME,
  user:     process.env.NATACION_DB_USER,
  password: process.env.NATACION_DB_PASSWORD,
  ssl:      process.env.NATACION_DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 5,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 15000,
});

natacionPool.on('error', (err) => {
  console.error('[natacion-db] Error en pool:', err.message);
});

const queryNatacion = (text, params) => natacionPool.query(text, params);

module.exports = { queryNatacion };
