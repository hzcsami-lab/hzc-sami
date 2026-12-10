import type {
  DecorationRarity,
  DecorationRenderConfig,
  StoreCategoryId,
  StoreProductRecord,
} from '../types';

export interface DecorationCategoryMeta {
  id: StoreCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  slotKey:
    | 'avatarFrameId'
    | 'animatedDecorationId'
    | 'bannerItemId'
    | 'profileEffectId'
    | 'usernameEffectId'
    | 'nameColorId'
    | 'profileBackgroundId'
    | 'badgeIds'
    | 'chatThemeId'
    | 'seasonalItemId';
}

export const DECORATION_CATEGORIES: DecorationCategoryMeta[] = [
  {
    id: 'avatar_frames',
    label: 'Avatar Frames',
    shortLabel: 'Frames',
    description: 'Precision borders, geometric halos, and ornate emblems around your avatar.',
    slotKey: 'avatarFrameId',
  },
  {
    id: 'profile_banners',
    label: 'Profile Banners',
    shortLabel: 'Banners',
    description: 'Custom stylized top banners rendered on profile cards and popovers.',
    slotKey: 'bannerItemId',
  },
  {
    id: 'animated_frames',
    label: 'Animated Avatar Decorations',
    shortLabel: 'Animated',
    description: 'Motion rings, orbiting particles, and dynamic aura overlays on your avatar.',
    slotKey: 'animatedDecorationId',
  },
  {
    id: 'profile_effects',
    label: 'Profile Effects',
    shortLabel: 'Effects',
    description: 'Full-card particle streams, aurora ribbons, and atmospheric glows.',
    slotKey: 'profileEffectId',
  },
  {
    id: 'name_effects',
    label: 'Username Effects',
    shortLabel: 'Name FX',
    description: 'Animated shimmer, neon glow, prism sweep, and highlight styles for your name.',
    slotKey: 'usernameEffectId',
  },
  {
    id: 'name_colors',
    label: 'Name Colors & Gradients',
    shortLabel: 'Colors',
    description: 'Curated solid pigments and multi-stop gradients for your display name.',
    slotKey: 'nameColorId',
  },
  {
    id: 'profile_backgrounds',
    label: 'Profile Backgrounds',
    shortLabel: 'Backgrounds',
    description: 'Textured grids, cosmic meshes, and architectural surfaces for your card.',
    slotKey: 'profileBackgroundId',
  },
  {
    id: 'custom_badges',
    label: 'Badges & Accessories',
    shortLabel: 'Badges',
    description: 'Collectible crests and profile accessories shown beside your name and card.',
    slotKey: 'badgeIds',
  },
  {
    id: 'chat_themes',
    label: 'Chat Themes',
    shortLabel: 'Chat Themes',
    description: 'Curated dark chatroom colorways, ambient glows, and subtle surface grids.',
    slotKey: 'chatThemeId',
  },
  {
    id: 'seasonal_decorations',
    label: 'Seasonal Decorations',
    shortLabel: 'Seasonal',
    description: 'Limited-edition celebratory themes for Eid, Winter, Sakura, Monsoon & Cyber Fest.',
    slotKey: 'seasonalItemId',
  },
];

export const DECORATION_CATEGORY_IDS = new Set<StoreCategoryId>(
  DECORATION_CATEGORIES.map((c) => c.id)
);

interface PaletteEntry {
  key: string;
  primary: string;
  secondary: string;
  accent: string;
  collection: string;
}

const PALETTES: PaletteEntry[] = [
  { key: 'violet_aurora', primary: '#6D5DF6', secondary: '#22D3EE', accent: '#C084FC', collection: 'Cosmic Odyssey' },
  { key: 'cyber_dhaka', primary: '#06B6D4', secondary: '#3B82F6', accent: '#67E8F9', collection: 'Cyberpunk Dhaka' },
  { key: 'obsidian_gold', primary: '#F59E0B', secondary: '#FDE68A', accent: '#FB7185', collection: 'Royal Crest' },
  { key: 'emerald_prism', primary: '#10B981', secondary: '#34D399', accent: '#22D3EE', collection: 'Crystal Sanctuary' },
  { key: 'crimson_eclipse', primary: '#F43F5E', secondary: '#FB923C', accent: '#FBBF24', collection: 'Elemental Fury' },
  { key: 'cobalt_pulse', primary: '#2563EB', secondary: '#60A5FA', accent: '#818CF8', collection: 'Obsidian Core' },
  { key: 'amethyst_haze', primary: '#9333EA', secondary: '#E879F9', accent: '#38BDF8', collection: 'Astral Atelier' },
  { key: 'sakura_mist', primary: '#EC4899', secondary: '#F9A8D4', accent: '#A78BFA', collection: 'Botanical Dusk' },
  { key: 'monsoon_tide', primary: '#0EA5E9', secondary: '#2DD4BF', accent: '#93C5FD', collection: 'Monsoon Echo' },
  { key: 'solar_flare', primary: '#EA580C', secondary: '#FACC15', accent: '#F43F5E', collection: 'Solaris Engine' },
  { key: 'midnight_mint', primary: '#14B8A6', secondary: '#5EEAD4', accent: '#6D5DF6', collection: 'Midnight Minimal' },
  { key: 'arcade_synth', primary: '#D946EF', secondary: '#22D3EE', accent: '#FDE047', collection: 'Retro Arcade' },
  { key: 'frost_sapphire', primary: '#38BDF8', secondary: '#BAE6FD', accent: '#818CF8', collection: 'Glacier Vault' },
];

// 52 distinct thematic names per category (10 * 52 = 520 unique decorations)
const FRAME_SPECS: Array<[string, string, string]> = [
  ['Astral Arc', 'circle-arc', 'Twin precision cosmic arcs framing your portrait'],
  ['Hexa Lattice', 'hex-ring', 'Interlocking hexagonal alloy facets'],
  ['Valkyrie Crest', 'winged-crest', 'Sculpted metallic wingtips at the crown'],
  ['Prism Bevel', 'diamond-bevel', 'Faceted crystal corner brackets'],
  ['Orbital Dual', 'double-ring', 'Counter-balanced dual orbital rims'],
  ['Circuit Trace', 'circuit-frame', 'Micro-etched PCB gold and cyan nodes'],
  ['Solaris Halo', 'sunburst-ring', 'Radiant notched solar calibration ring'],
  ['Velvet Noir', 'double-bevel', 'Minimal obsidian trim with fine highlight'],
  ['Nebula Knot', 'braided-ring', 'Woven spectral filament loop'],
  ['Sentinel Shield', 'crest-bracket', 'Reinforced geometric defender frame'],
  ['Quasar Rim', 'dashed-halo', 'High-contrast segmented telemetry ring'],
  ['Monolith Edge', 'octagon-rim', 'Chamfered eight-sided architectural bezel'],
  ['Lotus Crown', 'petal-crown', 'Delicate layered petal crest'],
  ['Photon Wire', 'split-arc', 'Crisp dual-tone wireframe arc'],
  ['Aether Compass', 'compass-ring', 'Cardinal ticks with glowing north marker'],
  ['Shatter Glass', 'shard-ring', 'Angular glass prism shards around border'],
  ['Dhaka Skyline', 'skyline-rim', 'Subtle stepped metro horizon bezel'],
  ['Delta Vector', 'triangle-nodes', 'Tri-vertex precision vector markers'],
  ['Chrono Dial', 'clock-ticks', '60-tick horological precision bezel'],
  ['Runic Band', 'glyph-ring', 'Engraved geometric rune accents'],
  ['Starlight Pins', 'star-dots', 'Constellation anchor pins around edge'],
  ['Ion Capacitor', 'arc-nodes', 'Charged twin poles with bridge arc'],
  ['Coral Lattice', 'wave-ring', 'Organic undulating contour trim'],
  ['Spectra Guard', 'corner-brackets', 'Corner-locked tactical viewfinder frame'],
  ['Mirage Halo', 'offset-ring', 'Asymmetric layered depth halo'],
  ['Glacier Cut', 'ice-facets', 'Sharp frost-tipped diamond rim'],
  ['Vortex Coil', 'spiral-rim', 'Coiled kinetic ribbon edge'],
  ['Ember Forged', 'forge-notch', 'Hammered notched alloy border'],
  ['Cipher Grid', 'matrix-rim', 'Minimal binary tick rim'],
  ['Nova Beacon', 'beacon-ring', 'Focused beacon points at compass axes'],
  ['Silk Ribbon', 'ribbon-rim', 'Tapered twin-sweep silk ribbon border'],
  ['Apex Crown', 'crown-peaks', 'Sharp twin peaks crowning the avatar'],
  ['Zenith Ring', 'clean-gradient', 'Ultra-clean gradient torus frame'],
  ['Pulse Bridge', 'pulse-nodes', 'Equal-spaced harmonic node ring'],
  ['Kinetic Rail', 'rail-track', 'Parallel track grooves with endcaps'],
  ['Twilight Arch', 'crescent-arch', 'Offset crescent moon embrace'],
  ['Kestrel Wing', 'feather-edge', 'Aerodynamic swept feather bezel'],
  ['Crystalline', 'gem-cut', 'Multi-facet gem refraction border'],
  ['Vault Seal', 'seal-notches', 'Heavy precision vault lock collar'],
  ['Horizon Line', 'split-horizon', 'Split horizon color balance border'],
  ['Vertex Glow', 'vertex-stars', 'Four-point star nodes at diagonals'],
  ['Obsidian Trim', 'matte-rim', 'Refined dark gunmetal inner collar'],
  ['Flare Bracket', 'flare-arcs', 'Dual flared brackets with ember core'],
  ['Cascade Loop', 'triple-arc', 'Layered triple concentric hairline arcs'],
  ['Echo Ring', 'ripple-ring', 'Stepped concentric echo wave ring'],
  ['Meridian', 'meridian-arc', 'Tilted planetary meridian ellipse'],
  ['Bastion Rim', 'castle-ticks', 'Battlement notched fortress collar'],
  ['Lyric Wave', 'sound-wave', 'Radial acoustic harmonic border'],
  ['Aegis Halo', 'aegis-crest', 'Protective twin-layered badge collar'],
  ['Solstice Arc', 'solstice-pair', 'Opposing solstice sun and moon arcs'],
  ['Titan Alloy', 'industrial-rim', 'Brushed industrial rivet bezel'],
  ['Starforge Crown', 'forge-crown', 'Forged stellar crown points and collar'],
];

