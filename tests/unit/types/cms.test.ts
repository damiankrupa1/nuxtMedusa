import { describe, expect, it } from 'vitest'

import {
  CMS_INFO_PAGE_SLUGS,
  cmsBrandsSchema,
  cmsCampaignSlidesSchema,
  cmsCategoryTilesSchema,
  cmsFooterContentSchema,
  cmsGlobalQuerySchema,
  cmsImageSchema,
  cmsInfoPageSchema,
  cmsJournalSectionSchema,
  cmsNavigationSchema,
  cmsProductPageInfoSchema,
  cmsShopTheLookSchema,
  cmsStudioStorySchema,
} from '~/types/cms'
import {
  payloadGlobals,
  payloadImage,
  payloadInfoPages,
} from '~~/tests/fixtures/cms'

describe('cms global schemas', () => {
  it.each([
    ['navigation', cmsNavigationSchema],
    ['footer-content', cmsFooterContentSchema],
    ['studio-story', cmsStudioStorySchema],
    ['brands', cmsBrandsSchema],
    ['journal-section', cmsJournalSectionSchema],
    ['campaign-slides', cmsCampaignSlidesSchema],
    ['category-tiles', cmsCategoryTilesSchema],
    ['shop-the-look', cmsShopTheLookSchema],
    ['product-page-info', cmsProductPageInfoSchema],
  ] as const)('accept a complete %s global', (slug, schema) => {
    expect(schema.safeParse(payloadGlobals[slug]).success).toBe(true)
  })

  it.each([
    ['a missing headline', { headlineLine1: undefined }],
    ['a null paragraph', { paragraph1: null }],
    ['values that are not text', { values: [{ id: 'row', value: 'Wool' }] }],
    ['an image without a url', { image: { ...payloadImage, url: null } }],
  ])('reject a studio story with %s', (_case, change) => {
    const result = cmsStudioStorySchema.safeParse({
      ...payloadGlobals['studio-story'],
      ...change,
    })

    expect(result.success).toBe(false)
  })

  it('rejects a link row without a url anywhere in the footer', () => {
    const result = cmsFooterContentSchema.safeParse({
      ...payloadGlobals['footer-content'],
      legalLinks: [{ id: 'row', label: 'Terms', url: null }],
    })

    expect(result.success).toBe(false)
  })
})

describe('cmsProductPageInfoSchema', () => {
  const info = payloadGlobals['product-page-info']

  it('reads the contract fields only, without Payload ids and meta', () => {
    expect(cmsProductPageInfoSchema.parse(info)).toEqual({
      freeShipping: info.freeShipping,
      carriers: info.carriers,
      returns: info.returns,
      priceNote: info.priceNote,
      shippingTime: info.shippingTime,
    })
  })

  it.each([
    ['null', null],
    ['an empty string', ''],
    ['missing', undefined],
  ])('reads an optional field that is %s as null', (_case, value) => {
    const parsed = cmsProductPageInfoSchema.parse({
      ...info,
      priceNote: value,
      shippingTime: value,
    })

    expect(parsed).toMatchObject({ priceNote: null, shippingTime: null })
  })

  it('reads the answer of a global with no published copy as no copy', () => {
    expect(cmsProductPageInfoSchema.parse({})).toBeNull()
    // Payload's own fields alone are no copy either
    expect(
      cmsProductPageInfoSchema.parse({
        id: 1,
        globalType: 'product-page-info',
        createdAt: info.createdAt,
        updatedAt: info.updatedAt,
      }),
    ).toBeNull()
  })

  it.each([['freeShipping'], ['carriers'], ['returns']] as const)(
    'rejects a global without the required %s',
    (field) => {
      const result = cmsProductPageInfoSchema.safeParse({
        ...info,
        [field]: undefined,
      })

      expect(result.success).toBe(false)
    },
  )

  it('rejects a required field that is null or not text', () => {
    expect(
      cmsProductPageInfoSchema.safeParse({ ...info, returns: null }).success,
    ).toBe(false)
    expect(
      cmsProductPageInfoSchema.safeParse({ ...info, carriers: 30 }).success,
    ).toBe(false)
  })

  it('rejects a global that has only the optional fields', () => {
    const result = cmsProductPageInfoSchema.safeParse({
      priceNote: info.priceNote,
    })

    expect(result.success).toBe(false)
  })
})

