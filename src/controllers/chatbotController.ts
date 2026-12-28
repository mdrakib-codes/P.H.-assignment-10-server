import type { RequestHandler } from "express";
import axios from "axios";
import { z } from "zod";
import { env } from "../config/env.js";

const messageSchema = z.object({
  message: z.string().trim().min(2).max(500),
}).strict();

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
}

function faqReply(message: string): string {
  const question = message.toLowerCase();
  if (/eligib|who can|age|weight|health/.test(question)) {
    return "Donation eligibility depends on your health, age, weight, recent medicines, and local screening rules. A qualified blood-bank professional must confirm that you can donate.";
  }
  if (/before|prepar|eat|drink/.test(question)) {
    return "Before donating, follow the blood bank's instructions, eat a regular meal, drink water, and bring identification. Staff will screen you before donation.";
  }
  if (/after|recover|recovery/.test(question)) {
    return "After donating, follow the staff's aftercare instructions, rest briefly, drink fluids, and seek medical help if you feel unwell.";
  }
  if (/process|how.*donat|donat.*how/.test(question)) {
    return "Contact a licensed blood bank or an eligible donor through LifeDrop. The facility will verify compatibility, screen the donor, and arrange collection safely.";
  }
  return "I can share only general information about blood donation. Please contact a licensed blood bank or healthcare professional for personal medical advice.";
}

export const replyToMessage: RequestHandler = async (req, res) => {
  const { message } = messageSchema.parse(req.body);
  if (!env.AI_API_KEY) {
    res.json({ reply: faqReply(message), provider: "faq" });
    return;
  }

  try {
    const response = await axios.post<ChatCompletionResponse>(
      env.AI_API_URL,
      {
        model: env.AI_MODEL,
        temperature: 0.2,
        max_tokens: 300,
        messages: [
          {
            role: "system",
            content:
              "You provide brief, general blood-donation information for LifeDrop in Bangladesh. Do not diagnose, decide eligibility, recommend treatment, or replace professional medical guidance. Encourage contacting a licensed blood bank or healthcare professional for personal advice.",
          },
          { role: "user", content: message },
        ],
      },
      {
        headers: { Authorization: `Bearer ${env.AI_API_KEY}` },
        timeout: 12000,
      },
    );
    const reply = response.data.choices?.[0]?.message?.content?.trim();
    if (reply) {
      res.json({
        reply: `${reply}\n\nFor personal medical advice or donor eligibility, contact a licensed blood bank or healthcare professional.`,
        provider: "ai",
      });
      return;
    }
    res.json({ reply: faqReply(message), provider: "faq" });
  } catch (error) {
    if (!axios.isAxiosError(error)) throw error;
    console.warn("AI chatbot provider unavailable; returned the clearly labeled FAQ response.");
    res.json({ reply: faqReply(message), provider: "faq" });
  }
};
