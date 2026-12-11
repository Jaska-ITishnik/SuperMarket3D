import './styles.css';
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Cart, MAX_PCS } from './core/cart';
import { SPEC, fixtureAABB, standSpot } from './core/fixtures';
import { applyDom, loc, setDict, setLang, t } from './core/i18n';
import { NavGrid } from './core/pathfind';
import { placeProducts } from './core/placement';
import { formatKg, formatSum } from './core/pricing';
import { Search } from './core/search';
import { beginLoadGuard, endLoadGuard, loadSettings, lowerQuality, saveSettings, type Settings } from './core/settings';
import { LANGS, type Catalog, type Lang, type Layout, type Product } from './core/types';
import { mountCatalog2d } from './catalog2d/catalog2d';
import { Guide } from './game/guide';
import { Input } from './game/input';
import { Picker } from './game/pick';
import { Player } from './game/player';
import { Sfx } from './game/sfx';
import { buildFixtures } from './render/fixtures';
import { buildHall } from './render/hall';
import { buildLabelAtlas, buildTagAtlas, type Atlas } from './render/labels';
import { ProductField, buildTags } from './render/products';
import { QUALITY, createRenderer, watchWebGPU } from './render/renderer';
import { $ } from './ui/dom';
import { UI, type GuideRequest, type UIHost } from './ui/ui';

const params = new URLSearchParams(location.search);
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

function stage(key: string, pct: number) {
  $('#boot-stage').textContent = t(key);
  $('#boot-bar').style.setProperty('--p', `${pct}%`);
  $('#boot-progress').setAttribute('aria-valuenow', String(pct));
}

async function getJSON<T>(path: string): Promise<T> {
  const r = await fetch(new URL(path, document.baseURI));
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

function makeThumbs(atlas: Atlas) {
  return (pi: number) => {
    const c = document.createElement('canvas');
    const s = Math.round(64 * Math.min(2, devicePixelRatio));
    c.width = c.height = s;
    const [x, y, w, hh] = atlas.rect(pi);
    c.getContext('2d')!.drawImage(atlas.canvas, x, y, w, hh, 0, 0, s, s);
    c.setAttribute('aria-hidden', 'true');
    return c;
  };
}

function showError(err: unknown) {
  console.error(err);
  $('#boot').hidden = true;
  const box = $('#error');
  box.hidden = false;
  $('#error-detail').textContent = err instanceof Error ? err.message : String(err);
}

async function boot() {
  document.body.classList.toggle('is-touch', matchMedia('(pointer: coarse)').matches);
  const settings = loadSettings();
  const [catalog, layout, dict] = await Promise.all([
    getJSON<Catalog>('data/catalog.json'),
    getJSON<Layout>('data/layout.json'),
    getJSON<Record<string, [string, string, string]>>('data/i18n.json'),
  ]);
  setDict(dict);
  setLang(settings.lang);
  applyDom();
  document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lang === settings.lang));
    b.onclick = () => {
      settings.lang = b.dataset.lang as Lang;
      saveSettings(settings);
      setLang(settings.lang);
      document.querySelectorAll('[data-lang]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.lang === settings.lang)));
    };
  });

  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const cart = new Cart(byId, localStorage);
  const search = new Search(catalog);
  const sfx = new Sfx();
  sfx.enabled = settings.sound;

  const want2d = params.get('mode') === '2d';
  const labelPx = want2d ? 128 : QUALITY[settings.quality].label;
  const labels = buildLabelAtlas(catalog.products, labelPx);
  const thumb = makeThumbs(labels);

  if (want2d) {
    start2d(catalog, layout, cart, search, settings, sfx, thumb);
    return;
  }
  try {
    await start3d(catalog, layout, cart, search, settings, sfx, labels, thumb);
  } catch (err) {
    endLoadGuard();
    showError(err);
  }
}

function start2d(catalog: Catalog, layout: Layout, cart: Cart, search: Search, settings: Settings, sfx: Sfx, thumb: (pi: number) => HTMLCanvasElement) {
  document.body.classList.add('mode-2d');
  $('#boot').hidden = true;
  $('#hud').hidden = false;
  const host: UIHost = {
    mode: '2d',
    thumb,
    guideTo: () => false,
    stopGuide: () => {},
    nearCheckout: () => true,
    pause: () => {},
    returned: () => {},
    checkoutDone: () => {},
    mapState: () => null,
    langChanged: () => setLang(settings.lang),
    settingsChanged: (s) => {
      saveSettings(s);
      sfx.enabled = s.sound;
    },
  };
  const ui = new UI(catalog, layout, cart, search, settings, sfx, host);
  const root = $('#c2');
  root.hidden = false;
  mountCatalog2d(root, catalog, thumb, (p) => ui.addFrom2d(p));
}

