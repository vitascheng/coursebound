/** Browser-session identity only; never derived from account data or persisted. */
export function newConversationKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
let key = newConversationKey(), epoch = 0;
export const workspaceConversation = {
  key: () => key,
  epoch: () => epoch,
  reset: () => { key = newConversationKey(); epoch++; },
};
