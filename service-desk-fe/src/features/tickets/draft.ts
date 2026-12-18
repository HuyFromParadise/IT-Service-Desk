import { z } from "zod";
import {
  EMPTY_TICKET_VALUES,
  ticketPrioritySchema,
  type TicketFormValues,
  type TicketStep,
} from "./schemas";

export const TICKET_DRAFT_KEY = "sd:ticket-draft:v1";

export interface TicketDraft {
  version: 1;
  step: TicketStep;
  values: TicketFormValues;
}

const draftValuesSchema = z.object({
  subject: z.string().optional(),
  categoryId: z.string().optional(),
  priority: ticketPrioritySchema.optional(),
  description: z.string().optional(),
  affectedDevice: z.string().optional(),
  operatingSystem: z.string().optional(),
  location: z.string().optional(),
  problemStartedAt: z.string().optional(),
  affectedUsers: z.string().optional(),
});

const ticketDraftSchema = z.object({
  version: z.literal(1),
  step: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
  ]),
  values: draftValuesSchema,
});

/** Persist the text fields and current step; attachments cannot be stored. */
export function saveTicketDraft(draft: {
  step: TicketStep;
  values: TicketFormValues;
}): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      TICKET_DRAFT_KEY,
      JSON.stringify({ version: 1, step: draft.step, values: draft.values }),
    );
  } catch {
    /* storage disabled or quota exceeded: drafts are best-effort */
  }
}

export function loadTicketDraft(): TicketDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(TICKET_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const result = ticketDraftSchema.safeParse(parsed);
    if (!result.success) return null;
    return {
      version: 1,
      step: result.data.step,
      values: { ...EMPTY_TICKET_VALUES, ...result.data.values },
    };
  } catch {
    return null;
  }
}

export function clearTicketDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(TICKET_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
