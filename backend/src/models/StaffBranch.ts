import mongoose, { Document, Schema, Types } from 'mongoose';
import { UserRole } from './User';

export interface IStaffBranch extends Document {
  userId: Types.ObjectId;
  branchId: Types.ObjectId;
  organizationId: Types.ObjectId;
  roleOverride?: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StaffBranchSchema: Schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    roleOverride: {
      type: String,
      enum: Object.values(UserRole),
    },
    isActive: {
      type: Boolean,
      default: true,
    }
  },
  {
    timestamps: true,
  }
);

// Ensure a user can only have one assignment per branch
StaffBranchSchema.index({ userId: 1, branchId: 1 }, { unique: true });

export default mongoose.model<IStaffBranch>('StaffBranch', StaffBranchSchema);
