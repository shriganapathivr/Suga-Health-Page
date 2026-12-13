// Each page brings its own original stylesheet and removes it when it leaves,
// so the four portals' approved styles never mix.
import { useInsertionEffect } from 'react';

const fontLinks = new Set();

export function usePageStyle(css, { id, fonts = [], htmlClass, bodyClass } = {}) {
  useInsertionEffect(() => {
    for (const href of fonts) {
      if (fontLinks.has(href)) continue;
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      document.head.appendChild(l);
      fontLinks.add(href);
    }
    const tag = document.createElement('style');
    tag.setAttribute('data-page', id || 'page');
    tag.textContent = css;
    document.head.appendChild(tag);
    if (htmlClass) document.documentElement.className = htmlClass;
    if (bodyClass) document.body.className = bodyClass;
    return () => {
      tag.remove();
      if (htmlClass) document.documentElement.className = '';
      if (bodyClass) document.body.className = '';
    };
  }, [css, id]);
}

export function useTitle(title) {
  useInsertionEffect(() => { document.title = title; }, [title]);
}
