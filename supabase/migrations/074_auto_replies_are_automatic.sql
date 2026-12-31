-- ============================================================
-- Migration 074: move auto-replies to the Automatic tab
-- ============================================================
-- "Automatic reply: ..." emails from shops sat in Unread and looked like
-- customers waiting for an answer. email_thread_summary.is_automatic now also
-- recognises them by subject. The other rules of migration 073 stay: one email
-- from a person, a customer or us keeps the conversation in the inbox.
--
-- Only the view changes. No email is moved, changed or deleted. Idempotent.
-- To undo, run migration 073 again.

begin;

create or replace view public.email_thread_summary as
select
  t.thread_id,
  max(t.last_at)                                              as last_at,
  min(t.first_at)                                             as first_at,
  count(*)                                                    as message_count,
  count(*) filter (where t.direction = 'in' and not t.is_read) as unread_count,
  bool_or(t.direction = 'out')                                as has_outbound,
  bool_or(t.direction = 'in')                                 as has_inbound,
  -- One email from a person, or one of ours, makes this false.
  bool_and(t.is_machine)                                      as is_automatic
from (
  select r.thread_id, r.received_at as last_at, r.received_at as first_at,
         'in' as direction, r.is_read,
         (
           -- Subjects that mail programs write themselves. The text of an email
           -- is not checked: people also write "thanks for reaching out".
           coalesce(r.subject, '') ~* '^\s*(automatic reply|auto[- ]?reply|out of (the )?office)( ?:|$)'
           or coalesce(r.subject, '') ~* '^\s*re: your mail to [^@ ]+@[^@ ]+\s*$'
           or s.address ~ '^(no[-_.]?reply([-_.+][^@]*)?|do[-_.]?not[-_.]?reply|notifications?|news|newsletters?|dmarc([-_.]?(reports?|support|rua))?)@'
           or s.address in ('email@email.etsy.com', 'postmaster@amazonses.com')
         )
         and s.address !~ '@([^@]+\.)?genxdigitizing\.com$'
         and not exists (
           select 1
             from public.clients c
             join public.users u on u.id = c.user_id
            where lower(u.email) = s.address
         ) as is_machine
    from public.received_emails r
    cross join lateral (
      select lower(trim(coalesce(substring(r.from_email from '<([^>]+)>'), r.from_email, ''))) as address
    ) s
   where r.thread_id is not null
  union all
  select thread_id, sent_at as last_at, sent_at as first_at, 'out' as direction, true, false
    from public.sent_emails
   where thread_id is not null
) t
group by t.thread_id;

-- Read only through the service-role client on the admin page.
revoke all on public.email_thread_summary from anon, authenticated;

commit;

notify pgrst, 'reload schema';