/**
 * Lightweight path router for the dedicated login + legal pages.
 */

export const PATHS = {
  home: '/',
  login: '/login',
  lobby: '/lobby',
  about: '/about',
  faq: '/faq',
  terms: '/terms',
  privacy: '/privacy',
  support: '/support',
  responsible: '/responsible-gaming',
};

export const LEGAL_SLUGS = ['about', 'faq', 'terms', 'privacy', 'support', 'responsible-gaming'];

export const FOOTER_LINKS = [
  { path: PATHS.about, key: 'about', label: 'About', labelMy: 'အကြောင်း' },
  { path: PATHS.faq, key: 'faq', label: 'FAQ', labelMy: 'မေးလေ့ရှိသည်များ' },
  { path: PATHS.terms, key: 'terms', label: 'Terms', labelMy: 'စည်းကမ်း' },
  { path: PATHS.privacy, key: 'privacy', label: 'Privacy', labelMy: 'ကိုယ်ရေး' },
  { path: PATHS.support, key: 'support', label: 'Support', labelMy: 'အကူအညီ' },
  { path: PATHS.responsible, key: 'responsible', label: '18+ / Responsible play', labelMy: '၁၈+ တာဝန်ရှိကစားခြင်း' },
];

export function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  const trimmed = String(pathname).split('?')[0].split('#')[0].replace(/\/+$/, '');
  return trimmed || '/';
}

export function matchRoute(pathname) {
  const path = normalizePath(pathname);
  if (path === '/' || path === '/login' || path === '/index.html') {
    return { kind: 'login', path: '/' };
  }
  if (path === '/lobby' || path === '/play') {
    return { kind: 'app', path };
  }
  const slug = path.replace(/^\//, '');
  if (LEGAL_SLUGS.includes(slug)) {
    return { kind: 'legal', slug, path };
  }
  return { kind: 'unknown', path };
}

export function getPath() {
  if (typeof window === 'undefined') return '/';
  return normalizePath(window.location.pathname);
}

export function navigate(to) {
  if (typeof window === 'undefined') return;
  const next = to.startsWith('/') ? to : `/${to}`;
  const current = normalizePath(window.location.pathname);
  if (current === normalizePath(next) && !window.location.search) return;
  window.history.pushState({}, '', next);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
