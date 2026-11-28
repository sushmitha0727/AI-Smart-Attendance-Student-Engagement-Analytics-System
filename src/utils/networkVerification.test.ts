import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeClientIp,
  getNetworkSubnet,
  ipMatchesCidr,
  parseAllowedCidrsInput,
  verifySameWifiNetwork,
} from './networkVerification.ts';

describe('networkVerification', () => {
  it('normalizes X-Forwarded-For, IPv4-mapped IPv6, ports, and loopback addresses', () => {
    assert.equal(normalizeClientIp('203.0.113.25, 10.0.0.1'), '203.0.113.25');
    assert.equal(normalizeClientIp('::ffff:192.168.1.42'), '192.168.1.42');
    assert.equal(normalizeClientIp('192.168.1.42:55123'), '192.168.1.42');
    assert.equal(normalizeClientIp('::1'), '127.0.0.1');
    assert.equal(normalizeClientIp('[::1]:3000'), '127.0.0.1');
    assert.equal(normalizeClientIp('not-an-ip'), '');
    assert.equal(normalizeClientIp(undefined), '');
  });

  it('computes /24 subnet for IPv4 and /64 prefix for IPv6', () => {
    assert.equal(getNetworkSubnet('203.0.113.42'), '203.0.113.0/24');
    assert.equal(getNetworkSubnet('::ffff:10.20.30.99'), '10.20.30.0/24');
    assert.equal(getNetworkSubnet('2001:db8:1:2::5'), '2001:0db8:0001:0002::/64');
    assert.equal(getNetworkSubnet('invalid'), '');
  });

  it('matches exact IPs and IPv4 CIDR ranges accurately', () => {
    assert.equal(ipMatchesCidr('203.0.113.42', '203.0.113.42'), true);
    assert.equal(ipMatchesCidr('203.0.113.42', '203.0.113.0/24'), true);
    assert.equal(ipMatchesCidr('203.0.114.42', '203.0.113.0/24'), false);
    assert.equal(ipMatchesCidr('10.12.5.1', '10.12.0.0/16'), true);
    assert.equal(ipMatchesCidr('10.13.5.1', '10.12.0.0/16'), false);
  });

  it('allows exact same Wi-Fi IP and rejects different Wi-Fi IP in exact_ip mode', () => {
    const allowed = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '198.51.100.14',
      studentIp: '::ffff:198.51.100.14',
      matchMode: 'exact_ip',
      wifiNetworkLabel: 'Lab 402 Wi-Fi',
    });
    assert.equal(allowed.verified, true);
    assert.equal(allowed.matchedRule, 'exact_ip');

    const blocked = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '198.51.100.14',
      studentIp: '198.51.100.88',
      matchMode: 'exact_ip',
      wifiNetworkLabel: 'Lab 402 Wi-Fi',
    });
    assert.equal(blocked.verified, false);
    assert.equal(blocked.matchedRule, 'mismatch');
    assert.match(blocked.reason, /Different Wi-Fi network detected/);
  });

  it('allows same /24 subnet and rejects different subnet in subnet_24 mode', () => {
    const allowed = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '198.51.100.14',
      studentIp: '198.51.100.88',
      matchMode: 'subnet_24',
    });
    assert.equal(allowed.verified, true);
    assert.equal(allowed.matchedRule, 'subnet_24');

    const blocked = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '198.51.100.14',
      studentIp: '203.0.113.88',
      matchMode: 'subnet_24',
    });
    assert.equal(blocked.verified, false);
    assert.equal(blocked.matchedRule, 'mismatch');
  });

  it('supports campus CIDR allowlist only when both student and faculty are on campus Wi-Fi', () => {
    const campusAllowed = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '10.40.1.5',
      studentIp: '10.40.2.88',
      matchMode: 'exact_ip',
      allowedCidrs: ['10.40.0.0/16'],
    });
    assert.equal(campusAllowed.verified, true);
    assert.equal(campusAllowed.matchedRule, 'campus_cidr');

    const hotspotBlocked = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '172.16.5.9', // Not on campus Wi-Fi
      studentIp: '10.40.2.88',
      matchMode: 'exact_ip',
      allowedCidrs: ['10.40.0.0/16'],
    });
    assert.equal(hotspotBlocked.verified, false);
    assert.equal(hotspotBlocked.matchedRule, 'mismatch');
  });

  it('fails closed when Wi-Fi check is enabled and student or faculty IP is unavailable', () => {
    const missingStudent = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '198.51.100.14',
      studentIp: '',
    });
    assert.equal(missingStudent.verified, false);
    assert.equal(missingStudent.matchedRule, 'unavailable');

    const missingFaculty = verifySameWifiNetwork({
      requiredEnabled: true,
      facultyIp: '',
      studentIp: '198.51.100.14',
    });
    assert.equal(missingFaculty.verified, false);
    assert.equal(missingFaculty.matchedRule, 'unavailable');
  });

  it('parses valid and invalid admin CIDR allowlist entries', () => {
    const parsed = parseAllowedCidrsInput('203.0.113.0/24, 198.51.100.5, bad-entry, 1.2.3.4/99');
    assert.deepEqual(parsed.valid, ['203.0.113.0/24', '198.51.100.5']);
    assert.deepEqual(parsed.invalid, ['bad-entry', '1.2.3.4/99']);
  });
});