async function start3d(
  catalog: Catalog, layout: Layout, cart: Cart, search: Search, settings: Settings, sfx: Sfx,
  labels: Atlas, thumb: (pi: number) => HTMLCanvasElement,
) {
  beginLoadGuard(settings);
  const canvas = $<HTMLCanvasElement>('#view');

  stage('boot.gpu', 12);
  await nextFrame();
  const { renderer, backend } = await createRenderer(canvas, settings.quality, params.get('renderer') === 'webgl');
  let reloading = false;
  const reload = () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  };
  renderer.onDeviceLost = () => {
    // GPU reset or out of memory: come back one quality step lower; the cart is in localStorage.
    settings.quality = lowerQuality(settings.quality);
    saveSettings(settings);
    reload();
  };
  if (backend === 'WebGPU') watchWebGPU(reload);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd9d3c7);
  const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 80);

  stage('boot.shelves', 28);
  await nextFrame();
  const hall = buildHall(layout, catalog);
  scene.add(hall.group, buildFixtures(layout.fixtures));
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcabfae, 1.5));
  const sun = new THREE.DirectionalLight(0xfff6e8, 1.1);
  sun.position.set(6, 10, 3);
  scene.add(sun, new THREE.AmbientLight(0xffffff, 0.25));
  if (QUALITY[settings.quality].env) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.55;
    } catch (e) {
      console.warn('environment map skipped', e);
    }
  }

  stage('boot.labels', 45);
  await nextFrame();
  const labelTex = new THREE.CanvasTexture(labels.canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = settings.quality === 'low' ? 1 : 8;
  const tagAtlas = buildTagAtlas(catalog.products, QUALITY[settings.quality].label);
  const tagTex = new THREE.CanvasTexture(tagAtlas.canvas);
  tagTex.colorSpace = THREE.SRGBColorSpace;
  tagTex.anisotropy = labelTex.anisotropy;

  stage('boot.products', 62);
  await nextFrame();
  const placement = placeProducts(layout, catalog);
  const field = new ProductField(catalog, placement, labels, labelTex);
  scene.add(field.group, buildTags(placement, tagAtlas, tagTex));

  const boxes = layout.fixtures.map(fixtureAABB);
  const nav = new NavGrid(layout.hall, boxes);
  const guide = new Guide(nav);
  const picker = new Picker(field, catalog);
  scene.add(guide.group, picker.outline);
  const player = new Player(layout.spawn);
  player.apply(camera, false);

  stage('boot.compile', 82);
  await nextFrame();
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);

  // ── wiring ──
  let playing = false;
  const checkouts = layout.fixtures.filter((f) => f.type === 'checkout');
  const nearCheckout = () =>
    checkouts.some((f) => {
      const b = fixtureAABB(f);
      const dx = Math.max(b.minX - player.x, 0, player.x - b.maxX);
      const dz = Math.max(b.minZ - player.z, 0, player.z - b.maxZ);
      return Math.hypot(dx, dz) < 1.3;
    });
  const pidx = new Map(catalog.products.map((p, i) => [p.id, i]));

  const host: UIHost = {
    mode: '3d',
    thumb,
    guideTo: (req) => guideTo(req),
    stopGuide: () => {
      guide.clear();
      ui.setGuide(null);
    },
    nearCheckout,
    pause: (paused) => {
      input.setEnabled(!paused && playing);
      if (!paused && playing) input.lock();
    },
    returned: (id, qty) => {
      for (let k = 0; k < qty; k++) field.putBack(pidx.get(id)!);
    },
    checkoutDone: () => {
      field.restock();
      guide.clear();
      ui.setGuide(null);
    },
    mapState: () => ({ x: player.x, z: player.z, yaw: player.yaw, path: guide.path }),
    langChanged: () => {
      setLang(settings.lang);
      hall.relabel();
    },
    settingsChanged: (s, reload) => {
      saveSettings(s);
      sfx.enabled = s.sound;
      if (reload) location.reload();
    },
  };
  const ui = new UI(catalog, layout, cart, search, settings, sfx, host);
  const input = new Input(canvas, () => settings.sensitivity, () => take());

  function guideTo(req: GuideRequest): boolean {
    let target: { x: number; z: number; label: string } | null = null;
    if (req.kind === 'product') {
      const s = placement.spots.get(req.id);
      if (s) target = { x: s.x, z: s.z, label: loc(byIdOf(req.id).name) };
    } else if (req.kind === 'cat') {
      const p = catalog.products.find((x) => x.cat === req.id && placement.spots.has(x.id));
      const s = p && placement.spots.get(p.id);
      if (s) target = { x: s.x, z: s.z, label: loc(catalog.cats[req.id].name) };
    } else {
      const best = checkouts
        .map((f) => standSpot(f, 1, 0, SPEC.checkout.d / 2 + 0.2))
        .sort((a, b) => Math.hypot(a[0] - player.x, a[1] - player.z) - Math.hypot(b[0] - player.x, b[1] - player.z))[0];
      if (best) target = { x: best[0], z: best[1], label: t('map.checkout') };
    }
    if (!target || !guide.set(target, [player.x, player.z])) {
      ui.toast(t('guide.noPath'));
      return false;
    }
    ui.setGuide(guide.distance, target.label);
    ui.toast(t('guide.started', { name: target.label }));
    return true;
  }

  function byIdOf(id: string): Product {
    return catalog.products[pidx.get(id)!];
  }

  function take() {
    if (!playing || ui.isOpen) return;
    const hit = picker.hit;
    if (!hit) {
      if (nearCheckout()) ui.open('checkout');
      return;
    }
    const p = catalog.products[hit.pi];
    if (p.unit === 'kg') {
      ui.weigh(p, (kg) => {
        cart.add(p.id, kg);
        field.take(hit.pi, hit.iid);
        sfx.take();
        ui.toast(t('toast.addedKg', { name: loc(p.name), kg: formatKg(kg, settings.lang) }));
        ui.announce(t('sr.added', { name: loc(p.name) }) + ' ' + t('cart.total') + ': ' + formatSum(cart.summary().total, settings.lang));
      });
      return;
    }
    if (cart.qty(p.id) >= MAX_PCS) {
      ui.toast(t('toast.max'));
      return;
    }
    cart.add(p.id);
    field.take(hit.pi, hit.iid);
    sfx.take();
    const free = p.promo?.type === 'bogo' && cart.qty(p.id) % 2 === 0;
    ui.toast(free ? t('toast.free', { name: loc(p.name) }) : t('toast.added', { name: loc(p.name) }));
    ui.announce(t('sr.added', { name: loc(p.name) }) + ' ' + t('cart.total') + ': ' + formatSum(cart.summary().total, settings.lang));
  }

  function putBack() {
    if (!playing || ui.isOpen) return;
    const hit = picker.hit;
    const p = hit && catalog.products[hit.pi];
    if (!p || !cart.qty(p.id)) {
      ui.toast(t('toast.notInCart'));
      return;
    }
    if (p.unit === 'kg') cart.set(p.id, 0);
    else cart.remove(p.id);
    field.putBack(hit.pi);
    sfx.back();
    ui.toast(t('toast.returned', { name: loc(p.name) }));
  }

  addEventListener('keydown', (e) => {
    if (!playing || ui.isOpen || e.repeat) return;
    if (e.code === 'KeyE' || e.code === 'Enter') take();
    if (e.code === 'KeyQ') putBack();
  });
  addEventListener('havas:take', take);
  addEventListener('havas:back', putBack);
  document.addEventListener('pointerlockchange', () => ui.setResumeHint(playing && !ui.isOpen && !input.locked && !input.touch));

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  // ── ready ──
  stage('boot.ready', 100);
  endLoadGuard();
  const enter = $<HTMLButtonElement>('#enter');
  enter.disabled = false;
  enter.focus();
  $('#boot-backend').textContent = `${backend} · ${t(`q.${settings.quality}`)} · ${field.instanceCount.toLocaleString()} ${t('boot.items')}`;
  enter.onclick = () => {
    $('#boot').hidden = true;
    $('#hud').hidden = false;
    playing = true;
    sfx.unlock();
    input.setEnabled(true);
    input.lock();
    canvas.focus();
    ui.toast(t(input.touch ? 'hint.startTouch' : 'hint.start'));
  };

  let last = performance.now();
  let pickT = 0;
  let lastStep = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (playing && !ui.isOpen) {
      player.update(dt, input, boxes, layout.hall);
      player.apply(camera, settings.bob);
      const step = Math.floor(player.stepPhase() / Math.PI);
      if (step !== lastStep && player.speed > 0.6) sfx.step();
      lastStep = step;
      pickT -= dt;
      if (pickT <= 0) {
        pickT = 1 / 15;
        const hit = picker.update(camera);
        ui.setTarget(hit ? catalog.products[hit.pi] : null);
        ui.setPrompt(!hit && nearCheckout() ? t(input.touch ? 'prompt.checkoutTouch' : 'prompt.checkout') : null);
      }
      if (guide.update(dt, [player.x, player.z]) === 'arrived') {
        ui.setGuide(null);
        ui.toast(t('guide.arrived'));
      } else if (guide.target) ui.setGuide(guide.distance, guide.target.label);
    }
    renderer.render(scene, camera);
  });

  // Debug/test handle (no secrets): lets automated checks drive the shopper.
  (window as unknown as Record<string, unknown>).__havas = { player, cart, field, guide, ui, picker, camera, backend, LANGS };
}

boot().catch(showError);
