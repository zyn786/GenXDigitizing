# WhatsApp alerts

## What gets sent

| To                                     | When                                                                                                                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner                                  | New order, guest design request, contact enquiry, revision request, Payoneer payment, plan request, credit pack request, order due within 30 minutes, late order (repeats every 6 h), unassigned order due within 2 h |
| Customer (only if they switched it on) | Order received, design ready, payment received                                                                                                                                                                        |

## Turn it on

1. In Meta WhatsApp Manager, create two templates. Category **Utility**, language **English (US)**.

   `owner_alert`

   ```
   GenX alert: {{1}}
   Details: {{2}}
   Open the admin portal to act on it.
   ```

   `order_update`

   ```
   Hi {{1}}, an update on your GenX Digitizing order {{2}}.
   {{3}}.
   Sign in to your client portal to see the details.
   ```

2. Set the variables, then redeploy.

   | Variable                     | Value                                                        |
   | ---------------------------- | ------------------------------------------------------------ |
   | `WHATSAPP_ACCESS_TOKEN`      | Meta system-user token (secret)                              |
   | `WHATSAPP_PHONE_NUMBER_ID`   | ID of the business number                                    |
   | `WHATSAPP_ADMIN_NUMBER`      | Who gets owner alerts. Several numbers: separate with commas |
   | `WHATSAPP_OWNER_TEMPLATE`    | `owner_alert`                                                |
   | `WHATSAPP_CUSTOMER_TEMPLATE` | `order_update`                                               |
   | `WHATSAPP_TEMPLATE_LANG`     | Only if not `en_US`                                          |

3. Apply `supabase/migrations/070_whatsapp_opt_in.sql`. Customers then see a
   WhatsApp switch on their Notifications page.
4. Deploy the scheduled jobs. Late-order alerts come from `/api/cron/sla-check`.

## Without templates

Owner alerts still go out as plain text, but Meta only delivers plain text to a
number that messaged the business number in the last 24 hours. Customer updates
stay off, and the switch is hidden.
