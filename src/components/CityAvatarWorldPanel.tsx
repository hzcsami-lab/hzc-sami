import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { ecosystemApi } from '../lib/ecosystemApi';
import type { AvatarWorldState, CityDistrictCheckInRecord, PublicUser } from '../types';
import { Avatar } from './Avatar';

interface CityAvatarWorldPanelProps {
  mode: 'city' | 'avatar';
  currentUser: PublicUser;
}

const AVATAR_STYLES: Array<{ id: AvatarWorldState['avatarStyle']; label: string; glyph: string }> = [
  { id: 'prism_voyager', label: 'Prism Voyager', glyph: '🛸' },
  { id: 'cyber_knight', label: 'Cyber Knight', glyph: '⚔️' },
  { id: 'nebula_mage', label: 'Nebula Mage', glyph: '🪄' },
  { id: 'neon_synth', label: 'Neon Synth', glyph: '🎧' },
  { id: 'eclipse_pilot', label: 'Eclipse Pilot', glyph: '🚀' },
];

const OUTFIT_COLORS = ['#6D5DF6', '#22D3EE', '#3B82F6', '#EC4899', '#10B981', '#F59E0B'];
const ACCESSORIES = ['Cyan Holo Visor', 'Orbital Wings', 'Neon Katana Pack', 'Starlight Crown', 'Quantum HUD Lens'];
const AURA_EFFECTS = ['Nebula Pulse', 'Cyber Grid', 'Solar Flare', 'Polar Frost', 'Void Shimmer'];

