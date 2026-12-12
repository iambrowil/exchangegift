/**
 * System Admin Login, Branding Control & Secret Oversight Vault
 * Holds admin authorization strictly in JS module memory (no localStorage/sessionStorage secrets).
 */
import { db, DEFAULT_SITE_CONFIG } from './supabase.js';
import {
  applySiteBranding,
  escapeAttr,
  escapeHtml,
  formatDateFriendly,
  formatPesoBudget,
  formatPriorityLabel,
  initStarfield,
  readImageAsDataUrl,
  renderAvatarHtml,
  soundFX,
  validateImageFile
} from './app.js';

initStarfield('admin-star-layer', 115);

let adminToken = null;
let cachedOverview = null;
let activeMainTab = 'accounts';
let activeSecretTab = 'matches';
let viewMode = 'console'; // 'console' | 'secret'
let openSecretAfterUnlock = false;

const loginView = document.getElementById('admin-login-view');
const alertsWrap = document.getElementById('admin-alerts-wrap');
const consoleView = document.getElementById('admin-console-view');
const secretView = document.getElementById('secret-oversight-view');
const exitLink = document.getElementById('admin-exit-link');
const lockBtn = document.getElementById('admin-lock-btn');

const loginForm = document.getElementById('admin-login-form');
const passcodeInput = document.getElementById('admin-passcode');
const toggleCodeBtn = document.getElementById('toggle-admin-code-btn');
const loginErrorBox = document.getElementById('admin-login-error');
const loginSubmitBtn = document.getElementById('admin-login-submit');

const feedbackBox = document.getElementById('admin-feedback');
const errorBox = document.getElementById('admin-error');
const modalBackdrop = document.getElementById('admin-modal-backdrop');
const modalTitle = document.getElementById('admin-modal-title');
const modalBody = document.getElementById('admin-modal-body');

const searchInput = document.getElementById('admin-account-search');
const roleFilter = document.getElementById('admin-role-filter');
const secretStarBtn = document.getElementById('secret-star-btn');

function syncStoredHeaderBranding() {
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

syncStoredHeaderBranding();

function showLoginError(msg) {
  loginErrorBox.textContent = msg;
  loginErrorBox.style.display = 'flex';
}

function clearLoginError() {
  loginErrorBox.style.display = 'none';
}

function showSuccess(msg) {
  errorBox.style.display = 'none';
  feedbackBox.textContent = msg;
  feedbackBox.style.display = 'flex';
}

function showError(msg) {
  feedbackBox.style.display = 'none';
  errorBox.textContent = msg;
  errorBox.style.display = 'flex';
}

function clearAlerts() {
  feedbackBox.style.display = 'none';
  errorBox.style.display = 'none';
}

function closeModal() {
  modalBackdrop.classList.remove('is-open');
}

document.getElementById('admin-modal-close')?.addEventListener('click', closeModal);
modalBackdrop?.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

toggleCodeBtn?.addEventListener('click', () => {
  const hidden = passcodeInput.type === 'password';
  passcodeInput.type = hidden ? 'text' : 'password';
  toggleCodeBtn.textContent = hidden ? 'Hide' : 'Show';
});

function formatPrepLabel(stage) {
  if (stage === 'picked') return 'Picked Idea';
  if (stage === 'wrapped') return 'Bought & Wrapped';
  if (stage === 'ready') return 'Ready for Party';
  return 'Planning';
}

function formatDateTimeShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${formatDateFriendly(iso)} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

function renderActiveView() {
  const authenticated = Boolean(adminToken);
  loginView.style.display = authenticated ? 'none' : 'block';
  alertsWrap.style.display = authenticated ? 'block' : 'none';
  exitLink.style.display = authenticated ? 'none' : 'inline-flex';
  lockBtn.style.display = authenticated ? 'inline-flex' : 'none';
  if (secretStarBtn) {
    secretStarBtn.style.display = authenticated ? 'inline-flex' : 'none';
  }

  if (!authenticated) {
    consoleView.style.display = 'none';
    secretView.style.display = 'none';
    return;
  }

  consoleView.style.display = viewMode === 'console' ? 'block' : 'none';
  secretView.style.display = viewMode === 'secret' ? 'block' : 'none';
}

function switchMainTab(tab) {
  activeMainTab = tab === 'branding' ? 'branding' : 'accounts';
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    const active = btn.getAttribute('data-admin-tab') === activeMainTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  document.getElementById('admin-panel-accounts').style.display = activeMainTab === 'accounts' ? 'block' : 'none';
  document.getElementById('admin-panel-branding').style.display = activeMainTab === 'branding' ? 'block' : 'none';
}

function switchSecretTab(tab) {
  activeSecretTab = ['matches', 'wishlists', 'socials'].includes(tab) ? tab : 'matches';
  document.querySelectorAll('[data-secret-tab]').forEach((btn) => {
    const active = btn.getAttribute('data-secret-tab') === activeSecretTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  document.getElementById('secret-panel-matches').style.display = activeSecretTab === 'matches' ? 'block' : 'none';
  document.getElementById('secret-panel-wishlists').style.display = activeSecretTab === 'wishlists' ? 'block' : 'none';
  document.getElementById('secret-panel-socials').style.display = activeSecretTab === 'socials' ? 'block' : 'none';
}

document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchMainTab(btn.getAttribute('data-admin-tab')));
});

