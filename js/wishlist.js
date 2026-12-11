/**
 * Secret Santa Kids — Wishlist Manager Controller
 */
import { db } from './supabase.js';
import {
  escapeHtml,
  escapeAttr,
  formatPesoBudget,
  formatPriorityLabel,
  initSharedChrome,
  readImageAsDataUrl,
  sanitizeProductUrl,
  soundFX,
  validateImageFile
} from './app.js';

initSharedChrome(async () => {
  await db.resetDemo();
  window.location.href = 'login.html';
});

document.getElementById('logout-btn')?.addEventListener('click', () => {
  db.logout();
  window.location.href = 'login.html';
});

let allItems = [];
let activeFilter = 'all';
let previewMode = false;
let currentImageDataUrl = '';

const container = document.getElementById('wishlist-container');
const countLabel = document.getElementById('wl-count-label');
const modalBackdrop = document.getElementById('wish-modal-backdrop');
const modalTitle = document.getElementById('wish-modal-title');
const wishForm = document.getElementById('wish-form');
const errorBox = document.getElementById('wish-form-error');
const imageFileInput = document.getElementById('wish-image-file');
const imagePreviewWrap = document.getElementById('wish-image-preview-wrap');
const imagePreviewEl = document.getElementById('wish-image-preview');
const previewBanner = document.getElementById('preview-banner');
const togglePreviewBtn = document.getElementById('toggle-preview-btn');

function setModalOpen(open) {
  modalBackdrop.classList.toggle('is-open', open);
  if (open) {
    document.getElementById('wish-name').focus();
  }
}

function showFormError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = 'flex';
}

function clearFormError() {
  errorBox.style.display = 'none';
}

function setImagePreview(src) {
  currentImageDataUrl = src || '';
  if (currentImageDataUrl) {
    imagePreviewEl.src = currentImageDataUrl;
    imagePreviewWrap.style.display = 'flex';
  } else {
    imagePreviewEl.removeAttribute('src');
    imagePreviewWrap.style.display = 'none';
    imageFileInput.value = '';
  }
}

function openAddModal() {
  clearFormError();
  modalTitle.textContent = 'Add Wish Item';
  document.getElementById('wish-id').value = '';
  wishForm.reset();
  document.getElementById('wish-priority').value = 'would_love';
  setImagePreview('');
  setModalOpen(true);
}

function openEditModal(item) {
  clearFormError();
  modalTitle.textContent = 'Edit Wish Item';
  document.getElementById('wish-id').value = item.id;
  document.getElementById('wish-name').value = item.item_name;
  document.getElementById('wish-category').value = item.category || 'Toys & Games';
  document.getElementById('wish-priority').value = item.priority || 'would_love';
  document.getElementById('wish-description').value = item.description || '';
  document.getElementById('wish-color').value = item.preferred_color || '';
  document.getElementById('wish-size').value = item.preferred_size || '';
  document.getElementById('wish-url').value = item.product_url || '';
  document.getElementById('wish-notes').value = item.notes || '';
  setImagePreview(item.image_path || '');
  setModalOpen(true);
}

export function renderWishCardMedia(item) {
  if (item.image_path) {
    return `
      <div class="wish-media">
        <img src="${escapeAttr(item.image_path)}" alt="${escapeAttr(item.item_name)}" referrerpolicy="no-referrer" loading="lazy"
          onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
        <div class="wish-fallback" style="display:none;">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#FFD166" stroke-width="2" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/></svg>
          <strong>${escapeHtml(item.category || 'Holiday Wish')}</strong>
        </div>
      </div>
    `;
  }
  return `
    <div class="wish-media">
      <div class="wish-fallback">
        <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#FFD166" stroke-width="2" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/><path d="M12 8H7.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8z"/><path d="M12 8h4.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8z"/></svg>
        <span style="font-weight:800;font-size:0.95rem;">${escapeHtml(item.category || 'Gift Idea')}</span>
      </div>
    </div>
  `;
}

