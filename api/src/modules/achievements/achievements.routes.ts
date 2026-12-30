import { Router } from 'express';
import { authRequired } from '../../middlewares/auth';
import * as controller from './achievements.controller';

const router = Router();
router.use(authRequired);

router.get('/', controller.listAll);
router.get('/my', controller.listMine);
router.get('/:id', controller.getOne);

export default router;
