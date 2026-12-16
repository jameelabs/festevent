export interface PricingPlanTier {
  id: 'trial' | 'basic' | 'pro' | 'ultra';
  name: string;
  badge?: string;
  duration: string;
  offerPrice: string;
  previousOfferPrice?: string;
  regularPrice: string;
  previousRegularPrice?: string;
  savingsBadge?: string;
  highlighted?: boolean;
  ctaLabel: string;
  limits: string[];
}

export const REVISED_PRICING_PLANS: PricingPlanTier[] = [
  {
    id: 'trial',
    name: 'Trial',
    duration: '3 Days',
    offerPrice: 'Free',
    regularPrice: 'Free',
    ctaLabel: 'Start 3-Day Free Trial',
    limits: [
      '3 Users',
      '25 Programmes',
      '50 Candidates',
      '1 Sub-fest',
      '100 MB Storage',
      'Simple Dashboard',
    ],
  },
  {
    id: 'basic',
    name: 'Basic',
    duration: '3 Months',
    offerPrice: '₹2,500',
    previousOfferPrice: '₹3,000',
    regularPrice: '₹4,000',
    previousRegularPrice: '₹4,500',
    savingsBadge: '₹500 Reduced',
    ctaLabel: 'Choose Basic Plan',
    limits: [
      '10 Users',
      '100 Programmes',
      '200 Candidates',
      '1 Sub-fest',
      '1.0 GB Storage',
      'Simple Dashboard',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    badge: 'Popular',
    duration: '3 Months',
    offerPrice: '₹5,998',
    previousOfferPrice: '₹6,498',
    regularPrice: '₹10,000',
    previousRegularPrice: '₹10,500',
    savingsBadge: '₹500 Reduced',
    highlighted: true,
    ctaLabel: 'Choose Pro Plan',
    limits: [
      '20 Users',
      '350 Programmes',
      '1,000 Candidates',
      '2 Sub-fests',
      '2.0 GB Storage',
      'Simple Dashboard + Optional Add-ons',
    ],
  },
  {
    id: 'ultra',
    name: 'Ultra',
    duration: 'Custom',
    offerPrice: 'Custom Pricing',
    regularPrice: 'Custom Pricing',
    ctaLabel: 'Contact for Ultra',
    limits: [
      'Unlimited Users',
      'Unlimited Programmes',
      'Unlimited Candidates',
      'Unlimited Sub-fests & Storage',
      'Advanced Dashboard',
      'Hands-on Support',
    ],
  },
];
