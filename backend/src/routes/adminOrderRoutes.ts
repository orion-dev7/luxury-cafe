import { Router } from 'express';
import { 
  getOrders, 
  exportOrdersCSV,
  getMyActiveOrders,
  getActiveOrderForTable,
  createOrder,
  createWalkInOrder,
  addOrderItem, 
  updateOrderItem, 
  removeOrderItem, 
  submitOrder, 
  markCooking,
  markServed, 
  completeOrder, 
  cancelOrder,
  confirmDraftOrder,
  splitOrder,
  requestBill,
  requestVoid,
  approveVoid,
  assignOrderWaiter,
  bulkCancelOrders
} from '../controllers/orderController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { ORDER_ADMIN_ROLES } from '../config/permissions';
import {
  createOrderSchema,
  createWalkInOrderSchema,
  addOrderItemSchema,
  updateOrderItemSchema,
  completeOrderSchema,
  cancelOrderSchema,
  splitOrderSchema,
} from '../validations';

const router = Router();

router.use(protect);
router.use(scopeToOrgAndBranch);

// Money/assignment-sensitive actions are gated to OWNER/MANAGER/CASHIER.
// Waiters keep the happy-path lifecycle (create, submit, serve, complete)
// but cannot split, bulk-cancel, approve voids, or re-assign orders.
const orderAdmin = authorize(...ORDER_ADMIN_ROLES);

// All staff can access these order endpoints
router.route('/')
  .get(getOrders)
  .post(validate(createOrderSchema), createOrder);

router.get('/export', exportOrdersCSV);

router.post('/walk-in', validate(createWalkInOrderSchema), createWalkInOrder);

router.get('/my-active', getMyActiveOrders);

router.get('/active/:tableId', getActiveOrderForTable);

router.post('/bulk-cancel', orderAdmin, bulkCancelOrders);

router.route('/:id/items')
  .post(validate(addOrderItemSchema), addOrderItem);

router.route('/:id/items/:itemId')
  .put(validate(updateOrderItemSchema), updateOrderItem)
  .delete(removeOrderItem);

router.post('/:id/submit', submitOrder);
router.post('/:id/mark-cooking', markCooking);
router.patch('/:id/confirm', confirmDraftOrder);
router.post('/:id/serve', markServed);
router.post('/:id/complete', validate(completeOrderSchema), completeOrder);
router.post('/:id/cancel', validate(cancelOrderSchema), cancelOrder);
router.post('/:id/split', orderAdmin, validate(splitOrderSchema), splitOrder);
router.post('/:id/request-bill', requestBill);
router.post('/:id/assign-waiter', orderAdmin, assignOrderWaiter);
router.post('/:id/items/:itemId/request-void', requestVoid);
router.post('/:id/items/:itemId/approve-void', orderAdmin, approveVoid);

export default router;
