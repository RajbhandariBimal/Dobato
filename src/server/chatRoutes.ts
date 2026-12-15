import { Router } from 'express';
import { z } from 'zod';
import { store } from '../db/index.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { broadcastToUsers } from './wsHub.ts';

export const chatRouter = Router();

// List conversations for the signed-in user only
chatRouter.get('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const rows = store.tables.conversations
      .filter((c) => c.participantOneId === userId || c.participantTwoId === userId)
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());

    const allUsers = store.tables.users;
    const allMessages = store.tables.messages;
    const allBookings = store.tables.bookings;
    const allCargos = store.tables.cargoRequests;

    const enriched = rows.map((c) => {
      const otherUserId = c.participantOneId === userId ? c.participantTwoId : c.participantOneId;
      const otherUser = allUsers.find((u) => u.id === otherUserId);
      const unreadCount = allMessages.filter(
        (m) => m.conversationId === c.id && m.senderId !== userId && !m.isRead
      ).length;
      const linkedBooking = c.bookingId ? allBookings.find((b) => b.id === c.bookingId) : null;
      const linkedCargo = c.cargoRequestId ? allCargos.find((cg) => cg.id === c.cargoRequestId) : null;

      return {
        ...c,
        otherParticipant: otherUser
          ? {
              id: otherUser.id,
              fullName: otherUser.fullName || otherUser.email,
              role: otherUser.role,
              isVerified: otherUser.isVerified,
            }
          : { id: otherUserId, fullName: 'Platform Member', role: 'user', isVerified: false },
        unreadCount,
        bookingCode: linkedBooking?.bookingCode || null,
        bookingStatus: linkedBooking?.status || null,
        cargoTitle: linkedCargo?.title || null,
      };
    });

    res.json({ conversations: enriched });
  } catch (error: any) {
    console.error('List conversations failed:', error);
    res.status(500).json({ error: error.message || 'Failed to load conversations.' });
  }
});

// Start or reopen a conversation from a vehicle listing, cargo request, or booking
const startConvSchema = z.object({
  bookingId: z.coerce.number().int().positive().optional(),
  vehicleRouteId: z.coerce.number().int().positive().optional(),
  cargoRequestId: z.coerce.number().int().positive().optional(),
  recipientId: z.coerce.number().int().positive().optional(),
  initialMessage: z.string().max(1000).optional(),
});

chatRouter.post('/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = startConvSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid conversation context.' });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;

    let otherUserId = d.recipientId || 0;
    let subject = 'Dobato Freight Discussion';
    let bookingId = d.bookingId || null;
    let vehicleRouteId = d.vehicleRouteId || null;
    let cargoRequestId = d.cargoRequestId || null;

    if (bookingId) {
      const b = store.tables.bookings.find((item) => item.id === bookingId);
      if (!b || (b.customerId !== userId && b.operatorId !== userId)) {
        return res.status(403).json({ error: 'Not authorized to message on this booking.' });
      }
      otherUserId = b.customerId === userId ? b.operatorId : b.customerId;
      vehicleRouteId = b.vehicleRouteId;
      cargoRequestId = b.cargoRequestId;
      const cargo = store.tables.cargoRequests.find((c) => c.id === b.cargoRequestId);
      subject = `${b.bookingCode} · ${cargo ? `${cargo.pickupCity} → ${cargo.deliveryCity}` : 'Booking Chat'}`;
    } else if (vehicleRouteId) {
      const route = store.tables.vehicleRoutes.find((r) => r.id === vehicleRouteId);
      const vehicle = route ? store.tables.vehicles.find((v) => v.id === route.vehicleId) : undefined;
      if (!route || !vehicle) return res.status(404).json({ error: 'Vehicle listing not found.' });
      otherUserId = route.operatorId;
      subject = `${vehicle.registrationNumber} · ${route.returnOriginCity} → ${route.returnDestinationCity}`;
    } else if (cargoRequestId) {
      const cargo = store.tables.cargoRequests.find((c) => c.id === cargoRequestId);
      if (!cargo) return res.status(404).json({ error: 'Cargo request not found.' });
      otherUserId = cargo.customerId;
      subject = `Cargo: ${cargo.title} (${cargo.pickupCity} → ${cargo.deliveryCity})`;
    }

    if (!otherUserId || otherUserId === userId) {
      return res.status(400).json({ error: 'Cannot start a conversation with yourself.' });
    }

    const p1 = Math.min(userId, otherUserId);
    const p2 = Math.max(userId, otherUserId);

    const existingList = store.tables.conversations.filter(
      (c) => c.participantOneId === p1 && c.participantTwoId === p2
    );

    let conv = existingList.find(
      (c) =>
        (bookingId && c.bookingId === bookingId) ||
        (!bookingId && vehicleRouteId && c.vehicleRouteId === vehicleRouteId) ||
        (!bookingId && cargoRequestId && c.cargoRequestId === cargoRequestId)
    );

    const now = new Date();
    if (!conv) {
      conv = store.insertRow('conversations', {
        participantOneId: p1,
        participantTwoId: p2,
        bookingId,
        vehicleRouteId,
        cargoRequestId,
        subject,
        lastMessagePreview: d.initialMessage || 'Conversation started',
        lastMessageAt: now,
        createdAt: now,
      });
    }

    if (d.initialMessage && d.initialMessage.trim()) {
      const trimmed = d.initialMessage.trim();
      const msg = store.insertRow('messages', {
        conversationId: conv.id,
        senderId: userId,
        body: trimmed,
        proposedPriceNpr: null,
        isRead: false,
        readAt: null,
        createdAt: now,
      });

      const [updatedConv] = store.updateRows(
        'conversations',
        (c) => c.id === conv!.id,
        { lastMessagePreview: trimmed.slice(0, 120), lastMessageAt: now }
      );
      if (updatedConv) conv = updatedConv;

      store.insertRow('notifications', {
        userId: otherUserId,
        title: `New message: ${subject}`,
        message: trimmed.slice(0, 120),
        type: 'system',
        relatedId: conv.id,
        isRead: false,
        createdAt: now,
      });

      broadcastToUsers([userId, otherUserId], 'chat:message', {
        conversationId: conv.id,
        message: msg,
      });
      broadcastToUsers([otherUserId], 'notification:new', {
        title: `New message: ${subject}`,
      });
    }

    res.status(201).json({ conversation: conv });
  } catch (error: any) {
    console.error('Create conversation error:', error);
    res.status(500).json({ error: error.message || 'Failed to start conversation.' });
  }
});

