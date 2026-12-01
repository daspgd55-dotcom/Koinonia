// Tiempos del cliente; no contienen ni sustituyen políticas de seguridad del servidor.
export const pollingConfig = Object.freeze({
  notifications: 15000,
  chatSummary: 10000,
  chatList: 5000,
  conversation: 5000,
  conversationFullSync: 30000,
  eventDebounce: 250,
});
export const diagnosticsConfig = Object.freeze({ repeatWindow: 60000 });
