import type {
  AuctionRecord,
  CalendarEventRecord,
  CloudFileRecord,
  CollabWorkspaceRecord,
  DeveloperApiKeyRecord,
  GiftTransactionRecord,
  MiniAppRecord,
} from '../types.ts';
import {
  createDefaultPlatformConfig,
  findEffectiveStoreProduct,
  getUserCloudQuotaBytes,
  isNitroActive,
  isVerifiedOwnerAccount,
  migrateDatabase,
  sanitizeHttpUrl,
  toPublicUser,
  type DatabaseSchema,
} from './nexoraCore.ts';
import {
  appendAuditLog,
  areAcceptedFriends,
  authenticateRequest,
  checkFeatureGate,
  checkMaintenanceGate,
  createUserNotification,
  isBlockedBetween,
  jsonRes,
  newId,
  type NexoraRequest,
  type NexoraResponse,
  type NexoraRuntimeAdapter,
} from './nexoraRuntime.ts';
import { sha256Hex } from './totp.ts';

function isSsrfUnsafeUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return true;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export async function handleInfraRoutes(
  req: NexoraRequest,
  adapter: NexoraRuntimeAdapter
): Promise<NexoraResponse | null> {
  const { pathname, method } = req;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const db = adapter.getDb();

  const auth = await authenticateRequest(req, adapter);
  if (!auth) return null;
  const currentUser = auth.user;
  const isOwner = isVerifiedOwnerAccount(db, currentUser);

  const maint = checkMaintenanceGate(req, db, currentUser);
  if (maint) return maint;

  // =========================================================================
  // (19) AUCTION HOUSE
  // =========================================================================
  if (pathname === '/api/auctions' && method === 'GET') {
    const gate = checkFeatureGate(db, 'auctions', 'Auction House');
    if (gate) return gate;
    return jsonRes(200, { auctions: (db.auctions || []).slice(0, 60) });
  }

  if (pathname === '/api/auctions' && method === 'POST') {
    const gate = checkFeatureGate(db, 'auctions', 'Auction House');
    if (gate) return gate;
    const title = String(body.title || '').trim().slice(0, 80);
    const startingBidBdt = Math.max(10, Math.round(Number(body.startingBidBdt) || 50));
    const hours = Math.min(168, Math.max(1, Math.round(Number(body.durationHours) || 24)));
    if (title.length < 3) return jsonRes(400, { error: 'Auction title is required.' });
    const auc: AuctionRecord = {
      id: newId('auc'),
      sellerId: currentUser.id,
      sellerUsername: currentUser.username,
      title,
      description: String(body.description || '').trim().slice(0, 320),
      itemCategory: String(body.itemCategory || 'Collectible').slice(0, 32),
      startingBidBdt,
      currentBidBdt: startingBidBdt,
      highestBidderId: null,
      highestBidderUsername: null,
      bids: [],
      endsAt: new Date(Date.now() + hours * 3600_000).toISOString(),
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    db.auctions.unshift(auc);
    await adapter.saveDb(db);
    return jsonRes(201, { auction: auc });
  }

  const aucBidMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/bid$/);
  if (aucBidMatch && method === 'POST') {
    const auc = (db.auctions || []).find((a) => a.id === aucBidMatch[1]);
    if (!auc) return jsonRes(404, { error: 'Auction not found.' });
    if (auc.status !== 'active' || new Date(auc.endsAt).getTime() <= Date.now()) {
      return jsonRes(400, { error: 'Auction is no longer accepting bids.' });
    }
    if (auc.sellerId === currentUser.id) {
      return jsonRes(400, { error: 'Sellers cannot bid on their own auction.' });
    }
    if (isBlockedBetween(db, currentUser.id, auc.sellerId)) {
      return jsonRes(403, { error: 'Action blocked.' });
    }
    const amountBdt = Math.round(Number(body.amountBdt) || 0);
    const minRequired = auc.highestBidderId ? auc.currentBidBdt + 1 : auc.startingBidBdt;
    if (amountBdt < minRequired) {
      return jsonRes(400, { error: `Bid must be at least ৳${minRequired}.` });
    }
    if ((currentUser.balanceBdt || 0) < amountBdt) {
      return jsonRes(400, { error: 'Insufficient NEXORA wallet balance to back this bid.' });
    }
    auc.currentBidBdt = amountBdt;
    auc.highestBidderId = currentUser.id;
    auc.highestBidderUsername = currentUser.username;
    auc.bids.unshift({
      id: newId('bid'),
      bidderId: currentUser.id,
      bidderUsername: currentUser.username,
      amountBdt,
      createdAt: new Date().toISOString(),
    });
    await adapter.saveDb(db);
    return jsonRes(200, { auction: auc });
  }

  const aucSettleMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/settle$/);
  if (aucSettleMatch && method === 'POST') {
    const auc = (db.auctions || []).find((a) => a.id === aucSettleMatch[1]);
    if (!auc) return jsonRes(404, { error: 'Auction not found.' });
    if (auc.sellerId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Only seller or Owner can settle this auction.' });
    }
    if (auc.status !== 'active') return jsonRes(400, { error: 'Auction already finalized.' });
    if (!auc.highestBidderId) {
      auc.status = 'cancelled';
      await adapter.saveDb(db);
      return jsonRes(200, { auction: auc });
    }
    const buyer = db.users.find((u) => u.id === auc.highestBidderId);
    const seller = db.users.find((u) => u.id === auc.sellerId);
    if (!buyer || (buyer.balanceBdt || 0) < auc.currentBidBdt) {
      return jsonRes(400, { error: 'Highest bidder no longer has sufficient wallet balance.' });
    }
    buyer.balanceBdt = (buyer.balanceBdt || 0) - auc.currentBidBdt;
    buyer.totalSpentBdt = (buyer.totalSpentBdt || 0) + auc.currentBidBdt;
    if (seller) {
      seller.balanceBdt = (seller.balanceBdt || 0) + auc.currentBidBdt;
      seller.totalCreditedBdt = (seller.totalCreditedBdt || 0) + auc.currentBidBdt;
    }
    db.walletTransactions.unshift(
      {
        id: newId('wtx'),
        userId: buyer.id,
        kind: 'purchase',
        title: `Auction Won: ${auc.title}`,
        amountBdt: auc.currentBidBdt,
        reference: auc.id,
        status: 'COMPLETED',
        createdAt: new Date().toISOString(),
      },
      {
        id: newId('wtx'),
        userId: auc.sellerId,
        kind: 'reward',
        title: `Auction Sale: ${auc.title}`,
        amountBdt: auc.currentBidBdt,
        reference: auc.id,
        status: 'COMPLETED',
        createdAt: new Date().toISOString(),
      }
    );
    auc.status = 'settled';
    await adapter.saveDb(db);
    return jsonRes(200, { auction: auc });
  }

  const aucCancelMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/cancel$/);
  if (aucCancelMatch && method === 'POST') {
    const auc = (db.auctions || []).find((a) => a.id === aucCancelMatch[1]);
    if (!auc) return jsonRes(404, { error: 'Auction not found.' });
    if (auc.sellerId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Permission denied.' });
    }
    auc.status = 'cancelled';
    if (isOwner) appendAuditLog(db, currentUser, 'auction.cancel', 'system', auc.id, auc.title, 'Auction cancelled');
    await adapter.saveDb(db);
    return jsonRes(200, { auction: auc });
  }

  // =========================================================================
  // (20) MINI APP STORE
  // =========================================================================
  if (pathname === '/api/mini-apps' && method === 'GET') {
    const gate = checkFeatureGate(db, 'miniApps', 'Mini App Store');
    if (gate) return gate;
    const apps = (db.miniApps || []).filter(
      (a) => a.status === 'APPROVED' || a.developerId === currentUser.id || isOwner
    );
    return jsonRes(200, { apps });
  }

  if (pathname === '/api/mini-apps' && method === 'POST') {
    const gate = checkFeatureGate(db, 'miniApps', 'Mini App Store');
    if (gate) return gate;
    const name = String(body.name || '').trim().slice(0, 48);
    const tagline = String(body.tagline || '').trim().slice(0, 80);
    const launchUrl = sanitizeHttpUrl(typeof body.launchUrl === 'string' ? body.launchUrl : null, false);
    if (name.length < 2 || !launchUrl || !launchUrl.startsWith('https://')) {
      return jsonRes(400, { error: 'App name and an HTTPS launch URL are required.' });
    }
    const appRec: MiniAppRecord = {
      id: newId('mapp'),
      developerId: currentUser.id,
      developerUsername: currentUser.username,
      name,
      tagline: tagline || 'Community Mini App',
      description: String(body.description || '').trim().slice(0, 400),
      category: (['Productivity', 'Gaming', 'Study', 'Utilities', 'Community'].includes(String(body.category))
        ? body.category
        : 'Utilities') as MiniAppRecord['category'],
      launchMode: 'external_https',
      launchUrl,
      permissions: Array.isArray(body.permissions) ? body.permissions.map(String).slice(0, 6) : ['profile_read'],
      status: isOwner ? 'APPROVED' : 'PENDING_REVIEW',
      installCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.miniApps.unshift(appRec);
    await adapter.saveDb(db);
    return jsonRes(201, { app: appRec });
  }

  const miniLaunchMatch = pathname.match(/^\/api\/mini-apps\/([^/]+)\/launch$/);
  if (miniLaunchMatch && method === 'POST') {
    const appRec = (db.miniApps || []).find((a) => a.id === miniLaunchMatch[1]);
    if (!appRec || (appRec.status !== 'APPROVED' && !isOwner && appRec.developerId !== currentUser.id)) {
      return jsonRes(404, { error: 'Mini App unavailable.' });
    }
    appRec.installCount = (appRec.installCount || 0) + 1;
    await adapter.saveDb(db);
    return jsonRes(200, { app: appRec });
  }

  const ownerMiniReviewMatch = pathname.match(/^\/api\/owner\/mini-apps\/([^/]+)$/);
  if (ownerMiniReviewMatch && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const appRec = (db.miniApps || []).find((a) => a.id === ownerMiniReviewMatch[1]);
    if (!appRec) return jsonRes(404, { error: 'Mini App not found.' });
    const status = body.status === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    appRec.status = status;
    appRec.rejectReason = typeof body.rejectReason === 'string' ? body.rejectReason.slice(0, 200) : undefined;
    appendAuditLog(db, currentUser, `miniapp.${status.toLowerCase()}`, 'system', appRec.id, appRec.name, `Status -> ${status}`);
    await adapter.saveDb(db);
    return jsonRes(200, { app: appRec });
  }

  // =========================================================================
  // (24) GIFT CENTER (ACCEPTED FRIENDS ONLY, REAL WALLET BALANCE)
  // =========================================================================
  if (pathname === '/api/gifts' && method === 'GET') {
    const gifts = (db.giftTransactions || []).filter(
      (g) => g.senderId === currentUser.id || g.recipientId === currentUser.id
    );
    return jsonRes(200, { gifts: gifts.slice(0, 50) });
  }

  if (pathname === '/api/gifts' && method === 'POST') {
    const recipientId = String(body.recipientId || '');
    const giftType = (['decoration', 'wallet_credit', 'nitro_voucher'].includes(String(body.giftType))
      ? body.giftType
      : 'wallet_credit') as GiftTransactionRecord['giftType'];
    const recipient = db.users.find((u) => u.id === recipientId && !u.isBanned);
    if (!recipient || recipient.id === currentUser.id) {
      return jsonRes(404, { error: 'Valid recipient friend not found.' });
    }
    if (isBlockedBetween(db, currentUser.id, recipient.id)) {
      return jsonRes(403, { error: 'Cannot gift a blocked account.' });
    }
    if (!areAcceptedFriends(db, currentUser.id, recipient.id)) {
      return jsonRes(403, { error: 'Gifts can only be sent to accepted friends.' });
    }

    let amountBdt = 0;
    let giftTitle = 'NEXORA Gift';
    let itemId: string | null = null;

    if (giftType === 'wallet_credit') {
      amountBdt = Math.max(10, Math.min(20000, Math.round(Number(body.amountBdt) || 0)));
      giftTitle = `৳${amountBdt} Wallet Credit Gift`;
      if ((currentUser.balanceBdt || 0) < amountBdt) {
        return jsonRes(400, { error: 'Insufficient NEXORA wallet balance.' });
      }
      currentUser.balanceBdt = (currentUser.balanceBdt || 0) - amountBdt;
      currentUser.totalSpentBdt = (currentUser.totalSpentBdt || 0) + amountBdt;
      recipient.balanceBdt = (recipient.balanceBdt || 0) + amountBdt;
      recipient.totalCreditedBdt = (recipient.totalCreditedBdt || 0) + amountBdt;
    } else if (giftType === 'nitro_voucher') {
      amountBdt = 299;
      giftTitle = '30-Day NEXORA Nitro Pass Gift';
      if ((currentUser.balanceBdt || 0) < amountBdt) {
        return jsonRes(400, { error: 'Insufficient NEXORA wallet balance (৳299 required).' });
      }
      currentUser.balanceBdt = (currentUser.balanceBdt || 0) - amountBdt;
      currentUser.totalSpentBdt = (currentUser.totalSpentBdt || 0) + amountBdt;
      const baseMs =
        recipient.nitroExpiresAt && new Date(recipient.nitroExpiresAt).getTime() > Date.now()
          ? new Date(recipient.nitroExpiresAt).getTime()
          : Date.now();
      recipient.nitroTier = 'monthly';
      recipient.nitroExpiresAt = new Date(baseMs + 30 * 86400_000).toISOString();
    } else {
      itemId = String(body.itemId || '');
      const prod = findEffectiveStoreProduct(db, itemId);
      if (!prod || !prod.active) return jsonRes(404, { error: 'Store decoration item not found.' });
      amountBdt = prod.isFree ? 0 : prod.priceBdt;
      giftTitle = `Decoration Gift: ${prod.title}`;
      if (amountBdt > 0 && (currentUser.balanceBdt || 0) < amountBdt) {
        return jsonRes(400, { error: `Insufficient balance (৳${amountBdt} required).` });
      }
      if (amountBdt > 0) {
        currentUser.balanceBdt = (currentUser.balanceBdt || 0) - amountBdt;
        currentUser.totalSpentBdt = (currentUser.totalSpentBdt || 0) + amountBdt;
      }
      if (!recipient.ownedStoreItemIds.includes(prod.id)) {
        recipient.ownedStoreItemIds.push(prod.id);
      }
    }

    const gift: GiftTransactionRecord = {
      id: newId('gft'),
      senderId: currentUser.id,
      senderUsername: currentUser.username,
      recipientId: recipient.id,
      recipientUsername: recipient.username,
      giftTitle,
      giftType,
      itemId,
      amountBdt,
      message: String(body.message || '').trim().slice(0, 180),
      createdAt: new Date().toISOString(),
    };
    db.giftTransactions.unshift(gift);
    if (amountBdt > 0) {
      db.walletTransactions.unshift({
        id: newId('wtx'),
        userId: currentUser.id,
        kind: 'purchase',
        title: `Sent ${giftTitle} to ${recipient.username}`,
        amountBdt,
        reference: gift.id,
        status: 'COMPLETED',
        createdAt: gift.createdAt,
      });
    }
    createUserNotification(db, adapter, [recipient.id], {
      kind: 'system',
      title: `Gift Received from ${currentUser.username}!`,
      body: gift.message ? `${giftTitle}: "${gift.message}"` : giftTitle,
      linkSpace: 'marketplace',
    });
    await adapter.saveDb(db);
    return jsonRes(201, {
      gift,
      wallet: {
        balanceBdt: currentUser.balanceBdt || 0,
        totalCreditedBdt: currentUser.totalCreditedBdt || 0,
        totalSpentBdt: currentUser.totalSpentBdt || 0,
      },
    });
  }

  // =========================================================================
  // (25) COLLAB WORKSPACE
  // =========================================================================
  if (pathname === '/api/workspaces' && method === 'GET') {
    const workspaces = (db.collabWorkspaces || []).filter(
      (w) => w.ownerId === currentUser.id || w.memberIds.includes(currentUser.id)
    );
    return jsonRes(200, { workspaces });
  }

  if (pathname === '/api/workspaces' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 80);
    if (title.length < 2) return jsonRes(400, { error: 'Workspace title required.' });
    const now = new Date().toISOString();
    const ws: CollabWorkspaceRecord = {
      id: newId('wks'),
      title,
      description: String(body.description || '').trim().slice(0, 240),
      ownerId: currentUser.id,
      memberIds: [currentUser.id],
      notesMarkdown: String(body.notesMarkdown || '# Shared Notes\n').slice(0, 8000),
      tasks: [],
      linkedCloudFileIds: [],
      updatedAt: now,
      createdAt: now,
    };
    db.collabWorkspaces.unshift(ws);
    await adapter.saveDb(db);
    return jsonRes(201, { workspace: ws });
  }

  const wksMatch = pathname.match(/^\/api\/workspaces\/([^/]+)$/);
  if (wksMatch && method === 'PATCH') {
    const ws = (db.collabWorkspaces || []).find((w) => w.id === wksMatch[1]);
    if (!ws || !ws.memberIds.includes(currentUser.id)) {
      return jsonRes(404, { error: 'Workspace not found.' });
    }
    if (typeof body.notesMarkdown === 'string') ws.notesMarkdown = body.notesMarkdown.slice(0, 8000);
    if (Array.isArray(body.tasks)) {
      ws.tasks = body.tasks.slice(0, 60).map((t: Record<string, unknown>) => ({
        id: String(t.id || newId('tsk')),
        title: String(t.title || 'Task').slice(0, 120),
        status: (['todo', 'in_progress', 'done'].includes(String(t.status)) ? t.status : 'todo') as 'todo' | 'in_progress' | 'done',
        assigneeUsername: typeof t.assigneeUsername === 'string' ? t.assigneeUsername : null,
      }));
    }
    if (typeof body.addMemberIdentifier === 'string' && body.addMemberIdentifier.trim()) {
      const ident = body.addMemberIdentifier.trim().toLowerCase();
      const target = db.users.find(
        (u) => !u.isBanned && (u.username.toLowerCase() === ident || u.nexoraId.toLowerCase() === ident)
      );
      if (!target) return jsonRes(404, { error: 'Collaborator not found.' });
      if (!isBlockedBetween(db, currentUser.id, target.id) && !ws.memberIds.includes(target.id)) {
        ws.memberIds.push(target.id);
      }
    }
    ws.updatedAt = new Date().toISOString();
    await adapter.saveDb(db);
    return jsonRes(200, { workspace: ws });
  }

  // =========================================================================
  // (27) NEXORA CLOUD DRIVE (QUOTA & PERMISSION-ENFORCED)
  // =========================================================================
  if (pathname === '/api/cloud/files' && method === 'GET') {
    const gate = checkFeatureGate(db, 'cloudDrive', 'NEXORA Cloud');
    if (gate) return gate;
    const myFiles = (db.cloudFiles || []).filter((f) => f.ownerId === currentUser.id);
    const sharedWithMe = (db.cloudFiles || []).filter((f) => {
      if (f.ownerId === currentUser.id) return false;
      if (isBlockedBetween(db, currentUser.id, f.ownerId)) return false;
      if (f.shareMode === 'friends') return areAcceptedFriends(db, currentUser.id, f.ownerId);
      if (f.shareMode === 'specific_users') return f.sharedWithUserIds.includes(currentUser.id);
      return false;
    });
    const usedBytes = myFiles.reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
    const quotaBytes = getUserCloudQuotaBytes(currentUser, isOwner);
    return jsonRes(200, { myFiles, sharedWithMe, usedBytes, quotaBytes });
  }

  if (pathname === '/api/cloud/files' && method === 'POST') {
    const gate = checkFeatureGate(db, 'cloudDrive', 'NEXORA Cloud');
    if (gate) return gate;
    const fileName = String(body.fileName || 'file.dat').trim().slice(0, 100);
    const folderName = String(body.folderName || 'General').trim().slice(0, 40) || 'General';
    const url = sanitizeHttpUrl(typeof body.url === 'string' ? body.url : null, true);
    const mimeType = String(body.mimeType || 'application/octet-stream').slice(0, 80);
    const sizeBytes = Math.max(1, Number(body.sizeBytes) || 1024);
    if (!url) return jsonRes(400, { error: 'Valid uploaded file URL is required.' });

    const usedBytes = (db.cloudFiles || [])
      .filter((f) => f.ownerId === currentUser.id)
      .reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
    const quotaBytes = getUserCloudQuotaBytes(currentUser, isOwner);
    if (usedBytes + sizeBytes > quotaBytes) {
      return jsonRes(400, { error: 'NEXORA Cloud storage quota exceeded. Upgrade to Nitro for 250 MB or delete old files.' });
    }

    const fileRec: CloudFileRecord = {
      id: newId('cld'),
      ownerId: currentUser.id,
      ownerUsername: currentUser.username,
      folderName,
      fileName,
      mimeType,
      sizeBytes,
      url,
      shareMode: body.shareMode === 'friends' ? 'friends' : body.shareMode === 'specific_users' ? 'specific_users' : 'private',
      sharedWithUserIds: Array.isArray(body.sharedWithUserIds)
        ? body.sharedWithUserIds.map(String).filter((id) => !isBlockedBetween(db, currentUser.id, id))
        : [],
      createdAt: new Date().toISOString(),
    };
    db.cloudFiles.unshift(fileRec);
    await adapter.saveDb(db);
    return jsonRes(201, { file: fileRec, usedBytes: usedBytes + sizeBytes, quotaBytes });
  }

  const cloudFileMatch = pathname.match(/^\/api\/cloud\/files\/([^/]+)$/);
  if (cloudFileMatch) {
    const file = (db.cloudFiles || []).find((f) => f.id === cloudFileMatch[1]);
    if (!file) return jsonRes(404, { error: 'Cloud file not found.' });
    if (file.ownerId !== currentUser.id && !isOwner) {
      return jsonRes(403, { error: 'Only the file owner can modify permissions or delete this file.' });
    }
    if (method === 'PATCH') {
      if (typeof body.folderName === 'string' && body.folderName.trim()) {
        file.folderName = body.folderName.trim().slice(0, 40);
      }
      if (body.shareMode === 'private' || body.shareMode === 'friends' || body.shareMode === 'specific_users') {
        file.shareMode = body.shareMode;
      }
      if (typeof body.shareWithIdentifier === 'string' && body.shareWithIdentifier.trim()) {
        const ident = body.shareWithIdentifier.trim().toLowerCase();
        const target = db.users.find(
          (u) => !u.isBanned && (u.username.toLowerCase() === ident || u.nexoraId.toLowerCase() === ident)
        );
        if (!target) return jsonRes(404, { error: 'Recipient not found.' });
        if (!isBlockedBetween(db, currentUser.id, target.id) && !file.sharedWithUserIds.includes(target.id)) {
          file.sharedWithUserIds.push(target.id);
          file.shareMode = 'specific_users';
        }
      }
      await adapter.saveDb(db);
      return jsonRes(200, { file });
    }
    if (method === 'DELETE') {
      db.cloudFiles = db.cloudFiles.filter((f) => f.id !== file.id);
      await adapter.saveDb(db);
      return jsonRes(200, { deleted: true });
    }
  }

  // =========================================================================
  // (28) SMART CALENDAR & (29) LIFE DASHBOARD & DATA EXPORT
  // =========================================================================
  if (pathname === '/api/calendar' && method === 'GET') {
    const events = (db.calendarEvents || [])
      .filter((e) => e.ownerId === currentUser.id)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return jsonRes(200, { events });
  }

  if (pathname === '/api/calendar' && method === 'POST') {
    const title = String(body.title || '').trim().slice(0, 90);
    const startsAt = String(body.startsAt || '').trim();
    if (!title || !startsAt || Number.isNaN(new Date(startsAt).getTime())) {
      return jsonRes(400, { error: 'Valid event title and date/time are required.' });
    }
    const ev: CalendarEventRecord = {
      id: newId('cal'),
      ownerId: currentUser.id,
      groupId: typeof body.groupId === 'string' ? body.groupId : null,
      title,
      category: (['reminder', 'meeting', 'birthday', 'event', 'study'].includes(String(body.category))
        ? body.category
        : 'reminder') as CalendarEventRecord['category'],
      startsAt: new Date(startsAt).toISOString(),
      notes: String(body.notes || '').trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    db.calendarEvents.push(ev);
    await adapter.saveDb(db);
    return jsonRes(201, { event: ev });
  }

  const calDelMatch = pathname.match(/^\/api\/calendar\/([^/]+)$/);
  if (calDelMatch && method === 'DELETE') {
    db.calendarEvents = (db.calendarEvents || []).filter(
      (e) => !(e.id === calDelMatch[1] && e.ownerId === currentUser.id)
    );
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true });
  }

  if (pathname === '/api/life-dashboard' && method === 'GET') {
    const openTasks = (db.collabWorkspaces || [])
      .filter((w) => w.memberIds.includes(currentUser.id))
      .reduce((acc, w) => acc + w.tasks.filter((t) => t.status !== 'done').length, 0);
    const upcomingCalendar = (db.calendarEvents || [])
      .filter((e) => e.ownerId === currentUser.id && new Date(e.startsAt).getTime() >= Date.now() - 3600_000)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, 5);
    const cloudUsedBytes = (db.cloudFiles || [])
      .filter((f) => f.ownerId === currentUser.id)
      .reduce((sum, f) => sum + f.sizeBytes, 0);
    return jsonRes(200, {
      balanceBdt: currentUser.balanceBdt || 0,
      xp: currentUser.xp,
      level: currentUser.level,
      streakDays: currentUser.streakDays,
      openTasks,
      upcomingCalendar,
      cloudUsedBytes,
      cloudQuotaBytes: getUserCloudQuotaBytes(currentUser, isOwner),
      unreadNotifications: db.notifications.filter((n) => n.userId === currentUser.id && !n.read).length,
    });
  }

  if (pathname === '/api/account/export' && method === 'GET') {
    const onlineIds = adapter.getOnlineUserIds();
    return jsonRes(200, {
      exportedAt: new Date().toISOString(),
      profile: toPublicUser(db, currentUser, onlineIds, true),
      cloudFiles: (db.cloudFiles || []).filter((f) => f.ownerId === currentUser.id),
      calendarEvents: (db.calendarEvents || []).filter((e) => e.ownerId === currentUser.id),
      workspaces: (db.collabWorkspaces || []).filter((w) => w.memberIds.includes(currentUser.id)),
      bookmarks: db.bookmarks.filter((b) => b.userId === currentUser.id),
      walletTransactions: db.walletTransactions.filter((w) => w.userId === currentUser.id).slice(0, 100),
    });
  }

  // =========================================================================
  // (31) DEVELOPER HUB
  // =========================================================================
  if (pathname === '/api/developer/keys' && method === 'GET') {
    const gate = checkFeatureGate(db, 'developerHub', 'Developer Hub');
    if (gate) return gate;
    const keys = (db.devApiKeys || []).filter((k) => k.userId === currentUser.id);
    return jsonRes(200, { keys });
  }

  if (pathname === '/api/developer/keys' && method === 'POST') {
    const gate = checkFeatureGate(db, 'developerHub', 'Developer Hub');
    if (gate) return gate;
    const name = String(body.name || '').trim().slice(0, 48);
    if (name.length < 2) return jsonRes(400, { error: 'API key name is required.' });
    const webhookUrl = typeof body.webhookUrl === 'string' && body.webhookUrl.trim() ? body.webhookUrl.trim() : null;
    if (webhookUrl && isSsrfUnsafeUrl(webhookUrl)) {
      return jsonRes(400, { error: 'Webhook URL must be a public HTTPS URL (local/private network addresses blocked).' });
    }
    const rawBytes = new Uint8Array(18);
    globalThis.crypto.getRandomValues(rawBytes);
    let randHex = '';
    for (let i = 0; i < rawBytes.length; i += 1) randHex += rawBytes[i].toString(16).padStart(2, '0');
    const plainKey = `nxr_live_${randHex}`;
    const keyHash = await sha256Hex(plainKey);
    const rec: DeveloperApiKeyRecord = {
      id: newId('key'),
      userId: currentUser.id,
      name,
      prefix: plainKey.slice(0, 16) + '…',
      keyHash,
      scopes: Array.isArray(body.scopes) ? body.scopes.map(String).slice(0, 6) : ['read:profile', 'send:bot_message'],
      webhookUrl,
      active: true,
      lastUsedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.devApiKeys.unshift(rec);
    await adapter.saveDb(db);
    return jsonRes(201, { key: rec, plainKeyOnce: plainKey });
  }

  const devKeyMatch = pathname.match(/^\/api\/developer\/keys\/([^/]+)$/);
  if (devKeyMatch && method === 'DELETE') {
    db.devApiKeys = (db.devApiKeys || []).filter(
      (k) => !(k.id === devKeyMatch[1] && (k.userId === currentUser.id || isOwner))
    );
    await adapter.saveDb(db);
    return jsonRes(200, { deleted: true });
  }

  if (pathname === '/api/developer/webhooks/test' && method === 'POST') {
    const url = String(body.webhookUrl || '').trim();
    if (!url || isSsrfUnsafeUrl(url)) {
      return jsonRes(400, { error: 'Webhook URL must be a valid external HTTPS address.' });
    }
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'nexora.webhook.ping', userId: currentUser.id, timestamp: new Date().toISOString() }),
      });
      return jsonRes(200, { delivered: resp.ok, status: resp.status });
    } catch (err) {
      return jsonRes(502, { delivered: false, error: err instanceof Error ? err.message : 'Webhook request failed.' });
    }
  }

  // =========================================================================
  // OWNER SUPER ADMIN GOVERNANCE: FLAGS, MAINTENANCE, BACKUP, RESTORE, HEALTH
  // =========================================================================
  if (pathname === '/api/owner/platform-config' && method === 'GET') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    return jsonRes(200, { config: db.platformConfig || createDefaultPlatformConfig() });
  }

  if (pathname === '/api/owner/platform-config' && method === 'PATCH') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const prev = db.platformConfig || createDefaultPlatformConfig();
    const next = {
      ...prev,
      maintenanceMode: typeof body.maintenanceMode === 'boolean' ? body.maintenanceMode : prev.maintenanceMode,
      maintenanceMessage:
        typeof body.maintenanceMessage === 'string' && body.maintenanceMessage.trim()
          ? body.maintenanceMessage.trim().slice(0, 240)
          : prev.maintenanceMessage,
      featureFlags:
        body.featureFlags && typeof body.featureFlags === 'object'
          ? { ...prev.featureFlags, ...(body.featureFlags as Partial<typeof prev.featureFlags>) }
          : prev.featureFlags,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.username,
    };
    db.platformConfig = next;
    appendAuditLog(
      db,
      currentUser,
      'platform.config_update',
      'system',
      'platformConfig',
      'Governance',
      `Maintenance=${next.maintenanceMode}`
    );
    await adapter.saveDb(db);
    return jsonRes(200, { config: next });
  }

  if (pathname === '/api/owner/backup' && method === 'GET') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    appendAuditLog(db, currentUser, 'platform.backup_export', 'system', 'database', 'Full Backup', 'Exported JSON backup');
    await adapter.saveDb(db);
    return jsonRes(200, {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'nexora-ecosystem-v2',
      snapshot: db,
    });
  }

  if (pathname === '/api/owner/restore' && method === 'POST') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const snap = (body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : null) as Partial<DatabaseSchema> | null;
    if (!snap || !Array.isArray(snap.users)) {
      return jsonRes(400, { error: 'Invalid NEXORA backup snapshot JSON (missing users collection).' });
    }
    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    const migrated = migrateDatabase(snap);
    if (mode === 'replace') {
      // Preserve current owner access in case backup predated elevation
      const ownerId = currentUser.id;
      Object.assign(db, migrated);
      if (!db.verifiedOwnerIds.includes(ownerId)) db.verifiedOwnerIds.push(ownerId);
    } else {
      // Safe non-destructive merge of key collections
      const mergeById = <T extends { id: string }>(target: T[], incoming: T[]) => {
        const seen = new Set(target.map((x) => x.id));
        for (const item of incoming) {
          if (item?.id && !seen.has(item.id)) {
            target.push(item);
            seen.add(item.id);
          }
        }
      };
      mergeById(db.servers, migrated.servers);
      mergeById(db.channels, migrated.channels);
      mergeById(db.messages, migrated.messages);
      mergeById(db.events, migrated.events);
      mergeById(db.tournaments, migrated.tournaments);
      mergeById(db.miniApps, migrated.miniApps);
      mergeById(db.cloudFiles, migrated.cloudFiles);
    }
    appendAuditLog(db, currentUser, 'platform.restore', 'system', 'database', `Restore (${mode})`, 'Applied JSON backup restore');
    await adapter.saveDb(db);
    return jsonRes(200, { restored: true, mode, usersCount: db.users.length, serversCount: db.servers.length });
  }

  if (pathname === '/api/owner/system-health' && method === 'GET') {
    if (!isOwner) return jsonRes(403, { error: 'Verified Platform Owner required.' });
    const geminiKey = (adapter.getEnv('GEMINI_API_KEY') || '').trim();
    const geminiConfigured = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
    const vapidConfigured = Boolean(
      (adapter.getEnv('VAPID_PUBLIC_KEY') || '').trim() &&
        (adapter.getEnv('VAPID_PRIVATE_KEY') || '').trim()
    );
    const turnConfigured = Boolean((adapter.getEnv('TURN_URLS') || '').trim());
    const topupConfigured = Boolean(
      (adapter.getEnv('TOPUP_SUPPLIER_API_KEY') || db.topupSupplierConfig?.apiKey || '').trim() &&
        (adapter.getEnv('TOPUP_SUPPLIER_API_URL') || db.topupSupplierConfig?.apiBaseUrl || '').trim()
    );
    const firebaseConfigured = Boolean(
      (adapter.getEnv('FIREBASE_PROJECT_ID') || adapter.getEnv('VITE_FIREBASE_PROJECT_ID') || '').trim()
    );
    return jsonRes(200, {
      metrics: {
        users: db.users.length,
        servers: db.servers.length,
        messages: db.messages.length,
        holoRooms: (db.holoRooms || []).length,
        tournaments: (db.tournaments || []).length,
        auctions: (db.auctions || []).length,
        cloudFiles: (db.cloudFiles || []).length,
        miniApps: (db.miniApps || []).length,
        pendingMiniApps: (db.miniApps || []).filter((m) => m.status === 'PENDING_REVIEW').length,
      },
      integrations: {
        geminiAi: { configured: geminiConfigured, status: geminiConfigured ? 'CONFIGURED' : 'NOT CONFIGURED' },
        webPushVapid: { configured: vapidConfigured, status: vapidConfigured ? 'CONFIGURED' : 'NOT CONFIGURED' },
        webrtcTurn: { configured: turnConfigured, status: turnConfigured ? 'CONFIGURED' : 'NOT CONFIGURED (STUN-only)' },
        topupSupplier: { configured: topupConfigured, status: topupConfigured ? 'CONFIGURED' : 'MANUAL / NOT CONFIGURED' },
        firebaseAuth: { configured: firebaseConfigured, status: firebaseConfigured ? 'CONFIGURED' : 'LOCAL AUTH ONLY' },
      },
      errorLogs: (db.systemErrorLogs || []).slice(0, 60),
    });
  }

  return null;
}
