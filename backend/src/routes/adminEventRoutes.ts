import { Router } from 'express';
import { issueSseTicket, sseConnect } from '../controllers/sseController';
import { protect, scopeToBranch } from '../middlewares/authMiddleware';

const router = Router();

// The stream itself authenticates with a single-use ticket (not the JWT header).
router.get('/', sseConnect);

// Ticket endpoint requires a normal admin session + branch scope.
router.post('/ticket', protect, scopeToBranch, issueSseTicket);

export const sseTicketRouter = Router();
sseTicketRouter.use(protect, scopeToBranch);
sseTicketRouter.post('/', issueSseTicket);

export default router;
