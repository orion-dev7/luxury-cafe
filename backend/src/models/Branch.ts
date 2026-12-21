import mongoose, { Document, Schema, Types } from 'mongoose';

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

export interface IBranch extends Document {
  organizationId: Types.ObjectId;
  name: string;
  nameAm?: string;
  description?: string;
  address?: string;
  phone?: string;
  email?: string;
  websiteUrl?: string;
  taxRate: number; // Percentage, e.g. 15 for 15%
  operatingHours?: string; // Free-text, e.g. "Mon-Sun 8:00 AM - 10:00 PM"
  isOpen: boolean;
  bannerUrl?: string;
  settings: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    bannerUrl?: string;
    printProfile?: {
      paperWidth: number; // 58 | 80 (mm)
      headerText?: string;
      footerText?: string;
      showLogo?: boolean;
      itemNameLanguage?: 'en' | 'am';
      kitchenCopies?: number;
      autoPrintKitchen?: boolean;
    };
  };
  openingHours: IOpeningHour[];
  socialLinks: ISocialLink[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema: Schema = new Schema(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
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
    address: {
      type: String,
    },
    phone: {
      type: String,
    },
    email: {
      type: String,
    },
    websiteUrl: {
      type: String,
    },
    taxRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    operatingHours: {
      type: String,
      trim: true,
    },
    isOpen: {
      type: Boolean,
      default: true,
    },
    bannerUrl: {
      type: String,
    },
    settings: {
      logoUrl: String,
      primaryColor: {
        type: String,
        default: '#1E3A8A',
      },
      secondaryColor: {
        type: String,
        default: '#3B82F6',
      },
      bannerUrl: String,
      printProfile: {
        paperWidth: {
          type: Number,
          enum: [58, 80],
          default: 80,
        },
        headerText: String,
        footerText: String,
        showLogo: {
          type: Boolean,
          default: true,
        },
        itemNameLanguage: {
          type: String,
          enum: ['en', 'am'],
          default: 'en',
        },
        kitchenCopies: {
          type: Number,
          default: 1,
          min: 1,
          max: 5,
        },
        autoPrintKitchen: {
          type: Boolean,
          default: false,
        },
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
    isActive: {
      type: Boolean,
      default: true,
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

export default mongoose.model<IBranch>('Branch', BranchSchema);
