import { FastifyInstance } from "fastify";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { requireAuth } from "../lib/auth";
import { applyIncome, applyHappiness, computeCombatStats } from "../lib/game";
import { MAX_BUY_QTY } from "../lib/constants";

const buyBody = z.object({
  itemId: z.string().min(1),
  qty: z.number().int().min(1).max(MAX_BUY_QTY),
});

export default async function shopRoutes(
  fastify: FastifyInstance,
  { prisma }: { prisma: PrismaClient }
) {
  // GET /shop/items — list all items with owned qty
  fastify.get("/shop/items", { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;
    try {
      const [items, inventory, profile, beforeStats] = await Promise.all([
        prisma.item.findMany({ orderBy: [{ category: "asc" }, { price: "asc" }] }),
        prisma.inventory.findMany({ where: { userId } }),
        prisma.profile.findUnique({ where: { userId } }),
        computeCombatStats(userId, prisma),
      ]);
      if (!profile) return reply.status(404).send({ error: "Profile not found" });
      const ownedMap = new Map(inventory.map((inv) => [inv.itemId, inv.qty]));

      const enriched = items.map((item) => {
        const owned = ownedMap.get(item.id) ?? 0;
        const projectedQty = owned + 1;
        const apDelta = item.atk;
        const dpDelta = item.def;

        return {
          id: item.id,
          category: item.category,
          name: item.name,
          atk: item.atk,
          def: item.def,
          speed: item.speed,
          dex: item.dex,
          price: item.price,
          levelRequirement: item.levelRequirement,
          rarity: item.rarity,
          description: item.description,
          stackable: item.stackable,
          isUnique: item.isUnique,
          owned,
          locked: profile.level < item.levelRequirement,
          powerPreview: {
            apNow: beforeStats.totalStats.ap,
            apAfterOne: beforeStats.totalStats.ap + apDelta,
            dpNow: beforeStats.totalStats.dp,
            dpAfterOne: beforeStats.totalStats.dp + dpDelta,
            projectedQty,
          },
        };
      });

      return reply.send({
        units: enriched.filter((i) => i.category === "unit"),
        equipment: enriched.filter((i) => i.category === "equipment"),
        all: enriched,
      });
    } catch (err) {
      request.log.error(err, "/shop/items error");
      return reply.status(500).send({ error: "Internal server error" });
    }
  });

  // POST /shop/buy — purchase units
  fastify.post("/shop/buy", { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;

    const parsed = buyBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    }
    const { itemId, qty } = parsed.data;

    try {
      const [profile, item] = await Promise.all([
        prisma.profile.findUnique({ where: { userId } }),
        prisma.item.findUnique({ where: { id: itemId } }),
      ]);

      if (!profile) return reply.status(404).send({ error: "Profile not found" });
      if (!item) return reply.status(404).send({ error: "Item not found" });
      if (profile.level < item.levelRequirement) {
        return reply.status(400).send({ error: `Requires level ${item.levelRequirement}` });
      }

      const existing = await prisma.inventory.findUnique({ where: { userId_itemId: { userId, itemId } } });
      if (item.isUnique && (existing?.qty ?? 0) > 0) {
        return reply.status(400).send({ error: "Unique item already owned" });
      }

      // Apply income before purchase
      const incomeUpdate = applyIncome(profile);
      const happinessUpdate = applyHappiness(profile);
      const currentCash = profile.cash + (incomeUpdate.cash! - profile.cash);

      const totalCost = item.price * qty;
      if (currentCash < totalCost) {
        // Still persist the income update even if purchase fails
        await prisma.profile.update({ where: { userId }, data: { ...incomeUpdate, ...happinessUpdate } });
        return reply.status(400).send({ error: "Insufficient cash" });
      }

      // Deduct cash and upsert inventory in a transaction
      const [updatedProfile] = await prisma.$transaction([
        prisma.profile.update({
          where: { userId },
          data: { ...incomeUpdate, ...happinessUpdate, cash: currentCash - totalCost },
        }),
        prisma.inventory.upsert({
          where: { userId_itemId: { userId, itemId } },
          update: { qty: { increment: qty } },
          create: { userId, itemId, qty },
        }),
        prisma.eventLog.create({
          data: {
            userId,
            type: item.category === "equipment" ? "bought_equipment" : "shop",
            message: `Bought ${qty}x ${item.name}`,
          },
        }),
      ]);

      const afterStats = await computeCombatStats(userId, prisma);

      return reply.send({
        success: true,
        newCash: updatedProfile.cash,
        item: {
          id: item.id,
          name: item.name,
          category: item.category,
          atk: item.atk,
          def: item.def,
          speed: item.speed,
          dex: item.dex,
          price: item.price,
        },
        qty,
        newCombat: {
          ap: afterStats.totalStats.ap,
          dp: afterStats.totalStats.dp,
        },
      });
    } catch (err) {
      request.log.error(err, "/shop/buy error");
      return reply.status(500).send({ error: "Internal server error" });
    }
  });
}
