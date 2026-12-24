import { Router } from 'express';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js';
import {
  getDashboardSummary,
  getDashboardAnalytics,
  getWorldMarketsCatalog,
  listMarkets,
  upsertMarket,
  deleteMarket,
  runDiscovery,
  getScrapeHistory,
  deleteScrapeJob,
  bulkDeleteScrapeJobs,
  listChannels,
  updateChannel,
  testChannelConnection,
  waQrStatus,
  waQrStart,
  waQrDisconnect,
  streamWaQrStatus,
  verifyMetaWebhook,
  receiveMetaWebhook,
  simulateSocialWebhook,
  listWebhookEvents,
  deleteWebhookEvent,
  clearWebhookEvents,
  trackEmailOpen,
  trackCtaClick,
  unsubscribeLead,
  listInboxConversations,
  streamInboxEvents,
  getLeadMessages,
  sendInboxReply,
  listAuditLogs,
  listScrapeSchedules,
  createScrapeSchedule,
  deleteScrapeSchedule,
  bulkDeleteScrapeSchedules,
  deleteInboxMessage,
  clearLeadInboxMessages,
  getTelecallerPerformanceReport,
} from '../controllers/channelAndWebhookController.js';

const router = Router();

// Dashboard, Markets & Scraper
router.get('/dashboard/summary', requireAuth, getDashboardSummary);
router.get('/dashboard/analytics', requireAuth, requireRoles('admin', 'manager'), getDashboardAnalytics);
router.get('/markets/world-catalog', requireAuth, getWorldMarketsCatalog);
router.get('/markets', requireAuth, listMarkets);
router.post('/markets', requireAuth, requireRoles('admin', 'manager'), upsertMarket);
router.delete('/markets/:name', requireAuth, requireRoles('admin'), deleteMarket);
router.post('/scraper/discover', requireAuth, requireRoles('admin', 'manager'), runDiscovery);
router.get('/scraper/history', requireAuth, getScrapeHistory);
router.delete('/scraper/history/:id', requireAuth, requireRoles('admin', 'manager'), deleteScrapeJob);
router.post('/scraper/history/bulk-delete', requireAuth, requireRoles('admin', 'manager'), bulkDeleteScrapeJobs);
router.get('/scraper/schedules', requireAuth, requireRoles('admin', 'manager'), listScrapeSchedules);
router.post('/scraper/schedules', requireAuth, requireRoles('admin', 'manager'), createScrapeSchedule);
router.delete('/scraper/schedules/:id', requireAuth, requireRoles('admin', 'manager'), deleteScrapeSchedule);
router.post('/scraper/schedules/bulk-delete', requireAuth, requireRoles('admin', 'manager'), bulkDeleteScrapeSchedules);
router.get('/reports/telecaller', requireAuth, requireRoles('admin', 'manager'), getTelecallerPerformanceReport);

// Channels & WhatsApp QR (Admin/Manager)
router.get('/channels', requireAuth, requireRoles('admin', 'manager'), listChannels);
router.put('/channels/:channel', requireAuth, requireRoles('admin'), updateChannel);
router.post('/channels/:channel/test', requireAuth, requireRoles('admin', 'manager'), testChannelConnection);
router.get('/whatsapp-qr/status', requireAuth, waQrStatus);
router.get('/whatsapp-qr/stream', requireAuth, streamWaQrStatus);
router.post('/whatsapp-qr/start', requireAuth, requireRoles('admin', 'manager'), waQrStart);
router.post('/whatsapp-qr/disconnect', requireAuth, requireRoles('admin'), waQrDisconnect);

// Public Webhooks & Tracking Pixels (called externally by Meta Graph & recipient email/clicks)
router.get('/webhooks/meta', verifyMetaWebhook);
router.post('/webhooks/meta', receiveMetaWebhook);
router.get('/webhooks/events', requireAuth, listWebhookEvents);
router.delete('/webhooks/events/:id', requireAuth, requireRoles('admin', 'manager'), deleteWebhookEvent);
router.delete('/webhooks/events', requireAuth, requireRoles('admin'), clearWebhookEvents);
router.post('/webhooks/simulate', requireAuth, requireRoles('admin', 'manager'), simulateSocialWebhook);

router.get('/track/open/:logId.gif', trackEmailOpen);
router.get('/track/click/:logId', trackCtaClick);
router.get('/track/unsubscribe/:leadId', unsubscribeLead);

// 2-Way Unified Inbox & Audit Logs
router.get('/inbox', requireAuth, listInboxConversations);
router.get('/inbox/stream', requireAuth, streamInboxEvents);
router.get('/inbox/:leadId', requireAuth, getLeadMessages);
router.post('/inbox/:leadId/reply', requireAuth, sendInboxReply);
router.delete('/inbox/messages/:id', requireAuth, requireRoles('admin', 'manager'), deleteInboxMessage);
router.delete('/inbox/:leadId/messages', requireAuth, requireRoles('admin', 'manager'), clearLeadInboxMessages);
router.get('/audit-logs', requireAuth, requireRoles('admin'), listAuditLogs);

export default router;