// Get messages inside a conversation (strict participant check)
chatRouter.get('/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const userId = req.dbUser!.id;
    if (!Number.isFinite(convId)) return res.status(400).json({ error: 'Invalid conversation ID.' });

    const conv = store.tables.conversations.find((c) => c.id === convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.participantOneId !== userId && conv.participantTwoId !== userId) {
      return res.status(403).json({ error: 'Unauthorized: You are not a participant in this conversation.' });
    }

    const now = new Date();
    store.updateRows(
      'messages',
      (m) => m.conversationId === convId && m.senderId !== userId && !m.isRead,
      { isRead: true, readAt: now }
    );

    const msgs = store.tables.messages
      .filter((m) => m.conversationId === convId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const otherId = conv.participantOneId === userId ? conv.participantTwoId : conv.participantOneId;
    broadcastToUsers([otherId], 'chat:read', { conversationId: convId, readerId: userId });

    res.json({ conversation: conv, messages: msgs });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load messages.' });
  }
});

// Send message in a conversation (persists + broadcasts via WebSocket)
const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(2000),
  proposedPriceNpr: z.coerce.number().int().positive().optional(),
});

chatRouter.post('/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const userId = req.dbUser!.id;
    const parsed = sendMessageSchema.safeParse(req.body);
    if (!Number.isFinite(convId) || !parsed.success) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    const conv = store.tables.conversations.find((c) => c.id === convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.participantOneId !== userId && conv.participantTwoId !== userId) {
      return res.status(403).json({ error: 'Unauthorized: Cannot post in this conversation.' });
    }

    const now = new Date();
    const msg = store.insertRow('messages', {
      conversationId: convId,
      senderId: userId,
      body: parsed.data.body,
      proposedPriceNpr: parsed.data.proposedPriceNpr ?? null,
      isRead: false,
      readAt: null,
      createdAt: now,
    });

    store.updateRows(
      'conversations',
      (c) => c.id === convId,
      {
        lastMessagePreview: parsed.data.body.slice(0, 140),
        lastMessageAt: now,
      }
    );

    const recipientId = conv.participantOneId === userId ? conv.participantTwoId : conv.participantOneId;
    store.insertRow('notifications', {
      userId: recipientId,
      title: `Message from ${req.dbUser!.fullName || req.dbUser!.email}`,
      message: parsed.data.body.slice(0, 120),
      type: 'system',
      relatedId: convId,
      isRead: false,
      createdAt: now,
    });

    broadcastToUsers([userId, recipientId], 'chat:message', {
      conversationId: convId,
      message: msg,
    });
    broadcastToUsers([recipientId], 'notification:new', {
      title: `New message in ${conv.subject}`,
      conversationId: convId,
    });

    res.status(201).json({ message: msg });
  } catch (error: any) {
    console.error('Send message failed:', error);
    res.status(500).json({ error: error.message || 'Failed to send message.' });
  }
});

// Mark conversation read
chatRouter.patch('/conversations/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const userId = req.dbUser!.id;
    const conv = store.tables.conversations.find((c) => c.id === convId);
    if (!conv || (conv.participantOneId !== userId && conv.participantTwoId !== userId)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }

    store.updateRows(
      'messages',
      (m) => m.conversationId === convId && m.senderId !== userId && !m.isRead,
      { isRead: true, readAt: new Date() }
    );

    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to mark messages read.' });
  }
});

// Submit a report against a cargo listing or user account for Admin moderation
chatRouter.post('/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      targetType: z.enum(['cargo', 'user', 'vehicle']),
      cargoRequestId: z.coerce.number().int().positive().optional(),
      reportedUserId: z.coerce.number().int().positive().optional(),
      reason: z.string().min(3).max(160),
      details: z.string().max(800).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide report reason and target.' });
    }

    const created = store.insertRow('cargoReports', {
      reporterId: req.dbUser!.id,
      targetType: parsed.data.targetType,
      cargoRequestId: parsed.data.cargoRequestId ?? null,
      reportedUserId: parsed.data.reportedUserId ?? null,
      reason: parsed.data.reason,
      details: parsed.data.details || '',
      status: 'open',
      adminNotes: '',
      reviewedBy: null,
      createdAt: new Date(),
      resolvedAt: null,
    });

    res.status(201).json({ report: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit report.' });
  }
});
