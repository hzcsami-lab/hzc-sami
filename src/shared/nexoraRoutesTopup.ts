import type {
  TopupCategoryId,
  TopupOrderRecord,
  TopupOrderStatus,
  TopupPackageRecord,
  TopupPaymentVerificationLog,
} from '../types.ts';
import {
  isDuplicateBkashTrxId,
  isVerifiedOwnerAccount,
  sanitizeHttpUrl,
  toPublicTopupSupplierConfig,
  type DatabaseSchema,
  type StoredUser,
} from './nexoraCore.ts';
import {
  appendAuditLog,
  appendSecurityLog,
  authenticateRequest,
  createUserNotification,
  GLOBAL_RATE_LIMITER,
  jsonRes,
  newId,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';
import { BKASH_PERSONAL_NUMBER } from './storeCatalog.ts';
import { TOPUP_CATEGORIES } from './topupCatalog.ts';

function cryptoRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

const VALID_TOPUP_CATEGORIES: TopupCategoryId[] = [
  'weekly_monthly',
  'weekly_lite',
  'level_up_pass',
  'uid_topup',
  'unipin_voucher',
];

function appendTopupLog(
  db: DatabaseSchema,
  order: TopupOrderRecord,
  actor: StoredUser,
  action: TopupPaymentVerificationLog['action'],
  note: string
): void {
  if (!Array.isArray(db.topupPaymentLogs)) db.topupPaymentLogs = [];
  db.topupPaymentLogs.unshift({
    id: newId('tpl'),
    orderId: order.id,
    orderRef: order.orderRef,
    actorId: actor.id,
    actorUsername: actor.username,
    action,
    trxId: order.trxId,
    amountBdt: order.totalAmountBdt,
    note,
    timestamp: new Date().toISOString(),
  });
  if (db.topupPaymentLogs.length > 1000) {
    db.topupPaymentLogs.length = 1000;
  }
}

function resolveSupplierCredentials(db: DatabaseSchema, adapter: NexoraRuntimeAdapter) {
  const cfg = db.topupSupplierConfig;
  const apiKey = (adapter.getEnv('TOPUP_SUPPLIER_API_KEY') || cfg.apiKey || '').trim();
  const apiBaseUrl = (adapter.getEnv('TOPUP_SUPPLIER_API_URL') || cfg.apiBaseUrl || '').trim();
  const uidLookupUrl = (adapter.getEnv('TOPUP_UID_LOOKUP_URL') || cfg.uidLookupUrl || '').trim();
  const partnerId = (adapter.getEnv('TOPUP_SUPPLIER_PARTNER_ID') || cfg.partnerId || '').trim();
  return {
    enabled: Boolean(cfg.enabled || (apiKey && apiBaseUrl)),
    providerName: cfg.providerName || (apiBaseUrl ? 'Authorized Partner API' : ''),
    apiBaseUrl,
    uidLookupUrl,
    partnerId,
    apiKey,
    autoSubmitOnApproval: Boolean(cfg.autoSubmitOnApproval),
  };
}

async function performRealSupplierDispatch(
  order: TopupOrderRecord,
  creds: ReturnType<typeof resolveSupplierCredentials>
): Promise<
  | { ok: true; status: 'PROCESSING' | 'COMPLETED'; supplierOrderRef: string | null; voucherCode: string | null; message: string }
  | { ok: false; code: 'NOT_CONFIGURED' | 'SUPPLIER_ERROR'; message: string }
> {
  if (!creds.apiBaseUrl || !creds.apiKey) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      message:
        'Authorized Free Fire top-up supplier API credentials are not configured yet. Configure TOPUP_SUPPLIER_API_URL and TOPUP_SUPPLIER_API_KEY or complete the Supplier API settings in the Owner Top-Up Dashboard.',
    };
  }

  try {
    const endpoint = `${creds.apiBaseUrl.replace(/\/+$/, '')}/orders`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.apiKey}`,
        ...(creds.partnerId ? { 'X-Partner-Id': creds.partnerId } : {}),
      },
      body: JSON.stringify({
        orderRef: order.orderRef,
        packageId: order.packageId,
        packageName: order.packageName,
        category: order.category,
        playerUid: order.playerUid,
        quantity: order.quantity,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        code: 'SUPPLIER_ERROR',
        message: String(data.error || data.message || `Supplier API returned HTTP ${res.status}.`),
      };
    }

    const remoteStatus = String(data.status || '').toUpperCase();
    const isCompleted = remoteStatus === 'COMPLETED' || remoteStatus === 'DELIVERED' || remoteStatus === 'SUCCESS';
    return {
      ok: true,
      status: isCompleted ? 'COMPLETED' : 'PROCESSING',
      supplierOrderRef: data.supplierOrderRef ? String(data.supplierOrderRef) : data.orderId ? String(data.orderId) : null,
      voucherCode: data.voucherCode ? String(data.voucherCode) : data.pin ? String(data.pin) : null,
      message: String(data.message || (isCompleted ? 'Delivered via supplier API.' : 'Dispatched to supplier queue.')),
    };
  } catch (err) {
    return {
      ok: false,
      code: 'SUPPLIER_ERROR',
      message: err instanceof Error ? err.message : 'Network error contacting supplier API.',
    };
  }
}

export async function handleTopupRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { method, pathname } = req;
  if (!pathname.startsWith('/api/topup') && !pathname.startsWith('/api/owner/topup')) {
    return null;
  }

  const db = adapter.getDb();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  const auth = await authenticateRequest(req, adapter);
  if (!auth) return jsonRes(401, { error: 'Authentication required.' });
  const currentUser = auth.user;
  if (currentUser.isSuspended) {
    return jsonRes(403, { error: 'Account is suspended.' });
  }

  const isOwner = isVerifiedOwnerAccount(db, currentUser);
  const isStaff = isOwner || currentUser.platformRole === 'moderator';

  // =========================================================================
  // USER ROUTES: CATALOG, UID CHECK, ORDERS, MANUAL bKash SUBMISSION
  // =========================================================================

  if (pathname === '/api/topup/catalog' && method === 'GET') {
    const creds = resolveSupplierCredentials(db, adapter);
    const activePackages = (db.topupPackages || [])
      .filter((p) => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return jsonRes(200, {
      categories: TOPUP_CATEGORIES,
      packages: activePackages,
      bkashNumber: BKASH_PERSONAL_NUMBER,
      supplierReady: Boolean(creds.enabled && creds.apiBaseUrl && creds.apiKey),
      uidLookupReady: Boolean(creds.uidLookupUrl && creds.apiKey),
    });
  }

  if (pathname === '/api/topup/uid-check' && method === 'POST') {
    const rate = GLOBAL_RATE_LIMITER.check(`topup_uid:${currentUser.id}`, 25, 60_000);
    if (!rate.allowed) {
      return jsonRes(429, { error: `Too many UID checks. Wait ${rate.retryAfterSec}s.` });
    }

    const uid = String(body.uid || '').trim();
    if (!/^\d{5,15}$/.test(uid)) {
      return jsonRes(400, {
        error: 'Enter a valid Free Fire Player UID (5 to 15 numeric digits).',
      });
    }

    const creds = resolveSupplierCredentials(db, adapter);
    if (!creds.uidLookupUrl || !creds.apiKey) {
      return jsonRes(200, {
        uid,
        validFormat: true,
        verified: false,
        playerName: null,
        source: 'format_only',
        message:
          'UID format is valid (5–15 digits). Live in-game nickname verification requires an authorized Free Fire UID Lookup API key, which is not configured yet — please double-check your UID digits carefully before paying.',
      });
    }

    try {
      const lookupRes = await fetch(
        `${creds.uidLookupUrl.replace(/\/+$/, '')}?uid=${encodeURIComponent(uid)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${creds.apiKey}`,
            ...(creds.partnerId ? { 'X-Partner-Id': creds.partnerId } : {}),
          },
        }
      );
      if (!lookupRes.ok) {
        return jsonRes(502, {
          uid,
          validFormat: true,
          verified: false,
          playerName: null,
          source: 'supplier_error',
          error: `UID lookup provider returned HTTP ${lookupRes.status}. Verify UID manually before ordering.`,
        });
      }
      const data = (await lookupRes.json().catch(() => ({}))) as Record<string, unknown>;
      const nickname = data.playerName ? String(data.playerName) : data.nickname ? String(data.nickname) : null;
      return jsonRes(200, {
        uid,
        validFormat: true,
        verified: Boolean(nickname),
        playerName: nickname,
        source: nickname ? 'supplier_api' : 'format_only',
        message: nickname ? `Verified player nickname: ${nickname}` : 'Player name unavailable from lookup provider.',
      });
    } catch {
      return jsonRes(502, {
        uid,
        validFormat: true,
        verified: false,
        playerName: null,
        source: 'supplier_error',
        error: 'Unable to reach authorized UID lookup API.',
      });
    }
  }

  if (pathname === '/api/topup/orders' && method === 'GET') {
    const orders = (db.topupOrders || []).filter((o) => o.userId === currentUser.id);
    return jsonRes(200, {
      orders,
      bkashNumber: BKASH_PERSONAL_NUMBER,
    });
  }

  if (pathname === '/api/topup/orders' && method === 'POST') {
    const rate = GLOBAL_RATE_LIMITER.check(`topup_order:${currentUser.id}`, 12, 60_000);
    if (!rate.allowed) {
      return jsonRes(429, { error: `Too many order requests. Try again in ${rate.retryAfterSec}s.` });
    }

    const packageId = String(body.packageId || '').trim();
    const pkg = (db.topupPackages || []).find((p) => p.id === packageId && p.active);
    if (!pkg) {
      return jsonRes(404, { error: 'Selected top-up package is unavailable or inactive.' });
    }

    const rawQty = Number(body.quantity ?? 1);
    const maxQty = pkg.allowQuantity ? Math.max(1, Math.min(20, pkg.maxQuantity || 10)) : 1;
    const quantity = Number.isInteger(rawQty) ? rawQty : Math.floor(rawQty);
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > maxQty) {
      return jsonRes(400, { error: `Quantity must be between 1 and ${maxQty} for ${pkg.name}.` });
    }

    let playerUid: string | null = null;
    if (pkg.requiresUid) {
      const uidInput = String(body.playerUid || '').trim();
      if (!/^\d{5,15}$/.test(uidInput)) {
        return jsonRes(400, {
          error: 'Enter a valid Free Fire Player UID (5 to 15 numeric digits). Never enter your account password.',
        });
      }
      if (body.confirmUid !== true) {
        return jsonRes(400, {
          error: 'Please tick the UID confirmation box to verify your Player UID before creating the order.',
        });
      }
      playerUid = uidInput;
    }

    // Server-authoritative calculation ONLY (ignores any client-submitted prices or totals)
    const unitPriceBdt = pkg.priceBdt;
    const totalAmountBdt = unitPriceBdt * quantity;
    const verifiedPlayerName =
      typeof body.verifiedPlayerName === 'string' && body.uidVerificationSource === 'supplier_api'
        ? body.verifiedPlayerName.trim().slice(0, 60)
        : null;

    const now = new Date().toISOString();
    const orderRef = `NXT-${Math.floor(100000 + cryptoRandomInt(900000))}`;
    const order: TopupOrderRecord = {
      id: newId('tto'),
      orderRef,
      userId: currentUser.id,
      username: currentUser.username,
      packageId: pkg.id,
      packageName: pkg.name,
      category: pkg.category,
      unitPriceBdt,
      quantity,
      totalAmountBdt,
      playerUid,
      verifiedPlayerName,
      uidVerificationSource: verifiedPlayerName ? 'supplier_api' : 'unverified',
      paymentMethod: 'bkash_manual',
      bkashReceiverNumber: BKASH_PERSONAL_NUMBER,
      senderNumber: null,
      trxId: null,
      status: 'PENDING_PAYMENT',
      deliveryStatus: 'AWAITING_PAYMENT',
      supplierOrderRef: null,
      supplierVoucherCode: null,
      supplierError: null,
      attemptCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(db.topupOrders)) db.topupOrders = [];
    db.topupOrders.unshift(order);
    await adapter.saveDb(db);
    return jsonRes(201, { order });
  }

  const orderSubmitMatch = pathname.match(/^\/api\/topup\/orders\/([^/]+)\/submit-bkash$/);
  if (orderSubmitMatch && method === 'POST') {
    const orderId = orderSubmitMatch[1];
    const order = (db.topupOrders || []).find((o) => o.id === orderId && o.userId === currentUser.id);
    if (!order) return jsonRes(404, { error: 'Top-up order not found.' });
    if (order.status !== 'PENDING_PAYMENT') {
      return jsonRes(409, {
        error: `Payment proof cannot be submitted when order status is ${order.status}.`,
      });
    }

    const senderNumber = String(body.senderNumber || '').replace(/\s+/g, '').trim();
    const trxId = String(body.trxId || '').trim().toUpperCase();
    const paymentNotes = String(body.notes || '').trim().slice(0, 200);

    if (!/^(\+?88)?01[3-9]\d{8}$/.test(senderNumber)) {
      return jsonRes(400, { error: 'Enter a valid Bangladesh bKash sender number (e.g., 01XXXXXXXXX).' });
    }
    if (!/^[A-Z0-9]{8,14}$/.test(trxId)) {
      return jsonRes(400, { error: 'Enter a valid bKash Transaction ID (TrxID, 8–14 alphanumeric characters).' });
    }
    if (isDuplicateBkashTrxId(db, trxId)) {
      return jsonRes(409, { error: 'This bKash Transaction ID has already been used or submitted.' });
    }

    const now = new Date().toISOString();
    order.senderNumber = senderNumber;
    order.trxId = trxId;
    order.paymentNotes = paymentNotes || null;
    order.status = 'PAYMENT_SUBMITTED';
    order.deliveryStatus = 'PENDING_VERIFICATION';
    order.updatedAt = now;

    appendTopupLog(
      db,
      order,
      currentUser,
      'PAYMENT_SUBMITTED',
      `Sender ${senderNumber} submitted bKash TrxID ${trxId} for ৳${order.totalAmountBdt}.`
    );
    appendSecurityLog(
      db,
      'topup.payment_submitted',
      'info',
      `${currentUser.username} submitted bKash TrxID ${trxId} (৳${order.totalAmountBdt}) for ${order.orderRef} (${order.packageName})`,
      currentUser,
      req.ip
    );

    const ownerAndModIds = db.users
      .filter((u) => isVerifiedOwnerAccount(db, u) || u.platformRole === 'moderator')
      .map((u) => u.id);
    if (ownerAndModIds.length > 0) {
      createUserNotification(db, adapter, ownerAndModIds, {
        kind: 'system',
        title: `New Top-Up bKash Submission (${order.orderRef})`,
        body: `${currentUser.username} submitted ৳${order.totalAmountBdt} · TrxID ${trxId} for ${order.packageName}.`,
        linkSpace: 'owner',
        linkTargetId: 'topup',
      });
    }

    await adapter.saveDb(db);
    return jsonRes(200, { order });
  }

  const singleOrderMatch = pathname.match(/^\/api\/topup\/orders\/([^/]+)$/);
  if (singleOrderMatch && method === 'GET') {
    const order = (db.topupOrders || []).find(
      (o) => o.id === singleOrderMatch[1] && (o.userId === currentUser.id || isStaff)
    );
    if (!order) return jsonRes(404, { error: 'Top-up order not found.' });
    return jsonRes(200, { order });
  }

  // =========================================================================
  // OWNER & STAFF MANAGEMENT ROUTES (/api/owner/topup/*)
  // =========================================================================

  if (pathname === '/api/owner/topup/overview' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const creds = resolveSupplierCredentials(db, adapter);
    const orders = db.topupOrders || [];
    const packages = [...(db.topupPackages || [])].sort((a, b) => a.sortOrder - b.sortOrder);

    const verifiedRevenueStatuses: TopupOrderStatus[] = ['PAYMENT_VERIFIED', 'PROCESSING', 'COMPLETED'];
    const confirmedRevenueBdt = orders
      .filter((o) => verifiedRevenueStatuses.includes(o.status))
      .reduce((acc, o) => acc + o.totalAmountBdt, 0);

    return jsonRes(200, {
      categories: TOPUP_CATEGORIES,
      packages,
      orders,
      logs: db.topupPaymentLogs || [],
      supplierConfig: toPublicTopupSupplierConfig(db.topupSupplierConfig, Boolean(creds.apiKey)),
      stats: {
        totalPackages: packages.length,
        activePackages: packages.filter((p) => p.active).length,
        totalOrders: orders.length,
        awaitingVerification: orders.filter((o) => o.status === 'PAYMENT_SUBMITTED').length,
        readyOrProcessing: orders.filter((o) => o.status === 'PAYMENT_VERIFIED' || o.status === 'PROCESSING').length,
        completedOrders: orders.filter((o) => o.status === 'COMPLETED').length,
        failedOrRejected: orders.filter((o) => o.status === 'FAILED' || o.status === 'REJECTED').length,
        confirmedRevenueBdt,
      },
    });
  }

  if (pathname === '/api/owner/topup/packages' && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });

    const category = String(body.category || '') as TopupCategoryId;
    if (!VALID_TOPUP_CATEGORIES.includes(category)) {
      return jsonRes(400, { error: 'Invalid top-up category.' });
    }
    const name = String(body.name || '').trim().slice(0, 80);
    if (name.length < 2) {
      return jsonRes(400, { error: 'Package name must be at least 2 characters.' });
    }
    const priceBdt = Math.round(Number(body.priceBdt));
    if (!Number.isFinite(priceBdt) || priceBdt < 1 || priceBdt > 200000) {
      return jsonRes(400, { error: 'Package price must be between ৳1 and ৳200,000.' });
    }
    const diamondsRaw = body.diamonds !== null && body.diamonds !== undefined && body.diamonds !== '' ? Number(body.diamonds) : null;
    const diamonds = diamondsRaw !== null && Number.isFinite(diamondsRaw) && diamondsRaw >= 0 ? Math.round(diamondsRaw) : null;
    const requiresUid = typeof body.requiresUid === 'boolean' ? body.requiresUid : category !== 'unipin_voucher';
    const allowQuantity = typeof body.allowQuantity === 'boolean' ? body.allowQuantity : category === 'unipin_voucher';
    const maxQuantity = Math.max(1, Math.min(20, Math.round(Number(body.maxQuantity) || (allowQuantity ? 10 : 1))));
    const badge = body.badge ? String(body.badge).trim().slice(0, 24) : null;
    const description = body.description ? String(body.description).trim().slice(0, 200) : undefined;

    if (!Array.isArray(db.topupPackages)) db.topupPackages = [];
    const maxSort = db.topupPackages.reduce((m, p) => Math.max(m, p.sortOrder), 0);
    const pkg: TopupPackageRecord = {
      id: newId('ff_pkg'),
      category,
      name,
      diamonds,
      priceBdt,
      requiresUid,
      allowQuantity,
      maxQuantity,
      sortOrder: maxSort + 1,
      active: body.active !== false,
      badge,
      description,
      updatedAt: new Date().toISOString(),
    };
    db.topupPackages.push(pkg);
    appendAuditLog(db, currentUser, 'topup.package_create', 'store', pkg.id, pkg.name, `Created ৳${pkg.priceBdt} in ${pkg.category}`);
    await adapter.saveDb(db);
    return jsonRes(201, { package: pkg });
  }

  const pkgPatchMatch = pathname.match(/^\/api\/owner\/topup\/packages\/([^/]+)$/);
  if (pkgPatchMatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const pkg = (db.topupPackages || []).find((p) => p.id === pkgPatchMatch[1]);
    if (!pkg) return jsonRes(404, { error: 'Top-up package not found.' });

    if (typeof body.name === 'string') {
      const cleanName = body.name.trim().slice(0, 80);
      if (cleanName.length < 2) return jsonRes(400, { error: 'Package name too short.' });
      pkg.name = cleanName;
    }
    if (body.priceBdt !== undefined) {
      const p = Math.round(Number(body.priceBdt));
      if (!Number.isFinite(p) || p < 1 || p > 200000) {
        return jsonRes(400, { error: 'Price must be between ৳1 and ৳200,000.' });
      }
      pkg.priceBdt = p;
    }
    if (body.diamonds !== undefined) {
      pkg.diamonds =
        body.diamonds === null || body.diamonds === ''
          ? null
          : Math.max(0, Math.round(Number(body.diamonds) || 0));
    }
    if (typeof body.active === 'boolean') pkg.active = body.active;
    if (typeof body.requiresUid === 'boolean') pkg.requiresUid = body.requiresUid;
    if (typeof body.allowQuantity === 'boolean') pkg.allowQuantity = body.allowQuantity;
    if (body.maxQuantity !== undefined) {
      pkg.maxQuantity = Math.max(1, Math.min(20, Math.round(Number(body.maxQuantity) || 1)));
    }
    if (body.badge !== undefined) {
      pkg.badge = body.badge ? String(body.badge).trim().slice(0, 24) : null;
    }
    if (body.description !== undefined) {
      pkg.description = body.description ? String(body.description).trim().slice(0, 200) : undefined;
    }
    pkg.updatedAt = new Date().toISOString();

    appendAuditLog(
      db,
      currentUser,
      'topup.package_update',
      'store',
      pkg.id,
      pkg.name,
      `Updated price=৳${pkg.priceBdt}, active=${pkg.active}`
    );
    await adapter.saveDb(db);
    return jsonRes(200, { package: pkg });
  }

  if (pathname === '/api/owner/topup/supplier' && method === 'PUT') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const cfg = db.topupSupplierConfig;

    const apiBaseUrl = body.apiBaseUrl ? sanitizeHttpUrl(String(body.apiBaseUrl), false) : '';
    if (body.apiBaseUrl && String(body.apiBaseUrl).trim() && !apiBaseUrl) {
      return jsonRes(400, { error: 'Enter a valid https/http Supplier API Base URL.' });
    }
    const uidLookupUrl = body.uidLookupUrl ? sanitizeHttpUrl(String(body.uidLookupUrl), false) : '';
    if (body.uidLookupUrl && String(body.uidLookupUrl).trim() && !uidLookupUrl) {
      return jsonRes(400, { error: 'Enter a valid https/http UID Lookup URL.' });
    }

    cfg.enabled = Boolean(body.enabled);
    cfg.providerName = String(body.providerName || '').trim().slice(0, 80);
    cfg.apiBaseUrl = apiBaseUrl || '';
    cfg.uidLookupUrl = uidLookupUrl || '';
    cfg.partnerId = String(body.partnerId || '').trim().slice(0, 80);
    cfg.autoSubmitOnApproval = Boolean(body.autoSubmitOnApproval);
    if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      cfg.apiKey = body.apiKey.trim();
    } else if (body.clearApiKey === true) {
      cfg.apiKey = '';
    }
    cfg.updatedAt = new Date().toISOString();
    cfg.updatedBy = currentUser.username;

    appendAuditLog(
      db,
      currentUser,
      'topup.supplier_config',
      'store',
      'supplier',
      cfg.providerName || 'Top-Up Supplier',
      `Updated supplier API integration (enabled=${cfg.enabled})`
    );
    await adapter.saveDb(db);

    const creds = resolveSupplierCredentials(db, adapter);
    return jsonRes(200, {
      supplierConfig: toPublicTopupSupplierConfig(cfg, Boolean(creds.apiKey)),
    });
  }

  const verifyMatch = pathname.match(/^\/api\/owner\/topup\/orders\/([^/]+)\/verify$/);
  if (verifyMatch && method === 'POST') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const order = (db.topupOrders || []).find((o) => o.id === verifyMatch[1]);
    if (!order) return jsonRes(404, { error: 'Top-up order not found.' });

    const decision = String(body.decision || '').toLowerCase();
    if (decision !== 'approve' && decision !== 'reject') {
      return jsonRes(400, { error: 'Decision must be "approve" or "reject".' });
    }

    if (decision === 'approve') {
      if (order.status !== 'PAYMENT_SUBMITTED') {
        return jsonRes(409, { error: `Only PAYMENT_SUBMITTED orders can be approved (current: ${order.status}).` });
      }
      const now = new Date().toISOString();
      order.status = 'PAYMENT_VERIFIED';
      order.deliveryStatus = 'READY_FOR_DELIVERY';
      order.reviewedBy = currentUser.username;
      order.reviewedAt = now;
      order.rejectReason = null;
      order.updatedAt = now;

      appendTopupLog(
        db,
        order,
        currentUser,
        'PAYMENT_APPROVED',
        `Approved bKash TrxID ${order.trxId || 'N/A'} for ৳${order.totalAmountBdt}.`
      );
      appendAuditLog(
        db,
        currentUser,
        'topup.payment_approved',
        'payment',
        order.id,
        order.orderRef,
        `Approved TrxID ${order.trxId} (৳${order.totalAmountBdt}) for ${order.packageName}`
      );

      let dispatchMessage: string | null = null;
      const creds = resolveSupplierCredentials(db, adapter);
      if (creds.enabled && creds.autoSubmitOnApproval && creds.apiBaseUrl && creds.apiKey) {
        order.attemptCount += 1;
        order.deliveryStatus = 'DISPATCHING';
        const dispatched = await performRealSupplierDispatch(order, creds);
        if (dispatched.ok) {
          order.status = dispatched.status;
          order.deliveryStatus = dispatched.status === 'COMPLETED' ? 'DELIVERED' : 'DISPATCHING';
          order.supplierOrderRef = dispatched.supplierOrderRef;
          order.supplierVoucherCode = dispatched.voucherCode;
          order.supplierError = null;
          appendTopupLog(
            db,
            order,
            currentUser,
            dispatched.status === 'COMPLETED' ? 'ORDER_COMPLETED' : 'SUPPLIER_DISPATCHED',
            dispatched.message
          );
          dispatchMessage = dispatched.message;
        } else {
          order.status = 'FAILED';
          order.deliveryStatus = 'DELIVERY_FAILED';
          order.supplierError = dispatched.message;
          appendTopupLog(db, order, currentUser, 'ORDER_FAILED', dispatched.message);
          dispatchMessage = dispatched.message;
        }
      }

      createUserNotification(db, adapter, [order.userId], {
        kind: 'payment',
        title:
          order.status === 'COMPLETED'
            ? `Top-Up Completed (${order.orderRef})`
            : `bKash Payment Verified (${order.orderRef})`,
        body:
          order.status === 'COMPLETED'
            ? `${order.packageName} delivered${order.playerUid ? ` to UID ${order.playerUid}` : ''}!`
            : `bKash payment ৳${order.totalAmountBdt} verified for ${order.packageName}. Delivery is queued.`,
        linkSpace: 'topup',
        linkTargetId: order.id,
      });

      await adapter.saveDb(db);
      return jsonRes(200, { order, dispatchMessage });
    }

    // reject branch
    if (order.status !== 'PENDING_PAYMENT' && order.status !== 'PAYMENT_SUBMITTED') {
      return jsonRes(409, { error: `Cannot reject order in status ${order.status}.` });
    }
    const reason = String(body.reason || 'bKash payment could not be verified.').trim().slice(0, 240);
    const now = new Date().toISOString();
    order.status = 'REJECTED';
    order.deliveryStatus = 'CANCELLED';
    order.rejectReason = reason;
    order.reviewedBy = currentUser.username;
    order.reviewedAt = now;
    order.updatedAt = now;

    appendTopupLog(db, order, currentUser, 'PAYMENT_REJECTED', reason);
    appendAuditLog(db, currentUser, 'topup.payment_rejected', 'payment', order.id, order.orderRef, reason);
    createUserNotification(db, adapter, [order.userId], {
      kind: 'payment',
      title: `Top-Up Payment Rejected (${order.orderRef})`,
      body: reason,
      linkSpace: 'topup',
      linkTargetId: order.id,
    });

    await adapter.saveDb(db);
    return jsonRes(200, { order });
  }

  const dispatchMatch = pathname.match(/^\/api\/owner\/topup\/orders\/([^/]+)\/dispatch$/);
  if (dispatchMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const order = (db.topupOrders || []).find((o) => o.id === dispatchMatch[1]);
    if (!order) return jsonRes(404, { error: 'Top-up order not found.' });

    if (order.status === 'COMPLETED') {
      return jsonRes(409, { error: 'Order is already completed. Duplicate delivery blocked.' });
    }
    if (order.status === 'PROCESSING' && body.retry !== true) {
      return jsonRes(409, { error: 'Order is currently processing. Use retry explicitly if confirmed timed out.' });
    }
    if (order.status !== 'PAYMENT_VERIFIED' && order.status !== 'FAILED' && order.status !== 'PROCESSING') {
      return jsonRes(409, {
        error: `Payment must be verified before supplier dispatch (current status: ${order.status}).`,
      });
    }

    const creds = resolveSupplierCredentials(db, adapter);
    const dispatched = await performRealSupplierDispatch(order, creds);
    if (!dispatched.ok && dispatched.code === 'NOT_CONFIGURED') {
      return jsonRes(412, { error: dispatched.message });
    }

    order.attemptCount += 1;
    order.updatedAt = new Date().toISOString();
    if (dispatched.ok) {
      order.status = dispatched.status;
      order.deliveryStatus = dispatched.status === 'COMPLETED' ? 'DELIVERED' : 'DISPATCHING';
      order.supplierOrderRef = dispatched.supplierOrderRef;
      order.supplierVoucherCode = dispatched.voucherCode;
      order.supplierError = null;
      appendTopupLog(
        db,
        order,
        currentUser,
        dispatched.status === 'COMPLETED' ? 'ORDER_COMPLETED' : 'SUPPLIER_DISPATCHED',
        dispatched.message
      );
      createUserNotification(db, adapter, [order.userId], {
        kind: 'payment',
        title: `Top-Up ${dispatched.status === 'COMPLETED' ? 'Delivered' : 'Processing'} (${order.orderRef})`,
        body: dispatched.message,
        linkSpace: 'topup',
        linkTargetId: order.id,
      });
    } else {
      order.status = 'FAILED';
      order.deliveryStatus = 'DELIVERY_FAILED';
      order.supplierError = dispatched.message;
      appendTopupLog(db, order, currentUser, 'ORDER_FAILED', dispatched.message);
    }

    appendAuditLog(
      db,
      currentUser,
      'topup.supplier_dispatch',
      'payment',
      order.id,
      order.orderRef,
      `Dispatch attempt #${order.attemptCount} -> ${order.status}`
    );
    await adapter.saveDb(db);
    return jsonRes(dispatched.ok ? 200 : 502, {
      order,
      ...(dispatched.ok ? {} : { error: dispatched.message }),
    });
  }

  const statusMatch = pathname.match(/^\/api\/owner\/topup\/orders\/([^/]+)\/status$/);
  if (statusMatch && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner access required.' });
    const order = (db.topupOrders || []).find((o) => o.id === statusMatch[1]);
    if (!order) return jsonRes(404, { error: 'Top-up order not found.' });

    const nextStatus = String(body.status || '').toUpperCase() as TopupOrderStatus;
    if (!['COMPLETED', 'FAILED', 'REFUNDED'].includes(nextStatus)) {
      return jsonRes(400, { error: 'Manual status transition supports COMPLETED, FAILED, or REFUNDED.' });
    }
    if (
      order.status === 'PENDING_PAYMENT' ||
      order.status === 'PAYMENT_SUBMITTED' ||
      order.status === 'REJECTED'
    ) {
      return jsonRes(409, {
        error: `Verify bKash payment first before changing delivery status (current: ${order.status}).`,
      });
    }
    if (order.status === 'COMPLETED' && nextStatus === 'COMPLETED') {
      return jsonRes(409, { error: 'Order is already completed.' });
    }

    const note = String(body.note || '').trim().slice(0, 240);
    if (nextStatus === 'COMPLETED' && !note && !body.voucherCode && !body.supplierOrderRef) {
      return jsonRes(400, {
        error: 'Provide a real supplier confirmation reference, voucher code, or fulfillment note.',
      });
    }

    order.status = nextStatus;
    order.deliveryStatus =
      nextStatus === 'COMPLETED' ? 'DELIVERED' : nextStatus === 'REFUNDED' ? 'REFUNDED' : 'DELIVERY_FAILED';
    if (typeof body.supplierOrderRef === 'string' && body.supplierOrderRef.trim()) {
      order.supplierOrderRef = body.supplierOrderRef.trim().slice(0, 80);
    }
    if (typeof body.voucherCode === 'string' && body.voucherCode.trim()) {
      order.supplierVoucherCode = body.voucherCode.trim().slice(0, 120);
    }
    if (nextStatus === 'FAILED' && note) {
      order.supplierError = note;
    } else if (nextStatus === 'COMPLETED') {
      order.supplierError = null;
    }
    order.updatedAt = new Date().toISOString();

    const actionMap: Record<'COMPLETED' | 'FAILED' | 'REFUNDED', TopupPaymentVerificationLog['action']> = {
      COMPLETED: 'ORDER_COMPLETED',
      FAILED: 'ORDER_FAILED',
      REFUNDED: 'ORDER_REFUNDED',
    };
    appendTopupLog(
      db,
      order,
      currentUser,
      actionMap[nextStatus as 'COMPLETED' | 'FAILED' | 'REFUNDED'],
      note || `Status manually updated to ${nextStatus}.`
    );
    appendAuditLog(
      db,
      currentUser,
      `topup.order_${nextStatus.toLowerCase()}`,
      'payment',
      order.id,
      order.orderRef,
      note || `Updated to ${nextStatus}`
    );

    createUserNotification(db, adapter, [order.userId], {
      kind: 'payment',
      title: `Top-Up Order ${nextStatus} (${order.orderRef})`,
      body:
        nextStatus === 'COMPLETED'
          ? `${order.packageName} fulfilled${order.supplierVoucherCode ? ` · Voucher: ${order.supplierVoucherCode}` : ''}.`
          : note || `Order ${order.orderRef} updated to ${nextStatus}.`,
      linkSpace: 'topup',
      linkTargetId: order.id,
    });

    await adapter.saveDb(db);
    return jsonRes(200, { order });
  }

  if (pathname === '/api/owner/topup/export' && method === 'GET') {
    if (!isStaff) return jsonRes(403, { error: 'Owner or Moderator access required.' });
    const headers = [
      'OrderRef',
      'CreatedAt',
      'Username',
      'Category',
      'Package',
      'Quantity',
      'UnitPriceBDT',
      'TotalBDT',
      'PlayerUID',
      'SenderNumber',
      'TrxID',
      'Status',
      'DeliveryStatus',
      'SupplierRef',
    ];
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = (db.topupOrders || []).map((o) =>
      [
        o.orderRef,
        o.createdAt,
        o.username,
        o.category,
        o.packageName,
        o.quantity,
        o.unitPriceBdt,
        o.totalAmountBdt,
        o.playerUid || '',
        o.senderNumber || '',
        o.trxId || '',
        o.status,
        o.deliveryStatus,
        o.supplierOrderRef || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    return jsonRes(200, { csv, filename: `nexora-topup-orders-${new Date().toISOString().slice(0, 10)}.csv` });
  }

  return null;
}
