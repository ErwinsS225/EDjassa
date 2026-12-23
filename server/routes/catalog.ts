import express from 'express';
import { z } from 'zod';
import type { StockStatus } from '../../shared/types.ts';
import { generateId, loadState, withTransaction } from '../store.ts';
import { detectDuplicates } from '../engine.ts';
import { pushAudit } from '../lib/audit.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { catalogExtrasRouter } from './catalogExtras.ts';

export const catalogRouter = express.Router();
catalogRouter.use('/', catalogExtrasRouter);

catalogRouter.post('/categories', requirePermission('catalog'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    description: z.string().max(240).optional().default(''),
    defaultMarginPct: z.coerce.number().int().min(5).max(80).default(35),
    stockValidityHours: z.coerce.number().int().min(1).max(720).default(24),
    requiresComplianceCheck: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Catégorie invalide.' });
    return;
  }
  const cat = await withTransaction((state) => {
    const slug = parsed.data.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const entry = {
      id: generateId('cat'),
      name: parsed.data.name.trim(),
      slug,
      description: parsed.data.description.trim(),
      defaultMarginPct: parsed.data.defaultMarginPct,
      stockValidityHours: parsed.data.stockValidityHours,
      requiresComplianceCheck: parsed.data.requiresComplianceCheck,
      isActive: true,
      parentId: null,
      createdAt: new Date().toISOString(),
    };
    state.categories.push(entry);
    pushAudit(state, 'CATEGORY_CREATED', 'CATEGORY', entry.id, `Création catégorie ${entry.name}.`, null, null, {
      name: req.auth!.displayName,
      role: req.auth!.effectiveRole,
    });
    return entry;
  });
  res.status(201).json(cat);
});

