import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext.jsx';
import { PATHS } from '../lib/nav';
import { SiteLink } from '../lib/SiteLink.jsx';
import { LEGAL_PAGES, SUPPORT_EMAIL } from './siteContent';
import './LegalPages.css';

function pick(locale, en, my) {
  return locale === 'my' && my ? my : en;
}

function Section({ heading, headingMy, body, locale }) {
  return (
    <section className="legal-section">
      <h2>{pick(locale, heading, headingMy)}</h2>
      <p>{body}</p>
    </section>
  );
}

function FaqList({ faqs, locale }) {
  return (
    <div className="legal-faq">
      {faqs.map((item) => (
        <details key={item.q} className="legal-faq-item">
          <summary>{pick(locale, item.q, item.qMy)}</summary>
          <p>{item.a}</p>
        </details>
      ))}
    </div>
  );
}

function SupportForm({ topics, locale }) {
  const { t } = useI18n();
  const [topic, setTopic] = useState(topics[0]?.id || 'other');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState('');

  const selected = topics.find((item) => item.id === topic);
  const topicLabel = pick(locale, selected?.label, selected?.labelMy) || topic;

  const compose = () => {
    const lines = [
      `${t('topic')}: ${topicLabel}`,
      `Page: ${typeof window !== 'undefined' ? window.location.href : PATHS.support}`,
      `Time: ${new Date().toISOString()}`,
      '',
      message.trim() || '(no details)',
    ];
    return lines.join('\n');
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const body = compose();
    if (SUPPORT_EMAIL) {
      const href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
        `[Support] ${topicLabel}`,
      )}&body=${encodeURIComponent(body)}`;
      window.location.href = href;
      setCopied(t('openedEmail'));
      return;
    }
    try {
      await navigator.clipboard.writeText(body);
      setCopied(t('copiedReport'));
    } catch {
      setCopied(t('copyFailed'));
    }
  };

  return (
    <form className="support-form" onSubmit={onSubmit}>
      <label>
        {t('topic')}
        <select value={topic} onChange={(e) => setTopic(e.target.value)}>
          {topics.map((item) => (
            <option key={item.id} value={item.id}>
              {pick(locale, item.label, item.labelMy)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('whatHappened')}
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={6}
          maxLength={2000}
          placeholder={t('supportPlaceholder')}
          required
        />
      </label>
      <button type="submit" className="support-submit">
        {SUPPORT_EMAIL ? `Email ${SUPPORT_EMAIL}` : t('copyReport')}
      </button>
      {copied && <p className="support-copied">{copied}</p>}
    </form>
  );
}

export function LegalPage({ slug }) {
  const { locale, t } = useI18n();
  const page = LEGAL_PAGES[slug];
  if (!page) {
    return (
      <article className="legal-page">
        <h1>{t('pageNotFound')}</h1>
        <p>
          <SiteLink to={PATHS.home}>{t('backToSignIn')}</SiteLink>
        </p>
      </article>
    );
  }

  return (
    <article className="legal-page">
      <p className="legal-kicker">{pick(locale, page.kicker, page.kickerMy)}</p>
      <h1>{pick(locale, page.title, page.titleMy)}</h1>
      <p className="legal-intro">{pick(locale, page.intro, page.introMy)}</p>
      {locale !== 'en' && locale !== 'my' ? <p className="legal-locale-note">{t('legalInEnglish')}</p> : null}

      {page.faqs && <FaqList faqs={page.faqs} locale={locale} />}
      {page.sections?.map((section) => (
        <Section key={section.heading} locale={locale} {...section} />
      ))}
      {page.topics && <SupportForm topics={page.topics} locale={locale} />}
      {page.revised && (
        <p className="legal-revised">
          {t('lastUpdated')} {page.revised}
        </p>
      )}
    </article>
  );
}
