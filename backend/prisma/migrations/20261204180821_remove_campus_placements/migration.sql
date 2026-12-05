/*
  Warnings:

  - You are about to drop the `CampusPlacement` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `CampusPlacementRound` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "CampusPlacement" DROP CONSTRAINT "CampusPlacement_userId_fkey";

-- DropForeignKey
ALTER TABLE "CampusPlacementRound" DROP CONSTRAINT "CampusPlacementRound_placementId_fkey";

-- DropForeignKey
ALTER TABLE "CampusPlacementRound" DROP CONSTRAINT "CampusPlacementRound_userId_fkey";

-- DropTable
DROP TABLE "CampusPlacement";

-- DropTable
DROP TABLE "CampusPlacementRound";

-- DropEnum
DROP TYPE "PlacementPipelineStage";

-- DropEnum
DROP TYPE "PlacementRoundResult";

-- DropEnum
DROP TYPE "PlacementRoundType";
