import { apiRequest } from './api';
import type {
  AiMeetingNoteRecord,
  ArcadeScoreRecord,
  AuctionRecord,
  CalendarEventRecord,
  ClanRecord,
  CloudFileRecord,
  CollabWorkspaceRecord,
  CommunityEventRecord,
  CreatorProfileRecord,
  DeveloperApiKeyRecord,
  GiftTransactionRecord,
  HoloRoomRecord,
  MiniAppRecord,
  PlatformConfigState,
  PrivateGroupRecord,
  PublicUser,
  QaQuestionRecord,
  StandalonePollRecord,
  SystemErrorLogRecord,
  TimelinePostRecord,
  TournamentRecord,
  UserAiBotRecord,
  UserUiPreferences,
  WatchPartyRecord,
} from '../types';

export const ecosystemApi = {
  // Preferences & Push & WebRTC
  getPreferences(): Promise<{ preferences: UserUiPreferences }> {
    return apiRequest('/api/preferences');
  },
  updatePreferences(payload: Partial<UserUiPreferences>): Promise<{ preferences: UserUiPreferences }> {
    return apiRequest('/api/preferences', { method: 'PATCH', body: JSON.stringify(payload) });
  },
  getWebRtcIceServers(): Promise<{ iceServers: RTCIceServer[]; turnConfigured: boolean; turnStatus: string }> {
    return apiRequest('/api/webrtc/ice-servers');
  },
  getPushConfig(): Promise<{
    vapidConfigured: boolean;
    vapidPublicKey: string | null;
    fcmConfigured: boolean;
    pushStatus: string;
  }> {
    return apiRequest('/api/push/config');
  },
  subscribePush(payload: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<{
    subscribed: boolean;
    subscriptionCount: number;
  }> {
    return apiRequest('/api/push/subscribe', { method: 'POST', body: JSON.stringify(payload) });
  },
  unsubscribePush(endpoint?: string): Promise<{ unsubscribed: boolean }> {
    return apiRequest('/api/push/subscribe', { method: 'DELETE', body: JSON.stringify({ endpoint }) });
  },
  testPush(): Promise<{
    inAppDelivered: boolean;
    webPushSubscriptions: number;
    vapidConfigured: boolean;
    note: string;
  }> {
    return apiRequest('/api/push/test', { method: 'POST' });
  },

  // Social & Community Modules
  getHoloRooms(): Promise<{ rooms: HoloRoomRecord[] }> {
    return apiRequest('/api/holo-rooms');
  },
  createHoloRoom(payload: {
    title: string;
    description?: string;
    visibility?: 'public' | 'private';
    activeActivity?: HoloRoomRecord['activeActivity'];
    mediaUrl?: string;
  }): Promise<{ room: HoloRoomRecord }> {
    return apiRequest('/api/holo-rooms', { method: 'POST', body: JSON.stringify(payload) });
  },
  joinHoloRoom(id: string, inviteCode?: string): Promise<{ room: HoloRoomRecord }> {
    return apiRequest(`/api/holo-rooms/${id}/join`, { method: 'POST', body: JSON.stringify({ inviteCode }) });
  },
  leaveHoloRoom(id: string): Promise<{ left: boolean }> {
    return apiRequest(`/api/holo-rooms/${id}/leave`, { method: 'POST' });
  },
  sendHoloRoomMessage(id: string, content: string): Promise<{ room: HoloRoomRecord }> {
    return apiRequest(`/api/holo-rooms/${id}/messages`, { method: 'POST', body: JSON.stringify({ content }) });
  },
  getCommunityMap(): Promise<{
    regions: Array<{ id: string; name: string; x: number; y: number }>;
    communities: Array<{
      id: string;
      name: string;
      category: string;
      description: string;
      iconUrl: string | null;
      iconColor: string;
      memberCount: number;
      boostLevel: number;
      verifiedBadge: boolean;
      regionName: string;
      x: number;
      y: number;
    }>;
  }> {
    return apiRequest('/api/community-map');
  },
  getMyCreatorStudio(): Promise<{ profile: CreatorProfileRecord; allCreators: CreatorProfileRecord[] }> {
    return apiRequest('/api/creator/me');
  },
  updateMyCreatorStudio(payload: Partial<CreatorProfileRecord>): Promise<{ profile: CreatorProfileRecord }> {
    return apiRequest('/api/creator/me', { method: 'PUT', body: JSON.stringify(payload) });
  },
  getCreatorBySlug(slug: string): Promise<{ profile: CreatorProfileRecord; creator: PublicUser }> {
    return apiRequest(`/api/creator/slug/${encodeURIComponent(slug)}`);
  },
  addCreatorPortfolioItem(payload: {
    title: string;
    description: string;
    category: string;
    mediaUrl?: string | null;
    externalUrl?: string | null;
  }): Promise<{ profile: CreatorProfileRecord }> {
    return apiRequest('/api/creator/portfolio', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteCreatorPortfolioItem(id: string): Promise<{ profile: CreatorProfileRecord }> {
    return apiRequest(`/api/creator/portfolio/${id}`, { method: 'DELETE' });
  },
  followCreator(userId: string): Promise<{ profile: CreatorProfileRecord }> {
    return apiRequest(`/api/creator/${userId}/follow`, { method: 'POST' });
  },
  getTimeline(scope: 'all' | 'community' | 'newsroom' | 'creator' = 'all'): Promise<{ posts: TimelinePostRecord[] }> {
    return apiRequest(`/api/timeline?scope=${scope}`);
  },
  createTimelinePost(payload: {
    scope: 'community' | 'newsroom' | 'creator';
    title: string;
    body: string;
    category?: string;
    serverId?: string | null;
  }): Promise<{ post: TimelinePostRecord }> {
    return apiRequest('/api/timeline', { method: 'POST', body: JSON.stringify(payload) });
  },
  likeTimelinePost(id: string): Promise<{ post: TimelinePostRecord }> {
    return apiRequest(`/api/timeline/${id}/like`, { method: 'POST' });
  },
  commentTimelinePost(id: string, text: string): Promise<{ post: TimelinePostRecord }> {
    return apiRequest(`/api/timeline/${id}/comments`, { method: 'POST', body: JSON.stringify({ text }) });
  },
  getQaQuestions(): Promise<{ questions: QaQuestionRecord[] }> {
    return apiRequest('/api/qa');
  },
  createQaQuestion(payload: { title: string; body: string; topic: string }): Promise<{ question: QaQuestionRecord }> {
    return apiRequest('/api/qa', { method: 'POST', body: JSON.stringify(payload) });
  },
  upvoteQaQuestion(id: string): Promise<{ question: QaQuestionRecord }> {
    return apiRequest(`/api/qa/${id}/upvote`, { method: 'POST' });
  },
  answerQaQuestion(id: string, body: string): Promise<{ question: QaQuestionRecord }> {
    return apiRequest(`/api/qa/${id}/answers`, { method: 'POST', body: JSON.stringify({ body }) });
  },
  acceptQaAnswer(questionId: string, answerId: string): Promise<{ question: QaQuestionRecord }> {
    return apiRequest(`/api/qa/${questionId}/accept/${answerId}`, { method: 'POST' });
  },
  getPolls(): Promise<{ polls: StandalonePollRecord[] }> {
    return apiRequest('/api/polls');
  },
  createPoll(payload: { question: string; options: string[]; category?: string; multiSelect?: boolean }): Promise<{
    poll: StandalonePollRecord;
  }> {
    return apiRequest('/api/polls', { method: 'POST', body: JSON.stringify(payload) });
  },
  votePoll(pollId: string, optionId: string): Promise<{ poll: StandalonePollRecord }> {
    return apiRequest(`/api/polls/${pollId}/vote`, { method: 'POST', body: JSON.stringify({ optionId }) });
  },
  closePoll(pollId: string): Promise<{ poll: StandalonePollRecord }> {
    return apiRequest(`/api/polls/${pollId}/close`, { method: 'POST' });
  },
  getPrivateGroups(): Promise<{ groups: PrivateGroupRecord[] }> {
    return apiRequest('/api/groups');
  },
  createPrivateGroup(payload: { name: string; kind: PrivateGroupRecord['kind']; description?: string }): Promise<{
    group: PrivateGroupRecord;
  }> {
    return apiRequest('/api/groups', { method: 'POST', body: JSON.stringify(payload) });
  },
  addPrivateGroupMember(groupId: string, identifier: string): Promise<{ group: PrivateGroupRecord }> {
    return apiRequest(`/api/groups/${groupId}/members`, { method: 'POST', body: JSON.stringify({ identifier }) });
  },
  removePrivateGroupMember(groupId: string, userId: string): Promise<{ group: PrivateGroupRecord }> {
    return apiRequest(`/api/groups/${groupId}/members/${userId}`, { method: 'DELETE' });
  },

  // Gaming & Entertainment
  getTournaments(): Promise<{ tournaments: TournamentRecord[] }> {
    return apiRequest('/api/tournaments');
  },
  createTournament(payload: {
    title: string;
    game: string;
    description?: string;
    format?: 'solo' | 'team';
    maxParticipants?: number;
    entryFeeBdt?: number;
    prizePoolBdt?: number;
    startsAt?: string;
  }): Promise<{ tournament: TournamentRecord }> {
    return apiRequest('/api/tournaments', { method: 'POST', body: JSON.stringify(payload) });
  },
  joinTournament(id: string, teamName?: string): Promise<{ tournament: TournamentRecord }> {
    return apiRequest(`/api/tournaments/${id}/join`, { method: 'POST', body: JSON.stringify({ teamName }) });
  },
  startTournament(id: string): Promise<{ tournament: TournamentRecord }> {
    return apiRequest(`/api/tournaments/${id}/start`, { method: 'POST' });
  },
  recordTournamentWinner(
    tournamentId: string,
    matchId: string,
    winnerId: string,
    scoreText?: string
  ): Promise<{ tournament: TournamentRecord }> {
    return apiRequest(`/api/tournaments/${tournamentId}/matches/${matchId}/winner`, {
      method: 'POST',
      body: JSON.stringify({ winnerId, scoreText }),
    });
  },
  cancelTournament(id: string): Promise<{ tournament: TournamentRecord }> {
    return apiRequest(`/api/tournaments/${id}/cancel`, { method: 'POST' });
  },
  getArcadeLeaderboard(gameId = 'all'): Promise<{ scores: ArcadeScoreRecord[] }> {
    return apiRequest(`/api/arcade/leaderboard?gameId=${encodeURIComponent(gameId)}`);
  },
  submitArcadeScore(payload: {
    gameId: ArcadeScoreRecord['gameId'];
    score: number;
    won: boolean;
    durationMs: number;
  }): Promise<{ record: ArcadeScoreRecord; xp: number; level: number }> {
    return apiRequest('/api/arcade/score', { method: 'POST', body: JSON.stringify(payload) });
  },
  getGamingStats(): Promise<{
    gamesPlayed: number;
    wins: number;
    winRate: number;
    bestScore: number;
    tournamentsJoined: number;
    tournamentWins: number;
    xp: number;
    level: number;
    streakDays: number;
    clan: ClanRecord | null;
  }> {
    return apiRequest('/api/gaming/stats');
  },
  getWatchParties(): Promise<{ parties: WatchPartyRecord[] }> {
    return apiRequest('/api/watch-parties');
  },
  createWatchParty(payload: { title: string; mediaUrl: string; visibility?: 'public' | 'friends' }): Promise<{
    party: WatchPartyRecord;
  }> {
    return apiRequest('/api/watch-parties', { method: 'POST', body: JSON.stringify(payload) });
  },
  syncWatchParty(id: string, payload: { playbackState?: 'playing' | 'paused'; positionSec?: number }): Promise<{
    party: WatchPartyRecord;
  }> {
    return apiRequest(`/api/watch-parties/${id}/sync`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  chatWatchParty(id: string, content: string): Promise<{ party: WatchPartyRecord }> {
    return apiRequest(`/api/watch-parties/${id}/chat`, { method: 'POST', body: JSON.stringify({ content }) });
  },
  getClans(): Promise<{ clans: ClanRecord[] }> {
    return apiRequest('/api/clans');
  },
  createClan(payload: { name: string; tag: string; description?: string; badgeColor?: string }): Promise<{
    clan: ClanRecord;
  }> {
    return apiRequest('/api/clans', { method: 'POST', body: JSON.stringify(payload) });
  },
  joinClan(id: string): Promise<{ clan: ClanRecord }> {
    return apiRequest(`/api/clans/${id}/join`, { method: 'POST' });
  },
  leaveClan(id: string): Promise<{ left: boolean }> {
    return apiRequest(`/api/clans/${id}/leave`, { method: 'POST' });
  },
  getMissions(): Promise<{
    missions: Array<{
      id: string;
      kind: 'daily' | 'weekly';
      title: string;
      description: string;
      target: number;
      xpReward: number;
      current: number;
      completed: boolean;
      claimed: boolean;
    }>;
    dailyMystery: { date: string; prompt: string; hint: string; solvedToday: boolean; rewardXp: number };
  }> {
    return apiRequest('/api/missions');
  },
  claimMission(id: string): Promise<{ claimed: boolean; xpGranted: number; xp: number; level: number }> {
    return apiRequest(`/api/missions/${id}/claim`, { method: 'POST' });
  },
  solveDailyMystery(answer: string): Promise<{ solved: boolean; xpGranted: number; xp: number; level: number }> {
    return apiRequest('/api/daily-mystery/solve', { method: 'POST', body: JSON.stringify({ answer }) });
  },

  // AI & Recommendations
  askCompanion(message: string, mode = 'productivity'): Promise<{ reply: string; configured: boolean }> {
    return apiRequest('/api/ai/companion', { method: 'POST', body: JSON.stringify({ message, mode }) });
  },
  getMeetingNotes(): Promise<{ notes: AiMeetingNoteRecord[] }> {
    return apiRequest('/api/ai/meeting-notes');
  },
  createMeetingNote(payload: { title: string; transcript: string; allParticipantsConsented: boolean }): Promise<{
    note: AiMeetingNoteRecord;
  }> {
    return apiRequest('/api/ai/meeting-notes', { method: 'POST', body: JSON.stringify(payload) });
  },
  getAiBots(): Promise<{ bots: UserAiBotRecord[] }> {
    return apiRequest('/api/ai/bots');
  },
  createAiBot(payload: {
    name: string;
    serverId: string;
    triggerType: UserAiBotRecord['triggerType'];
    triggerValue: string;
    responseTemplate: string;
    useAiEnhance?: boolean;
  }): Promise<{ bot: UserAiBotRecord }> {
    return apiRequest('/api/ai/bots', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateAiBot(id: string, payload: { enabled?: boolean; responseTemplate?: string }): Promise<{ bot: UserAiBotRecord }> {
    return apiRequest(`/api/ai/bots/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  deleteAiBot(id: string): Promise<{ deleted: boolean }> {
    return apiRequest(`/api/ai/bots/${id}`, { method: 'DELETE' });
  },
  generateCreativeConcept(prompt: string, kind: string): Promise<{
    configured: boolean;
    imageGenerationAvailable: boolean;
    notice: string;
    designBrief: string;
    prompt: string;
    kind: string;
  }> {
    return apiRequest('/api/ai/creative-studio', { method: 'POST', body: JSON.stringify({ prompt, kind }) });
  },
  getRecommendations(): Promise<{
    suggestedServers: Array<{ id: string; name: string; category: string; memberCount: number; iconColor: string }>;
    suggestedEvents: CommunityEventRecord[];
    suggestedApps: MiniAppRecord[];
    nitroRecommended: boolean;
  }> {
    return apiRequest('/api/recommendations');
  },

  // Economy, Auctions, Gifts, Mini Apps
  getAuctions(): Promise<{ auctions: AuctionRecord[] }> {
    return apiRequest('/api/auctions');
  },
  createAuction(payload: {
    title: string;
    description: string;
    itemCategory: string;
    startingBidBdt: number;
    durationHours: number;
  }): Promise<{ auction: AuctionRecord }> {
    return apiRequest('/api/auctions', { method: 'POST', body: JSON.stringify(payload) });
  },
  bidAuction(id: string, amountBdt: number): Promise<{ auction: AuctionRecord }> {
    return apiRequest(`/api/auctions/${id}/bid`, { method: 'POST', body: JSON.stringify({ amountBdt }) });
  },
  settleAuction(id: string): Promise<{ auction: AuctionRecord }> {
    return apiRequest(`/api/auctions/${id}/settle`, { method: 'POST' });
  },
  cancelAuction(id: string): Promise<{ auction: AuctionRecord }> {
    return apiRequest(`/api/auctions/${id}/cancel`, { method: 'POST' });
  },
  getMiniApps(): Promise<{ apps: MiniAppRecord[] }> {
    return apiRequest('/api/mini-apps');
  },
  submitMiniApp(payload: {
    name: string;
    tagline: string;
    description: string;
    category: MiniAppRecord['category'];
    launchUrl: string;
  }): Promise<{ app: MiniAppRecord }> {
    return apiRequest('/api/mini-apps', { method: 'POST', body: JSON.stringify(payload) });
  },
  launchMiniApp(id: string): Promise<{ app: MiniAppRecord }> {
    return apiRequest(`/api/mini-apps/${id}/launch`, { method: 'POST' });
  },
  reviewOwnerMiniApp(id: string, status: 'APPROVED' | 'REJECTED', rejectReason?: string): Promise<{ app: MiniAppRecord }> {
    return apiRequest(`/api/owner/mini-apps/${id}`, { method: 'PATCH', body: JSON.stringify({ status, rejectReason }) });
  },
  getGifts(): Promise<{ gifts: GiftTransactionRecord[] }> {
    return apiRequest('/api/gifts');
  },
  sendGift(payload: {
    recipientId: string;
    giftType: GiftTransactionRecord['giftType'];
    amountBdt?: number;
    itemId?: string;
    message?: string;
  }): Promise<{ gift: GiftTransactionRecord }> {
    return apiRequest('/api/gifts', { method: 'POST', body: JSON.stringify(payload) });
  },

  // Productivity, Cloud, Calendar, Life Dashboard, Developer Hub
  getWorkspaces(): Promise<{ workspaces: CollabWorkspaceRecord[] }> {
    return apiRequest('/api/workspaces');
  },
  createWorkspace(payload: { title: string; description?: string }): Promise<{ workspace: CollabWorkspaceRecord }> {
    return apiRequest('/api/workspaces', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateWorkspace(
    id: string,
    payload: { notesMarkdown?: string; tasks?: CollabWorkspaceRecord['tasks']; addMemberIdentifier?: string }
  ): Promise<{ workspace: CollabWorkspaceRecord }> {
    return apiRequest(`/api/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  getCloudFiles(): Promise<{
    myFiles: CloudFileRecord[];
    sharedWithMe: CloudFileRecord[];
    usedBytes: number;
    quotaBytes: number;
  }> {
    return apiRequest('/api/cloud/files');
  },
  createCloudFile(payload: {
    fileName: string;
    folderName: string;
    url: string;
    mimeType: string;
    sizeBytes: number;
    shareMode?: CloudFileRecord['shareMode'];
  }): Promise<{ file: CloudFileRecord; usedBytes: number; quotaBytes: number }> {
    return apiRequest('/api/cloud/files', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateCloudFile(
    id: string,
    payload: { folderName?: string; shareMode?: CloudFileRecord['shareMode']; shareWithIdentifier?: string }
  ): Promise<{ file: CloudFileRecord }> {
    return apiRequest(`/api/cloud/files/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  deleteCloudFile(id: string): Promise<{ deleted: boolean }> {
    return apiRequest(`/api/cloud/files/${id}`, { method: 'DELETE' });
  },
  getCalendarEvents(): Promise<{ events: CalendarEventRecord[] }> {
    return apiRequest('/api/calendar');
  },
  createCalendarEvent(payload: {
    title: string;
    category: CalendarEventRecord['category'];
    startsAt: string;
    notes?: string;
  }): Promise<{ event: CalendarEventRecord }> {
    return apiRequest('/api/calendar', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteCalendarEvent(id: string): Promise<{ deleted: boolean }> {
    return apiRequest(`/api/calendar/${id}`, { method: 'DELETE' });
  },
  getLifeDashboard(): Promise<{
    balanceBdt: number;
    xp: number;
    level: number;
    streakDays: number;
    openTasks: number;
    upcomingCalendar: CalendarEventRecord[];
    cloudUsedBytes: number;
    cloudQuotaBytes: number;
    unreadNotifications: number;
  }> {
    return apiRequest('/api/life-dashboard');
  },
  exportMyAccountBackup(): Promise<Record<string, unknown>> {
    return apiRequest('/api/account/export');
  },
  getDevApiKeys(): Promise<{ keys: DeveloperApiKeyRecord[] }> {
    return apiRequest('/api/developer/keys');
  },
  createDevApiKey(payload: { name: string; webhookUrl?: string; scopes?: string[] }): Promise<{
    key: DeveloperApiKeyRecord;
    plainKeyOnce: string;
  }> {
    return apiRequest('/api/developer/keys', { method: 'POST', body: JSON.stringify(payload) });
  },
  deleteDevApiKey(id: string): Promise<{ deleted: boolean }> {
    return apiRequest(`/api/developer/keys/${id}`, { method: 'DELETE' });
  },
  testWebhook(webhookUrl: string): Promise<{ delivered: boolean; status?: number; error?: string }> {
    return apiRequest('/api/developer/webhooks/test', { method: 'POST', body: JSON.stringify({ webhookUrl }) });
  },

  // Owner Governance & System Health
  getOwnerPlatformConfig(): Promise<{ config: PlatformConfigState }> {
    return apiRequest('/api/owner/platform-config');
  },
  updateOwnerPlatformConfig(payload: {
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
    featureFlags?: Partial<PlatformConfigState['featureFlags']>;
  }): Promise<{ config: PlatformConfigState }> {
    return apiRequest('/api/owner/platform-config', { method: 'PATCH', body: JSON.stringify(payload) });
  },
  exportOwnerFullBackup(): Promise<{ exportedAt: string; schemaVersion: string; snapshot: unknown }> {
    return apiRequest('/api/owner/backup');
  },
  restoreOwnerFullBackup(snapshot: unknown, mode: 'merge' | 'replace' = 'merge'): Promise<{
    restored: boolean;
    mode: string;
    usersCount: number;
    serversCount: number;
  }> {
    return apiRequest('/api/owner/restore', { method: 'POST', body: JSON.stringify({ snapshot, mode }) });
  },
  getOwnerSystemHealth(): Promise<{
    metrics: Record<string, number>;
    integrations: Record<string, { configured: boolean; status: string }>;
    errorLogs: SystemErrorLogRecord[];
  }> {
    return apiRequest('/api/owner/system-health');
  },
};
