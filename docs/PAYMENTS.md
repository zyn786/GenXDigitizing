# Payments

Customers pay on one page, `/client/invoices`. Every "Pay" button leads there.

| Way to pay                        | How it is confirmed                                                             |
| --------------------------------- | ------------------------------------------------------------------------------- |
| PayPal link (the default)         | Customer presses "I have paid", you check PayPal, then press **Record payment** |
| Transfer (bank, Wise)             | The same                                                                        |
| Payment link pasted on an invoice | You press **Record payment**                                                    |
| PayPal checkout (API, optional)   | Automatically                                                                   |

## The PayPal link

Change the link in admin **Subscriptions**. It is used at once for plans, credits and
orders. Until one is saved there, `PAYPAL_PAYMENT_LINK` or the link in
`lib/payments/link.ts` is used. A `paypal.me` link is best: it is reusable and the
site fills in the amount.

Before recording a payment, check in PayPal that the money arrived, the amount is
right and the note has the invoice number. "I have paid" is only the customer's word.
Once an invoice is paid, files unlock, credits are added, a pending plan starts
and the customer is emailed a receipt. For an order it comes with the finished files. All of it runs from `lib/payments/settle.ts`.

## Refunds

With PayPal checkout on, refund in PayPal and the site follows. Once the whole payment is refunded, in one go
or in parts, the invoice becomes refunded, unused credits from that pack are taken
back, and the plan it paid for ends unless a later month is paid. A partial refund
changes nothing except that you get an alert.

For the PayPal link, bank, Wise or cash, send the money back yourself, then use
**Mark refunded** in admin Invoices. The button sends no money.

## Turn on PayPal checkout (optional, uses the API)

1. At developer.paypal.com, open **Apps & Credentials** and create an app. Start with **Sandbox**.
2. In that app, add a webhook for `https://www.genxdigitizing.com/api/webhooks/paypal` with these events:
   `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED`.
3. Set the variables and redeploy.

   | Variable               | Value                                                                |
   | ---------------------- | -------------------------------------------------------------------- |
   | `PAYPAL_CLIENT_ID`     | From the app                                                         |
   | `PAYPAL_CLIENT_SECRET` | From the app (secret)                                                |
   | `PAYPAL_WEBHOOK_ID`    | From the webhook                                                     |
   | `PAYPAL_ENV`           | `sandbox` while testing. Remove it, or set `live`, for real payments |

4. Pay a test invoice with a sandbox buyer account. Then switch to the **Live**
   app: it has its own client ID, secret and webhook ID.

Use sandbox on preview only. On production it would let a test payment unlock real files.

## Turn on transfers

Set `MANUAL_PAYMENT_DETAILS`. Use `\n` for line breaks:

```
Bank: Example Bank\nAccount name: GenX Digitizing\nIBAN: ...
```

Only signed-in customers with an unpaid invoice see it. It also prints on unpaid invoice PDFs.