document.querySelectorAll('[data-secret-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchSecretTab(btn.getAttribute('data-secret-tab')));
});

// Lower-right secret star trigger (3 clicks reveals/toggles the Secret Oversight Page)
let starClickCount = 0;
let lastStarClickAt = 0;

secretStarBtn?.addEventListener('click', () => {
  if (!adminToken) return;
  const now = Date.now();
  if (now - lastStarClickAt > 2500) {
    starClickCount = 0;
  }
  starClickCount += 1;
  lastStarClickAt = now;

  secretStarBtn.classList.remove('is-tapped');
  void secretStarBtn.offsetWidth;
  secretStarBtn.classList.add('is-tapped');

  if (starClickCount >= 3) {
    starClickCount = 0;
    clearAlerts();
    viewMode = viewMode === 'secret' ? 'console' : 'secret';
    soundFX.playChime();
    renderActiveView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

document.getElementById('secret-back-btn')?.addEventListener('click', () => {
  clearAlerts();
  viewMode = 'console';
  renderActiveView();
});

function renderAccountsTable() {
  if (!cachedOverview) return;
  const tbody = document.getElementById('admin-accounts-tbody');
  const query = (searchInput?.value || '').trim().toLowerCase();
  const role = roleFilter?.value || 'all';

  const filtered = cachedOverview.accounts.filter((acc) => {
    const matchesRole = role === 'all' || acc.role === role;
    const matchesQuery =
      !query ||
      acc.display_name.toLowerCase().includes(query) ||
      acc.access_code.toLowerCase().includes(query);
    return matchesRole && matchesQuery;
  });

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px 12px;">
          ${cachedOverview.accounts.length ? 'No accounts match your search or role filter.' : 'No accounts exist yet.'}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((acc) => {
      const roleLabel = acc.role === 'organizer' ? 'Organizer + Wisher' : 'Wisher';
      const matchState = acc.assigned_to_name ? 'Matched' : 'Pending';
      return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:10px;">
              ${renderAvatarHtml(acc.avatar)}
              <div>
                <strong style="display:block;">${escapeHtml(acc.display_name)}</strong>
                <span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(formatDateFriendly(acc.created_at))}</span>
              </div>
            </div>
          </td>
          <td>${roleLabel}</td>
          <td>
            <div class="code-cell">
              <code class="code-token">${escapeHtml(acc.access_code)}</code>
              <button type="button" class="btn btn-outline btn-sm" data-admin-copy="${escapeAttr(acc.id)}">Copy</button>
            </div>
          </td>
          <td>${matchState}</td>
          <td>${escapeHtml(formatPrepLabel(acc.prep_stage))}</td>
          <td>
            <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-admin-delete-account="${escapeAttr(acc.id)}">Delete</button>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('[data-admin-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const acc = cachedOverview.accounts.find((a) => a.id === btn.getAttribute('data-admin-copy'));
      if (!acc) return;
      try {
        await navigator.clipboard.writeText(`Name: ${acc.display_name} | Code: ${acc.access_code}`);
        soundFX.playTick();
        btn.textContent = 'Copied!';
        setTimeout(() => {
          btn.textContent = 'Copy';
        }, 1400);
      } catch {
        showSuccess(`Login pass for ${acc.display_name}: ${acc.access_code}`);
      }
    });
  });

  tbody.querySelectorAll('[data-admin-delete-account]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const acc = cachedOverview.accounts.find((a) => a.id === btn.getAttribute('data-admin-delete-account'));
      if (!acc) return;
      const hasDraw = cachedOverview.drawAssignments.length > 0;
      modalTitle.textContent = `Delete Account: ${acc.display_name}?`;
      modalBody.innerHTML = `
        <p style="color:var(--text-muted);margin-bottom:14px;">
          This permanently deletes <strong>${escapeHtml(acc.display_name)}</strong> (${acc.role === 'organizer' ? 'Organizer + Wisher' : 'Wisher'}) and any associated wishes or posts.
        </p>
        ${
          hasDraw
            ? `<p style="color:var(--red-dark);font-weight:700;font-size:0.9rem;margin-bottom:16px;">
                Note: Because an official draw is currently active, removing this account will reset current Secret Santa matches so the remaining roster can draw cleanly without broken pairings.
              </p>`
            : ''
        }
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-outline" id="admin-cancel-del-acc">Cancel</button>
          <button type="button" class="btn btn-primary" id="admin-confirm-del-acc">Delete Account</button>
        </div>
      `;
      modalBackdrop.classList.add('is-open');

      document.getElementById('admin-cancel-del-acc')?.addEventListener('click', closeModal);
      document.getElementById('admin-confirm-del-acc')?.addEventListener('click', async () => {
        try {
          const res = await db.adminDeleteAccount(adminToken, acc.id);
          closeModal();
          soundFX.playTick();
          showSuccess(
            res.drawReset
              ? `Deleted ${res.deletedName}. Active draw assignments were reset so the remaining roster can re-draw cleanly.`
              : `Deleted account "${res.deletedName}" successfully.`
          );
          await refreshOverview();
        } catch (err) {
          closeModal();
          showError(err.message);
        }
      });
    });
  });
}