const BANNER_SPECS: Array<[string, string, string]> = [
  ['Aurora Horizon', 'aurora-waves', 'Sweeping polar ribbon gradients above a dark ridge'],
  ['Neon Gridlock', 'perspective-grid', 'Cybernetic perspective horizon grid lines'],
  ['Cosmic Dust', 'nebula-clouds', 'Deep-space volumetric nebula cloud fields'],
  ['Geo Prism', 'prism-facets', 'Low-poly crystalline triangle mosaic'],
  ['Sonar Ripples', 'concentric-waves', 'Expanding radar acoustic wave rings'],
  ['Dhaka Midnight', 'city-silhouette', 'Layered urban skyline silhouettes under moonlight'],
  ['Circuit Matrix', 'pcb-traces', 'Structured digital circuit bus pathways'],
  ['Silk Dunes', 'topo-contours', 'Topographic elevation contour curves'],
  ['Starfield Warp', 'star-streaks', 'Diagonal hyperspace light streak trails'],
  ['Hex Honeycomb', 'hex-mesh', 'Precision tessellated hexagon grid'],
  ['Diagonal Beams', 'light-beams', 'Crisp architectural diagonal light shafts'],
  ['Velvet Fold', 'draped-waves', 'Smooth layered gradient waves'],
  ['Glacier Peaks', 'mountain-layers', 'Multi-depth angular alpine ridges'],
  ['Retro Scanlines', 'synth-sun', 'Banded synthwave horizon sun backdrop'],
  ['Orbital Chart', 'orbit-paths', 'Astronomical elliptical orbit blueprint'],
  ['Ember Drift', 'rising-sparks', 'Smoldering gradient horizon with drifting motes'],
  ['Isometric Cubes', 'iso-cubes', 'Architectural isometric cube tessellation'],
  ['Oceanic Trench', 'abyssal-waves', 'Deep bioluminescent undersea currents'],
  ['Chevron Pulse', 'chevron-array', 'Forward-pointing chevron motion lattice'],
  ['Constellation Map', 'constellation', 'Connected geometric star lines'],
  ['Carbon Weave', 'carbon-mesh', 'Tight tactical micro-weave surface'],
  ['Prismatic Ribbon', 'double-ribbon', 'Intersecting translucent spectrum bands'],
  ['Botanical Dusk', 'leaf-silhouettes', 'Minimal curved foliage silhouettes'],
  ['Radial Burst', 'sunburst-rays', 'Subtle centered radial light burst'],
  ['Blueprint Tech', 'schematic-grid', 'Technical CAD drafting crosshairs'],
  ['Lava Fissure', 'fissure-lines', 'Glowing magma fault veins on basalt'],
  ['Frost Lattice', 'ice-crystals', 'Crystalline six-fold frost pattern'],
  ['Dot Matrix', 'halftone-wave', 'Scaled halftone dot rhythm gradient'],
  ['Zen Stones', 'minimal-circles', 'Balanced concentric minimalist orbs'],
  ['Cyber Rain', 'vertical-streams', 'Vertical digital data rain columns'],
  ['Moonlit Tide', 'crescent-horizon', 'Serene lunar disc reflected on dark water'],
  ['Spiral Galaxy', 'vortex-dots', 'Rotating galactic arm particle sweep'],
  ['Glass Terraces', 'stepped-cards', 'Frosted layered architectural panels'],
  ['Diamond Lattice', 'diamond-grid', 'Crisp rotated diamond mesh'],
  ['Soundstage EQ', 'equalizer-bars', 'Rhythmic harmonic vertical audio bars'],
  ['Comet Tail', 'comet-arc', 'Sweeping luminous comet streak across void'],
  ['Obsidian Vault', 'vault-doors', 'Split geometric armor plates'],
  ['Mirage Stripes', 'tapered-stripes', 'Tapered speed bands across dark obsidian'],
  ['Plasma Core', 'plasma-arcs', 'Curved magnetic plasma containment arcs'],
  ['Paper Cranes', 'origami-shapes', 'Crisp folded geometric paper facets'],
  ['Lotus Pond', 'ripple-petals', 'Calm concentric ripples with lotus arcs'],
  ['Quantum Well', 'gravity-grid', 'Curved spacetime distortion lattice'],
  ['Signal Tower', 'broadcast-arcs', 'Radiating telemetry transmission arcs'],
  ['Velvet Check', 'subtle-check', 'Soft low-contrast checkerboard depth'],
  ['Valkyrie Hangar', 'wing-struts', 'Swept aerospace wing structural lines'],
  ['Solar Eclipse', 'eclipse-corona', 'Dark disc flanked by glowing corona'],
  ['Jade Pagoda', 'tiered-arches', 'Symmetrical tiered architectural arches'],
  ['Stardust Mist', 'fine-dust', 'Fine atmospheric sparkle haze'],
  ['Laser Lattice', 'laser-cross', 'Intersecting precision laser beams'],
  ['Sovereign Seal', 'emblem-banner', 'Centered heraldic crest watermark'],
  ['Tidepool Glow', 'bioluminescent', 'Organic glowing tidepool rings'],
  ['Omega Gate', 'portal-arch', 'Glowing dimensional gateway arch'],
];

