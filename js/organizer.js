/**
 * Secret Santa Kids — Organizer Dashboard Controller
 */
import { db } from './supabase.js';
import { escapeHtml, escapeAttr, extractBudgetNumber, formatDateFriendly, initSharedChrome, renderAvatarHtml, soundFX } from './app.js';

initSharedChrome(async () => {
  await db.resetDemo();
  window.location.href = 'login.html';
});

document.getElementById('logout-btn')?.addEventListener('click', () => {
  db.logout();
  window.location.href = 'login.html';
});

const feedbackBox = document.getElementById('org-feedback');
const errorBox = document.getElementById('org-error');
const modalBackdrop = document.getElementById('org-modal-backdrop');
const modalTitle = document.getElementById('org-modal-title');
const modalBody = document.getElementById('org-modal-body');

function showSuccess(htmlMsg) {
  errorBox.style.display = 'none';
  feedbackBox.innerHTML = htmlMsg;
  feedbackBox.style.display = 'flex';
}

function showError(msg) {
  feedbackBox.style.display = 'none';
  errorBox.textContent = msg;
  errorBox.style.display = 'flex';
}

function closeModal() {
  modalBackdrop.classList.remove('is-open');
}

document.getElementById('org-modal-close')?.addEventListener('click', closeModal);
modalBackdrop?.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

let cachedState = null;

