import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

export interface ResetSummary {
  deletedCount: number;
  byCollection: Record<string, number>;
}

const BATCH_SIZE = 150;

async function deleteCollectionBatched(db: Firestore, colName: string): Promise<number> {
  let total = 0;
  // Loop bounded by a generous safety ceiling in case a doc resists deletion
  for (let round = 0; round < 50; round++) {
    const snap = await getDocs(query(collection(db, colName), limit(BATCH_SIZE)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    if (snap.size < BATCH_SIZE) break;
  }
  return total;
}

async function deleteOrdersWithChildren(db: Firestore): Promise<{
  orders: number;
  items: number;
  tracking: number;
}> {
  let orders = 0;
  let items = 0;
  let tracking = 0;

  for (let round = 0; round < 50; round++) {
    const snap = await getDocs(query(collection(db, 'orders'), limit(40)));
    if (snap.empty) break;

    for (const orderDoc of snap.docs) {
      const orderData = orderDoc.data() as { trackingKey?: string };

      // 1. Delete nested items subcollection first
      for (let iRound = 0; iRound < 20; iRound++) {
        const itemsSnap = await getDocs(
          query(collection(db, 'orders', orderDoc.id, 'items'), limit(BATCH_SIZE)),
        );
        if (itemsSnap.empty) break;
        const itemsBatch = writeBatch(db);
        itemsSnap.docs.forEach((it) => itemsBatch.delete(it.ref));
        await itemsBatch.commit();
        items += itemsSnap.size;
        if (itemsSnap.size < BATCH_SIZE) break;
      }

      // 2. Delete matching orderTracking lookup + parent order atomically
      const batch = writeBatch(db);
      if (typeof orderData.trackingKey === 'string' && /^[a-zA-Z0-9_\-]+$/.test(orderData.trackingKey)) {
        batch.delete(doc(db, 'orderTracking', orderData.trackingKey));
        tracking += 1;
      }
      batch.delete(orderDoc.ref);
      await batch.commit();
      orders += 1;
    }

    if (snap.size < 40) break;
  }

  return { orders, items, tracking };
}

/**
 * Clears test storefront, order, customer, coupon, banner, expense, and media documents
 * while preserving owner/admin accounts, invites, ownerSetup lock, and storeSettings/general.
 */
export async function resetStoreTestData(
  db: Firestore,
  options: { includeShipping?: boolean } = {},
): Promise<ResetSummary> {
  const byCollection: Record<string, number> = {};
  let deletedCount = 0;

  const orderCounts = await deleteOrdersWithChildren(db);
  byCollection.orders = orderCounts.orders;
  byCollection.orderItems = orderCounts.items;
  byCollection.orderTracking = orderCounts.tracking;
  deletedCount += orderCounts.orders + orderCounts.items + orderCounts.tracking;

  const collections = [
    'products',
    'inventory',
    'categories',
    'customers',
    'coupons',
    'banners',
    'expenses',
    'productMedia',
    ...(options.includeShipping ? ['shippingSettings'] : []),
  ];

  for (const colName of collections) {
    const count = await deleteCollectionBatched(db, colName);
    byCollection[colName] = count;
    deletedCount += count;
  }

  return { deletedCount, byCollection };
}