function renderMatchesAndChats() {
  if (!cachedOverview) return;
  const matchesTbody = document.getElementById('admin-matches-tbody');
  const { drawAssignments, secretChats } = cachedOverview;

  if (!drawAssignments.length) {
    matchesTbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center;color:var(--text-muted);padding:26px 12px;">
          The official Secret Santa draw has not run yet.
        </td>
      </tr>
    `;
  } else {
    matchesTbody.innerHTML = drawAssignments
      .map(
        (m) => `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              ${renderAvatarHtml(m.giver_avatar)}
              <strong>${escapeHtml(m.giver_name)}</strong>
            </div>
          </td>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              ${renderAvatarHtml(m.recipient_avatar)}
              <strong>${escapeHtml(m.recipient_name)}</strong>
            </div>
          </td>
          <td>${m.giver_viewed ? 'Viewed' : 'Waiting'}</td>
          <td>${escapeHtml(formatPrepLabel(m.giver_prep))}</td>
          <td class="tabular-nums">${m.chat_count}</td>
        </tr>
      `
      )
      .join('');
  }

  const chatsList = document.getElementById('admin-chats-list');
  if (!secretChats.length) {
    chatsList.innerHTML = `<p style="color:var(--text-muted);">No anonymous Secret Santa chat messages sent yet.</p>`;
  } else {
    chatsList.innerHTML = secretChats
      .map(
        (c) => `
        <div class="admin-list-item">
          <div>
            <div class="meta-line" style="font-size:0.8rem;margin-bottom:4px;">
              <strong>${escapeHtml(c.sender_role === 'santa' ? `${c.giver_name} (as Secret Santa)` : `${c.recipient_name} (Wisher)`)}</strong>
              <span class="meta-sep">→</span>
              <span>${escapeHtml(c.sender_role === 'santa' ? c.recipient_name : `${c.giver_name} (Secret Santa)`)}</span>
              <span class="meta-sep">·</span>
              <span>${escapeHtml(formatDateTimeShort(c.created_at))}</span>
            </div>
            <p style="font-size:0.95rem;">${escapeHtml(c.message)}</p>
          </div>
        </div>
      `
      )
      .join('');
  }
}

function renderWishlistsAndAnnouncements() {
  if (!cachedOverview) return;
  const wlTbody = document.getElementById('admin-wishlists-tbody');
  const { wishlistItems, announcements } = cachedOverview;

  if (!wishlistItems.length) {
    wlTbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px 12px;">
          No wishlist items created yet.
        </td>
      </tr>
    `;
  } else {
    wlTbody.innerHTML = wishlistItems
      .map((item) => {
        const prio = formatPriorityLabel(item.priority);
        return `
          <tr>
            <td><strong>${escapeHtml(item.owner_name)}</strong></td>
            <td>${escapeHtml(item.item_name)}</td>
            <td>${escapeHtml(item.category || 'Gift')}</td>
            <td><span class="priority-text ${prio.cls}">${prio.text}</span></td>
            <td style="max-width:220px;font-size:0.85rem;color:var(--text-muted);">
              ${escapeHtml(item.notes || item.description || '—')}
            </td>
            <td>
              <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-admin-del-wish="${escapeAttr(item.id)}">Delete</button>
            </td>
          </tr>
        `;
      })
      .join('');

    wlTbody.querySelectorAll('[data-admin-del-wish]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await db.adminDeleteWishlistItem(adminToken, btn.getAttribute('data-admin-del-wish'));
          soundFX.playTick();
          showSuccess('Wishlist item deleted.');
          await refreshOverview();
        } catch (err) {
          showError(err.message);
        }
      });
    });
  }

  const annList = document.getElementById('admin-announcements-list');
  if (!announcements.length) {
    annList.innerHTML = `<p style="color:var(--text-muted);">No announcements published yet.</p>`;
  } else {
    annList.innerHTML = announcements
      .map(
        (ann) => `
        <div class="admin-list-item">
          <div style="flex:1;min-width:220px;">
            <div class="meta-line" style="font-size:0.78rem;margin-bottom:4px;">${escapeHtml(formatDateTimeShort(ann.created_at))}</div>
            <h3 style="font-size:1.05rem;">${escapeHtml(ann.title)}</h3>
            <p style="font-size:0.9rem;color:var(--text-muted);margin-top:4px;">${escapeHtml(ann.message)}</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-admin-del-ann="${escapeAttr(ann.id)}">Delete</button>
        </div>
      `
      )
      .join('');

    annList.querySelectorAll('[data-admin-del-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await db.adminDeleteAnnouncement(adminToken, btn.getAttribute('data-admin-del-ann'));
          soundFX.playTick();
          showSuccess('Announcement deleted.');
          await refreshOverview();
        } catch (err) {
          showError(err.message);
        }
      });
    });
  }
}

