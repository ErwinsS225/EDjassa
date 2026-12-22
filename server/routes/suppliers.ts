import express from 'express';
import { z } from 'zod';
import type { PaymentMethod, SupplierOperatingMode, SupplierStatus } from '../../shared/types.ts';
import { generateId, withTransaction } from '../store.ts';
import { pushAudit } from '../lib/audit.ts';
import { requirePermission } from '../middleware/auth.ts';

export const suppliersRouter = express.Router();

const supplierSchema = z.object({
  businessName: z.string().min(2).max(120),
  managerName: z.string().min(2).max(100),
  phonePrimary: z.string().min(8).max(30),
  phoneSecondary: z.string().max(30).optional().default(''),
  whatsappNumber: z.string().max(30).optional().default(''),
  address: z.string().min(3).max(200),
  commune: z.string().min(2).max(60),
  zone: z.string().max(80).optional().default(''),
  operatingMode: z.enum(['MANUAL', 'WHATSAPP_ASSISTED', 'DIGITAL_PORTAL']),
  status: z
    .enum(['PROSPECT', 'PENDING_VALIDATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'TERMINATED'])
    .optional(),
  categoryIds: z.array(z.string()).default([]),
  businessHours: z.string().max(100).optional().default('Lun–Sam 08:30–18:30'),
  preparationDelayHours: z.coerce.number().int().min(1).max(168).default(3),
  paymentMethods: z.array(z.enum(['COD', 'WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY'])).default(['COD']),
  paymentAccountRef: z.string().max(120).optional().default(''),
  commercialTerms: z.string().max(400).optional().default(''),
  hasContract: z.boolean().optional().default(false),
  stockValidityHours: z.coerce.number().int().min(1).max(720).nullable().optional().default(null),
});

suppliersRouter.post('/', requirePermission('suppliers'), async (req, res) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Données fournisseur invalides.', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const created = await withTransaction((state) => {
    const nextNum = state.suppliers.length + 1;
    const now = new Date().toISOString();
    const cleanWa = (d.whatsappNumber || d.phonePrimary).replace(/[^\d]/g, '');
    const supplier = {
      id: generateId('sup'),
      code: `FRN-${String(nextNum).padStart(3, '0')}`,
      businessName: d.businessName.trim(),
      managerName: d.managerName.trim(),
      phonePrimary: d.phonePrimary.trim(),
      phoneSecondary: d.phoneSecondary.trim(),
      whatsappNumber: cleanWa,
      address: d.address.trim(),
      commune: d.commune.trim(),
      zone: d.zone.trim() || d.commune.trim(),
      operatingMode: d.operatingMode as SupplierOperatingMode,
      status: (d.status || 'PENDING_VALIDATION') as SupplierStatus,
      categoryIds: d.categoryIds,
      businessHours: d.businessHours,
      preparationDelayHours: d.preparationDelayHours,
      paymentMethods: d.paymentMethods as PaymentMethod[],
      paymentAccountRef: d.paymentAccountRef.trim(),
      commercialTerms: d.commercialTerms.trim(),
      hasContract: d.hasContract,
      notes: [],
      stockValidityHours: d.stockValidityHours,
      createdAt: now,
      updatedAt: now,
    };
    state.suppliers.unshift(supplier);
    pushAudit(
      state,
      'SUPPLIER_CREATED',
      'SUPPLIER',
      supplier.id,
      `Création fournisseur ${supplier.businessName} (${supplier.operatingMode}, sans compte requis).`,
      null,
      supplier.status,
      { name: req.auth!.displayName, role: req.auth!.effectiveRole }
    );
    return supplier;
  });
  res.status(201).json(created);
});

suppliersRouter.patch('/:id', requirePermission('suppliers'), async (req, res) => {
  const { id } = req.params;
  const parsed = supplierSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Modification fournisseur invalide.', details: parsed.error.flatten() });
    return;
  }
  try {
    const updated = await withTransaction((state) => {
      const supplier = state.suppliers.find((s) => s.id === id);
      if (!supplier) throw Object.assign(new Error('Fournisseur introuvable.'), { status: 404 });
      const prevStatus = supplier.status;
      Object.assign(supplier, parsed.data, { updatedAt: new Date().toISOString() });
      if (parsed.data.whatsappNumber) {
        supplier.whatsappNumber = parsed.data.whatsappNumber.replace(/[^\d]/g, '');
      }
      if (supplier.status !== 'ACTIVE') {
        for (const offer of state.offers) {
          if (offer.supplierId === supplier.id && offer.isActive) {
            offer.isActive = false;
            offer.stockStatus = 'PAUSED';
            offer.updatedAt = new Date().toISOString();
          }
        }
      }
      pushAudit(
        state,
        'SUPPLIER_UPDATED',
        'SUPPLIER',
        supplier.id,
        `Mise à jour profil ${supplier.businessName}.`,
        prevStatus,
        supplier.status,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return supplier;
    });
    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

suppliersRouter.post('/:id/notes', requirePermission('suppliers'), async (req, res) => {
  const schema = z.object({
    content: z.string().min(2).max(500),
    channel: z.enum(['INTERNAL', 'PHONE', 'WHATSAPP', 'VISIT']).default('INTERNAL'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Note invalide.' });
    return;
  }
  try {
    const note = await withTransaction((state) => {
      const supplier = state.suppliers.find((s) => s.id === req.params.id);
      if (!supplier) throw Object.assign(new Error('Fournisseur introuvable.'), { status: 404 });
      const entry = {
        id: generateId('note'),
        author: req.auth!.displayName,
        role: req.auth!.effectiveRole,
        content: parsed.data.content.trim(),
        channel: parsed.data.channel,
        createdAt: new Date().toISOString(),
      };
      supplier.notes.unshift(entry);
      supplier.updatedAt = entry.createdAt;
      pushAudit(
        state,
        'SUPPLIER_NOTE_ADDED',
        'SUPPLIER',
        supplier.id,
        `Note (${entry.channel}) ajoutée sur ${supplier.businessName}.`,
        null,
        entry.channel,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return entry;
    });
    res.status(201).json(note);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});
