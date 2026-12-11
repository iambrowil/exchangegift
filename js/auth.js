/**
 * Secret Santa Kids — Login & Organizer Account Creation Controller
 */
import { db, generateSafeAccessCode, isSupabaseConfigured } from './supabase.js';
import { escapeHtml, escapeAttr, initSharedChrome, initSnowfall, soundFX, renderAvatarHtml } from './app.js';

initSnowfall('snow-layer', 18);
initSharedChrome(async () => {
  await db.resetDemo();
  window.location.reload();
});

const tabSignIn = document.getElementById('tab-signin');
const tabCreateOrg = document.getElementById('tab-create-org');
const panelSignIn = document.getElementById('panel-signin');
const panelCreateOrg = document.getElementById('panel-create-org');

const form = document.getElementById('login-form');
const nameInput = document.getElementById('display-name');
const codeInput = document.getElementById('access-code');
const toggleBtn = document.getElementById('toggle-code-visibility');
const alertBox = document.getElementById('login-alert');
const signedInBox = document.getElementById('already-signed-in');
const submitBtn = document.getElementById('login-submit-btn');

const createOrgForm = document.getElementById('create-org-form');
const orgCodeInput = document.getElementById('org-code');
const genOrgCodeBtn = document.getElementById('gen-org-code-btn');
const createOrgSubmitBtn = document.getElementById('create-org-submit-btn');

function showError(msg) {
  alertBox.textContent = msg;
  alertBox.style.display = 'flex';
}

function clearError() {
  alertBox.style.display = 'none';
}

function switchTab(mode) {
  clearError();
  const isOrg = mode === 'organizer';
  tabSignIn?.classList.toggle('is-active', !isOrg);
  tabSignIn?.setAttribute('aria-selected', !isOrg ? 'true' : 'false');
  tabCreateOrg?.classList.toggle('is-active', isOrg);
  tabCreateOrg?.setAttribute('aria-selected', isOrg ? 'true' : 'false');

  if (panelSignIn) panelSignIn.style.display = isOrg ? 'none' : 'block';
  if (panelCreateOrg) panelCreateOrg.style.display = isOrg ? 'block' : 'none';
}

tabSignIn?.addEventListener('click', () => switchTab('signin'));
tabCreateOrg?.addEventListener('click', () => switchTab('organizer'));

if (new URLSearchParams(window.location.search).get('tab') === 'organizer') {
  switchTab('organizer');
}

if (genOrgCodeBtn && orgCodeInput) {
  genOrgCodeBtn.addEventListener('click', () => {
    orgCodeInput.value = generateSafeAccessCode();
    soundFX.playChime();
  });
}

if (toggleBtn && codeInput) {
  toggleBtn.addEventListener('click', () => {
    const isHidden = codeInput.type === 'password';
    codeInput.type = isHidden ? 'text' : 'password';
    toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
  });
}

async function initLoginPage() {
  const existing = await db.getCurrentParticipant();
  if (existing && signedInBox) {
    signedInBox.style.display = 'flex';
    signedInBox.style.justifyContent = 'space-between';
    signedInBox.style.alignItems = 'center';
    signedInBox.style.flexWrap = 'wrap';
    signedInBox.innerHTML = `
      <span>You are signed in as <strong>${escapeHtml(existing.display_name)}</strong>.</span>
      <span style="display:flex;gap:8px;">
        <a href="${existing.role === 'organizer' ? 'organizer.html' : 'dashboard.html'}" class="btn btn-green btn-sm">Open ${existing.role === 'organizer' ? 'Host Console' : 'Dashboard'}</a>
        <button type="button" class="btn btn-outline btn-sm" id="switch-account-btn">Switch</button>
      </span>
    `;
    document.getElementById('switch-account-btn')?.addEventListener('click', () => {
      db.logout();
      signedInBox.style.display = 'none';
    });
  }

  // Render Demo Mode quick-fill roster only when Supabase is not configured
  const demoBox = document.getElementById('demo-roster-box');
  const demoList = document.getElementById('demo-roster-list');
  if (isSupabaseConfigured()) {
    if (demoBox) demoBox.style.display = 'none';
  } else if (demoList) {
    const roster = await db.getDemoLoginRoster();
    demoList.innerHTML = roster
      .map(
        (person) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${renderAvatarHtml(person.avatar)}
          <div>
            <div style="font-weight:800;">${escapeHtml(person.display_name)}</div>
            <div class="meta-line" style="font-size:0.78rem;">
              <span>${person.role === 'organizer' ? 'Organizer + Wisher' : 'Wisher'}</span>
              <span class="meta-sep">·</span>
              <span class="tabular-nums">${escapeHtml(person.demo_code)}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          data-fill-name="${escapeAttr(person.display_name)}"
          data-fill-code="${escapeAttr(person.demo_code)}"
        >
          Fill
        </button>
      </div>
    `
      )
      .join('');

    demoList.querySelectorAll('[data-fill-name]').forEach((btn) => {
      btn.addEventListener('click', () => {
        nameInput.value = btn.getAttribute('data-fill-name') || '';
        codeInput.value = btn.getAttribute('data-fill-code') || '';
        clearError();
        soundFX.playChime();
      });
    });
  }
}

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const name = nameInput.value.trim();
    const code = codeInput.value.trim();
    if (!name || !code) {
      showError('Please enter both your party name and your secret access code.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Checking Pass...';

    try {
      const session = await db.login(name, code);
      soundFX.playChime();
      window.location.href = session.role === 'organizer' ? 'organizer.html' : 'dashboard.html';
    } catch (err) {
      showError(err.message || 'Could not sign in.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Enter Christmas Party';
    }
  });
}

if (createOrgForm) {
  createOrgForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const organizerName = document.getElementById('org-name').value.trim();
    const accessCode = orgCodeInput.value.trim();
    const coOrganizerName = document.getElementById('co-org-name').value.trim();
    const eventName = document.getElementById('setup-event-name').value.trim();
    const eventDate = document.getElementById('setup-event-date').value;
    const venue = document.getElementById('setup-venue').value.trim();
    const giftBudget = document.getElementById('setup-budget').value.trim();

    if (!organizerName || !accessCode || !eventName || !eventDate || !venue || !giftBudget) {
      showError('Please complete all required organizer and party event fields.');
      return;
    }

    createOrgSubmitBtn.disabled = true;
    createOrgSubmitBtn.textContent = 'Creating Party & Account...';

    try {
      const result = await db.createOrganizerAndEvent({
        organizerName,
        accessCode,
        coOrganizerName,
        eventName,
        eventDate,
        venue,
        giftBudget
      });
      soundFX.playFanfare();
      sessionStorage.setItem(
        'ssk_org_setup_banner',
        JSON.stringify({
          organizerName,
          organizerCode: result.organizerCode,
          coOrganizer: result.coOrganizer
        })
      );
      window.location.href = 'organizer.html';
    } catch (err) {
      showError(err.message || 'Could not create organizer account.');
      createOrgSubmitBtn.disabled = false;
      createOrgSubmitBtn.textContent = 'Create Organizer Account & Start Party';
    }
  });
}

initLoginPage();
