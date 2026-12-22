import fs from 'fs';
import path from 'path';
import { generateId, loadState } from '../store.ts';
import { isOrderOwnedBy } from './orders.ts';

const REVIEWS_FILE = path.resolve('data', 'reviews.json');

export interface ReviewRecord {
  id: string;
  productId: string;
  customerId: string;
  authorDisplayName: string;
  rating: number; // 1..5
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicReview {
  id: string;
  authorDisplayName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
  isMine: boolean;
}

export interface ProductReviewSummary {
  averageRating: number | null;
  reviewCount: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

function readAllReviews(): ReviewRecord[] {
  try {
    if (!fs.existsSync(REVIEWS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(REVIEWS_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as ReviewRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAllReviews(reviews: ReviewRecord[]): void {
  fs.mkdirSync(path.dirname(REVIEWS_FILE), { recursive: true });
  fs.writeFileSync(REVIEWS_FILE, JSON.stringify(reviews, null, 2), 'utf8');
}

export function formatAuthorDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Client vérifié';
  if (parts.length === 1) return parts[0];
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || '';
  return `${parts[0]} ${lastInitial}.`;
}

function computeSummaryFromList(list: ReviewRecord[]): ProductReviewSummary {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (list.length === 0) {
    return { averageRating: null, reviewCount: 0, distribution };
  }
  let sum = 0;
  for (const r of list) {
    const clamped = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    sum += clamped;
  }
  const averageRating = Math.round((sum / list.length) * 10) / 10;
  return { averageRating, reviewCount: list.length, distribution };
}

export function getAllProductReviewSummaries(): Map<string, { averageRating: number | null; reviewCount: number }> {
  const all = readAllReviews();
  const grouped = new Map<string, ReviewRecord[]>();
  for (const r of all) {
    const arr = grouped.get(r.productId) || [];
    arr.push(r);
    grouped.set(r.productId, arr);
  }
  const result = new Map<string, { averageRating: number | null; reviewCount: number }>();
  for (const [productId, list] of grouped.entries()) {
    const summary = computeSummaryFromList(list);
    result.set(productId, { averageRating: summary.averageRating, reviewCount: summary.reviewCount });
  }
  return result;
}

export function hasCustomerPurchasedProduct(customer: { id: string; email: string }, productId: string): boolean {
  const state = loadState();
  return state.orders.some(
    (order) =>
      order.overallStatus !== 'CANCELLED' &&
      isOrderOwnedBy(order, customer) &&
      order.items.some((item) => item.productId === productId)
  );
}

export function getProductReviewsPayload(productId: string, viewerCustomerId: string | null) {
  const list = readAllReviews()
    .filter((r) => r.productId === productId)
    .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());

  const summary = computeSummaryFromList(list);
  const publicReviews: PublicReview[] = list.map((r) => ({
    id: r.id,
    authorDisplayName: r.authorDisplayName,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    verifiedPurchase: r.verifiedPurchase,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    isMine: Boolean(viewerCustomerId && r.customerId === viewerCustomerId),
  }));

  const myReview = publicReviews.find((r) => r.isMine) || null;

  return {
    productId,
    averageRating: summary.averageRating,
    reviewCount: summary.reviewCount,
    distribution: summary.distribution,
    reviews: publicReviews,
    myReview,
  };
}

export function upsertCustomerReview(input: {
  productId: string;
  customerId: string;
  customerFullName: string;
  customerEmail: string;
  rating: number;
  title: string;
  comment: string;
}): { updated: boolean; payload: ReturnType<typeof getProductReviewsPayload> } {
  const all = readAllReviews();
  const now = new Date().toISOString();
  const verifiedPurchase = hasCustomerPurchasedProduct({ id: input.customerId, email: input.customerEmail }, input.productId);
  const authorDisplayName = formatAuthorDisplayName(input.customerFullName);

  const existingIdx = all.findIndex(
    (r) => r.productId === input.productId && r.customerId === input.customerId
  );

  let updated = false;
  if (existingIdx >= 0) {
    updated = true;
    all[existingIdx] = {
      ...all[existingIdx],
      authorDisplayName,
      rating: input.rating,
      title: input.title,
      comment: input.comment,
      verifiedPurchase: all[existingIdx].verifiedPurchase || verifiedPurchase,
      updatedAt: now,
    };
  } else {
    all.unshift({
      id: generateId('rev'),
      productId: input.productId,
      customerId: input.customerId,
      authorDisplayName,
      rating: input.rating,
      title: input.title,
      comment: input.comment,
      verifiedPurchase,
      createdAt: now,
      updatedAt: now,
    });
  }

  writeAllReviews(all);
  return {
    updated,
    payload: getProductReviewsPayload(input.productId, input.customerId),
  };
}

export function deleteCustomerReview(
  productId: string,
  customerId: string
): { deleted: boolean; payload: ReturnType<typeof getProductReviewsPayload> } {
  const all = readAllReviews();
  const filtered = all.filter((r) => !(r.productId === productId && r.customerId === customerId));
  const deleted = filtered.length !== all.length;
  if (deleted) {
    writeAllReviews(filtered);
  }
  return {
    deleted,
    payload: getProductReviewsPayload(productId, customerId),
  };
}
