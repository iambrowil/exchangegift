/**
 * Secret Santa Kids — Shared UI Utilities, Avatars, Audio FX & Safe DOM Helpers
 */

export const AVATARS = [
  {
    id: 'elf',
    name: 'Jingle Elf',
    type: 'image',
    src: 'assets/images/avatar-elf.jpg',
    bg: '#102C3B'
  },
  {
    id: 'reindeer',
    name: 'Dasher',
    type: 'image',
    src: 'assets/images/avatar-reindeer.jpg',
    bg: '#FFF0D6'
  },
  {
    id: 'snowman',
    name: 'Frosty',
    type: 'image',
    src: 'assets/images/avatar-snowman.jpg',
    bg: '#DCEEF8'
  },
  {
    id: 'penguin',
    name: 'Pip Penguin',
    type: 'svg',
    bg: '#153F54',
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="100" height="100" rx="22" fill="#153F54"/>
      <rect x="22" y="24" width="56" height="62" rx="18" fill="#1C2833"/>
      <rect x="30" y="42" width="40" height="40" rx="14" fill="#FFF8E9"/>
      <circle cx="39" cy="40" r="4.5" fill="#102C3B"/>
      <circle cx="61" cy="40" r="4.5" fill="#102C3B"/>
      <circle cx="40.5" cy="38.5" r="1.5" fill="#FFFFFF"/>
      <circle cx="62.5" cy="38.5" r="1.5" fill="#FFFFFF"/>
      <polygon points="44,48 56,48 50,56" fill="#FFD166"/>
      <rect x="26" y="57" width="48" height="10" rx="5" fill="#E34E4E"/>
      <rect x="28" y="14" width="44" height="14" rx="7" fill="#E34E4E"/>
      <circle cx="50" cy="12" r="7" fill="#FFFFFF"/>
    </svg>`
  },
  {
    id: 'gingerbread',
    name: 'Ginger Buddy',
    type: 'svg',
    bg: '#5B3319',
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="100" height="100" rx="22" fill="#176B50"/>
      <rect x="24" y="20" width="52" height="52" rx="20" fill="#B56A36"/>
      <rect x="20" y="66" width="60" height="24" rx="12" fill="#B56A36"/>
      <path d="M26 32 Q38 24 50 32 Q62 24 74 32" stroke="#FFF8E9" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="39" cy="44" r="4.5" fill="#102C3B"/>
      <circle cx="61" cy="44" r="4.5" fill="#102C3B"/>
      <path d="M40 54 Q50 63 60 54" stroke="#FFF8E9" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="76" r="4.5" fill="#E34E4E"/>
      <circle cx="50" cy="88" r="4.5" fill="#FFD166"/>
    </svg>`
  },
  {
    id: 'bear',
    name: 'Cocoa Bear',
    type: 'svg',
    bg: '#8B4F2B',
    svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="100" height="100" rx="22" fill="#214E66"/>
      <circle cx="29" cy="27" r="11" fill="#8B4F2B"/>
      <circle cx="71" cy="27" r="11" fill="#8B4F2B"/>
      <rect x="22" y="24" width="56" height="54" rx="22" fill="#9E5E35"/>
      <ellipse cx="50" cy="56" rx="16" ry="12" fill="#F6DFC2"/>
      <circle cx="38" cy="44" r="4" fill="#102C3B"/>
      <circle cx="62" cy="44" r="4" fill="#102C3B"/>
      <ellipse cx="50" cy="52" rx="5.5" ry="4" fill="#102C3B"/>
      <path d="M43 60 Q50 66 57 60" stroke="#102C3B" stroke-width="3" fill="none" stroke-linecap="round"/>
      <rect x="26" y="72" width="48" height="14" rx="7" fill="#176B50"/>
    </svg>`
  }
];

export function getAvatarDef(avatarId) {
  return AVATARS.find((a) => a.id === avatarId) || AVATARS[0];
}

export function renderAvatarHtml(avatarId, sizeClass = '') {
  const av = getAvatarDef(avatarId);
  if (av.type === 'image') {
    return `<div class="avatar-circle ${sizeClass}" style="background:${av.bg}">
      <img src="${escapeAttr(av.src)}" alt="${escapeAttr(av.name)}" referrerpolicy="no-referrer" loading="lazy" />
    </div>`;
  }
  return `<div class="avatar-circle ${sizeClass}" style="background:${av.bg}">${av.svg}</div>`;
}

/**
 * Safe text & attribute escaping to prevent XSS from user inputs
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(str) {
  return escapeHtml(str);
}

/**
 * Validate product URL strictly to http/https (blocking javascript: / data: XSS)
 */
export function sanitizeProductUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { valid: true, url: '' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'Product links must start with https:// or http://' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'Please enter a valid web link (for example https://example.com/toy).' };
  }
}

/**
 * Validate uploaded image file (JPEG/PNG/WebP <= 2MB)
 */
export function validateImageFile(file) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'Please choose a JPG, PNG, or WebP picture.' };
  }
  const maxBytes = 2 * 1024 * 1024;
  if (file.size > maxBytes) {
    return { valid: false, error: 'Picture must be 2 MB or smaller.' };
  }
  return { valid: true };
}

/**
 * Compress / convert uploaded image to a safe preview data URL for Demo Mode
 */
export function readImageAsDataUrl(file, maxWidth = 720) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected picture.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Web Audio API Festive Sound Synthesizer (with persistent Mute toggle)
 */
const SOUND_MUTE_KEY = 'ssk_sound_muted';

class SoundEngine {
  constructor() {
    this.ctx = null;
  }

  isMuted() {
    return localStorage.getItem(SOUND_MUTE_KEY) === 'true';
  }

  setMuted(muted) {
    localStorage.setItem(SOUND_MUTE_KEY, muted ? 'true' : 'false');
    this.updateButtons();
  }

  toggleMute() {
    this.setMuted(!this.isMuted());
    if (!this.isMuted()) {
      this.playChime();
    }
    return this.isMuted();
  }

  ensureContext() {
    if (this.isMuted()) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.08, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.27);
    });
  }

  playFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = now + idx * 0.11;
      const dur = idx === notes.length - 1 ? 0.55 : 0.22;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  updateButtons() {
    const muted = this.isMuted();
    document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      btn.textContent = muted ? 'Sound Off' : 'Sound On';
    });
  }
}

export const soundFX = new SoundEngine();

/**
 * Lightweight GPU-friendly Snowfall Generator (respects prefers-reduced-motion)
 */
export function initSnowfall(containerId = 'snow-layer', count = 22) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const flake = document.createElement('span');
    flake.className = 'snowflake';
    const size = 4 + (i % 5) * 1.4;
    flake.style.width = `${size}px`;
    flake.style.height = `${size}px`;
    flake.style.left = `${(i * 100) / count + (i % 3)}%`;
    flake.style.animationDuration = `${6 + (i % 6) * 1.4}s`;
    flake.style.animationDelay = `${-(i * 0.55)}s`;
    container.appendChild(flake);
  }
}

export function initStarfield(containerId = 'admin-star-layer', count = 115) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const isBottomBand = i < Math.round(count * 0.72);
    const x = ((i * 29 + (i % 7) * 11 + 5) % 96) + 2;
    const y = isBottomBand
      ? 68 + ((i * 19 + (i % 5) * 7) % 30)
      : 4 + ((i * 31 + (i % 4) * 9) % 60);

    // Keep the exact lower-right secret star corner clear of overlapping stars
    if (x > 94 && y > 92) continue;

    const isSparkle = i % 3 === 0;
    const star = document.createElement('span');

    if (isSparkle) {
      star.className = 'bg-star';
      const size = 5 + (i % 4) * 1.4;
      star.style.width = `${size}px`;
      star.style.height = `${size}px`;
      star.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" width="100%" height="100%" aria-hidden="true"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/></svg>`;
    } else {
      star.className = 'bg-star-dot';
      const dotSize = 2 + (i % 3) * 0.8;
      star.style.width = `${dotSize}px`;
      star.style.height = `${dotSize}px`;
    }

    star.style.left = `${x}%`;
    star.style.top = `${y}%`;
    star.style.animationDuration = `${2.0 + (i % 6) * 0.55}s`;
    star.style.animationDelay = `${-(i * 0.37)}s`;
    container.appendChild(star);
  }
}

