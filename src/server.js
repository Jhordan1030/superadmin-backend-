require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initDB } = require('./config/db');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Init Base de Datos
initDB();

// Rutas
const authRoutes      = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');

app.use('/api/auth',      authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/sistemas',  require('./routes/sistemas.routes'));
app.use('/api/profile',   require('./routes/profile.routes'));

app.get('/', (req, res) => {
  res.send('Mega Admin Backend System is running.');
});

// Manejo de errores 404
app.use((req, res) => {
  res.status(404).json({ message: 'Ruta no encontrada' });
});

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`🚀 Servidor Super Admin corriendo en http://localhost:${PORT}`);
});