describe('cmsInfoPageSchema', () => {
  const returns = payloadInfoPages['info-returns']
  const section = returns.sections[0]!

  it.each(CMS_INFO_PAGE_SLUGS)(
    'accepts the %s global as Payload sends it',
    (slug) => {
      expect(cmsInfoPageSchema.safeParse(payloadInfoPages[slug]).success).toBe(
        true,
      )
    },
  )

  it('reads the contract fields only, without Payload ids and meta', () => {
    const page = cmsInfoPageSchema.parse(returns)

    expect(page).toEqual({
      title: 'Returns and complaints',
      description: 'About: returns and complaints.',
      eyebrow: 'HELP',
      heading: 'Returns and complaints, in short',
      lead: 'What to know about returns and complaints.',
      sections: expect.any(Array),
    })
    expect(page?.sections[0]).toEqual({
      anchor: 'withdrawal',
      heading: 'Returns: withdrawing from the contract',
      blocks: [
        { blockType: 'text', text: expect.any(String) },
        { blockType: 'placeholder', text: expect.any(String) },
      ],
    })
  })

  it.each([{}, { id: 1, globalType: 'info-terms' }])(
    'reads %j (no published copy) as no page, not as an error',
    (empty) => {
      expect(cmsInfoPageSchema.parse(empty)).toBeNull()
    },
  )

  it('reads a list without `ordered` as a bulleted list', () => {
    const page = cmsInfoPageSchema.parse({
      ...returns,
      sections: [
        {
          ...section,
          blocks: [
            { blockType: 'list', ordered: null, items: [{ text: 'A' }] },
          ],
        },
      ],
    })

    expect(page?.sections[0]?.blocks[0]).toEqual({
      blockType: 'list',
      ordered: false,
      items: [{ text: 'A' }],
    })
  })

  it.each([
    ['a missing heading', { heading: undefined }],
    ['a null lead', { lead: null }],
    ['sections that are not a list', { sections: {} }],
    [
      'an unknown block type',
      { sections: [{ ...section, blocks: [{ blockType: 'video' }] }] },
    ],
    [
      'a text block without text',
      { sections: [{ ...section, blocks: [{ blockType: 'text' }] }] },
    ],
    [
      'a section anchor that is not a plain id',
      { sections: [{ ...section, anchor: 'a b"><x' }] },
    ],
    ['duplicate section anchors', { sections: [section, section] }],
  ])('rejects a page with %s', (_case, change) => {
    expect(cmsInfoPageSchema.safeParse({ ...returns, ...change }).success).toBe(
      false,
    )
  })

  it.each(['/account', '/help/returns#refund', '/'])(
    'accepts the link target %s',
    (to) => {
      expect(
        cmsInfoPageSchema.safeParse({
          ...returns,
          sections: [
            { ...section, blocks: [{ blockType: 'link', label: 'Go', to }] },
          ],
        }).success,
      ).toBe(true)
    },
  )

  it.each([
    'https://evil.example.com',
    '//evil.example.com',
    'javascript:alert(1)',
    'account',
    '/a b',
    '',
  ])('rejects the link target %p', (to) => {
    expect(
      cmsInfoPageSchema.safeParse({
        ...returns,
        sections: [
          { ...section, blocks: [{ blockType: 'link', label: 'Go', to }] },
        ],
      }).success,
    ).toBe(false)
  })
})

describe('cmsImageSchema', () => {
  it.each([null, undefined, ''])(
    'reads the missing alt %p as a decorative image',
    (alt) => {
      expect(cmsImageSchema.parse({ url: payloadImage.url, alt })).toEqual({
        url: payloadImage.url,
        alt: '',
      })
    },
  )

  it('rejects an unpopulated upload (depth 0 gives a Media id)', () => {
    expect(cmsImageSchema.safeParse(payloadImage.id).success).toBe(false)
  })
})

describe('cmsFooterContentSchema optional contact/social', () => {
  const footer = payloadGlobals['footer-content']

  it('keeps the links when no contact details or handle are entered yet', () => {
    const result = cmsFooterContentSchema.parse({
      ...footer,
      contact: { email: null, phone: null, hours: null },
      social: { handle: '' },
    })

    expect(result.helpLinks).toEqual([{ label: 'Returns', url: '/returns' }])
    expect(result.contact).toBeNull()
    expect(result.social).toBeNull()
  })

  it('treats a missing group as no group', () => {
    const result = cmsFooterContentSchema.parse({
      ...footer,
      contact: undefined,
      social: null,
    })

    expect(result.contact).toBeNull()
    expect(result.social).toBeNull()
  })

  it('keeps the contact details that are entered and nulls the rest', () => {
    const result = cmsFooterContentSchema.parse({
      ...footer,
      contact: { email: 'hello@example.com', phone: '', hours: null },
    })

    expect(result.contact).toEqual({
      email: 'hello@example.com',
      phone: null,
      hours: null,
    })
  })
})

describe('cmsGlobalQuerySchema', () => {
  it('reads the locale and depth', () => {
    expect(cmsGlobalQuerySchema.parse({ locale: 'pl', depth: '1' })).toEqual({
      locale: 'pl',
      depth: 1,
    })
  })

  it('defaults a missing depth to 0, like the repository', () => {
    expect(cmsGlobalQuerySchema.parse({ locale: 'en' })).toEqual({
      locale: 'en',
      depth: 0,
    })
  })

  it.each([undefined, '', '../x', 'pl&depth=9', 'polish', ['pl', 'en']])(
    'rejects the locale %p',
    (locale) => {
      expect(cmsGlobalQuerySchema.safeParse({ locale }).success).toBe(false)
    },
  )

  it.each(['-1', '3', '1.5', 'abc', ['1', '2']])(
    'rejects the depth %p',
    (depth) => {
      expect(
        cmsGlobalQuerySchema.safeParse({ locale: 'pl', depth }).success,
      ).toBe(false)
    },
  )
})
