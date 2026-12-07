import { Router } from 'express';
import { LogsController } from './logs.controller';
import { authMiddleware } from '../../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware as any);
router.get('/', LogsController.getLogs as any);

export default router;
