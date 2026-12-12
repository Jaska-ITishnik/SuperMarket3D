import type { Cart, CartSummary } from '../core/cart';
import { fixtureAABB } from '../core/fixtures';
import { applyDom, getLang, loc, onLang, t } from '../core/i18n';
import { formatKg, formatSum } from '../core/pricing';
import type { Search } from '../core/search';
import type { Quality, Settings } from '../core/settings';
import { LANGS, type Catalog, type Lang, type Layout, type Product } from '../core/types';
import type { Sfx } from '../game/sfx';
import { $, h, icon } from './dom';

export type GuideRequest = { kind: 'product'; id: string } | { kind: 'cat'; id: string } | { kind: 'checkout' };

export interface UIHost {
  mode: '3d' | '2d';
  thumb(pi: number): HTMLCanvasElement;
  guideTo(req: GuideRequest): boolean;
  stopGuide(): void;
  nearCheckout(): boolean;
  /** Called when a panel opens (true) or the last one closes (false). */
  pause(paused: boolean): void;
  /** Items removed from the cart in the UI go back to the shelf. */
  returned(id: string, qty: number): void;
  checkoutDone(): void;
  mapState(): { x: number; z: number; yaw: number; path: [number, number][] } | null;
  langChanged(): void;
  settingsChanged(s: Settings, reload: boolean): void;
}

type PanelName = 'cart' | 'search' | 'map' | 'settings' | 'help' | 'checkout' | 'receipt' | 'weigh';

interface Receipt {
  summary: CartSummary;
  method: string;
  no: string;
  date: Date;
}

const PAY = ['card', 'cash', 'qr'] as const;

export class UI {
  panel: PanelName | null = null;
  private lastFocus: HTMLElement | null = null;
  private weighFor: { p: Product; onOk: (kg: number) => void } | null = null;
  private receipt: Receipt | null = null;
  private payMethod: (typeof PAY)[number] = 'card';
  private scanTimer = 0;
  private toastTimer = 0;
  private readonly byIdx = new Map<string, number>();
  private readonly root = $('#panels');
  private readonly hud = $('#hud');

  constructor(
    private readonly catalog: Catalog,
    private readonly layout: Layout,
    private readonly cart: Cart,
    private readonly search: Search,
    private readonly settings: Settings,
    private readonly sfx: Sfx,
    private readonly host: UIHost,
  ) {
    catalog.products.forEach((p, i) => this.byIdx.set(p.id, i));
    this.buildHud();
    cart.addEventListener('change', () => {
      this.refreshCart();
      if (this.panel === 'cart') this.render();
    });
    onLang(() => {
      applyDom();
      this.refreshCart();
      if (this.panel) this.render();
    });
    addEventListener('keydown', (e) => this.onKey(e));
    this.refreshCart();
  }

  // ───────────────────────── HUD ─────────────────────────

  private buildHud() {
    const btn = (name: PanelName, ico: string, label: string, key: string, extra?: Node) =>
      h('button', { class: `hud-btn hud-${name}`, 'data-i18n-label': label, title: key, onclick: () => this.open(name) }, icon(ico), extra);
    const bar = h('div', { class: 'hud-bar' },
      h('div', { class: 'hud-brand' }, h('img', { class: 'logo-img', src: 'brand/havas-logo.svg', alt: '' }), h('span', {}, 'HAVAS'), h('small', { 'data-i18n': 'demo.badge' })),
      h('div', { class: 'hud-actions' },
        btn('search', 'search', 'hud.search', 'F'),
        this.host.mode === '3d' ? btn('map', 'map', 'hud.map', 'M') : null,
        btn('help', 'help', 'hud.help', 'H'),
        btn('settings', 'gear', 'hud.settings', ','),
        btn('cart', 'cart', 'hud.cart', 'B', h('span', { class: 'cart-meta' }, h('b', { class: 'cart-count num' }, '0'), h('span', { class: 'cart-sum num' }))),
      ),
    );
    this.hud.append(bar);
    if (this.host.mode === '3d') {
      this.hud.append(
        h('div', { class: 'crosshair', 'aria-hidden': 'true' }),
        h('div', { class: 'target', hidden: true }),
        h('div', { class: 'prompt', hidden: true }),
        h('div', { class: 'guide-chip', hidden: true },
          icon('route'),
          h('span', { class: 'guide-text' }),
          h('button', { class: 'chip-x', 'data-i18n-label': 'guide.stop', onclick: () => this.host.stopGuide() }, icon('close')),
        ),
        h('div', { class: 'touch-btns only-touch' },
          h('button', { class: 'tbtn tbtn-back', 'data-i18n-label': 'act.back', onclick: () => dispatchEvent(new CustomEvent('havas:back')) }, icon('undo')),
          h('button', { class: 'tbtn tbtn-cart', 'data-i18n-label': 'act.trolley', onclick: () => dispatchEvent(new CustomEvent('havas:trolley')) }, icon('cart')),
          h('button', { class: 'tbtn tbtn-take', 'data-i18n-label': 'act.take', onclick: () => dispatchEvent(new CustomEvent('havas:take')) }, icon('hand')),
        ),
        h('div', { class: 'resume', hidden: true, 'data-i18n': 'hint.resume' }),
      );
    }
    applyDom(this.hud);
  }

