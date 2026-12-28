import type { RequestHandler } from "express";
import Stripe from "stripe";
import { Types } from "mongoose";
import { z } from "zod";
import { env } from "../config/env.js";
import { Funding } from "../models/Funding.js";
import { User } from "../models/User.js";

const checkoutSchema = z.object({
  amount: z.coerce.number().int().min(100).max(1000000),
}).strict();

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

export const listFunding: RequestHandler = async (_req, res) => {
  const funds = await Funding.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .select("funderName amount createdAt")
    .lean();
  res.json({
    funds: funds.map((fund) => ({
      id: fund._id.toString(),
      funderName: fund.funderName,
      amount: fund.amount,
      createdAt: fund.createdAt.toISOString(),
    })),
  });
};

export const createCheckoutSession: RequestHandler = async (req, res) => {
  if (!env.STRIPE_SECRET_KEY) {
    res.status(503).json({ error: "Online contributions are not configured yet." });
    return;
  }
  const { amount } = checkoutSchema.parse(req.body);
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: req.userId?.toString(),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: env.STRIPE_CURRENCY.toLowerCase(),
          unit_amount: amount,
          product_data: { name: "LifeDrop community contribution" },
        },
      },
    ],
    success_url: `${env.CLIENT_URL}/funding?payment=success`,
    cancel_url: `${env.CLIENT_URL}/funding?payment=cancelled`,
    metadata: { userId: req.userId?.toString() ?? "" },
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  res.json({ checkoutUrl: session.url });
};

export const handleStripeWebhook: RequestHandler = async (req, res) => {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
    res.status(503).json({ error: "Stripe webhook processing is not configured." });
    return;
  }
  const signature = req.header("stripe-signature");
  if (!signature || !Buffer.isBuffer(req.body)) {
    res.status(400).json({ error: "A valid Stripe signature and raw webhook body are required." });
    return;
  }

  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    res.status(400).json({ error: "Stripe webhook signature verification failed." });
    return;
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    res.json({ received: true });
    return;
  }
  const session = event.data.object as Stripe.Checkout.Session;
  const userId = session.metadata?.userId;
  if (session.mode !== "payment" || !userId || !Types.ObjectId.isValid(userId)) {
    res.status(400).json({ error: "Completed checkout session is missing valid payment details." });
    return;
  }
  if (session.payment_status !== "paid") {
    res.json({ received: true });
    return;
  }
  if (!session.amount_total || !session.currency) {
    res.status(400).json({ error: "Completed checkout session is missing valid payment details." });
    return;
  }

  if (await Funding.exists({ stripeSessionId: session.id })) {
    res.json({ received: true });
    return;
  }
  const user = await User.findById(userId).select("name");
  if (!user) {
    res.status(500).json({ error: "The contributor account for this payment could not be found." });
    return;
  }

  try {
    await Funding.create({
      user: user._id,
      funderName: user.name,
      amount: session.amount_total,
      currency: session.currency,
      stripeSessionId: session.id,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
  res.json({ received: true });
};
