import { Router } from 'express';
import { sseConnect } from '../controllers/sseController';
import { protect, scopeToOrgAndBranch } from '../middlewares/authMiddleware';

const router = Router();

router.use(protect);
router.use(scopeToOrgAndBranch);

// SSE stream for real-time admin events
router.get('/', sseConnect);

export default router;
