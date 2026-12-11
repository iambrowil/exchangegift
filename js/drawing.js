/**
 * Secret Santa Kids — Lucky Wheel Animation, Confetti & Private Recipient Wishlist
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

const WHEEL_COLORS = ['#E34E4E', '#176B50', '#FFD166', '#1D526B', '#C93B3B', '#12553F', '#E6A82E', '#246685'];

const wheelEl = document.getElementById('wheel-spinner');
const spinBtn = document.getElementById('spin-wheel-btn');
const wheelHint = document.getElementById('wheel-hint');

let stageData = null;
let wheelSlices = [];
let currentRotation = 0;
let isSpinning = false;

function buildWheelSvg(slices) {
  const n = slices.length;
  const cx = 200;
  const cy = 200;
  const r = 196;
  const sliceAngle = 360 / n;

  const paths = slices
    .map((person, i) => {
      const startDeg = i * sliceAngle - 90;
      const endDeg = (i + 1) * sliceAngle - 90;
      const startRad = (startDeg * Math.PI) / 180;
      const endRad = (endDeg * Math.PI) / 180;

      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);
      const largeArc = sliceAngle > 180 ? 1 : 0;

      const fill = WHEEL_COLORS[i % WHEEL_COLORS.length];
      const textFill = fill === '#FFD166' ? '#102C3B' : '#FFFFFF';
      const midAngle = i * sliceAngle + sliceAngle / 2;

      const maxLen = n > 18 ? 8 : 11;
      const label = person.display_name.length > maxLen ? `${person.display_name.slice(0, maxLen - 1)}…` : person.display_name;
      const fontSize = n > 24 ? 10 : n > 14 ? 12 : n > 8 ? 14 : 17;

      return `
        <g>
          <path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z"
                fill="${fill}" stroke="#FFF8E9" stroke-width="2" />
          <g transform="rotate(${midAngle} ${cx} ${cy})">
            <text x="${cx}" y="${cy - 122}" text-anchor="middle" dominant-baseline="middle"
                  fill="${textFill}" font-family="Fredoka, sans-serif" font-weight="700" font-size="${fontSize}">
              ${escapeHtml(label)}
            </text>
          </g>
        </g>
      `;
    })
    .join('');

  wheelEl.innerHTML = `
    <svg viewBox="0 0 400 400" width="100%" height="100%" aria-hidden="true">
      ${paths}
    </svg>
  `;
}

function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#E34E4E', '#176B50', '#FFD166', '#FFF8E9', '#63B3ED'];
  const particles = Array.from({ length: 95 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * 140,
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
    if (frames < 170) {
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
          ${escapeHtml(recipient.display_name)} hasn't added wishes yet. Check back soon or surprise them with something fun within ${escapeHtml(budget)}!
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
  document.getElementById('reveal-kicker').textContent = 'Hooray! Your Secret Santa Match';
  document.getElementById('reveal-title').textContent = `You Got ${recipient.display_name}!`;
  document.getElementById('reveal-subtitle').textContent =
    'Keep their name a secret until party day! Scroll down to check out their private wishlist.';

  const box = document.getElementById('reveal-person-box');
  box.style.display = 'block';
  box.classList.add('reveal-pop');

  document.getElementById('reveal-avatar').innerHTML = renderAvatarHtml(recipient.avatar, 'avatar-circle-lg');
  document.getElementById('reveal-name').textContent = recipient.display_name;
  const formattedBudget = formatPesoBudget(budget);
  document.getElementById('reveal-budget').textContent = `Target Budget: ${formattedBudget}`;

  renderRecipientWishlist(recipient, stageData.recipientWishlist, formattedBudget);
}

function spinToPreassignedRecipient() {
  if (isSpinning || !stageData?.drawActive || !stageData?.assignedRecipient) return;

  const targetId = stageData.assignedRecipient.id;
  const targetIndex = wheelSlices.findIndex((p) => p.id === targetId);
  if (targetIndex < 0) return;

  isSpinning = true;
  spinBtn.disabled = true;
  spinBtn.textContent = 'Spinning...';

  const n = wheelSlices.length;
  const sliceAngle = 360 / n;
  const centerAngle = (targetIndex + 0.5) * sliceAngle;
  // Exact rotation mod 360 that brings targetIndex's center under the 12 o'clock pointer
  const desiredMod = (360 - centerAngle + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const deltaMod = (desiredMod - currentMod + 360) % 360;
  const fullSpins = 6 * 360;
  const startRotation = currentRotation;
  const targetRotation = startRotation + fullSpins + deltaMod;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    currentRotation = targetRotation;
    wheelEl.style.transform = `rotate(${currentRotation}deg)`;
    finishSpin();
    return;
  }

  const duration = 4600;
  const startTime = performance.now();
  let lastSliceTick = -1;

  function animate(now) {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / duration);
    // Quintic ease-out for dramatic slowing
    const eased = 1 - Math.pow(1 - t, 5);
    currentRotation = startRotation + (targetRotation - startRotation) * eased;
    wheelEl.style.transform = `rotate(${currentRotation}deg)`;

    const sliceTick = Math.floor(currentRotation / sliceAngle);
    if (sliceTick !== lastSliceTick) {
      lastSliceTick = sliceTick;
      soundFX.playTick();
    }

    if (t < 1) {
      requestAnimationFrame(animate);
    } else {
      finishSpin();
    }
  }

  requestAnimationFrame(animate);
}

async function finishSpin() {
  isSpinning = false;
  await db.markAssignmentViewed();
  soundFX.playFanfare();
  launchConfetti();
  showRevealCard(stageData.assignedRecipient, stageData.event.gift_budget);
  spinBtn.disabled = false;
  spinBtn.textContent = 'Replay Spin Animation';
  wheelHint.textContent = `Locked in: ${stageData.assignedRecipient.display_name}. Spinning again replays the celebration for your same match.`;
}

async function initDrawPage() {
  try {
    stageData = await db.getDrawingStageData();
  } catch {
    window.location.href = 'login.html';
    return;
  }

  const { me, event, drawActive, wheelParticipants, hasViewedBefore, assignedRecipient } = stageData;

  document.getElementById('draw-event-name').textContent = event.name;
  document.getElementById('draw-wisher-name').textContent = me.display_name;
  if (me.role === 'organizer') {
    document.getElementById('desktop-org-link').style.display = 'inline-block';
    document.getElementById('mobile-org-tab').style.display = 'flex';
  }

  const others = wheelParticipants.filter((p) => p.id !== me.id);
  wheelSlices = others.length >= 2 ? others : wheelParticipants;
  buildWheelSvg(wheelSlices);

  if (!drawActive || !assignedRecipient) {
    spinBtn.disabled = true;
    spinBtn.textContent = 'Draw Not Started Yet';
    wheelHint.textContent = 'Once your party host starts the official Secret Santa drawing, you can spin the wheel here!';
    document.getElementById('reveal-kicker').textContent = 'Waiting for Party Host';
    document.getElementById('reveal-title').textContent = 'The Lucky Wheel Opens Soon!';
    document.getElementById('reveal-subtitle').textContent =
      'While waiting for the official draw, make sure your wishlist has your favorite gift ideas.';
    const waitActions = document.getElementById('waiting-actions');
    waitActions.style.display = 'flex';
    if (me.role === 'organizer') {
      document.getElementById('waiting-host-btn').style.display = 'inline-flex';
    }
    return;
  }

  if (hasViewedBefore) {
    // Immediately align wheel to the preassigned slice and display the recipient without changing anything
    const idx = wheelSlices.findIndex((p) => p.id === assignedRecipient.id);
    if (idx >= 0) {
      const sliceAngle = 360 / wheelSlices.length;
      currentRotation = (360 - (idx + 0.5) * sliceAngle + 360) % 360;
      wheelEl.style.transform = `rotate(${currentRotation}deg)`;
    }
    showRevealCard(assignedRecipient, event.gift_budget);
    spinBtn.textContent = 'Replay Spin Animation';
    wheelHint.textContent = `Your Secret Santa recipient is ${assignedRecipient.display_name}. Refreshing or re-spinning always keeps this same match.`;
  } else {
    wheelHint.textContent = 'Tap SPIN THE WHEEL! to discover who your Secret Santa gift is for.';
  }

  spinBtn.addEventListener('click', spinToPreassignedRecipient);
}

initDrawPage();
