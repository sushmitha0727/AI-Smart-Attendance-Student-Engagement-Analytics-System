export type WifiMatchMode = 'exact_ip' | 'subnet_24';

export type WifiMatchRule =
  | 'disabled'
  | 'exact_ip'
  | 'subnet_24'
  | 'campus_cidr'
  | 'mismatch'
  | 'unavailable';

export interface WifiVerificationParams {
  requiredEnabled: boolean;
  facultyIp?: string | null;
  facultySubnet?: string | null;
  studentIp?: string | null;
  matchMode?: WifiMatchMode;
  allowedCidrs?: string[];
  wifiNetworkLabel?: string;
}

export interface WifiVerificationResult {
  verified: boolean;
  matchedRule: WifiMatchRule;
  reason: string;
  studentIp: string;
  studentSubnet: string;
  expectedIp: string;
  expectedSubnet: string;
}

/**
 * Validates a dotted-quad IPv4 address (e.g. 192.168.1.42).
 */
export function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every(part => {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

/**
 * Validates an IPv6 address (standard or compressed).
 */
export function isValidIpv6(ip: string): boolean {
  if (!ip || !ip.includes(':')) return false;
  if (ip.length > 45) return false;
  if (!/^[0-9a-fA-F:]+$/.test(ip)) return false;
  const doubleColons = ip.split('::');
  if (doubleColons.length > 2) return false;
  const groups = ip.split(':').filter(Boolean);
  if (doubleColons.length === 1 && groups.length !== 8) return false;
  if (doubleColons.length === 2 && groups.length >= 8) return false;
  return groups.every(g => g.length >= 1 && g.length <= 4);
}

export function isValidIp(ip: string): boolean {
  return isValidIpv4(ip) || isValidIpv6(ip);
}

/**
 * Normalizes raw client IP strings from Express / reverse proxies:
 * - Picks the leftmost client IP from comma-separated X-Forwarded-For headers
 * - Strips bracketed IPv6 ports ([::1]:54321) and IPv4 ports (1.2.3.4:54321)
 * - Unwraps IPv4-mapped IPv6 addresses (::ffff:192.168.1.10 -> 192.168.1.10)
 * - Maps loopback ::1 -> 127.0.0.1 for consistent local testing
 */
export function normalizeClientIp(rawIp: string | string[] | undefined | null): string {
  if (!rawIp) return '';
  const combined = Array.isArray(rawIp) ? rawIp.join(',') : String(rawIp);
  const candidates = combined
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    let cleaned = candidate.trim();

    // Strip IPv6 bracket notation with optional port: [2001:db8::1]:443
    const bracketMatch = cleaned.match(/^\[([^\]]+)\](?::\d+)?$/);
    if (bracketMatch) {
      cleaned = bracketMatch[1];
    }

    // Strip IPv4 :port suffix
    if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(cleaned)) {
      cleaned = cleaned.split(':')[0];
    }

    // Strip IPv6 zone index (e.g., fe80::1%eth0)
    const zoneIdx = cleaned.indexOf('%');
    if (zoneIdx !== -1) {
      cleaned = cleaned.slice(0, zoneIdx);
    }

    cleaned = cleaned.toLowerCase();

    // Unwrap IPv4-mapped IPv6
    if (cleaned.startsWith('::ffff:')) {
      const mapped = cleaned.slice(7);
      if (isValidIpv4(mapped)) {
        return mapped;
      }
    }

    if (cleaned === '::1') {
      return '127.0.0.1';
    }

    if (isValidIp(cleaned)) {
      return cleaned;
    }
  }

  return '';
}

/**
 * Expands a compressed IPv6 address into 8 lowercase 4-hex-digit groups.
 */