function renderSocialsMonitor() {
  if (!cachedOverview) return;
  const listEl = document.getElementById('admin-socials-list');
  const { socialPosts } = cachedOverview;

  if (!socialPosts.length) {
    listEl.innerHTML = `<p style="color:var(--text-muted);">No Party Socials posts published yet.</p>`;
    return;
  }

  listEl.innerHTML = socialPosts
    .map(
      (post) => `
      <div class="admin-list-item">
        <div style="flex:1;min-width:240px;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
            ${renderAvatarHtml(post.author_avatar)}
            <div>
              <strong>${escapeHtml(post.author_name)}</strong>
              <div class="meta-line" style="font-size:0.78rem;">
                <span>${post.author_role === 'organizer' ? 'Host' : 'Wisher'}</span>
                <span class="meta-sep">·</span>
                <span>${escapeHtml(formatDateTimeShort(post.created_at))}</span>
                <span class="meta-sep">·</span>
                <span class="tabular-nums">${post.cheer_count} cheers</span>
              </div>
            </div>
          </div>
          ${post.message ? `<p style="font-size:0.95rem;">${escapeHtml(post.message)}</p>` : ''}
          ${
            post.image_path
              ? `<img src="${escapeAttr(post.image_path)}" alt="Social post upload" style="margin-top:10px;max-height:180px;border-radius:10px;border:1px solid var(--border-subtle);" />`
              : ''
          }
        </div>
        <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-admin-del-post="${escapeAttr(post.id)}">Delete Post</button>
      </div>
    `
    )
    .join('');

  listEl.querySelectorAll('[data-admin-del-post]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await db.adminDeleteSocialPost(adminToken, btn.getAttribute('data-admin-del-post'));
        soundFX.playTick();
        showSuccess('Social post deleted.');
        await refreshOverview();
      } catch (err) {
        showError(err.message);
      }
    });
  });
}

