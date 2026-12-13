import React from 'react';
import RideReviewStrip from './RideReviewStrip';
import RideFeedbackStrip from './RideFeedbackStrip';
import { RiderOfTheDayLead } from './RiderOfTheDayLead';
import { riderOfTheDayLead } from '@/app/lib/ride-review';
import type { HomeRideReview } from '@/app/lib/home-ride-review';

/**
 * The post-ride card (app/lib/home-ride-review): the questions left (vote, then trace reviews)
 * under the rider of the day so far, else what the riders said; null when there is neither.
 */
export function rideReviewSlot(review: HomeRideReview): React.ReactNode {
  if (review.pending.length > 0) {
    // Once the member voted, the rider of the day no longer waits for the last trace review.
    const lead = riderOfTheDayLead(review.pending, review.feedback);
    return (
      <RideReviewStrip
        requests={review.pending}
        lead={lead ? <RiderOfTheDayLead lead={lead} /> : undefined}
      />
    );
  }
  // Nothing left to answer: what the riders said, for the rest of the window.
  if (review.feedback) return <RideFeedbackStrip ride={review.feedback} ballot={review.ballot} />;
  return null;
}