/**
 * Live Countdown Helper
 */
export function startCountdown(targetIso, elements) {
  const update = () => {
    const target = new Date(targetIso).getTime();
    const diff = Math.max(0, target - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);

    if (elements.days) elements.days.textContent = String(days).padStart(2, '0');
    if (elements.hours) elements.hours.textContent = String(hours).padStart(2, '0');
    if (elements.mins) elements.mins.textContent = String(mins).padStart(2, '0');
    if (elements.secs) elements.secs.textContent = String(secs).padStart(2, '0');
  };
  update();
  return window.setInterval(update, 1000);
}

export function applySiteBranding(brandTitle) {
  const clean = String(brandTitle || '').trim();
  if (!clean) return;
  document.querySelectorAll('.brand-wordmark').forEach((el) => {
    el.textContent = clean;
  });
}

function syncStoredBranding() {
  try {
    const raw = localStorage.getItem('ssk_demo_db_v4');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const title = parsed?.site_config?.brand_title || parsed?.event?.name;
    if (title) applySiteBranding(title);
  } catch {
    // ignore storage parse failure
  }
}

/**
 * Wire Sound Toggles & Shared Demo Reset Button
 */
export function initSharedChrome(onDemoReset) {
  soundFX.updateButtons();
  document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => soundFX.toggleMute());
  });
  document.querySelectorAll('[data-demo-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof onDemoReset === 'function') {
        onDemoReset();
      }
    });
  });

  syncStoredBranding();
  window.addEventListener('storage', (e) => {
    if (e.key === 'ssk_demo_db_v4') {
      syncStoredBranding();
    }
  });

  initSecretAdminBugTrigger();
}

