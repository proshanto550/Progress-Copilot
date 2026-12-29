import { Router } from 'express';
import { authRequired } from '../../middlewares/auth';
import * as controller from './skillRoadmaps.controller';

const router = Router();
router.use(authRequired);

router.post('/generate', controller.generate);
router.get('/', controller.list);
router.get('/:id', controller.getOne);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);
router.patch('/:id/stages/:stageId', controller.updateStage);
router.post('/:id/tasks/:taskId/convert', controller.convertTask);

export default router;
