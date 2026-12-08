// The Chat page (web 8.6.0, Russell's design, 8 December 2026).
//
// The chat itself is Minnit Chat's, a ready-made chat service: Russell chose a ready-made widget over
// a program of the site's own, so that there is nothing for him to run. What is inside the frame is
// Minnit's and cannot be changed from here; what this page adds around it is the site's own:
// - Nothing of Minnit's is loaded with the page. The frame is made only when the visitor presses
//   Open the chat on this page, having been told the rules (ages 13 and over, public only), so a
//   visitor who only reads the page, or the announcements, sends nothing to Minnit.
// - The frame has a name a screen reader says, a heading to land on, and a button that closes it
//   again (the frame is taken away, so the chat stops with it).
// - A plain link opens the same chat in its own page, the way Russell tried it by ear with VoiceOver;
//   it is also where an account is signed in to (a phone's browser keeps a framed page from its
//   own sign-in), so it is how he speaks as the chat's Owner.
// Guests need no account: Minnit names each one by itself (its guest setting, Randomized Friendly
// Name). The announcements are plain words in chat.html, written by the developer alone.

export const CHAT_URL = 'https://organizations.minnit.chat/709017278305487/Main';
// The chat as Minnit frames it in another site (its Embed code's own address).
export const CHAT_EMBED_URL = CHAT_URL + '?embed&&nickname=';
export const CHAT_FRAME_TITLE = 'Endless Labyrinth chat, provided by Minnit';

const $ = (id) => document.getElementById(id);

export function openChat() {
  const area = $('chat-area'); const box = $('chat-frame');
  if (!area || !box) return;
  if (!box.querySelector('iframe')) {
    const frame = document.createElement('iframe');
    frame.src = CHAT_EMBED_URL;
    frame.title = CHAT_FRAME_TITLE;
    frame.setAttribute('allowtransparency', 'true');
    box.append(frame);
  }
  area.hidden = false;
  $('chat-open').disabled = true;
  $('chat-status').textContent = 'The chat is open below, under the heading The chat.';
  $('chat-heading').focus();
}

export function closeChat() {
  const area = $('chat-area'); const box = $('chat-frame');
  if (!area || !box) return;
  box.replaceChildren();
  area.hidden = true;
  $('chat-open').disabled = false;
  $('chat-status').textContent = 'The chat is closed.';
  $('chat-open').focus();
}

if (typeof document !== 'undefined' && $('chat-open')) {
  $('chat-open').addEventListener('click', openChat);
  $('chat-close').addEventListener('click', closeChat);
}