const ANIMATED_FRAME_SPECS: Array<[string, string, string]> = [
  ['Spinning Orbitals', 'orbit-dots', 'Twin satellites smoothly orbiting your avatar'],
  ['Prism Spinner', 'prism-spin', 'Continuously rotating faceted spectral halo'],
  ['Heartbeat Pulse', 'pulse-rings', 'Rhythmic expanding energy pulse ring'],
  ['Aurora Borealis', 'aurora-spin', 'Fluid rotating northern lights ring'],
  ['Cyber Radar', 'radar-sweep', 'Rotating telemetry scanner arc'],
  ['Sparkle Crown', 'twinkle-stars', 'Twinkling star points dancing at the rim'],
  ['Plasma Arcs', 'plasma-spin', 'Counter-rotating high-energy arc filaments'],
  ['Comet Chaser', 'comet-orbit', 'Luminous comet streaking a smooth loop'],
  ['Photon Shimmer', 'shimmer-sweep', 'Sweeping specular sheen around the collar'],
  ['Pendulum Arcs', 'float-arcs', 'Gently levitating crescent guards'],
  ['Reactor Core', 'turbine-spin', 'Precision spinning turbine blades'],
  ['Constellation Spin', 'star-ring-spin', 'Slow-turning zodiac constellation collar'],
  ['Bio-Pulse', 'breath-glow', 'Breathing bioluminescent outer aura'],
  ['Chrono Sweep', 'sweep-hand', 'Fluid sweeping chronometer hand arc'],
  ['Nebula Swirl', 'swirl-halo', 'Swirling dual-color cosmic vapor ring'],
  ['Electric Arc', 'bolt-pulse', 'Crackling rhythmic neon node pulses'],
  ['Floating Petals', 'petal-orbit', 'Slow-floating stylized petals around border'],
  ['Prism Wave', 'hue-ripple', 'Color-shifting prismatic wave rim'],
  ['Gyroscope', 'dual-gyro', 'Cross-tilted gyroscopic orbital rings'],
  ['Quantum Ring', 'dashed-spin', 'Rotating dashed quantum containment ring'],
  ['Solar Corona', 'corona-pulse', 'Pulsing solar flare rim'],
  ['Frost Flurry', 'snow-orbit', 'Drifting frost crystals circling avatar'],
  ['Neon Infinity', 'infinity-glow', 'Continuous cycling neon raceway ring'],
  ['Aether Halo', 'double-spin', 'Counter-spinning fine hairline rings'],
  ['Vortex Spin', 'spiral-spin', 'Hypnotic rotating spiral band'],
  ['Beacon Strobe', 'beacon-spin', 'Twin rotating lighthouse beams'],
  ['Crystal Chime', 'diamond-float', 'Floating diamond gems at cardinal points'],
  ['Meteor Ring', 'meteor-loop', 'Twin meteors trailing luminous sparks'],
  ['Holo Scanner', 'scan-ring', 'Vertical holographic scan ring shimmer'],
  ['Eclipse Corona', 'eclipse-spin', 'Rotating golden eclipse flare'],
  ['Emerald Flux', 'flux-ring', 'Smooth oscillating emerald phase ring'],
  ['Synth Equalizer', 'eq-pulse', 'Pulsing radial audio equalizer dots'],
  ['Binary Orbit', 'twin-moons', 'Dual orbiting moons in opposite phase'],
  ['Starforge Spark', 'ember-spin', 'Circling warm forge embers'],
  ['Tidal Ring', 'wave-rotate', 'Rolling oceanic wave crest collar'],
  ['Guardian Ward', 'shield-pulse', 'Breathing hexagonal energy shield'],
  ['Wingbeat Aura', 'wing-float', 'Gently buoyant twin crest wings'],
  ['Prism Beacon', 'tri-spin', 'Rotating tri-point beacon markers'],
  ['Mirage Halo', 'float-halo', 'Hovering angled halo above the frame'],
  ['Laser Crosshair', 'reticle-spin', 'Rotating precision optical reticle'],
  ['Velvet Shimmer', 'velvet-sheen', 'Silky diagonal specular sweep'],
  ['Astral Gate', 'portal-spin', 'Swirling interdimensional portal collar'],
  ['Lightning Halo', 'spark-nodes', 'High-frequency pulsing electric nodes'],
  ['Lantern Float', 'lantern-orbit', 'Warm orbiting festive sparks'],
  ['Deep Core', 'core-breath', 'Deep breathing core radiance'],
  ['Crown Orbit', 'crown-twinkle', 'Twinkling royal crest points'],
  ['Glacier Drift', 'ice-shimmer', 'Icy prismatic surface glint'],
  ['Hyperloop', 'speed-ring', 'Fast-sweeping kinetic trace arc'],
  ['Zenith Drift', 'soft-orbit', 'Calm minimalist orbiting pearl dot'],
  ['Supernova', 'nova-burst', 'Expanding and contracting starlight aura'],
  ['Circuit Flow', 'node-travel', 'Current pulsing through edge circuit nodes'],
  ['Celestial Wheel', 'celestial-spin', 'Ornate turning celestial astrolabe ring'],
];

const PROFILE_EFFECT_SPECS: Array<[string, string, string]> = [
  ['Stardust Drift', 'falling-stars', 'Fine twinkling stars drifting across your profile card'],
  ['Aurora Curtain', 'aurora-ribbon', 'Translucent flowing aurora curtains across the top'],
  ['Cyber Rain', 'digital-rain', 'Clean vertical neon rain streaks'],
  ['Floating Embers', 'rising-embers', 'Warm glowing sparks drifting softly upward'],
  ['Prismatic Sheen', 'diagonal-sheen', 'Smooth sweeping holographic glass reflection'],
  ['Sonar Ping', 'radar-rings', 'Subtle expanding acoustic rings behind card'],
  ['Sakura Breeze', 'drifting-petals', 'Gentle floating blossom petals across card'],
  ['Winter Snowfall', 'snowflakes', 'Crisp snowflakes floating down the profile'],
  ['Monsoon Mist', 'rain-slant', 'Atmospheric diagonal monsoon droplets'],
  ['Plasma Pulse', 'ambient-pulse', 'Soft rhythmic energy glow around edges'],
  ['Holo Scanline', 'scan-beam', 'Thin vertical holographic sweep beam'],
  ['Constellation Link', 'star-mesh', 'Softly pulsing connected celestial nodes'],
  ['Bubble Ascent', 'rising-orbs', 'Translucent bioluminescent orbs rising'],
  ['Lightning Edge', 'edge-glow', 'Charged perimeter edge shimmer'],
  ['Firefly Meadow', 'fireflies', 'Warm drifting firefly motes'],
  ['Solar Flare', 'corner-flare', 'Radiant corner lens flare glow'],
  ['Cosmic Dust', 'nebula-drift', 'Slow drifting deep-space light dust'],
  ['Diamond Spark', 'diamond-glint', 'Crisp 4-point diamond glints'],
  ['Crescent Glow', 'lunar-aura', 'Calm moonlit aura halo across banner'],
  ['Laser Sweep', 'laser-sweep', 'Precision diagonal dual-tone light beam'],
  ['Vortex Haze', 'center-swirl', 'Subtle rotating atmospheric haze'],
  ['Meteor Shower', 'diagonal-meteors', 'Occasional diagonal shooting star streaks'],
  ['Synth Wave', 'horizon-pulse', 'Glowing synthwave horizon shimmer'],
  ['Frost Rim', 'frost-vignette', 'Crystalline frost vignette along edges'],
  ['Gold Confetti', 'confetti-sparkles', 'Celebratory metallic sparkle flecks'],
  ['Neon Smoke', 'color-cloud', 'Soft floating twin-color vapor clouds'],
  ['Quantum Dots', 'dot-shimmer', 'Shimmering micro-dot grid highlights'],
  ['Velvet Vignette', 'soft-vignette', 'Rich moody perimeter glow'],
  ['Orbital Halo', 'card-orbit', 'Faint wide orbital ellipse across card'],
  ['Rune Float', 'glyph-float', 'Faintly glowing geometric glyphs rising'],
  ['Emerald Mist', 'emerald-haze', 'Cool tranquil emerald ambient mist'],
  ['Spectrum Wave', 'rainbow-glaze', 'Subtle moving iridescent glaze'],
  ['Beacon Flash', 'corner-beacon', 'Soft rhythmic corner beacon light'],
  ['Tide Shimmer', 'water-caustics', 'Soft underwater caustic light ripples'],
  ['Cinder Glow', 'bottom-embers', 'Warm bottom-up hearth illumination'],
  ['Prism Rain', 'color-streaks', 'Soft multi-hue vertical light trails'],
  ['Halo Crown', 'top-glow', 'Focused celestial glow above profile'],
  ['Circuit Spark', 'trace-glint', 'Moving glints along subtle corner traces'],
  ['Starlight Rain', 'star-drops', 'Slow cascading starlight droplets'],
  ['Echo Field', 'echo-ovals', 'Soft concentric echo ellipses'],
  ['Mirage Shimmer', 'heat-shimmer', 'Gentle iridescent mirage wave'],
  ['Midnight Lanterns', 'warm-orbs', 'Floating warm lantern bokeh circles'],
  ['Crystal Refraction', 'prism-rays', 'Diagonal subtle crystal light rays'],
  ['Cobalt Charge', 'cobalt-vignette', 'Electrified deep cobalt card glow'],
  ['Moonbeam', 'moon-shaft', 'Slanted silver-blue moonbeam shaft'],
  ['Velvet Sparks', 'fine-sparks', 'Ultra-fine floating metallic flecks'],
  ['Aether Veil', 'silk-veil', 'Weightless translucent silk sheen'],
  ['Festive Glitter', 'glitter-burst', 'Twinkling festive starlight sparkles'],
  ['Shadow Bloom', 'dark-bloom', 'Deep contrast atmospheric vignette bloom'],
  ['Solar Dust', 'amber-motes', 'Sunlit golden dust motes drifting'],
  ['Zen Ripples', 'calm-ripples', 'Slow meditative water ripple rings'],
  ['Hyper Shimmer', 'hyper-glint', 'High-clarity sweeping glass glint'],
];

