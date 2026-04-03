// Profile routes for superadmin
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');
const { verifySuperAdmin } = require('../middlewares/auth.middleware');

// GET /api/profile/me — Get current admin data
router.get('/me', verifySuperAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, email, created_at FROM super_admins WHERE id = $1',
      [req.admin.id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'Admin no encontrado' });
    res.json({ admin: result.rows[0] });
  } catch (err) {
    console.error('[profile/me]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// PATCH /api/profile/name — Update name
router.patch('/name', verifySuperAdmin, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    const result = await pool.query(
      'UPDATE super_admins SET name = $1 WHERE id = $2 RETURNING id, name, email',
      [name.trim(), req.admin.id]
    );
    res.json({ message: 'Nombre actualizado', admin: result.rows[0] });
  } catch (err) {
    console.error('[profile/name]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// PATCH /api/profile/password — Change password
router.patch('/password', verifySuperAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword)
      return res.status(400).json({ message: 'Faltan campos requeridos' });
    if (newPassword.length < 8)
      return res.status(400).json({ message: 'La nueva contraseña debe tener al menos 8 caracteres' });

    const result = await pool.query('SELECT password FROM super_admins WHERE id = $1', [req.admin.id]);
    const admin = result.rows[0];
    if (!admin) return res.status(404).json({ message: 'Admin no encontrado' });

    const valid = await bcrypt.compare(currentPassword, admin.password);
    if (!valid) return res.status(401).json({ message: 'Contraseña actual incorrecta' });

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);
    await pool.query('UPDATE super_admins SET password = $1 WHERE id = $2', [hashed, req.admin.id]);

    res.json({ message: 'Contraseña actualizada correctamente' });
  } catch (err) {
    console.error('[profile/password]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/profile/stats — Usage stats
router.get('/stats', verifySuperAdmin, async (req, res) => {
  try {
    // Sessions count from JWT decode (we count logins from log if available, else return fixed)
    res.json({
      sistemas: 2,
      // We'd need an audit log table here; returning static for now
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
