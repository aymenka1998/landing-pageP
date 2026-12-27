'use client';

import { useEffect, useRef } from 'react';
import { trackLead } from './TrackingPixels';

export default function ThankYouLeadTracker({
  product,
  orderId,
}: {
  product: string;
  orderId: string;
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
    trackLead({ product });
  }, [product, orderId]);

  return null;
}