function expandIpv6(ip: string): string[] | null {
  if (!isValidIpv6(ip)) return null;
  const normalized = ip.toLowerCase();
  if (normalized.includes('::')) {
    const [leftRaw, rightRaw] = normalized.split('::');
    const left = leftRaw ? leftRaw.split(':') : [];
    const right = rightRaw ? rightRaw.split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return null;
    const full = [...left, ...Array(missing).fill('0'), ...right];
    return full.map(g => g.padStart(4, '0'));
  }
  const parts = normalized.split(':');
  if (parts.length !== 8) return null;
  return parts.map(g => g.padStart(4, '0'));
}

/**
 * Computes a network subnet identifier:
 * - IPv4 -> /24 subnet (e.g. 203.0.113.42 -> 203.0.113.0/24)
 * - IPv6 -> /64 prefix (e.g. 2001:db8:1:2::5 -> 2001:0db8:0001:0002::/64)
 */
export function getNetworkSubnet(rawIp: string | undefined | null): string {
  const ip = normalizeClientIp(rawIp);
  if (!ip) return '';

  if (isValidIpv4(ip)) {
    const octets = ip.split('.');
    return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
  }

  const expanded = expandIpv6(ip);
  if (expanded) {
    return `${expanded.slice(0, 4).join(':')}::/64`;
  }

  return '';
}

function ipv4ToUint32(ip: string): number {
  const [a, b, c, d] = ip.split('.').map(Number);
  return (((a << 24) | (b << 16) | (c << 8) | d) >>> 0);
}

/**
 * Checks whether an IP matches an exact IP or IPv4 CIDR block (e.g. 203.0.113.0/24).
 */
export function ipMatchesCidr(rawIp: string, rawCidrOrIp: string): boolean {
  const ip = normalizeClientIp(rawIp);
  const entry = (rawCidrOrIp || '').trim();
  if (!ip || !entry) return false;

  if (!entry.includes('/')) {
    const targetIp = normalizeClientIp(entry);
    return Boolean(targetIp && targetIp === ip);
  }

  const [networkRaw, prefixRaw] = entry.split('/');
  if (!/^\d{1,3}$/.test(prefixRaw || '')) return false;
  const prefix = Number(prefixRaw);

  const networkIp = normalizeClientIp(networkRaw);
  if (isValidIpv4(ip) && isValidIpv4(networkIp) && prefix >= 0 && prefix <= 32) {
    if (prefix === 0) return true;
    const mask = (~0 << (32 - prefix)) >>> 0;
    return (ipv4ToUint32(ip) & mask) === (ipv4ToUint32(networkIp) & mask);
  }

  // Support /64 IPv6 prefix check
  if (isValidIpv6(ip) && isValidIpv6(networkIp) && prefix === 64) {
    return getNetworkSubnet(ip) === getNetworkSubnet(networkIp);
  }

  return false;
}

/**
 * Validates a comma/newline-separated list of IPv4/IPv6 addresses or CIDR blocks.
 */
export function parseAllowedCidrsInput(raw: string): { valid: string[]; invalid: string[] } {
  const tokens = (raw || '')
    .split(/[\n,]+/)
    .map(t => t.trim())
    .filter(Boolean);

  const valid: string[] = [];
  const invalid: string[] = [];

  for (const token of tokens) {
    if (!token.includes('/')) {
      const normalized = normalizeClientIp(token);
      if (normalized) {
        valid.push(normalized);
      } else {
        invalid.push(token);
      }
      continue;
    }

    const parts = token.split('/');
    if (parts.length !== 2 || !/^\d{1,3}$/.test(parts[1])) {
      invalid.push(token);
      continue;
    }

    const net = normalizeClientIp(parts[0]);
    const prefix = Number(parts[1]);
    if (isValidIpv4(net) && prefix >= 8 && prefix <= 32) {
      valid.push(`${net}/${prefix}`);
    } else if (isValidIpv6(net) && prefix === 64) {
      valid.push(`${net}/64`);
    } else {
      invalid.push(token);
    }
  }

  return {
    valid: Array.from(new Set(valid)),
    invalid,
  };
}

/**
 * Verifies whether a student is connected to the same Wi-Fi network as the faculty session.
 * Fails closed when Wi-Fi restriction is enabled and network identity cannot be confirmed.
 */
