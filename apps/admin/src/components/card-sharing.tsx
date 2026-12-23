'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BffApiError, bffFetch } from '@/lib/api-client';

export interface CardSharing {
  is_shared_in: boolean;
  shared_with: Array<{ merchant_id: string; name: string }>;
}

/** Tells the operator what to do when the account already belongs to another shop. */
export function cardErrorFa(err: Error): string {
  if (err instanceof BffApiError && err.code === 'ACCOUNT_IN_OTHER_SHOP') {
    return 'این شماره حساب در فروشگاه دیگری ثبت شده است. از صفحه کارت‌های همان فروشگاه، کارت را با این فروشگاه مشترک کنید.';
  }
  return err.message;
}

export function SharedInNote() {
  return (
    <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
      این کارت از فروشگاه دیگری مشترک شده و فقط همان‌جا تغییر می‌کند. گوشی همان فروشگاه پیامک‌هایش را
      می‌رساند.
    </p>
  );
}

export function SharedWithNote({ sharing }: { sharing: CardSharing }) {
  if (sharing.shared_with.length === 0) return null;
  return (
    <p className="text-xs text-muted-foreground">
      مشترک با: {sharing.shared_with.map((shop) => shop.name).join('، ')}
    </p>
  );
}

interface ShareableCard extends CardSharing {
  id: string;
  card_number_masked: string;
}

/** Chooses which of the operator's other shops also take payments on the card. */
export function ShareCardButton({ merchantId, card }: { merchantId: string; card: ShareableCard }) {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [chosen, setChosen] = React.useState<string[]>([]);
  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () =>
      bffFetch<{ memberships: Array<{ merchantId: string; role: string; merchantName: string }> }>(
        'auth/me',
      ),
  });
  const others = (me.data?.memberships ?? []).filter(
    (shop) => shop.merchantId !== merchantId && shop.role !== 'support',
  );

  const save = useMutation({
    mutationFn: () =>
      bffFetch(`merchants/${merchantId}/cards/${card.id}/shares`, {
        method: 'PUT',
        body: JSON.stringify({ merchant_ids: chosen }),
      }),
    onSuccess: () => {
      toast.success('فروشگاه‌های این کارت ذخیره شد');
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['merchant-cards'] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (others.length === 0) return null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="flex-1"
        onClick={() => {
          setChosen(card.shared_with.map((shop) => shop.merchant_id));
          setOpen(true);
        }}
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>اشتراک</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              اشتراک کارت{' '}
              <bdi dir="ltr" className="font-mono">
                {card.card_number_masked.slice(-4)}
              </bdi>
            </DialogTitle>
            <DialogDescription>
              فروشگاه‌های انتخاب‌شده هم مشتری را به این کارت می‌فرستند. مبلغ یکتا بین همه آن‌ها مشترک است،
              پس هر واریز فقط به فروشگاه خودش می‌رسد.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {others.map((shop) => (
                <label
                  key={shop.merchantId}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-muted/60"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={chosen.includes(shop.merchantId)}
                    onChange={(e) =>
                      setChosen((ids) =>
                        e.target.checked
                          ? [...ids, shop.merchantId]
                          : ids.filter((id) => id !== shop.merchantId),
                      )
                    }
                  />
                  <span>{shop.merchantName}</span>
                </label>
              ))}
            </div>
            <Button type="submit" disabled={save.isPending} className="w-full">
              {save.isPending ? 'در حال ذخیره...' : 'ذخیره'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
