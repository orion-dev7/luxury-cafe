import { Router } from 'express';
import { sseConnect } from '../controllers/sseController';
import { protect, scopeToBranch } from '../middlewares/authMiddleware';

const router = Router();

router.use(protect, scopeToBranch);

// SSE stream for real-time admin events
router.get('/', sseConnect);

export default router;
