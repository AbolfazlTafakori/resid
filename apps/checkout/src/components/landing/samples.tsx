export const snippets = {
  curl: `body='{"base_amount_rial":8500000,"order_ref":"ORDER-1048"}'
ts=$(date +%s)
sig=$(printf '%s' "$body$ts" | python3 -c '
import hashlib, hmac, os, sys
key = os.environ["RESID_API_SECRET"].encode()
print(hmac.new(key, sys.stdin.buffer.read(), hashlib.sha256).hexdigest())
')
curl --fail-with-body "$RESID_API_URL/v1/payment-links" \\
  -H "Content-Type: application/json" \\
  -H "X-Api-Id: $RESID_API_ID" \\
  -H "X-Nonce: $(openssl rand -hex 16)" \\
  -H "X-Timestamp: $ts" -H "X-Signature: $sig" \\
  --data-binary "$body"`,
  js: `import { ResidClient } from '@resid/sdk';

const client = new ResidClient({
  baseUrl: process.env.RESID_API_URL,
  apiId: process.env.RESID_API_ID,
  apiSecret: process.env.RESID_API_SECRET,
});

const link = await client.createLink({
  baseAmountRial: 8_500_000,
  orderRef: 'ORDER-1048',
});
console.log(link.url);`,
  py: `import os
from resid_sdk import ResidClient

client = ResidClient(
    base_url=os.environ["RESID_API_URL"],
    api_id=os.environ["RESID_API_ID"],
    api_secret=os.environ["RESID_API_SECRET"],
)

link = client.create_link(
    base_amount_rial=8_500_000,
    order_ref="ORDER-1048",
)
print(link["url"])`,
};

export function Sample({ code }: { code: string }) {
  return code
    .split(
      /("[^"\n]*"|'[^'\n]*'|\b(?:const|new|await|from|import|curl|print|python3|openssl|\d[\d_]*)\b)/g,
    )
    .map((token, i) => {
      if (i % 2 === 0) return token;
      const style = /^["']/.test(token) ? 'tok-str' : /^\d/.test(token) ? 'tok-num' : 'tok-fn';
      return (
        <span key={i} className={style}>
          {token}
        </span>
      );
    });
}
