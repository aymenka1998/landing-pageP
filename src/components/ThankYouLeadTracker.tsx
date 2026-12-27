'use client';

import { useEffect, useRef } from 'react';
import { trackLead } from './TrackingPixels';

export default function ThankYouLeadTracker({
  product,
  orderId,
  value,
}: {
  product: string;
  orderId: string;
  value?: number;
}) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    try {
      const key = `sdz_lead_${orderId}`;
      if (orderId && typeof sessionStorage !== 'undefined') {
        if (sessionStorage.getItem(key) === '1') return;
        sessionStorage.setItem(key, '1');
      }
    } catch {}
    trackLead({ product, value, currency: 'DZD' });
  }, [product, orderId, value]);

  return null;
}
