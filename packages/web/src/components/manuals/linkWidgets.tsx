import { Link } from 'react-router-dom';
import type { ManualArticleLinkWidget, ManualLinkWidget } from '@gina-haya/shared';
import { useVisibleManual } from './useVisibleManual';

type Lang = 'he' | 'en';

/**
 * A button to another manual. It carries ?from=<this manual>&fromStep=<n> so
 * that manual shows a way back here. Hidden when the target is a draft the
 * viewer can't open (the step's text still explains).
 */
export function ManualLinkView({ widget, slug, stepIndex, lang }: { widget: ManualLinkWidget; slug: string; stepIndex: number; lang: Lang }) {
  const target = useVisibleManual(widget.slug);
  if (!target) return null;
  const to = `/manuals/${encodeURIComponent(widget.slug)}?from=${encodeURIComponent(slug)}&fromStep=${stepIndex + 1}`;
  return (
    <div className="mp-widget mp-linkcard">
      <Link className="mp-btn" to={to} style={{ textDecoration: 'none' }}>
        {widget.label[lang]} {lang === 'he' ? '←' : '→'}
      </Link>
    </div>
  );
}

export function ArticleLinkView({ widget, lang }: { widget: ManualArticleLinkWidget; lang: Lang }) {
  return (
    <div className="mp-widget mp-linkcard">
      <Link className="mp-btn is-ghost" to={`/articles/${encodeURIComponent(widget.slug)}`} style={{ textDecoration: 'none' }}>
        📖 {widget.label[lang]}
      </Link>
    </div>
  );
}
