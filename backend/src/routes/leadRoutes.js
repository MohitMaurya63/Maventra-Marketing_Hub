import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js';
import {
  getLeads,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  purgeDemoLeads,
  exportExcel,
  importExcel,
} from '../controllers/leadController.js';

const router = Router();
const uploadExcel = multer({ storage: multer.memoryStorage() });

router.get('/', requireAuth, getLeads);
router.post('/', requireAuth, createLead);
router.put('/:id', requireAuth, updateLead);
router.get('/export-excel', requireAuth, exportExcel);
router.post('/import-excel', requireAuth, uploadExcel.single('file'), importExcel);

// Destructive operations restricted to Admin & Manager (Telecallers cannot delete DB leads!)
router.delete('/:id', requireAuth, requireRoles('admin', 'manager'), deleteLead);
router.post('/bulk-delete', requireAuth, requireRoles('admin', 'manager'), bulkDeleteLeads);
router.post('/purge-demo', requireAuth, requireRoles('admin'), purgeDemoLeads);

export default router;
