import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IActivityLog extends Document {
  userId: Types.ObjectId;
  action: string;
  entityType: string;
  entityId: Types.ObjectId;
  description: string;
  metadata?: Record<string, unknown>;
  organizationId: Types.ObjectId;
  branchId?: Types.ObjectId;
  createdAt: Date;
}

const ActivityLogSchema: Schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      enum: ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'STATUS_CHANGE'],
    },
    entityType: {
      type: String,
      required: true,
      enum: ['ORDER', 'FOOD', 'CATEGORY', 'PROMOTION', 'EXPENSE', 'INVENTORY', 'STAFF', 'BRANCH', 'TABLE', 'PURCHASE'],
    },
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
    },
  },
  { timestamps: true },
);

ActivityLogSchema.index({ userId: 1, createdAt: -1 });
ActivityLogSchema.index({ entityType: 1, entityId: 1 });
ActivityLogSchema.index({ organizationId: 1, branchId: 1 });

export default mongoose.model<IActivityLog>('ActivityLog', ActivityLogSchema);
