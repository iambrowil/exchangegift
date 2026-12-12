/**
 * Secret Santa Kids — DataAdapter (Demo Mode + Ready-to-Connect Supabase Mode)
 *
 * IMPORTANT SECURITY NOTE:
 * - Demo Mode stores data in browser localStorage so the UI works offline in Acode
 *   or before Supabase is configured. Client-side storage is NOT a security boundary.
 * - Production mode routes login, wishlist permissions, and atomic Secret Santa drawing
 *   through Supabase PostgreSQL RLS policies and Edge Functions (see /supabase/).
 */

export const SUPABASE_CONFIG = {
  // Replace with your Supabase Project URL and public anon key when deploying.
  // Never place service_role keys in frontend files.
  url: '',
  anonKey: ''
};

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey);
}

const STORAGE_DB_KEY = 'ssk_demo_db_v4';
const SESSION_KEY = 'ssk_session_v1';
const RATE_LIMIT_KEY = 'ssk_login_attempts_v1';
const ADMIN_RATE_LIMIT_KEY = 'ssk_admin_attempts_v1';
const ADMIN_PASSCODE_HASH = '3b45bb6a7094a766c09821d99bc1bdb7236caef3d30f9d22efe9f2c935e81632';

function sha256PureJs(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function sha256Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  if (window.crypto?.subtle) {
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return sha256PureJs(binary);
}

/**
 * SHA-256 helper via Web Crypto API for Demo Mode access code hashing
 */
export async function hashAccessCode(code) {
  const normalized = String(code || '').trim().toUpperCase();
  return sha256Utf8(`ssk_salt_${normalized}`);
}

/**
 * Cryptographically random Fisher-Yates derangement (no self-assignment, 1-to-1 bijection)
 */
export function generateDerangementIds(participantIds) {
  const n = participantIds.length;
  if (n < 2) {
    throw new Error('At least 2 active participants are required to run the Secret Santa draw.');
  }

  const givers = [...participantIds];
  const recipients = [...participantIds];

  // Sattolo's algorithm guarantees a single-cycle derangement (no fixed points: recipients[i] !== givers[i])
  const randBytes = new Uint32Array(n);
  window.crypto.getRandomValues(randBytes);

  for (let i = n - 1; i > 0; i--) {
    const j = randBytes[i] % i; // strictly < i ensures a full derangement cycle
    const tmp = recipients[i];
    recipients[i] = recipients[j];
    recipients[j] = tmp;
  }

  const pairs = givers.map((giverId, idx) => ({
    giver_id: giverId,
    recipient_id: recipients[idx]
  }));

  // Strict invariant guard: 1 recipient per participant, zero overlaps, zero self-assignments
  const giverSet = new Set(pairs.map((p) => p.giver_id));
  const recipientSet = new Set(pairs.map((p) => p.recipient_id));
  if (
    giverSet.size !== n ||
    recipientSet.size !== n ||
    pairs.some((p) => p.giver_id === p.recipient_id)
  ) {
    throw new Error('Draw validation failed: overlapping or self-assignment detected.');
  }

  return pairs;
}

export function generateSafeAccessCode() {
  const words = ['SNOW', 'STAR', 'GIFT', 'BELL', 'TREE', 'MINT', 'COZY', 'ELF', 'PINE', 'WISH'];
  const arr = new Uint32Array(2);
  window.crypto.getRandomValues(arr);
  const word = words[arr[0] % words.length];
  const num = String(100 + (arr[1] % 900));
  return `${word}-${num}`;
}

export const DEFAULT_SITE_CONFIG = {
  brand_title: 'MAAM JASMINE AND GRADE 9 - JOHN YEAR END PARTY',
  hero_kicker: 'Exchange Gift',
  hero_heading: 'Let the Christmas Magic Begin!',
  hero_subtitle:
    'Step into our snowy toy village! Pick a cheerful holiday character, build your secret gift wishlist, and see the friend assigned to you once the organizers run the Secret Santa draw.',
  hero_image: 'assets/aistudio/Screenshot_2026-12-12-04-56-47-705_com.facebook.katana-edit_e08dfe04.jpg',
  hero_image_alt: 'Welcome to Grade 9 John — Respect, Responsibility, Resilience, and Excellence'
};

export function validateHeroImageSource(raw) {
  const src = String(raw || '').trim();
  if (!src) return { valid: true, src: DEFAULT_SITE_CONFIG.hero_image };
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[a-zA-Z0-9+/=]+$/i.test(src)) {
    return { valid: true, src };
  }
  if (/^assets\/[a-zA-Z0-9_.\-/]+$/i.test(src) && !src.includes('..')) {
    return { valid: true, src };
  }
  try {
    const parsed = new URL(src);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { valid: true, src: parsed.toString() };
    }
  } catch {
    // invalid URL
  }
  return {
    valid: false,
    error: 'Please upload a JPG/PNG/WebP picture or enter a valid https:// or http:// image link.'
  };
}

