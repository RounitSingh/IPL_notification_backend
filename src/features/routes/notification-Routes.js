import { Router } from 'express';
import * as NotificationController from '../controllers/notification-Controller.js';
import { requireAuth } from '../../middleware/auth.js';

const router = Router();

router.use('/notifications', requireAuth);
router.get('/notifications', NotificationController.list);
router.post('/notifications/read-all', NotificationController.markAllRead);
router.patch('/notifications/:id/read', NotificationController.markRead);

export default router;
