// Central brand + store settings. Change these to re-brand the whole site.
export const site = {
  name: 'VESTRA',
  tagline: 'Modern essentials, made to last.',
  legalName: 'Vestra Retail Private Limited', // TODO: replace with your registered company name
  email: 'support@vestra.example',
  phone: '+91 98765 43210',
  address: '2nd Floor, 14 Linking Road, Bandra West, Mumbai, Maharashtra 400050, India',
  gstin: '27ABCDE1234F1Z5', // TODO: replace with your GSTIN
  grievanceOfficer: { name: 'Grievance Officer Name', email: 'grievance@vestra.example' },
  social: { instagram: '#', facebook: '#', x: '#', youtube: '#' },
  lastUpdated: '28 November 2026',
}

// Per-currency rules used by cart + checkout. Phase 2 will move these to the server.
export const currencies = {
  INR: {
    code: 'INR', symbol: '₹', locale: 'en-IN', label: 'India (₹ INR)', flag: '🇮🇳',
    freeShippingThreshold: 1999, shippingFee: 99, expressFee: 199, codFee: 49,
    taxNote: 'Prices are inclusive of GST.', taxIncluded: true, taxRate: 0,
    gateway: 'Razorpay',
  },
  USD: {
    code: 'USD', symbol: '$', locale: 'en-US', label: 'International ($ USD)', flag: '🌍',
    freeShippingThreshold: 75, shippingFee: 8, expressFee: 18, codFee: 0,
    taxNote: 'Duties & taxes estimated at checkout.', taxIncluded: false, taxRate: 0.08,
    gateway: 'Stripe',
  },
}

// Demo coupons (Phase 2: validate on the server).
export const coupons = {
  WELCOME10: { type: 'percent', value: 10, label: '10% off your first order' },
  VESTRA20: { type: 'percent', value: 20, label: '20% off (min. 3 items)', minItems: 3 },
  FREESHIP: { type: 'shipping', value: 0, label: 'Free shipping' },
}
