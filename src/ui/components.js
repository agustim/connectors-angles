import { h, icon } from './dom.js';

export function noticeBanner(text, onDismiss) {
  return h(
    'div',
    { class: 'notice', role: 'status' },
    icon('info', 'notice-icon'),
    h('p', { class: 'notice-text' }, text),
    onDismiss
      ? h(
          'button',
          {
            class: 'notice-close',
            type: 'button',
            'aria-label': "Tanca l'avís",
            onClick: onDismiss,
          },
          icon('x'),
        )
      : null,
  );
}

export function progressBar(value, max, label, className = '') {
  const safeMax = Math.max(1, Number(max) || 1);
  const safeValue = Math.max(0, Math.min(safeMax, Number(value) || 0));
  const percentage = (safeValue / safeMax) * 100;
  const fill = h('span', { class: 'progress-fill' });
  fill.style.width = `${percentage}%`;

  return h(
    'div',
    {
      class: `progress ${className}`.trim(),
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': String(safeMax),
      'aria-valuenow': String(safeValue),
    },
    fill,
  );
}

export function answerChips(values, lang, { empty = '—' } = {}) {
  const list = Array.isArray(values) && values.length > 0 ? values : [empty];

  return h(
    'ul',
    { class: 'chips', lang },
    ...list.map((value) => h('li', { class: 'chip' }, value)),
  );
}

export function statBlock(value, label, className = '') {
  return h(
    'div',
    { class: `stat ${className}`.trim() },
    h('strong', { class: 'stat-value' }, value),
    h('span', { class: 'stat-label' }, label),
  );
}

export function badge(text, tone = 'neutral') {
  return h('span', { class: `badge badge-${tone}` }, text);
}
