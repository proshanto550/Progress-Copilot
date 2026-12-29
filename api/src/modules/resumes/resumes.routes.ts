import { Router } from 'express';
import { authRequired } from '../../middlewares/auth';
import * as controller from './resumes.controller';

const router = Router();
router.use(authRequired);

router.get('/profile-seed', controller.profileSeed);
router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.getOne);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);
router.post('/:id/ai-improve', controller.aiImprove);
router.post('/:id/import-linkedin', controller.importLinkedin);
router.post('/:id/import-linkedin-pdf', controller.importLinkedinPdf);
router.post('/:id/import-github', controller.importGithub);
router.get('/:id/pdf', controller.downloadPdf);

export default router;
