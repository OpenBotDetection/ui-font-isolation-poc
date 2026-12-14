// Standalone DevTools Console PoC — UI-to-Content Font & DOM Isolation Auditor
// Pure read-only W3C Web APIs; zero external requests.
(async function runUiIsolationAudit() {
  const knownUiFonts = [
    'FKGroteskNeue', 'FK Grotesk Neue', 'D-DINExpFull', 'D-DINExp',
    'Super Sans VF', 'Inter', 'Inter var', 'Poppins', 'Noto Sans', 'DM Sans', 'KaTeX_Main',
  ];

  const cspEvents = [];
  window.addEventListener('securitypolicyviolation', (e) => {
    cspEvents.push({ directive: e.violatedDirective, blockedURI: e.blockedURI, disposition: e.disposition || '' });
    console.warn('[CSP violation]', cspEvents[cspEvents.length - 1]);
  });

  // 1. Enumerate document.fonts before triggering loads
  const fonts = [...document.fonts].map(f => ({
    family: f.family.replace(/^['"]|['"]$/g, ''),
    status: f.status,
    weight: f.weight,
    style: f.style,
  }));
  const families = [...new Set(fonts.map(f => f.family))];

  // 2. Canvas measureText() width oracle (catches locally bundled fonts with zero CDN traffic)
  const sample = 'UI_Font_Isolation_Width_Probe_0123456789_ABCDEFGHIJ';
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '48px monospace';
  const baseWidth = ctx.measureText(sample).width;
  const widthHits = [];
  for (const fam of [...new Set([...families, ...knownUiFonts])]) {
    if (families.includes(fam)) {
      try { await document.fonts.load(`48px "${fam}"`, sample); } catch (_) {}
    }
    ctx.font = `48px "${fam}", monospace`;
    const w = ctx.measureText(sample).width;
    const deltaPx = +(w - baseWidth).toFixed(2);
    if (Math.abs(deltaPx) > 0.05) widthHits.push({ family: fam, widthPx: +w.toFixed(2), deltaPx });
  }

  // 3. Inspect Resource Timing URLs, stylesheets, and injected custom elements / body attributes
  const foreignResources = performance
    .getEntriesByType('resource')
    .filter(r => !r.name.startsWith(location.origin))
    .filter(r => /font|woff|ttf|otf|css|extension|perplexity|pplx|comet/i.test(r.name))
    .map(r => ({ name: r.name, initiatorType: r.initiatorType, durationMs: +r.duration.toFixed(1) }));

  const htmlExtras = [...document.documentElement.children]
    .filter(el => el.tagName !== 'HEAD' && el.tagName !== 'BODY')
    .map(el => ({ tag: el.tagName, id: el.id || '', openShadow: !!el.shadowRoot }));

  const bodyAttrs = [...document.body.attributes]
    .filter(a => /gr-|monica|sider|deepl|merlin|hrp|ext/i.test(a.name))
    .map(a => `${a.name}="${a.value}"`);

  const report = {
    injectedFontsCount: fonts.length,
    injectedFontFamilies: families,
    canvasWidthHits: widthHits,
    foreignResources,
    htmlExtras,
    suspiciousBodyAttrs: bodyAttrs,
    cspEvents,
  };

  console.table([
    { Channel: '1. document.fonts', Detected: fonts.length > 0, Detail: families.join(', ') || 'none' },
    { Channel: '2. Canvas measureText()', Detected: widthHits.length > 0, Detail: widthHits.map(h => `${h.family} (${h.deltaPx}px)`).join(', ') || 'none' },
    { Channel: '3. Foreign font/CSS resources', Detected: foreignResources.length > 0, Detail: foreignResources.map(r => r.name).join(', ') || 'none' },
    { Channel: '4. Host DOM / body attrs', Detected: (htmlExtras.length + bodyAttrs.length) > 0, Detail: [...htmlExtras.map(e => `<${e.tag}>`), ...bodyAttrs].join(', ') || 'none' },
    { Channel: '5. Strict CSP listener', Detected: cspEvents.length > 0, Detail: 'Active (triggers under strict font-src)' },
  ]);
  console.log('UI isolation report:', report);
  return report;
})();