const NAME_EFFECT_SPECS: Array<[string, string, string]> = [
  ['Violet Shimmer', 'shimmer', 'Sweeping royal violet specular shimmer across text'],
  ['Cyan Neon', 'glow', 'Crisp electric cyan luminescent text halo'],
  ['Cobalt Wave', 'wave', 'Flowing cobalt-to-sky animated color wave'],
  ['Aurora Prism', 'prism', 'Fluid multi-hue aurora sweep across username'],
  ['Solar Gold', 'shimmer', 'Molten gold highlight gliding across letters'],
  ['Crimson Ember', 'pulse', 'Warm breathing crimson ember text radiance'],
  ['Emerald Matrix', 'glow', 'Sharp cyber-emerald terminal glow'],
  ['Sakura Silk', 'wave', 'Soft sakura-to-lavender silk gradient wave'],
  ['Ice Glint', 'shimmer', 'Crisp glacier white-to-ice sweep'],
  ['Obsidian Chrome', 'metallic', 'Polished metallic chrome sheen on letters'],
  ['Synth Magenta', 'neon', 'Vibrant synthwave magenta-cyan neon edge'],
  ['Royal Brass', 'metallic', 'Burnished warm brass directional shine'],
  ['Astral Mist', 'pulse', 'Soft breathing astral violet aura'],
  ['Monsoon Blue', 'wave', 'Flowing ocean-to-teal tide animation'],
  ['Thunder Spark', 'flash', 'Focused electric blue-white glint pulse'],
  ['Amethyst Crown', 'shimmer', 'Deep amethyst highlight sweep'],
  ['Coral Sunrise', 'wave', 'Warm coral-peach-gold rolling gradient'],
  ['Jade Lantern', 'glow', 'Tranquil jade lantern soft halo'],
  ['Plasma Violet', 'neon', 'High-contrast ultraviolet neon outline'],
  ['Starlight Silver', 'metallic', 'Bright brushed silver starlight sheen'],
  ['Ruby Pulse', 'pulse', 'Rhythmic ruby core glow'],
  ['Horizon Teal', 'wave', 'Calm teal-cobalt horizon flow'],
  ['Bronze Alloy', 'metallic', 'Satin bronze directional glint'],
  ['Cyber Volt', 'neon', 'High-visibility electric teal-lime glow'],
  ['Twilight Plum', 'shimmer', 'Muted plum with lavender shimmer'],
  ['Frostbite', 'glow', 'Crisp sub-zero ice blue radiance'],
  ['Sunset Flare', 'prism', 'Fiery tangerine-rose-violet wave'],
  ['Midnight Pearl', 'metallic', 'Iridescent pearl white-slate sheen'],
  ['Valkyrie Steel', 'metallic', 'Cold forged steel highlight'],
  ['Orchid Bloom', 'wave', 'Soft orchid and lilac flow'],
  ['Photon Beam', 'shimmer', 'Ultra-fast clean white-cyan laser sweep'],
  ['Tidepool', 'wave', 'Bioluminescent aqua and indigo wave'],
  ['Amber Forge', 'glow', 'Warm amber forge aura'],
  ['Crystal Mint', 'shimmer', 'Fresh mint crystal glint'],
  ['Nebula Heart', 'prism', 'Deep space pink-purple-cyan drift'],
  ['Cobalt Chrome', 'metallic', 'Deep metallic cobalt sheen'],
  ['Velvet Rose', 'pulse', 'Gentle rose gold breathing shimmer'],
  ['Arctic Aurora', 'prism', 'Cool mint-ice-violet aurora flow'],
  ['Voltage Arc', 'neon', 'Sharp high-contrast cyan spark glow'],
  ['Sovereign Gold', 'metallic', 'Imperial 24k gold sheen'],
  ['Lagoon Drift', 'wave', 'Tropical deep lagoon shimmer'],
  ['Shadow Silver', 'shimmer', 'Subtle smoke-to-silver sweep'],
  ['Starburst', 'prism', 'Dynamic multi-color starlight sweep'],
  ['Boreal Green', 'glow', 'Soft northern boreal emerald glow'],
  ['Indigo Velvet', 'pulse', 'Deep indigo rhythmic radiance'],
  ['Copper Spark', 'metallic', 'Burnished copper directional shine'],
  ['Diamond Edge', 'shimmer', 'Pure diamond white specular sweep'],
  ['Cerulean Dream', 'wave', 'Airy cerulean-to-periwinkle flow'],
  ['Magenta Rush', 'neon', 'Bold neon rose-magenta energy'],
  ['Eclipse Rim', 'shimmer', 'Warm corona gold-to-obsidian sheen'],
  ['Mirage Ice', 'wave', 'Refracting frost-mint gradient'],
  ['Hyperion', 'prism', 'Rich violet-cobalt-gold signature sweep'],
];

