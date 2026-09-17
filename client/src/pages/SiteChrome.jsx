import { LanguagePicker } from '../i18n/LanguagePicker.jsx';
import { useI18n } from '../i18n/I18nContext.jsx';
import { FOOTER_LINKS, PATHS } from '../lib/nav';
import { SiteLink } from '../lib/SiteLink.jsx';
import { BRAND } from './siteContent';
import './SiteChrome.css';

export function SiteHeader({ backToLobby = false }) {
  const { t } = useI18n();
  return (
    <header className="site-header">
      <SiteLink to={backToLobby ? PATHS.lobby : PATHS.home} className="site-brand">
        <span className="site-brand-mark" aria-hidden="true">
          18+
        </span>
        <span>
          <strong>{BRAND}</strong>
          <em>{t('gamesLine')}</em>
        </span>
      </SiteLink>
      <div className="site-header-tools">
        <nav className="site-nav" aria-label={t('navAria')}>
          <SiteLink to={PATHS.about}>{t('about')}</SiteLink>
          <SiteLink to={PATHS.faq}>{t('faq')}</SiteLink>
          <SiteLink to={PATHS.support}>{t('support')}</SiteLink>
          {backToLobby ? (
            <SiteLink to={PATHS.lobby} className="site-nav-cta">
              {t('tables')}
            </SiteLink>
          ) : (
            <SiteLink to={PATHS.login} className="site-nav-cta">
              {t('signIn')}
            </SiteLink>
          )}
        </nav>
        <LanguagePicker compact />
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <p className="site-footer-age">
        <span>18+</span> {t('footerAge')}
      </p>
      <nav className="site-footer-links" aria-label={t('policiesAria')}>
        {FOOTER_LINKS.map((link) => (
          <SiteLink key={link.path} to={link.path}>
            {t(link.key)}
          </SiteLink>
        ))}
      </nav>
      <p className="site-footer-copy">
        © {new Date().getFullYear()} {BRAND}. {t('footerCopy')}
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
