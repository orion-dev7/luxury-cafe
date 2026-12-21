import { Request, Response } from 'express';
import ServiceRequest, { ServiceRequestStatus } from '../models/ServiceRequest';
import Table from '../models/Table';
import { broadcastToAdmin } from './sseController';
import { createNotification } from '../utils/notification';
import { NotificationType } from '../models/Notification';

// @desc    Get all active service requests
// @route   GET /api/admin/service-requests
// @access  Private (Waiters/Staff)
export const getServiceRequests = async (req: Request, res: Response) => {
  try {
    const requests = await ServiceRequest.find({
      organizationId: req.organizationId,
      branchId: req.branchId,
    }).populate('tableId', 'tableNumber').populate('acceptedBy', 'name').sort({ createdAt: -1 });
    
    res.status(200).json({ success: true, data: requests });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a service request
// @route   POST /api/service-requests
// @access  Public (Customer via QR)
export const createServiceRequest = async (req: Request, res: Response) => {
  try {
    const { tableId, tableNumber, type } = req.body;
    
    let table;
    
    if (tableId) {
      table = await Table.findById(tableId);
    } else if (tableNumber) {
      // Extract digits from string
      const numString = String(tableNumber).replace(/[^0-9]/g, '');
      const parsedNumber = parseInt(numString, 10);
      if (!isNaN(parsedNumber)) {
        table = await Table.findOne({ tableNumber: parsedNumber });
      }
    }

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    const request = await ServiceRequest.create({
      organizationId: table.organizationId,
      branchId: table.branchId,
      tableId: table._id,
      type: type || 'CALL_WAITER',
    });

    // Broadcast real-time event to waiters/managers
    broadcastToAdmin(String(table.branchId), 'service-request', {
      requestId: request._id,
      tableId: table._id,
      tableNumber: table.tableNumber,
      requestType: request.type,
    });

    // Persist notification for waiters
    try {
      await createNotification({
        organizationId: String(table.organizationId),
        branchId: String(table.branchId),
        role: 'WAITER',
        type: NotificationType.SERVICE_REQUEST,
        title: 'Service request',
        message: `Table ${table.tableNumber} is requesting service.`,
        data: { requestId: request._id, tableId: String(table._id), tableNumber: table.tableNumber, requestType: request.type },
      });
    } catch (_) { /* notification is best-effort */ }

    res.status(201).json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Resolve a service request
// @route   POST /api/admin/service-requests/:id/resolve
// @access  Private (Waiters/Staff)
export const resolveServiceRequest = async (req: Request, res: Response) => {
  try {
    const request = await ServiceRequest.findOneAndUpdate(
      { 
        _id: req.params.id, 
        branchId: req.branchId, 
        status: { $in: [ServiceRequestStatus.PENDING, ServiceRequestStatus.ACCEPTED] }
      },
      { 
        status: ServiceRequestStatus.RESOLVED,
        resolvedAt: new Date(),
        resolvedBy: req.user?._id
      },
      { returnDocument: 'after' }
    );
    
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found or already resolved' });
    }

    res.status(200).json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Accept a service request
// @route   POST /api/admin/service-requests/:id/accept
// @access  Private (Waiters/Staff)
export const acceptServiceRequest = async (req: Request, res: Response) => {
  try {
    const request = await ServiceRequest.findOneAndUpdate(
      { _id: req.params.id, branchId: req.branchId, status: ServiceRequestStatus.PENDING },
      { 
        status: ServiceRequestStatus.ACCEPTED,
        acceptedAt: new Date(),
        acceptedBy: req.user?._id
      },
      { returnDocument: 'after' }
    );
    
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found or already accepted' });
    }

    res.status(200).json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
