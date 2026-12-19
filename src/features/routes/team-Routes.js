import { Router } from 'express';
import * as TeamController from '../controllers/team-Controller.js';
import { requireAuth } from '../../middleware/auth.js';

const router = Router();

router.use(['/teams', '/news'], requireAuth);
router.get('/teams', TeamController.list);
router.get('/teams/:id', TeamController.overview);
router.get('/teams/:id/players', TeamController.players);
router.get('/teams/:id/matches', TeamController.matches);
router.get('/teams/:id/news', TeamController.news);
router.get('/teams/:id/videos', TeamController.videos);
router.get('/news/:id', TeamController.newsStory);

export default router;
