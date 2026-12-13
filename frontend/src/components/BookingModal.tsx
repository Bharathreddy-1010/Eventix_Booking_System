import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModalDialog } from './ModalDialog';
import { useAuth } from '../hooks/useAuth';
import { bookingApi } from '../services/bookingApi';
import { getErrorMessage } from '../services/api';
import type { BookingItem, EventItem, PaymentMethod } from '../types';
import { formatCurrency, formatDateTimeFull } from '../utils/formatters';

interface BookingModalProps {
  event: EventItem | null;
  open: boolean;
  onClose: () => void;
  onSuccess: (booking: BookingItem) => void;
}

type CheckoutStep = 'tickets' | 'payment' | 'confirmed';
type ActivePaymentRail = Exclude<PaymentMethod, 'direct'>;

const PAYMENT_OPTIONS: ReadonlyArray<{
  id: ActivePaymentRail;
  label: string;
  caption: string;
  Icon: typeof Smartphone;
}> = [
  { id: 'upi', label: 'UPI', caption: 'GPay, PhonePe, Paytm', Icon: Smartphone },
  { id: 'netbanking', label: 'Netbanking', caption: 'All major Indian banks', Icon: Landmark },
  { id: 'card', label: 'Card', caption: 'Visa, Mastercard, RuPay', Icon: CreditCard },
  { id: 'wallet', label: 'Wallets', caption: 'Paytm, Amazon Pay', Icon: Wallet },
];

const UPI_APPS = [
  { id: 'gpay', name: 'Google Pay', suffix: 'okicici' },
  { id: 'phonepe', name: 'PhonePe', suffix: 'ybl' },
  { id: 'paytm', name: 'Paytm', suffix: 'paytm' },
  { id: 'bhim', name: 'BHIM', suffix: 'upi' },
] as const;

const POPULAR_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Kotak Mahindra',
  'Yes Bank',
] as const;

const OTHER_BANKS = [
  'Bank of Baroda',
  'Punjab National Bank',
  'Canara Bank',
  'IndusInd Bank',
  'IDFC First Bank',
  'Federal Bank',
] as const;

const WALLET_PROVIDERS = [
  'Paytm Wallet',
  'PhonePe Wallet',
  'Amazon Pay',
  'Mobikwik',
] as const;

