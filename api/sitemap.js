// Dynamic sitemap + robots so no domain has to be hard-coded.
'use strict';
const PAGES = ['', 'courses', 'ai-courses', 'business', 'charity', 'studio', 'academy', 'initiatives', 'projects', 'guard', 'community', 'about', 'contact'];
module.exports = function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const base = 'https://' + host;
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (req.url.indexOf('robots') > -1) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send('User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ' + base + '/sitemap.xml\n');
  }
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  const day = new Date().toISOString().slice(0, 10);
  res.status(200).send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + PAGES.map(p => '<url><loc>' + base + '/' + p + '</loc><lastmod>' + day + '</lastmod><priority>' + (p ? '0.8' : '1.0') + '</priority></url>').join('') + '</urlset>\n');
};
