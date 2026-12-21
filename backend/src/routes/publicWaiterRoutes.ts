import express from 'express';
import { createServiceRequest } from '../controllers/serviceRequestController';
import { validate } from '../middlewares/validate';
import { createServiceRequestSchema } from '../validations';

const router = express.Router();

router.post('/', validate(createServiceRequestSchema), createServiceRequest);

export default router;
