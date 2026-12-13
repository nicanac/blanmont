import React from 'react';
import RideReviewStrip from './RideReviewStrip';
import RideFeedbackStrip from './RideFeedbackStrip';
import type { HomeRideReview } from '@/app/lib/home-ride-review';

/**
 * The post-ride card (app/lib/home-ride-review): the questions left (vote, then trace reviews),
 * else what the riders said; null when there is neither.
 */
export function rideReviewSlot(review: HomeRideReview): React.ReactNode {
  if (review.pending.length > 0) return <RideReviewStrip requests={review.pending} />;
  // Nothing left to answer: what the riders said, for the rest of the window.
  if (review.feedback) return <RideFeedbackStrip ride={review.feedback} />;
  return null;
}
