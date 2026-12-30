import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { CANONICAL_CATEGORIES, RELATIONSHIP_TYPES } from './lib/product-taxonomy';

const identityClaimSchema = z.object({
  value: z.string(),
  conditions: z.string(),
  validUntil: z.string().optional(),
  sources: z.array(z.object({ label: z.string(), url: z.string(), accessedAt: z.string() })),
});

const productsCollection = defineCollection({
  loader: glob({ base: './src/content/products', pattern: '**/*.{yaml,yml}' }),
  schema: z.object({
    slug: z.string(),
    asin: z.string(),
    name: z.string(),
    brand: z.string().default('Unknown'),
    price: z.number().optional(),
    originalPrice: z.number().optional(),
    discountPct: z.number().optional(),
    category: z.enum(CANONICAL_CATEGORIES),
    relationships: z.array(z.object({
      type: z.enum(RELATIONSHIP_TYPES),
      targetSlug: z.string(),
      label: z.string().optional(),
      source: z.string().optional(),
      verifiedAt: z.string().optional(),
    })).default([]),
    compatibilityNotes: z.array(z.string()).default([]),
    affiliateUrl: z.string(),
    image: z.string().optional(),
    ownerRating: z.number().nullish().transform(value => value ?? undefined),
    ownerRatingCount: z.number().nullish().transform(value => value ?? undefined),
    ratingSource: z.string(),
    ratingLastChecked: z.string(),
    catalogActive: z.boolean().default(true),
    priceLastChecked: z.string(),
    priceSource: z.enum(['manual', 'amazon-creators-api', 'affiliate-feed']),
    priceValidUntil: z.string().optional(),
    availabilityStatus: z.enum(['in-stock', 'out-of-stock', 'preorder', 'discontinued']).optional(),
    availabilityLastChecked: z.string().optional(),
    availabilitySource: z.string().optional(),
     dateUpdated: z.string(),
     authorId: z.string().optional(),
     reviewedBy: z.string().optional(),
     humanReviewedDate: z.string().optional(),
     sources: z.array(z.object({
       label: z.string(),
       url: z.string().url().refine((value) => value.startsWith('https://'), 'Sources must use HTTPS'),
       accessedAt: z.string().optional(),
     })).optional(),

    // General
    model: z.string().optional(),
    identityEvidence: z.object({
      model: z.string(),
      asin: z.string(),
      claims: z.object({
        model: identityClaimSchema.optional(),
        asin: identityClaimSchema.optional(),
        generation: identityClaimSchema.optional(),
        bundle: identityClaimSchema.optional(),
        market: identityClaimSchema.optional(),
        firmware: identityClaimSchema.optional(),
        role: identityClaimSchema.optional(),
        subscription: identityClaimSchema.optional(),
      }),
    }).optional(),
    installation: z.object({
      model: z.string(),
      market: z.enum(['US']),
      assessment: z.enum(['plug-and-play', 'light-setup', 'advanced']),
      summary: z.string().trim().min(1).optional(),
      requirements: z.array(z.string()),
      sources: z.array(z.object({
        label: z.string(),
        url: z.string().refine((value) => value.startsWith('https://') && URL.canParse(value), 'Sources must be valid HTTPS URLs'),
        accessedAt: z.string(),
      })),
    }).optional(),
    decisionSummary: z.object({
      model: z.string().min(1),
      market: z.literal('US'),
      quickCheck: z.string().trim().min(1).max(120).optional(),
      useCase: z.string().min(1),
      reconsiderIf: z.string().min(1),
      sources: z.array(z.object({
        label: z.string().min(1),
        url: z.url().refine((value) => value.startsWith('https://'), 'Sources must use HTTPS'),
        accessedAt: z.string(),
      })).min(1),
    }).optional(),
    releaseDate: z.string().optional(),
    weight: z.string().optional(),
    dimensions: z.string().optional(),
    color: z.string().optional(),

    // Connectivity
    wifi: z.boolean().default(false),
    bluetooth: z.boolean().default(false),
    zigbee: z.boolean().default(false),
    matter: z.boolean().default(false),
    alexaCompatible: z.boolean().default(false),
    googleHomeCompatible: z.boolean().default(false),
    appleHomeKit: z.boolean().default(false),
    appControl: z.boolean().default(false),

    // Power
    voltage: z.string().optional(),
    powerWatts: z.number().optional(),
    batteryIncluded: z.boolean().optional(),
    batteryLife: z.string().optional(),
    standbyPowerWatts: z.number().optional(),

    // Camera
    resolution: z.string().optional(),
    nightVision: z.boolean().default(false),
    fieldOfView: z.number().optional(),
    twoWayAudio: z.boolean().default(false),
    storage: z.string().optional(),
    subscriptionRequired: z.boolean().default(false),

    // Robot Vacuum
    suctionPower: z.number().optional(),
    batteryRuntime: z.number().optional(),
    dustCapacity: z.number().optional(),
    hasMop: z.boolean().default(false),
    lidarMapping: z.boolean().default(false),
    obstacleDetection: z.boolean().optional(),
    noiseLevel: z.number().optional(),

    // Smart Lighting
    lumens: z.number().optional(),
    colorTemp: z.string().optional(),
    rgb: z.boolean().default(false),
    dimmable: z.boolean().default(false),

    // Smart Plug
    amperage: z.number().optional(),
    energyMonitoring: z.boolean().optional(),
    surgeProtection: z.boolean().optional(),
    usbPorts: z.number().optional(),

    // Display/Audio
    screenSize: z.string().optional(),
    screenResolution: z.string().optional(),
    speakers: z.string().optional(),

  }),
});

