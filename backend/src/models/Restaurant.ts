import mongoose, { Document, Schema } from 'mongoose';

export interface IOpeningHour {
  dayOfWeek: number; // 0=Sunday, 1=Monday...
  openTime: string; // e.g. "09:00"
  closeTime: string; // e.g. "22:00"
  isClosed: boolean;
}

export interface ISocialLink {
  platform: string;
  url: string;
  isActive: boolean;
}

export interface IRestaurant extends Document {
  name: string;
  nameAm?: string;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  websiteUrl?: string;
  settings: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
  };
  openingHours: IOpeningHour[];
  socialLinks: ISocialLink[];
  createdAt: Date;
  updatedAt: Date;
}

const RestaurantSchema: Schema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    nameAm: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
    },
    email: {
      type: String,
    },
    address: {
      type: String,
    },
    facebookUrl: {
      type: String,
    },
    instagramUrl: {
      type: String,
    },
    websiteUrl: {
      type: String,
    },
    settings: {
      logoUrl: String,
      primaryColor: {
        type: String,
        default: '#1E3A8A', // Some default blue
      },
      secondaryColor: {
        type: String,
        default: '#3B82F6',
      },
    },
    openingHours: [
      {
        dayOfWeek: { type: Number, required: true },
        openTime: { type: String },
        closeTime: { type: String },
        isClosed: { type: Boolean, default: false },
      },
    ],
    socialLinks: [
      {
        platform: { type: String, required: true },
        url: { type: String, required: true },
        isActive: { type: Boolean, default: true },
      },
    ],
  },
  {
    timestamps: true,
  }
);

export default mongoose.model<IRestaurant>('Restaurant', RestaurantSchema);