const NAME_COLOR_SPECS: Array<[string, string, string, string]> = [
  ['Pure Cyan', '#22D3EE', '#22D3EE', 'Crisp luminous cyan pigment'],
  ['Electric Violet', '#A78BFA', '#A78BFA', 'Signature NEXORA electric violet'],
  ['Sky Azure', '#60A5FA', '#60A5FA', 'Clear azure blue display tint'],
  ['Emerald Leaf', '#34D399', '#34D399', 'Clean high-contrast emerald green'],
  ['Sunset Amber', '#FBBF24', '#FBBF24', 'Warm burnished golden amber'],
  ['Rose Quartz', '#FB7185', '#FB7185', 'Refined warm rose coral'],
  ['Orchid Bloom', '#E879F9', '#E879F9', 'Bright vivid orchid magenta'],
  ['Glacier Ice', '#BAE6FD', '#BAE6FD', 'Cool frosty pale sky blue'],
  ['Mint Frost', '#5EEAD4', '#5EEAD4', 'Refreshing seafoam mint'],
  ['Tangerine Spark', '#FB923C', '#FB923C', 'Energetic warm tangerine'],
  ['Silver Mist', '#E2E8F0', '#E2E8F0', 'Clean platinum silver'],
  ['Lime Volt', '#A3E635', '#A3E635', 'High-visibility electric lime'],
  ['Violet -> Cyan Gradient', '#8B5CF6', '#22D3EE', 'Smooth violet into cyan linear gradient'],
  ['Cobalt -> Aqua Gradient', '#3B82F6', '#2DD4BF', 'Cobalt blue fading into bright aqua'],
  ['Rose -> Amber Gradient', '#F43F5E', '#FBBF24', 'Crimson rose blending into solar amber'],
  ['Magenta -> Violet Gradient', '#EC4899', '#8B5CF6', 'Vivid magenta into royal violet'],
  ['Emerald -> Cyan Gradient', '#10B981', '#06B6D4', 'Emerald jade fading into cyber cyan'],
  ['Gold -> Champagne Gradient', '#F59E0B', '#FEF08A', 'Imperial gold into soft champagne'],
  ['Ice -> Lavender Gradient', '#7DD3FC', '#C4B5FD', 'Cool ice blue into soft lavender'],
  ['Coral -> Peach Gradient', '#FB7185', '#FDBA74', 'Warm coral melting into soft peach'],
  ['Indigo -> Sky Gradient', '#6366F1', '#38BDF8', 'Deep indigo rising into clear sky'],
  ['Teal -> Mint Gradient', '#0D9488', '#5EEAD4', 'Ocean teal into luminous mint'],
  ['Crimson -> Coral Gradient', '#E11D48', '#FB7185', 'Bold ruby crimson into soft coral'],
  ['Plum -> Rose Gradient', '#9333EA', '#F472B6', 'Velvet plum into bright rose'],
  ['Sapphire -> Ice Gradient', '#2563EB', '#BAE6FD', 'Royal sapphire into glacial frost'],
  ['Aurora -> Emerald Gradient', '#22D3EE', '#34D399', 'Cyan aurora into emerald green'],
  ['Amber -> Flame Gradient', '#FBBF24', '#EA580C', 'Golden sunlight into warm flame'],
  ['Periwinkle -> Mint Gradient', '#818CF8', '#6EE7B7', 'Soft periwinkle into cool mint'],
  ['Fuchsia -> Cyan Gradient', '#D946EF', '#22D3EE', 'Synthwave fuchsia into bright cyan'],
  ['Slate -> Platinum Gradient', '#94A3B8', '#F8FAFC', 'Brushed slate into bright platinum'],
  ['Ruby -> Magenta Gradient', '#F43F5E', '#E879F9', 'Sparkling ruby into neon orchid'],
  ['Ocean -> Lagoon Gradient', '#0284C7', '#2DD4BF', 'Deep ocean blue into tropical lagoon'],
  ['Honey -> Ivory Gradient', '#EAB308', '#FEF9C3', 'Warm honey amber into soft ivory'],
  ['Lilac -> Pink Gradient', '#C084FC', '#F9A8D4', 'Dreamy lilac into sakura pink'],
  ['Jade -> Lime Gradient', '#059669', '#A3E635', 'Deep jade into fresh citrus lime'],
  ['Cobalt -> Indigo Gradient', '#3B82F6', '#818CF8', 'Electric cobalt into starlight indigo'],
  ['Berry -> Gold Gradient', '#DB2777', '#FDE047', 'Vibrant berry into festive gold'],
  ['Frost -> Cyan Gradient', '#E0F2FE', '#22D3EE', 'Frosted snow into crisp cyan'],
  ['Copper -> Rose Gradient', '#EA580C', '#FB7185', 'Warm copper into rose quartz'],
  ['Turquoise -> Blue Gradient', '#14B8A6', '#60A5FA', 'Rich turquoise into sky azure'],
  ['Amethyst -> Ice Gradient', '#A855F7', '#BAE6FD', 'Faceted amethyst into glacial blue'],
  ['Solar -> Rose Gradient', '#FACC15', '#F43F5E', 'Bright solar yellow into crimson'],
  ['Mint -> Sky Gradient', '#34D399', '#38BDF8', 'Crisp mint into sky blue'],
  ['Crimson -> Gold Gradient', '#DC2626', '#FBBF24', 'Imperial crimson into molten gold'],
  ['Lavender -> Cyan Gradient', '#C4B5FD', '#67E8F9', 'Pastel lavender into bright cyan'],
  ['Teal -> Violet Gradient', '#2DD4BF', '#8B5CF6', 'Seafoam teal into deep violet'],
  ['Rose -> Silver Gradient', '#FDA4AF', '#F1F5F9', 'Soft rosewater into silver mist'],
  ['Neon Sky -> Indigo', '#38BDF8', '#6366F1', 'Luminous neon sky into indigo'],
  ['Citrus -> Mint Gradient', '#BEF264', '#34D399', 'Zesty lime citrus into emerald'],
  ['Pearl -> Gold Gradient', '#F8FAFC', '#FDE047', 'Lustrous pearl into warm gold'],
  ['Ultraviolet -> Blue', '#9333EA', '#3B82F6', 'Deep ultraviolet into cobalt blue'],
  ['Cyber Prism Trio', '#22D3EE', '#EC4899', 'Balanced cyber cyan-to-magenta prism'],
];

const PROFILE_BG_SPECS: Array<[string, string, string]> = [
  ['Obsidian Mesh', 'mesh-gradient', 'Deep obsidian card texture with radial violet core'],
  ['Telemetry Grid', 'tech-grid', 'Crisp 24px technical drafting lattice'],
  ['Dot Matrix', 'dot-matrix', 'Precision micro-dot surface pattern'],
  ['Diagonal Carbon', 'carbon-stripes', 'Subtle angled carbon fiber weave'],
  ['Cosmic Starfield', 'star-field', 'Quiet deep-space star cluster canvas'],
  ['Hex Honeycomb', 'hex-tile', 'Low-contrast hexagonal tessellation'],
  ['Topo Contours', 'topo-lines', 'Dark topographic elevation bands'],
  ['Glass Frosted', 'frosted-layers', 'Soft overlapping frosted surface depths'],
  ['Aurora Canvas', 'aurora-backdrop', 'Atmospheric twin-corner radial washes'],
  ['Blueprint Lines', 'blueprint-grid', 'Clean CAD coordinate grid surface'],
  ['Diamond Check', 'diamond-tile', 'Subtle rotated diamond surface lattice'],
  ['Soundstage', 'wave-bars', 'Minimal horizontal acoustic backdrop'],
  ['Circuit Board', 'circuit-mesh', 'Quiet etched circuit pathway texture'],
  ['Velvet Shadow', 'velvet-radial', 'Rich multi-stop radial dark velvet'],
  ['Glacier Slate', 'slate-facets', 'Cool angled geometric slate panels'],
  ['Sakura Veil', 'soft-bloom', 'Subtle twilight rose-violet ambient glow'],
  ['Monsoon Slate', 'rain-texture', 'Fine diagonal atmospheric texture'],
  ['Solar Obsidian', 'warm-core', 'Warm amber-lit dark obsidian plane'],
  ['Cyber Vault', 'vault-lines', 'Stepped tactical chamfered backdrop'],
  ['Orbital Plane', 'orbit-arcs', 'Subtle large-radius orbital curves'],
  ['Jade Terrace', 'tiered-glow', 'Balanced tiered emerald luminescence'],
  ['Prism Corners', 'corner-washes', 'Opposing diagonal prism washes'],
  ['Synth Horizon', 'horizon-lines', 'Subtle horizontal retro grid lines'],
  ['Starlight Grain', 'sparkle-field', 'Quiet pinprick starlight backdrop'],
  ['Aegis Weave', 'cross-weave', 'Refined dark cross-hatched canvas'],
  ['Midnight Lagoon', 'deep-teal', 'Cool midnight lagoon gradient depth'],
  ['Amethyst Chamber', 'royal-depth', 'Deep royal amethyst vignette backdrop'],
  ['Crosshair Tech', 'plus-grid', 'Minimal repeating crosshair markers'],
  ['Wave Interference', 'ripple-mesh', 'Subtle overlapping ripple contours'],
  ['Ember Hearth', 'ember-wash', 'Subtle warm hearth corner radiance'],
  ['Arctic Night', 'arctic-wash', 'Crisp icy sky corner illumination'],
  ['Graphite Satin', 'satin-sheen', 'Directional satin graphite backdrop'],
  ['Nebula Mist', 'nebula-wash', 'Twin cosmic cloud ambient backdrop'],
  ['Isometric Floor', 'iso-dots', 'Clean isometric grid matrix'],
  ['Obsidian Silk', 'silk-curves', 'Smooth flowing dark silk curves'],
  ['Constellation Slate', 'star-links', 'Subtle faint star network backdrop'],
  ['Cobalt Chamber', 'cobalt-depth', 'Rich deep cobalt centered aura'],
  ['Emerald Sanctum', 'emerald-depth', 'Serene emerald sanctuary backdrop'],
  ['Crimson Vault', 'crimson-depth', 'Focused crimson-noir corner glow'],
  ['Golden Hour Dusk', 'gold-vignette', 'Subtle twilight amber perimeter glow'],
  ['Holo Grid', 'holo-lattice', 'Soft iridescent micro-lattice'],
  ['Lunar Surface', 'lunar-craters', 'Minimal geometric lunar disc silhouettes'],
  ['Chevron Slate', 'chevron-tile', 'Repeating subtle architectural chevrons'],
  ['Acoustic Foam', 'diamond-dots', 'Structured studio dot-diamond weave'],
  ['Spectrum Dusk', 'spectrum-wash', 'Soft tri-tone dusk gradient plane'],
  ['Crystal Cave', 'crystal-facets', 'Angular mineral facet background'],
  ['Quiet Paper', 'matte-grain', 'Clean ultra-minimal matte surface'],
  ['Laser Blueprint', 'fine-crossgrid', 'High-precision micro millimeter grid'],
  ['Midnight Rose', 'rose-depth', 'Dark rose-noir ambient backdrop'],
  ['Sapphire Deep', 'sapphire-wash', 'Deep maritime sapphire backdrop'],
  ['Cyber Grid Cyan', 'cyan-grid', 'Crisp cyan technical surface grid'],
  ['Omega Void', 'omega-radial', 'Deep void center with luminous edge'],
];

