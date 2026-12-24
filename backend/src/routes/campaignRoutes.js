import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import { UPLOADS_DIR } from '../config/database.js';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js';
import {
  listCampaigns,
  getCampaignDetail,
  createCampaign,
  startCampaign,
  pauseCampaign,
  retryFailedCampaign,
  triggerDripFollowup,
  deleteCampaign,
  bulkDeleteCampaigns,
  streamCampaignEvents,
  uploadCreativeImage,
  generateAiCopyHandler,
  listTemplates,
  createTemplate,
  deleteTemplate,
} from '../controllers/campaignController.js';

const router = Router();

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.png') || '.png';
    cb(null, `creative_${Date.now()}${ext}`);
  },
});
const uploadImage = multer({ storage: imageStorage });

router.get('/campaigns', requireAuth, listCampaigns);
router.get('/campaigns/:id', requireAuth, getCampaignDetail);
router.get('/campaigns/:id/stream', requireAuth, streamCampaignEvents);

// Launching, editing, and scheduling campaigns restricted to Admin & Manager
router.post('/campaigns', requireAuth, requireRoles('admin', 'manager'), createCampaign);
router.post('/campaigns/:id/start', requireAuth, requireRoles('admin', 'manager'), startCampaign);
router.post('/campaigns/:id/pause', requireAuth, requireRoles('admin', 'manager'), pauseCampaign);
router.post('/campaigns/:id/retry-failed', requireAuth, requireRoles('admin', 'manager'), retryFailedCampaign);
router.post('/campaigns/:id/trigger-drip', requireAuth, requireRoles('admin', 'manager'), triggerDripFollowup);
router.delete('/campaigns/:id', requireAuth, requireRoles('admin', 'manager'), deleteCampaign);
router.post('/campaigns/bulk-delete', requireAuth, requireRoles('admin', 'manager'), bulkDeleteCampaigns);

router.post('/uploads/image', requireAuth, requireRoles('admin', 'manager'), uploadImage.single('image'), uploadCreativeImage);
router.post('/ai/generate-copy', requireAuth, requireRoles('admin', 'manager'), generateAiCopyHandler);

router.get('/templates', requireAuth, requireRoles('admin', 'manager'), listTemplates);
router.post('/templates', requireAuth, requireRoles('admin', 'manager'), createTemplate);
router.delete('/templates/:id', requireAuth, requireRoles('admin', 'manager'), deleteTemplate);

export default router;
