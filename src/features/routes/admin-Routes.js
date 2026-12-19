import { Router } from 'express';
import * as Admin from '../controllers/admin-Controller.js';
import { requireAdmin, requireAuth } from '../../middleware/auth.js';
import { upload } from '../../storage/uploads.js';

const router = Router();

router.use('/admin', requireAuth, requireAdmin);

router.post('/admin/uploads', upload.single('file'), Admin.uploadFile);
router.get('/admin/changes', Admin.listChanges);

router.post('/admin/teams', Admin.createTeam);
router.patch('/admin/teams/:id', Admin.updateTeam);
router.delete('/admin/teams/:id', Admin.deleteTeam);

router.post('/admin/teams/:id/players', Admin.createPlayer);
router.patch('/admin/players/:id', Admin.updatePlayer);
router.delete('/admin/players/:id', Admin.deletePlayer);

router.get('/admin/teams/:id/news', Admin.listNews);
router.post('/admin/teams/:id/news', Admin.createNews);
router.patch('/admin/news/:id', Admin.updateNews);
router.delete('/admin/news/:id', Admin.deleteNews);

router.get('/admin/teams/:id/videos', Admin.listVideos);
router.post('/admin/teams/:id/videos', Admin.createVideo);
router.patch('/admin/videos/:id', Admin.updateVideo);
router.delete('/admin/videos/:id', Admin.deleteVideo);

router.post('/admin/matches', Admin.createMatch);
router.patch('/admin/matches/:id', Admin.updateMatch);
router.delete('/admin/matches/:id', Admin.deleteMatch);

export default router;
