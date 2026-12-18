import { z } from "zod";
import { TICKET_PRIORITIES } from "@/constants/ticket";
import type { CreateTicketRequest } from "@/types/api";

export const ticketPrioritySchema = z.enum(TICKET_PRIORITIES);

const categoryIdSchema = z.string().superRefine((value, ctx) => {
  if (value.length === 0) {
    ctx.addIssue({ code: "custom", message: "Select a category" });
  } else if (!/^\d+$/.test(value)) {
    ctx.addIssue({ code: "custom", message: "Select a valid category" });
  }
});

export const basicInfoSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, "Subject is required")
    .max(200, "Subject must be at most 200 characters"),
  categoryId: categoryIdSchema,
  priority: ticketPrioritySchema,
  description: z
    .string()
    .trim()
    .min(10, "Describe the issue in at least 10 characters")
    .max(5000, "Description must be at most 5000 characters"),
});

const problemStartedAtSchema = z.string().superRefine((value, ctx) => {
  if (value.length === 0) {
    ctx.addIssue({
      code: "custom",
      message: "Tell us when the problem started",
    });
  } else if (Number.isNaN(new Date(value).getTime())) {
    ctx.addIssue({
      code: "custom",
      message: "Enter a valid date and time",
    });
  }
});

export const detailsSchema = z.object({
  affectedDevice: z
    .string()
    .trim()
    .max(150, "Affected device must be at most 150 characters"),
  operatingSystem: z
    .string()
    .trim()
    .max(100, "Operating system must be at most 100 characters"),
  location: z
    .string()
    .trim()
    .max(150, "Location must be at most 150 characters"),
  problemStartedAt: problemStartedAtSchema,
  affectedUsers: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (/^[1-9]\d*$/.test(value) && Number(value) <= 100_000),
      "Enter a positive number of users",
    ),
});

export const ticketFormSchema = basicInfoSchema.extend(detailsSchema.shape);

export type TicketFormValues = z.output<typeof ticketFormSchema>;
export type TicketFormInput = z.input<typeof ticketFormSchema>;
export type TicketStep = 1 | 2 | 3 | 4;

export const EMPTY_TICKET_VALUES: TicketFormValues = {
  subject: "",
  categoryId: "",
  priority: "MEDIUM",
  description: "",
  affectedDevice: "",
  operatingSystem: "",
  location: "",
  problemStartedAt: "",
  affectedUsers: "",
};

/**
 * The backend `CreateTicketRequest` only carries title, description,
 * categoryId and priority. EMP-02 captures extra problem details, so keep
 * them as a readable block inside the description rather than dropping them.
 */
export function buildTicketDescription(values: TicketFormValues): string {
  const details: string[] = [];
  const affectedDevice = values.affectedDevice.trim();
  const operatingSystem = values.operatingSystem.trim();
  const location = values.location.trim();
  const affectedUsers = values.affectedUsers.trim();

  if (affectedDevice) {
    details.push(`Affected device or asset: ${affectedDevice}`);
  }
  if (operatingSystem) {
    details.push(`Operating system: ${operatingSystem}`);
  }
  if (location) {
    details.push(`Location: ${location}`);
  }
  if (values.problemStartedAt) {
    details.push(
      `Problem started: ${values.problemStartedAt.replace("T", " ")}`,
    );
  }
  if (affectedUsers) {
    details.push(`Number of affected users: ${affectedUsers}`);
  }

  const description = values.description.trim();
  if (details.length === 0) return description;
  return `${description}\n\n--- Problem details ---\n${details.join("\n")}`;
}

export function toCreateTicketRequest(
  values: TicketFormValues,
): CreateTicketRequest {
  return {
    title: values.subject.trim(),
    description: buildTicketDescription(values),
    categoryId: Number(values.categoryId),
    priority: values.priority,
  };
}
