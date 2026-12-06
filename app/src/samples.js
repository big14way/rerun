// Three sample bug reports against Rerun's demo shop, so that someone who has
// just installed the app has something to try. The shop has bugs planted on
// purpose; the three reports are chosen to end in three different results.
const SHOP = 'https://rerunhq.vercel.app/shop';
const NOTE =
  'Sample report filed by Rerun against its demo shop, which has bugs planted on purpose. ' +
  'To try it: click Agents on this work item, pick Rerun, and confirm once.';

export const SAMPLES = [
  {
    expect: 'reproduces',
    summary: 'Cart total shows NaN after removing the last item',
    paragraphs: [
      `Shop: ${SHOP}`,
      'Steps: 1. Add the notebook to the cart. 2. Open the cart. 3. Click Remove.',
      'What happens: the cart is empty but the total reads "NaN". It should read 0.',
    ],
  },
  {
    expect: 'cannot be run as written',
    summary: 'Wishlist button does nothing',
    paragraphs: [
      `On ${SHOP} I clicked "Add to wishlist" under the backpack and nothing happened. ` +
        'I expected to see "Added to wishlist".',
    ],
  },
  {
    expect: 'does not reproduce',
    summary: 'Order goes through without a name',
    paragraphs: [
      `I think checkout lets you order without a name. Go to ${SHOP}/checkout, leave everything empty ` +
        'and press Place order. I am fairly sure it said "Order placed".',
    ],
  },
];

const paragraph = (value) => ({ type: 'paragraph', content: [{ type: 'text', text: value }] });

export const sampleDescription = (sample) => ({
  type: 'doc',
  version: 1,
  content: [...sample.paragraphs.map(paragraph), paragraph(NOTE)],
});