catalogRouter.patch('/categories/:id', requirePermission('catalog'), async (req, res) => {
  try {
    const updated = await withTransaction((state) => {
      const cat = state.categories.find((c) => c.id === req.params.id);
      if (!cat) throw Object.assign(new Error('Catégorie introuvable.'), { status: 404 });
      if (typeof req.body.isActive === 'boolean') cat.isActive = req.body.isActive;
      if (typeof req.body.name === 'string' && req.body.name.trim().length >= 2) cat.name = req.body.name.trim();
      if (typeof req.body.defaultMarginPct === 'number') cat.defaultMarginPct = Math.round(req.body.defaultMarginPct);
      if (typeof req.body.stockValidityHours === 'number') cat.stockValidityHours = Math.round(req.body.stockValidityHours);
      pushAudit(state, 'CATEGORY_UPDATED', 'CATEGORY', cat.id, `Modification catégorie ${cat.name}.`, null, null, {
        name: req.auth!.displayName,
        role: req.auth!.effectiveRole,
      });
      return cat;
    });
    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

catalogRouter.post('/catalog/check-duplicates', requireAuth, (req, res) => {
  const state = loadState();
  const matches = detectDuplicates(
    {
      name: String(req.body.name || ''),
      brand: String(req.body.brand || ''),
      sku: String(req.body.sku || ''),
      categoryId: String(req.body.categoryId || ''),
      barcode: String(req.body.barcode || ''),
      excludeProductId: req.body.excludeProductId ? String(req.body.excludeProductId) : undefined,
    },
    state
  );
  res.json({ matches });
});

catalogRouter.post('/products', requirePermission('catalog'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(3).max(160),
    sku: z.string().min(2).max(40).optional(),
    description: z.string().max(1000).optional().default(''),
    categoryId: z.string().min(1),
    brand: z.string().max(80).optional().default('Générique'),
    barcode: z.string().max(60).optional().default(''),
    publicPriceXof: z.coerce.number().int().min(100),
    compareAtPriceXof: z.coerce.number().int().min(100).nullable().optional().default(null),
    publicationStatus: z.enum(['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'SUSPENDED']).optional().default('DRAFT'),
    variantLabel: z.string().max(80).optional().default('Standard'),
    imageAuthorized: z.boolean().optional().default(false),
    imageSource: z.string().max(120).optional().default(''),
    initialOffer: z
      .object({
        supplierId: z.string().min(1),
        supplierReference: z.string().max(60).optional().default(''),
        purchasePriceXof: z.coerce.number().int().min(100),
        declaredQty: z.coerce.number().int().min(0),
        verifiedNow: z.boolean().optional().default(false),
        priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(1),
        preparationDelayHours: z.coerce.number().int().min(1).max(168).optional().default(3),
      })
      .optional(),
    cosmeticCompliance: z
      .object({
        originCountry: z.string().max(80),
        batchNumber: z.string().max(60),
        expiryDate: z.string().max(30),
        ingredientsSummary: z.string().max(400),
        verifiedByAdmin: z.boolean(),
      })
      .nullable()
      .optional()
      .default(null),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Fiche produit invalide.', details: parsed.error.flatten() });
    return;
  }

  try {
    const result = await withTransaction((state) => {
      const d = parsed.data;
      const category = state.categories.find((c) => c.id === d.categoryId);
      if (!category) throw Object.assign(new Error('Catégorie introuvable.'), { status: 400 });

      let finalStatus = d.publicationStatus;
      if (category.requiresComplianceCheck && finalStatus === 'PUBLISHED' && !d.cosmeticCompliance?.verifiedByAdmin) {
        finalStatus = 'PENDING_REVIEW';
      }
      if (d.initialOffer) {
        const sup = state.suppliers.find((s) => s.id === d.initialOffer!.supplierId);
        if (!sup) throw Object.assign(new Error('Fournisseur initial introuvable.'), { status: 400 });
        if (sup.status !== 'ACTIVE' && finalStatus === 'PUBLISHED') {
          finalStatus = 'PENDING_REVIEW';
        }
      }

      const now = new Date().toISOString();
      const autoSku =
        d.sku?.trim() || `${category.slug.slice(0, 3).toUpperCase()}-${String(state.products.length + 1).padStart(3, '0')}`;
      if (!Array.isArray(state.brands)) state.brands = [];
      const brandName = d.brand.trim() || 'Générique';
      const brandSlug = brandName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'generique';
      let brandRecord = state.brands.find((b) => b.slug === brandSlug);
      if (!brandRecord) {
        brandRecord = {
          id: generateId('brd'),
          name: brandName,
          slug: brandSlug,
          description: '',
          country: '',
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
        state.brands.push(brandRecord);
      }
      const product = {
        id: generateId('prod'),
        sku: autoSku,
        name: d.name.trim(),
        slug: d.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
        description: d.description.trim(),
        categoryId: d.categoryId,
        brandId: brandRecord.id,
        brand: brandRecord.name,
        barcode: d.barcode.trim(),
        condition: 'NEW' as const,
        specifications: {},
        variants: [{ id: generateId('var'), label: d.variantLabel || 'Standard', skuSuffix: 'STD' }],
        publicPriceXof: Math.round(d.publicPriceXof),
        compareAtPriceXof: d.compareAtPriceXof ? Math.round(d.compareAtPriceXof) : null,
        publicationStatus: finalStatus,
        featured: false,
        imageUrl: null,
        imageAuthorized: d.imageAuthorized,
        imageSource: d.imageSource.trim() || 'Saisie back-office',
        cosmeticCompliance: d.cosmeticCompliance
          ? { ...d.cosmeticCompliance, verifiedAt: d.cosmeticCompliance.verifiedByAdmin ? now : null }
          : null,
        createdAt: now,
        updatedAt: now,
      };
      state.products.unshift(product);

      let createdOffer = null;
      if (d.initialOffer) {
        const sup = state.suppliers.find((s) => s.id === d.initialOffer!.supplierId)!;
        const verifiedQty = d.initialOffer.verifiedNow ? d.initialOffer.declaredQty : 0;
        const stockStatus: StockStatus =
          d.initialOffer.declaredQty === 0
            ? 'OUT_OF_STOCK'
            : !d.initialOffer.verifiedNow
              ? 'TO_CONFIRM'
              : d.initialOffer.declaredQty <= 5
                ? 'LOW_STOCK'
                : 'AVAILABLE';
        createdOffer = {
          id: generateId('off'),
          supplierId: sup.id,
          productId: product.id,
          supplierReference: d.initialOffer.supplierReference.trim() || `${sup.code}-${product.sku}`,
          purchasePriceXof: Math.round(d.initialOffer.purchasePriceXof),
          suggestedRetailPriceXof: product.publicPriceXof,
          declaredQty: d.initialOffer.declaredQty,
          verifiedQty,
          reservedQty: 0,
          stockStatus: (sup.status === 'ACTIVE' ? stockStatus : 'PAUSED') as StockStatus,
          preparationDelayHours: d.initialOffer.preparationDelayHours,
          deliveryCoverage: [sup.commune, 'Plateau', 'Cocody'],
          priority: d.initialOffer.priority,
          isActive: sup.status === 'ACTIVE',
          lastStockCheckAt: now,
          lastStockCheckSource: (d.initialOffer.verifiedNow ? 'PHONE' : 'WHATSAPP') as 'PHONE' | 'WHATSAPP',
          lastUpdatedBy: req.auth!.displayName,
          variantNotes: d.variantLabel || 'Standard',
          createdAt: now,
          updatedAt: now,
        };
        state.offers.unshift(createdOffer);
      }

      pushAudit(
        state,
        'PRODUCT_CREATED',
        'PRODUCT',
        product.id,
        `Création fiche centralisée ${product.name} (${product.sku}) — Prix public ${product.publicPriceXof} FCFA.`,
        null,
        product.publicationStatus,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return { product, offer: createdOffer };
    });
    res.status(201).json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

catalogRouter.patch('/products/:id', requirePermission('catalog'), async (req, res) => {
  try {
    const updated = await withTransaction((state) => {
      const prod = state.products.find((p) => p.id === req.params.id);
      if (!prod) throw Object.assign(new Error('Produit introuvable.'), { status: 404 });
      const prevPrice = prod.publicPriceXof;
      if (typeof req.body.publicPriceXof === 'number' && req.body.publicPriceXof >= 100) {
        prod.publicPriceXof = Math.round(req.body.publicPriceXof);
      }
      if (typeof req.body.publicationStatus === 'string') {
        const nextStatus = req.body.publicationStatus as typeof prod.publicationStatus;
        if (nextStatus === 'PUBLISHED') {
          const activeValidOffer = state.offers.some((o) => {
            if (o.productId !== prod.id || !o.isActive) return false;
            const sup = state.suppliers.find((s) => s.id === o.supplierId);
            return sup?.status === 'ACTIVE';
          });
          if (!activeValidOffer) {
            throw Object.assign(new Error('Impossible de publier : aucune offre liée à un fournisseur ACTIF.'), {
              status: 400,
            });
          }
          const cat = state.categories.find((c) => c.id === prod.categoryId);
          if (cat?.requiresComplianceCheck && !prod.cosmeticCompliance?.verifiedByAdmin) {
            throw Object.assign(
              new Error('Impossible de publier : conformité cosmétique (lot/péremption) non vérifiée.'),
              { status: 400 }
            );
          }
        }
        prod.publicationStatus = nextStatus;
      }
      if (typeof req.body.featured === 'boolean') prod.featured = req.body.featured;
      if (typeof req.body.description === 'string') prod.description = req.body.description.trim();
      if (typeof req.body.imageAuthorized === 'boolean') prod.imageAuthorized = req.body.imageAuthorized;
      if (typeof req.body.imageSource === 'string') prod.imageSource = req.body.imageSource.trim();
      if (typeof req.body.brandId === 'string') {
        const b = (state.brands || []).find((br) => br.id === req.body.brandId);
        if (b) {
          prod.brandId = b.id;
          prod.brand = b.name;
        }
      }
      if (typeof req.body.verifyCompliance === 'boolean' && prod.cosmeticCompliance) {
        prod.cosmeticCompliance.verifiedByAdmin = req.body.verifyCompliance;
        prod.cosmeticCompliance.verifiedAt = req.body.verifyCompliance ? new Date().toISOString() : null;
      }
      if (req.body.cosmeticCompliance && typeof req.body.cosmeticCompliance === 'object') {
        const cc = req.body.cosmeticCompliance as Record<string, unknown>;
        prod.cosmeticCompliance = {
          originCountry: String(cc.originCountry ?? prod.cosmeticCompliance?.originCountry ?? ''),
          batchNumber: String(cc.batchNumber ?? prod.cosmeticCompliance?.batchNumber ?? ''),
          expiryDate: String(cc.expiryDate ?? prod.cosmeticCompliance?.expiryDate ?? ''),
          ingredientsSummary: String(cc.ingredientsSummary ?? prod.cosmeticCompliance?.ingredientsSummary ?? ''),
          verifiedByAdmin: typeof cc.verifiedByAdmin === 'boolean'
            ? cc.verifiedByAdmin
            : (prod.cosmeticCompliance?.verifiedByAdmin ?? false),
          verifiedAt: typeof cc.verifiedByAdmin === 'boolean' && cc.verifiedByAdmin
            ? new Date().toISOString()
            : (prod.cosmeticCompliance?.verifiedAt ?? null),
        };
      }
      prod.updatedAt = new Date().toISOString();
      pushAudit(
        state,
        'PRODUCT_UPDATED',
        'PRODUCT',
        prod.id,
        `Mise à jour ${prod.name} (prix/statut).`,
        `${prevPrice} FCFA`,
        `${prod.publicPriceXof} FCFA · ${prod.publicationStatus}`,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return prod;
    });
    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

catalogRouter.post('/offers', requirePermission('catalog'), async (req, res) => {
  const schema = z.object({
    supplierId: z.string().min(1),
    productId: z.string().min(1),
    supplierReference: z.string().max(60).optional().default(''),
    purchasePriceXof: z.coerce.number().int().min(100),
    declaredQty: z.coerce.number().int().min(0),
    verifiedNow: z.boolean().optional().default(false),
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
    preparationDelayHours: z.coerce.number().int().min(1).max(168).default(3),
    deliveryCoverage: z.array(z.string()).default(['Plateau', 'Cocody']),
    variantNotes: z.string().max(200).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Offre fournisseur invalide.' });
    return;
  }
  try {
    const offer = await withTransaction((state) => {
      const d = parsed.data;
      const supplier = state.suppliers.find((s) => s.id === d.supplierId);
      const product = state.products.find((p) => p.id === d.productId);
      if (!supplier || !product) throw Object.assign(new Error('Fournisseur ou produit introuvable.'), { status: 404 });
      if (state.offers.some((o) => o.supplierId === d.supplierId && o.productId === d.productId)) {
        throw Object.assign(new Error('Ce fournisseur propose déjà une offre pour ce produit centralisé.'), {
          status: 409,
        });
      }
      const now = new Date().toISOString();
      const verifiedQty = d.verifiedNow ? d.declaredQty : 0;
      const stockStatus: StockStatus =
        supplier.status !== 'ACTIVE'
          ? 'PAUSED'
          : d.declaredQty === 0
            ? 'OUT_OF_STOCK'
            : !d.verifiedNow
              ? 'TO_CONFIRM'
              : d.declaredQty <= 5
                ? 'LOW_STOCK'
                : 'AVAILABLE';
      const entry = {
        id: generateId('off'),
        supplierId: d.supplierId,
        productId: d.productId,
        supplierReference: d.supplierReference.trim() || `${supplier.code}-${product.sku}`,
        purchasePriceXof: Math.round(d.purchasePriceXof),
        suggestedRetailPriceXof: product.publicPriceXof,
        declaredQty: d.declaredQty,
        verifiedQty,
        reservedQty: 0,
        stockStatus,
        preparationDelayHours: d.preparationDelayHours,
        deliveryCoverage: d.deliveryCoverage.length > 0 ? d.deliveryCoverage : [supplier.commune],
        priority: d.priority,
        isActive: supplier.status === 'ACTIVE',
        lastStockCheckAt: now,
        lastStockCheckSource: (d.verifiedNow ? 'PHONE' : 'WHATSAPP') as 'PHONE' | 'WHATSAPP',
        lastUpdatedBy: req.auth!.displayName,
        variantNotes: d.variantNotes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      state.offers.unshift(entry);
      pushAudit(
        state,
        'OFFER_ATTACHED',
        'OFFER',
        entry.id,
        `Offre ${supplier.businessName} rattachée à ${product.name} (PA privé : ${entry.purchasePriceXof} FCFA).`,
        null,
        `P${entry.priority} · ${entry.stockStatus}`,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return entry;
    });
    res.status(201).json(offer);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

catalogRouter.post('/offers/:id/check-stock', requirePermission('inventory'), async (req, res) => {
  const schema = z.object({
    declaredQty: z.coerce.number().int().min(0),
    verifiedQty: z.coerce.number().int().min(0).optional(),
    source: z.enum(['PHONE', 'WHATSAPP', 'PORTAL', 'IN_PERSON']).default('PHONE'),
    note: z.string().max(240).optional().default(''),
    purchasePriceXof: z.coerce.number().int().min(100).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres de vérification invalides.' });
    return;
  }
  try {
    const updated = await withTransaction((state) => {
      const offer = state.offers.find((o) => o.id === req.params.id);
      if (!offer) throw Object.assign(new Error('Offre introuvable.'), { status: 404 });
      const prevDeclared = offer.declaredQty;
      const prevVerified = offer.verifiedQty;
      const nextDeclared = parsed.data.declaredQty;
      const nextVerified = parsed.data.verifiedQty ?? nextDeclared;

      offer.declaredQty = nextDeclared;
      offer.verifiedQty = Math.max(offer.reservedQty, nextVerified);
      if (parsed.data.purchasePriceXof) offer.purchasePriceXof = Math.round(parsed.data.purchasePriceXof);

      const freeQty = offer.verifiedQty - offer.reservedQty;
      offer.stockStatus = freeQty <= 0 ? 'OUT_OF_STOCK' : freeQty <= 5 ? 'LOW_STOCK' : 'AVAILABLE';
      const now = new Date().toISOString();
      offer.lastStockCheckAt = now;
      offer.lastStockCheckSource = parsed.data.source;
      offer.lastUpdatedBy = req.auth!.displayName;
      offer.updatedAt = now;

      state.inventoryEvents.unshift({
        id: generateId('iev'),
        offerId: offer.id,
        supplierId: offer.supplierId,
        productId: offer.productId,
        type: freeQty <= 0 ? 'OUT_OF_STOCK' : 'CHECK_CONFIRMED',
        previousDeclaredQty: prevDeclared,
        newDeclaredQty: nextDeclared,
        previousVerifiedQty: prevVerified,
        newVerifiedQty: offer.verifiedQty,
        previousReservedQty: offer.reservedQty,
        newReservedQty: offer.reservedQty,
        source: parsed.data.source,
        actor: req.auth!.displayName,
        note: parsed.data.note || 'Stock vérifié auprès du fournisseur.',
        createdAt: now,
      });

      pushAudit(
        state,
        'STOCK_VERIFIED',
        'INVENTORY',
        offer.id,
        `Vérification stock (${parsed.data.source}) : ${offer.verifiedQty} vérifiés, ${offer.reservedQty} réservés.`,
        `vérifié:${prevVerified}`,
        `vérifié:${offer.verifiedQty} (${offer.stockStatus})`,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return offer;
    });
    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});
