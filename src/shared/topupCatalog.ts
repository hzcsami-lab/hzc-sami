import type { TopupCategoryId, TopupPackageRecord } from '../types.ts';

export const TOPUP_CATEGORIES: Array<{
  id: TopupCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  requiresUid: boolean;
}> = [
  {
    id: 'weekly_monthly',
    label: 'Weekly & Monthly',
    shortLabel: 'Memberships',
    description: 'Discounted Free Fire Weekly and Monthly Membership passes delivered directly by Player UID.',
    requiresUid: true,
  },
  {
    id: 'weekly_lite',
    label: 'Weekly Lite',
    shortLabel: 'Weekly Lite',
    description: 'Affordable Weekly Lite stacks with 15% discounted pricing directly to your Free Fire UID.',
    requiresUid: true,
  },
  {
    id: 'level_up_pass',
    label: 'Level Up Pass',
    shortLabel: 'Level Up Pass',
    description: 'Unlock milestone Level Up diamond tiers for your Free Fire account UID.',
    requiresUid: true,
  },
  {
    id: 'uid_topup',
    label: 'UID Topup',
    shortLabel: 'UID Diamonds',
    description: 'Direct Free Fire diamond packages from 25 up to 10,120 Diamonds at 15% discounted rates.',
    requiresUid: true,
  },
  {
    id: 'unipin_voucher',
    label: 'Unipin Voucher',
    shortLabel: 'Unipin Voucher',
    description: 'Redeemable Free Fire Unipin diamond and membership vouchers with multi-quantity checkout.',
    requiresUid: false,
  },
];

function pkg(
  id: string,
  category: TopupCategoryId,
  name: string,
  priceBdt: number,
  diamonds: number | null,
  sortOrder: number,
  options?: { requiresUid?: boolean; allowQuantity?: boolean; maxQuantity?: number; badge?: string | null; description?: string }
): TopupPackageRecord {
  const isVoucher = category === 'unipin_voucher';
  return {
    id,
    category,
    name,
    diamonds,
    priceBdt,
    requiresUid: options?.requiresUid ?? !isVoucher,
    allowQuantity: options?.allowQuantity ?? isVoucher,
    maxQuantity: options?.maxQuantity ?? (isVoucher ? 10 : 5),
    sortOrder,
    active: true,
    badge: options?.badge ?? null,
    description: options?.description,
  };
}

/**
 * Exact 56-package catalog with final 15%-reduced BDT prices from Phase 4 specification.
 */
