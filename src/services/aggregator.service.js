const axios = require('axios');
const { queryNatacion } = require('../config/natacion.db');
require('dotenv').config();

const MASTER_KEY    = process.env.API_KEY_SECRET;
const PRACTICAS_URL = process.env.PRACTICAS_API_URL || 'http://localhost:3000';

/* ─── Natación: consulta directa a su Supabase ─── */
const fetchNatacionDirect = async () => {
  try {
    console.log('[aggregator] 🏊 Consultando natación DB directamente...');
    const [clubs, athletes, users] = await Promise.all([
      queryNatacion("SELECT COUNT(*) FROM clubes WHERE esta_activo = true"),
      queryNatacion("SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE estado = 'Activo') as activos FROM estudiantes"),
      queryNatacion("SELECT COUNT(*) FROM usuarios_club WHERE esta_activo = true"),
    ]);
    console.log('[aggregator] ✅ natacion OK (direct DB)');
    return {
      sistema: 'natacion',
      estado: 'online',
      metricas: {
        clubes_activos:      parseInt(clubs.rows[0].count),
        total_estudiantes:   parseInt(athletes.rows[0].total),
        estudiantes_activos: parseInt(athletes.rows[0].activos),
        usuarios_activos:    parseInt(users.rows[0].count),
      }
    };
  } catch (err) {
    console.error(`[aggregator] ❌ natacion DB error — code:${err.code} — ${err.message}`);
    return { sistema: 'natacion', estado: 'offline', metricas: {}, error: err.message };
  }
};

/* ─── Control Prácticas: via API (ya funciona en Vercel) ─── */
const fetchPracticasAPI = async () => {
  try {
    console.log('[aggregator] 📚 Consultando prácticas API...');
    const res = await axios.get(
      `${PRACTICAS_URL}/api/v1/master-sync/stats`,
      { headers: { 'x-master-key': MASTER_KEY }, timeout: 8000 }
    );
    console.log('[aggregator] ✅ control-practicas OK (API)');
    return res.data;
  } catch (err) {
    const detail = err.response?.data?.detail || err.response?.data?.message || err.message;
    console.error(`[aggregator] ❌ control-practicas falló — ${detail}`);
    return { sistema: 'control-practicas', estado: 'offline', metricas: {}, error: detail };
  }
};

/* ─── Fetch all ─── */
const fetchAllStats = async () => {
  const [natacion, practicas] = await Promise.all([
    fetchNatacionDirect(),
    fetchPracticasAPI(),
  ]);

  return {
    sistemas: [natacion, practicas],
    resumen: {
      sistemas_activos:  [natacion, practicas].filter(s => s.estado === 'online').length,
      total_estudiantes: (natacion.metricas?.total_estudiantes || 0) + (practicas.metricas?.total_estudiantes || 0),
      actualizadoEn:     new Date().toISOString(),
    }
  };
};

module.exports = { fetchAllStats };