export function CityAvatarWorldPanel({ mode, currentUser }: CityAvatarWorldPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [districts, setDistricts] = useState<
    Array<{
      id: string;
      name: string;
      tagline: string;
      accent: string;
      secondary: string;
      glyph: string;
      activeExplorers: number;
    }>
  >([]);
  const [recentVisitors, setRecentVisitors] = useState<
    Array<
      CityDistrictCheckInRecord & {
        avatarUrl: string;
        avatarStyle: AvatarWorldState['avatarStyle'];
        outfitColor: string;
        auraEffect: string;
      }
    >
  >([]);
  const [myAvatar, setMyAvatar] = useState<AvatarWorldState | null>(null);
  const [moodNote, setMoodNote] = useState('');
  const [busyDistrictId, setBusyDistrictId] = useState<string | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);

  const loadCity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ecosystemApi.getCityOverview();
      setDistricts(res.districts);
      setRecentVisitors(res.recentVisitors);
      setMyAvatar(res.myAvatar);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load NEXORA City.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCity();
  }, [loadCity]);

  async function handleCheckIn(districtId: string) {
    setBusyDistrictId(districtId);
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.checkInCityDistrict(districtId, moodNote.trim() || undefined);
      setMoodNote('');
      setNotice(
        `Checked into ${res.checkIn.districtName}!${
          res.xpGranted > 0 ? ` +${res.xpGranted} Daily Explorer XP granted.` : ''
        }`
      );
      await loadCity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setBusyDistrictId(null);
    }
  }

  async function handleSaveAvatar(e: FormEvent) {
    e.preventDefault();
    if (!myAvatar) return;
    setSavingAvatar(true);
    setError(null);
    setNotice(null);
    try {
      const res = await ecosystemApi.updateAvatarWorld(myAvatar);
      setMyAvatar(res.myAvatar);
      setNotice('Avatar World identity saved across NEXORA City.');
      await loadCity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update Avatar World state.');
    } finally {
      setSavingAvatar(false);
    }
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-10 text-xs text-zinc-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
        <span>Loading {mode === 'city' ? 'NEXORA City Districts' : 'Avatar World Studio'}...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {mode === 'city' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5">
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#0E111C] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-cyan-300" />
                  <span>NEXORA City Virtual Districts</span>
                </h2>
                <p className="text-xs text-zinc-400">
                  Check into futuristic city hubs to earn daily explorer XP and broadcast your avatar arrival.
                </p>
              </div>
              <input
                type="text"
                maxLength={120}
                value={moodNote}
                onChange={(e) => setMoodNote(e.target.value)}
                placeholder="Optional check-in status note..."
                className="min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-white sm:w-64"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {districts.map((dist) => {
                const isHome = myAvatar?.homeDistrictId === dist.id;
                return (
                  <div
                    key={dist.id}
                    className={`p-4 rounded-2xl border bg-[#0E111C] flex flex-col justify-between gap-4 transition ${
                      isHome ? 'border-cyan-400/50' : 'border-white/[0.08]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div
                          style={{
                            background: `linear-gradient(135deg, ${dist.accent}, ${dist.secondary})`,
                          }}
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shadow-lg"
                        >
                          {dist.glyph}
                        </div>
                        <span className="font-mono-tabular text-[11px] text-cyan-300 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          <span>{dist.activeExplorers} here</span>
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm text-white">{dist.name}</h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">{dist.tagline}</p>
                    </div>

                    <button
                      type="button"
                      disabled={busyDistrictId === dist.id}
                      onClick={() => void handleCheckIn(dist.id)}
                      className="min-h-[38px] w-full rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busyDistrictId === dist.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5" />
                      )}
                      <span>{isHome ? 'Check In Again' : 'Travel & Check In'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <aside className="p-4 rounded-2xl bg-[#0E111C] border border-white/[0.08] space-y-3 h-fit">
            <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-300" />
              <span>Live City Explorers ({recentVisitors.length})</span>
            </h3>
            {recentVisitors.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">
                No district check-ins recorded yet. Be the first explorer to arrive!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                {recentVisitors.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-xl bg-[#080A12] border border-white/[0.06] flex items-start gap-2.5 text-xs"
                  >
                    <Avatar src={v.avatarUrl} username={v.username} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white truncate">{v.username}</span>
                        <span
                          style={{ color: v.outfitColor }}
                          className="text-[10px] font-mono-tabular uppercase shrink-0"
                        >
                          {v.avatarStyle.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-cyan-300 truncate">{v.districtName}</div>
                      <p className="text-zinc-400 mt-0.5 line-clamp-2">{v.moodNote}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      ) : (
        myAvatar && (
          <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-[260px_1fr] gap-5">
            {/* Avatar Preview Card */}
            <div className="p-5 rounded-2xl bg-[#0E111C] border border-white/[0.08] flex flex-col items-center text-center space-y-3 h-fit">
              <div
                style={{
                  background: `radial-gradient(circle, ${myAvatar.outfitColor}45 0%, rgba(11,14,24,0.95) 75%)`,
                  borderColor: myAvatar.outfitColor,
                }}
                className="w-28 h-28 rounded-full border-2 flex items-center justify-center text-5xl shadow-xl"
              >
                {AVATAR_STYLES.find((s) => s.id === myAvatar.avatarStyle)?.glyph || '🛸'}
              </div>
              <div>
                <h3 className="font-display font-bold text-base text-white">{currentUser.username}</h3>
                <p className="text-xs text-cyan-300">{myAvatar.accessory}</p>
                <p className="text-[11px] text-zinc-400 mt-1">Aura: {myAvatar.auraEffect}</p>
              </div>
              <div className="w-full pt-3 border-t border-white/[0.06] text-xs space-y-1">
                <div className="text-zinc-400">City Visits</div>
                <div className="font-mono-tabular font-bold text-white text-base">
                  {myAvatar.visitsCount}
                </div>
                <p className="text-[11px] text-zinc-300 italic pt-1">"{myAvatar.cityTagline}"</p>
              </div>
            </div>

            {/* Avatar Customization Studio */}
            <form
              onSubmit={handleSaveAvatar}
              className="p-5 rounded-2xl bg-[#0E111C] border border-white/[0.08] space-y-4 text-xs"
            >
              <div>
                <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-cyan-300" />
                  <span>Avatar World Identity Studio</span>
                </h2>
                <p className="text-zinc-400 mt-0.5">
                  Customize your NEXORA City avatar rig, aura shader, home district, and public tagline.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-zinc-300 block">Avatar Archetype</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {AVATAR_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setMyAvatar({ ...myAvatar, avatarStyle: st.id })}
                      className={`min-h-[40px] px-2.5 rounded-xl border text-left flex items-center gap-2 cursor-pointer ${
                        myAvatar.avatarStyle === st.id
                          ? 'border-cyan-400 bg-cyan-500/15 text-white'
                          : 'border-white/10 bg-[#080A12] text-zinc-400'
                      }`}
                    >
                      <span className="text-base">{st.glyph}</span>
                      <span className="font-medium truncate">{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-zinc-300 block">Outfit Energy Color</label>
                <div className="flex flex-wrap gap-2">
                  {OUTFIT_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setMyAvatar({ ...myAvatar, outfitColor: col })}
                      style={{ backgroundColor: col }}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                        myAvatar.outfitColor === col ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      aria-label={`Select color ${col}`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-zinc-300 block mb-1">Equipped Accessory</label>
                  <select
                    value={myAvatar.accessory}
                    onChange={(e) => setMyAvatar({ ...myAvatar, accessory: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#080A12] border border-white/10 text-white"
                  >
                    {ACCESSORIES.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-medium text-zinc-300 block mb-1">Aura Effect</label>
                  <select
                    value={myAvatar.auraEffect}
                    onChange={(e) => setMyAvatar({ ...myAvatar, auraEffect: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#080A12] border border-white/10 text-white"
                  >
                    {AURA_EFFECTS.map((au) => (
                      <option key={au} value={au}>
                        {au}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-zinc-300 block mb-1">Home City District</label>
                  <select
                    value={myAvatar.homeDistrictId}
                    onChange={(e) => setMyAvatar({ ...myAvatar, homeDistrictId: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#080A12] border border-white/10 text-white"
                  >
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-medium text-zinc-300 block mb-1">City Tagline</label>
                  <input
                    type="text"
                    maxLength={90}
                    value={myAvatar.cityTagline}
                    onChange={(e) => setMyAvatar({ ...myAvatar, cityTagline: e.target.value })}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-[#080A12] border border-white/10 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingAvatar}
                  className="min-h-[40px] px-5 rounded-xl bg-gradient-to-r from-[#6D5DF6] to-[#22D3EE] text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingAvatar ? 'Saving...' : 'Save Avatar Identity'}
                </button>
              </div>
            </form>
          </div>
        )
      )}
    </div>
  );
}
