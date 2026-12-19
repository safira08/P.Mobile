/**
 * =========================================================================
 * [WEEK 14 - TASK 01] : PRODUCTION CONFIGURATION & ENVIRONMENT SEPARATION
 * =========================================================================
 * Memisahkan konfigurasi Development, Preview, dan Production secara terpusat:
 * - Membaca EXPO_PUBLIC_APP_ENV, EXPO_PUBLIC_API_URL, EXPO_PUBLIC_DEBUG_MODE.
 * - Membaca identitas rilis aplikasi (nama, package/bundleId, versi, build)
 *   langsung dari app.json melalui expo-constants.
 * - Memastikan endpoint produksi selalu menggunakan HTTPS dan debug mode
 *   nonaktif saat aplikasi berjalan pada lingkungan production.
 * - TIDAK menyimpan API secret, private key, atau credential sensitif.
 * =========================================================================
 */

import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type AppEnvironment = 'development' | 'preview' | 'production';

const DEFAULT_API_BASE_URL = 'https://jsonplaceholder.typicode.com';
const DEFAULT_REQUEST_TIMEOUT_MS = 10000;

function resolveAppEnvironment(): AppEnvironment {
  const rawEnv = process.env.EXPO_PUBLIC_APP_ENV?.trim().toLowerCase();
  if (rawEnv === 'production' || rawEnv === 'preview' || rawEnv === 'development') {
    return rawEnv;
  }

  const extraEnv = Constants.expoConfig?.extra?.appEnv;
  if (extraEnv === 'production' || extraEnv === 'preview' || extraEnv === 'development') {
    return extraEnv;
  }

  return __DEV__ ? 'development' : 'production';
}

function resolveApiBaseUrl(appEnv: AppEnvironment): string {
  const candidate = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!candidate) {
    return DEFAULT_API_BASE_URL;
  }

  const normalized = candidate.replace(/\/+$/, '');

  // Pada lingkungan non-development, paksa HTTPS agar traffic API aman
  if (appEnv !== 'development' && !normalized.startsWith('https://')) {
    return DEFAULT_API_BASE_URL;
  }

  return normalized;
}

function resolveDebugMode(appEnv: AppEnvironment): boolean {
  if (appEnv === 'production') {
    return false;
  }

  const rawDebug = process.env.EXPO_PUBLIC_DEBUG_MODE?.trim().toLowerCase();
  if (rawDebug === 'false') {
    return false;
  }
  if (rawDebug === 'true') {
    return true;
  }

  return __DEV__;
}

const resolvedAppEnv = resolveAppEnvironment();
const expoConfig = Constants.expoConfig;

const resolvedApplicationId =
  Platform.OS === 'ios'
    ? (expoConfig?.ios?.bundleIdentifier ?? 'com.umm.simak')
    : (expoConfig?.android?.package ?? 'com.umm.simak');

const resolvedBuildNumber =
  Platform.OS === 'ios'
    ? String(expoConfig?.ios?.buildNumber ?? '1')
    : String(expoConfig?.android?.versionCode ?? 1);

export interface AppConfig {
  readonly appEnv: AppEnvironment;
  readonly isDevelopment: boolean;
  readonly isPreview: boolean;
  readonly isProduction: boolean;
  readonly debugMode: boolean;
  readonly apiBaseUrl: string;
  readonly requestTimeoutMs: number;
  readonly appName: string;
  readonly appSlug: string;
  readonly appVersion: string;
  readonly buildNumber: string;
  readonly applicationId: string;
}

export const ENV: AppConfig = Object.freeze({
  appEnv: resolvedAppEnv,
  isDevelopment: resolvedAppEnv === 'development',
  isPreview: resolvedAppEnv === 'preview',
  isProduction: resolvedAppEnv === 'production',
  debugMode: resolveDebugMode(resolvedAppEnv),
  apiBaseUrl: resolveApiBaseUrl(resolvedAppEnv),
  requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  appName: expoConfig?.name ?? 'SIMAK',
  appSlug: expoConfig?.slug ?? 'simak',
  appVersion: expoConfig?.version ?? '1.0.0',
  buildNumber: resolvedBuildNumber,
  applicationId: resolvedApplicationId,
});

export interface ReleaseConfigAudit {
  isHttpsApi: boolean;
  isDebugDisabledInProd: boolean;
  hasValidAppIdentity: boolean;
  hasVersionInfo: boolean;
  passed: boolean;
}

/**
 * Helper audit kesiapan konfigurasi sebelum build rilis (Slide 6 & Slide 8).
 */
export function auditReleaseConfiguration(): ReleaseConfigAudit {
  const isHttpsApi = ENV.apiBaseUrl.startsWith('https://');
  const isDebugDisabledInProd = !ENV.isProduction || !ENV.debugMode;
  const hasValidAppIdentity =
    Boolean(ENV.appName) &&
    ENV.applicationId.includes('.') &&
    !ENV.applicationId.includes('example');
  const hasVersionInfo = Boolean(ENV.appVersion) && Boolean(ENV.buildNumber);

  return {
    isHttpsApi,
    isDebugDisabledInProd,
    hasValidAppIdentity,
    hasVersionInfo,
    passed: isHttpsApi && isDebugDisabledInProd && hasValidAppIdentity && hasVersionInfo,
  };
}
