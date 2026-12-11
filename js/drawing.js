/**
 * Secret Santa Kids — Assigned Wisher & Private Recipient Wishlist View
 * Note: Official drawing is exclusively executed by Organizers in organizer.html.
 * Once drawn, each participant automatically sees their unique 1-to-1 assigned Wisher here.
 */
import { db } from './supabase.js';
import {
  escapeHtml,
  escapeAttr,
  formatPesoBudget,
  formatPriorityLabel,
  initSharedChrome,
  initSnowfall,
  renderAvatarHtml,
  soundFX
} from './app.js';

initSnowfall('snow-layer', 20);
initSharedChrome(async () => {
  await db.resetDemo();
  window.location.href = 'login.html';
});

document.getElementById('logout-btn')?.addEventListener('click', () => {
  db.logout();
  window.location.href = 'login.html';
});

const statusTitle = document.getElementById('stage-status-title');
const matchHint = document.getElementById('match-hint');

let stageData = null;

function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#E34E4E', '#176B50', '#FFD166', '#FFF8E9', '#63B3ED'];
  const particles = Array.from({ length: 85 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * 120,
    w: 7 + Math.random() * 6,
    h: 5 + Math.random() * 7,
    vx: (Math.random() - 0.5) * 4,
    vy: 3 + Math.random() * 4.5,
    rot: Math.random() * 360,
    vRot: (Math.random() - 0.5) * 8,
    color: colors[Math.floor(Math.random() * colors.length)]
  }));

  let frames = 0;
  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vRot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    frames++;
    if (frames < 160) {
      requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  requestAnimationFrame(tick);
}