  refreshCart() {
    const s = this.cart.summary();
    $('.cart-count', this.hud).textContent = String(Math.round(s.count));
    $('.cart-sum', this.hud).textContent = s.total ? formatSum(s.total, getLang()) : '';
    $('.hud-cart', this.hud).setAttribute('aria-label', `${t('hud.cart')}: ${Math.round(s.count)}, ${formatSum(s.total, getLang())}`);
  }

  /** Card for the product under the crosshair. */
  setTarget(p: Product | null) {
    const el = $('.target', this.hud);
    if (!p) {
      el.hidden = true;
      el.dataset.id = '';
      return;
    }
    if (el.dataset.id === p.id && !el.hidden) return;
    el.dataset.id = p.id;
    el.replaceChildren(...this.productCard(p), h('div', { class: 'target-keys' },
      h('span', { class: 'only-keys' }, h('kbd', {}, 'E'), ' ', t('act.take')),
      this.cart.qty(p.id) ? h('span', { class: 'only-keys' }, h('kbd', {}, 'Q'), ' ', t('act.back')) : null,
    ));
    el.hidden = false;
  }

  setPrompt(text: string | null) {
    const el = $('.prompt', this.hud);
    el.hidden = !text;
    if (text && el.textContent !== text) el.textContent = text;
  }

  setGuide(dist: number | null, label = '') {
    const el = $('.guide-chip', this.hud);
    el.hidden = dist === null;
    if (dist !== null) $('.guide-text', el).textContent = `${label} · ${Math.max(1, Math.round(dist))} ${t('unit.m')}`;
  }

  setResumeHint(on: boolean) {
    const el = this.hud.querySelector<HTMLElement>('.resume');
    if (el) el.hidden = !on;
  }

