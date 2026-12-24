import { Router } from 'express';
import { requireAuth, requireRoles, loginRateLimit } from '../middleware/authMiddleware.js';
import {
  login,
  getMe,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
} from '../controllers/authController.js';

const router = Router();

router.post('/login', loginRateLimit, login);
router.get('/me', requireAuth, getMe);
router.get('/users', requireAuth, requireRoles('admin'), listUsers);
router.post('/users', requireAuth, requireRoles('admin'), createUser);
router.put('/users/:id', requireAuth, requireRoles('admin'), updateUser);
router.delete('/users/:id', requireAuth, requireRoles('admin'), deleteUser);

export default router;
