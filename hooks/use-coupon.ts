"use client";

// ============================================================
// useCoupon — client-side coupon state management
// ============================================================

import { useState, useEffect, useCallback } from "react";
import {
  getVisitorState,
  markVisited,
  getCouponCookie,
  setCouponCookie,
  clearCouponCookie,
} from "@/lib/visitor";
import type { Coupon, CouponValidationResult } from "@/types/coupon";

export interface UseCouponReturn {
  couponCode: string;
  setCouponCode: (code: string) => void;
  appliedCoupon: Coupon | null;
  discount: number;
  isApplying: boolean;
  error: string | null;
  applyCoupon: () => Promise<void>;
  removeCoupon: () => void;
  visitorId: string;
}

export function useCoupon(fileCount: number, email?: string): UseCouponReturn {
  const [visitorId, setVisitorId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [discount, setDiscount] = useState(0);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Init visitor on mount
  useEffect(() => {
    const state = getVisitorState();
    setVisitorId(state.visitorId);
    markVisited();

    // Restore coupon from cookie
    const saved = getCouponCookie();
    if (saved) setCouponCode(saved);
  }, []);

  const applyCoupon = useCallback(async () => {
    if (!couponCode.trim()) {
      setError("Enter a coupon code");
      return;
    }

    setIsApplying(true);
    setError(null);

    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode,
          visitorId,
          fileCount,
          email,
        }),
      });

      const result: CouponValidationResult = await res.json();

      if (!result.valid) {
        setError(result.error || "Invalid coupon");
        setAppliedCoupon(null);
        setDiscount(0);
        return;
      }

      setAppliedCoupon(result.coupon || null);
      setDiscount(result.discount || 0);
      setCouponCookie(couponCode);
    } catch {
      setError("Failed to validate coupon");
    } finally {
      setIsApplying(false);
    }
  }, [couponCode, visitorId, fileCount, email]);

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
    setDiscount(0);
    setCouponCode("");
    setError(null);
    clearCouponCookie();
  }, []);

  return {
    couponCode,
    setCouponCode,
    appliedCoupon,
    discount,
    isApplying,
    error,
    applyCoupon,
    removeCoupon,
    visitorId,
  };
}