function createInitialSeedData() {
  const eventId = 'evt-jas-john-2026';
  const now = new Date().toISOString();

  // Demo codes for testing:
  // Maam Jasmine (Organizer + Wisher): JAS-2026
  // John (Organizer + Wisher): JOHN-2026
  // Leo: SNOW-101, Maya: STAR-202, Noah: GIFT-303, Chloe: BELL-404
  return {
    mode: 'demo',
    site_config: { ...DEFAULT_SITE_CONFIG },
    event: {
      id: eventId,
      name: DEFAULT_SITE_CONFIG.brand_title,
      description: 'Bring a wrapped mystery gift, wear your coziest holiday outfit, and get ready for games, food, and Secret Santa surprises!',
      event_date: '2026-12-20T16:00',
      venue: 'Quezon City Clubhouse',
      gift_budget: '500',
      registration_deadline: '2026-12-15',
      wishlist_deadline: '2026-12-17',
      event_status: 'open', // 'open' | 'drawn' | 'locked'
      organizer_id: 'p-jas',
      created_at: now
    },
    participants: [
      {
        id: 'p-jas',
        event_id: eventId,
        display_name: 'Maam Jasmine',
        role: 'organizer',
        avatar: 'elf',
        access_code_plain_demo: 'JAS-2026',
        access_code_hash: null,
        is_active: true,
        has_completed_wishlist: true,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      },
      {
        id: 'p-john',
        event_id: eventId,
        display_name: 'John',
        role: 'organizer',
        avatar: 'bear',
        access_code_plain_demo: 'JOHN-2026',
        access_code_hash: null,
        is_active: true,
        has_completed_wishlist: false,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      },
      {
        id: 'p-leo',
        event_id: eventId,
        display_name: 'Leo',
        role: 'participant',
        avatar: 'reindeer',
        access_code_plain_demo: 'SNOW-101',
        access_code_hash: null,
        is_active: true,
        has_completed_wishlist: true,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      },
      {
        id: 'p-maya',
        event_id: eventId,
        display_name: 'Maya',
        role: 'participant',
        avatar: 'snowman',
        access_code_plain_demo: 'STAR-202',
        access_code_hash: null,
        is_active: true,
        has_completed_wishlist: true,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      },
      {
        id: 'p-noah',
        event_id: eventId,
        display_name: 'Noah',
        role: 'participant',
        avatar: 'penguin',
        access_code_plain_demo: 'GIFT-303',
        access_code_hash: null,
        is_active: true,
        has_completed_wishlist: true,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      },
      {
        id: 'p-chloe',
        event_id: eventId,
        display_name: 'Chloe',
        role: 'participant',
        avatar: 'gingerbread',
        access_code_plain_demo: 'BELL-404',
        access_code_hash: null,
        is_active: true,
        has_completed_wishlist: true,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      }
    ],
    wishlist_items: [
      {
        id: 'w-1',
        participant_id: 'p-jas',
        item_name: 'Cozy Peppermint Mug & Cocoa Kit',
        description: 'A cheerful winter ceramic mug with marshmallow hot cocoa packets.',
        image_path: '',
        product_url: '',
        category: 'Treats & Cozy',
        priority: 'must_have',
        preferred_color: 'Red & White',
        preferred_size: 'Standard',
        notes: 'Dark or milk chocolate both sound yummy!',
        sort_order: 1,
        created_at: now
      },
      {
        id: 'w-2',
        participant_id: 'p-leo',
        item_name: 'Space Rocket Building Blocks Set',
        description: 'Mini brick building kit with an astronaut figurine and launch pad.',
        image_path: '',
        product_url: '',
        category: 'Building Toys',
        priority: 'must_have',
        preferred_color: 'Blue & Silver',
        preferred_size: 'Small/Medium Box',
        notes: 'I love space explorers and STEM building sets.',
        sort_order: 1,
        created_at: now
      },
      {
        id: 'w-3',
        participant_id: 'p-leo',
        item_name: 'Glow-in-the-Dark Star Stickers',
        description: 'Stick-on constellations and planets for my bedroom ceiling.',
        image_path: '',
        product_url: '',
        category: 'Room Decor',
        priority: 'would_love',
        preferred_color: 'Yellow / Aqua',
        preferred_size: '',
        notes: 'Any space theme works!',
        sort_order: 2,
        created_at: now
      },
      {
        id: 'w-4',
        participant_id: 'p-maya',
        item_name: 'Watercolor Paint & Sketchbook Pack',
        description: '12-color washable watercolor palette with thick art paper.',
        image_path: '',
        product_url: '',
        category: 'Arts & Crafts',
        priority: 'must_have',
        preferred_color: 'Pastel Rainbow',
        preferred_size: 'A4 Pad',
        notes: 'I love painting winter animals and snowy cottages!',
        sort_order: 1,
        created_at: now
      },
      {
        id: 'w-5',
        participant_id: 'p-maya',
        item_name: 'Fluffy Winter Reindeer Socks',
        description: 'Warm fuzzy socks with cute holiday reindeer faces.',
        image_path: '',
        product_url: '',
        category: 'Wearables',
        priority: 'anything',
        preferred_color: 'Cream or Green',
        preferred_size: 'Kids Medium',
        notes: '',
        sort_order: 2,
        created_at: now
      },
      {
        id: 'w-6',
        participant_id: 'p-noah',
        item_name: 'Cardboard Marble Run Maze',
        description: 'DIY track kit where marbles race down ramps and loops.',
        image_path: '',
        product_url: '',
        category: 'Games & Puzzles',
        priority: 'must_have',
        preferred_color: 'Bright Green',
        preferred_size: '',
        notes: 'Anything hands-on and puzzle-like is awesome.',
        sort_order: 1,
        created_at: now
      },
      {
        id: 'w-7',
        participant_id: 'p-chloe',
        item_name: 'Mini Plush Snowman Keychain',
        description: 'Soft pocket-sized plushie I can clip onto my school backpack.',
        image_path: '',
        product_url: '',
        category: 'Plushies',
        priority: 'must_have',
        preferred_color: 'White & Gold',
        preferred_size: 'Mini',
        notes: 'Or a cute penguin plushie!',
        sort_order: 1,
        created_at: now
      }
    ],
    draw_assignments: [],
    announcements: [
      {
        id: 'ann-1',
        event_id: eventId,
        title: 'Welcome to MAAM JASMINE AND GRADE 9 - JOHN YEAR END PARTY!',
        message: 'Please finish adding at least one gift idea to your wishlist before December 17 so your Secret Santa knows what makes you smile.',
        created_at: now
      },
      {
        id: 'ann-2',
        event_id: eventId,
        title: 'Gift Budget Reminder',
        message: 'Keep gifts around ₱500—handmade cards and drawings are always welcome alongside your gift!',
        created_at: now
      }
    ],
    social_posts: [
      {
        id: 'post-1',
        event_id: eventId,
        author_id: 'p-jas',
        message: "Welcome to our Party Socials wall! Share what holiday snacks you're excited for or drop a cheerful hello to everyone.",
        image_path: '',
        cheers: ['p-john', 'p-leo'],
        created_at: now
      },
      {
        id: 'post-2',
        event_id: eventId,
        author_id: 'p-john',
        message: "Reminder from John: Once the draw starts, use Secret Santa Chat to ask your Wisher about colors or sizes without spoiling the surprise!",
        image_path: '',
        cheers: ['p-jas', 'p-maya'],
        created_at: now
      }
    ],
    secret_chats: []
  };
}

