// Where the Endless Labyrinth chat lives on Cloudflare (web 8.7.0): the address of the Worker in
// chat-worker/, as Cloudflare shows it once it is deployed. Empty: the chat is not switched on, and
// the Chat page says so and contacts nothing.
export const CHAT_API = '';

// The developer's tests give an address of their own: chat.html?api=... on a computer's own pages only.
export function chatApi() {
  try {
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const given = new URLSearchParams(location.search).get('api');
    if (local && given) return given.replace(/\/+$/, '');
  } catch (e) { /* no page */ }
  return CHAT_API.replace(/\/+$/, '');
}
