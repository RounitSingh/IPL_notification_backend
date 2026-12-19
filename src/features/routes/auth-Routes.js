import { Router } from 'express';
import * as AuthController from '../controllers/auth-Controller.js';
import { requireAuth } from '../../middleware/auth.js';

const router = Router();

router.post('/auth/register', AuthController.register);
router.post('/auth/login', AuthController.login);
router.get('/auth/me', requireAuth, AuthController.me);

export default router;
