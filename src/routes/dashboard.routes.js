const express = require('express');
const router  = express.Router();
const { verifySuperAdmin }  = require('../middlewares/auth.middleware');
const { fetchAllStats }     = require('../services/aggregator.service');

// GET /api/dashboard/stats — Requiere JWT de Mega Admin
router.get('/stats', verifySuperAdmin, async (req, res) => {
  try {
    const data = await fetchAllStats();
    res.json(data);
  } catch (err) {
    console.error('Error en /api/dashboard/stats:', err);
    res.status(500).json({ message: 'Error obteniendo datos del dashboard' });
  }
});

module.exports = router;
