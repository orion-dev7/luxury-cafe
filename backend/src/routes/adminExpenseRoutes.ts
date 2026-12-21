import { Router } from 'express';
import { getExpenses, getExpenseSummary, createExpense, deleteExpense } from '../controllers/expenseController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createExpenseSchema } from '../validations';

const router = Router();

router.use(protect);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER));
router.use(scopeToOrgAndBranch);

router.route('/')
  .get(getExpenses)
  .post(validate(createExpenseSchema), createExpense);

router.get('/summary', getExpenseSummary);

router.route('/:id')
  .delete(deleteExpense);

export default router;