async function refreshOverview() {
  if (!adminToken) return;
  try {
    cachedOverview = await db.getAdminOverviewData(adminToken);
  } catch (err) {
    adminToken = null;
    viewMode = 'console';
    renderActiveView();
    showLoginError(err.message || 'Admin session expired.');
    return;
  }

  const { event, siteConfig, accounts, wishlistItems, drawAssignments, socialPosts, secretChats } = cachedOverview;

  const brandTitle = siteConfig?.brand_title || event.name;
  applySiteBranding(brandTitle);
  document.getElementById('admin-event-name').textContent = brandTitle;
  document.getElementById('admin-event-meta').textContent = `${event.venue} · ${formatDateFriendly(event.event_date)} · ${formatPesoBudget(event.gift_budget)}`;
  document.getElementById('secret-event-name').textContent = brandTitle;

  populateBrandingForm(siteConfig, brandTitle);

  const orgCount = accounts.filter((a) => a.role === 'organizer').length;
  const wisherCount = accounts.length - orgCount;
  const readyWishlists = accounts.filter((a) => a.has_completed_wishlist).length;
  const viewedCount = accounts.filter((a) => a.has_viewed_assignment).length;

  // Main Console KPIs
  document.getElementById('admin-kpi-accounts').textContent = String(accounts.length);
  document.getElementById('admin-kpi-roles').textContent = `${orgCount} hosts · ${wisherCount} wishers`;
  document.getElementById('admin-kpi-draw').textContent =
    event.event_status === 'locked' ? 'Locked' : event.event_status === 'drawn' ? 'Drawn' : 'Open';
  document.getElementById('admin-kpi-draw-sub').textContent =
    event.event_status === 'open' ? 'Awaiting organizer draw' : 'Official draw active';
  document.getElementById('admin-kpi-wl-ready').textContent = `${readyWishlists}/${accounts.length}`;
  document.getElementById('admin-kpi-budget').textContent = formatPesoBudget(event.gift_budget);
  document.getElementById('admin-kpi-venue').textContent = event.venue || 'Party venue';

  // Secret Oversight KPIs
  document.getElementById('secret-kpi-matches').textContent = String(drawAssignments.length);
  document.getElementById('secret-kpi-viewed').textContent =
    drawAssignments.length ? `${viewedCount}/${accounts.length} viewed` : 'Not drawn yet';
  document.getElementById('secret-kpi-wishes').textContent = String(wishlistItems.length);
  document.getElementById('secret-kpi-wl-ready').textContent = `${readyWishlists}/${accounts.length} ready`;
  document.getElementById('secret-kpi-posts').textContent = String(socialPosts.length);
  document.getElementById('secret-kpi-chats').textContent = String(secretChats.length);

  document.getElementById('admin-reset-draw-btn').disabled = drawAssignments.length === 0;

  renderAccountsTable();
  renderMatchesAndChats();
  renderWishlistsAndAnnouncements();
  renderSocialsMonitor();
}

