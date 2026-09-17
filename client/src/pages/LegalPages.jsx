import { useState } from 'react';
import { PATHS } from '../lib/nav';
import { SiteLink } from '../lib/SiteLink.jsx';
import { LEGAL_PAGES, SUPPORT_EMAIL } from './siteContent';
import './LegalPages.css';

function Section({ heading, headingMy, body }) {
  return (
    <section className="legal-section">
      <h2>
        {heading}
        {headingMy ? <span lang="my"> / {headingMy}</span> : null}
      </h2>
      <p>{body}</p>
    </section>
  );
}

function FaqList({ faqs }) {
  return (
    <div className="legal-faq">
      {faqs.map((item) => (
        <details key={item.q} className="legal-faq-item">
          <summary>
            {item.q}
            {item.qMy ? <small lang="my">{item.qMy}</small> : null}
          </summary>
          <p>{item.a}</p>
        </details>
      ))}
    </div>
  );
}

function SupportForm({ topics }) {
  const [topic, setTopic] = useState(topics[0]?.id || 'other');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState('');

  const topicLabel = topics.find((item) => item.id === topic)?.label || topic;

  const compose = () => {
    const lines = [
      `Topic: ${topicLabel}`,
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
      setCopied('Opened your email app.');
      return;
    }
    try {
      await navigator.clipboard.writeText(body);
      setCopied('Copied. Send this report to the club operator — never include passwords or seeds.');
    } catch {
      setCopied('Copy failed. Select the text in the box and send it to the operator.');
    }
  };

  return (
    <form className="support-form" onSubmit={onSubmit}>
      <label>
        Topic
        <select value={topic} onChange={(e) => setTopic(e.target.value)}>
          {topics.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
              {item.labelMy ? ` / ${item.labelMy}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label>
        What happened
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={6}
          maxLength={2000}
          placeholder="Game, room name, what you tapped, what you expected."
          required
        />
      </label>
      <button type="submit" className="support-submit">
        {SUPPORT_EMAIL ? `Email ${SUPPORT_EMAIL}` : 'Copy support report'}
      </button>
      {copied && <p className="support-copied">{copied}</p>}
    </form>
  );
}

export function LegalPage({ slug }) {
  const page = LEGAL_PAGES[slug];
  if (!page) {
    return (
      <article className="legal-page">
        <h1>Page not found</h1>
        <p>
          <SiteLink to={PATHS.home}>Back to sign in</SiteLink>
        </p>
      </article>
    );
  }

  return (
    <article className="legal-page">
      <p className="legal-kicker">
        {page.kicker} <span lang="my">/ {page.kickerMy}</span>
      </p>
      <h1>
        {page.title}
        <span lang="my">{page.titleMy}</span>
      </h1>
      <p className="legal-intro">
        {page.intro}
        <br />
        <span lang="my">{page.introMy}</span>
      </p>

      {page.faqs && <FaqList faqs={page.faqs} />}
      {page.sections?.map((section) => (
        <Section key={section.heading} {...section} />
      ))}
      {page.topics && <SupportForm topics={page.topics} />}
      {page.revised && <p className="legal-revised">Last updated {page.revised}</p>}
    </article>
  );
}
