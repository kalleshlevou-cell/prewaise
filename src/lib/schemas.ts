import { z } from "zod";

export const roleSchema = z.enum(["Creator", "Reviewer"]);

export const createRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title must be 120 characters or fewer"),
  description: z
    .string()
    .trim()
    .min(1, "Description is required")
    .max(1000, "Description must be 1000 characters or fewer"),
});

export const transitionSchema = z.object({
  action: z.enum(["submit", "approve", "reject", "cancel"]),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type TransitionInput = z.infer<typeof transitionSchema>;
