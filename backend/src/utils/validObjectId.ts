import { Types } from 'mongoose';

export const isValidObjectId = (value: unknown): boolean =>
  typeof value === 'string' && value.length === 24 && Types.ObjectId.isValid(value);