import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAnalyticsEvent extends Document {
  eventType: string; // 'QR_SCAN', 'FOOD_VIEW'
  branchId: Types.ObjectId;
  foodId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const analyticsEventSchema: Schema = new Schema(
  {
    eventType: {
      type: String,
      required: true,
      enum: ['QR_SCAN', 'FOOD_VIEW'],
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    foodId: {
      type: Schema.Types.ObjectId,
      ref: 'Food',
    },
  },
  {
    timestamps: true, // We will use createdAt to track when the event happened
  }
);

// Query-performance indexes (Phase 29)
// Dashboard counts + busy-hours: filter by branch/org + eventType, group by hour(createdAt)
analyticsEventSchema.index({ branchId: 1, eventType: 1, createdAt: -1 });
// Most-viewed foods aggregation: $match eventType+branchId, $group by foodId
analyticsEventSchema.index({ eventType: 1, branchId: 1, foodId: 1 });

export default mongoose.model<IAnalyticsEvent>('AnalyticsEvent', analyticsEventSchema);
