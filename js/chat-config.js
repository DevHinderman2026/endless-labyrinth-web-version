// Where the Endless Labyrinth chat lives on Cloudflare (web 8.7.0): the address of the Worker in
// chat-worker/, as Cloudflare shows it (switched on in web 8.7.0). Empty: the chat is not switched on,
// and the Chat page says so and contacts nothing.
export const CHAT_API = 'https://endless-labyrinth-chat.russellhinderman425-3a8.workers.dev';

// The developer's tests give an address of their own: chat.html?api=... on a computer's own pages only
// (?api=off: as if the chat were not switched on).
export function chatApi() {
  try {
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const given = new URLSearchParams(location.search).get('api');
    if (local && given === 'off') return '';          // (the page as it is when not switched on)
    if (local && given) return given.replace(/\/+$/, '');
  } catch (e) { /* no page */ }
  return CHAT_API.replace(/\/+$/, '');
}
