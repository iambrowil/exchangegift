/**
 * Secret Santa Kids — Party Socials Wall & Anonymous Secret Santa Chat
 */
import { db } from './supabase.js';
import {
  escapeAttr,
  escapeHtml,
  formatDateFriendly,
  initSharedChrome,
  readImageAsDataUrl,
  renderAvatarHtml,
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

const errorBox = document.getElementById('social-error');
const panelWall = document.getElementById('panel-wall');
const panelChat = document.getElementById('panel-chat');
const postsListEl = document.getElementById('social-posts-list');
const postForm = document.getElementById('social-post-form');
const postTextEl = document.getElementById('social-post-text');
const postImgInput = document.getElementById('social-post-image');
const imgPreviewWrap = document.getElementById('social-img-preview-wrap');
const imgPreviewEl = document.getElementById('social-img-preview');

const chatPreDrawCard = document.getElementById('chat-pre-draw-card');
const chatActiveCard = document.getElementById('chat-active-card');
const chatLockedBox = document.getElementById('chat-thread-locked');
const chatThreadPanel = document.getElementById('chat-thread-panel');
const chatMessagesBox = document.getElementById('chat-messages-box');
const chatSendForm = document.getElementById('chat-send-form');
const chatMessageInput = document.getElementById('chat-message-input');

let activeMainTab = new URLSearchParams(window.location.search).get('tab') === 'chat' ? 'chat' : 'wall';
let activeChatThread = 'to_recipient';
let pendingPostImage = '';
let socialData = null;
let chatData = null;

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = 'flex';
}

function clearError() {
  errorBox.style.display = 'none';
}

function formatTimeShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${formatDateFriendly(iso)} · ${timeStr}`;
}

function renderMysterySantaAvatar() {
  return `<div class="avatar-circle" style="background:var(--red);">
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="100" height="100" rx="22" fill="#E34E4E"/>
      <path d="M24 58 C24 38 76 38 76 58 L76 68 L24 68 Z" fill="#FFF8E9"/>
      <path d="M30 42 L50 18 L70 42 Z" fill="#B63333"/>
      <circle cx="50" cy="18" r="8" fill="#FFF8E9"/>
      <rect x="20" y="38" width="60" height="12" rx="6" fill="#FFF8E9"/>
      <circle cx="41" cy="57" r="4" fill="#102C3B"/>
      <circle cx="59" cy="57" r="4" fill="#102C3B"/>
    </svg>
  </div>`;
}

function setPostImagePreview(src) {
  pendingPostImage = src || '';
  if (pendingPostImage) {
    imgPreviewEl.src = pendingPostImage;
    imgPreviewWrap.style.display = 'flex';
  } else {
    imgPreviewEl.removeAttribute('src');
    imgPreviewWrap.style.display = 'none';
    postImgInput.value = '';
  }
}

function switchMainTab(tab) {
  activeMainTab = tab === 'chat' ? 'chat' : 'wall';
  clearError();

  document.querySelectorAll('[data-social-tab]').forEach((btn) => {
    const isThis = btn.getAttribute('data-social-tab') === activeMainTab;
    btn.classList.toggle('is-active', isThis);
    btn.setAttribute('aria-selected', isThis ? 'true' : 'false');
  });

  panelWall.style.display = activeMainTab === 'wall' ? 'block' : 'none';
  panelChat.style.display = activeMainTab === 'chat' ? 'block' : 'none';

  if (activeMainTab === 'chat') {
    refreshChat();
  }
}

function renderPosts() {
  if (!socialData) return;
  const { posts } = socialData;

  if (!posts.length) {
    postsListEl.innerHTML = `
      <div class="card" style="text-align:center;padding:34px 20px;">
        <h3>No Party Posts Yet</h3>
        <p style="color:var(--text-muted);margin-top:6px;">
          Be the first to share a festive message or holiday photo with the party!
        </p>
      </div>
    `;
    return;
  }

  postsListEl.innerHTML = posts
    .map((post) => {
      const roleLabel = post.author_role === 'organizer' ? 'Host' : 'Wisher';
      return `
        <article class="card">
          <div class="social-post-header">
            <div class="social-post-author">
              ${renderAvatarHtml(post.author_avatar)}
              <div style="min-width:0;">
                <strong style="display:block;font-size:1.02rem;">${escapeHtml(post.author_name)}</strong>
                <div class="meta-line" style="font-size:0.8rem;">
                  <span>${roleLabel}</span>
                  <span class="meta-sep" aria-hidden="true">·</span>
                  <span>${escapeHtml(formatTimeShort(post.created_at))}</span>
                </div>
              </div>
            </div>
            ${
              post.can_delete
                ? `<button type="button" class="btn btn-outline btn-sm" style="color:var(--red-dark);" data-delete-post="${escapeAttr(post.id)}">Delete</button>`
                : ''
            }
          </div>

          ${post.message ? `<p class="social-post-body">${escapeHtml(post.message)}</p>` : ''}
          ${
            post.image_path
              ? `<div class="social-post-media"><img src="${escapeAttr(post.image_path)}" alt="Shared party photo" loading="lazy" /></div>`
              : ''
          }

          <div class="social-post-footer">
            <button
              type="button"
              class="btn btn-outline btn-sm cheer-btn ${post.has_cheered ? 'is-cheered' : ''}"
              data-cheer-post="${escapeAttr(post.id)}"
              aria-pressed="${post.has_cheered ? 'true' : 'false'}"
            >
              ${post.has_cheered ? 'Cheered!' : 'Cheer'} · <span class="tabular-nums">${post.cheer_count}</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  postsListEl.querySelectorAll('[data-cheer-post]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        socialData = await db.toggleSocialCheer(btn.getAttribute('data-cheer-post'));
        soundFX.playTick();
        renderPosts();
      } catch (err) {
        showError(err.message);
      }
    });
  });

  postsListEl.querySelectorAll('[data-delete-post]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        socialData = await db.deleteSocialPost(btn.getAttribute('data-delete-post'));
        renderPosts();
      } catch (err) {
        showError(err.message);
      }
    });
  });
}