let pendingHeroImage = DEFAULT_SITE_CONFIG.hero_image;

function setHeroPreview(src) {
  pendingHeroImage = src || DEFAULT_SITE_CONFIG.hero_image;
  const preview = document.getElementById('hero-preview-img');
  if (preview) {
    preview.src = pendingHeroImage;
  }
}

function populateBrandingForm(siteConfig, fallbackTitle) {
  const cfg = siteConfig || DEFAULT_SITE_CONFIG;
  document.getElementById('brand-title-input').value = cfg.brand_title || fallbackTitle || DEFAULT_SITE_CONFIG.brand_title;
  document.getElementById('hero-kicker-input').value = cfg.hero_kicker || DEFAULT_SITE_CONFIG.hero_kicker;
  document.getElementById('hero-heading-input').value = cfg.hero_heading || DEFAULT_SITE_CONFIG.hero_heading;
  document.getElementById('hero-subtitle-input').value = cfg.hero_subtitle || DEFAULT_SITE_CONFIG.hero_subtitle;
  document.getElementById('hero-image-alt-input').value = cfg.hero_image_alt || DEFAULT_SITE_CONFIG.hero_image_alt;
  const currentImg = cfg.hero_image || DEFAULT_SITE_CONFIG.hero_image;
  document.getElementById('hero-image-url').value = currentImg.startsWith('data:') ? '' : currentImg;
  setHeroPreview(currentImg);
}

