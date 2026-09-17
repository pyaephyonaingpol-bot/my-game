import { FOOTER_LINKS, PATHS } from '../lib/nav';
import { SiteLink } from '../lib/SiteLink.jsx';
import { BRAND } from './siteContent';
import './SiteChrome.css';

export function SiteHeader({ backToLobby = false }) {
  return (
    <header className="site-header">
      <SiteLink to={backToLobby ? PATHS.lobby : PATHS.home} className="site-brand">
        <span className="site-brand-mark" aria-hidden="true">
          18+
        </span>
        <span>
          <strong>{BRAND}</strong>
          <em>Shan Koe Mee · Hold’em · Ludo</em>
        </span>
      </SiteLink>
      <nav className="site-nav" aria-label="Site">
        <SiteLink to={PATHS.about}>About</SiteLink>
        <SiteLink to={PATHS.faq}>FAQ</SiteLink>
        <SiteLink to={PATHS.support}>Support</SiteLink>
        {backToLobby ? (
          <SiteLink to={PATHS.lobby} className="site-nav-cta">
            Tables
          </SiteLink>
        ) : (
          <SiteLink to={PATHS.login} className="site-nav-cta">
            Sign in
          </SiteLink>
        )}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p className="site-footer-age">
        <span>18+</span> Adult club. Confirm your age on the login page. Play responsibly.
        <br />
        အသက် ၁၈ နှစ်နှင့်အထက်သာ။ လော့ဂ်အင်တွင် အသက်အတည်ပြုပါ။ တာဝန်ရှိစွာ ကစားပါ။
      </p>
      <nav className="site-footer-links" aria-label="Policies">
        {FOOTER_LINKS.map((link) => (
          <SiteLink key={link.path} to={link.path} title={link.labelMy}>
            {link.label}
          </SiteLink>
        ))}
      </nav>
      <p className="site-footer-copy">
        © {new Date().getFullYear()} {BRAND}. Entertainment tables, not financial advice.
      </p>
    </footer>
  );
}

export function SiteChrome({ children, backToLobby = false }) {
  return (
    <div className="site-shell">
      <SiteHeader backToLobby={backToLobby} />
      <main className="site-main">{children}</main>
      <SiteFooter />
    </div>
  );
}
