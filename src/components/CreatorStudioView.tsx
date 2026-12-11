import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Heart,
  Menu,
  Palette,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type { CreatorProfileRecord, PublicUser } from '../types';
import { Avatar } from './Avatar';

interface CreatorStudioViewProps {
  currentUser: PublicUser;
  onOpenMobileNav: () => void;
}

export function CreatorStudioView({ currentUser, onOpenMobileNav }: CreatorStudioViewProps) {
  const [tab, setTab] = useState<'studio' | 'showcase' | 'preview'>('studio');
  const [profile, setProfile] = useState<CreatorProfileRecord | null>(null);
  const [allCreators, setAllCreators] = useState<CreatorProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit profile form
  const [slug, setSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [themeColor, setThemeColor] = useState('#6D5DF6');
  const [saving, setSaving] = useState(false);

  // Add portfolio form
  const [itemTitle, setItemTitle] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCat, setItemCat] = useState('Design');
  const [itemUrl, setItemUrl] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  // Public preview lookup
  const [lookupSlug, setLookupSlug] = useState('');
  const [previewData, setPreviewData] = useState<{
    profile: CreatorProfileRecord;
    creator: PublicUser;
  } | null>(null);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getMyCreatorStudio();
      setProfile(res.profile);
      setAllCreators(res.allCreators);
      setSlug(res.profile.slug);
      setDisplayName(res.profile.displayName);
      setHeadline(res.profile.headline);
      setThemeColor(res.profile.themeColor || '#6D5DF6');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Creator Studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.updateMyCreatorStudio({
        slug,
        displayName,
        headline,
        themeColor,
      });
      setProfile(res.profile);
      setSlug(res.profile.slug);
      setNotice(`Creator mini-website saved (/creator/${res.profile.slug}).`);
      void loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update creator page.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPortfolio(e: FormEvent) {
    e.preventDefault();
    if (!itemTitle.trim()) return;
    setAddingItem(true);
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.addCreatorPortfolioItem({
        title: itemTitle.trim(),
        description: itemDesc.trim(),
        category: itemCat,
        externalUrl: itemUrl.trim() || null,
      });
      setProfile(res.profile);
      setItemTitle('');
      setItemDesc('');
      setItemUrl('');
      setNotice('Portfolio showcase item published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add portfolio item.');
    } finally {
      setAddingItem(false);
    }
  }

  async function handleDeleteItem(id: string) {
    setError(null);
    try {
      const res = await ecosystemApi.deleteCreatorPortfolioItem(id);
      setProfile(res.profile);
      setNotice('Portfolio item removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove item.');
    }
  }

  async function openPublicCreator(targetSlug: string) {
    setError(null);
    try {
      const res = await ecosystemApi.getCreatorBySlug(targetSlug);
      setPreviewData(res);
      setTab('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Creator profile not found.');
    }
  }

  async function handleFollow(userId: string) {
    setError(null);
    try {
      const res = await ecosystemApi.followCreator(userId);
      setAllCreators((prev) => prev.map((c) => (c.userId === userId ? res.profile : c)));
      if (previewData && previewData.profile.userId === userId) {
        setPreviewData({ ...previewData, profile: res.profile });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update follow state.');
    }
  }

  const totalLikes =
    profile?.portfolio.reduce((sum, item) => sum + (item.likes?.length || 0), 0) || 0;

  return (
    <div className="flex-1 flex flex-col bg-[#1B1C21] min-w-0 h-full overflow-hidden">
      <header className="h-[52px] shrink-0 px-3 sm:px-5 border-b border-white/[0.06] bg-[#16171B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Palette className="w-4 h-4 text-[#22D3EE] shrink-0" />
          <h1 className="font-display font-bold text-sm sm:text-base text-white truncate">
            NEXORA Creator Studio
          </h1>
        </div>
        {profile && (
          <button
            type="button"
            onClick={() => void openPublicCreator(profile.slug)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#212329] border border-white/10 hover:border-[#22D3EE]/40 text-xs font-medium text-[#22D3EE] cursor-pointer whitespace-nowrap"
          >
            Preview Public Page
          </button>
        )}
      </header>

      <div className="px-4 py-2.5 bg-[#16171B] border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto">
        {[
          { id: 'studio', label: 'My Mini-Website & Portfolio' },
          { id: 'showcase', label: `Creator Directory (${allCreators.length})` },
          { id: 'preview', label: 'Public Page Preview' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white'
                : 'bg-[#111214] text-zinc-400 hover:text-white border border-white/[0.06]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {loading ? (
          <div className="text-xs text-zinc-400 py-12 text-center">Loading Creator Studio...</div>
        ) : tab === 'studio' && profile ? (
          <div className="space-y-6 max-w-5xl">
            {/* Analytics KPI Strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
                <div className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#22D3EE]" />
                  <span>Page Views</span>
                </div>
                <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-white">
                  {profile.viewsCount}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
                <div className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#6D5DF6]" />
                  <span>Followers</span>
                </div>
                <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-white">
                  {profile.followerIds.length}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06]">
                <div className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-400" />
                  <span>Showcase Items</span>
                </div>
                <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-white">
                  {profile.portfolio.length}{' '}
                  <span className="text-xs font-normal text-zinc-400">({totalLikes} likes)</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Mini-Website Settings */}
              <form
                onSubmit={handleSaveProfile}
                className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4"
              >
                <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
                  <Sparkles className="w-4 h-4 text-[#6D5DF6]" />
                  <span>Personal Mini-Website Settings</span>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">Public Creator Handle (Slug)</label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="your-handle"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">Display Name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">Headline & Bio</label>
                  <textarea
                    rows={3}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Creator, 3D artist, tournament organizer..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">Accent Theme Color</label>
                  <div className="flex items-center gap-2">
                    {['#6D5DF6', '#3B82F6', '#06B6D4', '#EC4899', '#10B981', '#F59E0B'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setThemeColor(c)}
                        style={{ backgroundColor: c }}
                        className={`w-8 h-8 rounded-lg cursor-pointer ${
                          themeColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#16171B]' : 'opacity-75'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6D5DF6] hover:brightness-110 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Mini-Website'}
                </button>
              </form>

              {/* Add Portfolio Item */}
              <form
                onSubmit={handleAddPortfolio}
                className="p-5 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-4"
              >
                <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
                  <Plus className="w-4 h-4 text-[#22D3EE]" />
                  <span>Add Portfolio Showcase Item</span>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">Project Title</label>
                  <input
                    type="text"
                    required
                    value={itemTitle}
                    onChange={(e) => setItemTitle(e.target.value)}
                    placeholder="e.g. Cyberpunk Avatar Pack"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-400">Category</label>
                    <select
                      value={itemCat}
                      onChange={(e) => setItemCat(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                    >
                      <option value="Design">Design</option>
                      <option value="Development">Development</option>
                      <option value="Music">Music</option>
                      <option value="Gaming">Gaming</option>
                      <option value="Education">Education</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-400">External URL (HTTPS)</label>
                    <input
                      type="url"
                      value={itemUrl}
                      onChange={(e) => setItemUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">Description</label>
                  <textarea
                    rows={3}
                    value={itemDesc}
                    onChange={(e) => setItemDesc(e.target.value)}
                    placeholder="Describe what you built or published..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingItem || !itemTitle.trim()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#3B82F6] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {addingItem ? 'Publishing...' : 'Add Showcase Item'}
                </button>
              </form>
            </div>

            {/* Existing Portfolio Items */}
            <div className="space-y-3">
              <h2 className="font-display font-bold text-sm text-white">Published Portfolio Items</h2>
              {profile.portfolio.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#16171B] border border-white/[0.06] text-xs text-zinc-400 text-center">
                  No portfolio items yet. Add your first creation above.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {profile.portfolio.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl bg-[#16171B] border border-white/[0.06] flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-semibold text-sm text-white">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-[#22D3EE]">{item.category}</span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-zinc-300 leading-relaxed">{item.description}</p>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
                        {item.externalUrl ? (
                          <a
                            href={item.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#22D3EE] hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open Link</span>
                          </a>
                        ) : (
                          <span className="text-zinc-500">NEXORA Showcase</span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteItem(item.id)}
                          className="text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : tab === 'showcase' ? (
          <div className="space-y-4 max-w-5xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupSlug}
                  onChange={(e) => setLookupSlug(e.target.value)}
                  placeholder="Open creator by handle slug..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#16171B] border border-white/10 text-sm text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => lookupSlug.trim() && void openPublicCreator(lookupSlug.trim())}
                className="min-h-[42px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                Open Page
              </button>
            </div>

            {allCreators.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400">
                No creator mini-websites published yet. Save yours in the first tab to appear here!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {allCreators.map((c) => {
                  const isFollowing = c.followerIds.includes(currentUser.id);
                  return (
                    <div
                      key={c.userId}
                      className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.06] space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-white truncate">
                            {c.displayName}
                          </span>
                          <span
                            style={{ backgroundColor: c.themeColor || '#6D5DF6' }}
                            className="w-3 h-3 rounded-full shrink-0"
                          />
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#22D3EE]">
                          /creator/{c.slug}
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-2">
                          {c.headline || 'NEXORA Community Creator'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
                        <span className="text-zinc-400 font-mono-tabular">
                          {c.followerIds.length} followers · {c.portfolio.length} items
                        </span>
                        <div className="flex items-center gap-1.5">
                          {c.userId !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => void handleFollow(c.userId)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                                isFollowing
                                  ? 'bg-[#212329] text-zinc-300 border border-white/10'
                                  : 'bg-[#6D5DF6] text-white'
                              }`}
                            >
                              {isFollowing ? 'Following' : 'Follow'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openPublicCreator(c.slug)}
                            className="px-2.5 py-1 rounded-lg bg-[#212329] text-[#22D3EE] border border-white/10 cursor-pointer"
                          >
                            Visit
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-4xl space-y-5">
            {!previewData ? (
              <div className="p-8 rounded-2xl bg-[#16171B] border border-white/[0.06] text-center text-xs text-zinc-400 space-y-3">
                <p>Select any creator from the directory or click “Preview Public Page” above.</p>
                {profile && (
                  <button
                    type="button"
                    onClick={() => void openPublicCreator(profile.slug)}
                    className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
                  >
                    Load My Public Page
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div
                  style={{
                    background: `linear-gradient(135deg, ${previewData.profile.themeColor || '#6D5DF6'}40, #111214)`,
                  }}
                  className="p-6 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    <Avatar
                      src={previewData.creator.avatarUrl}
                      username={previewData.creator.username}
                      size="lg"
                    />
                    <div>
                      <h2 className="font-display text-xl font-bold text-white">
                        {previewData.profile.displayName}
                      </h2>
                      <div className="text-xs font-mono-tabular text-[#22D3EE]">
                        /creator/{previewData.profile.slug} · {previewData.creator.nexoraId}
                      </div>
                      <p className="text-xs text-zinc-300 mt-1">{previewData.profile.headline}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono-tabular text-zinc-300">
                      {previewData.profile.viewsCount} views · {previewData.profile.followerIds.length} followers
                    </span>
                    {previewData.profile.userId !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => void handleFollow(previewData.profile.userId)}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#6D5DF6] text-white font-semibold cursor-pointer"
                      >
                        {previewData.profile.followerIds.includes(currentUser.id) ? 'Unfollow' : 'Follow'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {previewData.profile.portfolio.length === 0 ? (
                    <div className="col-span-full text-xs text-zinc-400">
                      This creator hasn’t published portfolio items yet.
                    </div>
                  ) : (
                    previewData.profile.portfolio.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-xl bg-[#111214] border border-white/[0.06] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display font-semibold text-sm text-white">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-[#22D3EE]">{item.category}</span>
                        </div>
                        <p className="text-xs text-zinc-300">{item.description}</p>
                        {item.externalUrl && (
                          <a
                            href={item.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-[#8E82FF] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View Project</span>
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
