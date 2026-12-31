import type { Conversation, Message } from "@/components/chat/types";

/**
 * Builds the chat sidebar's conversations for one signed-in user: every
 * message they sent or received, grouped by the other party. Shared by the
 * admin Support Inbox and the CRM Messages page (which used to be a read-only
 * list with no way to reply).
 */

type LinkedOrder = NonNullable<Conversation["linkedOrder"]>;

function toLinkedOrder(order: any): LinkedOrder {
  return {
    id: order.id,
    orderNumber: order.order_number ?? `#${order.id?.slice(0, 8)}`,
    status: (order.status as any) ?? "pending",
    service:
      (Array.isArray(order.service_tiers)
        ? order.service_tiers[0]?.label
        : order.service_tiers?.label) ?? "Embroidery Digitizing",
    designName: order.design_name ?? undefined,
    turnaround: order.turnaround ?? "Standard",
  };
}

/** Message bodies carry an optional reply header and attachment footer. */
function parseBody(raw: string) {
  let body = raw ?? "";
  let replyTo: Message["replyTo"];
  let attachments: any[] | undefined;

  if (body.startsWith("--reply--\n")) {
    const endIdx = body.indexOf("\n--reply--\n", 10);
    if (endIdx !== -1) {
      try {
        const replyMeta = JSON.parse(body.slice(10, endIdx));
        replyTo = { id: replyMeta.id, content: replyMeta.c, senderName: replyMeta.n };
        body = body.slice(endIdx + 11);
      } catch {
        /* ignore */
      }
    }
  }

  const attSplit = body.split("\n--attachments--\n");
  if (attSplit.length === 2) {
    body = attSplit[0];
    try {
      attachments = attSplit[1].split("||").map((s: string) => {
        const meta = JSON.parse(s);
        return {
          id: `att-${Date.now()}-${Math.random()}`,
          name: meta.n,
          url: meta.u,
          type: meta.t,
          size: meta.s,
        };
      });
    } catch {
      /* ignore */
    }
  }

  return { body, replyTo, attachments };
}

export async function loadChatConversations(
  supabase: any,
  userId: string
): Promise<Conversation[]> {
  const { data: rawMessages, error } = await supabase
    .from("messages")
    .select(
      `
      id, body, is_read, created_at, order_id, from_user, to_user,
      sender:from_user ( id, full_name, avatar_url, role, email ),
      recipient:to_user ( id, full_name, avatar_url, role, email ),
      orders ( id, order_number, status, turnaround, design_name, service_tiers ( label ) )
    `
    )
    .or(`from_user.eq.${userId},to_user.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) console.error("[chat] loading conversations failed:", error.message);

  const conversationMap = new Map<string, Conversation>();

  for (const msg of (rawMessages ?? []) as any[]) {
    const order = msg.orders as any;
    const sender = msg.sender as any;
    const recipient = msg.recipient as any;
    const isIncoming = msg.to_user === userId;
    const otherParty = isIncoming ? sender : recipient;

    if (!otherParty?.id) continue;

    const key = `conv-${otherParty.id}`;

    if (!conversationMap.has(key)) {
      conversationMap.set(key, {
        id: key,
        orderId: msg.order_id ?? undefined,
        linkedOrder: order ? toLinkedOrder(order) : undefined,
        clientName: otherParty.full_name ?? "Unknown",
        clientEmail: otherParty.email ?? "",
        clientAvatar: otherParty.avatar_url ?? null,
        companyName: "",
        recipientId: otherParty.id,
        recipientRole: (otherParty.role ?? "client") as Conversation["recipientRole"],
        sectionLabel:
          otherParty.role === "designer"
            ? "Designers"
            : otherParty.role === "crm"
              ? "Sales Team"
              : "Clients",
        category: "order",
        priority: "normal",
        lastMessage: msg.body?.slice(0, 80),
        lastMessageAt: msg.created_at ? new Date(msg.created_at) : undefined,
        unreadCount: 0,
        isTyping: false,
        messages: [],
        isPinned: false,
      });
    }

    const conv = conversationMap.get(key)!;

    if (order?.id && !conv.linkedOrder) {
      conv.linkedOrder = toLinkedOrder(order);
      conv.orderId = msg.order_id ?? undefined;
    }

    const { body, replyTo, attachments } = parseBody(msg.body);

    conv.messages.push({
      id: msg.id,
      conversationId: key,
      senderId: sender?.id ?? "unknown",
      senderName: sender?.role === "admin" ? "Support Team" : (sender?.full_name ?? "Unknown"),
      senderRole: (sender?.role ?? "client") as Message["senderRole"],
      content: body,
      replyTo,
      attachments,
      timestamp: msg.created_at ? new Date(msg.created_at) : new Date(),
      status: msg.is_read ? "read" : "delivered",
      orderId: msg.order_id ?? undefined,
      linkedOrder: order ? toLinkedOrder(order) : undefined,
    });

    if (isIncoming && !msg.is_read) conv.unreadCount++;
  }

  return Array.from(conversationMap.values())
    .map((c) => ({ ...c, messages: c.messages.reverse() }))
    .sort((a, b) => (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0));
}