document.getElementById('hero-image-file')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const check = validateImageFile(file);
  if (!check.valid) {
    showError(check.error);
    e.target.value = '';
    return;
  }
  try {
    const dataUrl = await readImageAsDataUrl(file, 1280);
    document.getElementById('hero-image-url').value = '';
    setHeroPreview(dataUrl);
    soundFX.playTick();
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('hero-image-url')?.addEventListener('input', (e) => {
  const val = e.target.value.trim();
  if (val && (/^https?:\/\//i.test(val) || /^assets\//i.test(val))) {
    setHeroPreview(val);
  }
});

document.getElementById('hero-use-default-img-btn')?.addEventListener('click', () => {
  document.getElementById('hero-image-file').value = '';
  document.getElementById('hero-image-url').value = DEFAULT_SITE_CONFIG.hero_image;
  setHeroPreview(DEFAULT_SITE_CONFIG.hero_image);
  soundFX.playTick();
});

document.getElementById('admin-branding-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const urlVal = document.getElementById('hero-image-url').value.trim();
  const chosenImage = urlVal || pendingHeroImage;

  try {
    await db.adminUpdateSiteConfig(adminToken, {
      brand_title: document.getElementById('brand-title-input').value,
      hero_kicker: document.getElementById('hero-kicker-input').value,
      hero_heading: document.getElementById('hero-heading-input').value,
      hero_subtitle: document.getElementById('hero-subtitle-input').value,
      hero_image_alt: document.getElementById('hero-image-alt-input').value,
      hero_image: chosenImage
    });
    soundFX.playChime();
    showSuccess('Hero image, header text, and site title saved!');
    await refreshOverview();
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('hero-reset-all-btn')?.addEventListener('click', async () => {
  try {
    await db.adminResetSiteConfig(adminToken);
    document.getElementById('hero-image-file').value = '';
    soundFX.playTick();
    showSuccess('Hero image and header title restored to defaults.');
    await refreshOverview();
  } catch (err) {
    showError(err.message);
  }
});

loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearLoginError();

  loginSubmitBtn.disabled = true;
  loginSubmitBtn.textContent = 'Verifying...';

  try {
    adminToken = await db.verifyAdminPasscode(passcodeInput.value);
    passcodeInput.value = '';
    soundFX.playChime();
    viewMode = openSecretAfterUnlock ? 'secret' : 'console';
    openSecretAfterUnlock = false;
    renderActiveView();
    await refreshOverview();
  } catch (err) {
    showLoginError(err.message || 'Invalid admin passcode.');
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Unlock Admin Console';
  }
});

lockBtn?.addEventListener('click', () => {
  db.logoutAdmin(adminToken);
  adminToken = null;
  cachedOverview = null;
  viewMode = 'console';
  openSecretAfterUnlock = false;
  starClickCount = 0;
  clearAlerts();
  clearLoginError();
  renderActiveView();
});

async function handleRefreshClick() {
  await refreshOverview();
  soundFX.playTick();
  showSuccess('Activity refreshed.');
}

document.getElementById('admin-refresh-btn')?.addEventListener('click', handleRefreshClick);
document.getElementById('secret-refresh-btn')?.addEventListener('click', handleRefreshClick);

document.getElementById('admin-reset-draw-btn')?.addEventListener('click', () => {
  modalTitle.textContent = 'Reset Secret Santa Draw?';
  modalBody.innerHTML = `
    <p style="color:var(--text-muted);margin-bottom:18px;">
      This clears all current Secret Santa pairings and secret chat messages so an organizer can run a fresh draw.
    </p>
    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button type="button" class="btn btn-outline" id="admin-cancel-reset-draw">Cancel</button>
      <button type="button" class="btn btn-primary" id="admin-confirm-reset-draw">Reset Draw</button>
    </div>
  `;
  modalBackdrop.classList.add('is-open');
  document.getElementById('admin-cancel-reset-draw')?.addEventListener('click', closeModal);
  document.getElementById('admin-confirm-reset-draw')?.addEventListener('click', async () => {
    try {
      await db.adminResetDraw(adminToken);
      closeModal();
      soundFX.playTick();
      showSuccess('Official draw has been reset.');
      await refreshOverview();
    } catch (err) {
      closeModal();
      showError(err.message);
    }
  });
});

document.getElementById('admin-reset-party-btn')?.addEventListener('click', () => {
  modalTitle.textContent = 'Reset All Party Data?';
  modalBody.innerHTML = `
    <p style="color:var(--text-muted);margin-bottom:18px;">
      This deletes all custom accounts, wishlists, draws, social posts, and chats and restores the default party seed state.
    </p>
    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button type="button" class="btn btn-outline" id="admin-cancel-reset-all">Cancel</button>
      <button type="button" class="btn btn-primary" id="admin-confirm-reset-all">Reset Everything</button>
    </div>
  `;
  modalBackdrop.classList.add('is-open');
  document.getElementById('admin-cancel-reset-all')?.addEventListener('click', closeModal);
  document.getElementById('admin-confirm-reset-all')?.addEventListener('click', async () => {
    try {
      await db.adminResetEntireParty(adminToken);
      closeModal();
      soundFX.playTick();
      showSuccess('Party data reset to fresh default state.');
      await refreshOverview();
    } catch (err) {
      closeModal();
      showError(err.message);
    }
  });
});

searchInput?.addEventListener('input', renderAccountsTable);
roleFilter?.addEventListener('change', renderAccountsTable);

window.addEventListener('storage', (e) => {
  if (e.key === 'ssk_demo_db_v4') {
    syncStoredHeaderBranding();
  }
  if (adminToken && (e.key === 'ssk_demo_db_v4' || e.key === 'ssk_session_v1')) {
    refreshOverview();
  }
});

renderActiveView();