export const DEFAULT_TOPUP_PACKAGES: TopupPackageRecord[] = [
  // CATEGORY 1 — WEEKLY & MONTHLY (9 packages)
  pkg('ff_wm_weekly', 'weekly_monthly', 'Weekly Membership', 134, 450, 1, { badge: 'Popular', allowQuantity: true }),
  pkg('ff_wm_monthly', 'weekly_monthly', 'Monthly Membership', 672, 2600, 2, { badge: 'Best Value', allowQuantity: true }),
  pkg('ff_wm_2x_weekly', 'weekly_monthly', '2x Weekly Membership', 269, 900, 3),
  pkg('ff_wm_2x_monthly', 'weekly_monthly', '2x Monthly Membership', 1343, 5200, 4),
  pkg('ff_wm_3x_weekly', 'weekly_monthly', '3x Weekly Membership', 403, 1350, 5),
  pkg('ff_wm_4x_weekly', 'weekly_monthly', '4x Weekly Membership', 537, 1800, 6),
  pkg('ff_wm_5x_weekly', 'weekly_monthly', '5x Weekly Membership', 672, 2250, 7),
  pkg('ff_wm_1w_1m', 'weekly_monthly', '1 Weekly + 1 Monthly', 806, 3050, 8, { badge: 'Combo' }),
  pkg('ff_wm_4w_1m', 'weekly_monthly', '4 Weekly + 1 Monthly', 1209, 4400, 9, { badge: 'Pro Combo' }),

  // CATEGORY 2 — WEEKLY LITE (8 packages)
  pkg('ff_wl_1x', 'weekly_lite', 'Weekly Lite', 35, null, 10, { badge: 'Starter', allowQuantity: true }),
  pkg('ff_wl_2x', 'weekly_lite', '2x Weekly Lite', 70, null, 11),
  pkg('ff_wl_3x', 'weekly_lite', '3x Weekly Lite', 105, null, 12),
  pkg('ff_wl_4x', 'weekly_lite', '4x Weekly Lite', 139, null, 13),
  pkg('ff_wl_5x', 'weekly_lite', '5x Weekly Lite', 174, null, 14),
  pkg('ff_wl_6x', 'weekly_lite', '6x Weekly Lite', 209, null, 15),
  pkg('ff_wl_8x', 'weekly_lite', '8x Weekly Lite', 279, null, 16),
  pkg('ff_wl_10x', 'weekly_lite', '10x Weekly Lite', 348, null, 17, { badge: 'Max Stack' }),

  // CATEGORY 3 — LEVEL UP PASS (7 packages)
  pkg('ff_lup_6', 'level_up_pass', 'Level 6 (120 Diamonds)', 34, 120, 20),
  pkg('ff_lup_10', 'level_up_pass', 'Level 10 (200 Diamonds)', 60, 200, 21),
  pkg('ff_lup_15', 'level_up_pass', 'Level 15 (200 Diamonds)', 60, 200, 22),
  pkg('ff_lup_20', 'level_up_pass', 'Level 20 (200 Diamonds)', 60, 200, 23),
  pkg('ff_lup_25', 'level_up_pass', 'Level 25 (200 Diamonds)', 60, 200, 24),
  pkg('ff_lup_30', 'level_up_pass', 'Level 30 (350 Diamonds)', 83, 350, 25),
  pkg('ff_lup_all', 'level_up_pass', 'All Level Up Pass (1270 Diamonds)', 355, 1270, 26, { badge: 'Full Pass' }),

  // CATEGORY 4 — UID TOPUP (23 packages)
  pkg('ff_uid_25', 'uid_topup', '25 Diamonds', 19, 25, 30),
  pkg('ff_uid_50', 'uid_topup', '50 Diamonds', 31, 50, 31),
  pkg('ff_uid_75', 'uid_topup', '75 Diamonds', 49, 75, 32),
  pkg('ff_uid_100', 'uid_topup', '100 Diamonds', 61, 100, 33),
  pkg('ff_uid_115', 'uid_topup', '115 Diamonds', 67, 115, 34, { badge: 'Popular' }),
  pkg('ff_uid_240', 'uid_topup', '240 Diamonds', 134, 240, 35),
  pkg('ff_uid_355', 'uid_topup', '355 Diamonds', 201, 355, 36),
  pkg('ff_uid_480', 'uid_topup', '480 Diamonds', 269, 480, 37),
  pkg('ff_uid_505', 'uid_topup', '505 Diamonds', 287, 505, 38),
  pkg('ff_uid_610', 'uid_topup', '610 Diamonds', 340, 610, 39, { badge: 'Popular' }),
  pkg('ff_uid_725', 'uid_topup', '725 Diamonds', 408, 725, 40),
  pkg('ff_uid_850', 'uid_topup', '850 Diamonds', 476, 850, 41),
  pkg('ff_uid_1090', 'uid_topup', '1090 Diamonds', 609, 1090, 42),
  pkg('ff_uid_1240', 'uid_topup', '1240 Diamonds', 680, 1240, 43, { badge: 'Top Pick' }),
  pkg('ff_uid_1595', 'uid_topup', '1595 Diamonds', 888, 1595, 44),
  pkg('ff_uid_1850', 'uid_topup', '1850 Diamonds', 1028, 1850, 45),
  pkg('ff_uid_2090', 'uid_topup', '2090 Diamonds', 1148, 2090, 46),
  pkg('ff_uid_2530', 'uid_topup', '2530 Diamonds', 1368, 2530, 47, { badge: 'Value' }),
  pkg('ff_uid_3140', 'uid_topup', '3140 Diamonds', 1717, 3140, 48),
  pkg('ff_uid_4380', 'uid_topup', '4380 Diamonds', 2406, 4380, 49),
  pkg('ff_uid_5060', 'uid_topup', '5060 Diamonds', 2737, 5060, 50),
  pkg('ff_uid_7590', 'uid_topup', '7590 Diamonds', 4106, 7590, 51),
  pkg('ff_uid_10120', 'uid_topup', '10120 Diamonds', 5474, 10120, 52, { badge: 'Mega Pack' }),

  // CATEGORY 5 — UNIPIN VOUCHER (9 packages)
  pkg('ff_uni_25', 'unipin_voucher', '25 Diamond Voucher', 19, 25, 60),
  pkg('ff_uni_50', 'unipin_voucher', '50 Diamond Voucher', 31, 50, 61),
  pkg('ff_uni_115', 'unipin_voucher', '115 Diamond Voucher', 67, 115, 62),
  pkg('ff_uni_240', 'unipin_voucher', '240 Diamond Voucher', 134, 240, 63),
  pkg('ff_uni_610', 'unipin_voucher', '610 Diamond Voucher', 340, 610, 64),
  pkg('ff_uni_1240', 'unipin_voucher', '1240 Diamond Voucher', 680, 1240, 65),
  pkg('ff_uni_2530', 'unipin_voucher', '2530 Diamond Voucher', 1368, 2530, 66),
  pkg('ff_uni_weekly', 'unipin_voucher', 'Weekly Membership Voucher', 134, 450, 67),
  pkg('ff_uni_monthly', 'unipin_voucher', 'Monthly Membership Voucher', 672, 2600, 68),
];