function initSecretAdminBugTrigger() {
  if (typeof document === 'undefined' || !document.body) return;
  const path = window.location.pathname.toLowerCase();
  if (path.endsWith('/admin.html') || path === 'admin.html' || path.endsWith('/admin')) return;
  if (document.getElementById('secret-admin-bug-btn')) return;

  const btn = document.createElement('button');
  btn.id = 'secret-admin-bug-btn';
  btn.type = 'button';
  btn.className = 'bug-admin-trigger';
  btn.setAttribute('aria-label', 'System check');
  btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M8 2l1.88 1.88"/><path d="M14.12 3.88L16 2"/>
    <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/>
    <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/>
    <path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/>
    <path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/>
    <path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/>
    <path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>
  </svg>`;

  let clickCount = 0;
  let lastClickTime = 0;

  btn.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastClickTime > 2500) {
      clickCount = 0;
    }
    clickCount += 1;
    lastClickTime = now;

    btn.classList.remove('is-tapped');
    void btn.offsetWidth;
    btn.classList.add('is-tapped');

    if (clickCount >= 3) {
      clickCount = 0;
      window.location.href = 'admin.html';
    }
  });

  document.body.appendChild(btn);
}

export function formatPriorityLabel(priority) {
  if (priority === 'must_have') return { text: 'Must Have', cls: 'priority-must' };
  if (priority === 'would_love') return { text: 'Would Love', cls: 'priority-love' };
  return { text: 'Anything Is Fine', cls: 'priority-any' };
}

export function formatDateFriendly(isoDate) {
  if (!isoDate) return 'TBD';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function extractBudgetNumber(raw) {
  const str = String(raw ?? '').trim();
  const match = str.replace(/,/g, '').match(/\d+(\.\d+)?/);
  return match ? match[0] : '';
}

export function formatPesoBudget(raw) {
  const str = String(raw ?? '').trim();
  if (!str) return '₱500';
  const numStr = extractBudgetNumber(str);
  if (numStr && /^[\s₱phpPHP0-9.,maxMAX-]+$/.test(str)) {
    const num = Number(numStr);
    if (!Number.isNaN(num)) {
      return `₱${num.toLocaleString('en-PH')}`;
    }
  }
  return str.startsWith('₱') ? str : `₱${str}`;
}

