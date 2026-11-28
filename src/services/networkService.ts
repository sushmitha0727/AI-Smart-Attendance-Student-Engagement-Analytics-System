import { WifiMatchMode, WifiMatchRule } from '../utils/networkVerification';

export interface NetworkContextInfo {
  ip: string;
  subnet: string;
  networkFingerprint: string;
  detectedAt: number;
}

export interface ServerWifiVerifyResponse {
  verified: boolean;
  matchedRule: WifiMatchRule;
  reason: string;
  studentIp: string;
  studentSubnet: string;
  expectedIp: string;
  expectedSubnet: string;
  networkFingerprint?: string;
  checkedAt: number;
}

/**
 * Queries the backend for the current device's real server-observed network IP & subnet.
 */
export async function fetchCurrentNetworkContext(): Promise<NetworkContextInfo> {
  const response = await fetch('/api/network-context', {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Unable to detect network (HTTP ${response.status}).`);
  }

  const data = await response.json();
  return {
    ip: typeof data.ip === 'string' ? data.ip : '',
    subnet: typeof data.subnet === 'string' ? data.subnet : '',
    networkFingerprint: typeof data.networkFingerprint === 'string' ? data.networkFingerprint : '',
    detectedAt: typeof data.detectedAt === 'number' ? data.detectedAt : Date.now(),
  };
}

/**
 * Verifies on the backend that the student's live HTTP connection matches
 * the faculty's classroom Wi-Fi network.
 */
export async function verifyStudentWifiOnServer(params: {
  wifiRestrictionEnabled: boolean;
  facultyIp?: string;
  facultySubnet?: string;
  matchMode?: WifiMatchMode;
  allowedCidrs?: string[];
  wifiNetworkLabel?: string;
}): Promise<ServerWifiVerifyResponse> {
  const response = await fetch('/api/attendance/verify-wifi', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      wifiRestrictionEnabled: params.wifiRestrictionEnabled,
      facultyIp: params.facultyIp || '',
      facultySubnet: params.facultySubnet || '',
      matchMode: params.matchMode || 'exact_ip',
      allowedCidrs: params.allowedCidrs || [],
      wifiNetworkLabel: params.wifiNetworkLabel || '',
    }),
  });

  if (!response.ok) {
    throw new Error(`Wi-Fi verification service unavailable (HTTP ${response.status}).`);
  }

  const data = await response.json();
  return {
    verified: Boolean(data.verified),
    matchedRule: data.matchedRule || 'unavailable',
    reason: typeof data.reason === 'string' ? data.reason : 'Unable to verify Wi-Fi network.',
    studentIp: typeof data.studentIp === 'string' ? data.studentIp : '',
    studentSubnet: typeof data.studentSubnet === 'string' ? data.studentSubnet : '',
    expectedIp: typeof data.expectedIp === 'string' ? data.expectedIp : '',
    expectedSubnet: typeof data.expectedSubnet === 'string' ? data.expectedSubnet : '',
    networkFingerprint: typeof data.networkFingerprint === 'string' ? data.networkFingerprint : '',
    checkedAt: typeof data.checkedAt === 'number' ? data.checkedAt : Date.now(),
  };
}