function renderChat() {
  if (!chatData) return;
  const { me, drawActive, recipient, recipientThread, santaThread } = chatData;

  if (!drawActive) {
    chatPreDrawCard.style.display = 'block';
    chatActiveCard.style.display = 'none';
    if (me.role === 'organizer') {
      document.getElementById('chat-wait-host-btn').style.display = 'inline-flex';
    }
    return;
  }

  chatPreDrawCard.style.display = 'none';
  chatActiveCard.style.display = 'block';

  document.querySelectorAll('[data-chat-thread]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-chat-thread') === activeChatThread);
  });

  if (activeChatThread === 'to_recipient' && !me.has_viewed_assignment) {
    chatLockedBox.style.display = 'block';
    chatThreadPanel.style.display = 'none';
    return;
  }

  chatLockedBox.style.display = 'none';
  chatThreadPanel.style.display = 'block';

  const partnerAvatar = document.getElementById('chat-partner-avatar');
  const partnerTitle = document.getElementById('chat-partner-title');
  const partnerSubtitle = document.getElementById('chat-partner-subtitle');

  let messages = [];
  if (activeChatThread === 'to_recipient') {
    partnerAvatar.innerHTML = renderAvatarHtml(recipient?.avatar || 'elf');
    partnerTitle.textContent = recipient ? `To ${recipient.display_name}` : 'To Your Recipient';
    partnerSubtitle.textContent = 'Sent anonymously — they only see "Your Secret Santa"';
    chatMessageInput.placeholder = `Ask ${recipient ? recipient.display_name : 'your recipient'} a secret gift question...`;
    messages = recipientThread;
  } else {
    partnerAvatar.innerHTML = renderMysterySantaAvatar();
    partnerTitle.textContent = 'Your Secret Santa';
    partnerSubtitle.textContent = 'Private reply thread — their real name stays hidden';
    chatMessageInput.placeholder = 'Reply to your Secret Santa with color, size, or gift hints...';
    messages = santaThread;
  }

  if (!messages.length) {
    chatMessagesBox.innerHTML = `
      <div style="margin:auto;text-align:center;color:var(--text-muted);max-width:36ch;padding:24px 10px;">
        <strong>No messages yet!</strong>
        <p style="font-size:0.9rem;margin-top:6px;">
          ${
            activeChatThread === 'to_recipient'
              ? 'Send a friendly anonymous note to ask about favorite colors, sizes, or gift clues.'
              : 'When your Secret Santa messages you—or if you want to leave them a helpful clue—type below!'
          }
        </p>
      </div>
    `;
  } else {
    chatMessagesBox.innerHTML = messages
      .map(
        (m) => `
      <div class="chat-bubble ${m.is_mine ? 'chat-bubble-mine' : ''}">
        <div class="chat-bubble-meta">
          <span>${escapeHtml(m.sender_label)}</span>
          <span aria-hidden="true">·</span>
          <span>${escapeHtml(formatTimeShort(m.created_at))}</span>
        </div>
        <div class="chat-bubble-text">${escapeHtml(m.message)}</div>
      </div>
    `
      )
      .join('');
    chatMessagesBox.scrollTop = chatMessagesBox.scrollHeight;
  }
}

async function refreshWall() {
  socialData = await db.getSocialPosts();
  const { me, event } = socialData;

  document.getElementById('social-user-name').textContent = me.display_name;
  document.getElementById('social-event-name').textContent = event.name;
  document.getElementById('composer-avatar-slot').innerHTML = renderAvatarHtml(me.avatar);

  if (me.role === 'organizer') {
    document.getElementById('desktop-org-link').style.display = 'inline-block';
    document.getElementById('mobile-org-tab').style.display = 'flex';
  }

  renderPosts();
}

async function refreshChat() {
  chatData = await db.getSecretChatThreads();
  renderChat();
}

document.querySelectorAll('[data-social-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchMainTab(btn.getAttribute('data-social-tab'));
  });
});

document.querySelectorAll('[data-chat-thread]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeChatThread = btn.getAttribute('data-chat-thread');
    renderChat();
  });
});

postImgInput?.addEventListener('change', async (e) => {
  clearError();
  const file = e.target.files?.[0];
  if (!file) return;
  const check = validateImageFile(file);
  if (!check.valid) {
    showError(check.error);
    postImgInput.value = '';
    return;
  }
  try {
    const dataUrl = await readImageAsDataUrl(file, 720);
    setPostImagePreview(dataUrl);
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('remove-social-img-btn')?.addEventListener('click', () => {
  setPostImagePreview('');
});

postForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();
  try {
    socialData = await db.createSocialPost({
      message: postTextEl.value,
      image_path: pendingPostImage
    });
    postTextEl.value = '';
    setPostImagePreview('');
    soundFX.playChime();
    renderPosts();
  } catch (err) {
    showError(err.message);
  }
});

chatSendForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();
  try {
    chatData = await db.sendSecretChatMessage(activeChatThread, chatMessageInput.value);
    chatMessageInput.value = '';
    soundFX.playChime();
    renderChat();
  } catch (err) {
    showError(err.message);
  }
});

async function initSocialPage() {
  try {
    await refreshWall();
    await refreshChat();
    switchMainTab(activeMainTab);
  } catch {
    window.location.href = 'login.html';
  }
}

initSocialPage();
