import { FastifyInstance } from "fastify";
import { PrismaClient } from "@prisma/client";
import { requireAuth } from "../lib/auth";
import { applyIncome, applyEnergy, applyNerve, applyHospitalRecovery, computeCombatStats, nextEnergyAt, nextNerveAt, isInHospital } from "../lib/game";
import { BASE_INCOME_PER_HOUR } from "../lib/constants";

export default async function meRoutes(
  fastify: FastifyInstance,
  { prisma }: { prisma: PrismaClient }
) {
  fastify.get("/me", { preHandler: requireAuth }, async (request, reply) => {
    const { userId } = request.user;

    try {
      const profile = await prisma.profile.findUnique({ where: { userId } });
      if (!profile) {
        return reply.status(404).send({ error: "Profile not found" });
      }

      // Apply offline income, energy, and nerve regen
      const incomeUpdate = applyIncome(profile);
      const energyUpdate = applyEnergy({ ...profile, ...incomeUpdate });
      const nerveUpdate = applyNerve({ ...profile, ...incomeUpdate, ...energyUpdate });
      const hospitalUpdate = applyHospitalRecovery({ ...profile, ...incomeUpdate, ...energyUpdate, ...nerveUpdate });

      const updatedProfile = await prisma.profile.update({
        where: { userId },
        data: { ...incomeUpdate, ...energyUpdate, ...nerveUpdate, ...hospitalUpdate },
      });

      if (hospitalUpdate.health !== undefined) {
        await prisma.eventLog.create({
          data: {
            userId,
            type: "hospital",
            message: "Discharged from hospital. Health fully restored.",
          },
        });
      }

      const combat = await computeCombatStats(userId, prisma);
      const user = await prisma.user.findUnique({ where: { id: userId } });
      const membership = await prisma.syndicateMember.findUnique({
        where: { userId },
        include: { syndicate: true },
      });

      return reply.send({
        wallet: user?.wallet ?? "",
        name: updatedProfile.name,
        cash: updatedProfile.cash,
        rp: updatedProfile.rp,
        level: updatedProfile.level,
        xp: updatedProfile.xp,
        // Bars
        health: updatedProfile.health,
        maxHealth: updatedProfile.maxHealth,
        energy: updatedProfile.energy,
        maxEnergy: updatedProfile.maxEnergy,
        nerve: updatedProfile.nerve,
        maxNerve: updatedProfile.maxNerve,
        happiness: updatedProfile.happiness,
        maxHappiness: updatedProfile.maxHappiness,
        // Combat
        ap: combat.totalStats.ap,
        dp: combat.totalStats.dp,
        strength: updatedProfile.strength,
        speed: updatedProfile.speed,
        defense: updatedProfile.defense,
        dexterity: updatedProfile.dexterity,
        statBreakdown: combat,
        // Timers
        shieldUntil: updatedProfile.shieldUntil,
        hospitalUntil: updatedProfile.hospitalUntil,
        inHospital: isInHospital(updatedProfile),
        incomePerHour: BASE_INCOME_PER_HOUR,
        nextEnergyAt: nextEnergyAt(updatedProfile),
        nextNerveAt: nextNerveAt(updatedProfile),
        syndicate: membership
          ? {
              id: membership.syndicate.id,
              name: membership.syndicate.name,
              role: membership.role,
              buffType: membership.syndicate.buffType,
              buffValue: membership.syndicate.buffValue,
            }
          : null,
      });
    } catch (err) {
      request.log.error(err, "/me error");
      return reply.status(500).send({ error: "Internal server error" });
    }
  });
}
