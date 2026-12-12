import type {
  FeatureLabDifficulty,
  FeatureLabItem,
  FeatureLabStatus,
  FeatureLabTier,
} from '../types.ts';

export type RawFeatureTuple = readonly [
  name: string,
  shortDescription: string,
  howItWorks: string,
  userBenefit: string,
  difficulty: FeatureLabDifficulty,
  priority: number,
  tier: FeatureLabTier,
  status: FeatureLabStatus,
  progressPct: number,
  externalApis?: readonly string[],
  dependencies?: readonly string[],
];

export const FEATURE_LAB_CATEGORIES: readonly string[] = [
  'Social Networking',
  'Private Messaging',
  'Group Messaging',
  'Voice Communication',
  'Video Communication',
  'Live Streaming',
  'Stories and Status',
  'Social Media Feed',
  'Friend Discovery',
  'Community Management',
  'Community Discovery',
  'Community Events',
  'Community Moderation',
  'Community Automation',
  'Gaming Platform',
  'Esports Tournaments',
  'Gaming Clans',
  'Gaming Statistics',
  'Mini Games',
  'Gaming Entertainment',
  'Artificial Intelligence',
  'AI Personal Assistant',
  'AI Creative Studio',
  'AI Developer Tools',
  'AI Learning Tools',
  'AI Productivity',
  'Creator Platform',
  'Creator Monetization',
  'Content Publishing',
  'Digital Media Studio',
  'Digital Marketplace',
  'Virtual Economy',
  'Digital Wallet',
  'Membership and Subscription',
  'Digital Collectibles',
  'Profile Customization',
  'Avatar and Identity',
  'Themes and Decorations',
  'Digital Fashion',
  'Virtual Worlds',
  'Virtual Cities',
  'Virtual Rooms',
  'Mini Applications',
  'Developer Ecosystem',
  'API and Integrations',
  'Productivity Workspace',
  'Cloud Storage',
  'Calendar and Scheduling',
  'Education Platform',
  'Collaboration Tools',
  'Personal Dashboard',
  'Security and Privacy',
  'Account Management',
  'Notifications and Automation',
  'Customer Support',
  'Analytics and Insights',
  'Rewards and Achievements',
  'Search and Discovery',
  'Accessibility and Localization',
  'Experimental Future Technology',
];

export function buildCategoryFeatures(
  categoryNumber: number,
  category: string,
  phase: number,
  backendServices: readonly string[],
  databaseRequirements: readonly string[],
  defaultExternalApis: readonly string[],
  defaultDependencies: readonly string[],
  rows: readonly RawFeatureTuple[]
): FeatureLabItem[] {
  const startNum = (categoryNumber - 1) * 20;
  return rows.map((row, idx) => {
    const seq = startNum + idx + 1;
    const status = row[7];
    const versionTag =
      status === 'COMPLETED'
        ? 'v2.0-live'
        : status === 'TESTING'
        ? 'v2.1-rc'
        : status === 'IN DEVELOPMENT'
        ? 'v2.2-dev'
        : status === 'APPROVED'
        ? 'v2.5-approved'
        : status === 'PLANNED'
        ? `v3.${phase}-plan`
        : status === 'NOT CONFIGURED'
        ? 'env-required'
        : 'backlog';
    return {
      id: `NXF-${String(seq).padStart(4, '0')}`,
      categoryNumber,
      category,
      name: row[0],
      shortDescription: row[1],
      howItWorks: row[2],
      userBenefit: row[3],
      backendServices: [...backendServices],
      databaseRequirements: [...databaseRequirements],
      difficulty: row[4],
      priority: row[5],
      phase,
      tier: row[6],
      dependencies: row[10] ? [...row[10]] : [...defaultDependencies],
      externalApis: row[9] ? [...row[9]] : [...defaultExternalApis],
      defaultStatus: status,
      progressPct: row[8],
      versionTag,
    };
  });
}
