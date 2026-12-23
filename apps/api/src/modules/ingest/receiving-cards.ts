import { findCardsByAccount } from '../bank-patterns/account-number';
import { cardLast4Of } from './card-last4';

export interface MerchantCard {
  id: string;
  bankCode: string;
  cardNumberMasked: string;
  accountNumber: string | null;
  sheba: string;
  status: 'active' | 'inactive';
}

/** The merchant's cards a bank message can be about. */
export interface ReceivingCards {
  /** Empty when the message names an account that belongs to none of the cards. */
  cardIds: string[];
  /** The message itself points to the card, rather than just coming from its phone. */
  identified: boolean;
}

interface MessageOwner {
  bankCode: string;
  accountNumber?: string;
  cardLast4?: string;
}

function findNamedCards(
  cards: MerchantCard[],
  bankCards: MerchantCard[],
  message: MessageOwner,
): MerchantCard[] {
  const owners = message.accountNumber ? findCardsByAccount(bankCards, message.accountNumber) : [];
  if (owners.length > 0 || !message.cardLast4) return owners;
  const named = cards.find((card) => cardLast4Of(card.cardNumberMasked) === message.cardLast4);
  return named ? [named] : [];
}

function pairedCard(cardId: string | null): ReceivingCards {
  return { cardIds: cardId ? [cardId] : [], identified: false };
}

/**
 * One phone can receive the SMS of many accounts and banks, often from a single sender. The account
 * number decides; without it the card number, then the bank, then the card the phone is paired with.
 */
export function resolveReceivingCards(
  cards: MerchantCard[],
  phone: { cardId: string | null },
  message: MessageOwner,
): ReceivingCards {
  const bankCards = cards.filter((card) => card.bankCode === message.bankCode);
  const named = findNamedCards(cards, bankCards, message);
  if (named.length > 0) return { cardIds: named.map((card) => card.id), identified: true };

  // The bank is known but the merchant has no card there: only the paired card is left.
  if (bankCards.length === 0) return pairedCard(phone.cardId);

  // An account nobody registered can only belong to a card whose account number is still missing.
  const possible = message.accountNumber
    ? bankCards.filter((card) => !card.accountNumber)
    : bankCards;
  if (possible.some((card) => card.id === phone.cardId)) return pairedCard(phone.cardId);
  const active = possible.filter((card) => card.status === 'active');
  return { cardIds: active.map((card) => card.id), identified: true };
}
