const express = require('express');
const router = express.Router();
const { setupFirstAdmin, loginAdmin, verifySession } = require('../controllers/auth.controller');
const { verifySuperAdmin } = require('../middlewares/auth.middleware');

router.post('/setup', setupFirstAdmin);
router.post('/login', loginAdmin);
router.get('/me', verifySuperAdmin, verifySession);

module.exports = router;

