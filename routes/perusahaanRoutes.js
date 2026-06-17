const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/perusahaanController');

router.get('/', ctrl.getAllPerusahaan);
router.get('/:id', ctrl.getPerusahaanById);
router.post('/', ctrl.createPerusahaan);
router.put('/:id', ctrl.updatePerusahaan);
router.delete('/:id', ctrl.deletePerusahaan);

module.exports = router;