function formatCardNumberSpacing(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function detectCardBrand(digits: string): string {
  if (!digits) return 'Card';
  if (digits.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

export function BookingModal({ event, open, onClose, onSuccess }: BookingModalProps) {
  const { user } = useAuth();
  const baseHandle = (user?.email?.split('@')[0] || 'guest')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 18) || 'attendee';

  const [step, setStep] = useState<CheckoutStep>('tickets');
  const [tickets, setTickets] = useState(1);

  const [paymentRail, setPaymentRail] = useState<ActivePaymentRail>('upi');
  const [selectedUpiApp, setSelectedUpiApp] = useState<(typeof UPI_APPS)[number]['id']>('gpay');
  const [upiId, setUpiId] = useState(`${baseHandle}@okicici`);
  const [upiCustomized, setUpiCustomized] = useState(false);

  const [selectedBank, setSelectedBank] = useState<string>('HDFC Bank');
  const [otherBank, setOtherBank] = useState<string>('');

  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState(user?.name || '');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [selectedWallet, setSelectedWallet] = useState<string>('Paytm Wallet');
  const [walletPhone, setWalletPhone] = useState('9876543210');

  const [processingText, setProcessingText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  const paymentHeadingRef = useRef<HTMLDivElement | null>(null);
  const upiExpId = useId();
  const cardExpHintId = useId();
  const cardCscHintId = useId();
  const walletHintId = useId();

  useEffect(() => {
    if (open) {
      setStep('tickets');
      setTickets(1);
      setPaymentRail('upi');
      setSelectedUpiApp('gpay');
      setUpiId(`${baseHandle}@okicici`);
      setUpiCustomized(false);
      setSelectedBank('HDFC Bank');
      setOtherBank('');
      setCardNumber('');
      setCardName(user?.name || '');
      setCardExpiry('');
      setCardCvv('');
      setSelectedWallet('Paytm Wallet');
      setWalletPhone('9876543210');
      setProcessingText(null);
      setError(null);
      setConfirmedBooking(null);
    }
  }, [open, event?.id, baseHandle, user?.name]);

  if (!event) return null;

  const maxSeats = Math.max(1, event.seats_available);
  const totalPrice = event.ticket_price * tickets;

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStep('payment');
    window.setTimeout(() => paymentHeadingRef.current?.focus(), 40);
  };

  const handleUpiAppSelect = (app: (typeof UPI_APPS)[number]) => {
    setSelectedUpiApp(app.id);
    setError(null);
    if (!upiCustomized || !upiId.trim()) {
      setUpiId(`${baseHandle}@${app.suffix}`);
    }
  };

  const buildValidatedPaymentSubmission = (): {
    paymentLabel: string;
    gatewayStatus: string;
  } | null => {
    if (paymentRail === 'upi') {
      const cleanUpi = upiId.trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,}@[a-z0-9]{2,}$/i.test(cleanUpi)) {
        setError('Please enter a valid UPI ID (e.g. name@okicici or mobile@ybl).');
        document.getElementById('checkout-upi-id')?.focus();
        return null;
      }
      const appName = UPI_APPS.find((a) => a.id === selectedUpiApp)?.name || 'UPI';
      return {
        paymentLabel: `${appName} (${cleanUpi})`,
        gatewayStatus: `Verifying ${appName} collect request for ${cleanUpi}...`,
      };
    }

    if (paymentRail === 'netbanking') {
      const bankName = otherBank || selectedBank;
      if (!bankName) {
        setError('Please choose a bank for Netbanking.');
        return null;
      }
      return {
        paymentLabel: `Netbanking · ${bankName}`,
        gatewayStatus: `Connecting securely to ${bankName} Netbanking...`,
      };
    }

    if (paymentRail === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 19) {
        setError('Please enter a valid 13–19 digit card number.');
        document.getElementById('cc-number')?.focus();
        return null;
      }
      if (cardName.trim().length < 2) {
        setError('Please enter the cardholder name as shown on the card.');
        document.getElementById('cc-name')?.focus();
        return null;
      }
      const expMatch = cardExpiry.trim().match(/^(\d{2})\/(\d{2})$/);
      if (!expMatch || Number(expMatch[1]) < 1 || Number(expMatch[1]) > 12) {
        setError('Please enter a valid expiry date in MM/YY format.');
        document.getElementById('cc-exp')?.focus();
        return null;
      }
      const cvvDigits = cardCvv.replace(/\D/g, '');
      if (cvvDigits.length < 3 || cvvDigits.length > 4) {
        setError('Please enter a 3 or 4 digit security code.');
        document.getElementById('cc-csc')?.focus();
        return null;
      }
      const brand = detectCardBrand(digits);
      return {
        paymentLabel: `${brand} •••• ${digits.slice(-4)}`,
        gatewayStatus: `Authorizing ${brand} card ending ${digits.slice(-4)}...`,
      };
    }

    const phoneDigits = walletPhone.replace(/\D/g, '');
    if (phoneDigits.length !== 10) {
      setError('Please enter the 10-digit mobile number linked to your wallet.');
      document.getElementById('wallet-phone')?.focus();
      return null;
    }
    return {
      paymentLabel: `${selectedWallet} (${phoneDigits})`,
      gatewayStatus: `Confirming ${selectedWallet} debit...`,
    };
  };

  const handlePayAndConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processingText) return;
    setError(null);

    const validated = buildValidatedPaymentSubmission();
    if (!validated) return;

    setProcessingText(validated.gatewayStatus);
    try {
      // Brief gateway verification delay for realistic checkout feedback
      await new Promise((resolve) => window.setTimeout(resolve, 900));

      const booking = await bookingApi.book(event.id, {
        tickets,
        payment_method: paymentRail,
        payment_label: validated.paymentLabel,
      });

      setConfirmedBooking(booking);
      setStep('confirmed');
      onSuccess(booking);
    } catch (err) {
      setError(getErrorMessage(err, 'Payment could not be completed. Please try again.'));
    } finally {
      setProcessingText(null);
    }
  };

  const modalTitle =
    step === 'confirmed'
      ? 'Booking & Payment Confirmed'
      : step === 'payment'
        ? 'Complete Payment'
        : 'Reserve Tickets';
  const modalSubtitle =
    step === 'confirmed' && confirmedBooking
      ? `Reference #${confirmedBooking.id} · ${confirmedBooking.payment_reference || 'Paid'}`
      : event.name;

  return (
    <ModalDialog
      open={open}
      onClose={processingText ? () => {} : onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidthClass={step === 'payment' ? 'max-w-xl' : 'max-w-lg'}
    >
      {/* Multi-Step Checkout Indicator */}
      <nav aria-label="Checkout progress" className="mb-5">
        <ol className="grid grid-cols-3 gap-2 text-center text-[12px] font-semibold">
          <li
            aria-current={step === 'tickets' ? 'step' : undefined}
            className={`rounded-[6px] border px-2 py-1.5 ${
              step === 'tickets'
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/12 text-[var(--color-accent)]'
                : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-success-ink)]'
            }`}
          >
            1. Tickets
          </li>
          <li
            aria-current={step === 'payment' ? 'step' : undefined}
            className={`rounded-[6px] border px-2 py-1.5 ${
              step === 'payment'
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/12 text-[var(--color-accent)]'
                : step === 'confirmed'
                  ? 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-success-ink)]'
                  : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink-muted)]'
            }`}
          >
            2. Payment
          </li>
          <li
            aria-current={step === 'confirmed' ? 'step' : undefined}
            className={`rounded-[6px] border px-2 py-1.5 ${
              step === 'confirmed'
                ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success-ink)]'
                : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink-muted)]'
            }`}
          >
            3. Confirmed
          </li>
        </ol>
      </nav>

      {step === 'tickets' && (
        <form onSubmit={handleProceedToPayment} className="space-y-4">
          <div className="space-y-2 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[15px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--color-ink-secondary)]">Venue</span>
              <span className="text-right font-medium">{event.venue}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--color-ink-secondary)]">Date &amp; Time</span>
              <span className="text-right font-medium">{formatDateTimeFull(event.event_date)}</span>
            </div>
            {event.seats_available < 100 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--color-ink-secondary)]">Availability</span>
                <span className="font-semibold text-[var(--color-accent)]">
                  {event.seats_available} seats left
                </span>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="ticket-qty"
              className="mb-2 block text-[15px] font-medium text-[var(--color-ink)]"
            >
              Number of Tickets
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={tickets <= 1}
                onClick={() => setTickets((q) => Math.max(1, q - 1))}
                className="btn-secondary h-11 w-11 shrink-0 border-[var(--color-border-strong)] p-0"
              >
                <Minus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              </button>
              <input
                id="ticket-qty"
                type="number"
                min={1}
                max={maxSeats}
                step={1}
                value={tickets}
                onChange={(e) => {
                  const val = Math.floor(Number(e.target.value));
                  if (Number.isNaN(val)) return;
                  setTickets(Math.min(Math.max(1, val), maxSeats));
                }}
                className="input-editorial text-center font-semibold"
              />
              <button
                type="button"
                aria-label="Increase tickets"
                disabled={tickets >= maxSeats}
                onClick={() => setTickets((q) => Math.min(maxSeats, q + 1))}
                className="btn-secondary h-11 w-11 shrink-0 border-[var(--color-border-strong)] p-0"
              >
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
            <div>
              <div className="text-[13px] text-[var(--color-ink-secondary)]">
                {tickets} × {formatCurrency(event.ticket_price)}
              </div>
              <div className="text-[15px] font-medium">Total Payable</div>
            </div>
            <div
              className="text-[30px] font-medium text-[var(--color-accent)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatCurrency(totalPrice)}
            </div>
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              Cancel
            </button>
            <button
              type="submit"
              disabled={event.seats_available <= 0}
              className="btn-primary flex-1"
            >
              Proceed to Payment ({formatCurrency(totalPrice)}) →
            </button>
          </div>
        </form>
      )}

      {step === 'payment' && (
        <form onSubmit={handlePayAndConfirm} className="space-y-4">
          {/* Merchant Order Summary Header */}
          <div
            ref={paymentHeadingRef}
            tabIndex={-1}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-4 py-3 focus:outline-none"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-success-ink)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Eventix Verified Checkout
              </div>
              <p className="mt-0.5 truncate text-[14px] text-[var(--color-ink-secondary)]">
                {tickets} {tickets === 1 ? 'ticket' : 'tickets'} · {event.name}
              </p>
            </div>
            <div
              className="text-[28px] font-medium leading-none text-[var(--color-accent)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatCurrency(totalPrice)}
            </div>
          </div>

          {/* Payment Method Radio Selector */}
          <fieldset>
            <legend className="mb-2 block text-[13px] font-semibold uppercase tracking-wider text-[var(--color-ink-secondary)]">
              Select Payment Method
            </legend>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {PAYMENT_OPTIONS.map(({ id, label, caption, Icon }) => {
                const isSelected = paymentRail === id;
                const radioId = `pay-rail-${id}`;
                return (
                  <div
                    key={id}
                    className={`relative rounded-[8px] border transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
                      isSelected
                        ? 'border-[var(--color-accent)] bg-[var(--color-surface-elevated)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <input
                      id={radioId}
                      type="radio"
                      name="payment_method"
                      value={id}
                      checked={isSelected}
                      disabled={Boolean(processingText)}
                      onChange={() => {
                        setPaymentRail(id);
                        setError(null);
                      }}
                      className="visually-hidden"
                    />
                    <label
                      htmlFor={radioId}
                      className="flex min-h-[74px] cursor-pointer flex-col justify-between p-3"
                    >
                      <div className="flex items-center justify-between">
                        <Icon
                          className={`h-4 w-4 ${
                            isSelected ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink-secondary)]'
                          }`}
                          aria-hidden="true"
                        />
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="mt-2">
                        <div className="text-[14px] font-semibold text-[var(--color-ink)]">
                          {label}
                        </div>
                        <div className="truncate text-[11px] text-[var(--color-ink-muted)]">
                          {caption}
                        </div>
                      </div>
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Active Payment Method Form Panel */}
          <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            {paymentRail === 'upi' && (
              <div className="space-y-3">
                <div>
                  <span className="mb-2 block text-[13px] font-medium text-[var(--color-ink-secondary)]">
                    Choose UPI App
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {UPI_APPS.map((app) => {
                      const active = selectedUpiApp === app.id;
                      return (
                        <button
                          key={app.id}
                          type="button"
                          disabled={Boolean(processingText)}
                          aria-pressed={active}
                          onClick={() => handleUpiAppSelect(app)}
                          className={`min-h-[38px] rounded-[6px] border px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                            active
                              ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
                          }`}
                        >
                          {app.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-upi-id"
                    className="mb-1 block text-[13px] font-medium text-[var(--color-ink)]"
                  >
                    UPI ID / VPA <span aria-hidden="true">*</span>
                  </label>
                  <p
                    id={upiExpId}
                    className="mb-1.5 text-[12px] text-[var(--color-ink-muted)]"
                  >
                    Format: name@bank (e.g. aarav@okicici or mobile@ybl)
                  </p>
                  <input
                    id="checkout-upi-id"
                    name="upi_id"
                    type="text"
                    required
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="done"
                    aria-describedby={upiExpId}
                    value={upiId}
                    onChange={(e) => {
                      setUpiId(e.target.value);
                      setUpiCustomized(true);
                      if (error) setError(null);
                    }}
                    placeholder="name@okicici"
                    className="input-editorial"
                  />
                </div>
              </div>
            )}

            {paymentRail === 'netbanking' && (
              <div className="space-y-3">
                <fieldset>
                  <legend className="mb-2 block text-[13px] font-medium text-[var(--color-ink-secondary)]">
                    Popular Banks
                  </legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {POPULAR_BANKS.map((bank) => {
                      const active = !otherBank && selectedBank === bank;
                      return (
                        <label
                          key={bank}
                          className={`flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[6px] border px-3 py-2 text-[13px] transition-colors ${
                            active
                              ? 'border-[var(--color-accent)] bg-[var(--color-surface-elevated)] font-semibold text-[var(--color-ink)]'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="netbanking_bank"
                            value={bank}
                            checked={active}
                            disabled={Boolean(processingText)}
                            onChange={() => {
                              setSelectedBank(bank);
                              setOtherBank('');
                              setError(null);
                            }}
                            style={{ accentColor: 'var(--color-accent)' }}
                          />
                          <span className="truncate">{bank}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label
                    htmlFor="checkout-other-bank"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink-secondary)]"
                  >
                    Other Supported Banks
                  </label>
                  <select
                    id="checkout-other-bank"
                    name="other_bank"
                    value={otherBank}
                    disabled={Boolean(processingText)}
                    onChange={(e) => {
                      setOtherBank(e.target.value);
                      setError(null);
                    }}
                    style={{ colorScheme: 'dark' }}
                    className="input-editorial"
                  >
                    <option value="">Select another bank...</option>
                    {OTHER_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {paymentRail === 'card' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--color-ink-muted)]">
                    Visa · Mastercard · RuPay
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCardNumber('4242 4242 4242 4242');
                      setCardName(user?.name || 'Eventix Guest');
                      setCardExpiry('12/28');
                      setCardCvv('842');
                      setError(null);
                    }}
                    className="text-[12px] font-medium text-[var(--color-accent)] hover:underline"
                  >
                    Fill demo Visa card
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="cc-number"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink)]"
                  >
                    Card Number <span aria-hidden="true">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="cc-number"
                      name="cc-number"
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-number"
                      maxLength={23}
                      enterKeyHint="next"
                      required
                      value={cardNumber}
                      onChange={(e) => {
                        setCardNumber(formatCardNumberSpacing(e.target.value));
                        if (error) setError(null);
                      }}
                      placeholder="4242 4242 4242 4242"
                      className="input-editorial pr-20"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-[4px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-ink-secondary)]">
                      {detectCardBrand(cardNumber.replace(/\D/g, ''))}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cc-name"
                    className="mb-1.5 block text-[13px] font-medium text-[var(--color-ink)]"
                  >
                    Cardholder Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="cc-name"
                    name="cc-name"
                    type="text"
                    autoComplete="cc-name"
                    maxLength={50}
                    enterKeyHint="next"
                    required
                    value={cardName}
                    onChange={(e) => {
                      setCardName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Name as on card"
                    className="input-editorial"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cc-exp"
                      className="mb-1 block text-[13px] font-medium text-[var(--color-ink)]"
                    >
                      Expiry Date <span aria-hidden="true">*</span>
                    </label>
                    <p
                      id={cardExpHintId}
                      className="mb-1.5 text-[12px] text-[var(--color-ink-muted)]"
                    >
                      Format: MM/YY
                    </p>
                    <input
                      id="cc-exp"
                      name="cc-exp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-exp"
                      aria-describedby={cardExpHintId}
                      maxLength={5}
                      enterKeyHint="next"
                      required
                      value={cardExpiry}
                      onChange={(e) => {
                        setCardExpiry(formatExpiry(e.target.value));
                        if (error) setError(null);
                      }}
                      placeholder="12/28"
                      className="input-editorial"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cc-csc"
                      className="mb-1 block text-[13px] font-medium text-[var(--color-ink)]"
                    >
                      Security Code (CVV) <span aria-hidden="true">*</span>
                    </label>
                    <p
                      id={cardCscHintId}
                      className="mb-1.5 text-[12px] text-[var(--color-ink-muted)]"
                    >
                      3 or 4 digits
                    </p>
                    <input
                      id="cc-csc"
                      name="cc-csc"
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-csc"
                      aria-describedby={cardCscHintId}
                      maxLength={4}
                      enterKeyHint="done"
                      required
                      value={cardCvv}
                      onChange={(e) => {
                        setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
                        if (error) setError(null);
                      }}
                      placeholder="842"
                      className="input-editorial"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentRail === 'wallet' && (
              <div className="space-y-3">
                <fieldset>
                  <legend className="mb-2 block text-[13px] font-medium text-[var(--color-ink-secondary)]">
                    Select Wallet
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {WALLET_PROVIDERS.map((wallet) => {
                      const active = selectedWallet === wallet;
                      return (
                        <label
                          key={wallet}
                          className={`flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[6px] border px-3 py-2 text-[13px] transition-colors ${
                            active
                              ? 'border-[var(--color-accent)] bg-[var(--color-surface-elevated)] font-semibold text-[var(--color-ink)]'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="wallet_provider"
                            value={wallet}
                            checked={active}
                            disabled={Boolean(processingText)}
                            onChange={() => {
                              setSelectedWallet(wallet);
                              setError(null);
                            }}
                            style={{ accentColor: 'var(--color-accent)' }}
                          />
                          <span>{wallet}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label
                    htmlFor="wallet-phone"
                    className="mb-1 block text-[13px] font-medium text-[var(--color-ink)]"
                  >
                    Registered Mobile Number <span aria-hidden="true">*</span>
                  </label>
                  <p
                    id={walletHintId}
                    className="mb-1.5 text-[12px] text-[var(--color-ink-muted)]"
                  >
                    Format: 10-digit mobile number linked to {selectedWallet}
                  </p>
                  <input
                    id="wallet-phone"
                    name="wallet_phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    aria-describedby={walletHintId}
                    maxLength={10}
                    enterKeyHint="done"
                    required
                    value={walletPhone}
                    onChange={(e) => {
                      setWalletPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      if (error) setError(null);
                    }}
                    placeholder="9876543210"
                    className="input-editorial"
                  />
                </div>
              </div>
            )}
          </div>

          {processingText && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2.5 rounded-[8px] border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/10 px-4 py-3 text-[14px] font-medium text-[var(--color-ink)]"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--color-accent)]" aria-hidden="true" />
              <span>{processingText}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 text-[14px] font-medium text-[var(--color-danger-ink)]"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={Boolean(processingText)}
              onClick={() => {
                setError(null);
                setStep('tickets');
              }}
              className="btn-secondary min-h-[44px]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>

            <button
              type="submit"
              disabled={Boolean(processingText) || event.seats_available <= 0}
              className="btn-primary flex-1 sm:flex-none sm:px-7"
            >
              {processingText ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Processing Payment...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Pay {formatCurrency(totalPrice)} →
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {step === 'confirmed' && confirmedBooking && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-[8px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-4 text-[15px] text-[var(--color-success-ink)]">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Payment successful &amp; tickets confirmed.</p>
              <p className="mt-1 text-[var(--color-ink)]">
                {confirmedBooking.tickets} ticket(s) reserved for{' '}
                <strong>{formatCurrency(confirmedBooking.total_price)}</strong>.
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[15px]">
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Event</dt>
              <dd className="mt-1 font-medium">{event.name}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Date &amp; Time</dt>
              <dd className="mt-1 font-medium">{formatDateTimeFull(event.event_date)}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Paid Via</dt>
              <dd className="mt-1 font-medium">
                {confirmedBooking.payment_label || 'Verified Checkout'}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Transaction ID</dt>
              <dd className="mt-1 font-mono text-[13px] font-medium text-[var(--color-ink)]">
                {confirmedBooking.payment_reference || `BOOK-${confirmedBooking.id}`}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Quantity</dt>
              <dd className="mt-1 font-medium">{confirmedBooking.tickets}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-[var(--color-ink-secondary)]">Total Paid</dt>
              <dd className="mt-1 font-semibold text-[var(--color-accent)]">
                {formatCurrency(confirmedBooking.total_price)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link to="/bookings" onClick={onClose} className="btn-primary flex-1">
              View My Bookings →
            </Link>
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              Done
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