function renderRecipientWishlist(recipient, items, budget) {
  const section = document.getElementById('recipient-wishlist');
  const grid = document.getElementById('recipient-wishlist-grid');
  section.style.display = 'block';

  document.getElementById('rw-avatar').innerHTML = renderAvatarHtml(recipient.avatar, 'avatar-circle-lg');
  document.getElementById('rw-heading').textContent = `${recipient.display_name}'s Wishlist`;
  document.getElementById('rw-count').textContent = `${items.length} ${items.length === 1 ? 'wish' : 'wishes'}`;
  const formattedBudget = formatPesoBudget(budget);
  document.getElementById('rw-budget').textContent = formattedBudget;

  if (!items.length) {
    grid.innerHTML = `
      <div class="card" style="grid-column:1/-1;text-align:center;padding:32px;">
        <h3>No Wishlist Items Yet</h3>
        <p style="color:var(--text-muted);margin-top:8px;">
          ${escapeHtml(recipient.display_name)} hasn't added wishes yet. You can ask them anonymously in Secret Santa Chat or surprise them within ${escapeHtml(formattedBudget)}!
        </p>
      </div>
    `;
    return;
  }

  grid.innerHTML = items
    .map((item) => {
      const prio = formatPriorityLabel(item.priority);
      const specs = [
        item.preferred_color ? `Color: ${escapeHtml(item.preferred_color)}` : '',
        item.preferred_size ? `Size: ${escapeHtml(item.preferred_size)}` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      const mediaHtml = item.image_path
        ? `<div class="wish-media">
            <img src="${escapeAttr(item.image_path)}" alt="${escapeAttr(item.item_name)}" referrerpolicy="no-referrer" loading="lazy"
              onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
            <div class="wish-fallback" style="display:none;">
              <strong>${escapeHtml(item.category || 'Gift Idea')}</strong>
            </div>
          </div>`
        : `<div class="wish-media">
            <div class="wish-fallback">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#FFD166" stroke-width="2" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/></svg>
              <span style="font-weight:800;">${escapeHtml(item.category || 'Gift Idea')}</span>
            </div>
          </div>`;

      return `
        <article class="card wish-card">
          ${mediaHtml}
          <div class="wish-body">
            <div class="meta-line">
              <span class="priority-text ${prio.cls}">${prio.text}</span>
              <span class="meta-sep" aria-hidden="true">·</span>
              <span>${escapeHtml(item.category || 'Toys & Games')}</span>
            </div>
            <h3>${escapeHtml(item.item_name)}</h3>
            ${item.description ? `<p style="color:var(--text-muted);font-size:0.94rem;">${escapeHtml(item.description)}</p>` : ''}
            ${specs ? `<div style="font-size:0.86rem;font-weight:700;">${specs}</div>` : ''}
            ${item.notes ? `<div style="font-size:0.86rem;color:var(--text-muted);">Note: ${escapeHtml(item.notes)}</div>` : ''}
            ${
              item.product_url
                ? `<div style="margin-top:auto;padding-top:8px;"><a href="${escapeAttr(item.product_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Open Idea Link</a></div>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');
}

function showRevealCard(recipient, budget) {
  document.getElementById('reveal-kicker').textContent = 'Assigned by Party Organizers';
  document.getElementById('reveal-title').textContent = `You Got ${recipient.display_name}!`;
  document.getElementById('reveal-subtitle').textContent =
    'Each participant receives 1 unique Wisher with zero overlaps. Keep their name a secret until party day!';

  const box = document.getElementById('reveal-person-box');
  box.style.display = 'block';
  box.classList.add('reveal-pop');

  document.getElementById('reveal-avatar').innerHTML = renderAvatarHtml(recipient.avatar, 'avatar-circle-lg');
  document.getElementById('reveal-name').textContent = recipient.display_name;
  const formattedBudget = formatPesoBudget(budget);
  document.getElementById('reveal-budget').textContent = `Target Budget: ${formattedBudget}`;

  renderRecipientWishlist(recipient, stageData.recipientWishlist, formattedBudget);
}

async function initMatchPage() {
  const errBox = document.getElementById('draw-error');
  if (errBox) errBox.style.display = 'none';

  try {
    stageData = await db.getDrawingStageData();
  } catch {
    window.location.href = 'login.html';
    return;
  }

  try {
    const { me, event, drawActive, hasViewedBefore, assignedRecipient } = stageData;

    document.getElementById('draw-event-name').textContent = event.name;
    document.getElementById('draw-wisher-name').textContent = me.display_name;
    if (me.role === 'organizer') {
      document.getElementById('desktop-org-link').style.display = 'inline-block';
      document.getElementById('mobile-org-tab').style.display = 'flex';
    }

    const box = document.getElementById('reveal-person-box');
    const wlSection = document.getElementById('recipient-wishlist');
    const waitActions = document.getElementById('waiting-actions');

    if (!drawActive) {
      if (box) box.style.display = 'none';
      if (wlSection) wlSection.style.display = 'none';
      statusTitle.textContent = 'Waiting for Organizer Draw';
      matchHint.textContent =
        'Only party organizers can trigger the Secret Santa drawing. Once an organizer completes the draw, your assigned Wisher will appear here automatically.';
      document.getElementById('reveal-kicker').textContent = 'Pending Official Draw';
      document.getElementById('reveal-title').textContent = 'Waiting for Official Organizer Draw';
      document.getElementById('reveal-subtitle').textContent =
        'Only party organizers can run the official Secret Santa draw. Your assigned Wisher will appear right here as soon as they start it!';
      if (waitActions) waitActions.style.display = 'flex';
      if (me.role === 'organizer') {
        document.getElementById('waiting-host-btn').style.display = 'inline-flex';
      }
      return;
    }

    if (!assignedRecipient) {
      if (box) box.style.display = 'none';
      if (wlSection) wlSection.style.display = 'none';
      statusTitle.textContent = 'Assignment Not Found';
      matchHint.textContent =
        'The draw was completed before your account was added. Ask a party organizer to reset and re-run the draw in the Host Console.';
      document.getElementById('reveal-kicker').textContent = 'Action Needed by Host';
      document.getElementById('reveal-title').textContent = 'No Partner Assigned Yet';
      document.getElementById('reveal-subtitle').textContent =
        'You were added after the draw ran. Ask an organizer to reset and re-run the official draw so everyone gets a partner.';
      if (waitActions) waitActions.style.display = 'flex';
      if (me.role === 'organizer') {
        document.getElementById('waiting-host-btn').style.display = 'inline-flex';
      }
      return;
    }

    if (waitActions) waitActions.style.display = 'none';
    statusTitle.textContent = 'Draw Complete · 1-to-1 Match Ready';
    matchHint.textContent = `The organizers completed the official drawing! ${assignedRecipient.display_name} is assigned exclusively to you (one match per participant, zero overlaps).`;

    showRevealCard(assignedRecipient, event.gift_budget);

    if (window.location.hash === '#recipient-wishlist') {
      wlSection?.scrollIntoView({ behavior: 'smooth' });
    }

    if (!hasViewedBefore) {
      await db.markAssignmentViewed();
      soundFX.playFanfare();
      launchConfetti();
    }
  } catch (err) {
    if (errBox) {
      errBox.textContent = err?.message || 'Could not display your Secret Santa match.';
      errBox.style.display = 'flex';
    }
  }
}

window.addEventListener('storage', (e) => {
  if (e.key === 'ssk_demo_db_v4' || e.key === 'ssk_session_v1') {
    initMatchPage();
  }
});

initMatchPage();
