import 'server-only';

import { testModemPayConnection } from 'src/server/modempay/modempay';
import { testAppleConnection } from 'src/server/apple/apple-analytics';
import { testGoogleConnection } from 'src/server/google/google-play';

export async function getAppOverview({ includeFinance = false } = {}) {
  const [apple, google, modemPay] = await Promise.allSettled([
    testAppleConnection(),
    testGoogleConnection(),
    includeFinance ? testModemPayConnection() : Promise.resolve(null),
  ]);
  const googleStatus = google.status !== 'fulfilled' ? 'error'
    : google.value.bucketAccessible ? 'report-access-verified' : 'configured-report-access-unverified';
  // Return only safe diagnostic states, not service account IDs or provider error bodies.
  return {
    integrations: {
      apple: { status: apple.status === 'fulfilled' ? 'api-verified' : 'error' },
      google: { status: googleStatus },
      ...(includeFinance ? { modemPay:{ status:modemPay.status === 'fulfilled' && modemPay.value?.configured ? 'configured' : 'error' } } : {}),
    },
    // The reporting integrations do not yet retrieve or normalize store metrics.
    appMetrics: {
      activeUsers: { total:null, apple:null, google:null, available:false },
      installed: { total:null, apple:null, google:null, available:false },
      downloads: { total:null, apple:null, google:null, available:false },
    },
  };
}