function renderWishlist() {
  countLabel.textContent = `${allItems.length} ${allItems.length === 1 ? 'wish' : 'wishes'}`;

  const visible =
    activeFilter === 'all' ? allItems : allItems.filter((item) => item.priority === activeFilter);

  if (!visible.length) {
    container.innerHTML = `
      <div class="card" style="grid-column:1/-1;text-align:center;padding:42px 24px;">
        <h3>${allItems.length ? 'No wishes match that priority filter' : 'Your Wishlist Is Empty'}</h3>
        <p style="color:var(--text-muted);margin:8px auto 18px;max-width:44ch;">
          ${allItems.length ? 'Try switching back to All Wishes.' : 'Add toys, books, crafts, or cozy treats so your Secret Santa knows what you love!'}
        </p>
        ${allItems.length ? '' : '<button type="button" class="btn btn-primary" id="empty-add-wish-btn">+ Add Your First Wish</button>'}
      </div>
    `;
    document.getElementById('empty-add-wish-btn')?.addEventListener('click', openAddModal);
    return;
  }

  container.innerHTML = visible
    .map((item, index) => {
      const prio = formatPriorityLabel(item.priority);
      const specs = [
        item.preferred_color ? `Color: ${escapeHtml(item.preferred_color)}` : '',
        item.preferred_size ? `Size: ${escapeHtml(item.preferred_size)}` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      return `
        <article class="card wish-card">
          ${renderWishCardMedia(item)}
          <div class="wish-body">
            <div class="meta-line">
              <span class="priority-text ${prio.cls}">${prio.text}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span>${escapeHtml(item.category || 'Toys & Games')}</span>
            </div>

            <h3>${escapeHtml(item.item_name)}</h3>

            ${item.description ? `<p style="color:var(--text-muted);font-size:0.94rem;">${escapeHtml(item.description)}</p>` : ''}
            ${specs ? `<div style="font-size:0.86rem;font-weight:700;color:var(--text-dark);">${specs}</div>` : ''}
            ${item.notes ? `<div style="font-size:0.86rem;color:var(--text-muted);">Note: ${escapeHtml(item.notes)}</div>` : ''}
            ${
              item.product_url
                ? `<div><a href="${escapeAttr(item.product_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--green);font-weight:800;font-size:0.88rem;text-decoration:underline;">Open Product Idea Link</a></div>`
                : ''
            }

            ${
              previewMode
                ? ''
                : `
              <div class="wish-actions">
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" data-move-up="${escapeAttr(item.id)}" ${index === 0 || activeFilter !== 'all' ? 'disabled' : ''} aria-label="Move item up">Up</button>
                  <button type="button" class="btn btn-outline btn-sm" data-move-down="${escapeAttr(item.id)}" ${index === visible.length - 1 || activeFilter !== 'all' ? 'disabled' : ''} aria-label="Move item down">Down</button>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-id="${escapeAttr(item.id)}">Edit</button>
                  <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-delete-id="${escapeAttr(item.id)}">Delete</button>
                </div>
              </div>
            `
            }
          </div>
        </article>
      `;
    })
    .join('');

  if (!previewMode) {
    container.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = allItems.find((w) => w.id === btn.getAttribute('data-edit-id'));
        if (item) openEditModal(item);
      });
    });

    container.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-delete-id');
        allItems = await db.deleteWishlistItem(id);
        soundFX.playTick();
        renderWishlist();
      });
    });

    container.querySelectorAll('[data-move-up]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        allItems = await db.reorderWishlistItem(btn.getAttribute('data-move-up'), 'up');
        renderWishlist();
      });
    });

    container.querySelectorAll('[data-move-down]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        allItems = await db.reorderWishlistItem(btn.getAttribute('data-move-down'), 'down');
        renderWishlist();
      });
    });
  }
}

document.getElementById('open-add-modal-btn')?.addEventListener('click', openAddModal);
document.getElementById('close-wish-modal-btn')?.addEventListener('click', () => setModalOpen(false));
document.getElementById('cancel-wish-btn')?.addEventListener('click', () => setModalOpen(false));
document.getElementById('remove-wish-image-btn')?.addEventListener('click', () => setImagePreview(''));

modalBackdrop?.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) setModalOpen(false);
});

togglePreviewBtn?.addEventListener('click', () => {
  previewMode = !previewMode;
  togglePreviewBtn.textContent = previewMode ? 'Back to Editing' : 'Preview Mode';
  previewBanner.style.display = previewMode ? 'flex' : 'none';
  renderWishlist();
});

document.querySelectorAll('[data-filter]').forEach((tab) => {
  tab.addEventListener('click', () => {
    activeFilter = tab.getAttribute('data-filter');
    document.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('is-active', b === tab));
    renderWishlist();
  });
});

imageFileInput?.addEventListener('change', async (e) => {
  clearFormError();
  const file = e.target.files?.[0];
  if (!file) return;
  const check = validateImageFile(file);
  if (!check.valid) {
    showFormError(check.error);
    imageFileInput.value = '';
    return;
  }
  try {
    const dataUrl = await readImageAsDataUrl(file, 720);
    setImagePreview(dataUrl);
  } catch (err) {
    showFormError(err.message);
  }
});

wishForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFormError();

  const itemName = document.getElementById('wish-name').value.trim();
  if (!itemName) {
    showFormError('Please enter a gift name for your wish.');
    return;
  }

  const urlCheck = sanitizeProductUrl(document.getElementById('wish-url').value);
  if (!urlCheck.valid) {
    showFormError(urlCheck.error);
    return;
  }

  const payload = {
    id: document.getElementById('wish-id').value || undefined,
    item_name: itemName,
    category: document.getElementById('wish-category').value,
    priority: document.getElementById('wish-priority').value,
    description: document.getElementById('wish-description').value.trim(),
    preferred_color: document.getElementById('wish-color').value.trim(),
    preferred_size: document.getElementById('wish-size').value.trim(),
    product_url: urlCheck.url,
    image_path: currentImageDataUrl,
    notes: document.getElementById('wish-notes').value.trim()
  };

  allItems = await db.saveWishlistItem(payload);
  soundFX.playChime();
  setModalOpen(false);
  renderWishlist();
});

async function initWishlistPage() {
  const me = await db.getCurrentParticipant();
  if (!me) {
    window.location.href = 'login.html';
    return;
  }
  document.getElementById('wl-owner-name').textContent = me.display_name;
  const { event } = await db.getPublicLandingData();
  const budgetEl = document.getElementById('wl-budget-label');
  if (budgetEl && event?.gift_budget) {
    budgetEl.textContent = formatPesoBudget(event.gift_budget);
  }
  if (me.role === 'organizer') {
    document.getElementById('desktop-org-link').style.display = 'inline-block';
    document.getElementById('mobile-org-tab').style.display = 'flex';
  }
  allItems = await db.getMyWishlist();
  renderWishlist();
}

initWishlistPage();