  toast(msg: string) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2400);
  }

  /** Screen-reader only announcement. */
  announce(msg: string) {
    const el = $('#sr');
    el.textContent = '';
    requestAnimationFrame(() => (el.textContent = msg));
  }

  private productCard(p: Product): Node[] {
    const lang = getLang();
    const price = h('div', { class: 'price-row' },
      h('span', { class: `price num ${p.promo ? 'is-promo' : ''}` }, formatSum(p.price, lang), p.unit === 'kg' ? h('small', {}, ` / ${t('unit.kg')}`) : null),
      p.promo?.type === 'sale' ? h('s', { class: 'old num' }, formatSum(p.promo.old, lang)) : null,
      p.promo?.type === 'bogo' ? h('span', { class: 'badge' }, '1+1') : null,
    );
    return [
      h('div', { class: 'pc-top' }, this.thumb(p), h('div', {},
        h('div', { class: 'pc-brand' }, p.brand || loc(this.catalog.cats[p.cat].name)),
        h('div', { class: 'pc-name' }, loc(p.name)),
        h('div', { class: 'pc-size' }, p.unit === 'kg' ? t('unit.byWeight') : p.size),
      )),
      price,
    ];
  }

  private thumb(p: Product): HTMLCanvasElement {
    const c = this.host.thumb(this.byIdx.get(p.id)!);
    c.classList.add('thumb');
    return c;
  }

  // ───────────────────────── Panels ─────────────────────────

  get isOpen() {
    return this.panel !== null;
  }

  open(name: PanelName) {
    if (name === 'checkout' && this.cart.isEmpty) {
      this.toast(t('cart.empty'));
      return;
    }
    if (!this.panel) {
      this.lastFocus = document.activeElement as HTMLElement;
      this.host.pause(true);
    }
    this.panel = name;
    this.render();
    const first = this.root.querySelector<HTMLElement>('[autofocus], input, .panel-body button, .panel-foot button, .panel-x');
    first?.focus();
  }

  close() {
    if (!this.panel) return;
    clearInterval(this.scanTimer);
    this.panel = null;
    this.weighFor = null;
    this.root.replaceChildren();
    this.root.hidden = true;
    this.host.pause(false);
    this.lastFocus?.focus?.();
  }

  weigh(p: Product, onOk: (kg: number) => void) {
    this.weighFor = { p, onOk };
    this.open('weigh');
  }

  private render() {
    const name = this.panel;
    if (!name) return;
    const view = this.view(name);
    const id = `ph-${name}`;
    const panel = h('section', { class: `panel panel-${name}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
      h('header', { class: 'panel-head' },
        h('h2', { id }, view.title),
        h('button', { class: 'panel-x', 'aria-label': t('act.close'), onclick: () => this.close() }, icon('close')),
      ),
      h('div', { class: 'panel-body scroll' }, ...view.body),
      view.foot ? h('footer', { class: 'panel-foot' }, ...view.foot) : null,
    );
    const backdrop = h('div', { class: 'backdrop', onclick: () => this.close() });
    const focusedSel = (document.activeElement as HTMLElement | null)?.dataset?.focus;
    this.root.replaceChildren(backdrop, panel);
    this.root.hidden = false;
    if (focusedSel) this.root.querySelector<HTMLElement>(`[data-focus="${focusedSel}"]`)?.focus();
  }

  private view(name: PanelName): { title: string; body: Node[]; foot?: Node[] } {
    switch (name) {
      case 'cart': return this.viewCart();
      case 'search': return this.viewSearch();
      case 'map': return this.viewMap();
      case 'settings': return this.viewSettings();
      case 'help': return this.viewHelp();
      case 'checkout': return this.viewCheckout();
      case 'receipt': return this.viewReceipt();
      case 'weigh': return this.viewWeigh();
    }
  }

  private viewCart() {
    const lang = getLang();
    const s = this.cart.summary();
    if (!s.lines.length) {
      return { title: t('cart.title'), body: [h('p', { class: 'empty' }, t('cart.empty')), h('p', { class: 'dim' }, t(this.host.mode === '3d' ? 'cart.emptyHint3d' : 'cart.emptyHint2d'))] };
    }
    const list = h('ul', { class: 'lines' }, ...s.lines.map((l) => {
      const p = l.product;
      const kg = p.unit === 'kg';
      const step = kg ? 0.1 : 1;
      const dec = () => {
        const before = this.cart.qty(p.id);
        const after = this.cart.remove(p.id, step);
        this.host.returned(p.id, kg ? (after === 0 ? 1 : 0) : before - after);
      };
      return h('li', { class: 'line' },
        this.thumb(p),
        h('div', { class: 'line-main' },
          h('div', { class: 'line-name' }, loc(p.name)),
          h('div', { class: 'dim small' }, `${p.brand ? p.brand + ' · ' : ''}${kg ? formatSum(p.price, lang) + ' / ' + t('unit.kg') : p.size}`),
          l.free ? h('div', { class: 'promo-note' }, t('cart.free', { n: l.free })) : null,
          !l.free && l.saved ? h('div', { class: 'promo-note' }, `${t('cart.saved')}: ${formatSum(l.saved, lang)}`) : null,
        ),
        h('div', { class: 'qty' },
          h('button', { class: 'qbtn', 'aria-label': t('act.less'), 'data-focus': `m-${p.id}`, onclick: dec }, icon('minus')),
          h('span', { class: 'num qv' }, kg ? formatKg(l.qty, lang) : String(l.qty)),
          h('button', { class: 'qbtn', 'aria-label': t('act.more'), 'data-focus': `p-${p.id}`, onclick: () => this.cart.add(p.id, step) }, icon('plus')),
        ),
        h('div', { class: 'line-total num' }, formatSum(l.total, lang)),
      );
    }));
    const near = this.host.mode === '2d' || this.host.nearCheckout();
    return {
      title: t('cart.title'),
      body: [list, this.totals(s)],
      foot: [
        h('button', { class: 'btn ghost', onclick: () => {
          for (const l of s.lines) this.host.returned(l.product.id, l.product.unit === 'kg' ? 1 : l.qty);
          this.cart.clear();
        } }, t('cart.clear')),
        near
          ? h('button', { class: 'btn primary', autofocus: true, onclick: () => this.open('checkout') }, t('cart.pay'))
          : h('button', { class: 'btn primary', autofocus: true, onclick: () => {
              if (this.host.guideTo({ kind: 'checkout' })) this.close();
            } }, icon('route'), t('cart.toCheckout')),
      ],
    };
  }

  private totals(s: CartSummary): HTMLElement {
    const lang = getLang();
    return h('dl', { class: 'totals' },
      s.saved ? h('div', { class: 'saved' }, h('dt', {}, t('cart.saved')), h('dd', { class: 'num' }, `−${formatSum(s.saved, lang)}`)) : null,
      h('div', { class: 'vat' }, h('dt', {}, t('cart.vat')), h('dd', { class: 'num' }, formatSum(s.vat, lang))),
      h('div', { class: 'grand' }, h('dt', {}, t('cart.total')), h('dd', { class: 'num' }, formatSum(s.total, lang))),
    );
  }

  private viewSearch() {
    const input = h('input', {
      type: 'search', class: 'search-input', autofocus: true, 'data-focus': 'q',
      placeholder: t('search.placeholder'), 'aria-label': t('search.placeholder'), autocomplete: 'off',
    }) as HTMLInputElement;
    const results = h('ul', { class: 'results', 'aria-live': 'polite' });
    const head = h('p', { class: 'dim small' });
    const fill = () => {
      const q = input.value;
      const found = this.search.find(q);
      head.textContent = q.trim() ? (found.length ? t('search.found', { n: found.length }) : t('search.none')) : t('search.promos');
      const list = found.length ? found : this.search.find('');
      results.replaceChildren(...list.map((p) => this.resultRow(p)));
    };
    input.addEventListener('input', fill);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') results.querySelector<HTMLButtonElement>('button')?.click();
    });
    fill();
    const cats = h('div', { class: 'chips' }, ...Object.entries(this.catalog.cats).map(([id, c]) =>
      h('button', { class: 'chip', style: `--c:${c.color}`, onclick: () => {
        if (this.host.mode === '3d') {
          if (this.host.guideTo({ kind: 'cat', id })) this.close();
        } else {
          this.close();
          document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth' });
        }
      } }, loc(c.name))));
    return { title: t('search.title'), body: [input, cats, head, results] };
  }

  private resultRow(p: Product): Node {
    const action = this.host.mode === '3d'
      ? h('button', { class: 'btn small', onclick: () => {
          if (this.host.guideTo({ kind: 'product', id: p.id })) this.close();
        } }, icon('route'), t('search.route'))
      : h('button', { class: 'btn small primary', onclick: () => this.addFrom2d(p) }, icon('plus'), t('act.take'));
    return h('li', { class: 'result' }, h('div', { class: 'result-card' }, ...this.productCard(p)), action);
  }

  addFrom2d(p: Product) {
    if (p.unit === 'kg') {
      this.weigh(p, (kg) => {
        this.cart.add(p.id, kg);
        this.sfx.take();
        this.announce(t('sr.added', { name: loc(p.name) }));
      });
      return;
    }
    this.cart.add(p.id);
    this.sfx.take();
    this.toast(t('toast.added', { name: loc(p.name) }));
    this.announce(t('sr.added', { name: loc(p.name) }));
  }

  private viewMap() {
    const canvas = h('canvas', { class: 'map', role: 'img', 'aria-label': t('map.title') }) as HTMLCanvasElement;
    requestAnimationFrame(() => this.drawMap(canvas));
    const seen = new Set<string>();
    const legend = h('div', { class: 'chips' });
    for (const f of this.layout.fixtures) for (const c of f.cats ?? []) {
      if (seen.has(c)) continue;
      seen.add(c);
      legend.append(h('button', { class: 'chip', style: `--c:${this.catalog.cats[c].color}`, onclick: () => {
        if (this.host.guideTo({ kind: 'cat', id: c })) this.close();
      } }, loc(this.catalog.cats[c].name)));
    }
    legend.append(h('button', { class: 'chip', style: '--c:#3a3f47', onclick: () => {
      if (this.host.guideTo({ kind: 'checkout' })) this.close();
    } }, t('map.checkout')));
    return { title: t('map.title'), body: [canvas, h('p', { class: 'dim small' }, t('map.hint')), legend] };
  }

  private drawMap(c: HTMLCanvasElement) {
    const { x0, x1, z0, z1 } = this.layout.hall;
    const W = x1 - x0;
    const D = z1 - z0;
    const box = c.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio);
    const scale = Math.min(box.width / W, 420 / D);
    c.style.width = `${W * scale}px`;
    c.style.height = `${D * scale}px`;
    c.width = Math.round(W * scale * dpr);
    c.height = Math.round(D * scale * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const X = (x: number) => (x - x0) * scale;
    const Z = (z: number) => (z - z0) * scale;
    g.fillStyle = '#f6f3ec';
    g.fillRect(0, 0, W * scale, D * scale);
    g.fillStyle = '#138a43';
    const e = this.layout.entrance;
    g.fillRect(X(e.x0), Z(z1) - 4, (e.x1 - e.x0) * scale, 4);
    g.font = '600 11px Rubik, system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(t('map.entrance'), X((e.x0 + e.x1) / 2), Z(z1) - 8);
    for (const f of this.layout.fixtures) {
      const b = fixtureAABB(f);
      const cat = f.cats?.[0];
      g.fillStyle = cat ? this.catalog.cats[cat].color : f.type === 'checkout' ? '#3a3f47' : '#9aa0a6';
      g.globalAlpha = 0.85;
      g.fillRect(X(b.minX), Z(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
      g.globalAlpha = 1;
    }
    const st = this.host.mapState();
    if (!st) return;
    if (st.path.length > 1) {
      g.strokeStyle = '#ffc928';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.beginPath();
      st.path.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.stroke();
    }
    g.save();
    g.translate(X(st.x), Z(st.z));
    g.rotate(-st.yaw);
    g.fillStyle = '#d62d20';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(7, 7);
    g.lineTo(0, 3);
    g.lineTo(-7, 7);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    g.fillStyle = '#1b1b1b';
    g.textAlign = 'left';
    g.fillText(t('map.you'), Math.min(X(st.x) + 12, W * scale - 70), Z(st.z) + 4);
  }

  private viewSettings() {
    const s = this.settings;
    const langs = h('div', { class: 'seg', role: 'group', 'aria-label': t('set.lang') }, ...LANGS.map((l) =>
      h('button', { class: 'seg-btn', 'aria-pressed': String(s.lang === l), onclick: () => this.setLang(l) }, l.toUpperCase())));
    const quality = h('select', { class: 'select', 'aria-label': t('set.quality') }, ...(['low', 'medium', 'high'] as Quality[]).map((q) =>
      h('option', { value: q, selected: s.quality === q }, t(`q.${q}`)))) as HTMLSelectElement;
    quality.addEventListener('change', () => {
      s.quality = quality.value as Quality;
      this.host.settingsChanged(s, true);
    });
    const sens = h('input', { type: 'range', min: '0.3', max: '2.5', step: '0.1', value: String(s.sensitivity), 'aria-label': t('set.sens') }) as HTMLInputElement;
    sens.addEventListener('input', () => {
      s.sensitivity = Number(sens.value);
      this.host.settingsChanged(s, false);
    });
    const toggle = (key: 'sound' | 'bob', label: string) => {
      const box = h('input', { type: 'checkbox', checked: s[key] }) as HTMLInputElement;
      box.addEventListener('change', () => {
        s[key] = box.checked;
        this.host.settingsChanged(s, false);
      });
      return h('label', { class: 'row' }, h('span', {}, t(label)), box);
    };
    const other = this.host.mode === '3d'
      ? h('a', { class: 'btn ghost', href: '?mode=2d' }, icon('grid'), t('set.to2d'))
      : h('a', { class: 'btn ghost', href: './' }, t('set.to3d'));
    return {
      title: t('set.title'),
      body: [
        h('div', { class: 'row' }, h('span', {}, t('set.lang')), langs),
        this.host.mode === '3d' ? h('label', { class: 'row' }, h('span', {}, t('set.quality'), h('small', { class: 'dim block' }, t('set.qualityNote'))), quality) : null,
        this.host.mode === '3d' ? h('label', { class: 'row' }, h('span', {}, t('set.sens')), sens) : null,
        toggle('sound', 'set.sound'),
        this.host.mode === '3d' ? toggle('bob', 'set.bob') : null,
        h('p', { class: 'dim small' }, t('demo.payNote')),
      ].filter(Boolean) as Node[],
      foot: [other],
    };
  }

  setLang(l: Lang) {
    this.settings.lang = l;
    this.host.settingsChanged(this.settings, false);
    this.host.langChanged();
  }

  private viewHelp() {
    const row = (keys: string[], label: string) => h('li', {}, h('span', { class: 'keys' }, ...keys.map((k) => h('kbd', {}, k))), h('span', {}, t(label)));
    return {
      title: t('help.title'),
      body: [
        h('ul', { class: 'help only-keys' },
          row(['W', 'A', 'S', 'D'], 'help.move'),
          row(['Shift'], 'help.run'),
          row([t('help.mouse')], 'help.look'),
          row(['E', t('help.click')], 'act.take'),
          row(['Q'], 'act.back'),
          row(['T'], 'help.trolley'),
          row(['B'], 'hud.cart'),
          row(['F', '/'], 'hud.search'),
          row(['M'], 'hud.map'),
          row(['X'], 'guide.stop'),
          row(['L'], 'set.lang'),
          row(['Esc'], 'act.close'),
        ),
        h('ul', { class: 'help only-touch' },
          h('li', {}, t('help.touchMove')),
          h('li', {}, t('help.touchLook')),
          h('li', {}, t('help.touchTake')),
        ),
        h('p', { class: 'dim small' }, t('demo.payNote')),
      ],
    };
  }

  private viewCheckout() {
    const lang = getLang();
    const s = this.cart.summary();
    const list = h('ul', { class: 'till-lines' });
    const totals = this.totals(s);
    totals.classList.add('pending');
    const pay = h('button', { class: 'btn primary', disabled: true, onclick: () => this.pay(s) }, t('pay.do'));
    const methods = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('pay.method') }, ...PAY.map((m) =>
      h('button', { class: 'seg-btn', role: 'radio', 'aria-checked': String(this.payMethod === m), onclick: (e: Event) => {
        this.payMethod = m;
        (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-checked', String(PAY[i] === m)));
      } }, t(`pay.${m}`))));
    // Scanning animation: lines appear one by one with a beep.
    let i = 0;
    clearInterval(this.scanTimer);
    this.scanTimer = window.setInterval(() => {
      const l = s.lines[i++];
      if (!l) {
        clearInterval(this.scanTimer);
        totals.classList.remove('pending');
        pay.disabled = false;
        pay.focus();
        return;
      }
      this.sfx.scan();
      list.append(h('li', {},
        h('span', {}, loc(l.product.name)),
        h('span', { class: 'num' }, l.product.unit === 'kg' ? formatKg(l.qty, lang) : `${l.qty} × ${formatSum(l.product.price, lang, false)}`),
        h('span', { class: 'num' }, formatSum(l.total, lang, false)),
      ));
      list.scrollTop = list.scrollHeight;
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 30 : 180);
    return {
      title: t('pay.title'),
      body: [h('p', { class: 'dim small' }, t('pay.scanning')), list, totals, h('div', { class: 'row' }, h('span', {}, t('pay.method')), methods), h('p', { class: 'dim small' }, t('pay.demoNote'))],
      foot: [h('button', { class: 'btn ghost', onclick: () => this.close() }, t('act.cancel')), pay],
    };
  }

  private pay(s: CartSummary) {
    this.receipt = { summary: s, method: t(`pay.${this.payMethod}`), no: String(Math.floor(100000 + Math.random() * 900000)), date: new Date() };
    this.sfx.paid();
    this.announce(t('sr.paid', { sum: formatSum(s.total, getLang()) }));
    this.open('receipt');
  }

  private viewReceipt() {
    const r = this.receipt!;
    const lang = getLang();
    const W = 34;
    const pad = (a: string, b: string) => {
      const left = a.length + b.length >= W ? a.slice(0, W - b.length - 2) + '…' : a;
      return left + ' '.repeat(Math.max(1, W - left.length - b.length)) + b;
    };
    const lines: string[] = [];
    const center = (s: string) => ' '.repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s;
    lines.push(center('HAVAS'), center(t('receipt.demo')), '-'.repeat(W));
    lines.push(pad(`${t('receipt.no')} ${r.no}`, r.date.toLocaleString(lang === 'en' ? 'en-GB' : lang === 'ru' ? 'ru-RU' : 'uz-UZ', { dateStyle: 'short', timeStyle: 'short' })));
    lines.push('-'.repeat(W));
    for (const l of r.summary.lines) {
      lines.push(loc(l.product.name).slice(0, W));
      const q = l.product.unit === 'kg' ? `${formatKg(l.qty, lang)} × ${formatSum(l.product.price, lang, false)}` : `${l.qty} × ${formatSum(l.product.price, lang, false)}`;
      lines.push(pad(`  ${q}`, formatSum(l.total + l.saved, lang, false)));
      if (l.saved) lines.push(pad(`  ${l.free ? '1+1' : t('receipt.discount')}`, `-${formatSum(l.saved, lang, false)}`));
    }
    lines.push('-'.repeat(W));
    if (r.summary.saved) lines.push(pad(t('cart.saved'), formatSum(r.summary.saved, lang, false)));
    lines.push(pad(t('cart.total').toUpperCase(), formatSum(r.summary.total, lang, false)));
    lines.push(pad(t('receipt.vat'), formatSum(r.summary.vat, lang, false)));
    lines.push(pad(t('pay.method'), r.method));
    lines.push('-'.repeat(W), center(t('receipt.thanks')), center(t('receipt.notReal')));
    return {
      title: t('receipt.title'),
      body: [h('pre', { class: 'receipt', 'aria-label': t('receipt.title') }, lines.join('\n'))],
      foot: [h('button', { class: 'btn primary', autofocus: true, onclick: () => {
        this.cart.clear();
        this.host.checkoutDone();
        this.close();
        this.toast(t('toast.thanks'));
      } }, t('receipt.new'))],
    };
  }

  private viewWeigh() {
    const { p, onOk } = this.weighFor!;
    const lang = getLang();
    const kg = h('input', { type: 'range', min: '0.1', max: '3', step: '0.05', value: '1', 'aria-label': t('weigh.weight') }) as HTMLInputElement;
    const out = h('output', { class: 'weigh-out num' });
    const upd = () => (out.textContent = `${formatKg(Number(kg.value), lang)} = ${formatSum(Math.round(p.price * Number(kg.value)), lang)}`);
    kg.addEventListener('input', upd);
    upd();
    return {
      title: t('weigh.title'),
      body: [h('div', { class: 'result-card' }, ...this.productCard(p)), h('p', { class: 'dim small' }, t('weigh.hint')), kg, out],
      foot: [
        h('button', { class: 'btn ghost', onclick: () => this.close() }, t('act.cancel')),
        h('button', { class: 'btn primary', autofocus: true, onclick: () => {
          const v = Number(kg.value);
          this.close();
          onOk(v);
        } }, t('weigh.ok')),
      ],
    };
  }

  // ───────────────────────── Keyboard ─────────────────────────

  private onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const inField = (e.target as HTMLElement).closest?.('input[type=search],input[type=text],textarea');
    if (this.panel) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
        return;
      }
      if (e.key === 'Tab') this.trapFocus(e);
      if (inField) return;
      if ((e.code === 'KeyB' && this.panel === 'cart') || (e.code === 'KeyM' && this.panel === 'map') || (e.code === 'KeyH' && this.panel === 'help')) {
        e.preventDefault();
        this.close();
      }
      return;
    }
    if (inField || $('#boot').offsetParent !== null) return;
    const map: Record<string, () => void> = {
      KeyB: () => this.open('cart'),
      KeyF: () => this.open('search'),
      Slash: () => this.open('search'),
      KeyM: () => this.host.mode === '3d' && this.open('map'),
      KeyH: () => this.open('help'),
      Comma: () => this.open('settings'),
      KeyX: () => this.host.stopGuide(),
      KeyL: () => this.setLang(LANGS[(LANGS.indexOf(getLang()) + 1) % LANGS.length]),
    };
    const f = map[e.code];
    if (f) {
      e.preventDefault();
      f();
    }
  }

  private trapFocus(e: KeyboardEvent) {
    const items = [...this.root.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, a[href], [tabindex="0"]')];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
