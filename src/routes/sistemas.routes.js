const express = require('express');
const router = express.Router();
const { verifySuperAdmin } = require('../middlewares/auth.middleware');
const { queryNatacion }    = require('../config/natacion.db');
const { pool }             = require('../config/db'); // DB de prácticas
const axios                = require('axios');

/* ══════════════════════════════════════
   SISTEMA NATACIÓN
══════════════════════════════════════ */

// GET /api/sistemas/natacion/estudiantes
router.get('/natacion/estudiantes', verifySuperAdmin, async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      queryNatacion(`
        SELECT e.*, c.nombre as club_nombre
        FROM estudiantes e
        LEFT JOIN clubes c ON e.club_id = c.id
        WHERE (e.ci::text ILIKE $1 OR c.nombre ILIKE $1 OR e.estado ILIKE $1
               OR e.nombres ILIKE $1 OR e.apellido_paterno ILIKE $1 OR e.apellido_materno ILIKE $1)
        ORDER BY e.created_at DESC
        LIMIT $2 OFFSET $3
      `, [`%${search}%`, limit, offset]),
      queryNatacion(`
        SELECT COUNT(*) FROM estudiantes e
        LEFT JOIN clubes c ON e.club_id = c.id
        WHERE (e.ci::text ILIKE $1 OR c.nombre ILIKE $1 OR e.estado ILIKE $1
               OR e.nombres ILIKE $1 OR e.apellido_paterno ILIKE $1 OR e.apellido_materno ILIKE $1)
      `, [`%${search}%`]),
    ]);

    res.json({ data: rows.rows, total: parseInt(total.rows[0].count), page: +page, limit: +limit });
  } catch (err) {
    console.error('[natacion/estudiantes]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/sistemas/natacion/clubes
router.get('/natacion/clubes', verifySuperAdmin, async (req, res) => {
  try {
    const { search = '' } = req.query;
    const result = await queryNatacion(`
      SELECT
        c.id,
        c.nombre,
        c.esta_activo,
        (SELECT COUNT(*) FROM estudiantes e WHERE e.club_id = c.id) AS total_estudiantes,
        (SELECT COUNT(*) FROM usuarios_club u WHERE u.club_id = c.id) AS total_usuarios
      FROM clubes c
      WHERE c.nombre ILIKE $1
      ORDER BY c.nombre ASC
    `, [`%${search}%`]);
    res.json({ data: result.rows });
  } catch (err) {
    console.error('[natacion/clubes]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/sistemas/natacion/usuarios
router.get('/natacion/usuarios', verifySuperAdmin, async (req, res) => {
  try {
    const { search = '' } = req.query;
    const result = await queryNatacion(
      `SELECT u.nombre, u.apellido, u.correo, u.rol, u.cedula, u.esta_activo,
              c.nombre AS club_nombre,
              u.ultimo_acceso
       FROM usuarios_club u
       LEFT JOIN clubes c ON u.club_id = c.id
       WHERE (u.nombre ILIKE $1 OR u.apellido ILIKE $1 OR u.correo ILIKE $1 OR u.cedula ILIKE $1 OR c.nombre ILIKE $1)
       ORDER BY u.creado_en DESC
       LIMIT 100`,
      [`%${search}%`]
    );
    res.json({ data: result.rows });
  } catch (err) {
    console.error('[natacion/usuarios]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/sistemas/natacion/auditoria — consulta directa a DB de Natación
router.get('/natacion/auditoria', verifySuperAdmin, async (req, res) => {
  try {
    const limit  = parseInt(req.query.limit)  || 20;
    const page   = parseInt(req.query.page)   || 1;
    const offset = (page - 1) * limit;
    const { startDate, endDate, accion, entidad, search } = req.query;

    let query      = `SELECT id, usuario_id, usuario_nombre, rol_usuario, accion, entidad,
                             entidad_id, detalles, ip_address, fecha
                      FROM auditoria`;
    let countQuery = `SELECT COUNT(*) FROM auditoria`;
    const params     = [];
    const conditions = [];

    if (startDate) {
      conditions.push(`fecha >= $${params.length + 1}`);
      params.push(startDate);
    }
    if (endDate) {
      conditions.push(`fecha <= $${params.length + 1}`);
      params.push(endDate + ' 23:59:59');
    }
    if (accion) {
      conditions.push(`accion = $${params.length + 1}`);
      params.push(accion);
    }
    if (entidad) {
      conditions.push(`entidad = $${params.length + 1}`);
      params.push(entidad);
    }
    if (search) {
      conditions.push(`usuario_nombre ILIKE $${params.length + 1}`);
      params.push(`%${search}%`);
    }

    if (conditions.length > 0) {
      const where = ' WHERE ' + conditions.join(' AND ');
      query      += where;
      countQuery += where;
    }

    query += ` ORDER BY fecha DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    const queryParams = [...params, limit, offset];

    const [result, countResult] = await Promise.all([
      queryNatacion(query, queryParams),
      queryNatacion(countQuery, params),
    ]);

    res.json({
      data:  result.rows,
      total: parseInt(countResult.rows[0].count),
      page,
      limit,
    });
  } catch (err) {
    console.error('[natacion/auditoria]', err.message);
    res.status(500).json({ message: err.message });
  }
});

/* ══════════════════════════════════════
   SISTEMA CONTROL PRÁCTICAS
══════════════════════════════════════ */

// GET /api/sistemas/practicas/estudiantes
router.get('/practicas/estudiantes', verifySuperAdmin, async (req, res) => {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const s = `%${search}%`;

    const [rows, total] = await Promise.all([
      pool.query(
        `SELECT e.nombres, e.apellidos, e.email, e.activo,
                u.nombre AS universidad_nombre,
                p.nombre AS periodo_nombre,
                (
                  SELECT a.created_at FROM auditoria a
                  WHERE a.usuario_id = e.id
                    AND (a.accion ILIKE '%LOGIN%' OR a.accion = 'LOGIN_SUCCESS')
                  ORDER BY a.created_at DESC LIMIT 1
                ) AS ultimo_acceso
         FROM estudiantes e
         LEFT JOIN universidades u ON e.universidad_id = u.id
         LEFT JOIN periodos p ON e.periodo_id = p.id
         WHERE (e.nombres ILIKE $1 OR e.apellidos ILIKE $1 OR e.email ILIKE $1)
         ORDER BY e.created_at DESC
         LIMIT $2 OFFSET $3`,
        [s, limit, offset]
      ),
      pool.query(
        `SELECT COUNT(*) FROM estudiantes e WHERE (e.nombres ILIKE $1 OR e.apellidos ILIKE $1 OR e.email ILIKE $1)`,
        [s]
      ),
    ]);

    res.json({ data: rows.rows, total: parseInt(total.rows[0].count), page: +page, limit: +limit });
  } catch (err) {
    console.error('[practicas/estudiantes]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/sistemas/practicas/universidades
router.get('/practicas/universidades', verifySuperAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.nombre, u.activa,
             COUNT(DISTINCT e.id)  as total_estudiantes,
             COUNT(DISTINCT p.id)  as total_periodos
      FROM universidades u
      LEFT JOIN estudiantes e ON e.universidad_id = u.id
      LEFT JOIN periodos p ON p.universidad_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    res.json({ data: result.rows });
  } catch (err) {
    console.error('[practicas/universidades]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/sistemas/practicas/periodos
router.get('/practicas/periodos', verifySuperAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.id, p.nombre, p.activo, p.fecha_inicio, p.fecha_fin,
             p.horas_totales_requeridas,
             u.nombre as universidad_nombre,
             COUNT(m.id) as total_matriculaciones
      FROM periodos p
      LEFT JOIN universidades u ON p.universidad_id = u.id
      LEFT JOIN matriculaciones m ON m.periodo_id = p.id
      GROUP BY p.id, u.nombre
      ORDER BY p.created_at DESC
    `);
    res.json({ data: result.rows });
  } catch (err) {
    console.error('[practicas/periodos]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/sistemas/practicas/auditoria — consulta directa a DB de Control Prácticas
router.get('/practicas/auditoria', verifySuperAdmin, async (req, res) => {
  try {
    const limit  = parseInt(req.query.limit)  || 20;
    const page   = parseInt(req.query.page)   || 1;
    const offset = (page - 1) * limit;
    const { startDate, endDate, accion, entidad, search } = req.query;

    // Nota: en Control Prácticas la tabla usa 'tabla_afectada' en lugar de 'entidad'
    // y 'created_at' en lugar de 'fecha'. No hay 'usuario_nombre' directamente.
    let query = `
      SELECT
        a.id,
        a.usuario_id,
        a.usuario_tipo                   AS rol_usuario,
        a.accion,
        a.tabla_afectada                 AS entidad,
        a.registro_id                    AS entidad_id,
        a.detalles,
        a.ip_address,
        a.created_at                     AS fecha,
        COALESCE(
          (SELECT e.nombres || ' ' || e.apellidos FROM estudiantes e WHERE e.id = a.usuario_id),
          (SELECT ad.nombres FROM administradores ad WHERE ad.id = a.usuario_id),
          'Sistema'
        )                                AS usuario_nombre
      FROM auditoria a
    `;
    let countQuery = `SELECT COUNT(*) FROM auditoria a`;
    const params     = [];
    const conditions = [];

    if (startDate) {
      conditions.push(`a.created_at >= $${params.length + 1}`);
      params.push(startDate);
    }
    if (endDate) {
      conditions.push(`a.created_at <= $${params.length + 1}`);
      params.push(endDate + ' 23:59:59');
    }
    if (accion) {
      conditions.push(`a.accion ILIKE $${params.length + 1}`);
      params.push(accion);
    }
    if (entidad) {
      conditions.push(`a.tabla_afectada ILIKE $${params.length + 1}`);
      params.push(entidad);
    }
    if (search) {
      // Buscar en nombre estudiante o admin via subquery
      conditions.push(`(
        EXISTS(SELECT 1 FROM estudiantes e WHERE e.id = a.usuario_id AND (e.nombres ILIKE $${params.length + 1} OR e.apellidos ILIKE $${params.length + 1}))
        OR EXISTS(SELECT 1 FROM administradores ad WHERE ad.id = a.usuario_id AND ad.nombres ILIKE $${params.length + 1})
        OR a.usuario_tipo ILIKE $${params.length + 1}
      )`);
      params.push(`%${search}%`);
    }

    if (conditions.length > 0) {
      const where = ' WHERE ' + conditions.join(' AND ');
      query      += where;
      countQuery += where;
    }

    query += ` ORDER BY a.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    const queryParams = [...params, limit, offset];

    const [result, countResult] = await Promise.all([
      pool.query(query, queryParams),
      pool.query(countQuery, params),
    ]);

    res.json({
      data:  result.rows,
      total: parseInt(countResult.rows[0].count),
      page,
      limit,
    });
  } catch (err) {
    console.error('[practicas/auditoria]', err.message);
    res.status(500).json({ message: err.message });
  }
});


module.exports = router;