export function verifySameWifiNetwork(params: WifiVerificationParams): WifiVerificationResult {
  const {
    requiredEnabled,
    facultyIp: rawFacultyIp,
    facultySubnet: rawFacultySubnet,
    studentIp: rawStudentIp,
    matchMode = 'exact_ip',
    allowedCidrs = [],
    wifiNetworkLabel,
  } = params;

  const studentIp = normalizeClientIp(rawStudentIp);
  const studentSubnet = getNetworkSubnet(studentIp);
  const expectedIp = normalizeClientIp(rawFacultyIp);
  const expectedSubnet =
    rawFacultySubnet && rawFacultySubnet.includes('/')
      ? rawFacultySubnet.trim()
      : getNetworkSubnet(expectedIp);

  if (!requiredEnabled) {
    return {
      verified: true,
      matchedRule: 'disabled',
      reason: 'Same Wi-Fi restriction is not enabled for this session.',
      studentIp,
      studentSubnet,
      expectedIp,
      expectedSubnet,
    };
  }

  if (!studentIp) {
    return {
      verified: false,
      matchedRule: 'unavailable',
      reason:
        'Unable to verify your Wi-Fi network connection. Connect to the classroom Wi-Fi and retry.',
      studentIp,
      studentSubnet,
      expectedIp,
      expectedSubnet,
    };
  }

  const sanitizedCidrs = (allowedCidrs || []).filter(Boolean);

  // 1. Exact public/gateway Wi-Fi IP match (devices behind the same Wi-Fi router / hotspot)
  if (expectedIp && studentIp === expectedIp) {
    return {
      verified: true,
      matchedRule: 'exact_ip',
      reason: `Connected to the same Wi-Fi network${wifiNetworkLabel ? ` (${wifiNetworkLabel})` : ''}.`,
      studentIp,
      studentSubnet,
      expectedIp,
      expectedSubnet,
    };
  }

  // 2. Same /24 (IPv4) or /64 (IPv6) campus subnet match when enabled
  if (matchMode === 'subnet_24' && expectedSubnet && studentSubnet && studentSubnet === expectedSubnet) {
    return {
      verified: true,
      matchedRule: 'subnet_24',
      reason: `Connected to the same classroom Wi-Fi subnet (${studentSubnet}).`,
      studentIp,
      studentSubnet,
      expectedIp,
      expectedSubnet,
    };
  }

  // 3. Optional institution-configured Campus Wi-Fi CIDR allowlist
  // Both student and faculty (when facultyIp is known) must belong to an allowed campus CIDR
  if (sanitizedCidrs.length > 0) {
    const studentInCampus = sanitizedCidrs.some(cidr => ipMatchesCidr(studentIp, cidr));
    const facultyInCampus =
      !expectedIp || sanitizedCidrs.some(cidr => ipMatchesCidr(expectedIp, cidr));

    if (studentInCampus && facultyInCampus) {
      return {
        verified: true,
        matchedRule: 'campus_cidr',
        reason: `Verified on authorized Campus Wi-Fi network${wifiNetworkLabel ? ` (${wifiNetworkLabel})` : ''}.`,
        studentIp,
        studentSubnet,
        expectedIp,
        expectedSubnet,
      };
    }
  }

  // Fail closed if faculty network IP was never captured
  if (!expectedIp && !expectedSubnet) {
    return {
      verified: false,
      matchedRule: 'unavailable',
      reason:
        'Classroom Wi-Fi network reference is missing for this session. Ask your instructor to restart the session.',
      studentIp,
      studentSubnet,
      expectedIp,
      expectedSubnet,
    };
  }

  const labelText = wifiNetworkLabel ? ` "${wifiNetworkLabel}"` : '';
  return {
    verified: false,
    matchedRule: 'mismatch',
    reason: `Different Wi-Fi network detected (${studentIp}). Attendance can only be marked from the same Wi-Fi network${labelText} as your instructor.`,
    studentIp,
    studentSubnet,
    expectedIp,
    expectedSubnet,
  };
}
