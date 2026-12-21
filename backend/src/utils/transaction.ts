import mongoose from 'mongoose';
import { Request, Response } from 'express';

type TransactionBody = (session: mongoose.ClientSession) => Promise<unknown>;

// Runs a handler inside a MongoDB transaction.
// On success commits; on failure aborts (no partial writes persist).
// Pass `session` to every Mongoose operation inside the handler.
export const runInTransaction = async (
  handler: TransactionBody
): Promise<unknown> => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const result = await handler(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
};

// Convenience wrapper for controllers — commits/aborts and keeps the
// existing try/catch + res pattern intact.
export const transactional =
  (handler: (req: Request, res: Response, session: mongoose.ClientSession) => Promise<void>) =>
  async (req: Request, res: Response): Promise<void> => {
    try {
      await runInTransaction((session) => handler(req, res, session));
    } catch (error) {
      console.error('Transaction failed:', error);
      res.status(500).json({ success: false, message: 'Server Error' });
    }
  };