async function refreshOrganizer() {
  let data;
  try {
    data = await db.getOrganizerData();
  } catch {
    window.location.href = 'dashboard.html';
    return;
  }
  cachedState = data;
  const { event, participants, announcements, drawCompleted } = data;

  const setupBannerRaw = sessionStorage.getItem('ssk_org_setup_banner');
  if (setupBannerRaw) {
    sessionStorage.removeItem('ssk_org_setup_banner');
    try {
      const info = JSON.parse(setupBannerRaw);
      let msg = `<span>Party created! Your Organizer pass: <strong>${escapeHtml(info.organizerName)}</strong> (<span class="tabular-nums">${escapeHtml(info.organizerCode)}</span>)`;
      if (info.coOrganizer) {
        msg += ` · Co-Organizer: <strong>${escapeHtml(info.coOrganizer.displayName)}</strong> (<span class="tabular-nums">${escapeHtml(info.coOrganizer.generatedCode)}</span>)`;
      }
      msg += ' — Now add your Wishers below!</span>';
      showSuccess(msg);
    } catch {
      // ignore parse failure
    }
  }

  document.getElementById('org-event-name').textContent = event.name;

  const activeList = participants.filter((p) => p.is_active);
  const completedWishlists = activeList.filter((p) => p.has_completed_wishlist).length;
  const viewedCount = activeList.filter((p) => p.has_viewed_assignment).length;

  document.getElementById('kpi-total').textContent = String(participants.length);
  document.getElementById('kpi-active').textContent = String(activeList.length);
  document.getElementById('kpi-wishlists').textContent = `${completedWishlists}/${activeList.length}`;
  document.getElementById('kpi-status').textContent =
    event.event_status === 'locked' ? 'Locked' : event.event_status === 'drawn' ? 'Drawn' : 'Open';
  document.getElementById('kpi-viewed').textContent = `${viewedCount}/${activeList.length}`;

  // Draw controls state
  const startDrawBtn = document.getElementById('start-draw-btn');
  const resetDrawBtn = document.getElementById('reset-draw-btn');
  const lockEventBtn = document.getElementById('lock-event-btn');
  const drawSummary = document.getElementById('draw-mgmt-summary');

  const clearBtn = document.getElementById('clear-wishers-btn');
  if (clearBtn) {
    const hasWishers = participants.some((p) => p.role !== 'organizer');
    clearBtn.disabled = drawCompleted || !hasWishers;
  }

  const addSubmitBtn = document.querySelector('#add-participant-form button[type="submit"]');
  if (addSubmitBtn) {
    addSubmitBtn.disabled = event.event_status !== 'open';
  }

  if (drawCompleted) {
    startDrawBtn.disabled = true;
    startDrawBtn.textContent = 'Drawing Completed';
    if (resetDrawBtn) {
      resetDrawBtn.style.display = event.event_status === 'locked' ? 'none' : 'inline-flex';
    }
    lockEventBtn.disabled = event.event_status === 'locked';
    lockEventBtn.textContent = event.event_status === 'locked' ? 'Event Locked' : 'Lock Event';
    drawSummary.textContent = `All ${activeList.length} participants have 1 unique Secret Santa assignment with zero overlaps. ${viewedCount} of ${activeList.length} have viewed their match.`;
  } else {
    startDrawBtn.disabled = activeList.length < 2;
    startDrawBtn.textContent = 'Start Official Drawing';
    if (resetDrawBtn) {
      resetDrawBtn.style.display = 'none';
    }
    lockEventBtn.disabled = true;
    if (activeList.length < 2) {
      drawSummary.textContent = 'Add at least 2 active participants before starting the official drawing.';
    } else if (activeList.length === 2) {
      drawSummary.textContent =
        '2 participants ready (tip: 3 or more Wishers makes the Secret Santa surprise even better!).';
    } else {
      drawSummary.textContent = `${activeList.length} active participants ready · ${completedWishlists} have finished wishlists.`;
    }
  }

  // Roster table
  const tbody = document.getElementById('roster-table-body');
  tbody.innerHTML = participants
    .map((p) => {
      const disableRemove = drawCompleted || p.role === 'organizer';
      const codeVal = p.access_code || '—';
      return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:10px;">
              ${renderAvatarHtml(p.avatar)}
              <strong>${escapeHtml(p.display_name)}</strong>
            </div>
          </td>
          <td>
            <div class="code-cell">
              <code class="code-token">${escapeHtml(codeVal)}</code>
              ${
                p.access_code
                  ? `<button type="button" class="btn btn-outline btn-sm" data-copy-pass="${escapeAttr(p.id)}">Copy</button>`
                  : ''
              }
            </div>
          </td>
          <td>${p.role === 'organizer' ? 'Host + Wisher' : 'Wisher'}</td>
          <td>
            <span style="font-weight:800;color:${p.has_completed_wishlist ? 'var(--green)' : 'var(--red-dark)'};">
              ${p.has_completed_wishlist ? 'Completed' : 'Incomplete'}
            </span>
          </td>
          <td>${p.has_viewed_assignment ? 'Seen' : 'Waiting'}</td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" data-edit-name="${escapeAttr(p.id)}">Edit Name</button>
              <button type="button" class="btn btn-outline btn-sm" data-regen-code="${escapeAttr(p.id)}">New Code</button>
              <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-remove-id="${escapeAttr(p.id)}" ${disableRemove ? 'disabled' : ''}>Remove</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('[data-copy-pass]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const person = participants.find((p) => p.id === btn.getAttribute('data-copy-pass'));
      if (!person || !person.access_code) return;
      const copyText = `Name: ${person.display_name} | Code: ${person.access_code}`;
      try {
        await navigator.clipboard.writeText(copyText);
        soundFX.playTick();
        btn.textContent = 'Copied!';
        setTimeout(() => {
          btn.textContent = 'Copy';
        }, 1600);
      } catch {
        showSuccess(
          `<span>Login pass for <strong>${escapeHtml(person.display_name)}</strong>: <strong class="tabular-nums">${escapeHtml(person.access_code)}</strong></span>`
        );
      }
    });
  });

  tbody.querySelectorAll('[data-edit-name]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const person = participants.find((p) => p.id === btn.getAttribute('data-edit-name'));
      if (!person) return;
      modalTitle.textContent = 'Edit Participant Name';
      modalBody.innerHTML = `
        <form id="edit-name-form" class="form-stack">
          <div class="form-field">
            <label class="form-label" for="edit-p-name">Display Name</label>
            <input class="input" id="edit-p-name" type="text" maxlength="40" value="${escapeAttr(person.display_name)}" required />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-outline" id="cancel-modal-edit">Cancel</button>
            <button type="submit" class="btn btn-green">Save Name</button>
          </div>
        </form>
      `;
      modalBackdrop.classList.add('is-open');
      document.getElementById('cancel-modal-edit')?.addEventListener('click', closeModal);
      document.getElementById('edit-name-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await db.updateParticipantName(person.id, document.getElementById('edit-p-name').value);
          closeModal();
          showSuccess(`Updated participant name.`);
          refreshOrganizer();
        } catch (err) {
          showError(err.message);
        }
      });
    });
  });

  tbody.querySelectorAll('[data-regen-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await db.regenerateParticipantCode(btn.getAttribute('data-regen-code'));
        soundFX.playChime();
        showSuccess(
          `<span>New access code for <strong>${escapeHtml(res.displayName)}</strong>: <strong class="tabular-nums">${escapeHtml(res.generatedCode)}</strong> — Share this privately with them now.</span>`
        );
        refreshOrganizer();
      } catch (err) {
        showError(err.message);
      }
    });
  });

  tbody.querySelectorAll('[data-remove-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await db.removeParticipant(btn.getAttribute('data-remove-id'));
        showSuccess('Removed participant before the drawing.');
        refreshOrganizer();
      } catch (err) {
        showError(err.message);
      }
    });
  });

  // Populate event settings form
  document.getElementById('evt-name').value = event.name || '';
  document.getElementById('evt-desc').value = event.description || '';
  document.getElementById('evt-budget').value = extractBudgetNumber(event.gift_budget) || '';
  document.getElementById('evt-venue').value = event.venue || '';
  document.getElementById('evt-date').value = event.event_date || '';
  document.getElementById('evt-reg-due').value = event.registration_deadline || '';
  document.getElementById('evt-wl-due').value = event.wishlist_deadline || '';

  // Render announcements
  const annList = document.getElementById('org-ann-list');
  if (!announcements.length) {
    annList.innerHTML = '<p style="color:var(--text-muted);">No announcements published yet.</p>';
  } else {
    annList.innerHTML = announcements
      .map(
        (ann) => `
      <div style="padding:14px;border:1px solid var(--border-subtle);border-radius:14px;">
        <div class="meta-line" style="font-size:0.78rem;margin-bottom:4px;">${formatDateFriendly(ann.created_at)}</div>
        <h3 style="font-size:1.05rem;">${escapeHtml(ann.title)}</h3>
        <p style="font-size:0.9rem;color:var(--text-muted);margin:6px 0 12px;">${escapeHtml(ann.message)}</p>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-outline btn-sm" data-edit-ann="${escapeAttr(ann.id)}">Edit</button>
          <button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-del-ann="${escapeAttr(ann.id)}">Delete</button>
        </div>
      </div>
    `
      )
      .join('');

    annList.querySelectorAll('[data-edit-ann]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = announcements.find((a) => a.id === btn.getAttribute('data-edit-ann'));
        if (!target) return;
        document.getElementById('ann-edit-id').value = target.id;
        document.getElementById('ann-title').value = target.title;
        document.getElementById('ann-message').value = target.message;
        document.getElementById('ann-submit-btn').textContent = 'Update Announcement';
        document.getElementById('ann-cancel-edit').style.display = 'inline-flex';
      });
    });

    annList.querySelectorAll('[data-del-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await db.deleteAnnouncement(btn.getAttribute('data-del-ann'));
        showSuccess('Deleted announcement.');
        refreshOrganizer();
      });
    });
  }
}

