import mongoose, { Document, Schema } from 'mongoose';

export interface IOpeningHour {
  dayOfWeek: number; // 0 = Sunday
  openTime?: string; // "09:00"
  closeTime?: string; // "22:00"
  isClosed: boolean;
}

export interface ISocialLink {
  platform: string;
  url: string;
  isActive: boolean;
}

export interface IPaymentAccount {
  provider: 'TELEBIRR' | 'CBE' | 'OTHER';
  accountName: string;
  accountNumber: string;
  isDefault: boolean;
  instructions?: string;
}

export interface IDeliveryZone {
  name: string;
  fee: number;
  minOrder: number;
  isActive: boolean;
}

export interface IBranch extends Document {
  name: string;
  nameAm?: string;
  nameOm?: string;
  /** Branch TIN shown on printed receipts when provided. */
  tin?: string;
  slug: string;
  description?: string;
  address?: string;
  phone?: string;
  email?: string;
  websiteUrl?: string;
  taxRate: number; // VAT percentage, prices are VAT-inclusive
  operatingHours?: string;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  bannerUrl?: string;
  settings: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    bannerUrl?: string;
    printProfile?: {
      paperWidth: number;
      headerText?: string;
      footerText?: string;
      showLogo?: boolean;
      itemNameLanguage?: 'en' | 'am' | 'om';
    };
  };
  openingHours: IOpeningHour[];
  socialLinks: ISocialLink[];
  paymentAccounts: IPaymentAccount[];
  deliveryEnabled: boolean;
  deliveryZones: IDeliveryZone[];
  deliveryHours?: string;
  telegramGroupId?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema: Schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    nameAm: { type: String, trim: true },
    nameOm: { type: String, trim: true },
    tin: { type: String, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: { type: String, trim: true },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    websiteUrl: { type: String, trim: true },
    taxRate: { type: Number, default: 15, min: 0, max: 100 },
    operatingHours: { type: String, trim: true },
    isOpen: { type: Boolean, default: true },
    isAcceptingOrders: { type: Boolean, default: true },
    bannerUrl: { type: String },
    settings: {
      logoUrl: String,
      primaryColor: { type: String, default: '#1E3A8A' },
      secondaryColor: { type: String, default: '#3B82F6' },
      bannerUrl: String,
      printProfile: {
        paperWidth: { type: Number, enum: [58, 80], default: 80 },
        headerText: String,
        footerText: String,
        showLogo: { type: Boolean, default: true },
        itemNameLanguage: { type: String, enum: ['en', 'am', 'om'], default: 'en' },
      },
    },
    openingHours: [
      {
        dayOfWeek: { type: Number, required: true },
        openTime: String,
        closeTime: String,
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
    paymentAccounts: [
      {
        provider: {
          type: String,
          enum: ['TELEBIRR', 'CBE', 'OTHER'],
          required: true,
        },
        accountName: { type: String, required: true },
        accountNumber: { type: String, required: true },
        isDefault: { type: Boolean, default: false },
        instructions: String,
      },
    ],
    deliveryEnabled: { type: Boolean, default: false },
    deliveryZones: [
      {
        name: { type: String, required: true },
        fee: { type: Number, default: 0, min: 0 },
        minOrder: { type: Number, default: 0, min: 0 },
        isActive: { type: Boolean, default: true },
      },
    ],
    deliveryHours: { type: String, trim: true },
    telegramGroupId: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

export default mongoose.models.Branch || mongoose.model<IBranch>('Branch', BranchSchema);
