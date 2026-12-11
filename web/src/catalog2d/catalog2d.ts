import { loc, onLang, t } from '../core/i18n';
import { formatSum } from '../core/pricing';
import { getLang } from '../core/i18n';
import type { Catalog, Product } from '../core/types';
import { h, icon } from '../ui/dom';

/**
 * Fallback when 3D is unavailable (no WebGPU/WebGL 2, or ?mode=2d): the same catalogue,
 * cart and checkout as a plain product grid. Korzinka 3D shows only an error card here.
 */
export function mountCatalog2d(root: HTMLElement, catalog: Catalog, thumb: (pi: number) => HTMLCanvasElement, add: (p: Product) => void) {
  const render = () => {
    const lang = getLang();
    const sections = Object.entries(catalog.cats).map(([cid, cat]) => {
      const items = catalog.products.map((p, i) => [p, i] as const).filter(([p]) => p.cat === cid);
      return h('section', { class: 'c2-sec', id: `cat-${cid}`, 'aria-labelledby': `c2-${cid}` },
        h('h2', { id: `c2-${cid}`, style: `--c:${cat.color}` }, loc(cat.name)),
        h('ul', { class: 'c2-grid' }, ...items.map(([p, i]) => {
          const c = thumb(i);
          c.classList.add('c2-img');
          return h('li', { class: 'c2-card' },
            c,
            h('div', { class: 'pc-brand' }, p.brand || loc(cat.name)),
            h('div', { class: 'pc-name' }, loc(p.name)),
            h('div', { class: 'dim small' }, p.unit === 'kg' ? t('unit.byWeight') : p.size),
            h('div', { class: 'price-row' },
              h('span', { class: `price num ${p.promo ? 'is-promo' : ''}` }, formatSum(p.price, lang), p.unit === 'kg' ? h('small', {}, ` / ${t('unit.kg')}`) : null),
              p.promo?.type === 'sale' ? h('s', { class: 'old num' }, formatSum(p.promo.old, lang)) : null,
              p.promo?.type === 'bogo' ? h('span', { class: 'badge' }, '1+1') : null,
            ),
            h('button', { class: 'btn primary small', 'aria-label': `${t('act.take')}: ${loc(p.name)}`, onclick: () => add(p) }, icon('plus'), t('act.take')),
          );
        })),
      );
    });
    root.replaceChildren(
      h('div', { class: 'c2-head' }, h('h1', {}, t('c2.title')), h('p', { class: 'dim' }, t('c2.lead'))),
      ...sections,
    );
  };
  render();
  onLang(render);
}