class DemoAdapter {
  async ensureReady() {
    let db = this.readDb();
    if (!db) {
      db = createInitialSeedData();
      for (const p of db.participants) {
        p.access_code_hash = await hashAccessCode(p.access_code_plain_demo);
      }
      this.writeDb(db);
    } else {
      let upgraded = false;
      if (!Array.isArray(db.social_posts)) {
        db.social_posts = [];
        upgraded = true;
      }
      if (!Array.isArray(db.secret_chats)) {
        db.secret_chats = [];
        upgraded = true;
      }
      if (db.event && db.event.name === "Ms. Jas and John's Christmas Party") {
        db.event.name = 'MAAM JASMINE AND GRADE 9 - JOHN YEAR END PARTY';
        upgraded = true;
      }
      if (!db.site_config || typeof db.site_config !== 'object') {
        db.site_config = {
          ...DEFAULT_SITE_CONFIG,
          brand_title: (db.event && db.event.name) || DEFAULT_SITE_CONFIG.brand_title
        };
        upgraded = true;
      }
      if (upgraded) {
        this.writeDb(db);
      }
    }
    return db;
  }

  readDb() {
    try {
      const raw = localStorage.getItem(STORAGE_DB_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  writeDb(db) {
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
  }

  async resetDemo() {
    localStorage.removeItem(STORAGE_DB_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(RATE_LIMIT_KEY);
    return this.ensureReady();
  }

  getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  getRateLimitState() {
    try {
      const raw = localStorage.getItem(RATE_LIMIT_KEY);
      if (!raw) return { count: 0, lockedUntil: 0 };
      const parsed = JSON.parse(raw);
      if (parsed.lockedUntil && Date.now() > parsed.lockedUntil) {
        localStorage.removeItem(RATE_LIMIT_KEY);
        return { count: 0, lockedUntil: 0 };
      }
      return parsed;
    } catch {
      return { count: 0, lockedUntil: 0 };
    }
  }

  recordFailedAttempt() {
    const state = this.getRateLimitState();
    const nextCount = (state.count || 0) + 1;
    const lockedUntil = nextCount >= 5 ? Date.now() + 30_000 : 0;
    const next = { count: nextCount, lockedUntil };
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(next));
    return next;
  }

  clearRateLimit() {
    localStorage.removeItem(RATE_LIMIT_KEY);
  }

  async login(displayName, accessCode) {
    const rate = this.getRateLimitState();
    if (rate.lockedUntil && Date.now() < rate.lockedUntil) {
      const secs = Math.ceil((rate.lockedUntil - Date.now()) / 1000);
      throw new Error(`Too many tries. Please wait ${secs} seconds before trying again.`);
    }

    const db = await this.ensureReady();
    const cleanName = String(displayName || '').trim().toLowerCase();
    const inputHash = await hashAccessCode(accessCode);

    const participant = db.participants.find(
      (p) => p.is_active && p.display_name.trim().toLowerCase() === cleanName
    );

    if (!participant || participant.access_code_hash !== inputHash) {
      const updated = this.recordFailedAttempt();
      if (updated.lockedUntil) {
        throw new Error('Too many incorrect tries. Login paused for 30 seconds.');
      }
      throw new Error('Name or access code did not match. Ask your party host if you need help!');
    }

    this.clearRateLimit();
    const session = {
      participantId: participant.id,
      role: participant.role,
      displayName: participant.display_name,
      loggedInAt: new Date().toISOString()
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async getPublicLandingData() {
    const db = await this.ensureReady();
    return {
      event: db.event,
      siteConfig: db.site_config || { ...DEFAULT_SITE_CONFIG },
      participantCount: db.participants.filter((p) => p.is_active).length
    };
  }

  async getDemoLoginRoster() {
    const db = await this.ensureReady();
    return db.participants
      .filter((p) => p.is_active)
      .map((p) => ({
        display_name: p.display_name,
        role: p.role,
        avatar: p.avatar,
        demo_code: p.access_code_plain_demo || 'Regenerated'
      }));
  }

  async getCurrentParticipant() {
    const session = this.getSession();
    if (!session) return null;
    const db = await this.ensureReady();
    const found = db.participants.find((p) => p.id === session.participantId && p.is_active);
    if (!found) {
      this.logout();
      return null;
    }
    return this.sanitizeParticipantForSelf(found);
  }

  sanitizeParticipantForSelf(p) {
    const { access_code_hash, access_code_plain_demo, ...safe } = p;
    return safe;
  }

  async getDashboardData() {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const myItems = db.wishlist_items.filter((w) => w.participant_id === me.id);
    const assignment = db.draw_assignments.find((a) => a.giver_id === me.id);
    const recipient = assignment
      ? db.participants.find((p) => p.id === assignment.recipient_id)
      : null;

    return {
      me,
      event: db.event,
      myWishlistCount: myItems.length,
      hasDrawn: db.event.event_status === 'drawn' || db.event.event_status === 'locked',
      recipient: recipient
        ? { id: recipient.id, display_name: recipient.display_name, avatar: recipient.avatar }
        : null,
      announcements: [...db.announcements].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      )
    };
  }

  async updateMyAvatar(avatarId) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const target = db.participants.find((p) => p.id === me.id);
    target.avatar = avatarId;
    this.writeDb(db);
    return this.sanitizeParticipantForSelf(target);
  }

  async updatePrepStage(stage) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const target = db.participants.find((p) => p.id === me.id);
    target.prep_stage = stage;
    this.writeDb(db);
    return this.sanitizeParticipantForSelf(target);
  }

  async getMyWishlist() {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    return db.wishlist_items
      .filter((w) => w.participant_id === me.id)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async saveWishlistItem(itemData) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const now = new Date().toISOString();

    if (itemData.id) {
      const existing = db.wishlist_items.find(
        (w) => w.id === itemData.id && w.participant_id === me.id
      );
      if (!existing) throw new Error('You can only edit your own wishlist items.');
      Object.assign(existing, {
        item_name: itemData.item_name,
        description: itemData.description,
        image_path: itemData.image_path,
        product_url: itemData.product_url,
        category: itemData.category,
        priority: itemData.priority,
        preferred_color: itemData.preferred_color,
        preferred_size: itemData.preferred_size,
        notes: itemData.notes,
        updated_at: now
      });
    } else {
      const mine = db.wishlist_items.filter((w) => w.participant_id === me.id);
      const maxOrder = mine.reduce((m, i) => Math.max(m, i.sort_order || 0), 0);
      db.wishlist_items.push({
        id: `w-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        participant_id: me.id,
        item_name: itemData.item_name,
        description: itemData.description,
        image_path: itemData.image_path || '',
        product_url: itemData.product_url || '',
        category: itemData.category || 'Toys & Games',
        priority: itemData.priority || 'would_love',
        preferred_color: itemData.preferred_color || '',
        preferred_size: itemData.preferred_size || '',
        notes: itemData.notes || '',
        sort_order: maxOrder + 1,
        created_at: now,
        updated_at: now
      });
    }

    // Update participant wishlist completion flag
    const selfRow = db.participants.find((p) => p.id === me.id);
    selfRow.has_completed_wishlist = db.wishlist_items.some((w) => w.participant_id === me.id);
    this.writeDb(db);
    return this.getMyWishlist();
  }

  async deleteWishlistItem(itemId) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const target = db.wishlist_items.find((w) => w.id === itemId);
    if (!target || target.participant_id !== me.id) {
      throw new Error('Unauthorized wishlist action.');
    }
    db.wishlist_items = db.wishlist_items.filter((w) => w.id !== itemId);
    const selfRow = db.participants.find((p) => p.id === me.id);
    selfRow.has_completed_wishlist = db.wishlist_items.some((w) => w.participant_id === me.id);
    this.writeDb(db);
    return this.getMyWishlist();
  }

  async reorderWishlistItem(itemId, direction) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const mine = db.wishlist_items
      .filter((w) => w.participant_id === me.id)
      .sort((a, b) => a.sort_order - b.sort_order);

    const idx = mine.findIndex((w) => w.id === itemId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= mine.length) return mine;

    const tempOrder = mine[idx].sort_order;
    mine[idx].sort_order = mine[swapIdx].sort_order;
    mine[swapIdx].sort_order = tempOrder;
    this.writeDb(db);
    return this.getMyWishlist();
  }

  async getDrawingStageData() {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();

    const drawActive = db.event.event_status === 'drawn' || db.event.event_status === 'locked';
    const myAssignment = drawActive
      ? db.draw_assignments.find((a) => a.giver_id === me.id)
      : null;

    const recipient = myAssignment
      ? db.participants.find((p) => p.id === myAssignment.recipient_id)
      : null;

    const recipientWishlist = recipient
      ? db.wishlist_items
          .filter((w) => w.participant_id === recipient.id)
          .sort((a, b) => a.sort_order - b.sort_order)
      : [];

    return {
      me,
      event: db.event,
      drawActive,
      hasViewedBefore: me.has_viewed_assignment,
      assignedRecipient: recipient
        ? { id: recipient.id, display_name: recipient.display_name, avatar: recipient.avatar }
        : null,
      recipientWishlist
    };
  }

  async markAssignmentViewed() {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const selfRow = db.participants.find((p) => p.id === me.id);
    if (selfRow) {
      selfRow.has_viewed_assignment = true;
      this.writeDb(db);
    }
  }

  // Organizer-only methods (enforced on server via RLS + Edge Functions in Supabase)
  async requireOrganizer() {
    const me = await this.getCurrentParticipant();
    if (!me || me.role !== 'organizer') {
      throw new Error('Organizer access required.');
    }
    return me;
  }

  async getOrganizerData() {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    // Privacy guard: NEVER return access_code_hash, wishlist item contents, or draw_assignments mapping here!
    const safeParticipants = db.participants.map((p) => ({
      id: p.id,
      display_name: p.display_name,
      role: p.role,
      avatar: p.avatar,
      access_code: p.access_code_plain_demo || '',
      is_active: p.is_active,
      has_completed_wishlist: p.has_completed_wishlist,
      has_viewed_assignment: p.has_viewed_assignment,
      created_at: p.created_at
    }));

    return {
      event: db.event,
      participants: safeParticipants,
      announcements: [...db.announcements].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      ),
      drawCompleted: db.draw_assignments.length > 0
    };
  }

  async createOrganizerAndEvent(payload) {
    const organizerName = String(payload.organizerName || '').trim();
    const accessCode = String(payload.accessCode || '').trim().toUpperCase();
    const coOrganizerName = String(payload.coOrganizerName || '').trim();
    const eventName = String(payload.eventName || '').trim();
    const eventDate = String(payload.eventDate || '').trim();
    const venue = String(payload.venue || '').trim();
    const giftBudget = String(payload.giftBudget || '').trim();

    if (!organizerName || !accessCode || accessCode.length < 4) {
      throw new Error('Please enter an organizer name and an access code (at least 4 characters).');
    }
    if (!eventName || !eventDate || !venue || !giftBudget) {
      throw new Error('Please fill in the event name, date, venue, and target budget.');
    }
    if (coOrganizerName && coOrganizerName.toLowerCase() === organizerName.toLowerCase()) {
      throw new Error('Co-organizer name must be different from the primary organizer name.');
    }

    const now = new Date().toISOString();
    const eventId = `evt-${Date.now()}`;
    const orgId = `p-org-${Date.now()}`;
    const orgHash = await hashAccessCode(accessCode);

    const participants = [
      {
        id: orgId,
        event_id: eventId,
        display_name: organizerName,
        role: 'organizer',
        avatar: 'elf',
        access_code_plain_demo: accessCode,
        access_code_hash: orgHash,
        is_active: true,
        has_completed_wishlist: false,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      }
    ];

    let coOrganizer = null;
    if (coOrganizerName) {
      const coCode = generateSafeAccessCode();
      const coHash = await hashAccessCode(coCode);
      participants.push({
        id: `p-coorg-${Date.now() + 1}`,
        event_id: eventId,
        display_name: coOrganizerName,
        role: 'organizer',
        avatar: 'bear',
        access_code_plain_demo: coCode,
        access_code_hash: coHash,
        is_active: true,
        has_completed_wishlist: false,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: now
      });
      coOrganizer = { displayName: coOrganizerName, generatedCode: coCode };
    }

    const existingDb = this.readDb();
    const preservedSiteConfig = existingDb?.site_config
      ? { ...DEFAULT_SITE_CONFIG, ...existingDb.site_config, brand_title: eventName }
      : { ...DEFAULT_SITE_CONFIG, brand_title: eventName };

    const eventDateOnly = eventDate.slice(0, 10);
    const freshDb = {
      mode: 'demo',
      site_config: preservedSiteConfig,
      event: {
        id: eventId,
        name: eventName,
        description: `Welcome to ${eventName}! Add your wishes and check back once an organizer runs the Secret Santa draw.`,
        event_date: eventDate,
        venue,
        gift_budget: giftBudget,
        registration_deadline: eventDateOnly,
        wishlist_deadline: eventDateOnly,
        event_status: 'open',
        organizer_id: orgId,
        created_at: now
      },
      participants,
      wishlist_items: [],
      draw_assignments: [],
      announcements: [
        {
          id: `ann-${Date.now()}`,
          event_id: eventId,
          title: `Welcome to ${eventName}!`,
          message: `Party is at ${venue}. Target gift budget is ₱${giftBudget}. Add your wishlist items before the draw!`,
          created_at: now
        }
      ],
      social_posts: [
        {
          id: `post-${Date.now()}`,
          event_id: eventId,
          author_id: orgId,
          message: `Welcome to ${eventName}! Feel free to share festive updates or gift clues here.`,
          image_path: '',
          cheers: [],
          created_at: now
        }
      ],
      secret_chats: []
    };

    this.writeDb(freshDb);
    this.clearRateLimit();

    const session = {
      participantId: orgId,
      role: 'organizer',
      displayName: organizerName,
      loggedInAt: now
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return { session, organizerCode: accessCode, coOrganizer };
  }

  async addParticipant(displayName, role = 'participant') {
    const created = await this.addParticipantsBatch(displayName, role);
    return created[0];
  }

  async addParticipantsBatch(rawNames, role = 'participant') {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    if (db.event.event_status === 'locked') {
      throw new Error('Event is locked after drawing.');
    }
    if (db.event.event_status !== 'open') {
      throw new Error('Official drawing is already done. Reset the draw before adding more participants.');
    }

    const safeRole = role === 'organizer' ? 'organizer' : 'participant';
    const names = String(rawNames || '')
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!names.length) {
      throw new Error('Please enter at least one participant name.');
    }

    const created = [];
    for (const clean of names) {
      const duplicate = db.participants.some(
        (p) => p.display_name.trim().toLowerCase() === clean.toLowerCase()
      );
      if (duplicate) {
        throw new Error(`"${clean}" is already in the participant list.`);
      }

      const plainCode = generateSafeAccessCode();
      const codeHash = await hashAccessCode(plainCode);
      const id = `p-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      db.participants.push({
        id,
        event_id: db.event.id,
        display_name: clean,
        role: safeRole,
        avatar: safeRole === 'organizer' ? 'bear' : 'elf',
        access_code_plain_demo: plainCode,
        access_code_hash: codeHash,
        is_active: true,
        has_completed_wishlist: false,
        has_viewed_assignment: false,
        prep_stage: 'not_started',
        created_at: new Date().toISOString()
      });
      created.push({ displayName: clean, generatedCode: plainCode, role: safeRole });
    }

    this.writeDb(db);
    return created;
  }

  async clearSampleWishers() {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    if (db.event.event_status !== 'open') {
      throw new Error('Cannot clear wishers after the official drawing has started.');
    }
    const keptIds = new Set(
      db.participants.filter((p) => p.role === 'organizer').map((p) => p.id)
    );
    db.participants = db.participants.filter((p) => keptIds.has(p.id));
    db.wishlist_items = db.wishlist_items.filter((w) => keptIds.has(w.participant_id));
    this.writeDb(db);
  }

  async updateParticipantName(participantId, newName) {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    const clean = String(newName || '').trim();
    if (!clean) throw new Error('Name cannot be empty.');
    const duplicate = db.participants.some(
      (p) => p.id !== participantId && p.display_name.trim().toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) throw new Error('Another participant already uses that name.');
    const target = db.participants.find((p) => p.id === participantId);
    if (!target) throw new Error('Participant not found.');
    target.display_name = clean;
    this.writeDb(db);
  }

  async removeParticipant(participantId) {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    if (db.event.event_status !== 'open') {
      throw new Error('Cannot remove participants after the official drawing has started.');
    }
    const target = db.participants.find((p) => p.id === participantId);
    if (!target) throw new Error('Participant not found.');
    if (target.role === 'organizer') {
      throw new Error('The event organizer cannot be removed.');
    }
    db.participants = db.participants.filter((p) => p.id !== participantId);
    db.wishlist_items = db.wishlist_items.filter((w) => w.participant_id !== participantId);
    this.writeDb(db);
  }

  async regenerateParticipantCode(participantId) {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    const target = db.participants.find((p) => p.id === participantId);
    if (!target) throw new Error('Participant not found.');
    const newCode = generateSafeAccessCode();
    target.access_code_plain_demo = newCode;
    target.access_code_hash = await hashAccessCode(newCode);
    this.writeDb(db);
    return { displayName: target.display_name, generatedCode: newCode };
  }

  async updateEventSettings(settings) {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    Object.assign(db.event, {
      name: settings.name,
      description: settings.description,
      gift_budget: settings.gift_budget,
      event_date: settings.event_date,
      venue: settings.venue,
      registration_deadline: settings.registration_deadline,
      wishlist_deadline: settings.wishlist_deadline
    });
    if (db.site_config && settings.name) {
      db.site_config.brand_title = settings.name;
    }
    this.writeDb(db);
    return db.event;
  }

  async startOfficialDrawing() {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    if (db.draw_assignments.length > 0 || db.event.event_status !== 'open') {
      throw new Error('Official drawing has already been completed and cannot be run twice.');
    }
    const activeIds = db.participants.filter((p) => p.is_active).map((p) => p.id);
    if (activeIds.length < 2) {
      throw new Error('At least 2 active participants are needed to run the Secret Santa drawing.');
    }
    const pairs = generateDerangementIds(activeIds);
    const now = new Date().toISOString();
    db.draw_assignments = pairs.map((pair, idx) => ({
      id: `draw-${Date.now()}-${idx}`,
      event_id: db.event.id,
      giver_id: pair.giver_id,
      recipient_id: pair.recipient_id,
      created_at: now
    }));
    db.event.event_status = 'drawn';
    this.writeDb(db);
    return { assignedCount: pairs.length };
  }

  async resetOfficialDrawing() {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    if (db.event.event_status === 'locked') {
      throw new Error('Event is already locked and the drawing cannot be reset.');
    }
    db.draw_assignments = [];
    db.secret_chats = [];
    db.event.event_status = 'open';
    for (const p of db.participants) {
      p.has_viewed_assignment = false;
    }
    this.writeDb(db);
    return db.event;
  }

  async lockEvent() {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    if (db.draw_assignments.length === 0) {
      throw new Error('Run the official drawing before locking the event.');
    }
    db.event.event_status = 'locked';
    this.writeDb(db);
    return db.event;
  }

  async saveAnnouncement(title, message, editId = '') {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    const cleanTitle = String(title || '').trim();
    const cleanMsg = String(message || '').trim();
    if (!cleanTitle || !cleanMsg) {
      throw new Error('Please fill in both an announcement title and message.');
    }
    if (editId) {
      const existing = db.announcements.find((a) => a.id === editId);
      if (existing) {
        existing.title = cleanTitle;
        existing.message = cleanMsg;
      }
    } else {
      db.announcements.unshift({
        id: `ann-${Date.now()}`,
        event_id: db.event.id,
        title: cleanTitle,
        message: cleanMsg,
        created_at: new Date().toISOString()
      });
    }
    this.writeDb(db);
  }

  async deleteAnnouncement(annId) {
    await this.requireOrganizer();
    const db = await this.ensureReady();
    db.announcements = db.announcements.filter((a) => a.id !== annId);
    this.writeDb(db);
  }

  // Social Party Wall methods (accessible to any signed-in participant)
  async getSocialPosts() {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const byId = new Map(db.participants.map((p) => [p.id, p]));

    const posts = [...db.social_posts]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((post) => {
        const author = byId.get(post.author_id);
        const cheers = Array.isArray(post.cheers) ? post.cheers : [];
        return {
          id: post.id,
          author_id: post.author_id,
          author_name: author ? author.display_name : 'Party Guest',
          author_avatar: author ? author.avatar : 'elf',
          author_role: author ? author.role : 'participant',
          message: post.message || '',
          image_path: post.image_path || '',
          cheer_count: cheers.length,
          has_cheered: cheers.includes(me.id),
          can_delete: post.author_id === me.id || me.role === 'organizer',
          created_at: post.created_at
        };
      });

    return { me, event: db.event, posts };
  }

  async createSocialPost({ message, image_path = '' }) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const cleanMsg = String(message || '').trim().slice(0, 500);
    const cleanImg = typeof image_path === 'string' && image_path.startsWith('data:image/')
      ? image_path
      : '';

    if (!cleanMsg && !cleanImg) {
      throw new Error('Please write a message or attach a picture before posting.');
    }

    const db = await this.ensureReady();
    db.social_posts.unshift({
      id: `post-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      event_id: db.event.id,
      author_id: me.id,
      message: cleanMsg,
      image_path: cleanImg,
      cheers: [],
      created_at: new Date().toISOString()
    });
    this.writeDb(db);
    return this.getSocialPosts();
  }

  async toggleSocialCheer(postId) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const post = db.social_posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found.');
    if (!Array.isArray(post.cheers)) post.cheers = [];
    if (post.cheers.includes(me.id)) {
      post.cheers = post.cheers.filter((id) => id !== me.id);
    } else {
      post.cheers.push(me.id);
    }
    this.writeDb(db);
    return this.getSocialPosts();
  }

  async deleteSocialPost(postId) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const post = db.social_posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found.');
    if (post.author_id !== me.id && me.role !== 'organizer') {
      throw new Error('You can only delete your own posts.');
    }
    db.social_posts = db.social_posts.filter((p) => p.id !== postId);
    this.writeDb(db);
    return this.getSocialPosts();
  }

  // Anonymous Secret Santa <-> Wisher Private Chat
  async getSecretChatThreads() {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const drawActive = db.event.event_status === 'drawn' || db.event.event_status === 'locked';

    if (!drawActive) {
      return {
        me,
        event: db.event,
        drawActive: false,
        recipient: null,
        hasMySanta: false,
        recipientThread: [],
        santaThread: []
      };
    }

    const myOut = db.draw_assignments.find((a) => a.giver_id === me.id);
    const recipientRow = myOut
      ? db.participants.find((p) => p.id === myOut.recipient_id)
      : null;

    const myIn = db.draw_assignments.find((a) => a.recipient_id === me.id);

    const recipientThread = myOut
      ? db.secret_chats
          .filter((c) => c.giver_id === me.id && c.recipient_id === myOut.recipient_id)
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
          .map((c) => ({
            id: c.id,
            is_mine: c.sender_role === 'santa',
            sender_label:
              c.sender_role === 'santa'
                ? 'You (as Secret Santa)'
                : recipientRow
                  ? recipientRow.display_name
                  : 'Your Wisher',
            message: c.message,
            created_at: c.created_at
          }))
      : [];

    // Privacy guard: NEVER expose myIn.giver_id, real name, or avatar in santaThread!
    const santaThread = myIn
      ? db.secret_chats
          .filter((c) => c.recipient_id === me.id && c.giver_id === myIn.giver_id)
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
          .map((c) => ({
            id: c.id,
            is_mine: c.sender_role === 'wisher',
            sender_label: c.sender_role === 'wisher' ? 'You' : 'Your Secret Santa',
            message: c.message,
            created_at: c.created_at
          }))
      : [];

    return {
      me,
      event: db.event,
      drawActive: true,
      recipient: recipientRow
        ? { id: recipientRow.id, display_name: recipientRow.display_name, avatar: recipientRow.avatar }
        : null,
      hasMySanta: Boolean(myIn),
      recipientThread,
      santaThread
    };
  }

  async sendSecretChatMessage(threadType, message) {
    const me = await this.getCurrentParticipant();
    if (!me) throw new Error('Not signed in.');
    const db = await this.ensureReady();
    const drawActive = db.event.event_status === 'drawn' || db.event.event_status === 'locked';
    if (!drawActive) {
      throw new Error('Secret Santa Chat opens after the official drawing!');
    }

    const cleanMsg = String(message || '').trim().slice(0, 400);
    if (!cleanMsg) {
      throw new Error('Please type a message before sending.');
    }

    const now = new Date().toISOString();
    if (threadType === 'to_recipient') {
      const myOut = db.draw_assignments.find((a) => a.giver_id === me.id);
      if (!myOut) throw new Error('Your recipient assignment was not found.');
      db.secret_chats.push({
        id: `chat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        event_id: db.event.id,
        assignment_id: myOut.id,
        giver_id: myOut.giver_id,
        recipient_id: myOut.recipient_id,
        sender_role: 'santa',
        message: cleanMsg,
        created_at: now
      });
    } else if (threadType === 'to_santa') {
      const myIn = db.draw_assignments.find((a) => a.recipient_id === me.id);
      if (!myIn) throw new Error('Your Secret Santa assignment was not found.');
      db.secret_chats.push({
        id: `chat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        event_id: db.event.id,
        assignment_id: myIn.id,
        giver_id: myIn.giver_id,
        recipient_id: myIn.recipient_id,
        sender_role: 'wisher',
        message: cleanMsg,
        created_at: now
      });
    } else {
      throw new Error('Invalid chat thread.');
    }

    this.writeDb(db);
    return this.getSecretChatThreads();
  }

  // ========================================================================
  // System Admin Oversight & Account Management (In-Memory Token Auth)
  // ========================================================================
  getAdminRateLimitState() {
    try {
      const raw = localStorage.getItem(ADMIN_RATE_LIMIT_KEY);
      if (!raw) return { count: 0, lockedUntil: 0 };
      const parsed = JSON.parse(raw);
      if (parsed.lockedUntil && Date.now() > parsed.lockedUntil) {
        localStorage.removeItem(ADMIN_RATE_LIMIT_KEY);
        return { count: 0, lockedUntil: 0 };
      }
      return parsed;
    } catch {
      return { count: 0, lockedUntil: 0 };
    }
  }

  async verifyAdminPasscode(passcode) {
    const rate = this.getAdminRateLimitState();
    if (rate.lockedUntil && Date.now() < rate.lockedUntil) {
      const secs = Math.ceil((rate.lockedUntil - Date.now()) / 1000);
      throw new Error(`Too many failed admin attempts. Wait ${secs} seconds.`);
    }

    const normalized = String(passcode || '').trim().toUpperCase();
    if (!normalized) {
      throw new Error('Please enter the admin passcode.');
    }

    const candidateHash = await sha256Utf8(`ssk_admin_salt_v1:${normalized}`);
    if (candidateHash !== ADMIN_PASSCODE_HASH) {
      const nextCount = (rate.count || 0) + 1;
      const lockedUntil = nextCount >= 5 ? Date.now() + 30_000 : 0;
      localStorage.setItem(ADMIN_RATE_LIMIT_KEY, JSON.stringify({ count: nextCount, lockedUntil }));
      if (lockedUntil) {
        throw new Error('Too many incorrect tries. Admin login paused for 30 seconds.');
      }
      throw new Error('Invalid admin passcode.');
    }

    localStorage.removeItem(ADMIN_RATE_LIMIT_KEY);
    const bytes = new Uint8Array(24);
    window.crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    this._adminToken = token;
    return token;
  }

  logoutAdmin(token) {
    if (!token || this._adminToken === token) {
      this._adminToken = null;
    }
  }

  requireAdmin(token) {
    if (!token || !this._adminToken || token !== this._adminToken) {
      throw new Error('Admin session expired. Please sign in again.');
    }
  }

  async getAdminOverviewData(token) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    const byId = new Map(db.participants.map((p) => [p.id, p]));

    const accounts = db.participants.map((p) => {
      const wishlistCount = db.wishlist_items.filter((w) => w.participant_id === p.id).length;
      const postCount = db.social_posts.filter((post) => post.author_id === p.id).length;
      const outMatch = db.draw_assignments.find((a) => a.giver_id === p.id);
      const inMatch = db.draw_assignments.find((a) => a.recipient_id === p.id);
      const assignedRecipient = outMatch ? byId.get(outMatch.recipient_id) : null;
      const assignedSanta = inMatch ? byId.get(inMatch.giver_id) : null;

      return {
        id: p.id,
        display_name: p.display_name,
        role: p.role,
        avatar: p.avatar,
        access_code: p.access_code_plain_demo || '—',
        is_active: p.is_active,
        has_completed_wishlist: p.has_completed_wishlist,
        has_viewed_assignment: p.has_viewed_assignment,
        prep_stage: p.prep_stage || 'not_started',
        wishlist_count: wishlistCount,
        post_count: postCount,
        assigned_to_name: assignedRecipient ? assignedRecipient.display_name : null,
        secret_santa_name: assignedSanta ? assignedSanta.display_name : null,
        created_at: p.created_at
      };
    });

    const wishlistItems = db.wishlist_items.map((w) => {
      const owner = byId.get(w.participant_id);
      return {
        ...w,
        owner_name: owner ? owner.display_name : 'Deleted Account',
        owner_avatar: owner ? owner.avatar : 'elf'
      };
    });

    const drawAssignments = db.draw_assignments.map((a) => {
      const giver = byId.get(a.giver_id);
      const recipient = byId.get(a.recipient_id);
      const chatCount = db.secret_chats.filter(
        (c) => c.giver_id === a.giver_id && c.recipient_id === a.recipient_id
      ).length;
      return {
        id: a.id,
        giver_id: a.giver_id,
        giver_name: giver ? giver.display_name : 'Unknown',
        giver_avatar: giver ? giver.avatar : 'elf',
        giver_viewed: Boolean(giver?.has_viewed_assignment),
        giver_prep: giver?.prep_stage || 'not_started',
        recipient_id: a.recipient_id,
        recipient_name: recipient ? recipient.display_name : 'Unknown',
        recipient_avatar: recipient ? recipient.avatar : 'elf',
        chat_count: chatCount,
        created_at: a.created_at
      };
    });

    const socialPosts = [...db.social_posts]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((post) => {
        const author = byId.get(post.author_id);
        return {
          ...post,
          author_name: author ? author.display_name : 'Deleted Account',
          author_avatar: author ? author.avatar : 'elf',
          author_role: author ? author.role : 'participant',
          cheer_count: Array.isArray(post.cheers) ? post.cheers.length : 0
        };
      });

    const secretChats = [...db.secret_chats]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((c) => {
        const giver = byId.get(c.giver_id);
        const recipient = byId.get(c.recipient_id);
        return {
          id: c.id,
          giver_name: giver ? giver.display_name : 'Unknown',
          recipient_name: recipient ? recipient.display_name : 'Unknown',
          sender_role: c.sender_role,
          message: c.message,
          created_at: c.created_at
        };
      });

    return {
      event: db.event,
      siteConfig: db.site_config || { ...DEFAULT_SITE_CONFIG },
      accounts,
      wishlistItems,
      drawAssignments,
      announcements: [...db.announcements].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      ),
      socialPosts,
      secretChats
    };
  }

  async adminDeleteAccount(token, participantId) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    const target = db.participants.find((p) => p.id === participantId);
    if (!target) throw new Error('Account not found.');

    const hadDrawReference = db.draw_assignments.some(
      (a) => a.giver_id === participantId || a.recipient_id === participantId
    );

    db.participants = db.participants.filter((p) => p.id !== participantId);
    db.wishlist_items = db.wishlist_items.filter((w) => w.participant_id !== participantId);
    db.social_posts = db.social_posts
      .filter((post) => post.author_id !== participantId)
      .map((post) => ({
        ...post,
        cheers: Array.isArray(post.cheers) ? post.cheers.filter((id) => id !== participantId) : []
      }));
    db.secret_chats = db.secret_chats.filter(
      (c) => c.giver_id !== participantId && c.recipient_id !== participantId
    );

    if (hadDrawReference) {
      db.draw_assignments = [];
      db.secret_chats = [];
      db.event.event_status = 'open';
      for (const p of db.participants) {
        p.has_viewed_assignment = false;
      }
    }

    if (db.event.organizer_id === participantId) {
      const nextOrg = db.participants.find((p) => p.role === 'organizer') || db.participants[0];
      db.event.organizer_id = nextOrg ? nextOrg.id : '';
    }

    const activeSession = this.getSession();
    if (activeSession && activeSession.participantId === participantId) {
      this.logout();
    }

    this.writeDb(db);
    return {
      deletedName: target.display_name,
      deletedRole: target.role,
      drawReset: hadDrawReference
    };
  }

  async adminDeleteWishlistItem(token, itemId) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    const target = db.wishlist_items.find((w) => w.id === itemId);
    if (!target) throw new Error('Wishlist item not found.');
    db.wishlist_items = db.wishlist_items.filter((w) => w.id !== itemId);
    const owner = db.participants.find((p) => p.id === target.participant_id);
    if (owner) {
      owner.has_completed_wishlist = db.wishlist_items.some((w) => w.participant_id === owner.id);
    }
    this.writeDb(db);
  }

  async adminDeleteSocialPost(token, postId) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    db.social_posts = db.social_posts.filter((p) => p.id !== postId);
    this.writeDb(db);
  }

  async adminDeleteAnnouncement(token, annId) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    db.announcements = db.announcements.filter((a) => a.id !== annId);
    this.writeDb(db);
  }

  async adminResetDraw(token) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    db.draw_assignments = [];
    db.secret_chats = [];
    db.event.event_status = 'open';
    for (const p of db.participants) {
      p.has_viewed_assignment = false;
    }
    this.writeDb(db);
  }

  async adminResetEntireParty(token) {
    this.requireAdmin(token);
    await this.resetDemo();
  }

  async adminUpdateSiteConfig(token, payload) {
    this.requireAdmin(token);
    const db = await this.ensureReady();

    const brandTitle = String(payload.brand_title || '').trim().slice(0, 100);
    const heroKicker = String(payload.hero_kicker || '').trim().slice(0, 60);
    const heroHeading = String(payload.hero_heading || '').trim().slice(0, 100);
    const heroSubtitle = String(payload.hero_subtitle || '').trim().slice(0, 360);
    const heroImageAlt = String(payload.hero_image_alt || '').trim().slice(0, 140);

    if (!brandTitle) {
      throw new Error('Site title / header cannot be empty.');
    }
    if (!heroHeading) {
      throw new Error('Hero headline cannot be empty.');
    }

    const imgCheck = validateHeroImageSource(payload.hero_image);
    if (!imgCheck.valid) {
      throw new Error(imgCheck.error);
    }

    db.site_config = {
      brand_title: brandTitle,
      hero_kicker: heroKicker || DEFAULT_SITE_CONFIG.hero_kicker,
      hero_heading: heroHeading,
      hero_subtitle: heroSubtitle || DEFAULT_SITE_CONFIG.hero_subtitle,
      hero_image: imgCheck.src,
      hero_image_alt: heroImageAlt || DEFAULT_SITE_CONFIG.hero_image_alt
    };
    db.event.name = brandTitle;
    this.writeDb(db);
    return db.site_config;
  }

  async adminResetSiteConfig(token) {
    this.requireAdmin(token);
    const db = await this.ensureReady();
    db.site_config = { ...DEFAULT_SITE_CONFIG };
    db.event.name = DEFAULT_SITE_CONFIG.brand_title;
    this.writeDb(db);
    return db.site_config;
  }
}

/**
 * Production Supabase Adapter Scaffold
 * Routes protected auth & drawing through Supabase Edge Functions, and queries RLS-protected tables.
 */
class SupabaseAdapter {
  constructor(url, anonKey) {
    this.url = url.replace(/\/$/, '');
    this.anonKey = anonKey;
  }

  getToken() {
    return localStorage.getItem('ssk_supabase_jwt') || '';
  }

  headers(extra = {}) {
    const token = this.getToken();
    return {
      apikey: this.anonKey,
      Authorization: `Bearer ${token || this.anonKey}`,
      'Content-Type': 'application/json',
      ...extra
    };
  }

  async invokeFunction(fnName, payload = {}) {
    const res = await fetch(`${this.url}/functions/v1/${fnName}`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Server request failed.');
    }
    return data;
  }

  async login(displayName, accessCode) {
    const data = await this.invokeFunction('auth-login', {
      display_name: displayName,
      access_code: accessCode
    });
    localStorage.setItem('ssk_supabase_jwt', data.token);
    localStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
    return data.session;
  }

  logout() {
    localStorage.removeItem('ssk_supabase_jwt');
    localStorage.removeItem(SESSION_KEY);
  }

  getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  async createOrganizerAndEvent(payload) {
    const data = await this.invokeFunction('create-organizer', payload);
    localStorage.setItem('ssk_supabase_jwt', data.token);
    localStorage.setItem(SESSION_KEY, JSON.stringify(data.session));
    return data;
  }

  // Additional REST calls map directly to Supabase RLS-enforced endpoints:
  // /rest/v1/events, /rest/v1/participants, /rest/v1/wishlist_items, /rest/v1/draw_assignments,
  // and /functions/v1/run-draw for the atomic organizer draw.
  async startOfficialDrawing() {
    return this.invokeFunction('run-draw', {});
  }
}

export const db = isSupabaseConfigured()
  ? new SupabaseAdapter(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey)
  : new DemoAdapter();
