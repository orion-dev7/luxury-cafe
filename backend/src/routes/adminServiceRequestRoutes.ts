import { Router } from 'express';
import { 
  getServiceRequests, 
  resolveServiceRequest,
  acceptServiceRequest 
} from '../controllers/serviceRequestController';
import { protect, scopeToOrgAndBranch } from '../middlewares/authMiddleware';

const router = Router();

router.use(protect);
router.use(scopeToOrgAndBranch);

router.route('/')
  .get(getServiceRequests);

// POST endpoints have no body — just id params
router.post('/:id/resolve', resolveServiceRequest);
router.post('/:id/accept', acceptServiceRequest);

export default router;
