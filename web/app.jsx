    const { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue, useLayoutEffect, startTransition } = React;

    // google translate rewrites text nodes under react — these guards stop the removeChild / insertBefore white screen
    (function () {
      const P = Node.prototype, rm = P.removeChild, ins = P.insertBefore, rep = P.replaceChild;
      P.removeChild = function (c) { return c.parentNode !== this ? c : rm.apply(this, arguments); };
      P.insertBefore = function (n, r) { return r && r.parentNode !== this ? n : ins.apply(this, arguments); };
      P.replaceChild = function (n, o) { return o && o.parentNode !== this ? o : rep.apply(this, arguments); };
    })();

    // guarded storage — private mode / blocked storage must never throw mid-render
    const ls = {
      get: (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
      set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} },
      json: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } },
    };

    const APP = { name: 'Video Studio', version: '1.0.0', contact: 'wa.me/923435347417' };
    const LOGO_URL = 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiGXxCe0WNNedmFqSWeF761f7Kshhc-NP5ChRQKz9fr97cO8VaarvD0KlCwqHojJVBWv-RAxfOqMI5rD4H78KnARyOc6QgwL1nRRFWf5xNQ1d9F9HfAoLPPGlTyP0GwNl4n-INMEsWLQ4Y7zJtz5bOdAnc2ePH9-uCRgshlo6BsS6gJEz6fhrxL-5U5O3sX/s160/channels4_profile.jpg';
    const CHART_JS = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';

    // ============== UI Palette Registry (colors.md — exact hexes, don't freestyle) ==============
    // cols per theme: id | name | primary | secondary | bg | card | accent | onAccent
    const UI_THEMES = [
      // Navy Blue base theme (css-styles.md :root), exact tokens incl. its dark + hover shades
      { id:'Navy',  name:'Navy Blue',            primary:'#001f3f', secondary:'#003366', bg:'#f5f5f5', card:'#FFFFFF', accent:'#0074D9', onAccent:'#FFFFFF', dark:'#001529', hover:'#002a52' },
      // Section 1 — Classic enterprise
      { id:'UI 1',  name:'Enterprise Navy',      primary:'#1E3A5F', secondary:'#4F6D8C', bg:'#F7F9FC', card:'#FFFFFF', accent:'#5B8DEF', onAccent:'#FFFFFF' },
      { id:'UI 2',  name:'Graphite & Cyan',      primary:'#2C313C', secondary:'#49515F', bg:'#F5F7FA', card:'#FFFFFF', accent:'#00B8D9', onAccent:'#FFFFFF' },
      { id:'UI 3',  name:'Forest Executive',     primary:'#234E52', secondary:'#52796F', bg:'#F8FAF8', card:'#FFFFFF', accent:'#84A98C', onAccent:'#FFFFFF' },
      { id:'UI 4',  name:'Walnut & Sand',        primary:'#4E3D32', secondary:'#7B6855', bg:'#FAF7F2', card:'#FFFFFF', accent:'#C49A6C', onAccent:'#FFFFFF' },
      { id:'UI 5',  name:'Emerald Corporate',    primary:'#0F766E', secondary:'#4CAF94', bg:'#F5FBFA', card:'#FFFFFF', accent:'#22C55E', onAccent:'#FFFFFF' },
      { id:'UI 6',  name:'Mocha Executive',      primary:'#5B4636', secondary:'#8B7355', bg:'#FCFAF7', card:'#FFFFFF', accent:'#D4A373', onAccent:'#FFFFFF' },
      { id:'UI 7',  name:'Charcoal & Soft Gold', primary:'#2B2F36', secondary:'#4A4F57', bg:'#F7F7F7', card:'#FFFFFF', accent:'#D4AF37', onAccent:'#222222' },
      // Section 2 — Latest SaaS 2026
      { id:'UIv1', name:'Zinc & Sky',           primary:'#18181B', secondary:'#3F3F46', bg:'#FAFAFA', card:'#FFFFFF', accent:'#0EA5E9', onAccent:'#FFFFFF' },
      { id:'UIv2', name:'Ink & Violet',         primary:'#0F0F12', secondary:'#27272A', bg:'#FAFAFA', card:'#FFFFFF', accent:'#8B5CF6', onAccent:'#FFFFFF' },
      { id:'UIv3', name:'Slate & Rose',         primary:'#1E293B', secondary:'#475569', bg:'#F8FAFC', card:'#FFFFFF', accent:'#F43F5E', onAccent:'#FFFFFF' },
      { id:'UIv4', name:'Stone & Amber',        primary:'#292524', secondary:'#57534E', bg:'#FAFAF9', card:'#FFFFFF', accent:'#F59E0B', onAccent:'#222222' },
      { id:'UIv5', name:'Mineral Teal',         primary:'#134E4A', secondary:'#5F7A78', bg:'#F4F7F6', card:'#FFFFFF', accent:'#2DD4BF', onAccent:'#134E4A' },
      { id:'UIv6', name:'Paper & Copper',       primary:'#3F2E24', secondary:'#6B5344', bg:'#FBF8F4', card:'#FFFFFF', accent:'#C47B4A', onAccent:'#FFFFFF' },
      { id:'UIv7', name:'Obsidian & Mint',      primary:'#111827', secondary:'#374151', bg:'#F9FAFB', card:'#FFFFFF', accent:'#34D399', onAccent:'#111827' },
      { id:'UIv8', name:'Cloud & Indigo Soft',  primary:'#312E81', secondary:'#4C51BF', bg:'#F5F5FF', card:'#FFFFFF', accent:'#818CF8', onAccent:'#FFFFFF' },
      // Section 3 — 2026 Trends
      { id:'UIv9',  name:'Aurora Violet',       primary:'#1A1025', secondary:'#3B2A52', bg:'#FAF8FC', card:'#FFFFFF', accent:'#A78BFA', onAccent:'#1A1025' },
      { id:'UIv10', name:'Midnight Neon',       primary:'#0A0A0F', secondary:'#1C1C28', bg:'#F7F7FB', card:'#FFFFFF', accent:'#22D3EE', onAccent:'#0A0A0F' },
      { id:'UIv11', name:'Soft Coral SaaS',     primary:'#1F2937', secondary:'#4B5563', bg:'#FFF9F7', card:'#FFFFFF', accent:'#FB7185', onAccent:'#FFFFFF' },
      { id:'UIv12', name:'Arctic Frost',        primary:'#0C4A6E', secondary:'#0369A1', bg:'#F0F9FF', card:'#FFFFFF', accent:'#38BDF8', onAccent:'#0C4A6E' },
      { id:'UIv13', name:'Quiet Olive',         primary:'#1C1917', secondary:'#44403C', bg:'#FAFAF5', card:'#FFFFFF', accent:'#A3B18A', onAccent:'#1C1917' },
      { id:'UIv14', name:'Ink & Lime',          primary:'#09090B', secondary:'#27272A', bg:'#FAFAFA', card:'#FFFFFF', accent:'#A3E635', onAccent:'#09090B' },
      { id:'UIv15', name:'Rose Quartz',         primary:'#3F1D2E', secondary:'#6B3A4F', bg:'#FDF8FA', card:'#FFFFFF', accent:'#E879A9', onAccent:'#FFFFFF' },
      { id:'UIv16', name:'Carbon Electric',     primary:'#111827', secondary:'#1F2937', bg:'#F8FAFC', card:'#FFFFFF', accent:'#6366F1', onAccent:'#FFFFFF' },
      { id:'UIv17', name:'Warm Terracotta',     primary:'#292524', secondary:'#57534E', bg:'#FFFBF5', card:'#FFFFFF', accent:'#E07A5F', onAccent:'#FFFFFF' },
      { id:'UIv18', name:'Ocean Deep',          primary:'#0B1D36', secondary:'#1B3A5F', bg:'#F4F8FC', card:'#FFFFFF', accent:'#14B8A6', onAccent:'#0B1D36' },
      // Section 4 — Designer Picks 2026
      { id:'UIv19', name:'Cloud Dancer',        primary:'#141414', secondary:'#2B2F36', bg:'#F0EEE9', card:'#FFFFFF', accent:'#BFD3E7', onAccent:'#141414' },
      { id:'UIv20', name:'Soft Ember Glow',     primary:'#2B1538', secondary:'#5A4B8A', bg:'#EDE7E3', card:'#FFFFFF', accent:'#FF6A3D', onAccent:'#FFFFFF' },
      { id:'UIv21', name:'Mood Mode Cyan',      primary:'#0B0D10', secondary:'#151A21', bg:'#F4F6F8', card:'#FFFFFF', accent:'#40E0FF', onAccent:'#0B0D10' },
      { id:'UIv22', name:'Neon Lime Pop',       primary:'#070A0F', secondary:'#1A1F2E', bg:'#F7F8FA', card:'#FFFFFF', accent:'#B6FF3B', onAccent:'#070A0F' },
      { id:'UIv23', name:'Laser Magenta',       primary:'#0F0A12', secondary:'#2A1A28', bg:'#FDF8FC', card:'#FFFFFF', accent:'#FF3BD4', onAccent:'#FFFFFF' },
      { id:'UIv24', name:'Holo Lilac AI',       primary:'#07070A', secondary:'#1A1528', bg:'#F3F0FF', card:'#FFFFFF', accent:'#B9A7FF', onAccent:'#07070A' },
      { id:'UIv25', name:'Plasma Teal',         primary:'#0A1214', secondary:'#163038', bg:'#F0FFFC', card:'#FFFFFF', accent:'#00F5D4', onAccent:'#0A1214' },
      { id:'UIv26', name:'Eco Digital',         primary:'#101417', secondary:'#316263', bg:'#F5F7F4', card:'#FFFFFF', accent:'#C36A4A', onAccent:'#FFFFFF' },
      { id:'UIv27', name:'Warm Mahogany',       primary:'#221A18', secondary:'#7A2E2A', bg:'#F5EFE7', card:'#FFFFFF', accent:'#C9A46B', onAccent:'#221A18' },
      { id:'UIv28', name:'Fiery Coral Ruby',    primary:'#1A0A0C', secondary:'#4A1520', bg:'#FFF8F7', card:'#FFFFFF', accent:'#FF5A4A', onAccent:'#FFFFFF' },
      { id:'UIv29', name:'Signal Blue Tech',    primary:'#0A0F1A', secondary:'#152040', bg:'#F5F7FF', card:'#FFFFFF', accent:'#3B7BFF', onAccent:'#FFFFFF' },
      { id:'UIv30', name:'Fig & Pear',          primary:'#2D1F24', secondary:'#5C3D45', bg:'#FBF7F2', card:'#FFFFFF', accent:'#A8C256', onAccent:'#2D1F24' },
      // Section 5 — X / SaaS product picks (Stripe/Linear/Vercel-school + warm analytics)
      { id:'UIv31', name:'Fintech Blurple',     primary:'#0A2540', secondary:'#425466', bg:'#F6F9FC', card:'#FFFFFF', accent:'#635BFF', onAccent:'#FFFFFF' },
      { id:'UIv32', name:'Violet Flow',         primary:'#1C1D22', secondary:'#44454D', bg:'#F7F8F8', card:'#FFFFFF', accent:'#5E6AD2', onAccent:'#FFFFFF' },
      { id:'UIv33', name:'Mono Pro',            primary:'#000000', secondary:'#525252', bg:'#FAFAFA', card:'#FFFFFF', accent:'#171717', onAccent:'#FFFFFF' },
      { id:'UIv34', name:'Warm Analytics',      primary:'#7C2D12', secondary:'#9A3412', bg:'#FFF7ED', card:'#FFFFFF', accent:'#F97316', onAccent:'#222222' },
      // Section 6 — brand palettes
      { id:'UIv35', name:'Ember & Teal',        primary:'#075056', secondary:'#233038', bg:'#FDF6E3', card:'#FFFFFF', accent:'#FF5B04', onAccent:'#233038' },
      // Section 7 - trust & security (checkout / payments / anything money-touching)
      { id:'UItrust', name:'Trust & Security',  primary:'#0F172A', secondary:'#1E293B', bg:'#F8FAFC', card:'#FFFFFF', accent:'#2563EB', onAccent:'#FFFFFF' }
    ];
    // picker filter buckets - derived from id so a new palette needs no extra field
    const THEME_SECTIONS = [['all','All'],['classic','Classic'],['saas','SaaS 2026'],['trend','Trends'],['designer','Designer'],['product','Product'],['brand','Brand'],['trust','Trust']];
    const themeSec = (id) => id === 'UItrust' ? 'trust' : id === 'Navy' || id.indexOf('UI ') === 0 ? 'classic'
      : ((n) => n <= 8 ? 'saas' : n <= 18 ? 'trend' : n <= 30 ? 'designer' : n <= 34 ? 'product' : 'brand')(+id.slice(3));
    const UI_STYLES = [['classic', 'Classic', 'fa-building-columns', 'Dark heads and the solid sidebar colour'], ['soft', 'Soft', 'fa-feather', 'Sidebar tint everywhere, white hairline panels']];
    const UI_SHAPES = [['squared', 'Squared', 'fa-square', 'Tight 4px corners'], ['rounded', 'Rounded', 'fa-circle', 'Soft 10–14px corners'], ['glass', 'Glass', 'fa-droplet', 'Frosted panels over a tinted backdrop']];
    const UI_SIDEBARS = [['navy', 'Navy', 'fa-moon', 'Dark navy, whatever the palette'], ['theme', 'Theme', 'fa-palette', 'The palette’s primary colour'], ['light', 'Light', 'fa-sun', 'A light panel that follows the page']];
    const UI_GLASS = [['frosted', 'Frosted', 'fa-snowflake', 'Milky pane, soft blur'], ['clear', 'Clear', 'fa-droplet', 'Almost see-through, light-catching rim'], ['blur', 'Blur', 'fa-circle-half-stroke', 'Deep saturated blur, colour melts']];
    const UI_SBDESIGNS = [['standard', 'Standard', 'fa-table-columns', 'Flat rail + panel'], ['floating', 'Floating', 'fa-clone', 'Two rounded cards, pill rows'], ['minimal', 'Minimal', 'fa-bars-staggered', 'One soft panel, plain rows — sets the Minimal table']];
    const UI_TABLES = [['card', 'Card', 'fa-square', 'Tables sit in a card'], ['plain', 'Plain', 'fa-border-none', 'No box — the table sits on the page']];
    const UI_TBSTYLES = [['standard', 'Standard', 'fa-table', 'Coloured head'], ['clean', 'Clean', 'fa-table-list', 'Light grey head, hairline rows'], ['minimal', 'Minimal', 'fa-grip-lines', 'Tinted head, pill status tabs']];
    const UI_KPIS = [['standard', 'Standard', 'fa-square-poll-vertical', 'Colour box, big icon, More info band'], ['clean', 'Clean', 'fa-chart-simple', 'Soft grey tile, small icon square']];
    // extra look fields: [key, <html> attr, options, default, title, icon]; glass only shows while shape = glass
    const LOOK_EXTRA = [['glass', 'data-glass', UI_GLASS, 'frosted', 'Glass effect', 'fa-snowflake'], ['sbdesign', 'data-sbd', UI_SBDESIGNS, 'standard', 'Sidebar design', 'fa-table-columns'],
      ['tables', 'data-tbl', UI_TABLES, 'card', 'Table container', 'fa-border-all'], ['tbstyle', 'data-tbs', UI_TBSTYLES, 'standard', 'Table design', 'fa-table'], ['kpi', 'data-kpi', UI_KPIS, 'standard', 'KPI design', 'fa-gauge']];
    const SB_PAIRS = { minimal: 'minimal' };   // sidebar design -> the table design it brings along
    const pairPick = (L, p) => { if (!('sbdesign' in p) || 'tbstyle' in p) return p;     // picking a paired sidebar sets its table; leaving it resets a still-paired table
      const to = SB_PAIRS[p.sbdesign], was = SB_PAIRS[L.sbdesign];
      return to ? { ...p, tbstyle: to } : was && L.tbstyle === was ? { ...p, tbstyle: 'standard' } : p; };
    const lookEq = (a, b) => a.id === b.id && a.style === b.style && a.shape === b.shape && a.sidebar === b.sidebar && LOOK_EXTRA.every(([k]) => a[k] === b[k]);

    // ============== Look engine — palette + style + shape, user pick over the site default, field by field ==============
    const findTheme = (id) => UI_THEMES.find((t) => t.id === id) || null;
    const hexRgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(', '); };
    const lum = (h) => hexRgb(h).split(', ').reduce((s, c, i) => s + [.299, .587, .114][i] * c, 0) / 255;
    // palette -> css vars (accent drives buttons/active, primary drives classic chrome); bg/card stay with light/dark mode
    const themeVars = (t) => ({ '--navy-primary': t.primary, '--navy-dark': t.dark || t.primary, '--navy-light': t.secondary, '--navy-hover': t.hover || t.secondary, '--navy-accent': t.accent,
      '--navy-primary-rgb': hexRgb(t.primary), '--navy-light-rgb': hexRgb(t.secondary), '--navy-accent-rgb': hexRgb(t.accent), '--on-accent': t.onAccent });
    const LOOK_KEYS = Object.keys(themeVars(UI_THEMES[0]));
    const SITE = window.__APP_LOOK__ || {};
    const parseLook = (raw) => { try { const o = typeof raw === 'string' ? JSON.parse(raw || 'null') : raw; return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
    const customTheme = (c) => ({ primary: c.p, secondary: c.s, accent: c.a, onAccent: lum(c.a) > .6 ? '#111827' : '#FFFFFF' });
    const lookVars = (id, c) => themeVars(id === 'custom' && c ? customTheme(c) : findTheme(id) || findTheme(SITE.id) || findTheme('UIv28'));
    // pick = what the user chose ({themeId, custom, style, shape}); a missing field follows the site default
    const resolveLook = (pick) => { const u = parseLook(pick), id = u.themeId || SITE.id || 'UIv28';
      const L = { id, custom: u.custom || null, style: u.style || SITE.style || 'soft', shape: u.shape || SITE.shape || 'rounded', sidebar: u.sidebar || SITE.sidebar || 'theme', vars: lookVars(id, u.custom) };
      LOOK_EXTRA.forEach(([k, , opts, def]) => { const v = u[k] || SITE[k]; L[k] = opts.some((o) => o[0] === v) ? v : def; });
      return L; };
    const _look = { subs: new Set(), key: '' };
    const applyLook = (L, quiet) => {
      const r = document.documentElement;
      LOOK_KEYS.forEach((k) => r.style.setProperty(k, L.vars[k]));
      r.setAttribute('data-ui', L.style); r.setAttribute('data-shape', L.shape); r.setAttribute('data-sb', L.sidebar);
      LOOK_EXTRA.forEach(([k, a, , def]) => r.setAttribute(a, L[k] || def));
      if (quiet) return;                                                           // hover preview: charts keep the saved look
      _look.key = L.id + L.style + L.shape + L.sidebar + LOOK_EXTRA.map(([k]) => L[k]).join('') + r.className; _look.subs.forEach((cb) => cb());   // charts re-read the tokens
    };
    const cacheLook = (L) => ls.set('app_look', JSON.stringify({ vars: L.vars, style: L.style, shape: L.shape, sidebar: L.sidebar, ...Object.fromEntries(LOOK_EXTRA.map(([k]) => [k, L[k]])) }));   // pre-paint bootstrap reads this
    // click = soft cross-fade (one GPU snapshot, not a transition on every element); reduced motion / old browsers = instant
    const fadeLook = (L) => (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(() => applyLook(L)) : applyLook(L));
    // quick picks save once, 0.8 s after the last click; tab hidden / logout / Save look = right away
    const _lsave = { t: 0, cc: null };
    const flushLook = () => { clearTimeout(_lsave.t); if (_lsave.cc === null) return; const cc = _lsave.cc; _lsave.cc = null;
      gsRunBg('updateUserSettings', { customColors: cc }).then((r) => r && !r.success && toastErr(r)).catch(toastErr); };
    const saveLookSoon = (cc) => { _lsave.cc = cc; clearTimeout(_lsave.t); _lsave.t = setTimeout(flushLook, 800); };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushLook());
    // last palettes picked, newest first
    const recentPals = () => (ls.get('app_recent_pal', '') || '').split(',').filter((id) => findTheme(id));
    const pushRecentPal = (id) => findTheme(id) && ls.set('app_recent_pal', [id, ...recentPals().filter((x) => x !== id)].slice(0, 8).join(','));
    const SW_BG = Object.fromEntries(UI_THEMES.map((t) => [t.id, { background: 'linear-gradient(135deg,' + t.primary + ' 50%,' + t.accent + ' 50%)' }]));   // built once
    // signed out = the owner's look (doGet injects it, the owner's session keeps it current), else the site default
    const LOGIN = { v: window.__APP_LOGIN__ || null };
    const lookSig = (L) => (L ? LOOK_KEYS.map((k) => (L.vars || {})[k]).join() + L.style + L.shape + (L.glass || '') : '');
    const loginLook = () => { const L = resolveLook(''), o = LOGIN.v;
      return o ? { ...L, id: 'login', style: o.style || L.style, shape: o.shape || L.shape, glass: o.glass || L.glass, vars: { ...L.vars, ...o.vars } } : L; };

    // every form-group label points at its control (screen readers, click-to-focus) — one pass per frame of DOM changes
    (() => {
      let n = 0, due = false;
      const link = () => { due = false; document.querySelectorAll('.form-group > label:not([for])').forEach((l) => {
        const c = l.parentElement.querySelector('input:not([type=hidden]):not([type=checkbox]), textarea, select');
        if (!c) return l.setAttribute('for', '');                                    // button groups have no control
        if (!c.id) c.id = 'fg' + (++n);
        l.htmlFor = c.id; }); };
      new MutationObserver(() => { if (!due) { due = true; requestAnimationFrame(link); } }).observe(document.body, { childList: true, subtree: true });
    })();

    // ============== Searchable dropdown (replaces every plain <select>) ==============
    const DropdownItem = React.memo(function DropdownItem({ option, selected, onSelect, multi }) {
      return <div className={'searchable-dropdown-item' + (selected && !multi ? ' selected' : '')} role="option" aria-selected={!!selected} onClick={() => onSelect(option)}>
        {multi && <input type="checkbox" readOnly checked={selected} tabIndex={-1} />}{option.label}</div>;
    });
    // one engine for single + multi; bare = no label wrapper (header filters)
    function SearchableDropdown({ options, value, onChange, placeholder = 'Select...', label, icon, required = false, disabled = false, bare, multi }) {
      const [isOpen, setIsOpen] = useState(false);
      const [search, setSearch] = useState('');
      const ref = useRef(null);
      const sel = multi ? new Set(value || []) : null;
      const shown = multi ? (sel.size ? sel.size + ' selected' : '') : (options.find((o) => o.value === value) || {}).label || '';
      const optIdx = useMemo(() => options.map((o) => ({ o, k: String(o.label).toLowerCase() })), [options]);   // decorate once
      const dq = useDeferredValue(search).toLowerCase();
      const filtered = useMemo(() => optIdx.filter((x) => x.k.indexOf(dq) !== -1).map((x) => x.o), [optIdx, dq]);
      useClickAway(ref, () => { setIsOpen(false); setSearch(''); }, isOpen);
      const pick = useCallback((o) => {
        if (multi) return onChange(sel.has(o.value) ? [...sel].filter((v) => v !== o.value) : [...sel, o.value]);
        onChange(o.value); setIsOpen(false); setSearch('');
      }, [onChange, value]);
      const box = (
        <div className="searchable-dropdown" ref={ref}>
          <input type="text" className="searchable-dropdown-input" placeholder={placeholder} disabled={disabled} aria-label={label || placeholder} role="combobox" aria-expanded={isOpen} aria-autocomplete="list"
            value={isOpen ? search : shown} required={required && !value}
            onChange={(e) => { setSearch(e.target.value); if (!isOpen) setIsOpen(true); }}
            onClick={() => { if (disabled) return; setIsOpen(!isOpen); if (!isOpen) setSearch(''); }}
            onKeyDown={(e) => { if (e.key === 'Escape') setIsOpen(false); if (e.key === 'Enter' && isOpen && filtered[0]) { e.preventDefault(); pick(filtered[0]); } }} />
          <span className={'searchable-dropdown-arrow' + (isOpen ? ' open' : '')}><i className="fas fa-chevron-down"></i></span>
          {isOpen && !disabled && (
            <div className="searchable-dropdown-list notranslate" role="listbox" aria-multiselectable={multi || undefined}>
              {!multi && !required && <div className={'searchable-dropdown-item' + (!value ? ' selected' : '')} role="option" aria-selected={!value} onClick={() => pick({ value: '' })}>{placeholder}</div>}
              {filtered.length ? filtered.map((o) => <DropdownItem key={o.value} option={o} multi={multi} selected={multi ? sel.has(o.value) : value === o.value} onSelect={pick} />)
                : <div className="searchable-dropdown-item no-results" role="option" aria-disabled="true">No results found</div>}
            </div>
          )}
        </div>
      );
      return bare ? box : <div className="form-group">{label && <label><i className={icon || 'fas fa-list'}></i> {label}{required && ' *'}</label>}{box}</div>;
    }
    const SearchableMultiSelect = (p) => <SearchableDropdown {...p} multi />;

    // ============== Motion & Feedback (overlay = writes, top bar = reads) ==============
    // re-render on a module store ping (overlay, top bar, header bridges)
    const useStore = (subs) => {
      const [, force] = useState(0);
      useEffect(() => { const cb = () => force((n) => n + 1); subs.add(cb); return () => subs.delete(cb); }, [subs]);
    };
    // shared dropdown behaviour — bound only while open: a closed menu costs zero listeners
    function useClickAway(ref, onAway, active = true) {
      const cb = useRef(onAway); cb.current = onAway;
      useEffect(() => {
        if (!active) return;
        const h = (e) => { if (ref.current && !ref.current.contains(e.target)) cb.current(); };
        const k = (e) => { if (e.key === 'Escape') cb.current(); };
        document.addEventListener('pointerdown', h); document.addEventListener('keydown', k);
        return () => { document.removeEventListener('pointerdown', h); document.removeEventListener('keydown', k); };
      }, [active]);
    }
    const useMedia = (q) => {
      const [m, setM] = useState(() => matchMedia(q).matches);
      useEffect(() => { const mq = matchMedia(q), f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, [q]);
      return m;
    };

    // write feedback: counted busy store -> ONE branded overlay
    const _busy = { n: 0, verb: '', note: '', subs: new Set() };
    const busyPing = () => _busy.subs.forEach((cb) => cb());
    const busyOn = (verb) => { _busy.n++; _busy.verb = verb || 'Working…'; _busy.note = ''; busyPing(); };
    const busyOff = () => { _busy.n = Math.max(0, _busy.n - 1); if (!_busy.n) _busy.verb = _busy.note = ''; busyPing(); };
    const busyNote = (t) => { _busy.note = t || ''; busyPing(); };
    const busyRun = (verb, p) => { busyOn(verb); return Promise.resolve(p).finally(busyOff); };
    window.rsOverlay = (verb) => { busyOn(verb); return busyOff; };   // rsPop.loading() hands a dialog over to the write overlay
    // verb off the endpoint name — a new write endpoint gets feedback for free
    const WRITE_VERBS = [[/^bulkImport/, 'Importing…'], [/^(delete|remove|revoke)/, 'Removing…'], [/^(run|start)/, 'Starting…'], [/^stop/, 'Stopping…'], [/^upload/, 'Uploading…'],
      [/^(make|fill)/, 'Generating…'], [/^test/, 'Checking…'], [/^youtube/, 'Connecting…'], [/^preview/, 'Building preview…'], [/^(save|add|create|change)/, 'Saving…'], [/^(update|set)/, 'Updating…']];
    const verbOf = (fn) => { const h = WRITE_VERBS.find((v) => v[0].test(fn)); return h ? h[1] : ''; };

    function ProcessingOverlay() {
      useStore(_busy.subs);
      useEffect(() => {                                                      // swallow ESC while a write is in flight
        const esc = (e) => { if (_busy.n && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } };
        document.addEventListener('keydown', esc, true);
        return () => document.removeEventListener('keydown', esc, true);
      }, []);
      if (!_busy.n) return null;
      return (
        <div className="proc-ov" role="status" aria-live="polite" aria-busy="true" onClick={(e) => e.stopPropagation()}>
          <div className="proc-card"><img src={LOGO_URL} alt="" /><div className="proc-bar"><i></i></div><span>{_busy.verb}</span>{_busy.note && <small>{_busy.note}</small>}</div>
        </div>
      );
    }
    // read feedback: thin top bar off the SWR in-flight map (prefetch + polls stay quiet)
    const _bar = { subs: new Set() };
    const barPing = () => _bar.subs.forEach((cb) => cb());
    function GlobalLoadingBar() {
      useStore(_bar.subs);
      return [..._swr.inflight.keys()].some((k) => !_swr.quiet.has(k)) ? <div className="top-loadbar"><span></span></div> : null;
    }
    // spin the clicked control for the life of a call — row actions report themselves, not the header
    const spinIcon = (el) => {
      const i = el && el.querySelector('i'); if (!i) return () => {};
      const cls = i.className; el.disabled = true; i.className = 'fas fa-spinner fa-spin';
      return () => { try { i.className = cls; el.disabled = false; } catch (e) {} };
    };
    // ==================== POPUPS — themed dialog + corner toasts ====================
    // rsPop(o) | rsPop(title, text, icon) -> Promise {isConfirmed, isDenied, isDismissed, value, dismiss}. one dialog at a time, toasts stack.
    // o: title, text, html, icon (success|error|warning|info|question), input (text|number|email|tel|date|password|textarea|select), inputValue, inputPlaceholder,
    //    inputLabel, inputOptions, inputAttributes, inputValidator, preConfirm, showConfirmButton, showCancelButton, showDenyButton,
    //    confirmButtonText, cancelButtonText, denyButtonText, danger, focusCancel, allowOutsideClick, allowEscapeKey, width, timer, didOpen,
    //    help {title, steps[], acts[{label, href, icon, fn, arg}]} -> "how to fix it" steps + buttons that go there. toast:true -> corner toast
    var rsPop = (function () {
        var ICO = { success: 'fa-check', error: 'fa-xmark', warning: 'fa-exclamation', info: 'fa-info', question: 'fa-question' },
            cur = null, busy = null, tray = null, seq = 0;

        function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
        function node(tag, cls, html) { var e = document.createElement(tag); e.className = cls || ''; if (html != null) e.innerHTML = html; return e; }
        function rich(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }   // **bold** in server text, rest escaped
        function ico(k) { return '<span class="rs-pop-ico"><i class="fas ' + (ICO[k] || ICO.info) + '"></i></span>'; }
        function fa(i) { return '<i class="' + esc(/\s/.test(i || '') ? i : 'fas ' + (i || 'fa-arrow-right')) + '"></i> '; }
        // button text: a leading icon tag is kept, the words are escaped (some labels carry a client name)
        function lbl(s) { var m = /^(<i class="[\w -]+"><\/i>)\s*([\s\S]*)$/.exec(String(s)); return m ? m[1] + ' ' + esc(m[2]) : esc(s); }
        function settle(r) { return Object.assign({ isConfirmed: false, isDenied: false, isDismissed: false, value: undefined }, r); }

        function toast(o) {
            if (!tray) { tray = node('div', 'rs-toasts'); tray.setAttribute('aria-live', 'polite'); document.body.appendChild(tray); }
            var t = node('div', 'rs-toast rs-pop-' + (ICO[o.icon] ? o.icon : 'info'), ico(o.icon) + '<div><b>' + esc(o.title || o.text || '') + '</b>' + (o.title && o.text ? '<p>' + esc(o.text) + '</p>' : '') + '</div>');
            t.setAttribute('role', o.icon === 'error' ? 'alert' : 'status');
            tray.appendChild(t);
            return new Promise(function (res) {
                var gone = function () { if (t._out) return; t._out = 1; t.classList.add('out'); setTimeout(function () { t.remove(); }, 200); res(settle({ isDismissed: true, dismiss: 'timer' })); };
                setTimeout(gone, o.timer || 2600);
                t.onclick = gone;
            });
        }

        function teardown(c, now) {
            document.removeEventListener('keydown', c.key, true);
            document.body.classList.remove('rs-pop-open');
            if (now) return c.wrap.remove();
            c.wrap.classList.add('out');
            setTimeout(function () { c.wrap.remove(); }, 160);
            if (c.back && c.back.isConnected && c.back.focus) try { c.back.focus({ preventScroll: true }); } catch (e) {}
        }
        function close(r) { if (!cur) return; var c = cur; cur = null; teardown(c); c.res(settle(r)); }
        function stopBusy() { if (!busy) return; var b = busy; busy = null; b.done(); b.res(settle({ isDismissed: true })); }

        // a "please wait" popup turns into the branded write overlay — one signal per write
        function loading() {
            var c = cur;
            if (!c) return;
            if (!window.rsOverlay) { c.pop.classList.add('rs-pop-busy'); return; }   // no overlay on this page -> bar inside the dialog
            cur = null; teardown(c, true);
            busy = { done: rsOverlay(c.title || 'Working…'), res: c.res };
        }
        function invalid(m) {
            if (!cur) return;
            cur.bad = !!m;
            cur.msg.hidden = !m;
            cur.msg.innerHTML = m ? '<i class="fas fa-circle-exclamation"></i> ' + esc(m) : '';
            if (cur.inp) { cur.inp.setAttribute('aria-invalid', m ? 'true' : 'false'); if (m) cur.inp.focus(); }
        }

        function open(o) {
            stopBusy();
            // a timed popup with nothing to answer is a toast
            if (o.toast || (o.timer && o.showConfirmButton === false && !o.showCancelButton && !o.input && !o.html)) return toast(o);
            var was = null;
            if (cur) { was = cur; cur = null; teardown(was, true); was.res(settle({ isDismissed: true })); }   // a new popup replaces the open one at once
            return new Promise(function (res) {
                var id = 'rsp' + (++seq), acts = (o.help && o.help.acts) || [], steps = (o.help && o.help.steps) || [],
                    wrap = node('div', 'rs-pop-wrap'), pop = node('div', 'rs-pop' + (ICO[o.icon] ? ' rs-pop-' + o.icon : '')), inp = null, c;
                pop.setAttribute('role', o.icon === 'error' || o.icon === 'warning' ? 'alertdialog' : 'dialog');
                pop.setAttribute('aria-modal', 'true');
                pop.setAttribute('aria-labelledby', id + 't');
                if (o.text) pop.setAttribute('aria-describedby', id + 'd');
                if (o.width) pop.style.maxWidth = typeof o.width === 'number' ? o.width + 'px' : o.width;
                pop.innerHTML = (o.allowEscapeKey === false || (o.allowOutsideClick === false && o.showConfirmButton === false && !o.showCancelButton) ? '' : '<button type="button" class="rs-pop-x" aria-label="Close"><i class="fas fa-xmark"></i></button>')
                    + '<div class="rs-pop-head">' + (ICO[o.icon] ? ico(o.icon) : '') + '<div class="rs-pop-hd"><h3 class="rs-pop-title" id="' + id + 't">' + esc(o.title || '') + '</h3>'
                    + (o.text ? '<p class="rs-pop-text" id="' + id + 'd">' + rich(o.text) + '</p>' : '') + '</div></div>'
                    + '<div class="rs-pop-body"></div><div class="rs-pop-msg" role="alert" hidden></div><div class="rs-pop-foot"></div><div class="rs-pop-wait"><i></i></div>';
                var body = pop.querySelector('.rs-pop-body'), foot = pop.querySelector('.rs-pop-foot');

                if (o.html != null && o.html !== '') o.html instanceof Node ? body.appendChild(o.html) : body.insertAdjacentHTML('beforeend', String(o.html));
                if (o.input) {
                    var f = node('div', 'rs-pop-field'), ops = o.inputOptions || {}, t = o.input;
                    inp = document.createElement(t === 'select' || t === 'textarea' ? t : 'input');
                    if (t === 'select') inp.innerHTML = (o.inputPlaceholder ? '<option value="">' + esc(o.inputPlaceholder) + '</option>' : '')
                        + Object.keys(ops).map(function (k) { return '<option value="' + esc(k) + '">' + esc(ops[k]) + '</option>'; }).join('');
                    else if (t === 'textarea') inp.rows = 4;
                    else inp.type = t;
                    inp.className = 'rs-pop-input';
                    inp.id = id + 'i';
                    if (o.inputPlaceholder && t !== 'select') inp.placeholder = o.inputPlaceholder;
                    Object.keys(o.inputAttributes || {}).forEach(function (k) { inp.setAttribute(k, o.inputAttributes[k]); });
                    if (o.inputValue != null) inp.value = o.inputValue;
                    if (o.inputLabel) f.appendChild(node('label', 'rs-pop-label', esc(o.inputLabel))).htmlFor = inp.id;
                    f.appendChild(inp);
                    body.appendChild(f);
                }
                if (steps.length) body.insertAdjacentHTML('beforeend', '<div class="rs-pop-help"><div class="rs-pop-help-h"><i class="fas fa-route"></i> ' + esc(o.help.title || 'How to fix it') + '</div><ol>'
                    + steps.map(function (s) { return '<li>' + rich(s) + '</li>'; }).join('') + '</ol></div>');

                var btn = function (cls, html, fn) { var b = node('button', 'btn ' + cls, html); b.type = 'button'; b.onclick = fn; foot.appendChild(b); return b; };
                acts.forEach(function (a, i) {   // first = the main way out. fn runs a function this page has, else href goes there
                    var k = i ? 'rs-pop-alt' : 'btn-primary', h = fa(a.icon) + esc(a.label);
                    if (a.fn && /^\w+$/.test(a.fn) && typeof window[a.fn] === 'function') btn(k, h, function () { close({ isDismissed: true, dismiss: 'act' }); window[a.fn](a.arg); });
                    else if (a.href && !/^\s*javascript:/i.test(a.href)) {
                        var l = node('a', 'btn ' + k, h);
                        l.href = a.href;
                        l.onclick = function (e) {   // same page, other tab -> just switch the tab (pages listen to hashchange)
                            close({ isDismissed: true, dismiss: 'act' });
                            if (l.pathname === location.pathname && l.search === location.search) { e.preventDefault(); if (l.hash !== location.hash) location.hash = l.hash; }
                        };
                        foot.appendChild(l);
                    }
                });
                var ways = foot.childElementCount,   // help buttons on screen -> OK reads "Close" and steps back
                    cancel = o.showCancelButton ? btn('rs-pop-ghost', lbl(o.cancelButtonText || 'Cancel'), function () { close({ isDismissed: true, dismiss: 'cancel' }); }) : null;
                if (o.showDenyButton) btn('rs-pop-alt', lbl(o.denyButtonText || 'No'), function () { close({ isDenied: true, value: false }); });
                var ok = o.showConfirmButton === false ? null : btn(o.danger ? 'btn-danger' : ways && !cancel ? 'rs-pop-ghost rs-pop-close' : 'btn-primary',
                    lbl(o.confirmButtonText || (ways ? 'Close' : 'OK')), confirm);

                function confirm() {
                    if (c.wait || cur !== c) return;
                    var v = inp ? inp.value : true;
                    invalid('');
                    c.wait = true;
                    Promise.resolve(inp && o.inputValidator ? o.inputValidator(v) : null)
                        .then(function (err) {
                            if (err) return invalid(err);
                            return Promise.resolve(o.preConfirm ? o.preConfirm(v) : undefined).then(function (pv) {
                                if (pv !== false && !c.bad) close({ isConfirmed: true, value: pv === undefined ? v : pv });
                            });
                        })
                        .catch(function (e) { invalid((e && e.message) || 'Something went wrong'); })
                        .finally(function () { c.wait = false; });
                }
                function trap(e) {
                    var f = [].filter.call(pop.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'),
                        function (x) { return x.offsetParent !== null && x.tabIndex > -1; });
                    if (!f.length) return;
                    var a = f[0], z = f[f.length - 1], at = document.activeElement;
                    if (!pop.contains(at) || (e.shiftKey ? at === a : at === z)) { e.preventDefault(); (e.shiftKey && pop.contains(at) ? z : a).focus(); }
                }

                c = { wrap: wrap, pop: pop, inp: inp, msg: pop.querySelector('.rs-pop-msg'), res: res, title: o.title, back: (was && was.back) || document.activeElement, bad: false };
                c.key = function (e) {
                    if (cur !== c || document.querySelector('.sd-panel, .searchable-dropdown-list')) return;   // an open dropdown handles its own keys
                    var free = !pop.classList.contains('rs-pop-busy');
                    if (e.key === 'Escape' && free && o.allowEscapeKey !== false) { e.preventDefault(); e.stopPropagation(); close({ isDismissed: true, dismiss: 'esc' }); }
                    else if (e.key === 'Enter' && inp && e.target === inp && inp.tagName === 'INPUT') { e.preventDefault(); e.stopPropagation(); confirm(); }
                    else if (e.key === 'Tab') trap(e);
                };
                var x = pop.querySelector('.rs-pop-x');
                if (x) x.onclick = function () { close({ isDismissed: true, dismiss: 'close' }); };
                wrap.addEventListener('mousedown', function (e) { c.down = e.target === wrap; });
                wrap.addEventListener('click', function (e) {
                    if (e.target === wrap && c.down && o.allowOutsideClick !== false && !pop.classList.contains('rs-pop-busy')) close({ isDismissed: true, dismiss: 'backdrop' });
                });

                wrap.appendChild(pop);
                document.body.appendChild(wrap);
                document.body.classList.add('rs-pop-open');
                cur = c;
                document.addEventListener('keydown', c.key, true);
                if (inp && o.input === 'select' && window.rsSelect) rsSelect(inp);   // searchable, like every other picker
                var first = inp ? (o.input === 'select' && inp.parentNode.querySelector('.sd-trigger')) || inp : (o.focusCancel && cancel) || (ways && ok) || foot.querySelector('.btn-primary, .btn-danger') || ok || x;
                if (first) try { first.focus({ preventScroll: true }); } catch (e) {}
                if (o.didOpen) o.didOpen(pop);
                if (o.timer) setTimeout(function () { if (cur === c) close({ isDismissed: true, dismiss: 'timer' }); }, o.timer);
            });
        }

        var api = function (a, b, c) { return open(a && typeof a === 'object' ? a : { title: a, text: b, icon: c }); };
        api.toast = function (title, icon, text) { return toast({ title: title, icon: icon || 'info', text: text }); };
        api.confirm = function (o) {
            return open(Object.assign({ icon: o.danger ? 'warning' : 'question', showCancelButton: true, confirmButtonText: o.yes || 'Yes', cancelButtonText: o.no || 'Cancel', focusCancel: !!o.danger }, o))
                .then(function (r) { return r.isConfirmed; });
        };
        api.ask = function (o) {   // one field -> value, or null when dismissed
            return open(Object.assign({ icon: 'question', input: o.type || 'text', inputLabel: o.label, inputValue: o.value, inputPlaceholder: o.placeholder, inputOptions: o.options,
                inputValidator: o.validate, showCancelButton: true, confirmButtonText: o.yes || 'Save' }, o)).then(function (r) { return r.isConfirmed ? r.value : null; });
        };
        api.close = function () { stopBusy(); close({ isDismissed: true }); };
        api.loading = loading;
        api.invalid = invalid;
        api.isOpen = function () { return !!(cur || busy); };
        return api;
    })();

    // refused replies can carry help {title, steps, acts}; a popup showing that same message picks it up (for call sites that only have the string)
    var rsLastHelp = null;
    function rsKeepHelp(j) { if (j && j.help && j.message) rsLastHelp = { m: j.message, h: j.help }; return j; }   // call it on every API reply (rsApi / gsCall)
    function rsHelpFor(msg) { return rsLastHelp && msg && rsLastHelp.m === msg ? rsLastHelp.h : null; }

    function rsOk(msg) { rsPop({ toast: true, icon: 'success', title: msg, timer: 2200 }); }
    // msg = text or the api reply itself; help comes from the reply when the server sent one
    function rsErr(msg, title, help) {
        if (msg && typeof msg === 'object') { help = msg.help; msg = msg.message; }
        return rsPop({ icon: 'error', title: title || 'Not saved', text: msg || 'Something went wrong', help: help || rsHelpFor(msg) });
    }
    function rsAsk(title, text, yes, danger) { return rsPop.confirm({ title: title, text: text || '', yes: yes || 'Yes', danger: !!danger }); }
    // <a onclick="return rsConfirmLink(event, this, 'Reset?', 'There is no undo.', 'Reset')"> — asks in the popup, then follows the link
    function rsConfirmLink(e, a, title, text, yes) {
        if (e) e.preventDefault();
        rsAsk(title, text || '', yes || 'Continue', true).then(function (y) { if (y) location.href = a.href; });
        return false;
    }

    const toastOk = (msg, title) => rsPop({ toast: true, icon: 'success', title: title || 'Done', text: msg, timer: 1600 });
    // an expired session already raised its own dialog — never stack a second one. a refusal's help steps ride along
    const toastErr = (e) => e && e.code === 'AUTH' ? null : rsErr(e && (e.message || e.msg) ? { message: e.message || e.msg, help: e.help } : { message: 'Something went wrong' }, 'Error');
    const confirmIt = (title, text, ok, danger) => rsPop.confirm({ title, text, yes: ok || 'Yes', danger: !!danger });

    // ============== Server calls ==============
    // session token rides as arg 0 except on login; AUTH ends the session in ONE place; a reply carrying nav updates the badges for free
    const OPEN_FNS = new Set(['authenticateUser']);
    const _auth = { tok: '', user: '', onExpire: null, onRemoteOut: null, onRemoteIn: null };
    const onReply = (fn, r) => {
      if (r && r.code === 'AUTH' && _auth.tok && _auth.onExpire) _auth.onExpire();
      const nav = (swrData('nav:counts') || {}).nav;
      if (r && r.nav && fn !== 'getNavCounts' && JSON.stringify(r.nav) !== JSON.stringify(nav)) swrMutate('nav:counts', { success: true, nav: r.nav }, false);
      return rsKeepHelp(r);
    };
    const gsCall = (fn, args) => fetch('/api/' + fn, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: OPEN_FNS.has(fn) ? args : [_auth.tok, ...args] }) })
      .then((res) => { if (!res.ok && res.status !== 404) throw new Error('Server error ' + res.status); return res.json(); }).then((r) => onReply(fn, r));
    // reads asked within the same 10 ms ride ONE request
    const BATCHABLE = new Set(['getBoot', 'getNavCounts', 'getDashboardStats', 'getVideos', 'getQueue', 'getIdeas', 'getLogs', 'getSettings']);
    const _rq = { list: [], t: 0 };
    const flushReads = () => {
      const list = _rq.list.splice(0); _rq.t = 0;
      if (list.length === 1) return gsCall(list[0].fn, list[0].args).then(list[0].ok, list[0].bad);
      gsCall('batch', [list.map((c) => [c.fn, c.args])])
        .then((r) => list.forEach((c, i) => c.ok(r && r.success ? onReply(c.fn, r.out[i]) : r)), (e) => list.forEach((c) => c.bad(e)));
    };
    const gsRead = (fn, args) => (!BATCHABLE.has(fn) ? gsCall(fn, args || []) : new Promise((ok, bad) => {
      _rq.list.push({ fn, args: args || [], ok, bad }); if (!_rq.t) _rq.t = setTimeout(flushReads, 10); }));
    const rd = (fn, ...args) => () => gsRead(fn, args);
    const gsRun = (fn, ...args) => { const v = verbOf(fn); if (!v) return gsRead(fn, args);
      return busyRun(v, gsCall(fn, args).then((r) => { if (r && r.success) swrAfterWrite(fn); return r; })); };
    const gsRunBg = (fn, ...args) => gsCall(fn, args).then((r) => { if (r && r.success) swrAfterWrite(fn); return r; });
    const _swr = { data: new Map(), subs: new Map(), inflight: new Map(), fetchers: new Map(), quiet: new Set(), focus: new Map(), seq: {}, n: 0, user: '' };
    const swrNotify = (key) => { const s = _swr.subs.get(key); if (s) s.forEach((cb) => cb()); };
    const swrLive = (key) => { const s = _swr.subs.get(key); return !!(s && s.size); };
    // what survives a reload: small, per-user payloads + their stamps (never logs, never secrets) — painted stale, revalidated on mount
    const PERSIST = /^(dash:stats|nav:counts|videos:all|queue:all)$/;
    const saveKey = () => 'swr3_' + _swr.user;
    let _saveT = 0;
    const swrSave = () => { clearTimeout(_saveT); _saveT = setTimeout(() => {
      if (!_swr.user) return;
      const o = {}; _swr.data.forEach((e, k) => { if (PERSIST.test(k) && e.err == null && e.data && e.data.success) o[k] = [e.data, e.v || '']; });
      const s = JSON.stringify(o); ls.set(saveKey(), s.length < 250000 ? s : null); }, 800); };
    const swrHydrate = (u) => { _swr.user = u || ''; if (!u) return; ls.set('swr_' + u, null);   // drop the v2 copy (no stamps)
      const o = ls.json(saveKey(), {}); Object.keys(o).forEach((k) => { if (!_swr.data.has(k)) _swr.data.set(k, { data: o[k][0], v: o[k][1], err: null, ts: 0 }); }); };
    // cross-tab: what one tab learns every tab knows (fresh answers, local writes); signing in / out follows in every tab
    const _bc = window.BroadcastChannel ? new BroadcastChannel('rs-swr') : null;
    const swrPut = (key, e, fromTab) => {
      _swr.data.set(key, e); swrNotify(key); if (PERSIST.test(key)) swrSave();
      if (!fromTab && _bc && _swr.user && e.err == null && e.data !== undefined) _bc.postMessage({ u: _swr.user, key, e });
    };
    if (_bc) _bc.onmessage = ({ data: m }) => {
      if (m && m.in) return !_auth.tok && _auth.onRemoteIn && _auth.onRemoteIn(m.in);   // the session rides in the message: storage may not have synced to this tab yet
      if (!m || m.u !== _swr.user) return;
      if (m.out) return m.tok === _auth.tok && _auth.onRemoteOut && _auth.onRemoteOut();   // only the session it was about — a late echo never kills a new sign-in
      const cur = _swr.data.get(m.key); if (cur && cur.ts > m.e.ts) return;   // ours is newer
      _swr.seq[m.key] = ++_swr.n; _swr.inflight.delete(m.key); _swr.quiet.delete(m.key); barPing();   // beats our own fetch in flight
      swrPut(m.key, m.e, true);
    };

    // dedupeMs 0 = forced: never hand back an older in-flight fetch; the newest request always wins
    const swrRevalidate = (key, fetcher, dedupeMs = 2000, quiet, retried) => {
      if (!key || !fetcher) return Promise.resolve();
      const force = dedupeMs === 0, cur = _swr.data.get(key);
      if (!force && _swr.inflight.has(key)) return _swr.inflight.get(key);
      if (!force && cur && cur.err == null && Date.now() - cur.ts < dedupeMs) return Promise.resolve(cur.data);
      const seq = _swr.seq[key] = ++_swr.n;
      quiet ? _swr.quiet.add(key) : _swr.quiet.delete(key);
      const settle = (r, err) => {
        if (_swr.seq[key] !== seq) return r;                              // superseded — drop the stale answer
        _swr.inflight.delete(key); _swr.quiet.delete(key); barPing();
        const now = _swr.data.get(key);
        if (err && !retried && swrLive(key)) { setTimeout(() => swrRevalidate(key, _swr.fetchers.get(key) || fetcher, 0, quiet, true), 1500); return; }   // one quiet retry
        if (r && r.same) { if (now) { now.ts = Date.now(); now.err = null; } return now && now.data; }   // unchanged on the server: keep what is on screen
        swrPut(key, err ? { ...(now || {}), err, ts: Date.now() } : { data: r, v: (r && r.v) || '', err: null, ts: Date.now() });
        return r;
      };
      const p = Promise.resolve().then(() => fetcher(cur && cur.err == null ? cur.v : '')).then((d) => settle(d), (e) => settle(undefined, e));
      _swr.inflight.set(key, p); barPing();
      return p;
    };
    // mutate(key): revalidate · mutate(key, data|fn, false): set cache, no refetch (a local patch no longer matches a server stamp)
    const swrMutate = (key, data, revalidate = true) => {
      if (data !== undefined) {
        const e = _swr.data.get(key) || {}, v = typeof data === 'function' ? data(e.data) : data;
        _swr.seq[key] = ++_swr.n; _swr.inflight.delete(key); barPing();   // a local write beats any fetch in flight
        if (v === undefined) _swr.data.delete(key); else swrPut(key, { data: v, v: '', err: null, ts: Date.now() });
      }
      const f = _swr.fetchers.get(key);
      if (!revalidate || !f) return Promise.resolve();
      if (!swrLive(key)) { if (data === undefined) _swr.data.delete(key); return Promise.resolve(); }   // nobody watching -> drop, next mount fetches
      return swrRevalidate(key, f, 0);
    };
    const swrSeed = (key, data, v) => swrPut(key, { data, v: v || '', err: null, ts: Date.now() });   // a reply that already holds this key's data (login / boot)
    // optimistic write: patch the cache now, put the snapshot back if the server says no
    const swrOptimistic = (key, patch, call) => {
      const snap = (_swr.data.get(key) || {}).data; swrMutate(key, patch, false);
      const undo = (r) => { swrMutate(key, snap, false); toastErr(r); return r; };
      return call().then((r) => (r && r.success ? r : undo(r)), undo);
    };
    // write -> the OTHER keys it dirties (views patch their own list in place from the returned row)
    const SWR_DIRT = [
      [/^(?!(updateUserSettings|logout)$)/, ['logs:all']],   // every write except look / logout housekeeping is logged
      [/Video|Queue|^runAutopilotNow$/, ['videos:all', 'dash:stats', 'queue:all', 'nav:counts']],
      [/^(makeIdeas|addQueue)$/, ['ideas:all']],
      [/^(save|test|youtube|makeIntro|makeMcp|revokeMcp)/, ['settings:all', 'dash:stats']],
    ];
    const swrAfterWrite = (fn) => new Set([].concat(...SWR_DIRT.filter(([re]) => re.test(fn)).map(([, k]) => k))).forEach((k) => swrMutate(k));
    // intent prefetch: hovering a menu item warms that page's key, quietly
    const swrPrefetch = (key, fn) => { if (!_swr.fetchers.has(key)) _swr.fetchers.set(key, rd(fn)); return swrRevalidate(key, _swr.fetchers.get(key), 30000, true); };
    // back to the tab / back online: every key on screen older than its focus age revalidates — one batch, mostly {same:1}
    const swrWake = () => { if (document.hidden) return;
      _swr.focus.forEach((age, k) => { const e = _swr.data.get(k); if (swrLive(k) && (!e || Date.now() - e.ts > age)) swrRevalidate(k, _swr.fetchers.get(k), 0, true); }); };
    document.addEventListener('visibilitychange', swrWake); window.addEventListener('online', swrWake);
    // refresh everything on screen (account menu) — live keys refetch in full, the rest drop
    const swrClearAll = () => {
      _swr.data.clear(); _swr.inflight.clear(); _swr.quiet.clear(); _swr.seq = {}; barPing();
      const live = [..._swr.subs.keys()].filter(swrLive);
      [..._swr.fetchers.keys()].forEach((k) => { if (live.indexOf(k) === -1) _swr.fetchers.delete(k); });
      live.forEach(swrNotify);
      return Promise.all(live.map((k) => swrRevalidate(k, _swr.fetchers.get(k), 0)));
    };
    // sign-out: memory + this user's persisted copy; every other tab of this user signs out too
    const swrReset = (fromTab) => {
      if (_swr.user) { ls.set(saveKey(), null); if (!fromTab && _bc) _bc.postMessage({ u: _swr.user, out: 1, tok: _auth.tok }); }
      clearTimeout(_saveT); _swr.user = '';
      [_swr.data, _swr.inflight, _swr.quiet, _swr.fetchers, _swr.focus].forEach((m) => m.clear()); _swr.seq = {}; barPing();
    };

    function useSWR(key, fetcher, opts) {
      opts = opts || {};
      const dedupeMs = opts.dedupeMs != null ? opts.dedupeMs : 2000, iv = opts.refreshInterval || 0;
      const [, force] = useState(0), last = useRef();
      if (key) _swr.fetchers.set(key, fetcher);                            // always the latest closure
      useEffect(() => {
        if (!key) return;
        const cb = () => force((n) => n + 1), f = () => _swr.fetchers.get(key);
        let subs = _swr.subs.get(key); if (!subs) _swr.subs.set(key, (subs = new Set()));
        subs.add(cb);
        if (opts.revalidateOnFocus !== false) _swr.focus.set(key, Math.max(dedupeMs, 30000));
        swrRevalidate(key, f(), dedupeMs, opts.quiet);
        // polls dedupe against each other (one fetch per interval however many views watch) and skip a hidden tab
        const t = iv ? setInterval(() => document.hidden || swrRevalidate(key, f(), iv - 1000, true), iv) : 0;
        return () => { subs.delete(cb); clearInterval(t); if (!subs.size) _swr.focus.delete(key); };
      }, [key]);
      const e = key ? _swr.data.get(key) : null, data = e ? e.data : undefined;
      if (data !== undefined) last.current = data;
      return { data: data === undefined && opts.keep ? last.current : data, error: e ? e.err : null,
        isLoading: !!key && data === undefined && !(e && e.err), mutate: (d, rev) => swrMutate(key, d, rev !== false) };
    }
    const okData = (r) => (r && r.success ? r.data : r ? [] : undefined);   // undefined = still loading
    const swrData = (k) => { const e = _swr.data.get(k); return e && e.data; };
    // badges: one tiny poll shared by sidebar, bell and bottom bar
    const useNav = () => { const { data } = useSWR('nav:counts', rd('getNavCounts'), { refreshInterval: 20000, dedupeMs: 10000, quiet: true }); return (data && data.nav) || {}; };


    // ============== Small helpers ==============
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // avatar initials: demo.admin -> DA, user7 -> U7, saad -> SA
    const initials = (n) => {
      const t = String(n || '?').trim(), p = t.split(/[^A-Za-z0-9]+/).filter(Boolean);
      if (p.length > 1) return (p[0][0] + p[1][0]).toUpperCase();
      const m = t.match(/^([A-Za-z]+)(\d+)$/);
      return (m ? m[1][0] + m[2].slice(-1) : t.slice(0, 2)).toUpperCase();
    };
    const ymd = (d) => { const x = new Date(d); if (isNaN(x)) return ''; x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };   // local day
    const todayYmd = () => ymd(new Date());
    const addDays = (s, n) => ymd(new Date(Date.parse(s + 'T12:00:00') + n * 864e5));
    const fmtD = (d, time) => { const x = new Date(d); return isNaN(x) ? String(d || '') : x.toLocaleString('en-GB', time ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' }); };
    const fmtDate = (d) => (d ? esc(fmtD(d)) : '<span class="tb-na">—</span>');
    const fmtWhen = (d) => (d ? esc(fmtD(d, 1)) : '<span class="tb-na">—</span>');
    const ago = (d) => { const s = (Date.now() - Date.parse(d)) / 1000; return !(s >= 0) ? '' : s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : fmtD(d); };
    // csv parse — RFC 4180 (quoted fields, escaped quotes, embedded newlines)
    function parseCSV(text) {
      const rows = []; let row = [], field = '', inQ = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQ) { if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') inQ = false; else field += c; }
        else if (c === '"') inQ = true;
        else if (c === ',') { row.push(field); field = ''; }
        else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else if (c !== '\r') field += c;
      }
      if (field !== '' || row.length) { row.push(field); rows.push(row); }
      return rows.filter((r) => r.some((v) => v !== ''));
    }
    const download = (name, text, type) => { const url = URL.createObjectURL(new Blob([text], { type: type || 'text/csv' }));
      Object.assign(document.createElement('a'), { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 500); };

    // ============== Header bridges — the active view publishes its buttons (tier 2 right) and portals its filters (tier 2 left) ==============
    const _pgActs = { list: [], subs: new Set() };
    const setPageActions = (list) => { _pgActs.list = list || []; _pgActs.subs.forEach((cb) => cb()); };
    const usePageActions = (list, deps) => useEffect(() => { setPageActions(list); return () => setPageActions([]); }, deps);
    function HeaderPageActions() {
      useStore(_pgActs.subs);
      return _pgActs.list.map((a, i) => (
        <button key={i} type="button" className={'head-btn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : '') + (a.noFab ? ' no-fab' : '')}
          data-tip={a.label} aria-label={a.label} disabled={a.disabled} onClick={(e) => a.onClick(e.currentTarget)}>
          <i className={'fas ' + a.icon}></i><span>{a.label}</span>
        </button>
      ));
    }
    const _hf = { el: null, subs: new Set() };
    const setFilterHost = (el) => { _hf.el = el; _hf.subs.forEach((cb) => cb()); };
    function HeaderFilters({ children }) { useStore(_hf.subs); return _hf.el ? ReactDOM.createPortal(children, _hf.el) : null; }

    // ============== Page registry — drives sidebar, header title + crumbs, routing, prefetch ==============
    const PAGE_META = {
      dashboard: { label: 'Dashboard',        icon: 'fa-chart-line',        grp: 'menu',   pre: ['dash:stats', 'getDashboardStats'] },
      videos:    { label: 'Videos',           icon: 'fa-film',              grp: 'menu',   pre: ['videos:all', 'getVideos'], pill: 'videos' },
      queue:     { label: 'Topic Queue',      icon: 'fa-list-check',        grp: 'menu',   pre: ['queue:all', 'getQueue'] },
      ideas:     { label: 'Idea Finder',      icon: 'fa-lightbulb',         grp: 'menu',   pre: ['ideas:all', 'getIdeas'] },
      logs:      { label: 'Activity Logs',    icon: 'fa-clock-rotate-left', grp: 'system', pre: ['logs:all', 'getLogs'] },
      settings:  { label: 'Settings',         icon: 'fa-gear',              grp: 'system', pre: ['settings:all', 'getSettings'] },
      guide:     { label: 'Help & Guide',     icon: 'fa-book-open',         grp: 'system', always: 1 },
      account:   { label: 'My Account',       icon: 'fa-circle-user',       grp: 'me',     always: 1 },
      ui:        { label: 'UI Customization', icon: 'fa-palette',           grp: 'me',     always: 1 },
      about:     { label: 'About App',        icon: 'fa-circle-info',       grp: 'me',     always: 1 },
    };
    const GROUPS = [['menu', 'Studio'], ['system', 'System']];
    const GRP_LABEL = { system: 'System', me: 'Account' };
    const can = (perms, page, perm) => !!(perms && perms[page] && perms[page][perm || 'v']);
    const canSee = (k, perms) => { const m = PAGE_META[k]; return !!m && !!(m.always || can(perms, k)); };
    const prePairs = (k) => { const p = (PAGE_META[k] || {}).pre || [], out = []; for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]); return out; };
    const prefetchPage = (k) => prePairs(k).forEach(([key, fn]) => swrPrefetch(key, fn));
    // stored session — a cleared or corrupt entry must never throw mid-callback
    const SESSION_KEY = 'userSession', SESSION_MS = 12 * 60 * 60 * 1000;   // matches the server token TTL (12 h)
    const readSession = () => { const s = ls.json(SESSION_KEY); return s && s.token && Date.now() - s.loginTime < SESSION_MS ? s : null; };

    // ============== Shared UI ==============
    const StateCard = ({ icon, tone, title, text, action }) => (
      <div className="data-section state-card"><i className={'fas ' + icon} style={{ color: tone }}></i><h2>{title}</h2>{text && <p>{text}</p>}{action}</div>);
    const NoAccessView = () => <StateCard icon="fa-lock" tone="var(--danger)" title="Access Denied" text="You don't have permission to view this page." />;
    const LoadError = ({ onRetry }) => <StateCard icon="fa-plug-circle-xmark" tone="var(--danger)" title="Could not load this section" text="Check your connection and try again."
      action={<button className="btn btn-primary" onClick={onRetry}><i className="fas fa-rotate-right"></i> Retry</button>} />;
    // one bad render keeps the shell alive instead of blanking the whole app
    class ErrorBoundary extends React.Component {
      constructor(p) { super(p); this.state = { err: null }; }
      static getDerivedStateFromError(err) { return { err }; }
      componentDidCatch(err, info) { console.error(err, info && info.componentStack); }
      render() {
        if (!this.state.err) return this.props.children;
        return <StateCard icon="fa-triangle-exclamation" tone="var(--warning)" title="This section hit an error" text={String(this.state.err.message || this.state.err)}
          action={<button className="btn btn-primary" onClick={() => (this.props.root ? window.rsRemount() : this.setState({ err: null }))}><i className="fas fa-rotate-right"></i> Rebuild view</button>} />;
      }
    }
    const TableSkeleton = ({ rows = 6, columns = 5 }) => (
      <div className="skeleton-table">{[...Array(rows + 1)].map((_, r) => <div key={r} className="skeleton-table-row">{[...Array(columns)].map((_, c) => <div key={c} className="skeleton skeleton-table-cell"></div>)}</div>)}</div>);
    const KpiSkeleton = () => <div className="lte-kpi-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 118 }}></div>)}</div>;
    const Toggle = ({ checked, onChange, label, sub, disabled }) => (
      <label className="toggle-row"><span>{label}{sub && <small>{sub}</small>}</span><input type="checkbox" className="toggle" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></label>);
    function PwdInput(props) {
      const [show, setShow] = useState(false);
      return <div className="pwd-field"><input {...props} type={show ? 'text' : 'password'} /><button type="button" className="pwd-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><i className={'fas ' + (show ? 'fa-eye-slash' : 'fa-eye')}></i></button></div>;
    }

    // upload drop zone — dashed area, picked-file card, wrong type / oversize refused in place
    function DropZone({ accept = 'image/*', maxMb = 3, hint = 'JPG or PNG', preview, busy, onFile }) {
      const [over, setOver] = useState(false), [err, setErr] = useState(''), [pv, setPv] = useState('');
      const take = (f) => {
        if (!f) return;
        if (accept === 'image/*' ? !/^image\//.test(f.type) : !accept.split(',').some((x) => f.name.toLowerCase().endsWith(x.trim()))) return setErr('That file type is not allowed');
        if (f.size > maxMb * 1048576) return setErr('Too large — ' + maxMb + ' MB max');
        setErr(''); if (/^image\//.test(f.type)) setPv(URL.createObjectURL(f)); onFile(f);
      };
      const img = pv || preview;
      return (
        <div className={'rs-drop' + (over ? ' is-over' : '') + (err ? ' is-err' : '') + (busy ? ' is-busy' : '')}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
          <input type="file" accept={accept} aria-label="Upload a file" disabled={busy} onChange={(e) => { take(e.target.files[0]); e.target.value = ''; }} />
          <div className="rs-drop-row">
            <span className="rs-drop-ico">{busy ? <i className="fas fa-spinner fa-spin"></i> : img ? <img src={img} alt="" /> : <i className="fas fa-cloud-arrow-up"></i>}</span>
            <span className="rs-drop-txt"><strong>{busy ? 'Uploading…' : <>Drop a file here or <u>browse</u></>}</strong><small>{hint} · max {maxMb} MB</small></span>
          </div>
          {err && <span className="rs-drop-err"><i className="fas fa-circle-exclamation"></i> {err}</span>}
        </div>
      );
    }

    // demo quick-add: fills a form with set #N (+1 per click, survives reloads) — derived from field names, never a per-page map
    const DEMO_COLORS = ['#0f7b6c', '#6a1b9a', '#c2410c', '#0369a1', '#b91c1c', '#4d7c0f'];
    // clash(out) -> true when a UNIQUE field is already taken: the counter steps past it, so a demo save never collides
    const seedForm = (f, key, entity, lists, clash) => {
      let n = (+ls.get('rsDemoSeq_' + key, 0) || 0) + 1, out;
      do { out = seedOnce(f, n, entity, lists); } while (clash && clash(out) && ++n < 1000);
      ls.set('rsDemoSeq_' + key, String(n));
      return out;
    };
    const seedOnce = (f, n, entity, lists) => {
      const ent = entity.toLowerCase().replace(/\s+/g, ''), out = { ...f };
      Object.keys(f).forEach((k) => {
        const x = k.toLowerCase(), opts = lists && lists[k];
        if (opts && opts.length) out[k] = opts[(n - 1) % opts.length];
        else if (/email/.test(x)) out[k] = ent + n + '@demo.com';
        else if (/pass/.test(x)) out[k] = 'demo' + n + '23';
        else if (/(user)?name$|^key$/.test(x)) out[k] = /key/.test(x) ? entity + ' ' + n : ent + n;
        else if (/label|title/.test(x)) out[k] = entity + ' ' + n;
        else if (/phone|mob/.test(x)) out[k] = '0300' + (1000000 + n);
        else if (/address/.test(x)) out[k] = 'House ' + n + ', Street ' + n + ', Demo City';
        else if (/color/.test(x)) out[k] = DEMO_COLORS[(n - 1) % DEMO_COLORS.length];
      });
      return out;
    };

    // modal shell: centred box, or the split add/edit layout (form left · live preview right · footer bar); phones get a full-screen sheet.
    // portalled to <body>: an animated / frosted page section would otherwise trap position:fixed and the z-index
    function Modal({ icon, title, onClose, onSeed, split, preview, foot, children }) {
      const [pane, setPane] = useState('form'), ref = useRef(null);
      useEffect(() => { const k = (e) => e.key === 'Escape' && !_busy.n && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, []);
      return ReactDOM.createPortal(
        <div className="modal-overlay sheet" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={'modal modal-form' + (split ? ' modal-split' + (pane === 'preview' ? ' show-preview' : '') : '')}>
            <div className="modal-header">
              <h3><i className={'fas ' + icon}></i> {title}</h3>
              <div className="modal-header-tools">
                {onSeed && <button type="button" className="close-btn" onClick={onSeed} title="Fill with demo data" aria-label="Fill with demo data"><i className="fas fa-circle-info"></i></button>}
                <button type="button" className="close-btn" onClick={onClose} aria-label="Close"><i className="fas fa-xmark"></i></button>
              </div>
            </div>
            {split ? <>
              <div className="split-tabs" role="tablist">{[['form', 'fa-pen-to-square', 'Form'], ['preview', 'fa-eye', 'Preview']].map(([k, ic, l]) =>
                <button key={k} type="button" role="tab" aria-selected={pane === k} className={pane === k ? 'on' : ''} onClick={() => setPane(k)}><i className={'fas ' + ic}></i> {l}</button>)}</div>
              <div className="split-body"><div className="split-form">{children}</div><aside className="split-preview" aria-live="polite">{preview}</aside></div>
            </> : <div className="modal-body">{children}</div>}
            {foot && <div className="modal-foot">{foot}</div>}
          </div>
        </div>, document.body);
    }
    const SaveBtn = ({ busy, form, label = 'Save', icon = 'fa-floppy-disk' }) => (
      <button type="submit" form={form} className="btn btn-primary" disabled={busy}><i className={'fas ' + (busy ? 'fa-spinner fa-spin' : icon)}></i> {busy ? 'Saving…' : label}</button>);

    // AdminLTE pieces
    const SmallBox = ({ value, label, icon, color, onMore }) => (
      <div className={'small-box ' + (color || 'bg-navy')}>
        <div className="inner"><h3>{value}</h3><p>{label}</p></div><div className="icon"><i className={'fas ' + icon}></i></div>
        {onMore && <button className="small-box-footer" onClick={onMore}>More info <i className="fas fa-arrow-circle-right"></i></button>}
      </div>);
    const InfoBox = ({ value, label, icon, color }) => (
      <div className="info-box"><span className={'info-box-icon ' + (color || 'bg-info')}><i className={'fas ' + icon}></i></span>
        <span className="info-box-content"><span className="info-box-text">{label}</span><span className="info-box-number">{value}</span></span></div>);
    function LteCard({ title, icon, tools, children }) {
      const [open, setOpen] = useState(true);
      return (
        <div className={'lte-card' + (open ? '' : ' collapsed')}>
          <div className="lte-card-header"><h3 className="lte-card-title"><i className={'fas ' + icon}></i> {title}</h3>
            <div className="lte-card-tools">{tools}<button onClick={() => setOpen(!open)} aria-label={open ? 'Collapse' : 'Expand'}><i className={'fas fa-' + (open ? 'minus' : 'plus')}></i></button></div></div>
          <div className="lte-card-body">{children}</div>
        </div>);
    }
    // chevron pipeline — status tabs with live counts, tones from the theme
    const Pipeline = ({ stages, value, onPick }) => (
      <div className="pipeline-stages" role="tablist">{stages.map((s) => (
        <button key={s.k} type="button" role="tab" aria-selected={value === s.k} className={'pipeline-stage' + (value === s.k ? ' active' : '')} style={{ '--tone': s.tone }} onClick={() => onPick(s.k)}>
          <span className="pipeline-stage-name">{s.label}</span><span className="pipeline-stage-count">{s.n}</span></button>))}</div>);

    // first-run tour — once per user, after login
    const TOUR = [
      ['fa-film', 'Your videos', 'Every documentary lives here. Open one to watch each crew step, read the script, preview it and upload it.'],
      ['fa-list-check', 'Topic queue', 'Line up topics. Autopilot takes the next one on its days and makes the whole video by itself.'],
      ['fa-lightbulb', 'Idea finder', 'The Producer pitches fresh topics for the channel. Add the good ones to the queue with one click.'],
      ['fa-gear', 'Settings first', 'Add the Gemini key and connect YouTube in Settings, then set the budget and the autopilot days.'],
      ['fa-book-open', 'A guide on every page', 'The book icon in the header opens a step-by-step guide for the page you are on. Help & Guide holds all of them.'],
    ];
    function WelcomeTour({ user }) {
      const k = 'ai_tour_' + user, [i, setI] = useState(() => (ls.get(k) ? -1 : 0));
      const done = () => { ls.set(k, '1'); setI(-1); };
      if (i < 0) return null;
      const [ic, t, d] = TOUR[i];
      return (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && done()}>
          <div className="modal tour" role="dialog" aria-modal="true" aria-label="Welcome tour">
            <div className="tour-ico"><i className={'fas ' + ic}></i></div><h3>{t}</h3><p>{d}</p>
            <div className="tour-dots">{TOUR.map((_, n) => <button key={n} className={n === i ? 'on' : ''} onClick={() => setI(n)} aria-label={'Step ' + (n + 1)}></button>)}</div>
            <div className="tour-foot"><button className="btn btn-secondary" onClick={done}><i className="fas fa-forward"></i> Skip</button>
              <button className="btn btn-primary" onClick={() => (i < TOUR.length - 1 ? setI(i + 1) : done())}>{i < TOUR.length - 1 ? <>Next <i className="fas fa-arrow-right"></i></> : <><i className="fas fa-check"></i> Get Started</>}</button></div>
          </div>
        </div>);
    }

    // ============== Filter kit — page header tier 2 (left). phones: search + Filters toggle (badge) on one row, the rest folds ==============
    function HfStrip({ active, children }) {
      const [open, setOpen] = useState(false), kids = React.Children.toArray(children).filter(Boolean);
      return (
        <HeaderFilters><div className={'hf-strip' + (open ? ' hf-open' : '')}>
          {kids[0]}
          {kids.length > 1 && <button type="button" className={'hf-toggle' + (active ? ' has-on' : '')} aria-expanded={open} onClick={() => setOpen(!open)}><i className="fas fa-sliders"></i> Filters {active > 0 && <em>{active}</em>}</button>}
          {kids.slice(1)}
        </div></HeaderFilters>);
    }
    const HfSearch = ({ value, onChange, ph }) => (
      <div className="hf-field"><i className="fas fa-magnifying-glass"></i><input type="search" value={value} placeholder={ph || 'Search…'} aria-label="Search" onChange={(e) => onChange(e.target.value)} /></div>);
    const HfPick = ({ icon, value, onChange, all, options }) => (
      <div className="hf-field"><i className={'fas ' + icon}></i><SearchableDropdown bare options={options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))} value={value} onChange={onChange} placeholder={all} /></div>);
    const SEG = [[0, 'Today'], [6, '7 days'], [29, '30 days']];
    const HfDates = ({ from, to, set }) => {
      const t = todayYmd();
      return <>
        <div className="hf-field"><i className="fas fa-calendar-days"></i><input type="date" value={from} max={to || undefined} aria-label="From" onChange={(e) => set('from', e.target.value)} />
          <span className="hf-sep"><i className="fas fa-arrow-right-long"></i></span><input type="date" value={to} min={from || undefined} aria-label="To" onChange={(e) => set('to', e.target.value)} /></div>
        <div className="hf-seg" role="group" aria-label="Quick ranges">{SEG.map(([d, l]) => <button key={d} type="button" className={from === addDays(t, -d) && to === t ? 'is-on' : ''} onClick={() => { set('from', addDays(t, -d)); set('to', t); }}>{l}</button>)}</div>
      </>;
    };
    const HfClear = ({ onClick }) => <button type="button" className="hf-clear" onClick={onClick} aria-label="Clear filters" title="Clear filters"><i className="fas fa-filter-circle-xmark"></i><span>Clear filters</span></button>;

    // ============== Table kit — Tabulator 6 ==============
    // filter prepared ONCE per change -> a cheap check per row (dates pre-parsed into _ts)
    const prepFilter = (f, exact, text) => ({ f, text, exact: exact.filter(([k]) => f[k]), dated: !!(f.from || f.to),
      lo: f.from ? Date.parse(f.from + 'T00:00:00') : -Infinity, hi: f.to ? Date.parse(f.to + 'T23:59:59') : Infinity, q: (f.search || '').trim().toLowerCase() });
    const rowMatch = (d, p) => p.exact.every(([k, field]) => d[field] === p.f[k]) && (!p.dated || (d._ts >= p.lo && d._ts <= p.hi))
      && (!p.q || p.text.some((k) => String(d[k] == null ? '' : d[k]).toLowerCase().includes(p.q)));
    const withTs = (list, field) => list.map((r) => ({ ...r, _ts: Date.parse(r[field]) }));
    // filter state + deferred prepared args; seed = filters handed over by a jump (dashboard "More info", global search)
    function useListFilters(blank, seed, exact, text) {
      const [f, setFilters] = useState(() => ({ ...blank, ...(seed || {}) }));
      const set = useCallback((k, v) => setFilters((o) => ({ ...o, [k]: v })), []);
      useEffect(() => { if (seed) setFilters({ ...blank, ...seed }); }, [seed]);
      const df = useDeferredValue(f);                                     // typing stays smooth, the table catches up
      const args = useMemo(() => prepFilter(df, exact, text), [df]);
      const active = Object.keys(blank).filter((k) => k !== 'search' && k !== 'to' && (k === 'from' ? f.from || f.to : f[k])).length;
      return { f, set, reset: () => setFilters(blank), args, active, any: active > 0 || !!f.search };
    }
    // frozen tick bar — 'highlight' so a click on a row icon never ticks the row
    const TICK = { formatter: 'rowSelection', titleFormatter: 'rowSelection', titleFormatterParams: { rowRange: 'active' }, headerSort: false, resizable: false, frozen: true,
      headerHozAlign: 'center', hozAlign: 'center', width: 46, download: false, responsive: 0, cellClick: (e, c) => c.getRow().toggleSelect() };
    const tbOpts = (o, tick) => ({ layout: 'fitColumns', responsiveLayout: 'collapse', pagination: 'local', paginationSize: 10, paginationSizeSelector: [10, 25, 50, 100, true],
      paginationCounter: 'rows', movableColumns: true, renderVertical: 'basic', columnDefaults: { vertAlign: 'middle', download: true },
      persistence: { sort: true, page: { size: true } }, ...(tick ? { selectableRows: 'highlight', rowHeader: TICK } : { selectableRows: false }), ...o });
    const emptyMsg = (anyRef, what) => () => anyRef.current
      ? '<span class="tb-empty"><i class="fas fa-filter-circle-xmark"></i> No ' + what + ' match these filters <button type="button" class="tb-link" data-clear>Clear filters</button></span>'
      : '<span class="tb-empty"><i class="fas fa-inbox"></i> No ' + what + ' yet</span>';
    // build ONCE per shape, feed new rows with replaceData; nothing touches it before tableBuilt
    function useTabulator(elRef, rows, shape, build, args) {
      const tRef = useRef(null), aRef = useRef(args), dRef = useRef(rows);
      aRef.current = args; dRef.current = rows;
      useEffect(() => {
        if (!rows || !elRef.current) return;
        const cur = tRef.current;
        if (cur && cur._shape === shape) { if (cur._built) cur.replaceData(rows); return; }
        if (cur) cur.destroy();                                           // perms changed -> columns differ -> rebuild
        const t = build(rows); t._shape = shape;
        t.on('tableBuilt', () => { t._built = true; if (dRef.current !== rows) t.replaceData(dRef.current); t.setFilter(rowMatch, aRef.current); });
        tRef.current = t;
      }, [rows, shape]);
      useEffect(() => { const t = tRef.current; if (t && t._built) { t.deselectRow(); t.setFilter(rowMatch, args); } }, [args]);   // hidden rows never stay ticked
      useEffect(() => () => { if (tRef.current) { try { tRef.current.destroy(); } catch (e) {} tRef.current = null; } }, []);
      return tRef;
    }
    // live shown/total counter + selection count off the table's own events
    const trackCounts = (t, setCounts) => {
      const put = () => setCounts((c) => { const n = { shown: t.getDataCount('active'), total: t.getDataCount(), sel: t.getSelectedRows().length };
        return c.shown === n.shown && c.total === n.total && c.sel === n.sel ? c : n; });
      ['renderComplete', 'rowSelectionChanged', 'dataFiltered'].forEach((ev) => t.on(ev, () => setTimeout(put)));
    };
    // row actions: data-act on the button -> latest handler from a ref (columns never rebuild for a new closure)
    const onAct = (ref) => (e, cell) => { const hit = e.target.closest('[data-act]'); if (hit && !hit.disabled && ref.current[hit.dataset.act]) ref.current[hit.dataset.act](cell.getRow().getData(), hit, cell); };
    const actBtn = (act, icon, label, cls, off) => `<button type="button" class="act ${cls}" data-act="${act}" title="${label}" aria-label="${label}"${off ? ' disabled' : ''}><i class="fas ${icon}"></i></button>`;
    const pill = (v, tone) => `<span class="tb-pill ${tone || ''}"><i></i>${esc(v)}</span>`;
    // inline edit: the CELL shows the busy state, a failure puts the old value back (one cell, one call — no overlay)
    const saveCell = (cell, fn, key, onOk) => {
      const el = cell.getElement();
      el.classList.remove('tb-saved', 'tb-err'); el.classList.add('tb-saving');
      return gsCall(fn, [key, cell.getField(), cell.getValue()])
        .then((r) => { if (!r || !r.success) throw new Error((r && r.message) || 'Save failed'); el.classList.add('tb-saved'); swrAfterWrite(fn); onOk && onOk(r); })
        .catch((e) => { cell.restoreOldValue(); el.classList.add('tb-err');
          rsPop.toast((e && e.message) || 'Could not save', 'error'); })
        .finally(() => { el.classList.remove('tb-saving'); setTimeout(() => el.classList.remove('tb-saved', 'tb-err'), 1200); });
    };
    // min / max header filter (opt-in per column)
    const rangeCol = (type) => ({ headerFilterLiveFilter: false, headerFilterEmptyCheck: (h) => !h || (!h.start && !h.end),
      headerFilter: (cell, onRendered, success) => { const box = document.createElement('span'), mk = (ph) => Object.assign(document.createElement('input'), { type, placeholder: ph });
        const a = mk('From'), b = mk('To'); box.className = 'tb-range';
        [a, b].forEach((x) => { x.addEventListener('change', () => success({ start: a.value, end: b.value })); box.appendChild(x); }); return box; },
      headerFilterFunc: (h, v) => (!h.start || String(v) >= h.start) && (!h.end || String(v).slice(0, h.end.length) <= h.end) });
    // more than 10 data columns -> chip-grouped columns; 10 or fewer -> plain flat columns (tick / media / actions don't count)
    const RS_CHIP_MIN = 10;
    const rsLayout = (flat, groups) => (flat.filter((c) => c.field && !c.noCount).length > RS_CHIP_MIN ? groups : flat);
    const cChip = (icon, label, tone) => `<span class="chip"${tone ? ' style="--c:' + tone + '"' : ''}><i class="fas ${icon}"></i>${label}</span>`;
    const cRow = (chip, value) => `<div class="chip-row">${chip}<span class="val">${value}</span></div>`;
    const cStack = (rows) => '<div class="cell-stack">' + rows.filter(Boolean).join('') + '</div>';

    // bulk bar — always visible, buttons disabled at 0 ticked
    const BulkBar = ({ c, what, note, children }) => (
      <div className="tb-bar">
        {children ? <div className="tb-bulk"><span className="tb-bulk-n"><i className="fas fa-square-check"></i> <b>{c.sel || 0}</b> selected</span>{children}</div>
          : <span className="tb-bulk-n"><i className={'fas ' + (note ? 'fa-clock-rotate-left' : 'fa-table-list')}></i> {note || 'All ' + what}</span>}
        <span className="tb-count">Showing {c.shown} of {c.total} {what}</span>
      </div>);

    // ============== Print & PDF — ONE document model, two renderers (hidden-iframe A4 print + jsPDF) that look the same ==============
    const loadPdf = () => loadJs('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js').then(() => loadJs('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'));
    const printFrame = (html) => new Promise((resolve) => {
      const f = document.createElement('iframe'); f.className = 'print-frame'; f.setAttribute('aria-hidden', 'true'); document.body.appendChild(f);
      const w = f.contentWindow, d = w.document; d.open(); d.write(html); d.close();
      let done = false;
      const go = () => { if (done) return; done = true; try { w.focus(); w.print(); } catch (e) {} setTimeout(() => f.remove(), 1500); resolve(); };
      const wait = [].filter.call(d.images, (i) => !i.complete);
      if (!wait.length) return setTimeout(go, 60);
      let n = wait.length; wait.forEach((i) => { i.onload = i.onerror = () => --n <= 0 && go(); });
      setTimeout(go, 4000);                                               // a dead image never blocks the print
    });
    // doc = { title, cols:[{title, field|get, align, bold}], rows, info:[[k,v]], party:{label,name,lines}, totals:[[k,v]], notes, footNote }
    const rsReport = (function () {
      const pad = (n) => (n < 10 ? '0' : '') + n, stamp = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      const safe = (v) => String(v == null ? '' : v).replace(/→/g, '->').replace(/[^\x00-\xFF·—–…‘’“”•€]/g, '');   // jsPDF core fonts are WinAnsi
      const norm = (doc) => { const n = new Date(); return Object.assign({ number: 'RPT-' + n.getFullYear() + pad(n.getMonth() + 1) + pad(n.getDate()) + '-' + pad(n.getHours()) + pad(n.getMinutes()),
        date: stamp(n), info: [], party: null, totals: [], notes: '', footNote: 'Computer-generated document. No signature or stamp is required.' }, doc); };
      const cell = (c, r, i) => (c.field === '#' ? i + 1 : c.get ? c.get(r) : r[c.field]);
      // footer on every printed page = @page margin boxes (brand | number | Page x of y)
      const CSS = '@page{size:A4;margin:12.7mm 14mm 16mm;@bottom-left{content:"__FL__";font:7pt Helvetica,Arial,sans-serif;color:#666;border-top:.4pt solid #000;vertical-align:top;padding-top:4pt}'
        + '@bottom-center{content:"__FC__";font:7pt Helvetica,Arial,sans-serif;color:#666;border-top:.4pt solid #000;vertical-align:top;padding-top:4pt}'
        + '@bottom-right{content:"Page " counter(page) " of " counter(pages);font:7pt Helvetica,Arial,sans-serif;color:#666;border-top:.4pt solid #000;vertical-align:top;padding-top:4pt}}*{box-sizing:border-box}html,body{margin:0;background:#fff;color:#000;font:9pt/1.25 Helvetica,Arial,sans-serif}'
        + '.rp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16pt}.rp-brand b{display:block;font-size:14pt;letter-spacing:1pt}.rp-brand small,.rp-title small{display:block;font-size:8pt;color:#666}'
        + '.rp-title{text-align:right}.rp-title b{display:block;font-size:16pt;letter-spacing:2pt}.rp-title strong{display:block;font-size:10pt;margin-top:1pt}.rp-rule{border:0;border-top:.6pt solid #000;margin:8pt 0 10pt}'
        + 'table{border-collapse:collapse;width:100%}th,td{border:.5pt solid #000;padding:3pt 5pt;text-align:left;vertical-align:top}th{font-size:8pt;font-weight:700;letter-spacing:.5pt;text-transform:uppercase}'
        + '.rp-boxes{display:flex;gap:8pt;margin-bottom:10pt;align-items:flex-start}.rp-boxes>table{flex:1}.rp-boxes>table.rp-meta{flex:0 0 220pt}.rp-meta th{width:42%;text-transform:none;letter-spacing:0}.rp-meta td{text-align:right;font-size:8pt}'
        + '.rp-table{margin-bottom:8pt}.rp-table thead{display:table-header-group}.rp-table tr{break-inside:avoid}.r{text-align:right}.c{text-align:center}.rp-empty{text-align:center;font-style:italic;color:#555}'
        + '.rp-totals{width:220pt;margin:0 0 8pt auto}.rp-totals td{text-align:right}.rp-totals tr:last-child td{font-weight:700}.rp-notes td{font-size:8pt;white-space:pre-line}'
        + '.rp-foot{text-align:center;font-style:italic;font-size:7pt;color:#666;margin-top:8pt;padding-top:6pt;border-top:.4pt solid #999}';
      const cssStr = (v) => String(v).replace(/[\\"<>]/g, '');   // safe inside a CSS string
      function html(doc0) {
        const doc = norm(doc0), al = (c) => (c.align === 'right' ? ' class="r"' : c.align === 'center' ? ' class="c"' : '');
        const meta = doc.info.length ? '<table class="rp-meta">' + doc.info.map((i) => '<tr><th>' + esc(i[0]) + '</th><td>' + esc(i[1]) + '</td></tr>').join('') + '</table>' : '';
        const party = doc.party ? '<table><tr><th>' + esc(doc.party.label || 'Details') + '</th></tr><tr><td><b>' + esc(doc.party.name) + '</b>' + (doc.party.lines || []).map((l) => '<br><small>' + esc(l) + '</small>').join('') + '</td></tr></table>' : '<span style="flex:1"></span>';
        return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(doc.number) + '</title><style>' + CSS.replace('__FL__', cssStr(APP.name + '  |  ' + APP.contact)).replace('__FC__', cssStr(doc.number)) + '</style></head><body>'
          + '<div class="rp-head"><div class="rp-brand"><b>' + esc(APP.name.toUpperCase()) + '</b><small>' + esc(APP.contact) + '</small></div>'
          + '<div class="rp-title"><b>' + esc(String(doc.title).toUpperCase()) + '</b><strong>' + esc(doc.number) + '</strong><small>' + esc(doc.date) + '</small></div></div><hr class="rp-rule">'
          + (meta || doc.party ? '<div class="rp-boxes">' + party + meta + '</div>' : '')
          + '<table class="rp-table"><thead><tr>' + doc.cols.map((c) => '<th' + al(c) + '>' + esc(c.title) + '</th>').join('') + '</tr></thead><tbody>'
          + (doc.rows.length ? doc.rows.map((r, i) => '<tr>' + doc.cols.map((c) => '<td' + al(c) + '>' + (c.bold ? '<b>' + esc(cell(c, r, i)) + '</b>' : esc(cell(c, r, i))) + '</td>').join('') + '</tr>').join('')
            : '<tr><td class="rp-empty" colspan="' + doc.cols.length + '">No records</td></tr>') + '</tbody></table>'
          + (doc.totals.length ? '<table class="rp-totals">' + doc.totals.map((t) => '<tr><td>' + esc(t[0]) + '</td><td>' + esc(t[1]) + '</td></tr>').join('') + '</table>' : '')
          + (doc.notes ? '<table class="rp-notes"><tr><th>Notes</th></tr><tr><td>' + esc(doc.notes) + '</td></tr></table>' : '')
          + '<div class="rp-foot">' + esc(doc.footNote) + '</div></body></html>';
      }
      function pdf(doc0, file) {
        const doc = norm(doc0);
        return loadPdf().then(() => {
          const J = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' }), W = J.internal.pageSize.getWidth(), H = J.internal.pageSize.getHeight(), M = 40;
          const grid = { theme: 'grid', styles: { font: 'helvetica', fontSize: 9, textColor: 0, lineColor: 0, lineWidth: .5, cellPadding: { top: 3, bottom: 3, left: 5, right: 5 }, fillColor: false },
            headStyles: { fillColor: false, textColor: 0, fontStyle: 'bold', fontSize: 8 }, margin: { left: M, right: M, bottom: 50 } };
          J.setFont('helvetica', 'bold'); J.setFontSize(14); J.text(safe(APP.name.toUpperCase()), M, 50, { charSpace: 1 });
          J.setFont('helvetica', 'normal'); J.setFontSize(8); J.setTextColor(102); J.text(safe(APP.contact), M, 62); J.setTextColor(0);
          J.setFont('helvetica', 'bold'); J.setFontSize(16); const tt = safe(String(doc.title).toUpperCase()); J.text(tt, W - M - J.getTextWidth(tt) - 2 * tt.length, 50, { charSpace: 2 });   // align:right ignores charSpace
          J.setFontSize(10); J.text(safe(doc.number), W - M, 63, { align: 'right' }); J.setFont('helvetica', 'normal'); J.setFontSize(8); J.setTextColor(102); J.text(safe(doc.date), W - M, 74, { align: 'right' }); J.setTextColor(0);
          J.setLineWidth(.6); J.line(M, 84, W - M, 84);
          let y = 96;
          if (doc.info.length) { J.autoTable(Object.assign({}, grid, { startY: y, tableWidth: 220, margin: { left: W - M - 220, right: M }, styles: Object.assign({}, grid.styles, { fontSize: 8 }),
            body: doc.info.map((i) => [safe(i[0]), safe(i[1])]), columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' } } })); y = J.lastAutoTable.finalY + 10; }
          const cs = {}; doc.cols.forEach((c, i) => { cs[i] = { halign: c.align || 'left', fontStyle: c.bold ? 'bold' : 'normal' }; });
          J.autoTable(Object.assign({}, grid, { startY: y, showHead: 'everyPage', head: [doc.cols.map((c) => safe(String(c.title).toUpperCase()))], columnStyles: cs,
            body: doc.rows.length ? doc.rows.map((r, i) => doc.cols.map((c) => safe(cell(c, r, i)))) : [[{ content: 'No records', colSpan: doc.cols.length, styles: { halign: 'center', fontStyle: 'italic' } }]],
            didParseCell: (d) => { const c = doc.cols[d.column.index]; if (d.section === 'head' && c && c.align) d.cell.styles.halign = c.align; } }));
          y = J.lastAutoTable.finalY + 8;
          if (doc.totals.length) { J.autoTable(Object.assign({}, grid, { startY: y, tableWidth: 220, margin: { left: W - M - 220, right: M },
            body: doc.totals.map((t, i, a) => [t[0], t[1]].map((v) => ({ content: safe(v), styles: { halign: 'right', fontStyle: i === a.length - 1 ? 'bold' : 'normal' } }))) })); y = J.lastAutoTable.finalY + 8; }
          if (doc.notes) { J.autoTable(Object.assign({}, grid, { startY: y, head: [['NOTES']], body: [[safe(doc.notes)]], styles: Object.assign({}, grid.styles, { fontSize: 8 }) })); y = J.lastAutoTable.finalY + 10; }
          if (y > H - 80) { J.addPage(); y = 50; }
          J.setDrawColor(153); J.setLineWidth(.4); J.line(M, y, W - M, y); J.setDrawColor(0); J.setFont('helvetica', 'italic'); J.setFontSize(7); J.setTextColor(102); J.text(safe(doc.footNote), W / 2, y + 12, { align: 'center' });
          const n = J.getNumberOfPages();
          for (let p = 1; p <= n; p++) { J.setPage(p); J.setLineWidth(.4); J.line(M, H - 32, W - M, H - 32); J.setFont('helvetica', 'normal'); J.setFontSize(7); J.setTextColor(102);
            J.text(safe(APP.name + '  |  ' + APP.contact), M, H - 22); J.text(safe(doc.number), W / 2, H - 22, { align: 'center' }); J.text('Page ' + p + ' of ' + n, W - M, H - 22, { align: 'right' }); }
          J.save((file || doc.number) + '.pdf');
        });
      }
      return { html, pdf, print: (doc) => printFrame(html(doc)) };
    })();
    // header Print / PDF -> the shared report (PDF build shows the overlay; print = the dialog itself)
    const rsReportExport = (kind, doc, file) => (kind === 'print' ? rsReport.print(doc).catch(toastErr)
      : busyRun('Building PDF…', rsReport.pdf(doc, file)).catch((e) => { console.error(e); toastErr({ message: 'Could not build the PDF' }); }));
    // list exports: CSV stays a table download; PDF + Print = what is on screen (filters + sort), the filters in words
    const listDoc = (t, title, cols, filters) => { const rows = t.getData('active');
      return { title, cols: [{ title: '#', field: '#', align: 'center' }].concat(cols), rows, info: [['Rows', rows.length + ' of ' + t.getDataCount()], ['Filters', filters.filter(Boolean).join(' · ') || 'None'], ['Generated by', _auth.user || '—']] }; };
    const exportActs = (dt, base, doc) => [
      { icon: 'fa-file-csv', label: 'CSV', onClick: () => dt() && dt().download('csv', base + '.csv') },
      { icon: 'fa-file-pdf', label: 'PDF', onClick: () => dt() && rsReportExport('pdf', doc(dt()), base) },
      { icon: 'fa-print', label: 'Print', onClick: (el) => { if (!dt()) return; const stop = spinIcon(el); rsReportExport('print', doc(dt())).finally(stop); } },
    ];

    // ============== Header tools ==============
    // one 38px square + its dropdown; label shows only as a tile in the phone ⋮ sheet
    function ToolMenu({ icon, label, badge, extra, cls, btn, menuCls, onOpen, children }) {
      const [open, setOpen] = useState(false), ref = useRef(null);
      useClickAway(ref, () => setOpen(false), open);
      const flip = () => { if (!open && onOpen) onOpen(); setOpen(!open); };
      return (
        <div className={'tool-wrap ' + (cls || '') + (open ? ' open' : '')} ref={ref}>
          {btn ? btn(flip, open) : <button type="button" className={'tool-btn' + (extra ? ' wide' : '')} onClick={flip} aria-label={label} aria-expanded={open} title={label}>
            <i className={'fas ' + icon}></i>{extra}<span className="hdr-tool-lbl">{label}</span>{badge > 0 && <b className="tool-badge">{badge > 99 ? '99+' : badge}</b>}</button>}
          <div className={'tool-menu ' + (menuCls || '')} onClick={(e) => { if (e.target.closest('[data-close]')) setOpen(false); }}>{open && children}</div>
        </div>);
    }
    const ToolBtn = ({ icon, label, onClick }) => (
      <div className="tool-wrap"><button type="button" className="tool-btn" onClick={onClick} aria-label={label} title={label}><i className={'fas ' + icon}></i><span className="hdr-tool-lbl">{label}</span></button></div>);


    function ThemeMenu({ look, setLook, dark, onDark, go }) {
      // Default = drop this user's own picks -> the site default (built in: Soft · Fiery Coral Ruby · Rounded · Theme sidebar)
      const def = resolveLook(null), isDef = lookEq(look, def), set = (p) => setLook(pairPick(look, p)), pal = findTheme(look.id);
      const defTip = 'Back to the default look: ' + [def.style, (findTheme(def.id) || { name: 'Custom' }).name, def.shape, def.sidebar + ' sidebar'].map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' · ');
      const X = Object.fromEntries(LOOK_EXTRA.map((f) => [f[0], f[2]]));
      // groups of [label, look field, options]; glass row only while the glass shape is on
      const groups = [['Look', [['Style', 'style', UI_STYLES], ['Shape', 'shape', UI_SHAPES], look.shape === 'glass' && ['Glass', 'glass', X.glass]]],
        ['Sidebar', [['Colour', 'sidebar', UI_SIDEBARS], ['Design', 'sbdesign', X.sbdesign]]],
        ['Tables & cards', [['Container', 'tables', X.tables], ['Table', 'tbstyle', X.tbstyle], ['KPI', 'kpi', X.kpi]]]];
      // hover a swatch = the whole app previews it (mouse only); leave = back; click keeps it
      const [peek, setPeek] = useState(null), recent = useMemo(recentPals, [look.id]);
      const peekOn = (t) => (e) => { if (e.pointerType !== 'mouse' || t.id === look.id) return; setPeek(t.id); applyLook({ ...look, id: t.id, vars: lookVars(t.id) }, true); };
      const unpeek = () => { if (!peek) return; setPeek(null); applyLook(look, true); };
      // phones: a bottom sheet portalled to <body> (no scroll inside the ⋮ sheet), Esc / backdrop / swipe down closes
      const phone = useMedia('(max-width: 768px)'), [sheet, setSheet] = useState(false), drag = useRef(null);
      useEffect(() => { if (!sheet) return; const esc = (e) => e.key === 'Escape' && setSheet(false);
        document.body.classList.add('tm-lock'); document.addEventListener('keydown', esc);
        return () => { document.body.classList.remove('tm-lock'); document.removeEventListener('keydown', esc); }; }, [sheet]);
      useEffect(() => { if (!phone) setSheet(false); }, [phone]);
      const sw = (t) => <button key={t.id} type="button" title={t.name} aria-label={t.name} aria-pressed={look.id === t.id} className={'theme-sw' + (look.id === t.id ? ' on' : '')}
        style={SW_BG[t.id]} onPointerEnter={peekOn(t)} onClick={() => { setPeek(null); setLook({ themeId: t.id, custom: null }); }}></button>;
      const body = <>
          {groups.map(([g, rows]) => <div key={g} className="tm-group"><div className="tm-title">{g}</div>
            {rows.filter(Boolean).map(([l, f, opts]) => <div key={f} className="tm-row"><span className="tm-label">{l}</span>
              <div className="seg" role="radiogroup" aria-label={g + ' ' + l}>{opts.map(([k, lb, ic, sub]) =>
                <button key={k} type="button" role="radio" aria-checked={look[f] === k} className={look[f] === k ? 'on' : ''} title={sub} onClick={() => set({ [f]: k })}><i className={'fas ' + ic}></i><span>{lb}</span></button>)}</div></div>)}</div>)}
          <div className="tm-group" onPointerLeave={unpeek}><div className="tm-title">Palette<em>{(peek && findTheme(peek) || pal || { name: 'Custom colours' }).name}</em></div>
            {recent.length > 1 && <><div className="tm-sub"><i className="fas fa-clock-rotate-left"></i> Recent</div><div className="theme-grid tm-recent">{recent.map((id) => sw(findTheme(id)))}</div>
              <div className="tm-sub"><i className="fas fa-swatchbook"></i> All palettes</div></>}
            <div className="theme-grid">{UI_THEMES.map(sw)}</div></div>
      </>;
      const foot = (close) => <button type="button" className="tool-foot" data-close onClick={() => { close && close(); go('ui'); }}><i className="fas fa-sliders"></i> More in UI Customization</button>;
      if (phone) return <div className="tool-wrap">
        <button type="button" className="tool-btn" data-close onClick={() => setSheet(true)} aria-label="Theme" aria-haspopup="dialog" title="Theme"><i className="fas fa-palette"></i><span className="hdr-tool-lbl">Theme</span></button>
        {sheet && ReactDOM.createPortal(<div className="tm-sheet-wrap" onClick={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="tm-sheet theme-menu" role="dialog" aria-modal="true" aria-label="Theme">
            <div className="tm-grab" onTouchStart={(e) => { drag.current = e.touches[0].clientY; }} onTouchEnd={(e) => { if (drag.current != null && e.changedTouches[0].clientY - drag.current > 60) setSheet(false); drag.current = null; }}><i></i></div>
            <div className="tool-head"><strong><i className="fas fa-palette"></i> Theme</strong>
            <span className="tool-head-btns">
              <button type="button" className={'chip-btn' + (isDef ? ' on' : '')} title={defTip} aria-label={defTip} aria-pressed={isDef} onClick={() => !isDef && setLook(null)}><i className="fas fa-rotate-left"></i> Default</button>
              <button type="button" className="chip-btn" onClick={onDark}><i className={'fas fa-' + (dark ? 'sun' : 'moon')}></i> {dark ? 'Light' : 'Dark'}</button>
                {sheet && <button type="button" className="chip-btn tm-x" aria-label="Close" onClick={() => setSheet(false)}><i className="fas fa-xmark"></i></button>}</span></div>
            <div className="tm-sheet-body">{body}</div>
            {foot(() => setSheet(false))}
          </div></div>, document.body)}
      </div>;
      return (
        <ToolMenu icon="fa-palette" label="Theme" menuCls="theme-menu">
          <div className="tool-head"><strong><i className="fas fa-palette"></i> Theme</strong>
            <span className="tool-head-btns">
              <button type="button" className={'chip-btn' + (isDef ? ' on' : '')} title={defTip} aria-label={defTip} aria-pressed={isDef} onClick={() => !isDef && setLook(null)}><i className="fas fa-rotate-left"></i> Default</button>
              <button type="button" className="chip-btn" onClick={onDark}><i className={'fas fa-' + (dark ? 'sun' : 'moon')}></i> {dark ? 'Light' : 'Dark'}</button>
                {sheet && <button type="button" className="chip-btn tm-x" aria-label="Close" onClick={() => setSheet(false)}><i className="fas fa-xmark"></i></button>}</span></div>
          {body}
          {foot()}
        </ToolMenu>);
    }

    // ============== Language — Google's website translator driven by our own menu; no reload, React remounts on a clean English DOM ==============

    function UserMenu({ sess, go, onLogout }) {
      const img = sess.profileImage || LOGO_URL;
      return (
        <ToolMenu cls="hdr-user-wrap" menuCls="user-menu" btn={(flip, open) => (
          <button type="button" className="hdr-user" onClick={flip} aria-expanded={open} aria-label="Account menu"><img src={img} alt="" />
            <span className="hdr-user-txt"><b>{sess.username}</b><small>{sess.role}</small></span><i className="fas fa-chevron-down"></i></button>)}>
          <div className="user-card"><img src={img} alt="" /><span><b>{sess.username}</b><small>{sess.email}</small></span></div>
          <button type="button" className="menu-link" data-close onClick={() => go('account')}><i className="fas fa-circle-user"></i> My Account</button>
          <button type="button" className="menu-link" data-close onClick={() => go('ui')}><i className="fas fa-palette"></i> UI Customization</button>
          {can(sess.permissions, 'settings') && <button type="button" className="menu-link" data-close onClick={() => go('settings')}><i className="fas fa-gear"></i> Settings</button>}
          <button type="button" className="menu-link" data-close onClick={() => swrClearAll()}><i className="fas fa-rotate"></i> Refresh data</button>
          <button type="button" className="menu-link danger" data-close onClick={onLogout}><i className="fas fa-right-from-bracket"></i> Logout</button>
        </ToolMenu>);
    }

    function PageHeader({ page, phone, sess, look, setLook, dark, onDark, go, onLogout }) {
      const m = PAGE_META[page] || PAGE_META.dashboard, [more, setMore] = useState(false), ref = useRef(null);
      useClickAway(ref, () => setMore(false), more);
      useEffect(() => setMore(false), [page, phone]);
      const tools = [<ThemeMenu key="t" look={look} setLook={setLook} dark={dark} onDark={onDark} go={go} />, <ToolBtn key="u" icon="fa-sliders" label="Appearance" onClick={() => go('ui')} />,
        <ToolBtn key="g" icon="fa-book-open" label="Guide for this page" onClick={() => openGuide(guideFor(page))} />, <ToolBtn key="d" icon={dark ? 'fa-sun' : 'fa-moon'} label={dark ? 'Light mode' : 'Dark mode'} onClick={onDark} />];
      return <>
        <div className={'header' + (more ? ' is-more' : '')} ref={ref}>
          <div className="head-title"><span className="head-ico"><i className={'fas ' + m.icon}></i></span>
            <div className="head-txt"><h1>{m.label}</h1>
              <nav className="head-crumbs" aria-label="Breadcrumb"><button type="button" onClick={() => go('dashboard')}><i className="fas fa-house"></i> Home</button>
                {GRP_LABEL[m.grp] && <><i className="fas fa-chevron-right crumb-sep"></i><span>{GRP_LABEL[m.grp]}</span></>}
                <i className="fas fa-chevron-right crumb-sep"></i><span className="crumb-now" aria-current="page">{m.label}</span></nav></div></div>
          <div className="head-actions">
            {!phone && <div className="head-filters" ref={setFilterHost}></div>}
            <div className="hdr-sheet" onClick={(e) => { if (e.target.closest('.head-btn:not(.primary), [data-close]')) setMore(false); }}>
              <div className="hdr-sheet-page"><div className="head-btns"><HeaderPageActions /></div></div>
              {phone && <div className="hdr-sheet-app">{tools}</div>}
            </div>
            <div className="header-right">
              {!phone && tools}
              <UserMenu sess={sess} go={go} onLogout={onLogout} />
            </div>
            <button type="button" className="hdr-more-btn" aria-label="More" aria-expanded={more} onClick={() => setMore(!more)}><i className="fas fa-ellipsis-vertical"></i></button>
          </div>
        </div>
        {phone && <div className="hf-bar"><div className="head-filters" ref={setFilterHost}></div></div>}
      </>;
    }

    function Sidebar({ page, go, sess, collapsed, setCollapsed, mobileOpen, closeMobile, dark, onDark, onLogout, phone, look, setLook }) {
      const { permissions: perms, canEditRbac: rbac } = sess, nav = useNav();
      const [q, setQ] = useState(''), [um, setUm] = useState(false), [tip, setTip] = useState(null);
      const findRef = useRef(null), umRef = useRef(null), touch = useRef(0);
      useClickAway(umRef, () => setUm(false), um);
      const ql = q.trim().toLowerCase(), hit = (k) => !ql || PAGE_META[k].label.toLowerCase().includes(ql), ok = (k) => canSee(k, perms, rbac);
      const keys = (g) => Object.keys(PAGE_META).filter((k) => PAGE_META[k].grp === g && ok(k));
      const groups = GROUPS.map(([g, label]) => [g, label, keys(g).filter(hit)]).filter((x) => x[2].length);
      const pills = { videos: nav.videos || 0 };
      const pick = (k) => { setQ(''); go(k); };
      const rail = collapsed && !phone;
      // rail icons always tip; panel rows only while folded
      const tipOn = (label, always) => (e) => { if (!always && !rail) return; const r = e.currentTarget.getBoundingClientRect(); setTip({ label, top: r.top + r.height / 2, left: r.right + 8 }); };
      const tipOff = () => setTip(null), tips = (label, always) => ({ onMouseEnter: tipOn(label, always), onMouseLeave: tipOff });
      const pill = (n) => n > 0 && <em className="nav-pill">{n > 99 ? '99+' : n}</em>;
      const item = (k) => { const M = PAGE_META[k];
        return <li key={k} data-pill={M.pill} {...tips(M.label)}>
          <button type="button" className={page === k ? 'active' : ''} aria-current={page === k ? 'page' : undefined} onClick={() => pick(k)} onFocus={() => prefetchPage(k)} onMouseEnter={() => prefetchPage(k)}>
            <i className={'fas ' + M.icon}></i><span>{M.label}</span></button>{pill(pills[M.pill])}</li>; };
      const railBtn = (k, icon) => ok(k) && <li key={k} {...tips(PAGE_META[k].label, 1)}>
        <button type="button" className={page === k ? 'active' : ''} aria-label={PAGE_META[k].label} onClick={() => pick(k)} onMouseEnter={() => prefetchPage(k)}><i className={'fas ' + (icon || PAGE_META[k].icon)}></i></button>{pill(pills[PAGE_META[k].pill])}</li>;
      const findOpen = () => { if (rail) setCollapsed(false); setTimeout(() => findRef.current && findRef.current.focus(), rail ? 260 : 0); };
      const img = sess.profileImage || LOGO_URL;
      return <>
        <aside className={'sidebar' + (rail ? ' collapsed' : '') + (mobileOpen ? ' mobile-open' : '')} aria-label="Main navigation"
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (touch.current - e.changedTouches[0].clientX > 50) closeMobile(); }}>
          <div className="sb-rail">
            <button type="button" className="sb-rail-logo" aria-label="Home" onClick={() => ok('dashboard') && pick('dashboard')}><img className="sb-logo" src={LOGO_URL} alt="" /></button>
            <ul className="sb-rail-list">
              {railBtn('dashboard')}
              <li {...tips('Search pages', 1)}><button type="button" aria-label="Search pages" onClick={findOpen}><i className="fas fa-magnifying-glass"></i></button></li>
              {railBtn('videos')}{railBtn('queue')}{railBtn('settings')}
            </ul>
            <ul className="sb-rail-list sb-rail-foot">
              <li {...tips('Dark mode', 1)}><button type="button" id="sbMode" role="switch" aria-checked={!!dark} aria-label="Dark mode" onClick={onDark}><i className="fas fa-moon"></i><i className="fas fa-sun"></i></button></li>
              {!phone && <li {...tips('Theme', 1)}><ThemeMenu look={look} setLook={setLook} dark={dark} onDark={onDark} go={go} /></li>}
              {railBtn('account')}{railBtn('ui', 'fa-sliders')}{railBtn('about', 'fa-circle-question')}
              <li className="sb-user" ref={umRef} {...(um ? {} : tips(sess.username, 1))}>
                <div className={'sb-user-menu' + (um ? ' open' : '')} role="menu">
                  <span className="sb-user-txt"><strong>{sess.username}</strong><small>{sess.role}</small></span>
                  <button type="button" role="menuitem" onClick={() => { setUm(false); pick('account'); }}><i className="fas fa-circle-user"></i> My Account</button>
                  {can(perms, 'settings') && <button type="button" role="menuitem" onClick={() => { setUm(false); pick('settings'); }}><i className="fas fa-gear"></i> Settings</button>}
                  <button type="button" role="menuitem" className="danger" onClick={() => { setUm(false); onLogout(); }}><i className="fas fa-right-from-bracket"></i> Logout</button>
                </div>
                <button type="button" className="sb-user-btn" aria-haspopup="menu" aria-expanded={um} aria-label="Account menu" onClick={() => { tipOff(); setUm(!um); }}><img className="sb-avatar" src={img} alt="" /></button>
              </li>
            </ul>
          </div>
          <div className="sb-panel">
            <div className="sb-brand"><strong className="sb-name">{APP.name}</strong>
              <button type="button" className="sb-icon-btn" onClick={() => (phone ? closeMobile() : setCollapsed(!collapsed))} aria-label={phone ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'} {...tips(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}>
                <i className="fas fa-table-columns"></i><i className="fas fa-xmark sb-x"></i></button></div>
            <div className="sb-search"><label className="sb-find" onClick={() => rail && findOpen()} {...tips('Search pages')}>
              <i className="fas fa-magnifying-glass"></i><input ref={findRef} type="search" value={q} placeholder="Search pages" aria-label="Search pages" onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => { const first = groups.length && groups[0][2][0]; if (e.key === 'Enter' && first) pick(first); if (e.key === 'Escape') setQ(''); }} /></label></div>
            <div className="sb-scroll">
              {/* plain section titles, every group always open (no expand / collapse) */}
              {groups.map(([g, label, ks]) => <div className="sb-sec" key={g}><div className="sb-head">{label}</div><ul className="sidebar-menu">{ks.map(item)}</ul></div>)}
              {ql && !groups.length && <small className="sb-nohit"><i className="fas fa-magnifying-glass"></i> No pages match “{q}”</small>}
            </div>
          </div>
        </aside>
        <div className={'sidebar-overlay' + (mobileOpen ? ' active' : '')} onClick={closeMobile}></div>
        {ReactDOM.createPortal(<b className={'sb-tip' + (tip ? ' on' : '')} style={tip ? { top: tip.top, left: tip.left } : null}>{tip && tip.label}</b>, document.body)}
      </>;
    }

    function BottomNav({ page, go, sess, openDrawer }) {
      const nav = useNav(), { permissions: p, canEditRbac: r } = sess;
      const slots = ['dashboard', 'videos', 'queue', 'settings'].filter((k) => canSee(k, p, r));
      const short = { dashboard: 'Home', videos: 'Videos', queue: 'Queue', settings: 'Settings' };
      return (
        <nav className="mobile-bottom-nav" aria-label="Quick navigation">
          {slots.map((k) => <button key={k} type="button" className={'mobile-nav-item' + (page === k ? ' active' : '')} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>
            <i className={'fas ' + PAGE_META[k].icon}></i><span>{short[k] || PAGE_META[k].label}</span>
            {k === 'videos' && nav.videos > 0 && <em className="mobile-nav-pill">{nav.videos > 9 ? '9+' : nav.videos}</em>}</button>)}
          <button type="button" className="mobile-nav-item" onClick={openDrawer}><i className="fas fa-bars"></i><span>More</span></button>
        </nav>);
    }

    // ============== Login — one card, sign in + sign up side by side; the accent panel slides across to swap them ==============
    const CFG = (() => { try { return JSON.parse(window.__APP_CFG__ || '{}'); } catch (e) { return {}; } })();   // { signup: 1|0 } from doGet
    const FONT_URL = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap';
    const loadCss = (href) => { if (!document.querySelector('link[href="' + href + '"]')) document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'stylesheet', href })); };
    const Contact = () => (
      <div className="auth-contact"><span className="auth-contact-title"><i className="fas fa-paper-plane"></i> Let's Work Together</span>
        <span className="auth-contact-links"><a href="https://wa.me/923435347417" target="_blank" rel="noopener"><i className="fa-brands fa-whatsapp"></i> WhatsApp</a>
          <a href="mailto:Contact@rameezscripts.com"><i className="fa-solid fa-envelope"></i> Email</a></span></div>);
    // label row (label | aside link) over an icon input — same anatomy as the app's form-group
    const LuxField = ({ icon, label, aside, children, ...p }) => (
      <div className="lux-fld"><div className="lux-lbl"><label htmlFor={p.id}>{label}</label>{aside}</div>
        <div className="lux-field"><i className={'fas ' + icon}></i><input {...p} />{children}</div></div>);
    function LuxPwd(p) {
      const [show, setShow] = useState(false);
      return <LuxField icon="fa-lock" {...p} type={show ? 'text' : 'password'}>
        <button type="button" className="lux-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><i className={'fas ' + (show ? 'fa-eye-slash' : 'fa-eye')}></i></button></LuxField>;
    }
    function LoginPage({ onLogin, dark, onDark }) {
      const open = CFG.signup !== 0;
      const [up, setUp] = useState(false), [busy, setBusy] = useState(''), [err, setErr] = useState({});
      const [f, setF] = useState(() => ({ user: ls.get('rsLoginUser', ''), pwd: '', remember: !!ls.get('rsLoginUser'), name: '', email: '', pwd2: '' }));
      const put = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
      useEffect(() => loadCss(FONT_URL), []);
      // swap sides, then hand the keyboard to the form that slid in
      const go = (toUp) => { setUp(toUp); setErr({}); setTimeout(() => { const el = document.getElementById(toUp ? 'suName' : 'authUser'); if (el) el.focus({ preventScroll: true }); }, 650); };
      const run = (kind, fn, args) => { setBusy(kind); setErr({});
        gsCall(fn, args).then((r) => (r && r.success ? onLogin(r) : setErr({ [kind]: (r && r.message) || 'Something went wrong' })))
          .catch((x) => setErr({ [kind]: 'Connection error: ' + ((x && x.message) || x) })).finally(() => setBusy('')); };
      const signIn = (e) => { e.preventDefault(); ls.set('rsLoginUser', f.remember ? f.user : null); run('in', 'authenticateUser', [f.user, f.pwd]); };   // remember only the name
      const signUp = (e) => { e.preventDefault(); run('up', 'signup', [{ Username: f.name, Email: f.email, Password: f.pwd2 }]); };
      // no self-service reset — the owner resets logins in the sheet
      const forgot = () => rsPop({ icon: 'info', title: 'Forgot password?', text: 'Please contact your administrator to reset your password.' });
      const btn = (kind, icon, label) => <button type="submit" className={'lux-btn' + (kind === 'in' ? ' auth-submit' : '')} disabled={!!busy}>
        <i className={'fas ' + (busy === kind ? 'fa-spinner fa-spin' : icon)}></i> {busy === kind ? 'Please wait…' : label}</button>;
      const errBox = (k) => (err[k] ? <div className="auth-alert" role="alert"><i className="fas fa-circle-exclamation"></i> {err[k]}</div> : null);
      return (
        <div className="auth-body">
          <button type="button" className="auth-toggle" onClick={onDark} aria-label="Toggle theme"><i className={'fas fa-' + (dark ? 'sun' : 'moon')}></i></button>
          <div className={'lux' + (up ? ' up' : '')}>
            <div className="lux-brand"><img src={LOGO_URL} alt="" /><span>{APP.name}</span></div>
            <section className="lux-form lux-in" inert={up ? '' : undefined}>
              <form onSubmit={signIn}>
                <div className="lux-head"><h1>Welcome back</h1><p className="lux-sub">Sign in to continue to {APP.name}</p></div>{errBox('in')}
                <LuxField id="authUser" icon="fa-user" label="Username or email" value={f.user} onChange={put('user')} placeholder="Enter your username or email" required autoComplete="username" autoFocus />
                <LuxPwd id="authPwd" label="Password" aside={<button type="button" className="lux-link" onClick={forgot}>Forgot password?</button>}
                  value={f.pwd} onChange={put('pwd')} placeholder="Enter your password" required autoComplete="current-password" />
                <label className="lux-check"><input type="checkbox" checked={f.remember} onChange={put('remember')} /> Remember me</label>
                {btn('in', 'fa-right-to-bracket', 'Sign in')}
                {open && <p className="lux-switch">New here? <button type="button" className="lux-link" onClick={() => go(true)}>Create an account</button></p>}
              </form>
            </section>
            <section className="lux-form lux-up" inert={up ? undefined : ''}>
              {open && <form onSubmit={signUp}>
                <div className="lux-head"><h1>Create your account</h1><p className="lux-sub">Join {APP.name} in under a minute</p></div>{errBox('up')}
                <LuxField id="suName" icon="fa-user" label="Username" value={f.name} onChange={put('name')} placeholder="Choose a username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9._\-]+" title="3–30 letters, numbers, dot, dash or underscore" autoComplete="username" />
                <LuxField id="suEmail" icon="fa-envelope" label="Email" type="email" value={f.email} onChange={put('email')} placeholder="name@company.com" required autoComplete="email" />
                <LuxPwd id="suPwd" label="Password" aside={<span className="lux-note">6+ characters</span>} value={f.pwd2} onChange={put('pwd2')} placeholder="Create a password" required minLength={6} autoComplete="new-password" />
                {btn('up', 'fa-user-plus', 'Create account')}
                <p className="lux-switch">Already have an account? <button type="button" className="lux-link" onClick={() => go(false)}>Sign in</button></p>
              </form>}
            </section>
            <div className="lux-ov-wrap"><div className="lux-ov">
              <div className="lux-pane lux-pane-l" inert={up ? undefined : ''}>
                <img className="lux-logo" src={LOGO_URL} alt="" /><h2>Welcome To {APP.name}</h2><p>Already have an account? Sign in with your username or email.</p>
                <button type="button" className="lux-btn ghost" onClick={() => go(false)}>Sign In</button></div>
              <div className="lux-pane lux-pane-r" inert={up ? '' : undefined}>
                <img className="lux-logo" src={LOGO_URL} alt="" /><h2>Hello, Friend!</h2>
                <p>{open ? 'New here? Create your account and get started in seconds.' : 'Accounts are created by your administrator — ask them for a login.'}</p>
                {open && <button type="button" className="lux-btn ghost" onClick={() => go(true)}>Sign Up</button>}</div>
            </div></div>
            <footer className="auth-foot"><Contact /><div className="auth-copy"><i className="fas fa-shield-halved"></i> © {new Date().getFullYear()} Rameez Scripts. All rights reserved.</div></footer>
          </div>
        </div>);
    }

    // ============== Dashboard — AdminLTE: small-box KPIs · info-box row · chart cards · recent activity ==============
    // single-series bar: accent fill, rounded data end on the baseline, recessive grid, theme tokens re-read on every look change
    function BarChart({ labels, values, horizontal, label }) {
      const ref = useRef(null); useStore(_look.subs);
      useEffect(() => {
        let ch, dead = false;
        loadJs(CHART_JS).then(() => {
          if (dead || !ref.current) return;
          const cs = getComputedStyle(document.body), c = (v) => cs.getPropertyValue(v).trim(), axis = (grid) => ({ grid: { display: grid, color: c('--border-light') }, border: { display: false }, ticks: { color: c('--text-muted'), precision: 0 }, beginAtZero: true });
          ch = new Chart(ref.current, { type: 'bar', data: { labels, datasets: [{ label, data: values, backgroundColor: c('--navy-accent'), hoverBackgroundColor: c('--navy-light'), borderRadius: 4, borderSkipped: 'start', maxBarThickness: 26 }] },
            options: { indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: { duration: 300 }, plugins: { legend: { display: false } }, scales: { x: axis(!!horizontal), y: axis(!horizontal) } } });
        }).catch(() => {});
        return () => { dead = true; if (ch) ch.destroy(); };
      }, [labels.join(), values.join(), _look.key]);
      return <div className="chart-box"><canvas ref={ref} role="img" aria-label={label + ': ' + labels.map((l, i) => l + ' ' + values[i]).join(', ')}></canvas></div>;
    }

    // ============== Settings — section list left, one section right ==============
    const Panel = ({ icon, title, sub, right, children }) => (
      <section className="ui-panel"><div className="ui-panel-head"><span className="ui-panel-ico"><i className={'fas ' + icon}></i></span><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>{right}</div>{children}</section>);

    function UiView({ pick, setLook, dark, onDark }) {
      const saved = parseLook(pick), [d, setD] = useState(saved), [sec, setSec] = useState('all'), [q, setQ] = useState('');
      const live = resolveLook(d), dirty = JSON.stringify(d) !== JSON.stringify(saved);
      const [cust, setCust] = useState(() => d.custom || { p: live.vars['--navy-primary'], s: live.vars['--navy-light'], a: live.vars['--navy-accent'] });
      useEffect(() => { applyLook(live); }, [JSON.stringify(d)]);                // preview the whole app live
      useEffect(() => () => applyLook(resolveLook(_lookPick.v)), []);             // leaving without saving -> back to the saved look
      const put = (p) => setD((o) => ({ ...o, ...pairPick(live, p) }));
      usePageActions([{ icon: 'fa-floppy-disk', label: 'Save look', primary: true, noFab: true, disabled: !dirty, onClick: () => setLook(d, true) },
        { icon: 'fa-rotate-left', label: 'Follow site default', onClick: () => { setD({}); setLook(null, true); } }], [JSON.stringify(d), dirty]);
      const shown = UI_THEMES.filter((t) => (sec === 'all' || themeSec(t.id) === sec) && (!q || (t.name + ' ' + t.id).toLowerCase().includes(q.toLowerCase())));
      const Choice = ({ on, onClick, thumb, icon, title, sub }) => (
        <button type="button" className={'ui-choice' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on}><span className="ui-tick"><i className="fas fa-check"></i></span>
          <span className={'ui-thumb ' + thumb}><i></i><b></b><em></em></span><span><strong><i className={'fas ' + icon}></i> {title}</strong><small>{sub}</small></span></button>);
      return (
        <div className="ui-studio page-enter">
          <div className="ui-main">
            <Panel icon="fa-feather" title="Style" sub="How panels, heads and the page ground look">
              <div className="ui-choice-grid">{UI_STYLES.map(([k, l, ic, s]) => <Choice key={k} on={live.style === k} onClick={() => put({ style: k })} thumb={'ui-thumb-' + k} icon={ic} title={l} sub={s} />)}
                <Choice on={dark} onClick={onDark} thumb="ui-thumb-classic" icon={dark ? 'fa-sun' : 'fa-moon'} title={dark ? 'Light mode' : 'Dark mode'} sub="Switch the colour mode" /></div>
            </Panel>
            <Panel icon="fa-shapes" title="Shape" sub="Corners and surfaces across the whole app">
              <div className="ui-choice-grid">{UI_SHAPES.map(([k, l, ic, s]) => <Choice key={k} on={live.shape === k} onClick={() => put({ shape: k })} thumb={'ui-thumb-shape ui-thumb-' + k} icon={ic} title={l} sub={s} />)}</div>
            </Panel>
            <Panel icon="fa-table-columns" title="Sidebar" sub="The menu panel's colour">
              <div className="ui-choice-grid">{UI_SIDEBARS.map(([k, l, ic, s2]) => <Choice key={k} on={live.sidebar === k} onClick={() => put({ sidebar: k })} thumb={'ui-thumb-sb ui-thumb-sb-' + k} icon={ic} title={l} sub={s2} />)}</div>
            </Panel>
            {LOOK_EXTRA.filter(([f]) => f !== 'glass' || live.shape === 'glass').map(([f, a, opts, , title, ico]) => (
              <Panel key={f} icon={ico} title={title} sub={opts.map((o) => o[1]).join(' · ')}>
                <div className="ui-choice-grid">{opts.map(([k, l, ic, s2]) => <Choice key={k} on={live[f] === k} onClick={() => put({ [f]: k })} thumb={'ui-thumb-' + a.slice(5) + ' ui-thumb-' + a.slice(5) + '-' + k} icon={ic} title={l} sub={s2} />)}</div>
              </Panel>))}
            <Panel icon="fa-swatchbook" title="Palette" sub={UI_THEMES.length + ' palettes — the accent drives buttons and highlights'}>
              <div className="ui-pal-bar">{THEME_SECTIONS.map(([k, l]) => <button key={k} type="button" className={'chip-btn' + (sec === k ? ' on' : '')} onClick={() => setSec(k)}>{l}</button>)}
                <div className="hf-field"><i className="fas fa-magnifying-glass"></i><input type="search" value={q} placeholder="Search palettes" aria-label="Search palettes" onChange={(e) => setQ(e.target.value)} /></div></div>
              <div className="ui-pal-grid">{shown.map((t) => (
                <button key={t.id} type="button" className={'ui-pal' + (live.id === t.id ? ' on' : '')} onClick={() => put({ themeId: t.id, custom: undefined })}><span className="ui-tick"><i className="fas fa-check"></i></span>
                  <span className="ui-pal-sw"><span style={{ background: t.primary }}></span><span style={{ background: t.secondary }}></span><span style={{ background: t.accent }}></span></span>
                  <span className="ui-pal-meta"><b>{t.name}</b><small>{t.id}</small>{SITE.id === t.id && <em>SITE DEFAULT</em>}</span></button>))}
                {!shown.length && <div className="tool-empty"><i className="fas fa-swatchbook"></i>No palette matches</div>}</div>
            </Panel>
            <Panel icon="fa-eye-dropper" title="Custom colours" sub="Hand-pick when no palette fits" right={<button className="btn btn-secondary" onClick={() => put({ themeId: 'custom', custom: cust })}><i className="fas fa-check"></i> Use these</button>}>
              <div className="ui-colors">{[['p', 'Primary', 'Classic sidebar, heads, dark KPI tiles'], ['s', 'Secondary', 'Hover tints and secondary fills'], ['a', 'Accent', 'Buttons, active items, highlights']].map(([k, l, s]) => (
                <label key={k} className="ui-color"><span className="ui-color-sw"><input type="color" value={cust[k]} onChange={(e) => setCust((o) => ({ ...o, [k]: e.target.value }))} /></span>
                  <span><strong>{l}</strong><small>{s}</small></span><input className="hex" value={cust[k]} maxLength={7} aria-label={l + ' hex'} onChange={(e) => /^#[0-9a-f]{0,6}$/i.test(e.target.value) && setCust((o) => ({ ...o, [k]: e.target.value }))} /></label>))}</div>
            </Panel>
          </div>
          <aside className="ui-side">
            <Panel icon="fa-eye" title="Live preview" sub="The whole app follows as you pick">
              <div className="uip" aria-hidden="true"><div className="uip-side"><i className="on"></i><i></i><i></i><i></i></div>
                <div className="uip-main"><div className="uip-head"><span></span><b></b></div><div className="uip-kpis"><div><b>128</b><span>USERS</span></div><div><b>+18%</b><span>ACTIVE</span></div></div>
                  <div className="uip-row"><span className="uip-btn">Add User</span><span className="uip-chip">Admin</span></div><div className="uip-table"><i></i><i className="sel"></i><i></i></div></div></div>
              <div className="ui-badges"><span className="ui-badge"><i className="fas fa-palette"></i> {(findTheme(live.id) || { name: 'Custom' }).name}</span>
                <span className="ui-badge"><i className="fas fa-feather"></i> {live.style}</span><span className="ui-badge"><i className="fas fa-shapes"></i> {live.shape}</span><span className="ui-badge"><i className="fas fa-table-columns"></i> {live.sidebar} sidebar</span>
                {LOOK_EXTRA.filter(([f]) => f !== 'glass' || live.shape === 'glass').map(([f, , , , title, ico]) => <span key={f} className="ui-badge"><i className={'fas ' + ico}></i> {title}: {live[f]}</span>)}
                {dirty && <span className="ui-badge dirty"><i className="fas fa-circle"></i> Unsaved</span>}</div>
            </Panel>
          </aside>
        </div>);
    }
    const _lookPick = { v: '' };   // last saved pick — the studio reverts to it on leave
    // ============== Studio bits ==============
    const VST = { draft: ['Draft', 'off'], running: ['Running', 'ok'], paused: ['Waiting review', ''], failed: ['Failed', 'bad'],
      ready: ['Ready to upload', 'ok'], done: ['Done', 'ok'], published: ['Published', 'ok'] };
    const vName = (s) => (VST[s] || [s || '—'])[0];
    const vPill = (s) => pill(vName(s), (VST[s] || [])[1]);
    const usd = (n) => '$' + (Number(n) || 0).toFixed(2);
    const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '—');
    const whenTxt = (d) => (d ? fmtD(d, 1) : '—');
    const VSTAGES = [['', 'All', 'var(--navy-primary)'], ['running', 'Running', 'var(--navy-accent)'], ['paused', 'Waiting review', 'var(--warning)'], ['failed', 'Failed', 'var(--danger)'],
      ['ready', 'Ready to upload', 'var(--success)'], ['published', 'Published', 'var(--navy-light)'], ['done', 'Done', 'var(--success)'], ['draft', 'Draft', 'var(--text-muted)']];
    const START_OPTS = [{ value: 'edit', label: 'Up to the script check (text only, a few cents)' }, { value: 'prompts', label: 'Up to the shot list check (text only)' },
      { value: 'all', label: 'Make the whole video now' }, { value: 'none', label: 'Only save it, start later' }];
    const PRIVACY_OPTS = [{ value: 'schedule', label: 'Schedule — private until the next free slot' }, { value: 'public', label: 'Public now' }, { value: 'unlisted', label: 'Unlisted' }, { value: 'private', label: 'Private' }];
    const DAY_OPTS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => ({ value: d, label: d }));
    const perMin = (mode) => (mode === 'hybrid' ? 1.6 : 5.4);   // rough USD per finished minute
    // write funnel: overlay from gsRun, the clicked icon spins, toast on success, refusal with its help steps
    const act = (fn, args, el, after) => { const stop = spinIcon(el);
      return gsRun(fn, ...args).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); after && after(r); return r; }).catch(toastErr).finally(stop); };
    window.goPage = (p) => window.__go && window.__go(p);

    // csv import: header row must carry "topic" (+ optional "minutes"); skip-and-collect on the server
    const pickCsv = (onRows) => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,text/csv' });
      i.onchange = () => { const f = i.files[0]; if (!f) return; if (f.size > 2e6) return rsErr('Too large — 2 MB max'); f.text().then((t) => onRows(parseCSV(t))); }; i.click(); };
    const importTopics = (fn, what) => pickCsv((rows) => {
      const h = (rows[0] || []).map((x) => String(x).trim().toLowerCase()), ti = h.indexOf('topic'), mi = h.indexOf('minutes');
      if (ti < 0) return rsErr({ message: 'The first row needs a "topic" column', help: { steps: ['Press Template to download a sample file.', 'Fill one topic per row, minutes optional.', 'Import that file.'] } }, 'Wrong file');
      const list = rows.slice(1).map((r) => ({ topic: r[ti], minutes: mi < 0 ? '' : r[mi] })).filter((r) => r.topic);
      if (!list.length) return rsErr('No rows to import', 'Empty file');
      confirmIt('Import ' + list.length + ' ' + what + '?', 'Rows that already exist are skipped.', 'Import').then((y) => y && gsRun(fn, list).then((r) => {
        if (!r || !r.success) return toastErr(r); if (r.errors && r.errors.length) console.warn(r.errors);
        rsPop({ icon: 'success', title: r.message, text: r.errors && r.errors.length ? r.errors.slice(0, 5).join(' · ') : '' }); }).catch(toastErr));
    });
    const topicTemplate = () => download('topics_template.csv', 'topic,minutes\n"Why Did Ancient Cities Vanish?",10\n');
    const importActs = (fn, what) => [{ icon: 'fa-file-import', label: 'Import CSV', onClick: () => importTopics(fn, what) }, { icon: 'fa-file-arrow-down', label: 'Template', onClick: topicTemplate }];

    // small read-only Tabulator for 360 tabs — built the first time its pane shows (a hidden pane has no width)
    function MiniTable({ rows, columns, what, shown }) {
      const el = useRef(null), t = useRef(null);
      useEffect(() => {
        if (!shown || !rows || !el.current) return;
        if (t.current) { if (t.current._built) t.current.replaceData(rows); return; }
        const x = new Tabulator(el.current, tbOpts({ data: rows, columns, persistence: false, placeholder: '<span class="tb-empty"><i class="fas fa-inbox"></i> No ' + what + ' yet</span>' }));
        x.on('tableBuilt', () => { x._built = true; }); t.current = x;
      }, [rows, shown]);
      useEffect(() => () => { if (t.current) { try { t.current.destroy(); } catch (e) {} } }, []);
      return <div ref={el} className="tb-table"></div>;
    }

    // ============== Dashboard ==============
    function DashboardView({ go }) {
      const { data, error, isLoading, mutate } = useSWR('dash:stats', rd('getDashboardStats'), { refreshInterval: 30000 });
      if (isLoading) return <><KpiSkeleton /><div className="lte-card"><TableSkeleton /></div></>;
      if (error && !data) return <LoadError onRetry={() => mutate()} />;
      const s = (data && data.data) || {}, a = s.autopilot || {}, bs = s.byStatus || {}, ks = Object.keys(bs).filter((k) => bs[k]);
      const mc = s.mcp || {};
      const todo = [[s.key, 'fa-key', 'Gemini API key', s.key ? 'Saved' : 'Needed to make any video', 'settings#gemini', 'gemini'],
        [s.youtube, 'fa-brands fa-youtube', 'YouTube channel', s.youtube ? (s.channel || 'Connected') : 'Needed to upload', 'settings#youtube', 'youtube'],
        [!!mc.lastUsed, 'fa-plug-circle-bolt', 'MCP for Claude Code / Codex', mc.lastUsed ? 'Connected · last call ' + ago(mc.lastUsed) : mc.hasToken ? 'Token made — add it in Claude Code, then run /mcp' : 'Lets an AI agent make and check videos here', 'settings#mcp', 'mcp'],
        [a.enabled, 'fa-robot', 'Autopilot', a.enabled ? a.days.join(' ') + ' · ' + a.time : 'Off — videos start only when you press Run', 'settings#autopilot', 'autopilot'],
        [!s.defaultPwd, 'fa-lock', 'Your own password', s.defaultPwd ? 'Still admin123 — change it' : 'Changed', 'account', 'account']];
      return <div className="page-enter">
        {todo.some((x) => !x[0]) && <div className="mb-20"><LteCard title="Finish the setup" icon="fa-list-check">
          <ul className="setup-list">{todo.map(([done, ic, t, sub, to, gk]) => <li key={t} className={done ? 'is-done' : ''}><span className="setup-ico"><i className={(ic.indexOf('fa-brands') === 0 ? '' : 'fas ') + ic}></i></span>
            <span className="setup-txt"><b>{t}</b><small>{sub}</small></span>
            <button type="button" className="btn btn-secondary icon" onClick={() => openGuide(gk)} aria-label={'Guide: ' + t} title="Step-by-step guide"><i className="fas fa-book-open"></i></button>
            {done ? <span className="tb-pill ok"><i></i>Done</span> : <button className="btn btn-primary" onClick={() => goLink(to)}><i className="fas fa-gear"></i> Set up</button>}</li>)}</ul>
          <p className="set-note"><i className="fas fa-book-open"></i> New here? Read <button type="button" className="tb-link" onClick={() => openGuide('start')}>How the software works</button> — the whole flow in 9 steps.</p></LteCard></div>}
        <div className="lte-kpi-grid">
          <SmallBox value={s.videos || 0} label="Videos" icon="fa-film" color="bg-navy" onMore={() => go('videos')} />
          <SmallBox value={s.published || 0} label="Published" icon="fa-circle-play" color="bg-success" onMore={() => go('videos', { status: 'published' })} />
          <SmallBox value={s.waiting || 0} label="Waiting on you" icon="fa-hand" color="bg-warning" onMore={() => go('videos', { status: 'paused' })} />
          <SmallBox value={usd(s.spentMonth)} label="Spent this month" icon="fa-dollar-sign" color="bg-info" onMore={() => go('videos')} />
        </div>
        <div className="info-box-grid">
          <InfoBox value={s.running || 0} label="Running now" icon="fa-gears" color="bg-info" />
          <InfoBox value={s.queue || 0} label="Topics in queue" icon="fa-list-check" color="bg-navy" />
          <InfoBox value={a.enabled ? 'On' : 'Off'} label="Autopilot" icon="fa-robot" color={a.enabled ? 'bg-success' : 'bg-warning'} />
          <InfoBox value={usd(s.spentTotal)} label="Spent in total" icon="fa-wallet" color="bg-info" />
        </div>
        <div className="lte-grid-2">
          <LteCard title="Spend, last 6 months (USD)" icon="fa-chart-column"><BarChart label="USD" labels={(s.spend6 || []).map((x) => x[0])} values={(s.spend6 || []).map((x) => x[1])} /></LteCard>
          <LteCard title="Videos by status" icon="fa-layer-group">{ks.length ? <BarChart horizontal label="Videos" labels={ks.map(vName)} values={ks.map((k) => bs[k])} />
            : <div className="tool-empty"><i className="fas fa-film"></i>No videos yet</div>}</LteCard>
        </div>
        <div className="lte-grid-2 mt-20">
          <LteCard title="Latest videos" icon="fa-film" tools={<button onClick={() => go('videos')} aria-label="Open videos"><i className="fas fa-arrow-right"></i></button>}>
            {!(s.recent || []).length ? <div className="tool-empty"><i className="fas fa-inbox"></i>No videos yet — press New Video on the Videos page</div>
              : <ul className="mini-list">{s.recent.map((v) => <li key={v.slug}><span className="tb-ava"><i className="fas fa-film"></i></span><span><b>{v.topic}</b><small>{vName(v.status)} · {v.done}/{v.total} steps · {usd(v.spent)}</small></span><time>{ago(v.created)}</time></li>)}</ul>}
          </LteCard>
          <LteCard title="Recent activity" icon="fa-clock-rotate-left" tools={<button onClick={() => go('logs')} aria-label="Open activity logs"><i className="fas fa-arrow-right"></i></button>}>
            {!(s.activity || []).length ? <div className="tool-empty"><i className="fas fa-inbox"></i>No activity yet</div>
              : <ul className="mini-list">{s.activity.map((l, i) => <li key={i}><span className="tb-ava">{initials(l.User)}</span><span><b>{l.Action}</b><small>{l.User}{l.Details ? ' · ' + l.Details : ''}</small></span><time>{ago(l.Timestamp)}</time></li>)}</ul>}
          </LteCard>
        </div>
      </div>;
    }

    // ============== Videos ==============
    const VID_BLANK = { search: '', status: '', from: '', to: '' }, VID_TEXT = ['topic', 'slug', 'next'];
    function VideosView({ seed }) {
      const { data, error, mutate } = useSWR('videos:all', rd('getVideos'), { dedupeMs: 4000, refreshInterval: 15000 });
      const all = useMemo(() => (data ? withTs(okData(data), 'created') : undefined), [data]);
      const L = useListFilters(VID_BLANK, seed, [['status', 'status']], VID_TEXT), anyRef = useRef(false); anyRef.current = L.any;
      const counts = useMemo(() => { const p = prepFilter({ ...L.f, status: '' }, [], VID_TEXT), n = { '': 0 };
        (all || []).forEach((r) => { if (rowMatch(r, p)) { n['']++; n[r.status] = (n[r.status] || 0) + 1; } }); return n; }, [all, L.f]);
      const el = useRef(null), acts = useRef({}), [c, setC] = useState({ shown: 0, total: 0 }), [add, setAdd] = useState(false), [open, setOpen] = useState(null);
      acts.current = {
        view: (v) => setOpen(v.slug),
        run: (v, b) => confirmIt('Run the next steps?', 'Steps already done are skipped. Images, voice and clips spend money — see the estimate in the 360 view.', 'Run').then((y) => y && act('runVideo', [v.slug, {}], b)),
        stop: (v, b) => confirmIt('Stop this video?', 'Files made so far are kept. Run again later to continue.', 'Stop', true).then((y) => y && act('stopVideo', [v.slug], b)),
      };
      const tRef = useTabulator(el, all, 'videos', (d) => {
        const t = new Tabulator(el.current, tbOpts({ data: d, index: 'slug', persistenceID: 'videos-v1', placeholder: emptyMsg(anyRef, 'videos'), initialSort: [{ column: 'created', dir: 'desc' }],
          rowFormatter: (row) => { const s = row.getData().status, e = row.getElement(); e.classList.toggle('row-bad', s === 'failed'); e.classList.toggle('row-wait', s === 'paused' || s === 'ready'); },
          columns: [
            { title: 'Topic', field: 'topic', minWidth: 240, responsive: 0, formatter: (x) => '<span class="tb-user"><span class="tb-ava"><i class="fas fa-film"></i></span><span class="tb-two"><b>' + esc(x.getValue()) + '</b><small>' + esc(x.getData().slug) + '</small></span></span>' },
            { title: 'Status', field: 'status', width: 150, responsive: 0, formatter: (x) => vPill(x.getValue()), accessorDownload: vName },
            { title: 'Progress', field: 'pct', width: 140, responsive: 1, formatter: 'progress', formatterParams: { color: 'var(--navy-accent)', legend: (v) => v + '%', legendAlign: 'center' } },
            { title: 'Next step', field: 'next', width: 120, responsive: 2, formatter: (x) => esc(cap(x.getValue())) },
            { title: 'Min', field: 'minutes', width: 76, hozAlign: 'right', responsive: 3 },
            { title: 'Spent', field: 'spent', width: 100, hozAlign: 'right', responsive: 2, formatter: (x) => usd(x.getValue()), bottomCalc: 'sum', bottomCalcFormatter: (x) => usd(x.getValue()) },
            { title: 'Created', field: 'created', width: 160, responsive: 3, formatter: (x) => fmtWhen(x.getValue()), accessorDownload: (v) => String(v).replace('T', ' ').slice(0, 16) },
            { title: 'YouTube', field: 'url', width: 96, hozAlign: 'center', responsive: 3, formatter: (x) => (x.getValue() ? '<a class="act act-read" href="' + esc(x.getValue()) + '" target="_blank" rel="noopener" title="Open on YouTube" aria-label="Open on YouTube"><i class="fa-brands fa-youtube"></i></a>' : '<span class="tb-na">—</span>') },
            { title: 'Actions', field: '_act', width: 120, hozAlign: 'center', headerSort: false, download: false, responsive: 0, cellClick: onAct(acts),
              formatter: (x) => { const v = x.getData(); return '<div class="actions-cell">' + actBtn('view', 'fa-eye', 'Open 360 view', 'act-read')
                + (v.status === 'running' ? actBtn('stop', 'fa-circle-stop', 'Stop', 'act-del') : actBtn('run', 'fa-play', 'Run next steps', 'act-edit', v.status === 'published' || v.status === 'done')) + '</div>'; } },
          ] }));
        trackCounts(t, setC); return t;
      }, L.args);
      const doc = (t) => listDoc(t, 'Videos', [{ title: 'Topic', field: 'topic', bold: true }, { title: 'Status', get: (r) => vName(r.status) }, { title: 'Steps', get: (r) => r.done + '/' + r.total, align: 'right' },
        { title: 'Spent', get: (r) => 'USD ' + Number(r.spent).toFixed(2), align: 'right' }, { title: 'Created', get: (r) => String(r.created).replace('T', ' ').slice(0, 16) }],
        [L.f.search && 'Search "' + L.f.search + '"', L.f.status && vName(L.f.status), (L.f.from || L.f.to) && (L.f.from || '…') + ' → ' + (L.f.to || '…')]);
      usePageActions([{ icon: 'fa-plus', label: 'New Video', primary: true, onClick: () => setAdd(true) }, ...importActs('bulkImportVideos', 'videos'), ...exportActs(() => tRef.current, 'videos', doc)], [L.f]);
      const list = useMemo(() => (tRef.current && tRef.current._built ? tRef.current.getData('active') : all || []).map((r) => r.slug), [all, open, c]);
      if (error && !data) return <LoadError onRetry={() => mutate()} />;
      return (
        <div className="data-section page-enter" onClick={(e) => e.target.closest('[data-clear]') && L.reset()}>
          <HfStrip active={L.active}>
            <HfSearch value={L.f.search} onChange={(v) => L.set('search', v)} ph="Search topic, slug, step…" />
            <HfDates from={L.f.from} to={L.f.to} set={L.set} />
            <HfClear onClick={L.reset} />
          </HfStrip>
          <Pipeline value={L.f.status} onPick={(k) => L.set('status', k)} stages={VSTAGES.filter(([k]) => !k || counts[k]).map(([k, label, tone]) => ({ k, label, tone, n: counts[k] || 0 }))} />
          {!all && <TableSkeleton rows={6} columns={6} />}
          <div className={all ? '' : 'is-hidden'}><BulkBar c={c} what="videos" /><div ref={el} className="tb-table"></div></div>
          {add && <VideoModal onClose={() => setAdd(false)} onSaved={(r) => { setAdd(false); setOpen(r.slug); }} />}
          {open && <Video360 slug={open} list={list} onNav={setOpen} onClose={() => { setOpen(null); swrMutate('videos:all'); }} />}
        </div>);
    }

    const DEMO_TOPICS = ['Why Did Ancient Cities Vanish?', 'Who Built the First Library?', 'What Happened to the Lost Army?', 'Why Did an Empire Fall in One Night?'];
    function VideoModal({ onClose, onSaved }) {
      const st = (swrData('settings:all') || {}).data, mode = st ? st.values['omni.mode'] : 'full';
      const [f, setF] = useState({ topic: '', minutes: st ? st.values['video.minutes'] : 10, start: 'edit' }), [busy, setBusy] = useState(false);
      const put = (k) => (v) => setF((o) => ({ ...o, [k]: v && v.target ? v.target.value : v }));
      const seed = () => { const n = (+ls.get('rsDemoSeq_video', 0) || 0) + 1; ls.set('rsDemoSeq_video', String(n));
        setF((o) => ({ ...o, topic: DEMO_TOPICS[(n - 1) % DEMO_TOPICS.length].replace('?', ' ' + n + '?'), minutes: [8, 10, 12][(n - 1) % 3], start: START_OPTS[(n - 1) % START_OPTS.length].value })); };
      const submit = (e) => { e.preventDefault(); setBusy(true);
        gsRun('createVideo', f).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); onSaved(r); }).catch(toastErr).finally(() => setBusy(false)); };
      const m = Number(f.minutes) || 0, cost = Math.round(m * perMin(mode));
      const preview = <>
        <div className="pv-label"><i className="fas fa-eye"></i> Preview</div>
        <div className="pv-card"><span className="pv-ava"><i className="fas fa-film"></i></span><span className="pv-who"><strong>{f.topic || 'New video'}</strong><small>{m ? m + ' minutes' : 'Length not set'} · {mode === 'hybrid' ? 'Hybrid motion' : 'Full motion'}</small></span></div>
        <div className="pv-label"><i className="fas fa-list-check"></i> Saving will</div>
        <ul className="pv-list">
          <li><i className="fas fa-folder-plus"></i><span>Create the video project</span></li>
          <li className={f.start === 'all' ? 'warn' : ''}><i className="fas fa-play"></i><span>{(START_OPTS.find((o) => o.value === f.start) || {}).label}</span></li>
          <li className={m ? '' : 'warn'}><i className="fas fa-dollar-sign"></i><span>Whole video ≈ <b>${cost}</b> at today's settings (budget stop applies)</span></li>
          {!f.topic && <li className="warn"><i className="fas fa-circle-exclamation"></i><span>Topic is still needed</span></li>}
        </ul></>;
      return (
        <Modal split icon="fa-film" title="New Video" onClose={onClose} preview={preview} onSeed={seed}
          foot={<><button type="button" className="btn btn-secondary" onClick={onClose}><i className="fas fa-xmark"></i> Cancel</button><SaveBtn busy={busy} form="vidForm" label="Create" icon="fa-plus" /></>}>
          <form id="vidForm" onSubmit={submit} className="form-grid">
            <div className="form-group form-full"><label><i className="fas fa-heading"></i> Topic *</label><textarea rows={3} value={f.topic} onChange={put('topic')} required minLength={5} maxLength={200} placeholder="A clear question, e.g. Why Did God Shorten Human Life?"></textarea></div>
            <div className="form-group"><label><i className="fas fa-clock"></i> Minutes</label><input type="number" min="1" max="60" step="0.5" value={f.minutes} onChange={put('minutes')} /></div>
            <SearchableDropdown label="Start" icon="fas fa-play" options={START_OPTS} value={f.start} onChange={put('start')} required />
          </form>
        </Modal>);
    }

    function UploadModal({ v, onClose, onDone }) {
      const [f, setF] = useState({ privacy: 'schedule', at: '', force: false }), [busy, setBusy] = useState(false);
      const submit = (e) => { e.preventDefault(); setBusy(true);
        const at = f.at ? new Date(f.at).toISOString().slice(0, 19) + 'Z' : '';
        gsRun('uploadVideo', v.slug, { privacy: f.privacy, publishAt: at, force: f.force }).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); onDone(); }).catch(toastErr).finally(() => setBusy(false)); };
      return (
        <Modal icon="fa-cloud-arrow-up" title="Upload to YouTube" onClose={onClose}
          foot={<><button type="button" className="btn btn-secondary" onClick={onClose}><i className="fas fa-xmark"></i> Cancel</button><SaveBtn busy={busy} form="upForm" label="Upload" icon="fa-cloud-arrow-up" /></>}>
          <form id="upForm" onSubmit={submit} className="form-grid">
            <SearchableDropdown label="Privacy" icon="fas fa-eye" options={PRIVACY_OPTS} value={f.privacy} onChange={(x) => setF((o) => ({ ...o, privacy: x }))} required />
            <div className="form-group"><label><i className="fas fa-calendar-days"></i> Publish at (optional, your time)</label><input type="datetime-local" value={f.at} onChange={(e) => setF((o) => ({ ...o, at: e.target.value }))} /></div>
            {v.url && <div className="form-full"><Toggle checked={f.force} onChange={(x) => setF((o) => ({ ...o, force: x }))} label="Upload again" sub="This video is already on YouTube" /></div>}
          </form>
        </Modal>);
    }

    // ============== Video 360 — record LEFT, tabs RIGHT ==============
    const EDITABLE = ['script_final.json', 'brief.json', 'bible.json', 'casting.json', 'shots.json', 'prompts.json', 'upload.json'];
    function Video360({ slug, list, onNav, onClose }) {
      const { data, mutate } = useSWR('360:video:' + slug, rd('getVideo', slug), { dedupeMs: 1500, refreshInterval: 6000, quiet: true });
      const v = data && data.success ? data.data : null, [tab, setTab] = useState('steps'), [up, setUp] = useState(false), [showEmpty, setShowEmpty] = useState(false);
      const i = list.indexOf(slug), step = (d) => { const s = list[i + d]; if (s) onNav(s); };
      const refresh = () => { mutate(); swrMutate('videos:all'); };
      useEffect(() => { document.body.classList.add('rs-locked'); return () => document.body.classList.remove('rs-locked'); }, []);
      useEffect(() => { const k = (e) => { if (_busy.n || document.querySelector('.modal-overlay')) return; if (e.key === 'Escape') onClose();
        if (e.target.closest('input, textarea, [contenteditable]')) return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
        document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [slug, list]);
      const run = (d, label, el) => confirmIt(label + '?', 'It runs on the server. You can close this window, the log keeps going.', 'Start').then((y) => y && act('runVideo', [slug, d], el, refresh));
      const stop = (el) => confirmIt('Stop this video?', 'Files made so far are kept.', 'Stop', true).then((y) => y && act('stopVideo', [slug], el, refresh));
      if (!v) return ReactDOM.createPortal(<div className="rs-layer v360-layer"><div className="modal v360"><div className="v360-pane"><TableSkeleton rows={8} columns={3} /></div></div></div>, document.body);
      const s = v.status, over = v.estimate && v.budget && v.estimate.usd > v.budget;
      const next = s === 'running' ? { l: 'Stop', i: 'fa-circle-stop', f: (el) => stop(el) } : s === 'draft' ? { l: 'Start to script check', i: 'fa-play', f: (el) => run({ until: 'edit' }, 'Write the script', el) }
        : s === 'ready' ? { l: 'Upload', i: 'fa-cloud-arrow-up', f: () => setUp(true) } : s === 'published' ? { l: 'Open on YouTube', i: 'fa-brands fa-youtube', f: () => window.open(v.url, '_blank', 'noopener') }
        : s === 'done' ? null : { l: s === 'failed' ? 'Retry' : 'Continue', i: 'fa-play', f: (el) => run({}, s === 'failed' ? 'Retry from the failed step' : 'Run the remaining steps', el) };
      const kpis = [['Progress', v.done + ' / ' + v.total, 'fa-list-check', 'steps', v.done === v.total ? 't-good' : ''], ['Spent', usd(v.spent), 'fa-dollar-sign', 'costs', 'c1'],
        ['Estimate', v.estimate ? usd(v.estimate.usd) : 'After scenes', 'fa-calculator', 'costs', over ? 't-danger' : 'c2'], ['Length', v.minutes + ' min', 'fa-clock', 'preview', 'c3']];
      const quick = [['Script check', 'fa-pen-nib', (el) => run({ until: 'edit' }, 'Run up to the script check', el)], ['Shot check', 'fa-camera', (el) => run({ until: 'prompts' }, 'Run up to the shot list check', el)],
        ['Run all', 'fa-play', (el) => run({}, 'Run every remaining step', el)], ['Preview', 'fa-images', (el) => act('previewVideo', [slug], el, () => { setTab('preview'); refresh(); })],
        ['Upload', 'fa-cloud-arrow-up', () => setUp(true)]];
      const cards = [['Video', 'fa-film', [['Topic', v.topic], ['Slug', v.slug], ['Minutes', v.minutes], ['Next step', cap(v.next)], ['Running job', v.job]]],
        ['YouTube', 'fa-brands fa-youtube', [['Link', v.url ? <a href={v.url} target="_blank" rel="noopener">{v.url.replace(/^https?:\/\//, '')}</a> : ''], ['Publish at', v.publishAt ? whenTxt(v.publishAt) : ''], ['Connected', v.ytReady ? 'Yes' : '']]],
        ['Money', 'fa-sack-dollar', [['Spent', usd(v.spent)], ['Estimate', v.estimate ? usd(v.estimate.usd) : ''], ['Budget per video', v.budget ? usd(v.budget) : '']]]];
      const tabs = [['steps', 'fa-list-check', 'Steps', v.done], ['log', 'fa-terminal', 'Log', ''], ['files', 'fa-file-code', 'Files', v.files.length], ['preview', 'fa-circle-play', 'Preview', ''],
        ['costs', 'fa-dollar-sign', 'Costs', v.ledger.length], ['activity', 'fa-clock-rotate-left', 'Activity', v.activity.length]];
      return ReactDOM.createPortal(
        <div className="rs-layer v360-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <div className="modal v360" role="dialog" aria-modal="true" aria-label={v.topic}>
            <div className="v360-head">
              <div className="v360-nav"><button type="button" aria-label="Previous video" disabled={i <= 0} onClick={() => step(-1)}><i className="fas fa-chevron-left"></i></button>
                <span>{i + 1} of {list.length || 1}</span><button type="button" aria-label="Next video" disabled={i < 0 || i >= list.length - 1} onClick={() => step(1)}><i className="fas fa-chevron-right"></i></button></div>
              <span className="v360-avatar"><i className="fas fa-film"></i></span>
              <div className="v360-id"><h3>{v.topic}</h3><span data-state dangerouslySetInnerHTML={{ __html: vPill(s) }}></span><small>{v.slug} · {v.minutes} min · created {whenTxt(v.created)}</small></div>
              <div className="v360-tools"><button type="button" className="btn btn-secondary" data-print aria-label="Guide for this window" title="Guide" onClick={() => openGuide('video360')}><i className="fas fa-book-open"></i></button>{next && <button type="button" className="btn btn-primary" onClick={(e) => next.f(e.currentTarget)}><i className={(next.i.indexOf('fa-brands') === 0 ? '' : 'fas ') + next.i}></i> {next.l}</button>}</div>
              <button type="button" className="close-btn" onClick={onClose} aria-label="Close"><i className="fas fa-xmark"></i></button>
            </div>
            <div className="v360-body">
              <aside className={'v360-side' + (showEmpty ? ' show-empty' : '')}>
                <div className="v360-kpis">{kpis.map(([l, val, ic, t, tint]) => <button key={l} type="button" className={'v360-kpi ' + tint} onClick={() => setTab(t)}>
                  <span className="v360-kpi-ico"><i className={'fas ' + ic}></i></span><span className="v360-kpi-txt"><small>{l}</small><b>{val}</b></span></button>)}</div>
                <div className="v360-quick">{quick.map(([l, ic, f]) => <button key={l} type="button" disabled={s === 'running' && l !== 'Preview'} onClick={(e) => f(e.currentTarget)}><i className={'fas ' + ic}></i> {l}</button>)}
                  {s === 'running' && <button type="button" onClick={(e) => stop(e.currentTarget)}><i className="fas fa-circle-stop"></i> Stop</button>}</div>
                {over && <div className="v360-warn"><i className="fas fa-triangle-exclamation"></i> The estimate is above the budget per video — the run stops before media spend. Raise the budget in Settings or shorten the video.</div>}
                <div className="v360-dhead"><i className="fas fa-circle-info"></i> Details</div>
                <div className="v360-groups">{cards.map(([t, ic, rows]) => <div className="v360-group" key={t}><h5><i className={(ic.indexOf('fa-brands') === 0 ? '' : 'fas ') + ic}></i> {t}</h5>
                  <dl className="v360-details">{rows.map(([k, val]) => <div key={k} className={val === '' || val == null ? 'empty' : ''}><dt>{k}</dt><dd>{val === '' || val == null ? '—' : val}</dd></div>)}</dl></div>)}</div>
                <button type="button" className="btn btn-secondary" data-show-empty onClick={() => setShowEmpty(!showEmpty)}><i className={'fas ' + (showEmpty ? 'fa-eye-slash' : 'fa-eye')}></i> {showEmpty ? 'Hide' : 'Show'} empty fields</button>
                <p className="v360-meta"><i className="fas fa-clock"></i> Created {whenTxt(v.created)}</p>
              </aside>
              <section className="v360-main">
                <div className="v360-tabs" role="tablist">{tabs.map(([k, ic, l, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
                  <i className={'fas ' + ic}></i> {l} <em>{n === '' ? '' : n}</em></button>)}</div>
                <div className="v360-pane" hidden={tab !== 'steps'}><StepsTab v={v} run={run} /></div>
                <div className="v360-pane" hidden={tab !== 'log'}>{tab === 'log' && <LogTab slug={slug} running={s === 'running'} />}</div>
                <div className="v360-pane" hidden={tab !== 'files'}>{tab === 'files' && <FilesTab v={v} run={run} />}</div>
                <div className="v360-pane" hidden={tab !== 'preview'}>{tab === 'preview' && <PreviewTab v={v} onPreview={(el) => act('previewVideo', [slug], el, refresh)} onUpload={() => setUp(true)} />}</div>
                <div className="v360-pane" hidden={tab !== 'costs'}><CostsTab v={v} shown={tab === 'costs'} /></div>
                <div className="v360-pane" hidden={tab !== 'activity'}>
                  <div className="v360-bar"><div className="v360-left"><div className="v360-figs">Every change and run on this video, newest first</div></div></div>
                  <MiniTable shown={tab === 'activity'} rows={v.activity} what="activity" columns={[{ title: 'Time', field: 'Timestamp', width: 170, formatter: (x) => fmtWhen(x.getValue()) },
                    { title: 'User', field: 'User', width: 120 }, { title: 'Action', field: 'Action', width: 160, formatter: (x) => pill(x.getValue()) }, { title: 'Details', field: 'Details', minWidth: 200, formatter: (x) => esc(x.getValue()) }]} /></div>
              </section>
            </div>
          </div>
          {up && <UploadModal v={v} onClose={() => setUp(false)} onDone={() => { setUp(false); refresh(); }} />}
        </div>, document.body);
    }

    function StepsTab({ v, run }) {
      const busy = v.status === 'running';
      return <>
        <div className="v360-bar"><div className="v360-left"><div className="v360-figs">Done <b>{v.done}</b> of <b>{v.total}</b> · next <b>{cap(v.next)}</b></div></div>
          <div className="v360-acts"><button type="button" className="btn btn-primary" disabled={busy || !v.next} onClick={(e) => run({}, 'Run every remaining step', e.currentTarget)}><i className="fas fa-play"></i> Run remaining</button></div></div>
        <ol className="step-list">{v.steps.map((x, n) => <li key={x.step} className={x.done ? 'is-done' : x.step === v.next ? (busy ? 'is-now' : 'is-next') : ''}>
          <span className="step-n">{x.done ? <i className="fas fa-check"></i> : x.step === v.next && busy ? <i className="fas fa-spinner fa-spin"></i> : n + 1}</span>
          <span className="step-txt"><b>{cap(x.step)} <small>· {x.role}</small></b><small>{x.job}{x.done ? ' · ' + whenTxt(x.done) : ''}</small></span>
          <span className="step-acts">
            <button type="button" className="act act-edit" title={'Run only ' + x.step} aria-label={'Run only ' + x.step} disabled={busy} onClick={(e) => run({ only: x.step }, 'Run only the ' + x.step + ' step', e.currentTarget)}><i className="fas fa-play"></i></button>
            {x.done && <button type="button" className="act act-read" title={'Redo from ' + x.step} aria-label={'Redo from ' + x.step} disabled={busy} onClick={(e) => run({ redo: x.step }, 'Redo ' + x.step + ' and every step after it (unchanged media is reused)', e.currentTarget)}><i className="fas fa-rotate-right"></i></button>}
          </span></li>)}</ol>
      </>;
    }

    function LogTab({ slug, running }) {
      const { data, mutate } = useSWR('360:log:' + slug, rd('getVideoLog', slug, 400), { dedupeMs: 1500, refreshInterval: running ? 4000 : 0, quiet: true });
      const pre = useRef(null), d = data && data.success ? data.data : null;
      useEffect(() => { if (pre.current) pre.current.scrollTop = pre.current.scrollHeight; }, [d && d.log]);
      return <>
        <div className="v360-bar"><div className="v360-left"><div className="v360-figs">{running ? <><i className="fas fa-circle live-dot"></i> Live — refreshes every 4 seconds</> : 'Last 400 lines of the run log'}</div></div>
          <div className="v360-acts"><button type="button" className="btn btn-secondary icon" aria-label="Refresh" title="Refresh" onClick={() => mutate()}><i className="fas fa-rotate"></i></button>
            <button type="button" className="btn btn-secondary icon" aria-label="Download log" title="Download log" disabled={!d} onClick={() => download(slug + '-run.log', d.log, 'text/plain')}><i className="fas fa-download"></i></button></div></div>
        {!d ? <TableSkeleton rows={6} columns={1} /> : d.log ? <pre ref={pre} className="log-pre">{d.log}</pre> : <div className="v360-empty"><i className="fas fa-terminal"></i><p>Nothing has run yet</p></div>}
      </>;
    }

    function FilesTab({ v, run }) {
      const [name, setName] = useState(v.files.indexOf('script_final.json') >= 0 ? 'script_final.json' : v.files[0] || ''), [text, setText] = useState(null), [orig, setOrig] = useState(''), [busy, setBusy] = useState(false);
      const edit = EDITABLE.indexOf(name) >= 0;
      useEffect(() => { if (!name) return; setText(null);
        gsCall('getVideoFile', [v.slug, name]).then((r) => { const t = r && r.success ? r.data : (r && r.message) || ''; let s = t; if (/\.json$/.test(name)) { try { s = JSON.stringify(JSON.parse(t), null, 2); } catch (e) {} } setText(s); setOrig(s); }).catch(toastErr); }, [name, v.slug]);
      const save = (e) => { const el = e.currentTarget; setBusy(true);
        act('saveVideoFile', [v.slug, name, text], el, (r) => { setOrig(text); if (r.redo) confirmIt('Use the change now?', 'Redo "' + r.redo + '" and every step after it. Unchanged media is reused, never paid twice.', 'Redo')
          .then((y) => y && act('runVideo', [v.slug, { redo: r.redo }], null)); }).finally(() => setBusy(false)); };
      if (!v.files.length) return <div className="v360-empty"><i className="fas fa-file-code"></i><p>No files yet — run the first steps</p></div>;
      return <>
        <div className="v360-bar"><div className="v360-left"><div className="file-pick"><SearchableDropdown bare options={v.files.map((f) => ({ value: f, label: f + (EDITABLE.indexOf(f) >= 0 ? '  ·  editable' : '') }))} value={name} onChange={(x) => x && setName(x)} placeholder="Pick a file" required /></div></div>
          <div className="v360-acts">{edit && <button type="button" className="btn btn-primary" disabled={busy || text === orig || v.status === 'running'} onClick={save}><i className={'fas ' + (busy ? 'fa-spinner fa-spin' : 'fa-floppy-disk')}></i> Save</button>}
            <button type="button" className="btn btn-secondary icon" aria-label="Download" title="Download" disabled={text == null} onClick={() => download(name, text, 'text/plain')}><i className="fas fa-download"></i></button></div></div>
        {text == null ? <TableSkeleton rows={8} columns={1} /> : edit ? <textarea className="code-area" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label={name}></textarea> : <pre className="log-pre">{text}</pre>}
      </>;
    }

    function PreviewTab({ v, onPreview, onUpload }) {
      const t = useMemo(() => Date.now(), [v.hasFinal, v.hasThumb, v.hasPreview, v.done]);
      return <>
        <div className="v360-bar"><div className="v360-left"><div className="v360-figs">{v.hasFinal ? 'Final video is ready' : 'The final video appears after the render step'}</div></div>
          <div className="v360-acts"><button type="button" className="btn btn-secondary" onClick={(e) => onPreview(e.currentTarget)}><i className="fas fa-images"></i> Contact sheet</button>
            {v.hasFinal && <button type="button" className="btn btn-primary" onClick={onUpload}><i className="fas fa-cloud-arrow-up"></i> Upload</button>}</div></div>
        <div className="pv-grid">
          {v.hasFinal ? <video className="pv-video" controls preload="metadata" src={'/media/' + v.slug + '/final.mp4?t=' + t}></video> : <div className="v360-empty"><i className="fas fa-film"></i><p>No final video yet</p></div>}
          {v.hasThumb && <figure className="pv-fig"><img src={'/media/' + v.slug + '/thumbnail.jpg?t=' + t} alt="Thumbnail" /><figcaption>Thumbnail</figcaption></figure>}
          {v.hasPreview && <figure className="pv-fig"><img src={'/media/' + v.slug + '/build/preview.jpg?t=' + t} alt="Contact sheet" /><figcaption>Contact sheet</figcaption></figure>}
        </div>
      </>;
    }

    function CostsTab({ v, shown }) {
      const by = Object.keys(v.spentBy || {});
      return <>
        <div className="v360-bar"><div className="v360-left"><div className="v360-figs">Spent <b>{usd(v.spent)}</b>{v.estimate && <> · estimate <b>{usd(v.estimate.usd)}</b></>}{v.budget && <> · budget <b>{usd(v.budget)}</b></>}{by.map((k) => <span key={k}>{cap(k)} <b>{usd(v.spentBy[k])}</b></span>)}</div></div></div>
        <MiniTable shown={shown} rows={v.ledger} what="costs" columns={[{ title: 'Time', field: 'ts', width: 170, formatter: (x) => fmtWhen(x.getValue()) }, { title: 'Kind', field: 'kind', width: 110 },
          { title: 'Model', field: 'model', minWidth: 160 }, { title: 'Step', field: 'step', width: 110 }, { title: 'USD', field: 'usd', width: 100, hozAlign: 'right', formatter: (x) => usd(x.getValue()), bottomCalc: 'sum', bottomCalcFormatter: (x) => usd(x.getValue()) }]} />
      </>;
    }

    // ============== Topic queue ==============
    const Q_BLANK = { search: '', state: '' }, QSTAGES = [['', 'All', 'var(--navy-primary)'], ['pending', 'Waiting', 'var(--navy-accent)'], ['taken', 'In progress', 'var(--warning)'], ['done', 'Done', 'var(--success)'], ['failed', 'Failed', 'var(--danger)']];
    function QueueView() {
      const { data, error, mutate } = useSWR('queue:all', rd('getQueue'), { dedupeMs: 4000, refreshInterval: 20000 });
      const all = useMemo(() => (data ? okData(data).map((x) => ({ ...x, state: x.status })) : undefined), [data]);
      const L = useListFilters(Q_BLANK, null, [['state', 'state']], ['topic']), anyRef = useRef(false); anyRef.current = L.any;
      const counts = useMemo(() => { const n = { '': 0 }; (all || []).forEach((r) => { if (!L.f.search || r.topic.toLowerCase().includes(L.f.search.toLowerCase())) { n['']++; n[r.state] = (n[r.state] || 0) + 1; } }); return n; }, [all, L.f.search]);
      const el = useRef(null), acts = useRef({}), [c, setC] = useState({ shown: 0, total: 0, sel: 0 }), [add, setAdd] = useState(false), [open, setOpen] = useState(null);
      const remove = (topics, el) => confirmIt('Remove ' + topics.length + ' topic(s)?', 'Only waiting topics are removed.', 'Remove', true).then((y) => y && act('deleteQueue', [topics], el));
      acts.current = {
        start: (x, b) => confirmIt('Make this video now?', 'It creates the video and runs every step on the server.', 'Start').then((y) => y && act('startQueueItem', [x.topic], b)),
        del: (x, b) => remove([x.topic], b), view: (x) => setOpen(x.slug),
      };
      const tRef = useTabulator(el, all, 'queue', (d) => {
        const t = new Tabulator(el.current, tbOpts({ data: d, index: 'topic', persistenceID: 'queue-v1', placeholder: emptyMsg(anyRef, 'topics'), initialSort: [{ column: 'added', dir: 'desc' }],
          columns: [
            { title: 'Topic', field: 'topic', minWidth: 260, responsive: 0, formatter: (x) => '<b>' + esc(x.getValue()) + '</b>' },
            { title: 'Min', field: 'minutes', width: 76, hozAlign: 'right', responsive: 3, formatter: (x) => esc(x.getValue() || 'default') },
            { title: 'Queue', field: 'state', width: 130, responsive: 0, formatter: (x) => pill(cap(x.getValue() === 'pending' ? 'waiting' : x.getValue() === 'taken' ? 'in progress' : x.getValue()), x.getValue() === 'failed' ? 'bad' : x.getValue() === 'done' ? 'ok' : x.getValue() === 'pending' ? 'off' : '') },
            { title: 'Video', field: 'video', width: 150, responsive: 2, formatter: (x) => (x.getValue() ? vPill(x.getValue()) : '<span class="tb-na">—</span>'), accessorDownload: (v) => (v ? vName(v) : '') },
            { title: 'Added', field: 'added', width: 160, responsive: 3, formatter: (x) => fmtWhen(x.getValue()), accessorDownload: (v) => String(v || '').replace('T', ' ').slice(0, 16) },
            { title: 'Actions', field: '_act', width: 120, hozAlign: 'center', headerSort: false, download: false, responsive: 0, cellClick: onAct(acts),
              formatter: (x) => { const r = x.getData(); return '<div class="actions-cell">' + (r.slug ? actBtn('view', 'fa-eye', 'Open video', 'act-read') : actBtn('start', 'fa-play', 'Make video now', 'act-edit', r.state !== 'pending'))
                + actBtn('del', 'fa-trash', 'Remove', 'act-del', r.state !== 'pending') + '</div>'; } },
          ] }, true));
        trackCounts(t, setC); return t;
      }, L.args);
      const sel = () => (tRef.current ? tRef.current.getSelectedData().filter((x) => x.state === 'pending').map((x) => x.topic) : []);
      const doc = (t) => listDoc(t, 'Topic Queue', [{ title: 'Topic', field: 'topic', bold: true }, { title: 'Minutes', field: 'minutes', align: 'right' }, { title: 'Queue', field: 'state' }, { title: 'Added', get: (r) => String(r.added || '').replace('T', ' ').slice(0, 16) }],
        [L.f.search && 'Search "' + L.f.search + '"', L.f.state]);
      usePageActions([{ icon: 'fa-plus', label: 'Add Topic', primary: true, onClick: () => setAdd(true) },
        { icon: 'fa-wand-magic-sparkles', label: 'Fill with ideas', onClick: (el) => confirmIt('Let the Producer add 5 topics?', 'One quick text call to Gemini (a cent or two).', 'Add 5').then((y) => y && act('fillQueue', [5], el)) },
        { icon: 'fa-robot', label: 'Run autopilot now', onClick: (el) => confirmIt('Make the next video now?', 'Autopilot takes the next waiting topic and makes the whole video, then uploads it if auto upload is on.', 'Start').then((y) => y && act('runAutopilotNow', [], el)) },
        ...importActs('bulkImportQueue', 'topics'), ...exportActs(() => tRef.current, 'topic_queue', doc)], [L.f]);
      if (error && !data) return <LoadError onRetry={() => mutate()} />;
      return (
        <div className="data-section page-enter" onClick={(e) => e.target.closest('[data-clear]') && L.reset()}>
          <HfStrip active={L.active}><HfSearch value={L.f.search} onChange={(v) => L.set('search', v)} ph="Search topics…" /><HfClear onClick={L.reset} /></HfStrip>
          <Pipeline value={L.f.state} onPick={(k) => L.set('state', k)} stages={QSTAGES.map(([k, label, tone]) => ({ k, label, tone, n: counts[k] || 0 }))} />
          {!all && <TableSkeleton rows={6} columns={4} />}
          <div className={all ? '' : 'is-hidden'}>
            <BulkBar c={c} what="topics"><button className="tb-bulk-btn danger" disabled={!c.sel} onClick={(e) => { const s = sel(); s.length ? remove(s, e.currentTarget) : rsErr('Only waiting topics can be removed'); }}><i className="fas fa-trash"></i> Remove</button></BulkBar>
            <div ref={el} className="tb-table"></div></div>
          {add && <TopicModal onClose={() => setAdd(false)} />}
          {open && <Video360 slug={open} list={(all || []).filter((x) => x.slug).map((x) => x.slug)} onNav={setOpen} onClose={() => { setOpen(null); mutate(); }} />}
        </div>);
    }

    function TopicModal({ onClose, preset }) {
      const [f, setF] = useState({ topic: preset || '', minutes: '' }), [busy, setBusy] = useState(false);
      const seed = () => { const n = (+ls.get('rsDemoSeq_topic', 0) || 0) + 1; ls.set('rsDemoSeq_topic', String(n)); setF({ topic: DEMO_TOPICS[(n - 1) % DEMO_TOPICS.length].replace('?', ' ' + n + '?'), minutes: [8, 10, 12][(n - 1) % 3] }); };
      const submit = (e) => { e.preventDefault(); setBusy(true); gsRun('addQueue', f).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); onClose(); }).catch(toastErr).finally(() => setBusy(false)); };
      return (
        <Modal icon="fa-list-check" title="Add Topic" onClose={onClose} onSeed={seed}
          foot={<><button type="button" className="btn btn-secondary" onClick={onClose}><i className="fas fa-xmark"></i> Cancel</button><SaveBtn busy={busy} form="topicForm" label="Add" icon="fa-plus" /></>}>
          <form id="topicForm" onSubmit={submit} className="form-grid">
            <div className="form-group form-full"><label><i className="fas fa-heading"></i> Topic *</label><input value={f.topic} onChange={(e) => setF((o) => ({ ...o, topic: e.target.value }))} required minLength={5} maxLength={200} placeholder="A clear question" /></div>
            <div className="form-group"><label><i className="fas fa-clock"></i> Minutes (blank = default)</label><input type="number" min="1" max="60" step="0.5" value={f.minutes} onChange={(e) => setF((o) => ({ ...o, minutes: e.target.value }))} /></div>
          </form>
        </Modal>);
    }

    // ============== Ideas ==============
    function IdeasView() {
      const { data, error, mutate } = useSWR('ideas:all', rd('getIdeas'), { dedupeMs: 10000 });
      const rows = useMemo(() => (data ? withTs(okData(data), 'at') : undefined), [data]);
      const el = useRef(null), acts = useRef({}), [c, setC] = useState({ shown: 0, total: 0 }), [q, setQ] = useState(''), dq = useDeferredValue(q);
      acts.current = {
        queue: (x, b) => act('addQueue', [{ topic: x.title }], b),
        make: (x, b) => confirmIt('Make this video now?', 'Creates the video and runs it up to the script check.', 'Start').then((y) => y && act('createVideo', [{ topic: x.title, start: 'edit' }], b)),
      };
      const args = useMemo(() => prepFilter({ search: dq }, [], ['title', 'angle', 'hook']), [dq]);
      const tRef = useTabulator(el, rows, 'ideas', (d) => {
        const t = new Tabulator(el.current, tbOpts({ data: d, persistenceID: 'ideas-v1', placeholder: '<span class="tb-empty"><i class="fas fa-lightbulb"></i> No ideas yet — press Get Ideas</span>', initialSort: [{ column: 'at', dir: 'desc' }],
          columns: [
            { title: 'Title', field: 'title', minWidth: 240, responsive: 0, formatter: (x) => '<b>' + esc(x.getValue()) + '</b>' },
            { title: 'Angle', field: 'angle', minWidth: 220, responsive: 2, formatter: (x) => esc(x.getValue()) },
            { title: 'Hook question', field: 'hook', minWidth: 200, responsive: 3, formatter: (x) => esc(x.getValue()) },
            { title: 'Pitched', field: 'at', width: 150, responsive: 3, formatter: (x) => fmtWhen(x.getValue()) },
            { title: 'Actions', field: '_act', width: 110, hozAlign: 'center', headerSort: false, download: false, responsive: 0, cellClick: onAct(acts),
              formatter: () => '<div class="actions-cell">' + actBtn('queue', 'fa-list-check', 'Add to queue', 'act-read') + actBtn('make', 'fa-play', 'Make video now', 'act-edit') + '</div>' },
          ] }));
        trackCounts(t, setC); return t;
      }, args);
      const doc = (t) => listDoc(t, 'Video Ideas', [{ title: 'Title', field: 'title', bold: true }, { title: 'Angle', field: 'angle' }, { title: 'Hook', field: 'hook' }], [q && 'Search "' + q + '"']);
      usePageActions([{ icon: 'fa-wand-magic-sparkles', label: 'Get Ideas', primary: true, onClick: (el) => confirmIt('Ask the Producer for 10 ideas?', 'One text call to Gemini (about a cent). Topics already made are skipped.', 'Get ideas').then((y) => y && act('makeIdeas', [10], el)) },
        ...exportActs(() => tRef.current, 'video_ideas', doc)], [q]);
      if (error && !data) return <LoadError onRetry={() => mutate()} />;
      return (
        <div className="data-section page-enter">
          <HfStrip active={0}><HfSearch value={q} onChange={setQ} ph="Search ideas…" /></HfStrip>
          {!rows && <TableSkeleton rows={6} columns={3} />}
          <div className={rows ? '' : 'is-hidden'}><BulkBar c={c} what="ideas" note="Producer pitches — add the good ones to the queue" /><div ref={el} className="tb-table"></div></div>
        </div>);
    }

    // ============== Activity Logs — read only ==============
    const LOG_BLANK = { search: '', action: '', from: '', to: '' };
    function LogsView({ seed }) {
      const { data, error, mutate } = useSWR('logs:all', rd('getLogs'), { dedupeMs: 10000 });
      const rows = useMemo(() => (data ? withTs(okData(data), 'Timestamp') : undefined), [data]);
      const actions = useMemo(() => [...new Set((rows || []).map((l) => l.Action))].filter(Boolean).sort(), [rows]);
      const L = useListFilters(LOG_BLANK, seed, [['action', 'Action']], ['User', 'Action', 'Details', 'Slug']), anyRef = useRef(false); anyRef.current = L.any;
      const el = useRef(null), [c, setC] = useState({ shown: 0, total: 0 });
      const tRef = useTabulator(el, rows, 'logs', (d) => {
        const t = new Tabulator(el.current, tbOpts({ data: d, persistenceID: 'logs-v1', placeholder: emptyMsg(anyRef, 'entries'), initialSort: [{ column: 'Timestamp', dir: 'desc' }],
          rowFormatter: (row) => { const a = row.getData().Action || ''; if (/fail|blocked|skipped/i.test(a)) row.getElement().classList.add('row-bad'); },
          columns: [
            { title: 'Time', field: 'Timestamp', minWidth: 160, responsive: 1, formatter: (x) => fmtWhen(x.getValue()), accessorDownload: (v) => String(v).replace('T', ' ').slice(0, 16) },
            { title: 'User', field: 'User', minWidth: 120, responsive: 0, formatter: (x) => '<span class="tb-user"><span class="tb-ava">' + esc(initials(x.getValue())) + '</span><b>' + esc(x.getValue()) + '</b></span>' },
            { title: 'Action', field: 'Action', minWidth: 160, responsive: 0, formatter: (x) => pill(x.getValue(), /fail|blocked|skipped/i.test(x.getValue()) ? 'bad' : '') },
            { title: 'Details', field: 'Details', minWidth: 240, responsive: 2, formatter: (x) => esc(x.getValue()) },
          ] }));
        trackCounts(t, setC); return t;
      }, L.args);
      const doc = (t) => listDoc(t, 'Activity Log', [{ title: 'Time', get: (r) => String(r.Timestamp).replace('T', ' ').slice(0, 16) }, { title: 'User', field: 'User', bold: true }, { title: 'Action', field: 'Action' }, { title: 'Details', field: 'Details' }],
        [L.f.search && 'Search "' + L.f.search + '"', L.f.action, (L.f.from || L.f.to) && (L.f.from || '…') + ' → ' + (L.f.to || '…')]);
      usePageActions(exportActs(() => tRef.current, 'activity_logs', doc), [L.f]);
      if (error && !data) return <LoadError onRetry={() => mutate()} />;
      return (
        <div className="data-section page-enter" onClick={(e) => e.target.closest('[data-clear]') && L.reset()}>
          <HfStrip active={L.active}>
            <HfSearch value={L.f.search} onChange={(v) => L.set('search', v)} ph="Search user, action, details…" />
            <HfPick icon="fa-bolt" value={L.f.action} onChange={(v) => L.set('action', v)} all="All actions" options={actions} />
            <HfDates from={L.f.from} to={L.f.to} set={L.set} />
            <HfClear onClick={L.reset} />
          </HfStrip>
          {!rows && <TableSkeleton rows={8} columns={4} />}
          <div className={rows ? '' : 'is-hidden'}><BulkBar c={c} what="entries" note="Audit trail — read only" /><div ref={el} className="tb-table"></div></div>
        </div>);
    }

    // ============== Settings — one sidebar row, own list on the left, section in #hash ==============
    const SET_SECS = [['gemini', 'fa-key', 'Gemini API', 'Key and test'], ['channel', 'fa-tv', 'Channel', 'Name, niche, voice lines'], ['video', 'fa-sliders', 'Video & Budget', 'Length, motion, cost cap'],
      ['youtube', 'fa-brands fa-youtube', 'YouTube', 'Connect, schedule, privacy'], ['mcp', 'fa-plug-circle-bolt', 'MCP', 'Claude Code / Codex'], ['autopilot', 'fa-robot', 'Autopilot', 'Days, time, queue'], ['intro', 'fa-clapperboard', 'Branded Intro', 'Channel opener clip'],
      ['server', 'fa-server', 'Server', 'Disk, folder, version']];
    const ico = (i) => (i.indexOf('fa-brands') === 0 ? i : 'fas ' + i);
    function SettingsView() {
      const { data, error, mutate } = useSWR('settings:all', rd('getSettings'), { dedupeMs: 5000 });
      const hashSec = () => { const h = location.hash.slice(1); return SET_SECS.some((x) => x[0] === h) ? h : 'gemini'; };
      const [sec, setSec] = useState(hashSec);
      useEffect(() => { const f = () => setSec(hashSec()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
      const pick = (k) => { history.replaceState(null, '', '#' + k); setSec(k); };
      if (error && !data) return <LoadError onRetry={() => mutate()} />;
      const s = data && data.success ? data.data : null;
      const S = { gemini: GeminiSec, channel: ChannelSec, video: VideoSec, youtube: YouTubeSec, mcp: McpSec, autopilot: AutopilotSec, intro: IntroSec, server: ServerSec }[sec];
      return (
        <div className="set-app page-enter">
          <nav className="set-nav" aria-label="Settings sections">{SET_SECS.map(([k, ic, t, sub]) => (
            <button key={k} type="button" className={sec === k ? 'active' : ''} onClick={() => pick(k)}><span className="set-nav-ico"><i className={ico(ic)}></i></span><span className="set-nav-txt"><strong>{t}</strong><small>{sub}</small></span></button>))}</nav>
          <div className="set-main" key={sec}>{!s ? <TableSkeleton rows={5} columns={2} /> : <S s={s} />}</div>
        </div>);
    }
    // one form per section: values keyed "section.key", Save sends only the changed ones
    function useSetForm(s, keys) {
      const init = () => Object.fromEntries(keys.map((k) => [k, s.values[k]])), [f, setF] = useState(init), [busy, setBusy] = useState(false);
      useEffect(() => setF(init()), [s]);
      const put = (k) => (v) => setF((o) => ({ ...o, [k]: v && v.target ? (v.target.type === 'number' ? v.target.value : v.target.value) : v }));
      const dirty = keys.filter((k) => JSON.stringify(f[k]) !== JSON.stringify(s.values[k]));
      const save = (e) => { e && e.preventDefault(); if (!dirty.length) return toastOk('Nothing changed'); setBusy(true);
        gsRun('saveSettings', Object.fromEntries(dirty.map((k) => [k, f[k]]))).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); }).catch(toastErr).finally(() => setBusy(false)); };
      return { f, put, save, busy, dirty };
    }
    const SetFoot = ({ F, id }) => <div className="set-foot"><span className="set-dirty">{F.dirty.length ? F.dirty.length + ' unsaved change(s)' : 'All saved'}</span><SaveBtn busy={F.busy} form={id} /></div>;
    const Txt = ({ F, k, label, icon, area, max, ...p }) => <div className={'form-group' + (area ? ' form-full' : '')}><label><i className={'fas ' + icon}></i> {label}</label>
      {area ? <textarea rows={3} maxLength={max} value={F.f[k] == null ? '' : F.f[k]} onChange={F.put(k)} {...p}></textarea> : <input maxLength={max} value={F.f[k] == null ? '' : F.f[k]} onChange={F.put(k)} {...p} />}</div>;

    function GeminiSec({ s }) {
      const [key, setKey] = useState(''), [busy, setBusy] = useState(false);
      const save = (e) => { e.preventDefault(); setBusy(true); gsRun('saveGeminiKey', key).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); setKey(''); }).catch(toastErr).finally(() => setBusy(false)); };
      return <Panel icon="fa-key" title="Gemini API" sub="Every crew step runs on this key. Use a key from a Google project with billing on." right={<GuideLink k="gemini" />}>
        <div className="set-status">{s.key.set ? <span className="tb-pill ok"><i></i>Key saved · ends with {s.key.tail}</span> : <span className="tb-pill bad"><i></i>No key yet</span>}
          {s.key.set && <button type="button" className="btn btn-secondary" onClick={(e) => act('testGemini', [], e.currentTarget)}><i className="fas fa-plug-circle-check"></i> Test key</button>}</div>
        <form id="gemForm" onSubmit={save} className="form-grid">
          <div className="form-group form-full"><label><i className="fas fa-key"></i> {s.key.set ? 'Replace the key' : 'API key'} *</label><PwdInput value={key} onChange={(e) => setKey(e.target.value)} required minLength={30} autoComplete="off" placeholder="Paste the key from aistudio.google.com/apikey" /></div>
        </form>
        <div className="set-foot"><a className="set-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener"><i className="fas fa-arrow-up-right-from-square"></i> Get a key</a><SaveBtn busy={busy} form="gemForm" /></div>
      </Panel>;
    }
    function ChannelSec({ s }) {
      const F = useSetForm(s, ['channel.name', 'channel.niche', 'channel.audience', 'channel.language', 'channel.speech_language', 'channel.intro_line', 'channel.cta']);
      return <Panel icon="fa-tv" title="Channel" sub="The writers and the voice use these on every video." right={<GuideLink k="channel" />}>
        <form id="chForm" onSubmit={F.save} className="form-grid">
          <Txt F={F} k="channel.name" label="Channel name" icon="fa-signature" max={60} required />
          <Txt F={F} k="channel.language" label="Language" icon="fa-language" max={40} />
          <Txt F={F} k="channel.speech_language" label="Voice language code" icon="fa-microphone" max={12} placeholder="en-US" />
          <Txt F={F} k="channel.niche" label="Niche" icon="fa-compass" area max={500} />
          <Txt F={F} k="channel.audience" label="Audience" icon="fa-users" area max={300} />
          <Txt F={F} k="channel.intro_line" label="Intro line (after the hook)" icon="fa-clapperboard" area max={300} />
          <Txt F={F} k="channel.cta" label="Closing call to action" icon="fa-bullhorn" area max={300} />
        </form><SetFoot F={F} id="chForm" /></Panel>;
    }
    function VideoSec({ s }) {
      const F = useSetForm(s, ['video.minutes', 'omni.mode', 'omni.clips', 'omni.resolution', 'budget.max_usd', 'autopilot.minutes', 'autopilot.fill_from_ideas']);
      const m = Number(F.f['video.minutes']) || 0;
      return <Panel icon="fa-sliders" title="Video & Budget" sub={'A ' + m + '-minute video costs about $' + Math.round(m * perMin(F.f['omni.mode'])) + ' at these settings.'} right={<GuideLink k="video" />}>
        <form id="vidSet" onSubmit={F.save} className="form-grid">
          <Txt F={F} k="video.minutes" label="Default length (minutes)" icon="fa-clock" type="number" min="1" max="60" step="0.5" />
          <Txt F={F} k="budget.max_usd" label="Budget per video (USD)" icon="fa-sack-dollar" type="number" min="1" max="2000" step="1" />
          <SearchableDropdown label="Motion" icon="fas fa-film" options={[{ value: 'full', label: 'Full — every scene a moving clip (about $5.4 / min)' }, { value: 'hybrid', label: 'Hybrid — only key moments move (about $1.6 / min)' }]} value={F.f['omni.mode']} onChange={F.put('omni.mode')} required />
          <SearchableDropdown label="Clip resolution" icon="fas fa-expand" options={[{ value: '720p', label: '720p (reference look)' }, { value: '1080p', label: '1080p (+50% clip cost)' }]} value={F.f['omni.resolution']} onChange={F.put('omni.resolution')} required />
          {F.f['omni.mode'] === 'hybrid' && <Txt F={F} k="omni.clips" label="Moving clips per video (hybrid)" icon="fa-clapperboard" type="number" min="1" max="300" />}
          <Txt F={F} k="autopilot.minutes" label="Autopilot video length (minutes)" icon="fa-robot" type="number" min="1" max="60" step="0.5" />
          <div className="form-full"><Toggle checked={F.f['autopilot.fill_from_ideas']} onChange={F.put('autopilot.fill_from_ideas')} label="Empty queue → Producer pitches topics" sub="Autopilot never stops for lack of a topic" /></div>
        </form><SetFoot F={F} id="vidSet" /></Panel>;
    }
    function YouTubeSec({ s }) {
      const F = useSetForm(s, ['youtube.auto_upload', 'youtube.privacy', 'youtube.days', 'youtube.times', 'youtube.timezone', 'youtube.min_lead_hours', 'youtube.playlist_id']);
      const [url, setUrl] = useState(''), [paste, setPaste] = useState(''), [busy, setBusy] = useState('');
      const tz = useMemo(() => s.timezones.map((z) => ({ value: z, label: z })), [s.timezones]);
      const secret = (file) => { setBusy('secret'); file.text().then((t) => gsRun('saveClientSecret', t)).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); }).catch(toastErr).finally(() => setBusy('')); };
      const start = (el) => act('youtubeAuthStart', [], el, (r) => setUrl(r.url));
      const finish = (e) => { e.preventDefault(); setBusy('finish'); gsRun('youtubeAuthFinish', paste).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); setUrl(''); setPaste(''); }).catch(toastErr).finally(() => setBusy('')); };
      const ch = s.channel || {};
      return <>
        <Panel icon="fa-plug" title="Connect the channel" sub="One time. Use the Google account that owns the new channel." right={<GuideLink k="youtube" />}>
          <div className="set-status">{s.youtube ? <span className="tb-pill ok"><i></i>Connected{ch.title ? ' · ' + ch.title : ''}{ch.subscribers ? ' · ' + ch.subscribers + ' subscribers' : ''}</span> : <span className="tb-pill bad"><i></i>Not connected</span>}
            {s.youtube && <button type="button" className="btn btn-secondary" onClick={(e) => act('youtubeCheck', [], e.currentTarget)}><i className="fas fa-rotate"></i> Check</button>}</div>
          <ol className="yt-steps">
            <li><b>Google Cloud:</b> new project → enable <i>YouTube Data API v3</i> → OAuth consent screen (External) → <b>Publish app</b> → Credentials → OAuth client ID → <b>Desktop app</b> → download the JSON.</li>
            <li><b>Upload that JSON here</b>{s.secret && <span className="tb-pill ok yt-ok"><i></i>Saved</span>}<DropZone accept=".json" maxMb={1} hint="client_secret_….json" busy={busy === 'secret'} onFile={secret} /></li>
            <li><b>Connect:</b> <button type="button" className="btn btn-primary" disabled={!s.secret} onClick={(e) => start(e.currentTarget)}><i className="fas fa-brands fa-google"></i> Connect</button>
              {url && <div className="yt-connect"><a className="btn btn-secondary" href={url} target="_blank" rel="noopener"><i className="fas fa-arrow-up-right-from-square"></i> Open Google sign-in</a>
                <p>Pick the channel and press Allow. The browser then lands on a page that does not load (<code>localhost:8765</code>). That is expected: copy the whole address from the address bar and paste it below.</p>
                <form onSubmit={finish} className="yt-paste"><input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="http://localhost:8765/?state=…&code=…" required aria-label="Address from the browser bar" />
                  <button type="submit" className="btn btn-primary" disabled={busy === 'finish'}><i className={'fas ' + (busy === 'finish' ? 'fa-spinner fa-spin' : 'fa-check')}></i> Finish</button></form></div>}</li>
          </ol>
        </Panel>
        <Panel icon="fa-calendar-days" title="Upload & schedule" sub="Used by every upload, by hand or by autopilot.">
          <form id="ytForm" onSubmit={F.save} className="form-grid">
            <div className="form-full"><Toggle checked={F.f['youtube.auto_upload']} onChange={F.put('youtube.auto_upload')} label="Upload when a video is finished" sub="Off = it waits on the Videos page as Ready to upload" /></div>
            <SearchableDropdown label="Privacy" icon="fas fa-eye" options={PRIVACY_OPTS} value={F.f['youtube.privacy']} onChange={F.put('youtube.privacy')} required />
            <SearchableMultiSelect label="Publish days" icon="fas fa-calendar-week" options={DAY_OPTS} value={F.f['youtube.days'] || []} onChange={F.put('youtube.days')} />
            <div className="form-group"><label><i className="fas fa-clock"></i> Publish times (HH:MM, comma between)</label><input value={(F.f['youtube.times'] || []).join(', ')} onChange={(e) => F.put('youtube.times')(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></div>
            <SearchableDropdown label="Time zone" icon="fas fa-earth-asia" options={tz} value={F.f['youtube.timezone']} onChange={F.put('youtube.timezone')} required />
            <Txt F={F} k="youtube.min_lead_hours" label="Hours to check it before it goes public" icon="fa-hourglass-half" type="number" min="0" max="168" />
            <Txt F={F} k="youtube.playlist_id" label="Playlist ID (optional)" icon="fa-list" max={64} />
          </form><SetFoot F={F} id="ytForm" /></Panel>
      </>;
    }
    function AutopilotSec({ s }) {
      const a = s.autopilot, [f, setF] = useState({ enabled: a.enabled, days: a.days, time: a.time, tz: a.tz }), [busy, setBusy] = useState(false);
      const tz = useMemo(() => s.timezones.map((z) => ({ value: z, label: z })), [s.timezones]);
      const save = (e) => { e.preventDefault(); setBusy(true); gsRun('saveAutopilot', f).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); }).catch(toastErr).finally(() => setBusy(false)); };
      const m = Number(s.values['autopilot.minutes']) || 10, per = Math.round(m * perMin(s.values['omni.mode'])), wk = f.enabled ? f.days.length : 0;
      return <Panel icon="fa-robot" title="Autopilot" sub={'On the chosen days it takes the next queue topic and makes the whole video. About $' + per + ' a video · ' + wk + ' a week ≈ $' + per * wk * 4 + ' a month.'}
        right={<span className="panel-acts"><GuideLink k="autopilot" /><button type="button" className="btn btn-secondary" onClick={(e) => confirmIt('Make the next video now?', 'Takes the next waiting topic and makes the whole video.', 'Start').then((y) => y && act('runAutopilotNow', [], e.currentTarget))}><i className="fas fa-play"></i> Run now</button></span>}>
        <form id="apForm" onSubmit={save} className="form-grid">
          <div className="form-full"><Toggle checked={f.enabled} onChange={(x) => setF((o) => ({ ...o, enabled: x }))} label="Autopilot on" sub="One video per chosen day, one at a time" /></div>
          <SearchableMultiSelect label="Days" icon="fas fa-calendar-week" options={DAY_OPTS} value={f.days} onChange={(x) => setF((o) => ({ ...o, days: x }))} />
          <div className="form-group"><label><i className="fas fa-clock"></i> Start time</label><input type="time" value={f.time} onChange={(e) => setF((o) => ({ ...o, time: e.target.value }))} required /></div>
          <SearchableDropdown label="Time zone" icon="fas fa-earth-asia" options={tz} value={f.tz} onChange={(x) => setF((o) => ({ ...o, tz: x }))} required />
        </form>
        <p className="set-note rs-note"><i className="fas fa-circle-info"></i> Autopilot on the server runs every step on its own. The script and shot checks you do in the 360 view are skipped; the QA step still checks the final video, and with privacy = Schedule nothing goes public before the lead time.</p>
        {a.last && <p className="set-note"><i className="fas fa-clock-rotate-left"></i> Last timer run: {a.last} ({a.tz})</p>}
        <div className="set-foot"><span></span><SaveBtn busy={busy} form="apForm" /></div>
      </Panel>;
    }
    function IntroSec({ s }) {
      return <Panel icon="fa-clapperboard" title="Branded Intro" sub="The opener after every hook: library → glowing book with the channel name → subscribe button. Made once (about $0.90)." right={<GuideLink k="intro" />}>
        <div className="set-status">{s.intro ? <span className="tb-pill ok"><i></i>Intro ready</span> : <span className="tb-pill off"><i></i>Not made yet</span>}
          <button type="button" className="btn btn-primary" onClick={(e) => confirmIt(s.intro ? 'Make the intro again?' : 'Make the intro?', 'Uses the channel name from Channel settings. About $0.90.', 'Make it').then((y) => y && act('makeIntro', [], e.currentTarget))}>
            <i className="fas fa-wand-magic-sparkles"></i> {s.intro ? 'Make again' : 'Make intro'}</button></div>
      </Panel>;
    }
    function ServerSec({ s }) {
      const v = s.server;
      return <Panel icon="fa-server" title="Server" sub="Where the studio runs." right={<GuideLink k="server" />}>
        <div className="about-table-wrapper"><table className="about-roles-table left"><tbody>
          <tr><td>Disk free</td><td>{v.disk_free_gb} GB of {v.disk_total_gb} GB</td></tr><tr><td>Folder</td><td>{v.folder}</td></tr>
          <tr><td>Python</td><td>{v.python}</td></tr><tr><td>ffmpeg</td><td>{v.ffmpeg ? 'Installed' : 'Missing'}</td></tr><tr><td>Panel</td><td>v{APP.version}</td></tr></tbody></table></div>
      </Panel>;
    }

    // ============== My Account ==============
    function AccountView({ sess }) {
      const [f, setF] = useState({ old: '', pwd: '', pwd2: '' }), [busy, setBusy] = useState(false), put = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }));
      const save = (e) => { e.preventDefault(); if (f.pwd !== f.pwd2) return rsErr('The two new passwords do not match');
        setBusy(true); gsRun('changePassword', f.old, f.pwd).then((r) => { if (!r || !r.success) return toastErr(r); toastOk(r.message); setF({ old: '', pwd: '', pwd2: '' }); }).catch(toastErr).finally(() => setBusy(false)); };
      return <div className="page-enter acct-grid">
        <Panel icon="fa-circle-user" title={sess.username} sub={sess.role + ' · full access'}><p className="set-note"><i className="fas fa-shield-halved"></i> Sessions last 12 hours. Changing the password signs out every other device.</p></Panel>
        <Panel icon="fa-key" title="Change password" sub="At least 8 characters.">
          <form id="pwForm" onSubmit={save} className="form-grid">
            <div className="form-group form-full"><label><i className="fas fa-lock"></i> Current password *</label><PwdInput value={f.old} onChange={put('old')} required autoComplete="current-password" /></div>
            <div className="form-group"><label><i className="fas fa-key"></i> New password *</label><PwdInput value={f.pwd} onChange={put('pwd')} required minLength={8} autoComplete="new-password" /></div>
            <div className="form-group"><label><i className="fas fa-key"></i> New password again *</label><PwdInput value={f.pwd2} onChange={put('pwd2')} required minLength={8} autoComplete="new-password" /></div>
          </form><div className="set-foot"><span></span><SaveBtn busy={busy} form="pwForm" label="Change password" icon="fa-key" /></div></Panel>
      </div>;
    }

    // ============== About ==============
    const LOGIC = [
      ['Progress', 'steps done ÷ 21 × 100', 'Videos list · 360 view'],
      ['Spent', 'sum of every Gemini call cost in the video\'s ledger (USD)', 'Videos · 360 Costs · Dashboard'],
      ['Spent this month', 'ledger rows of all videos whose date is in the current month (UTC)', 'Dashboard'],
      ['Cost estimate', 'images + voice + clips + music from the scene count × the prices in settings', '360 Estimate tile'],
      ['Budget stop', 'a run stops before media spend when the estimate is above Budget per video', 'Every run'],
      ['New video cost hint', 'full motion ≈ $5.4 per minute · hybrid ≈ $1.6 per minute', 'New Video form · Settings'],
      ['Status', 'Running = job alive · Published = YouTube id saved · Failed = last run ended with an error · Draft = no step done · Ready to upload = only upload left · Done = all steps · Waiting review = stopped part-way', 'Videos · 360'],
      ['Waiting on you (badge)', 'Draft + Waiting review + Failed + Ready to upload', 'Sidebar · Dashboard'],
      ['Publish slot', 'first free day × time from YouTube days and times, at least the lead hours ahead', 'Upload (Schedule)'],
      ['Autopilot timer', 'on a chosen day, from the start time for 2 hours, once a day, one video at a time; empty queue → Producer pitches topics', 'Settings › Autopilot'],
      ['Monthly autopilot cost', 'cost per video × chosen days × 4', 'Settings › Autopilot'],
      ['Login lock', '5 wrong passwords → 15-minute block per network address + username', 'Login'],
      ['Session', '12 hours, then sign in again; a password change signs out other devices', 'All pages'],
    ];
    function AboutView() {
      const [tab, setTab] = useState('perm'), pages = Object.keys(PAGE_META).filter((k) => PAGE_META[k].grp !== 'me');
      const tabs = [['perm', 'fa-user-shield', 'Permissions', 1], ['logic', 'fa-calculator', 'Business logic', LOGIC.length], ['dev', 'fa-code', 'Developer']];
      return (
        <div className="page-enter">
          <div className="ab-hero"><img className="ab-logo" src={LOGO_URL} alt="" /><div className="ab-id"><h2>{APP.name} <span className="ab-ver">v{APP.version}</span></h2><p>Python · Gemini API · React 18 · YouTube Data API</p></div>
            <ul className="ab-stats"><li><strong>1</strong><span>Role</span></li><li><strong>{pages.length}</strong><span>Pages</span></li><li><strong>{LOGIC.length}</strong><span>Rules</span></li></ul></div>
          <div className="ab-tabs" role="tablist">{tabs.map(([k, ic, l, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={'ab-tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}><i className={'fas ' + ic}></i> {l}{n != null && <em>{n}</em>}</button>)}</div>
          {tab === 'perm' && <div className="about-table-wrapper"><table className="about-roles-table"><thead><tr><th>Page</th><th><span className="role-badge role-super-admin">Admin</span></th></tr></thead>
            <tbody>{pages.map((k) => <tr key={k}><td>{PAGE_META[k].label}</td><td>{['v', 'a', 'e', 'd'].map((p) => <span key={p} className="perm-on">{p.toUpperCase()}</span>)}</td></tr>)}
              <tr><td>My Account · UI Customization · About</td><td>Every signed-in user</td></tr></tbody></table></div>}
          {tab === 'logic' && <div className="about-table-wrapper"><table className="about-roles-table left"><thead><tr><th>What</th><th>Formula / Logic</th><th>Where used</th></tr></thead>
            <tbody>{LOGIC.map(([a, b, c]) => <tr key={a}><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody></table></div>}
          {tab === 'dev' && <div className="ab-dev"><img src={LOGO_URL} alt="" /><div><h3>Mohammad Rameez Imdad</h3><p>Rameez Scripts — custom web apps, automation and video tools.</p>
            <p className="ab-work"><i className="fas fa-paper-plane"></i> Let's Work Together</p>
            <div className="ab-links"><a className="btn ab-wa" href="https://wa.me/923435347417" target="_blank" rel="noopener"><i className="fa-brands fa-whatsapp"></i> WhatsApp</a>
              <a className="btn btn-secondary" href="mailto:Contact@rameezscripts.com"><i className="fa-solid fa-envelope"></i> Email</a></div></div></div>}
        </div>);
    }

    // ============== Guides — one step-by-step guide per page and per settings section ==============
    // g = { icon, title, intro, steps: [[title, text, goPage?]], table?: {head, rows}, tips: [], faq: [[q, a]] }
    const GUIDES = {
      start: { icon: 'fa-route', title: 'How the software works', intro: 'You give a topic. A crew of 21 AI steps researches it, writes the script, records the narrator, films every scene, adds music and captions, renders the video, makes the thumbnail and the title, and uploads it to your YouTube channel. You check it at two points if you want, or let autopilot run on its own.',
        steps: [
          ['Finish the setup once', 'Dashboard shows a "Finish the setup" list. Do every row: Gemini key, YouTube channel, MCP (optional, for Claude / Codex), autopilot, and a new password instead of admin123. Each row has a Set up button that opens the right place.', 'dashboard'],
          ['Name the channel', 'Settings › Channel: put the real channel name, the niche and the closing line. The writers and the branded intro use them on every video.', 'settings#channel'],
          ['Make the branded intro (once)', 'Settings › Branded Intro › Make intro. It is the short opener after the hook with your channel name and a subscribe button. About $0.90, made once.', 'settings#intro'],
          ['Line up topics', 'Topic Queue › Add Topic, or Import CSV, or Idea Finder › Get Ideas and add the good ones. Autopilot always takes the oldest waiting topic.', 'queue'],
          ['Make your first video by hand', 'Videos › New Video › Start = "Up to the script check". Only the cheap text steps run (a few cents). This lets you see the quality before any money goes on images and clips.', 'videos'],
          ['Check the script', 'Open the video (eye icon) › Files tab › script_final.json. Fix any wrong name, date or number, press Save, then say yes to "Use the change now?". The Steps tab shows what ran.'],
          ['Run the rest', 'Press Continue (or Run all). Images, voice, clips, music, mix, render, thumbnail, SEO, QA and upload run on the server. You can close the browser; the Log tab shows progress when you come back.'],
          ['Watch it before it goes public', 'Preview tab: the final video, the thumbnail and a contact sheet of frames. With privacy = Schedule, YouTube keeps it private until the next publish slot, so you have time to watch it in YouTube Studio.'],
          ['Turn on autopilot', 'Settings › Autopilot: pick the days, the start time and your time zone, switch it on. On those days one video is made from the queue and uploaded by itself.', 'settings#autopilot'],
        ],
        table: { head: ['Step', 'Crew role', 'What it does'], rows: [
          ['1 Brief', 'Producer', 'angle, central question, story beats'], ['2 Research', 'Researcher', 'fact dossier with Google Search sources'], ['3 Script', 'Screenwriter', 'hook, chapters, outro at the target length'],
          ['4 Edit', 'Script Editor', 'fact check against the research, polish'], ['5 Scenes', 'Script Supervisor', 'splits the narration into ~6 s scenes + intro'], ['6 Design', 'Production Designer', 'visual bible: era, characters, places'],
          ['7 Casting', 'Casting Director', 'narrator voice and delivery'], ['8 Shots', 'Director', 'shot type, camera and movement per scene'], ['9 Prompts', 'Cinematographer', 'first-frame prompt per shot'],
          ['10 Cast', 'Concept Artist', 'character reference portraits'], ['11 Images', 'Illustrator', 'first frame per scene'], ['12 Voice', 'Narrator', 'voice-over in long steady blocks'],
          ['13 Timeline', 'Editor', 'aligns scenes and captions to the voice'], ['14 Clips', 'Cinematographer', 'a moving video clip per scene'], ['15 Music', 'Composer', 'original instrumental score'],
          ['16 Mix', 'Sound Mixer', 'voice + music at -14 LUFS'], ['17 Render', 'Editor', 'clips, captions, grain, intro → final.mp4'], ['18 Thumbnail', 'Thumbnail Designer', 'HDR thumbnail with question text'],
          ['19 SEO', 'Marketing', 'title, description, chapters, tags'], ['20 QA', 'Showrunner', 'final checks + cost report'], ['21 Upload', 'Distribution', 'YouTube upload, schedule, thumbnail, captions']] },
        tips: ['Money is only spent from step 10 (images) onward. Steps 1–9 are text and cost a few cents.', 'Budget per video (Settings › Video & Budget) stops a run before media spend if the estimate is higher.', 'Nothing is paid twice: when you redo a step, unchanged images, voice and clips are reused.'],
        faq: [['Do I need to keep my PC on?', 'No. Everything runs on the server. Only the YouTube connect and MCP setup need your browser / PC once.'], ['Which channel does it upload to?', 'The one you pick when you press Connect in Settings › YouTube. Use a new faceless channel.']] },

      dashboard: { icon: 'fa-chart-line', title: 'Dashboard', intro: 'The first screen: what needs you, what is running and what it costs.',
        steps: [['Finish the setup list', 'Until every row says Done, a list sits on top. Press Set up on a row to open the right settings section.'],
          ['Read the four boxes', 'Videos (all), Published, Waiting on you (draft, waiting review, failed or ready to upload) and Spent this month. More info opens the Videos page already filtered.'],
          ['Check the second row', 'Running now, topics in the queue, autopilot on / off and the total spent so far.'],
          ['Use the charts', 'Spend per month for the last six months, and how many videos sit in each status.'],
          ['Latest videos and activity', 'The newest videos with their progress, and the newest actions in the activity log. The arrow opens the full page.']],
        tips: ['Numbers refresh by themselves every 30 seconds.', 'The red number on Videos in the sidebar = videos waiting on you. It goes to zero when you deal with them.'] },

      videos: { icon: 'fa-film', title: 'Videos', intro: 'Every documentary is one row here. You start, check, continue, preview and upload from this page.',
        steps: [['New Video', 'Press New Video. Write the topic as a clear question ("Why Did God Shorten Human Life?"), set the minutes, and pick how far to run: up to the script check (recommended), up to the shot list check, the whole video now, or only save it. The right side shows the cost estimate.'],
          ['Filter the list', 'The chevrons on top (Running, Waiting review, Failed, Ready to upload, Published…) filter by status. Search and dates sit in the header.'],
          ['Open the 360 view', 'The eye icon opens everything about one video: progress, money, details on the left, tabs on the right. Arrows at the top step to the next video.'],
          ['Run or stop from the row', 'Play = run the remaining steps (done steps are skipped). Stop = stop a running video; made files are kept.'],
          ['Import many topics', 'Template downloads a CSV with topic,minutes. Fill it, then Import CSV. Each row becomes a draft video. Rows that already exist are skipped.'],
          ['Export', 'CSV, PDF and Print take exactly the rows you see (filters + sort).']],
        tips: ['Progress = steps done ÷ 21.', 'Failed? Open the video › Log tab to read why, fix it, then press Retry. The run continues from the failed step.'] },

      video360: { icon: 'fa-eye', title: 'The video 360 view', intro: 'One window for one video. Left = the record, right = its tabs.',
        steps: [['Top band', 'Topic, status and the next-step button: Start to script check (draft), Continue (waiting), Retry (failed), Stop (running), Upload (ready), Open on YouTube (published).'],
          ['Tiles', 'Progress, Spent, Estimate (shows after the scenes step; red when above the budget) and Length. Click a tile to open its tab.'],
          ['Quick actions', 'Script check = run up to step 4. Shot check = run up to step 9. Run all = everything left. Preview = make a contact sheet. Upload = send to YouTube.'],
          ['Steps tab', 'All 21 steps. Play on a row runs only that step. The circular arrow redoes that step and every step after it (unchanged media is reused, not paid again).'],
          ['Log tab', 'What the crew is doing, live every 4 seconds while it runs. Download it to keep.'],
          ['Files tab', 'Pick a file. script_final.json, brief.json, bible.json, casting.json, shots.json, prompts.json and upload.json can be edited: change, Save, then accept the redo so the change reaches the video.'],
          ['Preview tab', 'Plays the final video, shows the thumbnail and the contact sheet.'],
          ['Costs tab', 'Every paid call with its model, step and price, plus totals by kind.'],
          ['Activity tab', 'Who started, stopped, edited or uploaded this video, and when.']],
        tips: ['To change the title or description before upload: Files › upload.json › Save.', 'Esc closes the window; ← → step through videos.'] },

      queue: { icon: 'fa-list-check', title: 'Topic Queue', intro: 'The waiting list autopilot takes topics from, oldest first.',
        steps: [['Add Topic', 'Press Add Topic, write the topic, leave minutes blank to use the autopilot length.'],
          ['Fill with ideas', 'The Producer pitches 5 new topics that are not already made (one text call, a cent or two).'],
          ['Import CSV', 'Template → fill topic,minutes → Import CSV. Duplicates are skipped.'],
          ['Make one now', 'Play on a waiting topic makes that video immediately and runs all steps.'],
          ['Run autopilot now', 'Takes the next waiting topic and makes the whole video, exactly like the timer does.'],
          ['Remove', 'Trash on a row, or tick rows and Remove. Only waiting topics can be removed.']],
        tips: ['Queue status: Waiting → In progress → Done / Failed. The Video column shows the live status of the video it made.', 'Empty queue + "Empty queue → Producer pitches topics" on = autopilot never stops.'] },

      ideas: { icon: 'fa-lightbulb', title: 'Idea Finder', intro: 'Fresh video ideas for your channel, written by the Producer from your niche.',
        steps: [['Get Ideas', 'Press Get Ideas. Ten ideas arrive with an angle and a hook question. Topics you already made are skipped.'],
          ['Pick the good ones', 'The list icon adds an idea to the Topic Queue. Play makes the video now, up to the script check.'],
          ['Search and export', 'Search in the header; CSV, PDF and Print export what you see.']],
        tips: ['Better niche text in Settings › Channel = better ideas.'] },

      logs: { icon: 'fa-clock-rotate-left', title: 'Activity Logs', intro: 'A read-only trail of every sign-in, change, run, upload and timer action.',
        steps: [['Search', 'Type a user, action, video slug or detail.'], ['Filter', 'Pick an action and a date range (Today, 7 days, 30 days).'], ['Export', 'CSV, PDF or Print the rows on screen.']],
        tips: ['Red rows = failed sign-ins and skipped timer runs.'] },

      gemini: { icon: 'fa-key', title: 'Gemini API key', intro: 'Every crew step runs on Google Gemini. Without a key nothing can be made.',
        steps: [['Open Google AI Studio', 'Go to aistudio.google.com/apikey and sign in with any Google account.'],
          ['Turn billing on', 'Video clips, images and voice need the paid tier: in AI Studio open Billing and link a card to the Google Cloud project of the key.'],
          ['Create the key', 'Press Create API key, pick that project, copy the key (it starts with AIza).'],
          ['Paste and save', 'Settings › Gemini API › paste the key › Save.', 'settings#gemini'],
          ['Test it', 'Press Test key. "Key works — N models available" = ready.']],
        tips: ['The key is stored only on the server (.env, private). The panel shows the last 4 characters.', 'To change it, paste the new one and Save.'],
        faq: [['Test says the key did not work', 'Check the key is copied whole, the project has billing on, and the Gemini API is enabled for that project.']] },

      channel: { icon: 'fa-tv', title: 'Channel', intro: 'Who the videos are for. The writers, the voice and the intro read these on every video.',
        steps: [['Channel name', 'The exact YouTube channel name. It appears in the branded intro.'],
          ['Niche', 'One or two lines: what the channel covers and the tone ("Biblical mysteries and ancient history told as dark cinematic documentaries").'],
          ['Audience', 'Who watches ("Curious adults worldwide who enjoy history and faith").'],
          ['Language + voice code', 'Language of the script (English) and the voice code (en-US). For Hindi use hi-IN, for Urdu ur-PK.'],
          ['Intro line', 'The sentence spoken over the branded intro after the hook.'],
          ['Closing call to action', 'The last line of every video (comment + subscribe).'],
          ['Save', 'Press Save. The next step that runs uses the new text.']],
        tips: ['Changed the channel name? Make the branded intro again so it shows the new name.'] },

      video: { icon: 'fa-sliders', title: 'Video & Budget', intro: 'How long the videos are, how much moves on screen, and the cost cap.',
        steps: [['Default length', 'Minutes for a new video when you leave the field blank. 8–12 works well.'],
          ['Motion', 'Full = every scene is a moving clip (the reference look, about $5.4 per minute). Hybrid = only key moments move, the rest are still frames with camera moves (about $1.6 per minute).'],
          ['Clip resolution', '720p matches the reference channel. 1080p costs 50% more on clips.'],
          ['Budget per video', 'A run stops before images and clips if the estimate is higher than this. Raise it only on purpose.'],
          ['Autopilot length', 'Minutes for videos autopilot makes.'],
          ['Save', 'Press Save. New runs use the new values.']],
        tips: ['The panel header line shows the cost of one video at the values on screen.'] },

      youtube: { icon: 'fa-brands fa-youtube', title: 'Connect YouTube', intro: 'One-time link between the studio and your channel. After this, uploads, thumbnails, captions and scheduling run by themselves.',
        steps: [['Create a Google Cloud project', 'Open console.cloud.google.com with the Google account that owns the channel. Top bar › project menu › New project › any name › Create.'],
          ['Enable the YouTube API', 'APIs & Services › Library › search "YouTube Data API v3" › Enable.'],
          ['Consent screen', 'APIs & Services › OAuth consent screen (Google Auth Platform) › External › app name + your email › Save. Then Audience › Publish app. (In "Testing" the login dies after 7 days.)'],
          ['Create the client', 'Credentials › Create credentials › OAuth client ID › Application type: Desktop app › Create › Download JSON.'],
          ['Upload the JSON here', 'Settings › YouTube › drop the downloaded file in the upload box. It shows "Saved".', 'settings#youtube'],
          ['Press Connect', 'Then Open Google sign-in. Pick the channel (for a brand channel pick its name, not your personal one). Google may say "app not verified": Advanced › Go to … (unsafe) — it is your own app. Press Allow / Continue.'],
          ['Copy the address back', 'The browser lands on a page that does not open (localhost:8765). That is expected. Copy the whole address from the address bar, paste it into the box, press Finish.'],
          ['Check', 'The pill turns green with the channel name. Press Check any time to see subscribers and the next publish slot.'],
          ['Set the schedule', 'Upload when finished on/off, privacy (Schedule recommended), publish days, times (e.g. 12:00, 18:00), time zone, hours to check before public, optional playlist ID. Save.']],
        tips: ['Custom thumbnails need a verified channel once: youtube.com/verify (phone code).', 'Uploads have their own daily limit (about 100); captions and thumbnails use a little of the 10,000 daily API units.'],
        faq: [['"redirect_uri_mismatch"', 'The client was not made as Desktop app. Make a new OAuth client of type Desktop app and upload that JSON.'], ['"This sign-in expired"', 'Press Connect again and finish within 15 minutes.'], ['Connected but "this login has no channel"', 'You signed in with an account that has no channel. Connect again and pick the channel account.']] },

      mcp: { icon: 'fa-plug-circle-bolt', title: 'Connect MCP (Claude Code / Codex)', intro: 'MCP lets Claude Code or Codex drive this studio for you: make videos, read and fix the script, check shots, run steps, wait, preview and upload — through the same 17 tools, on this server.',
        steps: [['Create a token', 'Settings › MCP › Create token. Copy it right away: it is shown only once. Creating a new one turns the old one off.', 'settings#mcp'],
          ['Claude Code', 'On your PC, in a terminal (or inside Claude Code type ! first), paste the Claude Code command shown under the token. It adds a server called yt-studio-vps.'],
          ['Check it in Claude Code', 'Run /mcp in Claude Code. yt-studio-vps must show Connected. Then ask: "studio_list" or "youtube_status".'],
          ['Codex (optional)', 'Add the Codex block to ~/.codex/config.toml and set the YT_STUDIO_TOKEN environment variable to the token. tool_timeout_sec = 600 lets long waits finish.'],
          ['Make a video through AI', 'Ask Claude: "Make a 10-minute video on <topic> with yt-studio-vps; check the script and the shots before media." It follows AGENTS.md: run until edit → fix the script → run until prompts → check → run all → wait → preview.'],
          ['See it connected', 'The first call marks MCP as Connected here and on the Dashboard setup list.']],
        tips: ['Keep the token secret: whoever has it can spend Gemini credit and upload to your channel. Remove token cuts every client off at once.', 'The local yt-studio server on your PC works on the PC copy. yt-studio-vps works on this server — use this one.'] },

      autopilot: { icon: 'fa-robot', title: 'Autopilot', intro: 'Makes and uploads videos on its own, on the days you choose.',
        steps: [['Fill the queue', 'Add topics in Topic Queue, or keep "Empty queue → Producer pitches topics" on in Video & Budget.', 'queue'],
          ['Pick days and time', 'Settings › Autopilot: tick the days (e.g. Mon, Wed, Fri), set the start time and your time zone (Asia/Karachi).', 'settings#autopilot'],
          ['Check the monthly cost', 'The header line shows the cost per video and per month at your days.'],
          ['Switch it on and Save', 'On a chosen day, from the start time (within 2 hours), one video starts. Only one runs at a time.'],
          ['Let YouTube schedule it', 'With auto upload on and privacy = Schedule, the finished video goes to YouTube as private with a publish time at the next free slot. You can watch it in YouTube Studio before it goes public.'],
          ['Run now', 'Run now makes the next video immediately, same as the timer.']],
        tips: ['Autopilot on the server skips the script and shot checks you do by hand; the QA step still checks the video.', 'If no Gemini key is saved, the timer skips that day and writes it in Activity Logs.'] },

      intro: { icon: 'fa-clapperboard', title: 'Branded Intro', intro: 'The 12-second opener after every hook: a library, a glowing book with your channel name, and a subscribe button.',
        steps: [['Set the channel name first', 'Settings › Channel › Channel name › Save.', 'settings#channel'],
          ['Make it', 'Settings › Branded Intro › Make intro. It runs in the background for a few minutes (about $0.90).', 'settings#intro'],
          ['Check it', 'The pill turns to "Intro ready". Every new render uses it.'],
          ['Make it again', 'After a name change, press Make again.']],
        tips: ['Videos rendered before the intro existed keep their old render; redo from render to add it.'] },

      server: { icon: 'fa-server', title: 'Server', intro: 'Where the studio runs and how much room is left.',
        steps: [['Disk free', 'Each finished video with its clips takes about 1–3 GB. Keep at least 10 GB free.'], ['Folder', 'The studio folder on the server.'], ['ffmpeg', 'Must say Installed; it renders the video.']] },

      account: { icon: 'fa-circle-user', title: 'My Account', intro: 'Your sign-in.',
        steps: [['Change the password', 'Current password, then the new one twice (8+ characters), Change password.'], ['Other devices', 'A password change signs out every other device.']],
        tips: ['Do this first: the panel ships with admin / admin123.'] },

      ui: { icon: 'fa-palette', title: 'UI Customization', intro: 'How the panel looks for you.',
        steps: [['Palette', 'Pick a colour palette; it applies at once.'], ['Style, shape, sidebar', 'Soft or Classic, rounded / squared / glass corners, sidebar colour and design.'], ['Dark mode', 'The moon icon in the header or sidebar.']] },

      about: { icon: 'fa-circle-info', title: 'About App', intro: 'Who can do what, and every formula the panel uses.',
        steps: [['Permissions', 'The role matrix.'], ['Business logic', 'Every number and rule: progress, spend, estimate, budget stop, statuses, schedule, autopilot, login lock.'], ['Developer', 'Contact for changes.']] },
    };
    const GUIDE_ORDER = ['start', 'dashboard', 'videos', 'video360', 'queue', 'ideas', 'gemini', 'channel', 'video', 'youtube', 'mcp', 'autopilot', 'intro', 'logs', 'server', 'account', 'ui', 'about'];
    // which guide a page / settings section opens
    const guideFor = (page) => (page === 'settings' ? (location.hash.slice(1) || 'gemini') : page === 'guide' ? 'start' : page);
    const goLink = (to) => { const [p, h] = to.split('#'); if (h) history.replaceState(null, '', '#' + h); window.goPage(p); if (h) dispatchEvent(new HashChangeEvent('hashchange')); };

    function GuideBody({ k, onGo }) {
      const g = GUIDES[k] || GUIDES.start;
      return <div className="guide">
        <p className="guide-intro">{g.intro}</p>
        <ol className="guide-steps">{g.steps.map(([t, txt, to], i) => <li key={i}><span className="guide-n">{i + 1}</span>
          <div className="guide-txt"><b>{t}</b><p>{txt}</p>{to && <button type="button" className="btn btn-secondary guide-go" onClick={() => { onGo && onGo(); goLink(to); }}><i className="fas fa-arrow-right"></i> Open {to.split('#')[1] ? 'Settings › ' + ((GUIDES[to.split('#')[1]] || {}).title || '') : PAGE_META[to].label}</button>}</div></li>)}</ol>
        {g.table && <div className="about-table-wrapper guide-table"><table className="about-roles-table left"><thead><tr>{g.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{g.table.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>}
        {g.tips && <div className="guide-box"><b><i className="fas fa-lightbulb"></i> Tips</b><ul>{g.tips.map((t) => <li key={t}>{t}</li>)}</ul></div>}
        {g.faq && <div className="guide-box faq"><b><i className="fas fa-circle-question"></i> If something goes wrong</b><dl>{g.faq.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl></div>}
      </div>;
    }
    // header Guide button + settings links open this
    const _guide = { k: null, subs: new Set() };
    const openGuide = (k) => { _guide.k = k; _guide.subs.forEach((cb) => cb()); };
    function GuideModal() {
      useStore(_guide.subs);
      if (!_guide.k) return null;
      const g = GUIDES[_guide.k] || GUIDES.start, close = () => openGuide(null);
      return <Modal icon={g.icon.indexOf('fa-brands') === 0 ? 'fa-book-open' : g.icon} title={'Guide · ' + g.title} onClose={close}
        foot={<><button type="button" className="btn btn-secondary" onClick={() => { close(); window.goPage('guide'); }}><i className="fas fa-book"></i> All guides</button><button type="button" className="btn btn-primary" onClick={close}><i className="fas fa-check"></i> Got it</button></>}>
        <GuideBody k={_guide.k} onGo={close} /></Modal>;
    }
    const GuideLink = ({ k }) => <button type="button" className="btn btn-secondary guide-link" onClick={() => openGuide(k)}><i className="fas fa-book-open"></i> Step-by-step guide</button>;

    // Help & Guide page — every guide, list left, one guide right (remembered in #hash)
    function GuideView() {
      const pickH = () => { const h = location.hash.slice(1); return GUIDES[h] ? h : 'start'; };
      const [k, setK] = useState(pickH), pick = (x) => { history.replaceState(null, '', '#' + x); setK(x); };
      const g = GUIDES[k];
      return <div className="set-app page-enter">
        <nav className="set-nav" aria-label="Guides">{GUIDE_ORDER.map((x) => <button key={x} type="button" className={k === x ? 'active' : ''} onClick={() => pick(x)}>
          <span className="set-nav-ico"><i className={ico(GUIDES[x].icon)}></i></span><span className="set-nav-txt"><strong>{GUIDES[x].title}</strong><small>{GUIDES[x].steps.length} steps</small></span></button>)}</nav>
        <div className="set-main" key={k}><Panel icon={g.icon.indexOf('fa-brands') === 0 ? 'fa-book-open' : g.icon} title={g.title} sub={g.steps.length + ' steps'}><GuideBody k={k} /></Panel></div>
      </div>;
    }

    // MCP settings: token once, copy-paste commands for Claude Code + Codex
    const copyTxt = (t) => (navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toastOk('Copied'), () => rsErr('Copy failed — select the text and copy it')) : rsErr('Copy failed — select the text and copy it'));
    const CopyBlock = ({ label, text }) => <div className="copy-block"><div className="copy-head"><span>{label}</span><button type="button" className="btn btn-secondary icon" aria-label={'Copy ' + label} title="Copy" onClick={() => copyTxt(text)}><i className="fas fa-copy"></i></button></div><pre>{text}</pre></div>;
    function McpSec({ s }) {
      const m = s.mcp || {}, [tok, setTok] = useState(''), url = location.origin + '/mcp', T = tok || '<YOUR_TOKEN>';
      const make = (el) => (m.hasToken ? confirmIt('Create a new token?', 'The old token stops working; every connected client must be updated.', 'Create', true) : Promise.resolve(true))
        .then((y) => y && act('makeMcpToken', [], el, (r) => setTok(r.token)));
      const cc = 'claude mcp add --transport http --scope user yt-studio-vps ' + url + ' --header "Authorization: Bearer ' + T + '"';
      const cx = '[mcp_servers.yt-studio-vps]\nurl = "' + url + '"\nbearer_token_env_var = "YT_STUDIO_TOKEN"\ntool_timeout_sec = 600\n\n# then set the token once (PowerShell):  setx YT_STUDIO_TOKEN "' + T + '"\n# bash / WSL: echo \'export YT_STUDIO_TOKEN="' + T + '"\' >> ~/.bashrc';
      return <Panel icon="fa-plug-circle-bolt" title="MCP — Claude Code / Codex" sub="Let an AI agent make, check and upload videos on this server." right={<GuideLink k="mcp" />}>
        <div className="set-status">{m.lastUsed ? <span className="tb-pill ok"><i></i>Connected · last call {ago(m.lastUsed)}</span> : m.hasToken ? <span className="tb-pill"><i></i>Token made · waiting for the first call</span> : <span className="tb-pill off"><i></i>Not set up</span>}
          <button type="button" className="btn btn-primary" onClick={(e) => make(e.currentTarget)}><i className="fas fa-key"></i> {m.hasToken ? 'New token' : 'Create token'}</button>
          {m.hasToken && <button type="button" className="btn btn-secondary" onClick={(e) => confirmIt('Remove the token?', 'Every AI client loses access at once.', 'Remove', true).then((y) => y && act('revokeMcpToken', [], e.currentTarget, () => setTok('')))}><i className="fas fa-ban"></i> Remove token</button>}</div>
        {tok && <div className="v360-warn tok-once"><i className="fas fa-triangle-exclamation"></i><div><b>Copy this token now — it is not shown again.</b><div className="tok-row"><code>{tok}</code><button type="button" className="btn btn-secondary icon" aria-label="Copy token" title="Copy" onClick={() => copyTxt(tok)}><i className="fas fa-copy"></i></button></div></div></div>}
        <CopyBlock label="Server URL" text={url} />
        <CopyBlock label="Claude Code — run once on your PC" text={cc} />
        <CopyBlock label="Codex — add to ~/.codex/config.toml" text={cx} />
        <p className="set-note"><i className="fas fa-circle-info"></i> {tok ? 'The commands above already carry your new token.' : 'Create a token: the commands then fill in with it. Without a new token, replace <YOUR_TOKEN> with the one you saved.'} After adding, run /mcp in Claude Code — yt-studio-vps must say Connected.</p>
        {m.client && <p className="set-note"><i className="fas fa-laptop-code"></i> Last client: {m.client}</p>}
      </Panel>;
    }

    // ============== Router ==============
    function MainContent({ page, sess, nav, go, setLook, dark, onDark }) {
      const seed = nav.page === page ? nav.seed : null;
      if (!canSee(page, sess.permissions)) return <NoAccessView />;
      switch (page) {
        case 'dashboard': return <DashboardView go={go} />;
        case 'videos': return <VideosView seed={seed} />;
        case 'queue': return <QueueView />;
        case 'ideas': return <IdeasView />;
        case 'logs': return <LogsView seed={seed} />;
        case 'settings': return <SettingsView />;
        case 'guide': return <GuideView />;
        case 'account': return <AccountView sess={sess} />;
        case 'ui': return <UiView pick={sess.customColors} setLook={setLook} dark={dark} onDark={onDark} />;
        case 'about': return <AboutView />;
        default: return <NoAccessView />;
      }
    }

    // ============== Shell ==============
    function Shell(props) {
      const { sess } = props, phone = useMedia('(max-width: 768px)');
      const [nav, setNav] = useState(() => { const s = ls.get('rsPage'); return { page: canSee(s, sess.permissions) ? s : 'dashboard', seed: null }; });
      const [collapsed, setCollapsed] = useState(() => (ls.get('sidebarCollapsed') == null ? innerWidth < 1200 : ls.get('sidebarCollapsed') === '1'));
      const [drawer, setDrawer] = useState(false), mainRef = useRef(null);
      const go = useCallback((page, seed) => { setDrawer(false); ls.set('rsPage', page); startTransition(() => setNav({ page, seed: seed || null })); if (mainRef.current) mainRef.current.scrollTop = 0; }, []);
      useEffect(() => { window.__go = go; return () => { window.__go = null; }; }, [go]);
      useEffect(() => ls.set('sidebarCollapsed', collapsed ? '1' : '0'), [collapsed]);
      useEffect(() => { (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => Object.keys(PAGE_META).forEach((k) => prePairs(k).forEach(([key, fn]) => PERSIST.test(key) && swrPrefetch(key, fn))), { timeout: 4000 }); }, []);
      return <>
        <div className="app-container">
          <Sidebar page={nav.page} go={go} sess={sess} collapsed={collapsed} setCollapsed={setCollapsed} mobileOpen={drawer} closeMobile={() => setDrawer(false)}
            dark={props.dark} onDark={props.onDark} onLogout={props.onLogout} phone={phone} look={props.look} setLook={props.setLook} />
          <main className="main-content" ref={mainRef}>
            <PageHeader page={nav.page} phone={phone} sess={sess} look={props.look} setLook={props.setLook} dark={props.dark} onDark={props.onDark} go={go} onLogout={props.onLogout} />
            <ErrorBoundary key={nav.page}><MainContent {...props} page={nav.page} nav={nav} go={go} /></ErrorBoundary>
          </main>
        </div>
        {phone && <BottomNav page={nav.page} go={go} sess={sess} openDrawer={() => setDrawer(true)} />}
        <WelcomeTour user={sess.username} />
        <GuideModal />
      </>;
    }

    // ============== App — session = ONE object (state + localStorage together) ==============
    function App() {
      const [sess, setSess] = useState(() => { const s = readSession(); if (s) swrHydrate(s.username); return s; });
      const [mode, setMode] = useState(() => (sess && sess.themeMode) || ls.get('appThemeMode', 'light'));
      const save = (s) => { _auth.tok = s ? s.token : ''; _auth.user = s ? s.username : ''; ls.set(SESSION_KEY, s ? JSON.stringify(s) : null); setSess(s); };
      const patch = (p) => setSess((s) => { if (!s) return s; const n = { ...s, ...p }; ls.set(SESSION_KEY, JSON.stringify(n)); return n; });
      _auth.tok = sess ? sess.token : ''; _auth.user = sess ? sess.username : '';
      const SESS_KEYS = ['username', 'email', 'role', 'permissions', 'canEditRbac', 'profileImage', 'themeMode', 'customColors'];
      const fromReply = (r) => Object.fromEntries(SESS_KEYS.map((k) => [k, r[k]]));
      const seedNav = (r) => swrSeed('nav:counts', { success: true, nav: r.nav || {} });
      const end = () => { flushLook(); swrReset(); save(null); };
      const pick = sess ? sess.customColors : '';
      const look = useMemo(() => (sess ? resolveLook(pick) : loginLook()), [!!sess, pick]);
      _lookPick.v = pick;
      useEffect(() => { document.documentElement.classList.toggle('dark-mode', mode === 'dark'); applyLook(look); }, [mode]);
      useEffect(() => { applyLook(look); cacheLook(look); }, [look]);
      const setLook = (p, full) => {
        const next = p === null ? {} : full ? { ...p } : { ...parseLook(pick), ...p };
        Object.keys(next).forEach((k) => next[k] == null && delete next[k]);
        const cc = Object.keys(next).length ? JSON.stringify(next) : '';
        if (!full) fadeLook(resolveLook(cc));
        if (p && p.themeId) pushRecentPal(p.themeId);
        startTransition(() => patch({ customColors: cc }));
        if (!full) return saveLookSoon(cc);
        _lsave.cc = cc; flushLook(); toastOk(p === null ? 'Following the default look' : 'Look saved');
      };
      const flip = () => { const m = mode === 'light' ? 'dark' : 'light'; setMode(m); ls.set('appThemeMode', m); return m; };
      const onDark = () => { const m = flip(); if (sess) { patch({ themeMode: m }); gsRunBg('updateUserSettings', { themeMode: m }).catch(() => {}); } };
      useEffect(() => {
        _auth.onExpire = () => { if (!_auth.tok) return; end(); rsPop({ icon: 'warning', title: 'Session expired', text: 'Please sign in again.' }); };
        _auth.onRemoteOut = () => { if (!_auth.tok) return; swrReset(true); save(null); rsPop({ icon: 'info', title: 'Signed out', text: 'You signed out in another tab.', timer: 2500, showConfirmButton: false }); };
        _auth.onRemoteIn = (s) => { if (s && s.token && Date.now() - s.loginTime < SESSION_MS) { swrHydrate(s.username); save(s); } };
        if (!sess) return ls.set(SESSION_KEY, null);
        gsRun('getBoot', {}).then((r) => { if (r && r.success) { patch(fromReply(r)); seedNav(r); } }).catch(() => {});
      }, []);
      const onLogin = (r) => { const s = { token: r.token, loginTime: Date.now(), ...fromReply(r) }; swrHydrate(r.username); seedNav(r); save(s); if (_bc) _bc.postMessage({ in: s }); setMode(r.themeMode || 'light'); ls.set('appThemeMode', r.themeMode || 'light'); };
      const onLogout = () => confirmIt('Logout?', 'Are you sure you want to sign out?', 'Yes, logout').then((ok) => {
        if (!ok) return; gsRunBg('logout').catch(() => {}); end(); toastOk('You have been signed out.', 'Logged out'); });
      return <>
        <GlobalLoadingBar /><ProcessingOverlay />
        {!sess ? <LoginPage onLogin={onLogin} dark={mode === 'dark'} onDark={flip} />
          : <Shell sess={sess} patch={patch} look={look} setLook={setLook} dark={mode === 'dark'} onDark={onDark} onLogout={onLogout} />}
      </>;
    }
    // ============== Mount — rsRemount rebuilds the tree in place (language switch); module state (SWR, session) survives ==============
    let __root = null;
    window.rsRemount = () => { const el = document.getElementById('root'); if (__root) { try { __root.unmount(); } catch (e) {} } el.innerHTML = '';
      __root = ReactDOM.createRoot(el); __root.render(<ErrorBoundary root><App /></ErrorBoundary>); };
    window.rsRemount();
