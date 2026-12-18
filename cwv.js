/* Speedwright Core Web Vitals Fixer: turns a PageSpeed Insights (Lighthouse) result into WordPress fixes. MIT licence. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.CWV = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIMITS = {
    LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500], TBT: [200, 600], FCP: [1800, 3000], TTFB: [800, 1800], SI: [3400, 5800]
  };

  function rate(name, v) {
    if (v == null || isNaN(v)) return 'na';
    var l = LIMITS[name];
    return v <= l[0] ? 'good' : v <= l[1] ? 'needs' : 'poor';
  }

  /* WordPress-specific advice per Lighthouse audit id. */
  var FIXES = {
    'server-response-time': { t: 'Slow server response (TTFB)', m: ['LCP', 'FCP'], why: 'The server takes too long to send the first byte, which delays everything else.',
      steps: ['Turn on full-page caching (server cache from your host, or one caching plugin, not several).', 'Move to PHP 8.2 or newer and enable OPcache.', 'Add a persistent object cache (Redis or Memcached) if your host offers it, especially for WooCommerce and membership sites.', 'Remove or replace plugins that run heavy queries on every page (check with Query Monitor on a staging copy).', 'Put the site behind a CDN that can cache HTML.'] },
    'redirects': { t: 'Redirect chains', m: ['LCP', 'FCP'], why: 'Each extra redirect adds a full round trip before the page can start.',
      steps: ['Link directly to the final https and (non-)www address everywhere, including menus and social profiles.', 'Replace chains (http to https to www to trailing slash) with one rule at the server.', 'Set the WordPress Address and Site Address under Settings, General to the final version.'] },
    'render-blocking-resources': { t: 'Render-blocking CSS and JavaScript', m: ['FCP', 'LCP'], why: 'The browser must download these files before it can show anything.',
      steps: ['Load scripts with <code>defer</code> where safe (WordPress 6.3+ supports a <code>strategy</code> argument in <code>wp_enqueue_script</code>).', 'Inline small critical CSS and load the rest after first paint, or use your cache plugin\'s "optimise CSS delivery" option.', 'Remove CSS and JS from pages that do not use them (sliders, form plugins, page builders).'],
      code: "add_action( 'wp_enqueue_scripts', function () {\n\twp_enqueue_script( 'my-script', get_theme_file_uri( 'app.js' ), array(), '1.0', array( 'strategy' => 'defer', 'in_footer' => true ) );\n} );" },
    'unused-css-rules': { t: 'Unused CSS', m: ['FCP', 'LCP'], why: 'Large stylesheets that the page does not use are still downloaded and parsed.',
      steps: ['Disable the CSS of plugins on pages where they are not needed.', 'Use a theme or builder with a lean output (block themes are usually lighter than multipurpose themes).', 'Use "remove unused CSS" in your performance plugin and test forms, menus and popups afterwards.'],
      code: "add_action( 'wp_enqueue_scripts', function () {\n\tif ( ! is_page( 'contact' ) ) {\n\t\twp_dequeue_style( 'contact-form-7' );\n\t}\n}, 100 );" },
    'unused-javascript': { t: 'Unused JavaScript', m: ['TBT', 'LCP'], why: 'JavaScript that is downloaded but not used still costs download and run time.',
      steps: ['Find the biggest scripts in the report and the plugin that adds each one.', 'Load plugin scripts only on the pages that need them.', 'Replace heavy plugins (sliders, animation, social feeds) with lighter alternatives or plain CSS.'],
      code: "add_action( 'wp_enqueue_scripts', function () {\n\tif ( ! is_singular( 'product' ) ) {\n\t\twp_dequeue_script( 'some-plugin-script' );\n\t}\n}, 100 );" },
    'unminified-css': { t: 'Unminified CSS', m: ['FCP'], why: 'Whitespace and comments make files larger than needed.', steps: ['Turn on CSS minification in your cache or performance plugin, or in the CDN.'] },
    'unminified-javascript': { t: 'Unminified JavaScript', m: ['TBT'], why: 'Whitespace and comments make files larger than needed.', steps: ['Turn on JavaScript minification in your cache or performance plugin, or in the CDN.', 'Check custom theme scripts; ship the minified build.'] },
    'legacy-javascript': { t: 'Legacy JavaScript', m: ['TBT'], why: 'Old-browser polyfills add weight for modern browsers.', steps: ['Update themes and plugins; newer versions often drop polyfills.', 'If you build your own theme, target modern browsers (browserslist) in your bundler.'] },
    'uses-text-compression': { t: 'No text compression', m: ['FCP', 'LCP'], why: 'HTML, CSS and JS are sent without gzip or Brotli.',
      steps: ['Enable Brotli or gzip at the server (LiteSpeed and Nginx hosts have a switch; on Apache enable mod_deflate).', 'If you use a CDN, turn on its compression.'],
      code: '# .htaccess (Apache)\n<IfModule mod_deflate.c>\nAddOutputFilterByType DEFLATE text/html text/css application/javascript application/json image/svg+xml\n</IfModule>' },
    'uses-long-cache-ttl': { t: 'Short browser cache for static files', m: ['LCP'], why: 'Returning visitors re-download files that never change.',
      steps: ['Set long cache lifetimes for images, fonts, CSS and JS (one year for versioned files).', 'Use a CDN or your cache plugin\'s browser-cache option.'],
      code: '# .htaccess (Apache)\n<IfModule mod_expires.c>\nExpiresActive On\nExpiresByType image/webp "access plus 1 year"\nExpiresByType image/avif "access plus 1 year"\nExpiresByType image/jpeg "access plus 1 year"\nExpiresByType image/png "access plus 1 year"\nExpiresByType image/svg+xml "access plus 1 year"\nExpiresByType font/woff2 "access plus 1 year"\nExpiresByType text/css "access plus 1 year"\nExpiresByType application/javascript "access plus 1 year"\n</IfModule>' },
    'uses-optimized-images': { t: 'Images are not compressed enough', m: ['LCP'], why: 'The images are larger in bytes than they need to be.', steps: ['Compress before upload (about 75-82 quality is usually enough).', 'Use an image optimisation plugin or your CDN\'s image service for existing media.'] },
    'modern-image-formats': { t: 'Use WebP or AVIF', m: ['LCP'], why: 'WebP and AVIF are much smaller than JPEG and PNG at the same quality.', steps: ['WordPress can output WebP for new uploads (Settings, Media in recent versions, or the <code>image_editor_output_format</code> filter).', 'Convert existing images with a plugin or at the CDN.'],
      code: "add_filter( 'image_editor_output_format', function ( $formats ) {\n\t$formats['image/jpeg'] = 'image/webp';\n\t$formats['image/png']  = 'image/webp';\n\treturn $formats;\n} );" },
    'uses-responsive-images': { t: 'Images larger than they are displayed', m: ['LCP'], why: 'Phones download desktop-size images.', steps: ['Use proper image sizes in the editor (not "Full size" for small spots).', 'Make sure the theme outputs <code>srcset</code> and <code>sizes</code>; WordPress does this for images added in the editor.', 'Regenerate thumbnails after changing theme image sizes.'] },
    'offscreen-images': { t: 'Images load too early', m: ['LCP', 'FCP'], why: 'Images below the fold compete with the content that matters first.', steps: ['Use native lazy loading (<code>loading="lazy"</code>) for images below the fold. WordPress adds it by default.', 'Do not lazy-load the top image (see the LCP item).'] },
    'lcp-lazy-loaded': { t: 'Main image is lazy-loaded', m: ['LCP'], why: 'The largest image on the page should load first, not last.',
      steps: ['Remove lazy loading from the first large image (hero, featured image).', 'Add <code>fetchpriority="high"</code> to it.'],
      code: "add_filter( 'wp_get_attachment_image_attributes', function ( $attr, $attachment ) {\n\tif ( is_front_page() && 'hero' === ( $attr['data-role'] ?? '' ) ) {\n\t\t$attr['loading']       = 'eager';\n\t\t$attr['fetchpriority'] = 'high';\n\t}\n\treturn $attr;\n}, 10, 2 );" },
    'prioritize-lcp-image': { t: 'Prioritise the main image', m: ['LCP'], why: 'The browser finds the main image late.', steps: ['Add <code>fetchpriority="high"</code> to the main image.', 'Preload it from the header if it is a CSS background.'],
      code: "add_action( 'wp_head', function () {\n\tif ( is_front_page() ) {\n\t\techo '<link rel=\"preload\" as=\"image\" href=\"' . esc_url( get_theme_file_uri( 'hero.webp' ) ) . '\" fetchpriority=\"high\">';\n\t}\n}, 1 );" },
    'largest-contentful-paint-element': { t: 'Largest Contentful Paint element', m: ['LCP'], why: 'This is the element that sets your LCP time. Speed up exactly this one.', steps: ['Check whether it is an image, a heading, or a background image.', 'If it is an image: compress, resize, preload and do not lazy-load it.', 'If it is text: remove render-blocking CSS and load fonts with <code>font-display: swap</code>.', 'Avoid sliders and animated intros for the first screen.'] },
    'efficient-animated-content': { t: 'Animated GIFs', m: ['LCP'], why: 'GIFs are huge compared to video.', steps: ['Replace GIFs with MP4 or WebM (<code>&lt;video autoplay muted loop playsinline&gt;</code>).'] },
    'font-display': { t: 'Fonts hide text while loading', m: ['FCP', 'LCP'], why: 'Text is invisible until the font file arrives.',
      steps: ['Add <code>font-display: swap</code> to every @font-face (Google Fonts URLs accept <code>&amp;display=swap</code>).', 'Host fonts locally and use WOFF2 only.', 'Use fewer weights and families.'],
      code: '@font-face {\n  font-family: "Inter";\n  src: url("/fonts/inter.woff2") format("woff2");\n  font-weight: 400;\n  font-display: swap;\n}' },
    'uses-rel-preconnect': { t: 'Connect early to important origins', m: ['LCP', 'FCP'], why: 'Third-party hosts need DNS, TCP and TLS time.', steps: ['Add <code>preconnect</code> for the one or two origins that matter (fonts, CDN).', 'Do not add more than about three.'],
      code: "add_filter( 'wp_resource_hints', function ( $urls, $type ) {\n\tif ( 'preconnect' === $type ) {\n\t\t$urls[] = 'https://fonts.gstatic.com';\n\t}\n\treturn $urls;\n}, 10, 2 );" },
    'layout-shift-elements': { t: 'Elements that shift the layout', m: ['CLS'], why: 'These elements move after they appear, which makes pages jump.', steps: ['Give images, videos, iframes and ads a width and height (or <code>aspect-ratio</code>).', 'Reserve space for banners, cookie bars and embeds.', 'Do not insert content above existing content after load.'] },
    'unsized-images': { t: 'Images without width and height', m: ['CLS'], why: 'The browser cannot reserve space before the image loads.', steps: ['Add width and height attributes (WordPress adds them for images inserted in the editor).', 'Fix images in theme templates and page-builder widgets.', 'Use <code>aspect-ratio</code> in CSS for background or dynamic images.'],
      code: 'img, video { max-width: 100%; height: auto; }\n.hero-media { aspect-ratio: 16 / 9; }' },
    'non-composited-animations': { t: 'Animations that cause layout work', m: ['CLS'], why: 'Animating width, height, top or left is expensive and can shift layout.', steps: ['Animate only <code>transform</code> and <code>opacity</code>.'] },
    'third-party-summary': { t: 'Third-party scripts', m: ['TBT', 'INP'], why: 'Analytics, chat, ads and widgets can block the main thread.', steps: ['Remove tags and widgets you do not use.', 'Load chat, maps and video embeds on interaction (click to load).', 'Load analytics with <code>defer</code> or through a tag manager after load.'] },
    'bootup-time': { t: 'JavaScript execution time', m: ['TBT', 'INP'], why: 'Scripts keep the browser busy, so taps and clicks feel slow.', steps: ['Find the scripts with the longest time in the report.', 'Remove or replace the heaviest plugin or script.', 'Defer non-critical scripts.'] },
    'mainthread-work-breakdown': { t: 'Main thread work', m: ['TBT', 'INP'], why: 'The browser spends too long on script, style and layout work.', steps: ['Reduce JavaScript and DOM size.', 'Avoid page builders\' heavy animations on the first screen.'] },
    'long-tasks': { t: 'Long tasks', m: ['TBT', 'INP'], why: 'Single tasks over 50 ms block taps and scrolling.', steps: ['Split heavy scripts or load them later.', 'Remove sliders and parallax that run on load.'] },
    'dom-size': { t: 'Very large page structure (DOM)', m: ['TBT', 'INP'], why: 'Thousands of elements slow style calculation and every interaction.', steps: ['Simplify page-builder layouts (fewer nested sections and columns).', 'Paginate long lists and comment threads.', 'Load long content (menus, mega menus) only when opened.'] },
    'total-byte-weight': { t: 'Page is too heavy', m: ['LCP'], why: 'Total download size is large, especially on mobile networks.', steps: ['Compress images and serve WebP/AVIF.', 'Remove unused plugins, fonts and scripts.', 'Lazy-load videos and embeds.'] },
    'critical-request-chains': { t: 'Long chains of dependent requests', m: ['LCP', 'FCP'], why: 'Resources that load other resources delay the first paint.', steps: ['Avoid @import in CSS.', 'Preload the key font and hero image.', 'Reduce nested loaders (font CSS that loads font files, scripts that load scripts).'] },
    'viewport': { t: 'Missing mobile viewport', m: ['FCP'], why: 'Without a viewport tag, phones render a desktop page.', steps: ['Add <code>&lt;meta name="viewport" content="width=device-width, initial-scale=1"&gt;</code> in the theme header.'] },
    'cache-insight': { t: 'Cache lifetimes', m: ['LCP'], why: 'Static files are not cached for long.', steps: ['See the "Short browser cache" item; set long cache lifetimes for static files.'] }
  };

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

  /** Pull lab and field numbers out of a PSI v5 response. */
  function metrics(psi) {
    var lh = (psi && psi.lighthouseResult) || {}, a = lh.audits || {}, le = (psi && psi.loadingExperience && psi.loadingExperience.metrics) || {};
    function av(id) { return a[id] ? num(a[id].numericValue) : null; }
    function fv(k, div) { return le[k] && num(le[k].percentile) != null ? le[k].percentile / (div || 1) : null; }
    var lab = { LCP: av('largest-contentful-paint'), CLS: av('cumulative-layout-shift'), TBT: av('total-blocking-time'), FCP: av('first-contentful-paint'), SI: av('speed-index'), TTFB: av('server-response-time') };
    var field = { LCP: fv('LARGEST_CONTENTFUL_PAINT_MS'), CLS: fv('CUMULATIVE_LAYOUT_SHIFT_SCORE', 100), INP: fv('INTERACTION_TO_NEXT_PAINT'), FCP: fv('FIRST_CONTENTFUL_PAINT_MS'), TTFB: fv('EXPERIMENTAL_TIME_TO_FIRST_BYTE') };
    var perf = lh.categories && lh.categories.performance && num(lh.categories.performance.score);
    return { lab: lab, field: field, score: perf == null ? null : Math.round(perf * 100), hasField: Object.keys(field).some(function (k) { return field[k] != null; }), finalUrl: lh.finalUrl || lh.requestedUrl || '' };
  }

  /** Issues sorted by how much they should help, using Lighthouse's own savings numbers. */
  function issues(psi) {
    var a = (psi && psi.lighthouseResult && psi.lighthouseResult.audits) || {}, out = [];
    Object.keys(FIXES).forEach(function (id) {
      var au = a[id];
      if (!au) return;
      var sc = au.score, mode = au.scoreDisplayMode;
      if (mode === 'notApplicable' || mode === 'manual' || mode === 'error') return;
      var failing = sc != null ? sc < 0.9 : (mode === 'informative' && au.details && au.details.items && au.details.items.length > 0 && (id === 'layout-shift-elements' || id === 'largest-contentful-paint-element' || id === 'third-party-summary'));
      if (!failing) return;
      var ms = (au.details && num(au.details.overallSavingsMs)) || 0, bytes = (au.details && num(au.details.overallSavingsBytes)) || 0;
      var ms2 = 0;
      if (au.metricSavings) Object.keys(au.metricSavings).forEach(function (k) { if (k === 'CLS') ms2 += au.metricSavings[k] * 4000; else ms2 += au.metricSavings[k] || 0; });
      var weight = Math.max(ms, ms2) + bytes / 200 + (sc != null ? (1 - sc) * 100 : 20);
      out.push({ id: id, fix: FIXES[id], score: sc, display: au.displayValue || '', savingsMs: Math.round(Math.max(ms, ms2)), savingsBytes: Math.round(bytes), weight: weight, items: sample(au) });
    });
    out.sort(function (x, y) { return y.weight - x.weight; });
    return out;
  }

  /** A few offending resource names so the advice is concrete. */
  function sample(au) {
    var items = (au.details && au.details.items) || [], res = [];
    for (var i = 0; i < items.length && res.length < 5; i++) {
      var it = items[i], u = it.url || (it.node && (it.node.snippet || it.node.selector)) || it.entity || (it.source && it.source.url) || '';
      if (typeof u === 'string' && u) res.push(u.length > 110 ? u.slice(0, 107) + '...' : u);
    }
    return res;
  }

  /** Group by the metric each issue helps (first listed metric). */
  function byMetric(list) {
    var g = { LCP: [], CLS: [], TBT: [], FCP: [] };
    list.forEach(function (x) { var k = x.fix.m[0]; (g[k] = g[k] || []).push(x); });
    return g;
  }

  function fmt(name, v) {
    if (v == null) return 'n/a';
    if (name === 'CLS') return (Math.round(v * 1000) / 1000).toString();
    return v >= 1000 ? (Math.round(v / 100) / 10) + ' s' : Math.round(v) + ' ms';
  }

  function stripTags(s) { return String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }

  function markdown(url, strategy, m, list) {
    var L = ['# Core Web Vitals report', '', 'URL: ' + url, 'Device: ' + strategy, 'Lighthouse performance score: ' + (m.score == null ? 'n/a' : m.score + '/100'), '', '## Metrics', '', '| Metric | Lab | Real users (28 days) |', '|---|---|---|'];
    ['LCP', 'INP', 'CLS', 'TBT', 'FCP'].forEach(function (k) {
      L.push('| ' + k + ' | ' + (m.lab[k] != null ? fmt(k, m.lab[k]) + ' (' + rate(k, m.lab[k]) + ')' : '-') + ' | ' + (m.field[k] != null ? fmt(k, m.field[k]) + ' (' + rate(k, m.field[k]) + ')' : '-') + ' |');
    });
    L.push('', '## What to fix, in order', '');
    list.forEach(function (x, i) {
      L.push((i + 1) + '. **' + x.fix.t + '** (helps ' + x.fix.m.join(', ') + (x.savingsMs ? ', about ' + x.savingsMs + ' ms' : '') + ')');
      L.push('   - Why: ' + x.fix.why);
      x.fix.steps.forEach(function (s) { L.push('   - ' + stripTags(s)); });
      if (x.items.length) L.push('   - Found: ' + x.items.join('; '));
      L.push('');
    });
    L.push('_Generated with Speedwright Core Web Vitals Fixer, https://itsdarshanpatel.github.io/core-web-vitals-fixer/_');
    return L.join('\n');
  }

  /** Accept a PSI API response or a bare Lighthouse report (DevTools / CLI export). */
  function wrap(obj) {
    if (!obj || typeof obj !== 'object') return null;
    if (obj.lighthouseResult && obj.lighthouseResult.audits) return obj;
    if (obj.audits && obj.categories) return { lighthouseResult: obj };
    return null;
  }

  function apiUrl(url, strategy, key) {
    var u = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=' + encodeURIComponent(url) + '&strategy=' + (strategy === 'desktop' ? 'desktop' : 'mobile') + '&category=performance&locale=en';
    if (key) u += '&key=' + encodeURIComponent(key);
    return u;
  }

  function normalizeUrl(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    try { var u = new URL(s); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return ''; return u.href; } catch (e) { return ''; }
  }

  function friendlyError(status, body) {
    var msg = body && body.error && body.error.message ? String(body.error.message) : '';
    if (status === 429 || /quota|rate/i.test(msg)) return 'Google\'s free PageSpeed quota is used up for now. Add your own free API key below, or try again in a few minutes.';
    if (status === 400 || /invalid|unable|FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST/i.test(msg)) return 'Google could not load that page. Check that the address is public (not behind a login or "coming soon" mode) and works in a browser.';
    if (status === 403) return 'Google refused the request. If you added an API key, check that the "PageSpeed Insights API" is enabled for it.';
    if (status === 500 || status === 503) return 'Google had a temporary problem. Please try again in a minute.';
    return 'The test did not finish' + (msg ? ' (' + msg.slice(0, 160) + ')' : '') + '. Please try again.';
  }

  return { LIMITS: LIMITS, FIXES: FIXES, rate: rate, metrics: metrics, issues: issues, byMetric: byMetric, fmt: fmt, markdown: markdown, apiUrl: apiUrl, wrap: wrap, normalizeUrl: normalizeUrl, friendlyError: friendlyError, stripTags: stripTags };
});
