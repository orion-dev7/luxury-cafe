import { Request, Response } from 'express';
import QRCode from 'qrcode';
import Table from '../models/Table';
import Branch from '../models/Branch';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import {
  buildTableUrl,
  createTableToken,
  revealTableToken,
} from '../services/tokens';

interface SerializedTable {
  id: unknown;
  branchId: unknown;
  tableNumber: number;
  label?: string;
  capacity: number;
  isActive: boolean;
  hasToken: boolean;
  lastTokenRotatedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const serializeTable = (table: any): SerializedTable => {
  const doc = typeof table?.toObject === 'function' ? table.toObject() : table;
  return {
    id: doc._id ?? doc.id,
    branchId: doc.branchId,
    tableNumber: doc.tableNumber,
    label: doc.label,
    capacity: doc.capacity ?? 4,
    isActive: doc.isActive,
    hasToken: Boolean(doc.tokenHash && doc.tokenCipher),
    lastTokenRotatedAt: doc.lastTokenRotatedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

const branchScope = async (req: Request): Promise<Record<string, unknown>> =>
  req.branchId
    ? { branchId: req.branchId }
    : { branchId: { $in: await accessibleBranchIds(req.user!) } };

/** Ensure legacy tables (seeded before Phase 2) get a token lazily. */
async function ensureTableToken(table: any): Promise<string> {
  const existing = revealTableToken(table.tokenCipher);
  if (existing && table.tokenHash) return existing;

  const bundle = createTableToken();
  table.tokenHash = bundle.tokenHash;
  table.tokenCipher = bundle.tokenCipher;
  table.lastTokenRotatedAt = new Date();
  await table.save();
  return bundle.token;
}

const findTableForRequest = async (req: Request) =>
  Table.findOne({ _id: req.params.id, ...(await branchScope(req)) });

// @desc    List tables for the selected branch
// @route   GET /api/admin/tables
// @access  Private
export const getTables = async (req: Request, res: Response) => {
  try {
    const tables = await Table.find(await branchScope(req)).sort({ tableNumber: 1 });
    res.status(200).json({ success: true, data: tables.map(serializeTable) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get a table
// @route   GET /api/admin/tables/:id
// @access  Private
export const getTable = async (req: Request, res: Response) => {
  try {
    const table = await findTableForRequest(req);
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, data: serializeTable(table) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a table (generates a QR token)
// @route   POST /api/admin/tables
// @access  Private
export const createTable = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    if (await Table.exists({ branchId: req.branchId, tableNumber: req.body.tableNumber })) {
      return res.status(409).json({ success: false, message: 'Table number already exists' });
    }

    const token = createTableToken();
    const table = await Table.create({
      branchId: req.branchId,
      tableNumber: req.body.tableNumber,
      label: req.body.label?.trim() || undefined,
      capacity: req.body.capacity ?? 4,
      isActive: req.body.isActive ?? true,
      tokenHash: token.tokenHash,
      tokenCipher: token.tokenCipher,
      lastTokenRotatedAt: new Date(),
    });

    res.status(201).json({ success: true, data: serializeTable(table) });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'Table number already exists' });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Batch create tables (each with a QR token)
// @route   POST /api/admin/tables/batch
// @access  Private
export const createBatchTables = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    const start = Number(req.body.startingNumber) || 1;
    const total = Math.min(Math.max(Number(req.body.count) || 1, 1), 100);
    const seats = Number(req.body.capacity) || 4;
    const requestedNumbers = Array.from({ length: total }, (_, i) => start + i);

    const existing = await Table.find({
      branchId: req.branchId,
      tableNumber: { $in: requestedNumbers },
    }).select('tableNumber');
    const existingNumbers = new Set(existing.map((t: any) => t.tableNumber));

    const now = new Date();
    const toCreate = requestedNumbers
      .filter((n) => !existingNumbers.has(n))
      .map((tableNumber) => {
        const token = createTableToken();
        return {
          branchId: req.branchId,
          tableNumber,
          capacity: seats,
          isActive: true,
          tokenHash: token.tokenHash,
          tokenCipher: token.tokenCipher,
          lastTokenRotatedAt: now,
        };
      });

    if (toCreate.length === 0) {
      return res.status(409).json({
        success: false,
        message: 'All those table numbers already exist',
        data: { created: [], skipped: requestedNumbers },
      });
    }

    const created = await Table.insertMany(toCreate);

    res.status(201).json({
      success: true,
      data: {
        created: created.map(serializeTable),
        skipped: requestedNumbers.filter((n) => existingNumbers.has(n)),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a table
// @route   PUT /api/admin/tables/:id
// @access  Private
export const updateTable = async (req: Request, res: Response) => {
  try {
    const payload: Record<string, unknown> = {};
    if (req.body.tableNumber !== undefined) payload.tableNumber = req.body.tableNumber;
    if (req.body.label !== undefined) payload.label = req.body.label?.trim() || undefined;
    if (req.body.capacity !== undefined) payload.capacity = req.body.capacity;
    if (req.body.isActive !== undefined) payload.isActive = req.body.isActive;

    const table = await Table.findOneAndUpdate(
      { _id: req.params.id, ...(await branchScope(req)) },
      payload,
      { returnDocument: 'after', runValidators: true }
    );
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, data: serializeTable(table) });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'Table number already exists' });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete a table
// @route   DELETE /api/admin/tables/:id
// @access  Private
export const deleteTable = async (req: Request, res: Response) => {
  try {
    const table = await Table.findOneAndDelete({
      _id: req.params.id,
      ...(await branchScope(req)),
    });
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, data: {} });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Rotate a table's QR token (invalidates previously printed QR)
// @route   POST /api/admin/tables/:id/rotate-token
// @access  Private
export const rotateTableToken = async (req: Request, res: Response) => {
  try {
    const table: any = await findTableForRequest(req);
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    const bundle = createTableToken();
    table.tokenHash = bundle.tokenHash;
    table.tokenCipher = bundle.tokenCipher;
    table.lastTokenRotatedAt = new Date();
    await table.save();

    res.status(200).json({ success: true, data: serializeTable(table) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    QR code PNG for one table
// @route   GET /api/admin/tables/:id/qr
// @access  Private
export const getTableQrPng = async (req: Request, res: Response) => {
  try {
    const table: any = await findTableForRequest(req);
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    const branch = await Branch.findById(table.branchId).select('slug').lean();
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const token = await ensureTableToken(table);
    const url = buildTableUrl(branch.slug, token);
    const buffer = await QRCode.toBuffer(url, {
      type: 'png',
      width: 512,
      margin: 1,
      errorCorrectionLevel: 'M',
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="table-${table.tableNumber}-qr.png"`
    );
    res.status(200).send(buffer);
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Printable QR sheet data for all tables in the selected branch
// @route   GET /api/admin/tables/qr-sheet
// @access  Private
export const getTableQrSheet = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    const branch = await Branch.findById(req.branchId)
      .select('name nameAm nameOm slug')
      .lean();
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const tables: any[] = await Table.find({ branchId: req.branchId }).sort({
      tableNumber: 1,
    });

    const items = await Promise.all(
      tables.map(async (table) => {
        const token = await ensureTableToken(table);
        const url = buildTableUrl((branch as any).slug, token);
        const qrDataUrl = await QRCode.toDataURL(url, {
          width: 360,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
        return {
          id: table._id,
          tableNumber: table.tableNumber,
          label: table.label,
          capacity: table.capacity ?? 4,
          isActive: table.isActive,
          url,
          qrDataUrl,
        };
      })
    );

    res.status(200).json({
      success: true,
      data: {
        branch: {
          id: (branch as any)._id,
          name: (branch as any).name,
          nameAm: (branch as any).nameAm,
          slug: (branch as any).slug,
        },
        generatedAt: new Date().toISOString(),
        tables: items,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