const reviewsCollection = defineCollection({
  loader: glob({ base: './src/content/reviews', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    productSlug: z.string().optional(),
    category: z.string().optional(),
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    qualityScore: z.number().default(0),
    editorialRating: z.number().optional(),
    editorialRatingScale: z.number().optional(),
    buyingNotes: z.object({
      benefit: z.string().trim().min(10).max(155),
      tradeoff: z.string().trim().min(10).max(155),
    }).refine(({ benefit, tradeoff }) => benefit !== tradeoff, 'Use two distinct buying considerations').optional(),
    authorId: z.string().optional(),
    reviewedBy: z.string().optional(),
    humanReviewedDate: z.string().optional(),
    sources: z.array(z.object({
      label: z.string(),
      url: z.string().url().refine((value) => value.startsWith('https://'), 'Sources must use HTTPS'),
      accessedAt: z.string().optional(),
    })).optional(),
  }),
});

const dealsCollection = defineCollection({
  loader: glob({ base: './src/content/deals', pattern: '**/*.{yaml,yml}' }),
  schema: z.object({
    slug: z.string(),
    title: z.string(),
    productSlug: z.string().optional(),
    asin: z.string(),
    originalPrice: z.number(),
    dealPrice: z.number(),
    discountPct: z.number(),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    affiliateUrl: z.string(),
    archived: z.boolean().default(false),
    featured: z.boolean().default(false),
    image: z.string().optional(),
  }),
});

const bestOfCollection = defineCollection({
  loader: glob({ base: './src/content/best-of', pattern: '**/*.{yaml,yml}' }),
  schema: z.object({
    slug: z.string(),
    title: z.string(),
    description: z.string(),
    category: z.string(),
    maxPrice: z.number(),
    productSlugs: z.array(z.string()),
    pubDate: z.coerce.date(),
    sources: z.array(z.object({
      label: z.string(),
      url: z.string().url().refine((value) => value.startsWith('https://'), 'Sources must use HTTPS'),
      accessedAt: z.string().optional(),
    })).optional(),
    intro: z.string().optional(),
    buyingConsiderations: z.array(z.object({
      label: z.string(),
      detail: z.string(),
    })).optional(),
    comparisonSlug: z.string().optional(),
    comparisonLabel: z.string().optional(),
    reviewSlugs: z.array(z.string()).optional(),
    pinterestImage: z.string().regex(/^\/images\/pinterest\/[a-z0-9]+(?:-[a-z0-9]+)*\.png$/).optional(),
  }),
});

const categoriesCollection = defineCollection({
  loader: glob({ base: './src/content/categories', pattern: '**/*.{yaml,yml}' }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    description: z.string(),
    icon: z.string().optional(),
  }),
});

export const collections = {
  products: productsCollection,
  reviews: reviewsCollection,
  deals: dealsCollection,
  'best-of': bestOfCollection,
  categories: categoriesCollection,
};