const BADGE_SPECS: Array<[string, string, string]> = [
  ['Starforge Crest', 'star', 'Five-point forged stellar emblem'],
  ['Aegis Shield', 'shield', 'Reinforced defender shield crest'],
  ['Cyber Bolt', 'bolt', 'High-voltage lightning insignia'],
  ['Sovereign Crown', 'crown', 'Three-peak royal sovereign emblem'],
  ['Crystal Prism', 'diamond', 'Faceted diamond prism badge'],
  ['Crescent Moon', 'crescent', 'Luminous night crescent accessory'],
  ['Flame Core', 'flame', 'Radiant eternal flame crest'],
  ['Compass Rose', 'compass', 'Four-point explorer compass pin'],
  ['Infinity Loop', 'infinity', 'Continuous mathematical infinity emblem'],
  ['Lotus Crest', 'lotus', 'Layered serene lotus emblem'],
  ['Orbit Atom', 'orbit', 'Spinning planetary orbit insignia'],
  ['Feather Quill', 'feather', 'Creator and writer quill pin'],
  ['Valkyrie Wing', 'wing', 'Swept silver-violet wing accessory'],
  ['Hexa Core', 'hexagon', 'Precision six-sided tech emblem'],
  ['Trident Peak', 'trident', 'Tri-pronged maritime crest'],
  ['Heart Beat', 'heart', 'Faceted crystal heart pin'],
  ['Sound Wave', 'wave', 'Harmonic audio creator crest'],
  ['Target Reticle', 'target', 'Precision sharpshooter reticle'],
  ['Keystone Gem', 'gem', 'Beveled emerald-cut keystone'],
  ['Trophy Cup', 'trophy', 'Tournament champion insignia'],
  ['Hourglass', 'hourglass', 'Timeless chrono-keeper pin'],
  ['Anchor Mark', 'anchor', 'Steadfast community anchor crest'],
  ['Sunburst Seal', 'sun', 'Eight-ray solar medallion'],
  ['Snowflake Crystal', 'snowflake', 'Six-fold winter frost crest'],
  ['Leaf Emblem', 'leaf', 'Botanical guardian pin'],
  ['Rocket Thruster', 'rocket', 'Early-orbit pioneer rocket'],
  ['Code Brackets', 'code', 'Developer chevron code badge'],
  ['Music Clef', 'music', 'Melodic studio accessory'],
  ['Gamepad Pad', 'gamepad', 'Arcade strategist crest'],
  ['Palette Brush', 'palette', 'Visual artist insignia'],
  ['Book Tome', 'book', 'Scholar & mentor emblem'],
  ['Crown Halo', 'halo', 'Minimal floating halo crest'],
  ['Sparkle Trio', 'sparkles', 'Three-star celebratory pin'],
  ['Bell Chime', 'bell', 'Community herald bell badge'],
  ['Eye Sentinel', 'eye', 'Watchful guardian emblem'],
  ['Lock Vault', 'lock', 'Verified security sentinel'],
  ['Sword & Star', 'sword', 'Quest vanguard emblem'],
  ['Ribbon Medal', 'medal', 'Honor merit ribbon pin'],
  ['Globe Grid', 'globe', 'Global community connector'],
  ['Cloud Aura', 'cloud', 'Dreamer cloud sanctuary pin'],
  ['Terminal Prompt', 'terminal', 'System architect prompt badge'],
  ['Mountain Peak', 'mountain', 'Summit climber insignia'],
  ['Camera Lens', 'lens', 'Aperture optics badge'],
  ['Magnet Flux', 'flux', 'Charged magnetic crest'],
  ['Butterfly Wing', 'butterfly', 'Symmetrical prism butterfly'],
  ['Castle Rook', 'rook', 'Grandmaster tactician rook'],
  ['Sakura Petal', 'sakura', 'Five-petal spring blossom'],
  ['Lantern Glow', 'lantern', 'Festive glowing lantern'],
  ['Satellite Dish', 'satellite', 'Deep-space relay badge'],
  ['Diamond Crown', 'tiara', 'Jeweled prism crown pin'],
  ['Check Verified', 'checkshield', 'Trusted community emblem'],
  ['Nexora Core', 'nexora', 'Signature NEXORA geometric emblem'],
];

const CHAT_THEME_SPECS: Array<[string, string, string]> = [
  ['Obsidian Pure', 'obsidian', 'Ultra-clean dark obsidian room surface'],
  ['Violet Aurora', 'aurora', 'Soft violet and cyan upper ambient wash'],
  ['Cobalt Grid', 'grid', 'Deep cobalt surface with subtle hairline grid'],
  ['Cyber Teal', 'teal-glow', 'Crisp cyber-teal directional corner glow'],
  ['Midnight Rose', 'rose-wash', 'Moody dark rose twilight accent'],
  ['Emerald Terminal', 'terminal', 'Clean matrix emerald ambient room'],
  ['Astral Nebula', 'nebula', 'Deep purple-blue starry nebula wash'],
  ['Solar Dusk', 'warm-dusk', 'Subtle warm amber dark lounge atmosphere'],
  ['Glacier Vault', 'ice-wash', 'Cool frost-blue dark sanctuary'],
  ['Arcade Synth', 'synth', 'Neon magenta-violet dark arcade tone'],
  ['Monsoon Slate', 'monsoon', 'Cool misty ocean-slate dark room'],
  ['Royal Obsidian', 'gold-trim', 'Refined dark obsidian with subtle gold warmth'],
  ['Sakura Night', 'sakura', 'Soft blossom pink-indigo night theme'],
  ['Deep Ocean', 'ocean', 'Calm abyssal blue-teal chat theme'],
  ['Crimson Lounge', 'crimson', 'Focused dark charcoal with crimson warmth'],
  ['Starfield Dark', 'stars', 'Minimal quiet starlight background'],
  ['Blueprint Room', 'blueprint', 'Precision dark CAD schematic grid'],
  ['Mint Console', 'mint', 'Refreshing mint-tinted dark surface'],
  ['Amethyst Velvet', 'velvet', 'Smooth royal amethyst depth'],
  ['Horizon Cyan', 'horizon', 'Luminous bottom-up cyan horizon'],
  ['Graphite Minimal', 'graphite', 'Low-glare matte studio graphite'],
  ['Dhaka Neon', 'dhaka', 'Electric blue and emerald city night'],
  ['Sapphire Study', 'sapphire', 'Focused deep sapphire reading tone'],
  ['Orchid Twilight', 'orchid', 'Soft orchid and twilight blue wash'],
  ['Copper Dark', 'copper', 'Warm brushed copper ambient glow'],
  ['Arctic Night', 'arctic', 'Sub-zero clear indigo-ice chat theme'],
  ['Jade Courtyard', 'jade', 'Tranquil deep jade architectural tone'],
  ['Plasma Dark', 'plasma', 'Charged ultraviolet ambient glow'],
  ['Velvet Mocha', 'mocha', 'Warm muted espresso-slate dark tone'],
  ['Periwinkle Mist', 'periwinkle', 'Airy cool periwinkle twilight'],
  ['Turquoise Cove', 'turquoise', 'Glowing midnight turquoise cove'],
  ['Ruby Noir', 'ruby', 'High-contrast obsidian with ruby gleam'],
  ['Silver Slate', 'silver', 'Crisp cool silver-slate contrast'],
  ['Indigo Depth', 'indigo', 'Deep meditative indigo gradient'],
  ['Lime Cyber', 'lime', 'Focused dark cyber-lime accent'],
  ['Coral Night', 'coral', 'Soft sunset coral over charcoal'],
  ['Prism Soft', 'prism', 'Gentle corner-to-corner prism tint'],
  ['Honey Obsidian', 'honey', 'Muted warm honey-gold charcoal'],
  ['Cobalt Horizon', 'cobalt-h', 'Deep cobalt glow from top edge'],
  ['Lavender Haze', 'lavender', 'Restful lavender twilight room'],
  ['Bioluminescent', 'bio', 'Subtle seafoam and cyan deep glow'],
  ['Titan Steel', 'steel', 'Clean industrial steel-slate finish'],
  ['Sunset Lounge', 'sunset', 'Warm violet-rose sunset transition'],
  ['Forest Midnight', 'forest', 'Quiet deep pine-emerald dark tone'],
  ['Starlight Pearl', 'pearl', 'Subtle pearl sheen on obsidian'],
  ['Neon Sky', 'sky', 'Electric sky-blue dark studio room'],
  ['Garnet Dark', 'garnet', 'Rich dark garnet evening palette'],
  ['Chrono Slate', 'chrono', 'Minimal horological slate grid'],
  ['Nebula Cyan', 'nebula-c', 'Deep cyan-indigo cosmic glow'],
  ['Twilight Mist', 'twilight', 'Balanced violet-indigo dusk mist'],
  ['Frost Mesh', 'frost-grid', 'Crisp frosted hairline grid room'],
  ['Nexora Prime', 'nexora', 'Signature purple-blue-cyan NEXORA theme'],
];

