'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');

const MAX_UPSTREAMS = 8;

/** Turn whatever the user pasted (stremio://, .../manifest.json, bare host) into a clean base URL. */
function normalizeUpstream(input) {
  let s = String(input || '').trim();
  if (!s) return null;
  s = s.replace(/^stremio:\/\//i, 'https://');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  u.hash = '';
  u.pathname = u.pathname.replace(/\/manifest\.json$/i, '').replace(/\/+$/, '') || '/';
  return u.href;
}

function sanitize(raw) {
  const list = Array.isArray(raw && raw.upstreams) ? raw.upstreams : [];
  const upstreams = [...new Set(list.map(normalizeUpstream).filter(Boolean))].slice(0, MAX_UPSTREAMS);
  return {
    upstreams,
    dubOnly: !!(raw && raw.dubOnly),
    keepOthers: !!(raw && raw.keepOthers),
    tmdbKey: raw && typeof raw.tmdbKey === 'string' ? raw.tmdbKey.trim().slice(0, 600) : '',
  };
}

function encodeConfig(cfg) {
  return Buffer.from(JSON.stringify(cfg)).toString('base64url');
}

function decodeConfig(segment) {
  try {
    if (!segment || segment.length > 6000) return null;
    return sanitize(JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')));
  } catch {
    return null;
  }
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x === '::1' || x === '::') return true;
    if (x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80')) return true;
    if (x.startsWith('::ffff:')) {
      const m = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
      return m ? isPrivateIp(m[1]) : true;
    }
    return false;
  }
  return true;
}

/**
 * The server fetches URLs a user typed in, so on a public deploy we refuse
 * localhost / LAN / cloud-metadata targets. Set ALLOW_PRIVATE_UPSTREAMS=1 to
 * allow them (the local runner does this by default).
 */
async function assertPublicHost(href) {
  if (process.env.ALLOW_PRIVATE_UPSTREAMS === '1') return;
  const host = new URL(href).hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error('blocked host: ' + host);
  }
}

module.exports = { normalizeUpstream, sanitize, encodeConfig, decodeConfig, assertPublicHost, MAX_UPSTREAMS };
