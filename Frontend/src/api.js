import { requestCaptcha } from './Captcha';
import { beginRequest } from './requestActivity';
const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
let renewal,epoch=0;
export function stopRenewal(){epoch++;renewal=null;}
let sessionChannel=null;try{if(typeof BroadcastChannel!=='undefined')sessionChannel=new BroadcastChannel('koinonia-session');}catch{}
function broadcastLogout(){
  try{sessionChannel?.postMessage({type:'logout'});}catch{}
  try{localStorage.setItem('koinonia-session-ended',globalThis.crypto?.randomUUID?.()||`${Date.now()}:${Math.random()}`);}catch{}
}
export function localSessionMarker(){try{return localStorage.getItem('koinonia-session-ended');}catch{return null;}}
export function clearLocalSession({broadcast=true}={}){
  stopRenewal();
  storage.remove('koinonia-session');
  try{localStorage.removeItem('koinonia-remembered');}catch{}
  if(broadcast)broadcastLogout();
  window.dispatchEvent(new CustomEvent('session-logout-local'));
}
sessionChannel?.addEventListener('message',e=>{
  if(e.data?.type==='logout')clearLocalSession({broadcast:false});
});
if(typeof window!=='undefined')window.addEventListener('storage',e=>{
  if(e.key==='koinonia-session-ended')clearLocalSession({broadcast:false});
});
export function renewSession(subject){
  if(renewal)return renewal;
  const started=epoch,startedMarker=localSessionMarker();
  const task=request('/auth/refresh',{method:'POST',body:{subject},background:true}).then(result=>{
    if(epoch!==started||localSessionMarker()!==startedMarker)throw Error('La sesión cambió.');
    try{const remembered=localStorage.getItem('koinonia-remembered');if(remembered&&remembered!==subject)throw Error('La cuenta cambió.');}catch(e){if(e.message==='La cuenta cambió.')throw e;}
    storage.set('koinonia-session',result.token);
    window.dispatchEvent(new CustomEvent('session-renewed',{detail:result.token}));
    return result;
  }).finally(()=>{if(renewal===task)renewal=null;});
  renewal=task;return task;
}
async function request(
  path,
  {
    token,
    body,
    method = 'GET',
    headers = {},
    raw = false,
    retried=false, captchaAttempts = 0,
    background = false,
    signal,
    timeoutMs,
  } = {},
) {
  const finish = background ? () => {} : beginRequest();
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), timeoutMs ?? (raw ? 60000 : 90000));
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  try {
    const cookieRequest=['/auth/login','/auth/mfa/login','/auth/logout','/auth/refresh'].includes(path);
    const response = await fetch(base + path, {
      method,
      credentials:cookieRequest?'include':'same-origin',
      signal: controller.signal,
      headers: {
        ...(cookieRequest?{'X-Session-Request':'1'}:{}),
        ...(body && !raw ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body ? (raw ? body : JSON.stringify(body)) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if(response.status===401&&token&&!retried&&storage.get('koinonia-session')===token){
      const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      const result=await renewSession(payload.sub);
      return request(path,{token:result.token,body,method,headers,raw,background,signal,timeoutMs,retried:true});
    }
    if (!response.ok) {
      if (
        data.error?.code === 'CAPTCHA_REQUIRED' &&
        data.error.details?.captcha &&
        captchaAttempts < 3
      ) {
        clearTimeout(timeout);
        finish();
        const proof = await requestCaptcha(data.error.details.captcha);
        return api(path, {
          token,
          body,
          method,
          raw,
          background,
          signal,
          timeoutMs,
          headers: { ...headers, 'X-Captcha-Token': proof },
          captchaAttempts: captchaAttempts + 1,
        });
      }
      const error = Error(
        data.error?.message || 'No pudimos completar la solicitud. Intenta nuevamente.',
      );
      error.details = data.error?.details;
      error.status = response.status;
      error.code = data.error?.code;
      throw error;
    }
    return data;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error.name === 'AbortError' || error instanceof TypeError)
      throw Error(
        'No pudimos conectar. Tus respuestas siguen aquí; revisa la conexión e intenta nuevamente.',
      );
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
    finish();
  }
}
// Share only concurrent reads, never retain private/public responses after completion.
const pending = new Map();
let generation = 0;
export function api(path, options = {}) {
  const method = options.method || 'GET';
  if (method !== 'GET') {
    generation++;
    pending.clear();
    return request(path, options);
  }
  if (options.signal) return request(path, options);
  const key = JSON.stringify([
    generation,
    path,
    options.token || '',
    options.headers || {},
    !!options.raw,
    !!options.background,
  ]);
  if (pending.has(key)) return pending.get(key).then(structuredClone);
  const task = request(path, options);
  if (pending.size < 100) {
    pending.set(key, task);
    task
      .finally(() => {
        if (pending.get(key) === task) pending.delete(key);
      })
      .catch(() => {});
  }
  return task.then(structuredClone);
}
export const storage = {
  get(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key));
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* La app sigue funcionando en memoria. */
    }
  },
  remove(key) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Almacenamiento restringido. */
    }
  },
};