const SEASONAL_SPECS: Array<[string, string, string, string]> = [
  ['Eid Crescent Gold', 'Eid', 'crescent-stars', 'Golden crescent moon and twinkling festive stars'],
  ['Eid Lantern Glow', 'Eid', 'lanterns', 'Warm hanging lanterns radiating golden light'],
  ['Eid Emerald Noor', 'Eid', 'arabesque', 'Emerald and gold geometric crescent frame'],
  ['Eid Starlight Night', 'Eid', 'night-stars', 'Deep sapphire festive night with luminous moon'],
  ['Eid Saffron Silk', 'Eid', 'silk-arch', 'Regal saffron-rose ornamental arch'],
  ['Eid Pearl Mosque', 'Eid', 'dome-arch', 'Serene pearl dome silhouette & crescent'],
  ['Eid Silver Hilal', 'Eid', 'silver-crescent', 'Crisp silver crescent with cyan shimmer'],
  ['Eid Joy Confetti', 'Eid', 'gold-sparkles', 'Celebratory golden starlight confetti'],
  ['Winter Frost Crown', 'Winter', 'snowflakes', 'Six-fold frosted ice crystals and cool mist'],
  ['Winter Aurora Borealis', 'Winter', 'aurora', 'Flowing glacial green and cyan winter lights'],
  ['Winter Snowfall', 'Winter', 'snow-drift', 'Soft drifting snowflakes over midnight slate'],
  ['Winter Ice Crystal', 'Winter', 'ice-prism', 'Sharp translucent icicle diamond rim'],
  ['Winter Pine Hearth', 'Winter', 'warm-pine', 'Cozy hearth amber over frost pine'],
  ['Winter Polar Star', 'Winter', 'polar-star', 'Bright guiding north star aura'],
  ['Winter Glacier Halo', 'Winter', 'glacier', 'Frosted sapphire crystal ring'],
  ['Winter Solstice Night', 'Winter', 'solstice', 'Long winter night silver moonshine'],
  ['Sakura Blossom', 'Spring', 'petals', 'Drifting soft pink cherry blossom petals'],
  ['Sakura Moon', 'Spring', 'sakura-moon', 'Full spring moon framed by sakura branches'],
  ['Spring Meadow Dew', 'Spring', 'dew-drops', 'Fresh mint leaves and morning dew glint'],
  ['Spring Butterfly', 'Spring', 'butterflies', 'Delicate pastel prism wings'],
  ['Spring Iris Mist', 'Spring', 'iris-wave', 'Soft iris violet and rose petals'],
  ['Spring Sunshower', 'Spring', 'prism-rain', 'Warm sunlit droplets and soft rainbow'],
  ['Pohela Boishakh Crimson', 'Festival', 'alpona', 'Festive crimson-ivory Alpona geometric flourish'],
  ['Boishakh Marigold', 'Festival', 'marigold', 'Warm marigold orange and cream festival ring'],
  ['Monsoon Meghla', 'Monsoon', 'rain-clouds', 'Dramatic slate clouds and cool cyan rain'],
  ['Monsoon Kadam Bloom', 'Monsoon', 'kadam-orbs', 'Golden orb blossoms in silver monsoon rain'],
  ['Monsoon Lightning', 'Monsoon', 'thunder-sky', 'Electric cobalt rain streaks across twilight'],
  ['Monsoon River Mist', 'Monsoon', 'river-ripples', 'Serene silver river ripples and cool blue'],
  ['Summer Cyber Sun', 'Summer', 'solar-synth', 'Bright synthwave summer sun & neon horizon'],
  ['Summer Lagoon', 'Summer', 'lagoon-waves', 'Luminous turquoise tropical tide'],
  ['Summer Coral Reef', 'Summer', 'coral-glow', 'Vibrant coral peach & seafoam shimmer'],
  ['Summer Starry Camp', 'Summer', 'fireflies', 'Warm summer fireflies over pine dark'],
  ['Autumn Crimson Leaf', 'Autumn', 'maple-leaves', 'Drifting crimson and amber autumn leaves'],
  ['Autumn Harvest Moon', 'Autumn', 'harvest-moon', 'Warm glowing amber harvest moon'],
  ['Autumn Golden Mist', 'Autumn', 'amber-haze', 'Soft golden dusk foliage haze'],
  ['Autumn Copper Wind', 'Autumn', 'copper-swirl', 'Swirling warm copper and chestnut breeze'],
  ['Halloween Phantom', 'Halloween', 'phantom-mist', 'Eerie violet mist and glowing eyes motif'],
  ['Halloween Jack Glow', 'Halloween', 'ember-jack', 'Smoldering pumpkin-amber nocturnal aura'],
  ['Halloween Midnight Bat', 'Halloween', 'nocturne-wings', 'Dark gothic crescent and bat wing silhouettes'],
  ['Halloween Witchlight', 'Halloween', 'witch-orbs', 'Floating neon emerald & violet wisps'],
  ['Halloween Crimson Fang', 'Halloween', 'crimson-lace', 'Gothic crimson filigree frame'],
  ['Halloween Blood Moon', 'Halloween', 'blood-moon', 'Dramatic crimson lunar eclipse'],
  ['New Year Fireworks', 'New Year', 'fireworks', 'Bursting gold, cyan, and magenta sparklers'],
  ['New Year Champagne', 'New Year', 'champagne-fizz', 'Rising golden celebratory bubbles'],
  ['New Year Midnight Ball', 'New Year', 'disco-prism', 'Faceted midnight countdown prism sparks'],
  ['New Year Neon 2026', 'New Year', 'neon-celebrate', 'Vibrant violet-cyan celebration ribbons'],
  ['Cyber Fest Hologram', 'Cyber Fest', 'holo-festival', 'Iridescent festival hologram wave'],
  ['Cyber Fest Laser', 'Cyber Fest', 'laser-show', 'Concert laser beams across obsidian stage'],
  ['Gamer Cup Trophy', 'Tournament', 'champion-gold', 'Champion gold wreath and trophy crest'],
  ['Tournament MVP Flame', 'Tournament', 'mvp-aura', 'Competitive blue-crimson victory flame'],
  ['Anniversary Founder', 'Anniversary', 'founder-crest', 'Limited NEXORA commemorative anniversary seal'],
  ['Starlight Gala', 'Gala', 'gala-sparks', 'Black-tie obsidian and diamond gala aura'],
];

