// Read the public US storefront price for the existing Shower Set variant.
const SHOWER_ID = 'gid://shopify/ProductVariant/52663474454660';
const SHOWER_PRODUCT = 'gid://shopify/Product/10448174284932';
const US_PRICE_QUERY = `query ShowerOffer($country: CountryCode!) @inContext(country: $country) {localization {country {isoCode currency {isoCode}}} product(handle:"the-shower-set") {id handle availableForSale variants(first: 2){nodes{id price {amount currencyCode} compareAtPrice {amount currencyCode}}}}}`;

export async function applyUsShowerPrice(products, request = fetch) {
  const set = products.find(p => p.id === SHOWER_PRODUCT);
  if (!set) return products;
  const matching = set.variants.nodes.filter(v => v.id === SHOWER_ID);
  if (set.handle !== 'the-shower-set' || matching.length !== 1) {
    throw new Error('US Shower Set variant changed. Review the feed mapping.');
  }
  const r = await request('https://hinok.us/api/2026-10/graphql.json', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({query: US_PRICE_QUERY, variables: {country: 'US'}}),
  });
  if (!r.ok) throw new Error('Unable to read US Shower Set storefront price.');
  const {data, errors} = await r.json();
  const country = data?.localization?.country;
  const item = data?.product;
  const quote = item?.variants?.nodes?.find(v => v.id === SHOWER_ID);
  if (errors?.length || country?.isoCode !== 'US' || country.currency?.isoCode !== 'USD'
      || item?.id !== SHOWER_PRODUCT || item.handle !== set.handle || !quote) {
    throw new Error('US Shower Set storefront price could not be verified.');
  }
  function usd(value) {
    if (value?.currencyCode !== 'USD' || !/^\d+(\.\d+)?$/.test(value.amount)
        || !Number.isFinite(Number(value.amount)) || Number(value.amount) <= 0) {
      throw new Error('Unexpected currency or amount in the US Shower Set price.');
    }
    return value.amount;
  }
  if (!Object.hasOwn(quote, 'compareAtPrice')) throw new Error('Missing compare-at price field.');
  const price = usd(quote.price);
  const compareAtPrice = quote.compareAtPrice === null ? null : usd(quote.compareAtPrice);
  return products.map(p => p !== set ? p : {...p, variants: {...set.variants,
    nodes: set.variants.nodes.map(v => v.id !== SHOWER_ID ? v : {...v, price, compareAtPrice})}});
}
