import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IOrganization extends Document {
  name: string;
  ownerId?: Types.ObjectId; // Will link to User later in Phase 2
  email?: string;
  phone?: string;
  website?: string;
  isActive: boolean;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema: Schema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
    },
    website: {
      type: String,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    currency: {
      type: String,
      default: 'ETB',
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

export default mongoose.model<IOrganization>('Organization', OrganizationSchema);