function computeRarity(index: number, isAnimated: boolean, isSeasonal: boolean): {
  rarity: DecorationRarity;
  isFree: boolean;
  priceBdt: number;
  isLimited: boolean;
  stock: number | null;
} {
  if (index < 6) {
    return { rarity: 'free', isFree: true, priceBdt: 0, isLimited: false, stock: null };
  }
  if (isSeasonal && index >= 36) {
    return {
      rarity: 'limited',
      isFree: false,
      priceBdt: 140 + (index % 5) * 35,
      isLimited: true,
      stock: 40 + (index % 6) * 20,
    };
  }
  if (index >= 46) {
    return {
      rarity: 'exclusive',
      isFree: false,
      priceBdt: isAnimated ? 260 + (index % 4) * 30 : 210 + (index % 4) * 25,
      isLimited: index % 2 === 0,
      stock: index % 2 === 0 ? 50 : null,
    };
  }
  if (index >= 35) {
    return {
      rarity: 'legendary',
      isFree: false,
      priceBdt: isAnimated ? 175 + (index % 5) * 20 : 145 + (index % 5) * 15,
      isLimited: false,
      stock: null,
    };
  }
  if (index >= 20) {
    return {
      rarity: 'epic',
      isFree: false,
      priceBdt: isAnimated ? 105 + (index % 6) * 15 : 85 + (index % 6) * 10,
      isLimited: false,
      stock: null,
    };
  }
  return {
    rarity: 'premium',
    isFree: false,
    priceBdt: isAnimated ? 65 + (index % 5) * 10 : 45 + (index % 5) * 10,
    isLimited: false,
    stock: null,
  };
}

function buildCategoryItems(
  category: StoreCategoryId,
  prefix: string,
  previewType: StoreProductRecord['previewType'],
  animated: boolean,
  count: number,
  builder: (idx: number, palette: PaletteEntry) => {
    title: string;
    description: string;
    renderConfig: DecorationRenderConfig;
    collection?: string;
    grantNameEffect?: string;
    grantChatTheme?: string;
  }
): StoreProductRecord[] {
  const items: StoreProductRecord[] = [];
  const baseDateMs = Date.UTC(2026, 0, 1);

  for (let i = 0; i < count; i++) {
    const palette = PALETTES[(i * 5 + category.length) % PALETTES.length];
    const spec = builder(i, palette);
    const meta = computeRarity(i, animated, category === 'seasonal_decorations');
    const num = String(i + 1).padStart(2, '0');
    const id = `${prefix}_${num}`;
    items.push({
      id,
      category,
      title: spec.title,
      description: spec.description,
      priceBdt: meta.priceBdt,
      isFree: meta.isFree,
      isLimited: meta.isLimited,
      limitedUntil: meta.isLimited ? '2026-12-31T23:59:59.000Z' : null,
      stock: meta.stock,
      active: true,
      animated,
      rarity: meta.rarity,
      collection: spec.collection || palette.collection,
      popularity: 1000 - i * 11 + (animated ? 120 : 0) + (meta.isFree ? 250 : 0),
      renderConfig: spec.renderConfig,
      previewType,
      previewValue: id,
      grantFeature:
        category === 'avatar_frames' || category === 'animated_frames'
          ? 'profile_decoration'
          : category === 'profile_banners'
          ? 'profile_banner'
          : undefined,
      grantDecoration:
        category === 'avatar_frames' || category === 'animated_frames' ? id : undefined,
      grantNameEffect: spec.grantNameEffect,
      grantChatTheme: spec.grantChatTheme,
      createdAt: new Date(baseDateMs + i * 3600_000).toISOString(),
    });
  }
  return items;
}

let cachedBuiltInDecorations: StoreProductRecord[] | null = null;

export function getAllBuiltInDecorations(): StoreProductRecord[] {
  if (cachedBuiltInDecorations) return cachedBuiltInDecorations;

  const frames = buildCategoryItems('avatar_frames', 'dec_frame', 'frame', false, FRAME_SPECS.length, (i, p) => {
    const [title, motif, description] = FRAME_SPECS[i];
    return {
      title: `${title} Frame`,
      description,
      renderConfig: { motif, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: 'none' },
    };
  });

  const banners = buildCategoryItems('profile_banners', 'dec_banner', 'banner', false, BANNER_SPECS.length, (i, p) => {
    const [title, pattern, description] = BANNER_SPECS[i];
    return {
      title: `${title} Banner`,
      description,
      renderConfig: { motif: pattern, pattern, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: 'none' },
    };
  });

  const animatedFrames = buildCategoryItems('animated_frames', 'dec_anim', 'animated_frame', true, ANIMATED_FRAME_SPECS.length, (i, p) => {
    const [title, motif, description] = ANIMATED_FRAME_SPECS[i];
    const anims: DecorationRenderConfig['animation'][] = ['spin', 'pulse', 'shimmer', 'sparkle', 'aurora', 'float'];
    return {
      title: `${title} Halo`,
      description,
      renderConfig: { motif, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: anims[i % anims.length] },
    };
  });

  const profileEffects = buildCategoryItems('profile_effects', 'dec_pfx', 'profile_effect', true, PROFILE_EFFECT_SPECS.length, (i, p) => {
    const [title, motif, description] = PROFILE_EFFECT_SPECS[i];
    const anims: DecorationRenderConfig['animation'][] = ['sparkle', 'aurora', 'rain', 'pulse', 'shimmer', 'float'];
    return {
      title: `${title} Effect`,
      description,
      renderConfig: { motif, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: anims[i % anims.length] },
    };
  });

  const nameEffects = buildCategoryItems('name_effects', 'dec_nfx', 'name_effect', true, NAME_EFFECT_SPECS.length, (i, p) => {
    const [title, animKey, description] = NAME_EFFECT_SPECS[i];
    return {
      title: `${title} Text FX`,
      description,
      grantNameEffect: `dec_nfx_${String(i + 1).padStart(2, '0')}`,
      renderConfig: {
        motif: animKey,
        primary: p.primary,
        secondary: p.secondary,
        accent: p.accent,
        animation: animKey === 'prism' ? 'prism' : animKey === 'pulse' ? 'pulse' : 'shimmer',
      },
    };
  });

  const nameColors = buildCategoryItems('name_colors', 'dec_ncl', 'name_color', false, NAME_COLOR_SPECS.length, (i, p) => {
    const [title, c1, c2, description] = NAME_COLOR_SPECS[i];
    return {
      title,
      description,
      renderConfig: {
        motif: c1 === c2 ? 'solid' : 'gradient',
        primary: c1,
        secondary: c2,
        accent: p.accent,
        animation: 'none',
      },
    };
  });

  const profileBackgrounds = buildCategoryItems('profile_backgrounds', 'dec_pbg', 'profile_background', false, PROFILE_BG_SPECS.length, (i, p) => {
    const [title, pattern, description] = PROFILE_BG_SPECS[i];
    return {
      title: `${title} Surface`,
      description,
      renderConfig: { motif: pattern, pattern, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: 'none' },
    };
  });

  const badges = buildCategoryItems('custom_badges', 'dec_bdg', 'badge', false, BADGE_SPECS.length, (i, p) => {
    const [title, glyph, description] = BADGE_SPECS[i];
    return {
      title: `${title} Badge`,
      description,
      renderConfig: { motif: glyph, glyph, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: 'none' },
    };
  });

  const chatThemes = buildCategoryItems('chat_themes', 'dec_cth', 'chat_theme', false, CHAT_THEME_SPECS.length, (i, p) => {
    const [title, pattern, description] = CHAT_THEME_SPECS[i];
    return {
      title: `${title} Theme`,
      description,
      grantChatTheme: `dec_cth_${String(i + 1).padStart(2, '0')}`,
      renderConfig: { motif: pattern, pattern, primary: p.primary, secondary: p.secondary, accent: p.accent, animation: 'none' },
    };
  });

  const seasonal = buildCategoryItems('seasonal_decorations', 'dec_sea', 'seasonal', true, SEASONAL_SPECS.length, (i, p) => {
    const [title, season, motif, description] = SEASONAL_SPECS[i];
    return {
      title,
      description,
      collection: `${season} Collection`,
      renderConfig: {
        motif,
        season,
        primary: p.primary,
        secondary: p.secondary,
        accent: p.accent,
        animation: i % 2 === 0 ? 'sparkle' : 'float',
      },
    };
  });

  cachedBuiltInDecorations = [
    ...frames,
    ...banners,
    ...animatedFrames,
    ...profileEffects,
    ...nameEffects,
    ...nameColors,
    ...profileBackgrounds,
    ...badges,
    ...chatThemes,
    ...seasonal,
  ];

  return cachedBuiltInDecorations;
}

const builtInMap = new Map<string, StoreProductRecord>();
export function findBuiltInDecoration(id: string | null | undefined): StoreProductRecord | undefined {
  if (!id) return undefined;
  if (builtInMap.size === 0) {
    for (const item of getAllBuiltInDecorations()) {
      builtInMap.set(item.id, item);
    }
  }
  return builtInMap.get(id);
}
