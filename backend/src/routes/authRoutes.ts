import express from 'express';
import { loginAdmin, logoutAdmin, getMe, changePassword } from '../controllers/authController';
import { protect } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { loginSchema, changePasswordSchema } from '../validations';

const router = express.Router();

router.post('/login', validate(loginSchema), loginAdmin);
router.post('/logout', protect, logoutAdmin);
router.get('/me', protect, getMe);
router.patch('/password', protect, validate(changePasswordSchema), changePassword);

export default router;
