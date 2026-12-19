import { Router } from 'express';
import * as SubscriptionController from '../controllers/subscription-Controller.js';
import { requireAuth } from '../../middleware/auth.js';

const router = Router();

router.use('/subscriptions', requireAuth);
router.get('/subscriptions', SubscriptionController.list);
router.post('/subscriptions', SubscriptionController.upsert);
router.patch('/subscriptions/:id', SubscriptionController.update);
router.delete('/subscriptions/:id', SubscriptionController.remove);

export default router;