document.getElementById('add-participant-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('new-participant-name');
  const roleSelect = document.getElementById('new-participant-role');
  const chosenRole = roleSelect ? roleSelect.value : 'participant';
  try {
    const added = await db.addParticipantsBatch(input.value, chosenRole);
    input.value = '';
    soundFX.playChime();
    const listHtml = added
      .map((r) => `<strong>${escapeHtml(r.displayName)}</strong> (<span class="tabular-nums">${escapeHtml(r.generatedCode)}</span>)`)
      .join(', ');
    const roleLabel = chosenRole === 'organizer' ? 'Organizer' : 'Wisher';
    showSuccess(
      `<span>Added ${added.length} ${roleLabel}${added.length === 1 ? '' : 's'}: ${listHtml} — Share codes privately.</span>`
    );
    refreshOrganizer();
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('clear-wishers-btn')?.addEventListener('click', () => {
  modalTitle.textContent = 'Clear Added Wishers?';
  modalBody.innerHTML = `
    <p style="color:var(--text-muted);margin-bottom:18px;">
      This removes all non-host participants so you can enter your own party roster from scratch. Your Host account stays signed in.
    </p>
    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button type="button" class="btn btn-outline" id="cancel-clear-modal">Cancel</button>
      <button type="button" class="btn btn-primary" id="confirm-clear-modal">Clear Wishers</button>
    </div>
  `;
  modalBackdrop.classList.add('is-open');
  document.getElementById('cancel-clear-modal')?.addEventListener('click', closeModal);
  document.getElementById('confirm-clear-modal')?.addEventListener('click', async () => {
    try {
      await db.clearSampleWishers();
      closeModal();
      showSuccess('Cleared sample wishers. Add your participants above—the counter will update with every name entered!');
      refreshOrganizer();
    } catch (err) {
      closeModal();
      showError(err.message);
    }
  });
});

document.getElementById('start-draw-btn')?.addEventListener('click', () => {
  if (!cachedState) return;
  const activeCount = cachedState.participants.filter((p) => p.is_active).length;
  modalTitle.textContent = 'Start Official Secret Santa Drawing?';
  modalBody.innerHTML = `
    <p style="color:var(--text-muted);margin-bottom:18px;">
      This assigns <strong>1 unique Wisher per participant</strong> across all <strong>${activeCount} active participants</strong> with zero overlaps or self-matches.
      Their assigned Wisher will appear on their account immediately.
    </p>
    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button type="button" class="btn btn-outline" id="cancel-draw-modal">Cancel</button>
      <button type="button" class="btn btn-primary" id="confirm-draw-modal">Yes, Start Official Draw!</button>
    </div>
  `;
  modalBackdrop.classList.add('is-open');
  document.getElementById('cancel-draw-modal')?.addEventListener('click', closeModal);
  document.getElementById('confirm-draw-modal')?.addEventListener('click', async () => {
    try {
      const res = await db.startOfficialDrawing();
      closeModal();
      soundFX.playFanfare();
      showSuccess(`Official drawing complete! ${res.assignedCount} unique 1-to-1 Secret Santa matches are now live on every participant's account.`);
      refreshOrganizer();
    } catch (err) {
      closeModal();
      showError(err.message);
    }
  });
});

document.getElementById('reset-draw-btn')?.addEventListener('click', () => {
  modalTitle.textContent = 'Reset Official Drawing?';
  modalBody.innerHTML = `
    <p style="color:var(--text-muted);margin-bottom:18px;">
      This clears the current assignments so you can add or remove Wishers and run a fresh 1-to-1 draw. (Secret Santa chat messages from the previous draw will also clear.)
    </p>
    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button type="button" class="btn btn-outline" id="cancel-reset-draw-modal">Cancel</button>
      <button type="button" class="btn btn-primary" id="confirm-reset-draw-modal">Yes, Reset Draw</button>
    </div>
  `;
  modalBackdrop.classList.add('is-open');
  document.getElementById('cancel-reset-draw-modal')?.addEventListener('click', closeModal);
  document.getElementById('confirm-reset-draw-modal')?.addEventListener('click', async () => {
    try {
      await db.resetOfficialDrawing();
      closeModal();
      showSuccess('Draw reset! You can now update the roster and start a fresh official drawing.');
      refreshOrganizer();
    } catch (err) {
      closeModal();
      showError(err.message);
    }
  });
});

document.getElementById('lock-event-btn')?.addEventListener('click', async () => {
  try {
    await db.lockEvent();
    soundFX.playChime();
    showSuccess('Event is now locked.');
    refreshOrganizer();
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('event-settings-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await db.updateEventSettings({
      name: document.getElementById('evt-name').value.trim(),
      description: document.getElementById('evt-desc').value.trim(),
      gift_budget: document.getElementById('evt-budget').value.trim(),
      venue: document.getElementById('evt-venue').value.trim(),
      event_date: document.getElementById('evt-date').value,
      registration_deadline: document.getElementById('evt-reg-due').value,
      wishlist_deadline: document.getElementById('evt-wl-due').value
    });
    soundFX.playChime();
    showSuccess('Event settings saved!');
    refreshOrganizer();
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('ann-cancel-edit')?.addEventListener('click', () => {
  document.getElementById('ann-edit-id').value = '';
  document.getElementById('announcement-form').reset();
  document.getElementById('ann-submit-btn').textContent = 'Publish Announcement';
  document.getElementById('ann-cancel-edit').style.display = 'none';
});

document.getElementById('announcement-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await db.saveAnnouncement(
      document.getElementById('ann-title').value,
      document.getElementById('ann-message').value,
      document.getElementById('ann-edit-id').value
    );
    document.getElementById('ann-edit-id').value = '';
    document.getElementById('announcement-form').reset();
    document.getElementById('ann-submit-btn').textContent = 'Publish Announcement';
    document.getElementById('ann-cancel-edit').style.display = 'none';
    soundFX.playChime();
    showSuccess('Announcement published!');
    refreshOrganizer();
  } catch (err) {
    showError(err.message);
  }
});

refreshOrganizer();
